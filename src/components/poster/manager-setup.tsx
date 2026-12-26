"use client";
// AI Manager → setup, one small step at a time (owner, 24 Dec 2026: "ui easy to understand, setup easy banao"). Only the next step is open;
// a finished one shows what was filled and can be opened again. Nothing is sent to anybody until the last step is switched on.
import { useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, Loader2, Plus } from "lucide-react";
import { useT } from "@/lib/poster-i18n";
import { deskHref } from "@/lib/manager-place";
import { BIZ_KITS } from "@/lib/ai-manager-kits";
import { stdDept } from "@/lib/ai-manager-depts";
import { nextStep, niceNumber, setupState, type Step } from "@/lib/ai-manager-setup";
import type { Watch } from "@/lib/ai-manager-biz-calc";
import type { MgrDept, MgrPerson, MgrRole, MgrSettings, MgrUnit } from "@/lib/ai-manager";
import { ManagerLine, SameNumber } from "@/components/poster/manager-line";
import { Toggle } from "@/components/poster/automations";

type Act = (action: string, json: Record<string, unknown>, done?: string) => Promise<boolean>;
const box = "w-full rounded-xl border border-border bg-bg px-3 py-2.5 text-sm outline-none focus:border-brand";
const btn = "inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60";
const ghost = "inline-flex items-center justify-center gap-1.5 rounded-xl border border-border px-4 py-2.5 text-sm font-semibold disabled:opacity-60";
const chip = (on: boolean) => `rounded-full border px-3 py-1.5 text-xs font-semibold ${on ? "border-brand bg-brand text-white" : "border-border bg-surface2 text-ink"}`;
const hourLabel = (h: number) => `${((h + 11) % 12) + 1}:00 ${h < 12 ? "AM" : "PM"}`;

const WATCH: { key: "leads" | "stock" | "payments" | "sales"; en: string; hi: string; enSub: string; hiSub: string }[] = [
  { key: "leads", en: "New leads and late follow-ups", hi: "नई lead और छूटे follow-up", enSub: "Tells the sales team whom to call today.", hiSub: "Sales को रोज़ बताए कि आज किससे बात करनी है।" },
  { key: "stock", en: "Low stock", hi: "कम पड़ता माल", enSub: "Asks the purchase team for the supplier's rate. Ordering waits for your yes.", hiSub: "Purchase से supplier का rate पुछवाए। Order आपकी हाँ के बाद।" },
  { key: "payments", en: "Money customers owe", hi: "ग्राहकों से बकाया पैसा", enSub: "Asks the accounts team to call for unpaid bills.", hiSub: "Accounts से बकाया bill वालों को call करवाए।" },
  { key: "sales", en: "Every new sale", hi: "हर नई बिक्री", enSub: "Gives the delivery, and gets the installation city asked.", hiSub: "Delivery का काम दे और installation का शहर पुछवाए।" },
];
/** What it may find in the books and the CRM and give by itself. */
export function ManagerWatch({ watch, busy, act }: { watch: Watch; busy: string; act: Act }) {
  const { lang } = useT(); const hi = lang !== "en";
  return (
    <ul className="divide-y divide-border">
      {WATCH.map((w) => (
        <li key={w.key} className="flex items-center gap-3 py-2.5">
          <div className="min-w-0 flex-1"><p className="text-sm font-semibold">{hi ? w.hi : w.en}</p><p className="text-xs text-muted">{hi ? w.hiSub : w.enSub}</p></div>
          <Toggle on={watch[w.key] === true} busy={busy === "watch"} label={hi ? w.hi : w.en} onClick={() => void act("watch", { watch: { ...watch, [w.key]: !watch[w.key] } })} />
        </li>
      ))}
    </ul>
  );
}

