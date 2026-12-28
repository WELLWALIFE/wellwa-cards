"use client";
// Website modules B (round 7 of docs/website-framework.md, 5 Dec 2026): website editor → Settings → "Website modules". A row with a
// one-line summary; a tap opens a sheet with four switches — the order cart, the quote request, packages (pick which of your items) and
// the team (add people: name, role, photo, one line). Every change goes through the editor's own set({ modules }) (the `onChange`),
// so Undo / Draft / Save work as for everything else; nothing is saved from here. The server cleans it again on Save
// (lib/site-modules.ts cleanModules) and the Premium website draws what is on (components/site-adv/modules.tsx). All off = undefined.
import { useState } from "react";
import { createPortal } from "react-dom";
import { Blocks, ChevronRight, ImagePlus, LoaderCircle, Plus, Trash2, X } from "lucide-react";
import type { Card } from "@/lib/types";
import { PACKAGES_MAX, TEAM_MAX, cardItems, type SiteModules, type TeamPerson } from "@/lib/site-modules";
import { uploadImage } from "@/lib/poster-client";
import { Pic } from "@/components/pic";
import { BatchesRows } from "@/components/poster/mod-batches-sheet";
import { PropertyModuleRow } from "@/components/poster/mod-property-sheet";
import { PortfolioModuleBlock } from "@/components/poster/mod-portfolio-sheet";

const ROW = "flex w-full items-center gap-3 rounded-xl border border-border bg-surface px-3 py-2.5 text-left shadow-[0_1px_2px_rgba(16,24,40,0.06),0_6px_16px_-8px_rgba(16,24,40,0.16)] transition hover:-translate-y-px hover:border-brand/40";
const INPUT = "min-h-[48px] w-full rounded-xl border border-border bg-surface px-3 text-[16px] text-ink";

/** What is on, in a few words, for the row. */
function summary(m: SiteModules | undefined, hi: boolean): string {
  const T = (en: string, h: string) => (hi ? h : en);
  const on: string[] = [];
  if (m?.cart?.on) on.push(T("Order cart", "ऑर्डर कार्ट"));
  if (m?.quote?.on) on.push(T("Quote", "कोटेशन"));
  if (m?.packages?.on) on.push(T(`${m.packages.items.length} packages`, `${m.packages.items.length} पैकेज`));
  if (m?.team?.on) on.push(T(`Team of ${m.team.people.length}`, `${m.team.people.length} लोगों की टीम`));
  if (m?.batches?.on) on.push(T(`${m.batches.rows.length} ${m.batches.rows.length === 1 ? "batch" : "batches"}`, `${m.batches.rows.length} बैच`));
  if (m?.property?.on) on.push(T("Property listing", "प्रॉपर्टी लिस्टिंग"));
  if (m?.portfolio?.on) on.push(T("Portfolio", "पोर्टफ़ोलियो"));
  return on.length ? on.join(" · ") : T("None on", "कोई चालू नहीं");
}

