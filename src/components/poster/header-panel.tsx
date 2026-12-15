"use client";
// Editor → Header (owner, 15 Dec 2026: "top ki patti ke saare options ek hi jagah; design select kiya to apne aap next aa jaye, kuch
// chhoote na; back aur selection ka option ho"). Everything about the strip at the top of the website in ONE panel: its design, the
// logo and name, the menu (order, names, hidden lines, dropdowns), the line on top, the button.
//
// Two ways through the same steps: the first visit walks them one by one (Step 2 of 5 · Back · Skip · Next — nothing is missed);
// after that they are an open list, so a small change is one tap away. Nothing here saves: every change goes to the editor
// (`onChange` → card.site.header), shows in the window at once and reaches the website with Save, like the rest of the editor.
// The rules live in lib/site-header.ts (menuDraft / menuOps); this file only draws them.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ChevronDown, Eye, EyeOff, Plus, Trash2 } from "lucide-react";
import { HEADER_LAYOUTS, HEADER_LIMITS, menuDraft, menuOps, type HeaderCtaKind, type HeaderLayout, type HeaderMenuItem, type SiteHeader } from "@/lib/site-header";

export type HeaderPanelProps = {
  hi: boolean;
  header: SiteHeader | undefined;
  onChange: (next: SiteHeader | undefined) => void;
  /** The website's pages other than home, in their own order (CardPage.id and the name shown today). */
  pages: { id: string; label: string }[];
  /** The design draws dropdowns (every Premium design does; the basic website's header lists its pages flat). */
  dropdowns: boolean;
  /** The design's header shows a logo picture (one store design writes the name only). */
  logoShown: boolean;
  /** The standard Premium header: it has the layouts, the button and the line on top. A design that draws its own header (a whole-page
   *  design, a store) and the basic website take the menu only. */
  full: boolean;
  /** The layout the design picked for itself (shown as "now" while the owner has chosen none). */
  autoLayout?: HeaderLayout;
  name: string;
  onName: (v: string) => void;
  logoUrl?: string;
  onLogo: (file: File | null) => void;
  onLogoClear: () => void;
  logoNote?: ReactNode;
  /** The line above the header is the Announcement bar (News, one place): its words now, and the way to its own screen. */
  lineText?: string;
  onLine: () => void;
  hasWa: boolean;
  hasPhone: boolean;
};

const GUIDE_KEY = "hdr-guide-done";
/** Where the step-by-step walk stands, kept while the owner steps out to another screen (the Announcement bar) and comes back. */
const GUIDE_AT = "hdr-guide-at";
const BTN = "inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-[13px] font-semibold text-ink hover:bg-brand-soft/40 disabled:opacity-40";
const IB = "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border text-ink hover:bg-brand-soft/40 disabled:opacity-30";
const FIELD = "w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-brand";

/** A header layout drawn small: the logo (a dark block), the pages (thin lines) and the button (a filled pill). */
function Sketch({ id }: { id: HeaderLayout }) {
  const logo = <span className="h-2.5 w-6 shrink-0 rounded-sm bg-ink/80" />;
  const link = (k: number) => <span key={k} className="h-1 w-3.5 rounded-full bg-ink/35" />;
  const links = (n: number) => <span className="flex items-center gap-1">{Array.from({ length: n }, (_, k) => link(k))}</span>;
  const cta = <span className="h-2.5 w-5 shrink-0 rounded-full bg-brand" />;
  const burger = <span className="grid gap-[2px]"><i className="block h-[1.5px] w-3 bg-ink/70" /><i className="block h-[1.5px] w-3 bg-ink/70" /></span>;
  return (
    <span className="block w-full overflow-hidden rounded-md border border-border bg-white" aria-hidden="true">
      {id === "strip" && <span className="flex h-2 items-center justify-between bg-ink/80 px-1.5"><i className="block h-[2px] w-6 rounded-full bg-white/70" /><i className="block h-[2px] w-4 rounded-full bg-white/70" /></span>}
      {id === "center" ? (
        <>
          <span className="grid h-5 grid-cols-[1fr_auto_1fr] items-center px-1.5"><span />{logo}<span className="justify-self-end">{cta}</span></span>
          <span className="flex h-3.5 items-center justify-center border-t border-border">{links(4)}</span>
        </>
      ) : id === "split" ? (
        <span className="grid h-7 grid-cols-[1fr_auto_1fr] items-center gap-1 px-1.5">{links(2)}{logo}<span className="flex items-center justify-end gap-1">{links(2)}{cta}</span></span>
      ) : id === "lean" ? (
        <span className="flex h-7 items-center justify-between px-1.5">{logo}<span className="flex items-center gap-1.5">{cta}{burger}</span></span>
      ) : (
        <span className="flex h-7 items-center justify-between gap-1 px-1.5">{logo}<span className="flex items-center gap-1.5">{links(4)}{cta}</span></span>
      )}
    </span>
  );
}

