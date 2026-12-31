"use client";
// The AI Manager's plan (owner, 30 Dec 2026): a few questions, the manager's own questions, then the plan for the year, the quarter,
// the month and each day. The figures are worked out on the server from the owner's goal or the record (lib/gm-plan.ts); the AI writes
// only the work. Server: /api/manager/plan.
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Loader2, Target, TriangleAlert } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { MGR_TALK } from "@/lib/manager-place";
import { ownKey } from "@/lib/local-reset";
import { MANAGER, useManagerName } from "@/components/poster/manager-name";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { DONE_KEY, changeLine, doneToday, nowOf, reviewLine, withDone, type Fest, type PlanFacts, type PlanState, type Review, type Span } from "@/lib/gm-plan";
import type { GoalRow } from "@/lib/gm-server";

type View = { missing?: boolean; day: string; state: PlanState; suggest: number | null; history_days: number; goals: GoalRow[]; festivals?: Fest[]; last?: Review | null; plain?: boolean; error?: string };
const HERE = "/poster/manager/plan";
const MON_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], MON_HI = ["जन", "फ़र", "मार्च", "अप्रै", "मई", "जून", "जुला", "अग", "सित", "अक्टू", "नव", "दिस"];
const rs = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const box = "w-full rounded-xl border border-border bg-bg px-3 py-2.5 text-base outline-none focus:border-brand";
const btn = "inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl grad-brand px-5 text-sm font-semibold text-white disabled:opacity-60";
const ghost = "inline-flex min-h-[44px] items-center justify-center rounded-xl border border-border px-4 text-sm font-semibold disabled:opacity-60";
type Person = { id: string; name: string; active: boolean };
/** A line of the month's work, given as real work: to somebody of the team (it goes to them as any work given from the desk does) or
 *  into the owner's own list. Nothing happens until a name is tapped. */
function GiveLine({ line, hi }: { line: string; hi: boolean }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const [open, setOpen] = useState(false);
  const [people, setPeople] = useState<Person[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  async function show() {
    setOpen(true); setNote(null);
    if (people) return;
    try { const r = await api<{ people?: Person[] }>("/api/manager", { fresh: true }); setPeople(r.ok ? (r.data.people ?? []).filter((x) => x.active) : []); } catch { setPeople([]); }
  }
  async function give(to: Person | null) {
    setBusy(true); setNote(null);
    try {
      const r = await api<{ error?: string; sent?: boolean }>("/api/manager", { method: "POST", json: to ? { action: "task_add", title: line, person_id: to.id } : { action: "self_add", title: line } });
      if (!r.ok) setNote({ bad: true, text: r.data.error || T("Could not save. Try again.", "Save नहीं हुआ, फिर से करें।") });
      else { setOpen(false); setNote({ text: to ? (r.data.sent ? T(`Given to ${to.name} on WhatsApp.`, `${to.name} को WhatsApp पर दे दिया।`) : T(`Given to ${to.name}. It goes on WhatsApp once the manager's number is linked.`, `${to.name} को दे दिया। Manager का नंबर जुड़ते ही WhatsApp पर जाएगा।`)) : T("Added to your own work.", "आपके अपने काम में जोड़ दिया।") }); }
    } catch { setNote({ bad: true, text: T("No internet right now. Try again.", "अभी internet नहीं है। फिर से करें।") }); }
    setBusy(false);
  }
  return (
    <div className="mt-1">
      {!open && <button type="button" onClick={() => void show()} className="min-h-[36px] text-xs font-semibold text-brand">{T("Give this as work", "इसे काम बनाकर दें")}</button>}
      {open && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" disabled={busy} onClick={() => void give(null)} className="min-h-[40px] rounded-full border border-brand bg-brand-soft px-3 text-xs font-semibold text-brand-ink disabled:opacity-60">{T("My own work", "मेरा अपना काम")}</button>
          {people === null ? <Loader2 className="h-4 w-4 animate-spin text-muted" /> : people.map((x) => <button key={x.id} type="button" disabled={busy} onClick={() => void give(x)} className="min-h-[40px] rounded-full border border-border px-3 text-xs font-semibold disabled:opacity-60">{x.name}</button>)}
          <button type="button" disabled={busy} onClick={() => setOpen(false)} className="min-h-[40px] px-2 text-xs text-muted">{T("Cancel", "रहने दें")}</button>
        </div>
      )}
      {open && people !== null && people.length > 0 && (
        <p className="text-xs text-muted">{T("Tapping a name gives them this work on WhatsApp.", "नाम दबाते ही यह काम उन्हें WhatsApp पर चला जाता है।")}</p>
      )}
      {note && <p role="status" className={`text-xs ${note.bad ? "text-danger" : "text-good"}`}>{note.text}</p>}
    </div>
  );
}