export function ManagerSetup({ settings, people, depts, roles, units, ownNumber, busy, act, reload }: { settings: MgrSettings; people: MgrPerson[]; depts: MgrDept[]; roles: MgrRole[]; units: MgrUnit[]; ownNumber: boolean; busy: string; act: Act; reload: () => Promise<void> }) {
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const watch = settings.watch ?? {}, line = settings.line_phone ?? "";
  const steps = setupState({ line_phone: line, owner_phone: settings.owner_phone, enabled: settings.enabled, watch, depts: depts.length, people, ownNumber });
  const next = nextStep(steps), ready = steps.every((s) => s.done || s.key === "on");
  const [picked, setPicked] = useState<Step | "none" | "">("");      // "" = follow the next undone step
  const shown = picked || next;
  const [phone, setPhone] = useState(settings.owner_phone.replace(/^\+91/, ""));
  const [times, setTimes] = useState({ morning_hour: settings.morning_hour, checkin_hour: settings.checkin_hour, report_hour: settings.report_hour });
  const [kit, setKit] = useState({ id: "", name: units[0]?.name ?? "" });
  const [who, setWho] = useState({ name: "", phone: "", dept_ids: [] as string[] });
  const active = people.filter((p) => p.active), done = steps.filter((s) => s.done).length;
  const save = (json: Record<string, unknown>) => act("settings", { ...settings, ...json });
  const go = () => setPicked("");
  // A standard team is shown in the owner's language; a name they typed stays as typed.
  const teamName = (x: MgrDept) => { const std = stdDept(x.kind); return hi && std && std.en === x.name ? std.hi : x.name; };
  const deptsOf = (id: string) => roles.filter((r) => r.person_id === id).map((r) => depts.find((x) => x.id === r.dept_id)).filter((x): x is MgrDept => !!x).map(teamName).join(", ");
  const clash = line ? people.find((p) => p.active && p.phone === line) : undefined;
  const kitDef = BIZ_KITS.find((k) => k.id === kit.id);

  const text: Record<Step, { title: string; sub: string; value: string }> = {
    line: { title: T("Give the AI Manager a WhatsApp number", "AI Manager को WhatsApp number दें"), sub: T("Like a new member of staff, with a number of their own. Only you and your team talk to it, never customers. Keep the phone with you.", "जैसे नया आदमी रखा हो, उसका अपना number। इस पर सिर्फ़ आप और आपके लोग बात करेंगे, ग्राहक नहीं। Phone अपने पास रखें।"), value: line ? niceNumber(line) : T("Business number", "Business number") },
    you: { title: T("Your own number", "आपका अपना number"), sub: T("It reports to you here, and you ask and order from here.", "इस पर वो आपको report देगा, और यहीं से आप पूछेंगे या काम बताएँगे।"), value: niceNumber(settings.owner_phone) },
    teams: { title: T("What do you run?", "आपका काम क्या है?"), sub: T("Pick it. The teams and their daily work are made by themselves; you can change them later.", "चुनिए। टीमें और उनका रोज़ का काम अपने आप बन जाएगा, बाद में बदल सकते हैं।"), value: T(`${depts.length} teams`, `${depts.length} टीमें`) },
    people: { title: T("Your people", "आपके लोग"), sub: T("Name, WhatsApp number, and what they look after. They need no app.", "नाम, WhatsApp number और कौन सा काम संभालते हैं। उन्हें कोई app नहीं चाहिए।"), value: active.map((p) => p.name).join(", ") },
    watch: { title: T("What should it look after by itself?", "वो खुद क्या-क्या देखे?"), sub: T("It reads your bills, stock and customers and gives the work itself. Switch on what you want.", "वो आपके bill, stock और ग्राहक देखकर खुद काम देगा। जो चाहिए, चालू करें।"), value: WATCH.filter((w) => watch[w.key]).map((w) => (hi ? w.hi : w.en)).join(", ") || T("Nothing by itself", "खुद से कुछ नहीं") },
    on: { title: T("Try it, then switch it on", "जाँचें और चालू करें"), sub: T("First a message comes to you alone. Your people get messages only after you switch it on.", "पहले message सिर्फ़ आपको आएगा। लोगों को message तभी जाएँगे जब आप चालू करेंगे।"), value: T("On", "चालू") },
  };

  const body: Record<Step, React.ReactNode> = {
    line: <><ManagerLine linePhone={line} people={people} busy={busy} act={act} reload={reload} onBusiness={line ? undefined : () => void act("watch", { watch: { ...watch, line: "business" } }).then(go)} />{line && <button type="button" onClick={go} className={`${btn} mt-3`}>{T("Next", "आगे")}</button>}</>,
    you: (
      <form onSubmit={(e) => { e.preventDefault(); void save({ owner_phone: phone }).then((ok) => ok && go()); }} className="grid grid-cols-[1fr_auto] gap-2">
        <input value={phone} onChange={(e) => setPhone(e.target.value)} required inputMode="tel" aria-label={T("Your own number", "आपका अपना number")} placeholder="98765 43210" className={box} />
        <button disabled={busy === "settings"} className={btn}>{busy === "settings" ? <Loader2 className="h-4 w-4 animate-spin" /> : T("Save", "Save करें")}</button>
      </form>
    ),
    teams: depts.length > 0 && shown === "teams" && !kit.id ? (
      <><p className="mb-3 flex flex-wrap gap-1.5">{depts.map((x) => <span key={x.id} className="rounded-full bg-surface2 px-3 py-1.5 text-xs font-semibold">{teamName(x)}</span>)}</p>
        <p className="mb-3 text-xs text-muted"><Link href={deskHref("people")} className="font-semibold text-brand-ink underline">{T("Add or change teams", "टीम जोड़ें या बदलें")}</Link></p><button type="button" onClick={go} className={btn}>{T("This is right", "यही ठीक है")}</button></>
    ) : (
      <>
        <div className="flex flex-wrap gap-1.5">{BIZ_KITS.map((k) => <button type="button" key={k.id} aria-pressed={kit.id === k.id} onClick={() => setKit({ ...kit, id: kit.id === k.id ? "" : k.id })} className={chip(kit.id === k.id)}>{k.emoji} {T(k.en, k.hi)}</button>)}</div>
        {kitDef && (
          <form onSubmit={(e) => { e.preventDefault(); void act("kit_apply", { kit: kit.id, unit_id: units.find((u) => u.name === kit.name)?.id ?? "", name: kit.name }).then((ok) => { if (ok) { setKit({ ...kit, id: "" }); go(); } }); }} className="mt-3 space-y-2">
            <p className="text-xs text-muted">{T("Teams", "टीमें")}: {kitDef.teams.map((t) => t.name).join(", ")}</p>
            <div className="grid grid-cols-[1fr_auto] gap-2"><input value={kit.name} onChange={(e) => setKit({ ...kit, name: e.target.value })} required minLength={2} placeholder={T("Your business name", "आपके business का नाम")} className={box} /><button disabled={busy === "kit_apply"} className={btn}>{busy === "kit_apply" ? <Loader2 className="h-4 w-4 animate-spin" /> : T("Make it", "बना दें")}</button></div>
          </form>
        )}
      </>
    ),
    people: (
      <>
        {active.length > 0 && <ul className="mb-3 divide-y divide-border rounded-xl bg-surface2 px-3">{active.map((p) => <li key={p.id} className="py-2 text-sm"><b>{p.name}</b> <span className="text-muted">· {niceNumber(p.phone)}{deptsOf(p.id) ? ` · ${deptsOf(p.id)}` : p.cities ? ` · 📍 ${p.cities}` : ""}</span></li>)}</ul>}
        {clash && <div className="mb-3"><SameNumber person={clash} busy={busy} act={act} /></div>}
        <form onSubmit={(e) => { e.preventDefault(); void act("person_add", { ...who, checkin: true }, T("Added.", "जोड़ दिया।")).then((ok) => ok && setWho({ name: "", phone: "", dept_ids: [] })); }} className="grid gap-2 sm:grid-cols-2">
          <input value={who.name} onChange={(e) => setWho({ ...who, name: e.target.value })} required minLength={2} placeholder={T("Name", "नाम")} className={box} />
          <input value={who.phone} onChange={(e) => setWho({ ...who, phone: e.target.value })} required inputMode="tel" placeholder={T("WhatsApp number", "WhatsApp number")} className={box} />
          {depts.length > 0 && <div className="sm:col-span-2"><p className="mb-1.5 text-xs font-semibold text-muted">{T("What do they look after? (one or many)", "क्या संभालते हैं? (एक या कई)")}</p><div className="flex flex-wrap gap-1.5">{depts.map((x) => <button type="button" key={x.id} aria-pressed={who.dept_ids.includes(x.id)} onClick={() => setWho({ ...who, dept_ids: who.dept_ids.includes(x.id) ? who.dept_ids.filter((i) => i !== x.id) : [...who.dept_ids, x.id] })} className={chip(who.dept_ids.includes(x.id))}>{teamName(x)}</button>)}</div></div>}
          <button disabled={busy === "person_add"} className={active.length ? ghost : btn}>{busy === "person_add" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}{T("Add", "जोड़ें")}</button>
          {active.length > 0 && <button type="button" onClick={go} className={btn}>{T("All are added", "सब जुड़ गए, आगे")}</button>}
        </form>
      </>
    ),
    watch: (
      <>
        <ManagerWatch watch={watch} busy={busy} act={act} />
        <div className="mt-2 grid grid-cols-3 gap-2">{([["morning_hour", T("Gives work at", "काम देगा"), 6, 12], ["checkin_hour", T("Asks everyone at", "सबसे पूछेगा"), 13, 22], ["report_hour", T("Reports to you at", "आपको report"), 14, 23]] as const).map(([k, label, from, to]) => (
          <label key={k} className="text-[11px] text-muted">{label}<select value={times[k]} onChange={(e) => setTimes({ ...times, [k]: Number(e.target.value) })} className={`${box} mt-1 px-2`}>{Array.from({ length: to - from + 1 }, (_, i) => from + i).map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}</select></label>
        ))}</div>
        <button type="button" disabled={!!busy} onClick={() => void save(times).then((ok) => ok && act("watch", { watch: { ...watch, set: true } })).then((ok) => ok && go())} className={`${btn} mt-3`}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}{T("Save and next", "Save करें, आगे")}</button>
      </>
    ),
    on: (
      <div className="space-y-3">
        <button type="button" disabled={!settings.owner_phone || busy === "hello"} onClick={() => void act("hello", {}, T("Sent. Look at your WhatsApp, and ask it something.", "भेज दिया। अपना WhatsApp देखें और उससे कुछ पूछकर देखें।"))} className={ghost}>{busy === "hello" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}{T("Send a test message to me", "मुझे जाँच का message भेजें")}</button>
        {ready ? (
          <div className="rounded-xl bg-surface2 p-3 text-sm">
            <p>{T(`From ${hourLabel(settings.morning_hour)} it will write to: ${active.map((p) => p.name).join(", ")}.`, `${hourLabel(settings.morning_hour)} से इन्हें message जाने लगेंगे: ${active.map((p) => p.name).join(", ")}।`)}</p>
            <button type="button" disabled={busy === "settings"} onClick={() => void save({ enabled: true })} className={`${btn} mt-3 w-full`}>{busy === "settings" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}{T("Switch the AI Manager on", "AI Manager चालू करें")}</button>
          </div>
        ) : <p className="text-xs text-muted">{T("Finish the steps above, then the button to switch it on comes here.", "ऊपर के step पूरे करें, फिर चालू करने का button यहीं आएगा।")}</p>}
      </div>
    ),
  };

  return (
    <section className="rounded-2xl border border-border bg-surface p-4">
      <div className="flex items-baseline justify-between gap-2"><h2 className="text-base font-bold">{T("Set up your AI Manager", "AI Manager का setup")}</h2><span className="text-xs font-semibold text-muted">{done}/{steps.length}</span></div>
      <ol className="mt-3 divide-y divide-border">
        {steps.map((s, i) => { const open = shown === s.key, t = text[s.key]; return (
          <li key={s.key} className="py-1">
            <button type="button" aria-expanded={open} onClick={() => setPicked(open ? "none" : s.key)} className="flex w-full items-center gap-3 py-2 text-left">
              <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold ${s.done ? "bg-green-600 text-white" : open ? "bg-brand text-white" : "bg-surface2 text-muted"}`}>{s.done ? <Check className="h-4 w-4" /> : i + 1}</span>
              <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{t.title}</span>{!open && s.done && <span className="block truncate text-xs text-muted">{t.value}</span>}</span>
              <ChevronDown className={`h-4 w-4 shrink-0 text-muted transition ${open ? "rotate-180" : ""}`} />
            </button>
            {open && <div className="pb-3 sm:pl-10"><p className="mb-3 text-sm text-muted">{t.sub}</p>{body[s.key]}</div>}
          </li>); })}
      </ol>
    </section>
  );
}