export function HeaderPanel(p: HeaderPanelProps) {
  const { hi, header, onChange, pages, full } = p;
  const T = (en: string, hin: string) => (hi ? hin : en);
  const LAYOUT: Record<HeaderLayout, [string, string]> = {
    bar: [T("Logo left, pages right", "Logo बाएँ, pages दाएँ"), T("The usual header", "सबसे आम header")],
    split: [T("Logo in the middle", "Logo बीच में"), T("Pages on both sides of it", "Pages दोनों तरफ़")],
    center: [T("Logo on top, pages below", "Logo ऊपर, pages नीचे"), T("Two rows, for a long menu", "दो लाइन, लंबे menu के लिए")],
    strip: [T("With a line for phone and address", "Phone और पते की पट्टी के साथ"), T("A thin dark line above the header", "Header के ऊपर पतली गहरी पट्टी")],
    lean: [T("Logo and button only", "सिर्फ़ logo और बटन"), T("Pages open from the menu button", "Pages menu बटन से खुलें")],
  };
  const steps = [
    ...(full ? [{ k: "design", name: T("Design", "Design"), sub: T("How the header is laid out", "Header कैसा दिखे") }] : []),
    { k: "logo", name: T("Logo & name", "Logo और नाम"), sub: T("What stands at the left of the header", "Header में सबसे पहले क्या दिखे") },
    { k: "menu", name: p.dropdowns ? T("Menu & dropdowns", "Menu और dropdown") : T("Menu", "Menu"), sub: p.dropdowns ? T("Order of pages, their names, dropdowns", "Pages का क्रम, नाम, dropdown") : T("Order of pages and their names", "Pages का क्रम और नाम") },
    ...(full ? [{ k: "line", name: T("Line on top", "ऊपर की पट्टी"), sub: T("One line of news or an offer above the header", "Header के ऊपर offer या ख़बर की एक लाइन") }] : []),
    ...(full ? [{ k: "button", name: T("Button", "बटन"), sub: T("The button at the right of the header", "Header के दाएँ का बटन") }] : []),
  ];
  const [guided, setGuided] = useState(false);
  const [at, setAtRaw] = useState(0);
  const setAt = (n: number) => { setAtRaw(n); try { sessionStorage.setItem(GUIDE_AT, String(n)); } catch { /* ignore */ } };
  const [openK, setOpenK] = useState(steps[0].k);
  // The first visit to this panel on a website whose header was never set walks the steps one by one.
  useEffect(() => {
    let done = false, was = -1;
    try { done = !!localStorage.getItem(GUIDE_KEY); const v = sessionStorage.getItem(GUIDE_AT); if (v !== null) was = Math.max(0, Math.min(steps.length - 1, Number(v) || 0)); } catch { /* private window */ }
    /* eslint-disable react-hooks/set-state-in-effect -- read once from the browser after the first paint */
    if (!done && (was >= 0 || !header)) { setGuided(true); if (was > 0) setAtRaw(was); }
    /* eslint-enable react-hooks/set-state-in-effect */
    // eslint-disable-next-line react-hooks/exhaustive-deps -- decided once, when the panel opens
  }, []);
  const stopTimer = () => { if (timer.current) { clearTimeout(timer.current); timer.current = null; } };
  const endGuide = () => { stopTimer(); try { localStorage.setItem(GUIDE_KEY, "1"); sessionStorage.removeItem(GUIDE_AT); } catch { /* ignore */ } setGuided(false); setOpenK(steps[Math.min(at, steps.length - 1)].k); };
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const next = () => { stopTimer(); if (at >= steps.length - 1) endGuide(); else setAt(at + 1); };
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  // One place every change goes through: a setting put back to "automatic" leaves the header, and a header with nothing set is none.
  const put = (patch: Partial<SiteHeader>) => {
    const n: SiteHeader = { ...(header ?? {}), ...patch };
    (Object.keys(n) as (keyof SiteHeader)[]).forEach((k) => { if (n[k] === undefined) delete n[k]; });
    onChange(Object.keys(n).length ? n : undefined);
  };
  const draft = menuDraft(pages, header);
  const menu = (m: HeaderMenuItem[]) => put({ menu: m });
  const nameOf = (id: string) => pages.find((x) => x.id === id)?.label ?? id;
  const groups = draft.filter((it): it is Extract<HeaderMenuItem, { group: string }> => "group" in it);

  const body: Record<string, ReactNode> = {
    design: (
      <div className="space-y-2.5">
        <div className="grid grid-cols-2 gap-2">
          {HEADER_LAYOUTS.map((id) => {
            const on = (header?.layout ?? "") === id;
            const now = !header?.layout && p.autoLayout === id;
            return (
              <button key={id} type="button" aria-pressed={on} onClick={() => { put({ layout: id }); if (guided && at === 0) { stopTimer(); timer.current = setTimeout(() => { timer.current = null; setAt(1); }, 700); } }}
                className={`grid gap-1.5 rounded-xl border p-2 text-left ${on ? "border-brand bg-brand-soft/50 ring-1 ring-brand" : "border-border hover:bg-brand-soft/30"}`}>
                <Sketch id={id} />
                <span className="text-[12.5px] font-semibold leading-tight text-ink">{LAYOUT[id][0]}{now && <span className="ml-1 rounded bg-ink/10 px-1 text-[10px] font-semibold text-muted">{T("now", "अभी")}</span>}</span>
                <span className="text-[11px] leading-tight text-muted">{LAYOUT[id][1]}</span>
              </button>
            );
          })}
        </div>
        {header?.layout && <button type="button" className="text-[12px] font-semibold text-brand-ink hover:underline" onClick={() => put({ layout: undefined })}>{T("Back to the design's own header", "Design का अपना header वापस")}</button>}
        <label className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2">
          <span className="text-[13px]">{T("Header stays on top while scrolling", "Scroll करते समय header ऊपर टिका रहे")}</span>
          <input type="checkbox" className="h-5 w-5" checked={header?.sticky !== false} onChange={(e) => put({ sticky: e.target.checked ? undefined : false })} />
        </label>
      </div>
    ),
    logo: (
      <div className="space-y-2.5">
        {!p.logoShown ? <p className="rounded-lg bg-brand-soft/40 px-3 py-2 text-[11.5px] text-muted">{T("This design writes your business name in its header, not a logo picture.", "यह design header में logo की जगह आपका नाम लिखता है।")}</p> : <div className="flex items-center gap-3">
          <span className="grid h-14 w-24 shrink-0 place-items-center overflow-hidden rounded-lg border border-border bg-white">
            {/* eslint-disable-next-line @next/next/no-img-element -- a small preview of the owner's own upload */}
            {p.logoUrl ? <img src={p.logoUrl} alt="" className="max-h-full max-w-full object-contain" /> : <span className="px-1 text-center text-[10px] text-muted">{T("No logo: the name is shown", "Logo नहीं: नाम दिखता है")}</span>}
          </span>
          <div className="flex flex-wrap gap-2">
            <label className={`${BTN} cursor-pointer`}>{p.logoUrl ? T("Change logo", "Logo बदलें") : T("Upload logo", "Logo डालें")}
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => { p.onLogo(e.target.files?.[0] ?? null); e.target.value = ""; }} />
            </label>
            {p.logoUrl && <button type="button" className={BTN} onClick={p.onLogoClear}>{T("Show the name instead", "Logo हटाकर नाम दिखाएँ")}</button>}
          </div>
        </div>}
        {p.logoNote}
        <label className="block text-[12px] font-semibold text-muted">{T("Business name", "बिज़नेस का नाम")}
          <NameField value={p.name} onCommit={p.onName} />
        </label>
        <p className="text-[11px] text-muted">{T("The name changes everywhere on the website and the card.", "नाम website और card पर हर जगह बदलेगा।")}</p>
      </div>
    ),
    menu: (
      <div className="space-y-2">
        <p className="text-[12px] text-muted">{T("Home is always first. Use the arrows to move a page, type a shorter name for the menu, or hide a page from the menu (the page stays on the website).", "Home हमेशा पहले रहता है। तीर से page आगे-पीछे करें, menu के लिए छोटा नाम लिखें, या page को menu से छुपाएँ (page website पर रहेगा)।")}</p>
        {draft.length === 0 && <p className="rounded-lg border border-dashed border-border px-3 py-3 text-[12.5px] text-muted">{T("This website has only its home page. Add a page first.", "इस website पर अभी सिर्फ़ home page है। पहले एक page जोड़ें।")}</p>}
        {draft.map((it, i) => ("group" in it ? (
          <div key={`g-${it.id}`} className="space-y-1.5 rounded-xl border border-brand/40 bg-brand-soft/25 p-2">
            <div className="flex items-center gap-1.5">
              <ChevronDown className="h-4 w-4 shrink-0 text-brand-ink" />
              <input className={FIELD} value={it.group} maxLength={HEADER_LIMITS.label} aria-label={T("Dropdown name", "Dropdown का नाम")} placeholder={T("Dropdown name", "Dropdown का नाम")} onChange={(e) => menu(menuOps.renameGroup(draft, it.id, e.target.value))} />
              <button type="button" className={IB} aria-label={T("Move up", "ऊपर")} disabled={i === 0} onClick={() => menu(menuOps.move(draft, i, -1))}><ArrowUp className="h-4 w-4" /></button>
              <button type="button" className={IB} aria-label={T("Move down", "नीचे")} disabled={i === draft.length - 1} onClick={() => menu(menuOps.move(draft, i, 1))}><ArrowDown className="h-4 w-4" /></button>
              <button type="button" className={IB} aria-label={T("Remove this dropdown", "यह dropdown हटाएँ")} title={T("Remove the dropdown — its pages stay in the menu", "Dropdown हटाएँ — उसके pages menu में रहेंगे")} onClick={() => menu(menuOps.removeGroup(draft, it.id))}><Trash2 className="h-4 w-4" /></button>
            </div>
            {it.items.length === 0 && <p className="px-1 text-[11.5px] text-muted">{T("Empty. Use “Put in dropdown” on a page below to move it here; an empty dropdown is not shown.", "खाली है। नीचे किसी page पर “Dropdown में डालें” चुनें; खाली dropdown website पर नहीं दिखता।")}</p>}
            {it.items.map((c, k) => (
              <div key={c.page} className="ml-5 flex items-center gap-1.5">
                <input className={FIELD} value={c.label ?? ""} maxLength={HEADER_LIMITS.label} placeholder={nameOf(c.page)} aria-label={nameOf(c.page)} onChange={(e) => menu(menuOps.label(draft, c.page, e.target.value))} />
                <button type="button" className={IB} aria-label={T("Move up", "ऊपर")} disabled={k === 0} onClick={() => menu(menuOps.moveChild(draft, it.id, k, -1))}><ArrowUp className="h-4 w-4" /></button>
                <button type="button" className={IB} aria-label={T("Move down", "नीचे")} disabled={k === it.items.length - 1} onClick={() => menu(menuOps.moveChild(draft, it.id, k, 1))}><ArrowDown className="h-4 w-4" /></button>
                <button type="button" className={`${BTN} shrink-0 px-2 py-1.5 text-[11.5px]`} onClick={() => menu(menuOps.place(draft, c.page, ""))}>{T("Take out", "बाहर करें")}</button>
              </div>
            ))}
          </div>
        ) : (
          <div key={it.page} className={`flex flex-wrap items-center gap-1.5 rounded-xl border border-border p-2 ${it.off ? "opacity-60" : ""}`}>
            <input className={`${FIELD} min-w-0 flex-1`} value={it.label ?? ""} maxLength={HEADER_LIMITS.label} placeholder={nameOf(it.page)} aria-label={nameOf(it.page)} onChange={(e) => menu(menuOps.label(draft, it.page, e.target.value))} />
            <button type="button" className={IB} aria-label={T("Move up", "ऊपर")} disabled={i === 0} onClick={() => menu(menuOps.move(draft, i, -1))}><ArrowUp className="h-4 w-4" /></button>
            <button type="button" className={IB} aria-label={T("Move down", "नीचे")} disabled={i === draft.length - 1} onClick={() => menu(menuOps.move(draft, i, 1))}><ArrowDown className="h-4 w-4" /></button>
            <button type="button" className={IB} aria-pressed={!it.off} aria-label={it.off ? T("Hidden from the menu — tap to show", "Menu से छुपा है — दिखाने के लिए tap करें") : T("Shown in the menu — tap to hide", "Menu में दिखता है — छुपाने के लिए tap करें")} title={it.off ? T("Hidden from the menu", "Menu से छुपा है") : T("Shown in the menu", "Menu में दिखता है")} onClick={() => menu(menuOps.off(draft, it.page, !it.off))}>{it.off ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
            {p.dropdowns && groups.length > 0 && (
              <select className="h-8 max-w-[9.5rem] rounded-lg border border-border bg-surface px-1.5 text-[12px]" value="" aria-label={T("Put in dropdown", "Dropdown में डालें")} onChange={(e) => { if (e.target.value) menu(menuOps.place(draft, it.page, e.target.value)); }}>
                <option value="">{T("Put in dropdown…", "Dropdown में डालें…")}</option>
                {groups.map((g) => <option key={g.id} value={g.id}>{g.group || T("Dropdown", "Dropdown")}</option>)}
              </select>
            )}
          </div>
        )))}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {p.dropdowns && <button type="button" className={BTN} disabled={groups.length >= 6 || draft.length === 0 || draft.length >= HEADER_LIMITS.items} onClick={() => menu(menuOps.addGroup(draft, T("More", "और")))}><Plus className="h-4 w-4" />{T("Add a dropdown", "Dropdown जोड़ें")}</button>}
          {header?.menu && <button type="button" className="text-[12px] font-semibold text-brand-ink hover:underline" onClick={() => put({ menu: undefined })}>{T("Back to the automatic menu", "अपने-आप वाला menu वापस")}</button>}
        </div>
        {p.dropdowns && <p className="text-[11px] text-muted">{T("A dropdown: 1. Add a dropdown and name it. 2. On each page that belongs in it, choose “Put in dropdown”. More than 6 lines? The rest go under “More” by themselves.", "Dropdown बनाना: 1. “Dropdown जोड़ें” दबाकर नाम लिखें। 2. जिस page को उसमें रखना है उस पर “Dropdown में डालें” चुनें। 6 से ज़्यादा लाइन हों तो बाकी अपने-आप “More” में चली जाती हैं।")}</p>}
      </div>
    ),
    line: (
      <div className="space-y-2">
        <p className="rounded-lg border border-border px-3 py-2 text-[13px]">{p.lineText ? <><span className="text-[11px] font-semibold text-muted">{T("Showing now: ", "अभी दिख रही है: ")}</span>{p.lineText}</> : <span className="text-muted">{T("No line on top right now.", "अभी ऊपर कोई लाइन नहीं है।")}</span>}</p>
        <button type="button" className={BTN} onClick={p.onLine}>{p.lineText ? T("Change the line", "लाइन बदलें") : T("Add a line (offer or news)", "लाइन जोड़ें (offer या ख़बर)")} →</button>
        <p className="text-[11px] text-muted">{T("It opens “Announcement bar”. For the phone number and address on top, choose the design “With a line for phone and address”.", "यह “Announcement bar” खोलता है। ऊपर phone और पता दिखाना हो तो design में “Phone और पते की पट्टी के साथ” चुनें।")}</p>
      </div>
    ),
    button: (() => {
      const kind = header?.cta?.kind ?? "";
      const opts: [HeaderCtaKind | "", string, boolean][] = [
        ["", T("Automatic", "अपने-आप"), true],
        ["whatsapp", "WhatsApp", p.hasWa],
        ["call", T("Call", "Call"), p.hasPhone],
        ["page", T("Open a page", "कोई page खोले"), pages.length > 0],
        ["none", T("No button", "बटन नहीं"), true],
      ];
      return (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {opts.map(([k, label, ok]) => (
              <button key={k || "auto"} type="button" disabled={!ok} aria-pressed={kind === k} title={ok ? undefined : T("Add this number in Business info first", "पहले Business info में यह number जोड़ें")}
                onClick={() => put({ cta: k === "" ? undefined : k === "page" ? { kind: "page", page: header?.cta?.page && pages.some((x) => x.id === header.cta!.page) ? header.cta.page : pages[0].id, ...(header?.cta?.label ? { label: header.cta.label } : {}) } : { kind: k, ...(header?.cta?.label && k !== "none" ? { label: header.cta.label } : {}) } })}
                className={`rounded-full border px-3 py-1.5 text-[12.5px] font-semibold disabled:opacity-40 ${kind === k ? "border-brand bg-brand text-white" : "border-border text-ink hover:bg-brand-soft/40"}`}>{label}</button>
            ))}
          </div>
          {kind === "page" && (
            <label className="block text-[12px] font-semibold text-muted">{T("Which page", "कौन सा page")}
              <select className={`${FIELD} mt-1`} value={pages.some((x) => x.id === header?.cta?.page) ? header!.cta!.page : ""} onChange={(e) => { if (e.target.value) put({ cta: { ...header!.cta!, page: e.target.value } }); }}>
                {!pages.some((x) => x.id === header?.cta?.page) && <option value="">{T("That page is gone — choose a page", "वह page अब नहीं है — page चुनें")}</option>}
                {pages.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
              </select>
            </label>
          )}
          {kind && kind !== "none" && (
            <label className="block text-[12px] font-semibold text-muted">{T("Words on the button (optional)", "बटन पर लिखे शब्द (ज़रूरी नहीं)")}
              <input className={`${FIELD} mt-1`} maxLength={HEADER_LIMITS.cta} value={header?.cta?.label ?? ""} placeholder={kind === "call" ? T("Call", "कॉल") : kind === "page" ? nameOf(header?.cta?.page ?? "") : T("Enquire", "पूछें")} onChange={(e) => { const { label: _l, ...rest } = header!.cta!; void _l; put({ cta: e.target.value ? { ...rest, label: e.target.value } : rest }); }} />
            </label>
          )}
          <p className="text-[11px] text-muted">{kind ? T("Your button shows from the top of every page; on a phone it is inside the menu.", "आपका बटन हर page पर ऊपर से दिखेगा; phone पर यह menu के अंदर रहता है।") : T("Automatic: WhatsApp (or Call), shown once the visitor scrolls past the banner.", "अपने-आप: WhatsApp (या Call), banner के नीचे जाने पर दिखता है।")}</p>
        </div>
      );
    })(),
  };

  if (guided) {
    const st = steps[Math.min(at, steps.length - 1)];
    return (
      <section className="space-y-3 rounded-2xl border border-border bg-surface p-3.5 shadow-[0_1px_2px_rgba(16,24,40,0.06),0_12px_28px_-10px_rgba(16,24,40,0.18)]">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[12px] font-semibold text-brand-ink">{T(`Step ${at + 1} of ${steps.length}`, `चरण ${at + 1} / ${steps.length}`)}</p>
          <button type="button" className="text-[12px] font-semibold text-muted hover:underline" onClick={endGuide}>{T("See all at once", "सब एक साथ देखें")}</button>
        </div>
        <div className="flex gap-1" aria-hidden="true">{steps.map((s, i) => <span key={s.k} className={`h-1 flex-1 rounded-full ${i <= at ? "bg-brand" : "bg-border"}`} />)}</div>
        <div><p className="text-[15px] font-semibold text-ink">{st.name}</p><p className="text-[12px] text-muted">{st.sub}</p></div>
        {body[st.k]}
        <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
          <button type="button" className={BTN} disabled={at === 0} onClick={() => { stopTimer(); setAt(at - 1); }}>{T("← Back", "← पीछे")}</button>
          <div className="flex items-center gap-2">
            {at < steps.length - 1 && <button type="button" className="text-[12.5px] font-semibold text-muted hover:underline" onClick={next}>{T("Skip", "छोड़ें")}</button>}
            <button type="button" className="inline-flex items-center justify-center rounded-lg grad-brand px-4 py-2 text-[13px] font-semibold text-white" onClick={next}>{at >= steps.length - 1 ? T("Done", "हो गया") : T("Next →", "आगे →")}</button>
          </div>
        </div>
      </section>
    );
  }
  return (
    <section className="space-y-2 rounded-2xl border border-border bg-surface p-3.5 shadow-[0_1px_2px_rgba(16,24,40,0.06),0_12px_28px_-10px_rgba(16,24,40,0.18)]">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold">{T("Header — the strip at the top", "Header — सबसे ऊपर की पट्टी")}</p>
        <button type="button" className="text-[12px] font-semibold text-brand-ink hover:underline" onClick={() => { try { localStorage.removeItem(GUIDE_KEY); } catch { /* ignore */ } setAt(0); setGuided(true); }}>{T("Guide me step by step", "एक-एक करके पूछें")}</button>
      </div>
      {!full && <p className="rounded-lg bg-brand-soft/40 px-3 py-2 text-[11.5px] text-muted">{T("This design has its own header: here you set the logo, the name and the menu. Its layout and button are part of the design.", "इस design का अपना header है: यहाँ logo, नाम और menu बदलें। उसका layout और बटन design का हिस्सा हैं।")}</p>}
      {steps.map((s, i) => {
        const on = openK === s.k;
        return (
          <div key={s.k} className="rounded-xl border border-border">
            <button type="button" aria-expanded={on} onClick={() => setOpenK(on ? "" : s.k)} className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand-soft text-[12px] font-bold text-brand-ink">{i + 1}</span>
              <span className="min-w-0 flex-1"><span className="block text-[13.5px] font-semibold text-ink">{s.name}</span><span className="block truncate text-[11.5px] text-muted">{s.sub}</span></span>
              <ChevronDown className={`h-4 w-4 shrink-0 text-muted transition-transform ${on ? "rotate-180" : ""}`} />
            </button>
            {on && <div className="border-t border-border p-3">{body[s.k]}</div>}
          </div>
        );
      })}
    </section>
  );
}

/** The business name: typed freely, kept when the field is left (a name is not written letter by letter into the whole website). */
function NameField({ value, onCommit }: { value: string; onCommit: (v: string) => void }) {
  const [v, setV] = useState(value);
  const [seen, setSeen] = useState(value);
  if (seen !== value) { setSeen(value); setV(value); }
  return <input className={`${FIELD} mt-1`} maxLength={60} value={v} onChange={(e) => setV(e.target.value)} onBlur={() => { if (v.trim() && v.trim() !== value) onCommit(v.trim()); else setV(value); }} />;
}