function Switch({ on, label, sub, onClick, disabled }: { on: boolean; label: string; sub: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} disabled={disabled} onClick={onClick} className="flex min-h-[56px] w-full items-center justify-between gap-3 rounded-xl border border-border bg-surface2 px-3 py-2 text-left disabled:opacity-50">
      <span className="min-w-0"><span className="block text-[15px] font-semibold text-ink">{label}</span><span className="block text-[15px] text-muted">{sub}</span></span>
      <span className={`relative h-7 w-12 shrink-0 rounded-full transition ${on ? "bg-brand" : "bg-border"}`}><span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${on ? "left-[22px]" : "left-0.5"}`} /></span>
    </button>
  );
}

export function SiteModulesRow({ hi, card, value, onChange }: { hi: boolean; card: Card; value: SiteModules | undefined; onChange: (next: SiteModules | undefined) => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(-1);
  const T = (en: string, h: string) => (hi ? h : en);
  const m: SiteModules = value ?? {};
  const hasWa = (card.links ?? []).some((l) => l.type === "whatsapp" && l.value.trim());
  const items = cardItems(card);
  const picked = m.packages?.items ?? [];
  const people = m.team?.people ?? [];

  /** The next value: a module with nothing on and nothing kept is dropped; nothing left = undefined (the website as before). */
  const put = (patch: Partial<SiteModules>) => {
    const n: SiteModules = { ...m, ...patch };
    if (!n.cart?.on) delete n.cart;
    if (!n.quote?.on) delete n.quote;
    if (!n.property?.on) delete n.property;
    if (n.packages && !n.packages.on && !n.packages.items.length) delete n.packages;
    if (n.team && !n.team.on && !n.team.people.length) delete n.team;
    if (n.batches && !n.batches.on && !n.batches.rows.length) delete n.batches;
    if (!n.portfolio) delete n.portfolio;
    onChange(Object.keys(n).length ? n : undefined);
  };
  const setPeople = (list: TeamPerson[]) => put({ team: { on: m.team?.on ?? true, people: list } });
  const editPerson = (i: number, p: Partial<TeamPerson>) => setPeople(people.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const togglePick = (name: string) => {
    const has = picked.includes(name);
    if (!has && picked.length >= PACKAGES_MAX) return;
    put({ packages: { on: m.packages?.on ?? true, items: has ? picked.filter((x) => x !== name) : [...picked, name] } });
  };
  async function photo(i: number, f: File | undefined) {
    if (!f) return;
    setBusy(i);
    const url = await uploadImage(f, "photo");
    setBusy(-1);
    if (url) editPerson(i, { photo: url });
  }

  const sheet = open && (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onClick={() => setOpen(false)} role="dialog" aria-modal="true" aria-label={T("Website modules", "वेबसाइट के मॉड्यूल")}>
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto overflow-x-hidden rounded-t-2xl bg-surface p-4 pb-[max(16px,env(safe-area-inset-bottom))] shadow-float sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[17px] font-bold text-ink">{T("Website modules", "वेबसाइट के मॉड्यूल")}</p>
            <p className="text-[15px] text-muted">{T("Extra parts for your Premium website. Each uses only what you have filled in.", "आपकी Premium वेबसाइट के अतिरिक्त हिस्से। हर एक में सिर्फ़ आपकी भरी जानकारी दिखती है।")}</p>
          </div>
          <button type="button" onClick={() => setOpen(false)} aria-label={T("Close", "बंद करें")} className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border text-muted"><X className="h-5 w-5" /></button>
        </div>

        <div className="mt-4 space-y-3">
          <Switch on={!!m.cart?.on} disabled={!hasWa && !m.cart?.on} onClick={() => put({ cart: { on: !m.cart?.on } })}
            label={T("Order cart", "ऑर्डर कार्ट")}
            sub={hasWa ? T("A “+” on every item with a price; the order comes to your WhatsApp.", "दाम वाले हर आइटम पर “+”; ऑर्डर आपके WhatsApp पर आता है।") : T("Needs your WhatsApp number: Business info → Name, number, photo.", "इसके लिए जानकारी → नाम, number, photo में WhatsApp नंबर डालें।")} />
          {/* Set up in one place only, where the bills' payment is (Bills & accounts → Settings). A tab of its own: what is not saved here stays. */}
          {m.cart?.on && <p className="text-[15px] text-muted">{T("Customers can also pay in the cart. ", "ग्राहक cart में ही पैसा भी दे सकते हैं। ")}<a href="/poster/mobile/settings#online-pay" target="_blank" rel="noreferrer" className="font-semibold text-brand underline">{T("Set up online payment", "Online payment चालू करें")}</a></p>}
          <Switch on={!!m.quote?.on} onClick={() => put({ quote: { on: !m.quote?.on } })}
            label={T("Quote request", "कोटेशन फ़ॉर्म")}
            sub={T("A short form: what, where, when, budget. Comes to your Leads and WhatsApp.", "छोटा फ़ॉर्म: क्या, कहाँ, कब, बजट। आपके Leads और WhatsApp पर आता है।")} />

          <Switch on={!!m.packages?.on} onClick={() => put({ packages: { on: !m.packages?.on, items: picked } })}
            label={T("Packages", "पैकेज")}
            sub={T("Chosen items as cards side by side: what is included, price, duration.", "चुने हुए आइटम कार्ड में साथ-साथ: क्या शामिल है, दाम, अवधि।")} />
          {m.packages?.on && (items.length === 0
            ? <p className="text-[15px] text-muted">{T("Add your products / services first (Sections → Products & prices).", "पहले अपने प्रोडक्ट / सर्विस जोड़ें (हिस्से → Products और दाम)।")}</p>
            : <div className="space-y-2">
              <p className="text-[15px] text-muted">{T(`Pick up to ${PACKAGES_MAX}. “What is included” comes from each item's features; duration from a “Duration” detail.`, `ज़्यादा से ज़्यादा ${PACKAGES_MAX} चुनें। “क्या शामिल है” आइटम की खासियतों से, अवधि “Duration” विवरण से आती है।`)}</p>
              {items.map((it) => {
                const on = picked.includes(it.name.trim());
                return (
                  <button key={it.name} type="button" aria-pressed={on} onClick={() => togglePick(it.name.trim())} className={`flex min-h-[48px] w-full items-center justify-between gap-2 rounded-xl border px-3 text-left text-[15px] ${on ? "border-brand bg-brand-soft text-brand-ink" : "border-border bg-surface text-ink"}`}>
                    <span className="min-w-0 truncate font-semibold">{it.name}</span>
                    <span className="shrink-0 text-muted">{(it.price || it.mrp || "").trim()}</span>
                  </button>
                );
              })}
            </div>)}

          <Switch on={!!m.team?.on} onClick={() => put({ team: { on: !m.team?.on, people } })}
            label={T("Team", "टीम")}
            sub={T("Your people: name, role, photo and one line.", "आपके लोग: नाम, पद, फ़ोटो और एक लाइन।")} />
          {m.team?.on && (
            <div className="space-y-3">
              {people.map((p, i) => (
                <div key={i} className="space-y-2 rounded-xl border border-border p-3">
                  <div className="flex items-center gap-3">
                    <label className="relative grid h-14 w-14 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-full border border-border bg-surface2 text-muted" aria-label={T("Photo", "फ़ोटो")}>
                      {busy === i ? <LoaderCircle className="h-5 w-5 animate-spin" /> : p.photo ? <Pic src={p.photo} alt="" w={56} className="h-full w-full object-cover" /> : <ImagePlus className="h-5 w-5" />}
                      <input type="file" accept="image/*" className="sr-only" onChange={(e) => void photo(i, e.target.files?.[0])} />
                    </label>
                    <input className={`${INPUT} min-w-0 flex-1`} value={p.name} maxLength={60} onChange={(e) => editPerson(i, { name: e.target.value })} placeholder={T("Name", "नाम")} aria-label={T("Name", "नाम")} />
                    <button type="button" onClick={() => setPeople(people.filter((_, j) => j !== i))} aria-label={T("Remove", "हटाएँ")} className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border text-muted"><Trash2 className="h-4 w-4" /></button>
                  </div>
                  <input className={INPUT} value={p.role ?? ""} maxLength={60} onChange={(e) => editPerson(i, { role: e.target.value })} placeholder={T("Role (e.g. Physiotherapist, Maths teacher)", "पद (जैसे फ़िज़ियोथेरेपिस्ट, गणित शिक्षक)")} aria-label={T("Role", "पद")} />
                  <input className={INPUT} value={p.line ?? ""} maxLength={160} onChange={(e) => editPerson(i, { line: e.target.value })} placeholder={T("One line (e.g. 12 years with knee injuries)", "एक लाइन (जैसे घुटने की चोट में 12 साल)")} aria-label={T("One line", "एक लाइन")} />
                  {p.photo && <button type="button" onClick={() => editPerson(i, { photo: undefined })} className="text-[15px] text-muted underline">{T("Remove photo", "फ़ोटो हटाएँ")}</button>}
                </div>
              ))}
              {people.length < TEAM_MAX && <button type="button" onClick={() => setPeople([...people, { name: "" }])} className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-dashed border-border text-[15px] font-semibold text-ink"><Plus className="h-4 w-4" /> {T("Add a person", "व्यक्ति जोड़ें")}</button>}
              {people.some((p) => !p.name.trim()) && <p className="text-[15px] text-muted">{T("A person without a name is not saved.", "बिना नाम का व्यक्ति सेव नहीं होगा।")}</p>}
            </div>
          )}

          <Switch on={!!m.batches?.on} onClick={() => put({ batches: { on: !m.batches?.on, rows: m.batches?.rows ?? [] } })} label={T("Batches / timetable", "बैच / टाइम-टेबल")} sub={T("Your batches: days, time, fee, seats left. A week grid on a computer, a list per day on a phone.", "आपके बैच: दिन, समय, फ़ीस, बची सीटें। कंप्यूटर पर हफ़्ते का टेबल, फ़ोन पर हर दिन की लिस्ट।")} />
          {m.batches?.on && <BatchesRows hi={hi} value={m.batches} onChange={(batches) => put({ batches })} />}
          <PropertyModuleRow hi={hi} card={card} m={m} put={put} />
          <PortfolioModuleBlock hi={hi} card={card} value={m.portfolio} onChange={(portfolio) => put({ portfolio })} />
        </div>

        <p className="mt-5 text-[15px] text-muted">{T("Press Save on top to put this on your website.", "वेबसाइट पर लागू करने के लिए ऊपर Save दबाएँ।")}</p>
        <button type="button" onClick={() => setOpen(false)} className="mt-3 min-h-[48px] w-full rounded-xl grad-brand text-[15px] font-semibold text-white">{T("Done", "हो गया")}</button>
      </div>
    </div>
  );

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={ROW}>
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand-ink"><Blocks className="h-[18px] w-[18px]" /></span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-ink">{T("Website modules", "वेबसाइट के मॉड्यूल")}</span>
          <span className="block truncate text-[12px] text-ink">{summary(value, hi)}</span>
          <span className="block truncate text-[12px] text-muted">{T("Order cart, quote, packages, team, batches, property, portfolio", "ऑर्डर कार्ट, कोटेशन, पैकेज, टीम, बैच, प्रॉपर्टी, पोर्टफ़ोलियो")}</span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
      </button>
      {typeof document !== "undefined" && sheet ? createPortal(sheet, document.body) : null}
    </>
  );
}