const BLANK: PlanFacts = { year_sale: 0, best: "", sources: "", busy: [], slow: [], budget: 0, note: "" };

export default function ManagerPlanPage() {
  const router = useRouter();
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const mgr = useManagerName() || MANAGER;
  const [v, setV] = useState<View | null>(null);
  const [f, setF] = useState<PlanFacts>(BLANK);
  const [money, setMoney] = useState({ year: "", budget: "" });
  const [answers, setAnswers] = useState<string[]>([]);
  const [edit, setEdit] = useState(false);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [loadErr, setLoadErr] = useState(false);
  // Today's ticks stay on this phone; tomorrow the list is clean again.
  const [done, setDone] = useState<string[]>([]);
  const day = v?.day ?? "";
  useEffect(() => { if (!day) return; try { setDone(doneToday(window.localStorage.getItem(ownKey(DONE_KEY)), day)); } catch { /* private mode: ticks last until the page closes */ } }, [day]);
  const tick = (line: string, on: boolean) => setDone((d) => { const raw = withDone(d, line, on, day); try { window.localStorage.setItem(ownKey(DONE_KEY), raw); } catch { /* as above */ } return doneToday(raw, day); });

  const take = useCallback((d: View) => {
    setV(d);
    const got = d.state?.facts;
    if (got) { setF(got); setMoney({ year: got.year_sale ? String(got.year_sale) : "", budget: got.budget ? String(got.budget) : "" }); }
    setAnswers((d.state?.pending ?? []).map(() => ""));
  }, []);
  const load = useCallback(async () => {
    setLoadErr(false);
    try { const r = await api<View>("/api/manager/plan", { fresh: true }); if (r.ok) take(r.data); else setLoadErr(true); } catch { setLoadErr(true); }
  }, [take]);
  useEffect(() => { (async () => { if (!(await isLoggedIn())) { router.replace(`/login?next=${HERE}`); return; } await load(); })(); }, [router, load]);

  async function act(action: string, json: Record<string, unknown>): Promise<View | null> {
    setBusy(action); setErr("");
    try {
      const r = await api<View>("/api/manager/plan", { method: "POST", json: { action, hi, ...json } });
      setBusy("");
      if (!r.ok) {
        setErr(r.status === 422 ? T("Write what you want to sell in the year. There is too little on record yet for me to work it out.", "साल में कितनी बिक्री चाहिए, यह लिख दीजिए। अभी हिसाब में इतना कम दर्ज है कि यह अपने आप नहीं निकल सकता।")
          : r.status === 429 ? T("Too many tries. Please wait a while.", "बहुत बार कोशिश हो गई। थोड़ी देर रुककर करें।") : T("Could not save. Try again.", "Save नहीं हुआ, फिर से करें।"));
        return null;
      }
      take(r.data); return r.data;
    } catch { setBusy(""); setErr(T("No internet right now. Check your connection and try again.", "अभी internet नहीं है। Connection देखकर फिर कोशिश करें।")); return null; }
  }
  const num = (s: string) => Number(s.replace(/[^\d]/g, "")) || 0;
  async function saveFacts() {
    const d = await act("facts", { facts: { ...f, year_sale: num(money.year), budget: num(money.budget) } });
    if (!d) return;
    setEdit(false);
    // It had nothing to ask: the plan is made straight away.
    if (!d.state.pending.length) await act("make", {});
  }
  async function saveAnswers() {
    const d = await act("answers", { answers });
    if (d && !d.state.pending.length) await act("make", {});
  }
  const toggle = (key: "busy" | "slow", m: number) => setF((x) => {
    const on = x[key].includes(m), other = key === "busy" ? "slow" : "busy";
    return { ...x, [key]: on ? x[key].filter((n) => n !== m) : [...x[key], m], [other]: x[other].filter((n) => n !== m) };
  });

  const head = (
    <div className="flex items-center gap-2">
      <h1 className="min-w-0 flex-1 text-lg font-bold leading-tight"><span className="flex items-center gap-1.5"><Target className="h-5 w-5 text-brand" /> {T("Plan", "योजना")}</span><span className="block truncate text-xs font-medium text-muted">{mgr}</span></h1>
    </div>
  );
  if (!v) return <div className="space-y-4">{head}{loadErr
    ? <div className="space-y-3 py-12 text-center"><p className="text-sm text-danger">{T("Could not open the plan. Please try again.", "योजना नहीं खुली। फिर से कोशिश करें।")}</p><button type="button" onClick={() => void load()} className={btn}>{T("Try again", "फिर से कोशिश करें")}</button></div>
    : <div className="grid place-items-center py-16"><Loader2 className="h-6 w-6 animate-spin text-muted" /></div>}</div>;
  if (v.missing) return <div className="space-y-4">{head}<p className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />{T("This part is not ready for your account yet. Please try again later.", "यह हिस्सा आपके account के लिए अभी तैयार नहीं है। थोड़ी देर बाद देखें।")}</p></div>;

  const s = v.state, p = s.plan, asking = !edit && !!s.facts && s.pending.length > 0, form = edit || !s.facts || (!p && !asking);
  const months = hi ? MON_HI : MON_EN;
  const chips = (key: "busy" | "slow") => (
    <div className="mt-1.5 flex flex-wrap gap-1.5">{months.map((m, i) => { const on = f[key].includes(i + 1); return (
      <button key={m} type="button" aria-pressed={on} onClick={() => toggle(key, i + 1)} className={`min-h-[40px] min-w-[48px] rounded-full border px-3 text-sm ${on ? "border-brand bg-brand-soft font-semibold text-brand-ink" : "border-border"}`}>{m}</button>); })}</div>
  );

  return (
    <div className="space-y-4">
      {head}
      {err && <p role="alert" className="rounded-xl bg-danger/10 p-3 text-sm text-danger">{err}</p>}

      {form && (
        <section className="space-y-4 rounded-2xl border border-border bg-surface p-4">
          <div>
            <h2 className="text-base font-bold">{T("Tell me about your business", "अपने काम के बारे में बताइए")}</h2>
            <p className="mt-0.5 text-sm text-muted">{T("Six short questions. Leave empty what you do not know: I will ask, or work it out from your records.", "छह छोटे सवाल। जो नहीं पता, खाली छोड़ दीजिए: वह पूछ लिया जाएगा, या आपके हिसाब से निकल आएगा।")}</p>
          </div>
          <label className="block text-sm font-semibold">{T("1. How much do you want to sell in the next 12 months?", "1. अगले 12 महीने में कितनी बिक्री चाहिए?")}
            <input inputMode="numeric" value={money.year} onChange={(e) => setMoney((m) => ({ ...m, year: e.target.value }))} placeholder={T("in rupees, e.g. 5000000", "रुपये में, जैसे 5000000")} className={`mt-1.5 font-normal ${box}`} />
            <span className="mt-1 block text-xs font-normal text-muted">{num(money.year) ? rs(num(money.year)) : v.suggest
              ? T(`Leave it empty and I take ${rs(v.suggest)}: your pace of the last ${v.history_days} days over a year, and a fifth more.`, `खाली छोड़ेंगे तो ${rs(v.suggest)} रखा जाएगा: पिछले ${v.history_days} दिन की रफ़्तार से साल भर, और उसमें पाँचवाँ हिस्सा ज़्यादा।`)
              : T("There is too little on record yet for me to decide this for you, so please write it.", "अभी हिसाब में इतना कम दर्ज है कि यह अपने आप तय नहीं हो सकता, इसलिए इसे लिख दीजिए।")}</span>
          </label>
          <label className="block text-sm font-semibold">{T("2. What earns you the most?", "2. सबसे ज़्यादा कमाई किस चीज़ से होती है?")}
            <input value={f.best} maxLength={200} onChange={(e) => setF({ ...f, best: e.target.value })} className={`mt-1.5 font-normal ${box}`} />
          </label>
          <label className="block text-sm font-semibold">{T("3. Where do your customers come from?", "3. ग्राहक कहाँ से आते हैं?")}
            <input value={f.sources} maxLength={200} onChange={(e) => setF({ ...f, sources: e.target.value })} placeholder={T("e.g. walk-in, WhatsApp, old customers, Google", "जैसे दुकान पर आकर, WhatsApp, पुराने ग्राहक, Google")} className={`mt-1.5 font-normal ${box}`} />
          </label>
          <div><p className="text-sm font-semibold">{T("4. Which months run strong?", "4. कौन से महीने तेज़ रहते हैं?")}</p>{chips("busy")}</div>
          <div><p className="text-sm font-semibold">{T("And which run weak?", "और कौन से ढीले?")}</p>{chips("slow")}</div>
          <label className="block text-sm font-semibold">{T("5. How much can you spend on marketing in a month?", "5. Marketing पर महीने का कितना ख़र्च कर सकते हैं?")}
            <input inputMode="numeric" value={money.budget} onChange={(e) => setMoney((m) => ({ ...m, budget: e.target.value }))} placeholder={T("in rupees; leave empty if not decided", "रुपये में; तय नहीं है तो खाली छोड़ें")} className={`mt-1.5 font-normal ${box}`} />
          </label>
          <label className="block text-sm font-semibold">{T("6. Anything else I should know?", "6. और कुछ जो मुझे पता होना चाहिए?")}
            <textarea rows={2} value={f.note} maxLength={400} onChange={(e) => setF({ ...f, note: e.target.value })} className={`mt-1.5 font-normal ${box}`} />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!!busy} onClick={() => void saveFacts()} className={btn}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}{busy === "make" ? T("Making your plan…", "योजना बन रही है…") : busy ? T("Reading your business…", "आपका काम समझा जा रहा है…") : T("Next", "आगे")}</button>
            {edit && <button type="button" disabled={!!busy} onClick={() => setEdit(false)} className={ghost}>{T("Cancel", "रहने दें")}</button>}
          </div>
        </section>
      )}

      {asking && (
        <section className="space-y-4 rounded-2xl border border-border bg-surface p-4">
          <div>
            <h2 className="text-base font-bold">{T("Before I plan, I need to ask you this", "योजना बनाने से पहले मुझे यह पूछना है")}</h2>
            <p className="mt-0.5 text-sm text-muted">{T("A line each is enough. Leave empty what you would rather not answer.", "हर एक का एक line का जवाब काफ़ी है। जो नहीं बताना, खाली छोड़ दें।")}</p>
          </div>
          {s.pending.map((q, i) => (
            <label key={q} className="block text-sm font-semibold">{q}
              <textarea rows={2} maxLength={400} value={answers[i] ?? ""} onChange={(e) => setAnswers((a) => { const n = [...a]; n[i] = e.target.value; return n; })} className={`mt-1.5 font-normal ${box}`} />
            </label>
          ))}
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!!busy} onClick={() => void saveAnswers()} className={btn}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}{busy === "make" ? T("Making your plan…", "योजना बन रही है…") : busy ? T("Reading your answers…", "आपके जवाब पढ़े जा रहे हैं…") : T("Make my plan", "मेरी योजना बनाओ")}</button>
            <button type="button" disabled={!!busy} onClick={() => setEdit(true)} className={ghost}>{T("Change my answers", "मेरे जवाब बदलें")}</button>
          </div>
        </section>
      )}

      {p && !form && !asking && (() => {
        const at = nowOf(p, v.day < p.start ? p.start : v.day), waiting = v.day < p.start;
        const pace = (sp: Span, kind = "sale") => v.goals.find((g) => g.kind === kind && g.from_day === sp.from && g.to_day === sp.to)?.pace;
        const monthPace = at ? pace(at.month) : undefined, leadPace = at ? pace(at.month, "leads") : undefined;
        const span = (label: string, sp: Span, work: string[], give = false) => { const pc = pace(sp); return (
          <section key={label} className="rounded-2xl border border-border bg-surface p-4">
            <div className="flex items-baseline justify-between gap-3"><h2 className="text-sm font-bold">{label}</h2><p className="text-xs text-muted">{sp.from} → {sp.to}</p></div>
            <p className="mt-1 text-xl font-bold">{rs(sp.target)}</p>
            {pc && !pc.early && (
              <>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface2"><div className={`h-full ${pc.behind ? "bg-amber-500" : "bg-brand"}`} style={{ width: `${Math.min(100, Math.max(0, pc.pct))}%` }} /></div>
                <p className="mt-1 text-xs text-muted">{T(`Done ${rs(pc.done)} (${pc.pct}%)`, `हुआ ${rs(pc.done)} (${pc.pct}%)`)}{pc.reached ? T(" · target reached", " · लक्ष्य पूरा") : pc.behind ? T(" · behind", " · पीछे हैं") : ""}</p>
              </>
            )}
            {work.length > 0 && <ul className="mt-3 space-y-2 text-sm">{work.map((w) => <li key={w} className="flex gap-2"><span aria-hidden className="text-brand">•</span><span className="min-w-0 flex-1">{w}{give && <GiveLine line={w} hi={hi} />}</span></li>)}</ul>}
          </section>); };
        return (
          <>
            {v.plain && <p className="rounded-xl bg-surface2 p-3 text-xs text-muted">{T("I could not write the work in my own words just now, so these are plain lines. Tap \"Make it again\" in a while for lines that fit your business.", "अभी आपके काम के हिसाब की lines नहीं बन पाईं, इसलिए ये सीधी-सादी lines हैं। थोड़ी देर बाद \"दोबारा बनाओ\" दबाएँ, तब आपके काम के हिसाब की lines आएँगी।")}</p>}
            {waiting && <p className="rounded-xl bg-brand-soft/50 p-3 text-sm">{T(`This month is nearly over, so the plan begins on ${p.start}. Until then, get the first step done.`, `यह महीना लगभग पूरा हो गया है, इसलिए योजना ${p.start} से शुरू होगी। तब तक पहला क़दम पूरा कर लीजिए।`)}</p>}
            <section className="rounded-2xl border border-brand/30 bg-brand-soft/40 p-4">
              <h2 className="text-sm font-bold">{T("Today", "आज")}</h2>
              {monthPace && !monthPace.early && !monthPace.reached && monthPace.perDay > 0 && <p className="mt-1 text-sm">{T(`To reach this month's target, sell ${rs(monthPace.perDay)} a day (${monthPace.daysLeft} days left).`, `इस महीने का लक्ष्य पूरा करने के लिए रोज़ ${rs(monthPace.perDay)} की बिक्री चाहिए (${monthPace.daysLeft} दिन बाकी)।`)}</p>}
              {leadPace && !leadPace.early && !leadPace.reached && leadPace.perDay > 0 && <p className="mt-1 text-sm">{T(`And ${leadPace.perDay} new enquiries a day.`, `और रोज़ ${leadPace.perDay} नई enquiry।`)}</p>}
              {p.words.first && <p className="mt-2 text-sm font-semibold">{T("First step: ", "पहला क़दम: ")}{p.words.first}</p>}
              <ul className="mt-2 space-y-1 text-sm">{p.words.daily.map((w) => { const on = done.includes(w); return (
                <li key={w}><label className="flex min-h-[44px] cursor-pointer items-center gap-3"><input type="checkbox" checked={on} onChange={(e) => tick(w, e.target.checked)} className="h-5 w-5 shrink-0 accent-[var(--brand,#2f5bf5)]" /><span className={on ? "text-muted line-through" : ""}>{w}</span></label></li>); })}</ul>
              {p.words.daily.length > 0 && done.filter((x) => p.words.daily.includes(x)).length === p.words.daily.length && <p className="mt-1 text-sm font-semibold text-good">{T("Today's work is done.", "आज का काम पूरा हुआ।")}</p>}
              <Link href={MGR_TALK} className="mt-3 inline-flex min-h-[44px] items-center text-sm font-semibold text-brand">{T(`Ask ${mgr} about any of this`, `इसमें से कुछ भी ${mgr} से पूछें`)}</Link>
            </section>
            {v.last && <p className="rounded-xl border border-border bg-surface p-3 text-sm">📅 {reviewLine(v.last, hi)}{changeLine(p.changes?.find((c) => c.month === v.last!.from), hi) ? <span className="mt-1 block text-muted">{changeLine(p.changes?.find((c) => c.month === v.last!.from), hi)}</span> : null}</p>}
            {(v.festivals?.length ?? 0) > 0 && (
              <section className="rounded-2xl border border-border bg-surface p-4"><h2 className="text-sm font-bold">{T("Coming up", "आने वाले त्योहार")}</h2>
                <ul className="mt-2 space-y-1.5 text-sm">{v.festivals!.map((x) => <li key={x.date + x.en} className="flex gap-2"><span aria-hidden>🎉</span><span>{hi ? x.hi : x.en} · {x.date.slice(8, 10)}/{x.date.slice(5, 7)}</span></li>)}</ul>
                <p className="mt-2 text-xs text-muted">{T("Plan an offer and a post for the ones that fit your business.", "जो आपके काम से मेल खाए, उसके लिए offer और post पहले से तय कर लें।")}</p></section>
            )}
            {p.words.weekly.length > 0 && (
              <section className="rounded-2xl border border-border bg-surface p-4"><h2 className="text-sm font-bold">{T("Every week", "हर हफ़्ते")}</h2>
                <ul className="mt-2 space-y-1.5 text-sm">{p.words.weekly.map((w) => <li key={w} className="flex gap-2"><span aria-hidden className="text-brand">•</span><span>{w}</span></li>)}</ul></section>
            )}
            {at && span(T("This month", "यह महीना"), at.month, p.words.month, true)}
            {at && span(T("This quarter", "यह तिमाही"), at.quarter, p.words.quarter)}
            {span(T("The year", "साल"), p.year, p.words.year)}
            {!at && <p className="rounded-xl bg-amber-500/10 p-3 text-sm">{T("The twelve months of this plan are over. Make a new one.", "इस योजना के बारह महीने पूरे हो गए। नई योजना बनाइए।")}</p>}
            {p.words.watch.length > 0 && (
              <section className="rounded-2xl border border-border bg-surface p-4"><h2 className="text-sm font-bold">{T("Watch out for", "इन पर नज़र रखें")}</h2>
                <ul className="mt-2 space-y-1.5 text-sm">{p.words.watch.map((w) => <li key={w} className="flex gap-2"><span aria-hidden>⚠️</span><span>{w}</span></li>)}</ul></section>
            )}
            <section className="rounded-2xl border border-border bg-surface p-4">
              <h2 className="text-sm font-bold">{T("The twelve months", "बारह महीने")}</h2>
              <p className="mt-0.5 text-xs text-muted">{p.basis === "owner" ? T("Your yearly figure, shared out by the days of each month and by your strong and weak months.", "आपका साल का आँकड़ा, हर महीने के दिनों और आपके तेज़ और ढीले महीनों के हिसाब से बाँटा गया।") : T("Worked out from your record of the last weeks (and a fifth more), shared out by your strong and weak months.", "पिछले हफ़्तों के आपके हिसाब से निकाला गया (और पाँचवाँ हिस्सा ज़्यादा), तेज़ और ढीले महीनों के हिसाब से बाँटा गया।")}</p>
              <div className="mt-2 grid grid-cols-3 gap-1.5 text-center sm:grid-cols-4">{p.months.map((m) => (
                <div key={m.from} className={`rounded-xl p-2 ${at && m.from === at.month.from ? "bg-brand-soft" : "bg-surface2"}`}><p className="text-[11px] text-muted">{months[Number(m.from.slice(5, 7)) - 1]} {m.from.slice(2, 4)}</p><p className="text-xs font-bold">{rs(m.target)}</p></div>))}</div>
              {p.leads_month > 0 && <p className="mt-2 text-xs text-muted">{T(`New enquiries to bring in each month: ${p.leads_month}.`, `हर महीने लानी हैं इतनी नई enquiry: ${p.leads_month}।`)}</p>}
            </section>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={!!busy} onClick={() => setEdit(true)} className={ghost}>{T("Change my answers and make it again", "जवाब बदलकर दोबारा बनाओ")}</button>
              <button type="button" disabled={!!busy} onClick={() => void act("make", {})} className={ghost}>{busy === "make" ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}{T("Make it again", "दोबारा बनाओ")}</button>
              <button type="button" disabled={!!busy} onClick={async () => { if (await confirmSheet({ title: T("Remove this plan and its targets?", "यह योजना और इसके लक्ष्य हटा दें?"), body: T("Your answers stay.", "आपके जवाब रहेंगे।"), ok: T("Remove the plan", "योजना हटाएँ"), danger: true, hi })) void act("drop", {}); }} className={`${ghost} text-danger`}>{T("Remove the plan", "योजना हटाएँ")}</button>
            </div>
            <p className="text-xs text-muted">{T(`Made on ${p.made}. The month and the quarter move on by themselves; the targets also show under "Your goals".`, `${p.made} को बनी। महीना और तिमाही अपने आप आगे बढ़ते हैं; लक्ष्य "आपके लक्ष्य" में भी दिखते हैं।`)}</p>
          </>
        );
      })()}
    </div>
  );
}
