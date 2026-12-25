"use client";
// The screen (24 Dec 2026, owner: "ui easy to understand, setup easy banao"): until it is switched on, the setup in six small steps
// (manager-setup.tsx) stands on top; below, five parts: Today, Work, People, Money, Settings. Every card is where it was made for.
// AI Manager (owner, 13 Dec 2026: "mere behalf pe sab kaam kare … SaaS ki tarah sab use kar saken"). The owner adds companies and
// people and gives work; the AI does the following-up on WhatsApp and reports at night (src/lib/ai-manager.ts). One screen, top to
// bottom: switch + today, give work, people, companies with their departments, fixed work, settings, the last report.
// Round 3 (owner, 13 Dec 2026: "badi company jaisa"): a company has departments, a person sits in many, work goes to people and /
// or departments (several lines = several pieces of work), and fixed work repeats daily / weekly / monthly.
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BrainCircuit, Check, ChevronDown, Loader2, Pencil, Plus, Repeat, Send, Trash2, TriangleAlert, X } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { Toggle } from "@/components/poster/automations";
import { ManagerJobs } from "@/components/poster/manager-jobs";
import { ManagerSetup, ManagerWatch } from "@/components/poster/manager-setup";
import { ManagerLine, SameNumber } from "@/components/poster/manager-line";
import { ManagerAsk } from "@/components/poster/manager-ask";
import { ManagerTell, useTellReady } from "@/components/poster/manager-tell";
import { ManagerGm } from "@/components/poster/manager-gm";
import { ManagerFile } from "@/components/poster/manager-file";
import { ManagerEyes } from "@/components/poster/manager-eyes";
import { ManagerTeam } from "@/components/poster/manager-team";
import { ManagerLearn } from "@/components/poster/manager-learn";
import type { MgrSelf, MgrCheckin, MgrDept, MgrDue, MgrDuty, MgrLeave, MgrMetric, MgrMoney, MgrStock, MgrStockMove, MgrPerson, MgrRole, MgrSettings, MgrTask, MgrUnit } from "@/lib/ai-manager";
import { BIZ_KITS } from "@/lib/ai-manager-kits";
import { FREQ_EN, FREQ_HI, STD_DEPTS, STD_METRICS, stdDept } from "@/lib/ai-manager-depts";
import { selfToday, distText, FAR_M, MGR_LANGS, daysOpen, addDays, byCategory, metricLine, partyBalances, prevMonth, salaryLine, scoreLine, toCsv, weekdayOf, CAT_HI, IN_CATS, OUT_CATS, type AttRow, type CrmRow, type NumRow, type PayRow } from "@/lib/ai-manager-calc";

type Tab = "today" | "work" | "people" | "money" | "settings";
type Data = { round9: boolean; missing: boolean; settings: MgrSettings; units: MgrUnit[]; people: MgrPerson[]; tasks: MgrTask[]; checkins: MgrCheckin[]; reports: { day: string; text: string; sent: boolean }[]; alerts: { id: string; text: string; created_at: string }[]; money: MgrMoney[]; dues: MgrDue[]; round2: boolean; depts: MgrDept[]; roles: MgrRole[]; duties: MgrDuty[]; round3: boolean; att: AttRow[]; pay: PayRow[]; weekCheckins: { person_id: string; day: string; answered_at: string | null }[]; round4: boolean; metrics: MgrMetric[]; numbers: NumRow[]; round5: boolean; stock: MgrStock[]; moves: MgrStockMove[]; leaves: MgrLeave[]; round6: boolean; self: MgrSelf[]; round7: boolean; round8?: boolean; crm: CrmRow[]; crmFree: number };
const ATT = [["present", "Present", "हाज़िर"], ["half", "Half day", "आधा दिन"], ["leave", "Leave", "छुट्टी"], ["absent", "Absent", "गैरहाज़िर"]] as const;
const chip = (on: boolean) => `rounded-full border px-3 py-1.5 text-xs font-semibold ${on ? "border-brand bg-brand text-white" : "border-border bg-surface2 text-ink"}`;
const flip = (a: string[], id: string) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id]);
const DAYS_HI = ["रविवार", "सोमवार", "मंगलवार", "बुधवार", "गुरुवार", "शुक्रवार", "शनिवार"], DAYS_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const NO_PERSON = { id: "", name: "", phone: "", role: "", duties: "", unit_id: "", salary: "", week_off: 0, lang: "", ot_rate: "", cities: "", jobs_only: false, dept_ids: [] as string[] };
const rs = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const box = "w-full rounded-xl border border-border bg-bg px-3 py-2.5 text-sm outline-none focus:border-brand";
const btn = "inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60";
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const hours = Array.from({ length: 18 }, (_, i) => i + 6);
const hourLabel = (h: number) => `${((h + 11) % 12) + 1}:00 ${h < 12 ? "AM" : "PM"}`;

function Card({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-surface p-4">
      <h2 className="text-sm font-bold">{title}</h2>
      {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

export default function ManagerPage() {
  const router = useRouter();
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const [d, setD] = useState<Data | null>(null);
  const [tab, setTab] = useState<Tab>("today");
  const [told, setTold] = useState(0);            // counts what was done through the box: the business file reads itself again
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [task, setTask] = useState({ person_ids: [] as string[], dept_ids: [] as string[], everyone: false, need_photo: false, title: "", details: "", due_at: "" });
  const [person, setPerson] = useState(NO_PERSON);
  const [openUnit, setOpenUnit] = useState("");          // the company whose departments are open
  const [deptName, setDeptName] = useState("");
  const [duty, setDuty] = useState({ target: "", title: "", freq: "daily", on_day: 1, need_photo: false });
  const [payMonth, setPayMonth] = useState("");          // "" = this month
  const [pay, setPay] = useState({ person_id: "", kind: "advance", amount: "", note: "" });
  const [unit, setUnit] = useState({ name: "", about: "" });
  const [kit, setKit] = useState({ id: "", unit_id: "", name: "" });
  const [mine, setMine] = useState({ title: "", when: "", repeat: "", on_day: 1, at_hour: "" });
  const [money, setMoney] = useState({ kind: "out", amount: "", unit_id: "", note: "", category: "" });
  const [metric, setMetric] = useState({ dept_id: "", name: "", unit: "", target: "" });
  const [num, setNum] = useState({ person_id: "", metric_id: "", value: "" });
  const [due, setDue] = useState({ kind: "pay", party: "", amount: "", due_on: "", note: "", phone: "", remind: false });
  const [cmp, setCmp] = useState({ customer: "", customer_phone: "", title: "", to: "", need_photo: false });
  const [item, setItem] = useState({ name: "", unit: "", qty: "", low_at: "", unit_id: "" });
  const [mv, setMv] = useState({ id: "", dir: "out", n: "", note: "" });
  const [lv, setLv] = useState({ person_id: "", from_day: "", to_day: "", reason: "" });
  const [st, setSt] = useState<MgrSettings | null>(null);
  const [now, setNow] = useState(0);   // the time of the last load: "late" is worked out from it (render stays pure)

  /** "Tell the manager, it does it" (24 Dec 2026): there once its database step (migration 0129) has run; until then the old Ask box stays. */
  const tellReady = useTellReady();
  const load = useCallback(async () => {
    const r = await api<Data>("/api/manager", { fresh: true });
    if (r.ok) { setD(r.data); setSt(r.data.settings); setNow(Date.now()); }
  }, []);
  useEffect(() => { (async () => { if (!(await isLoggedIn())) { router.replace("/login?next=/poster/manager"); return; } await load(); })(); }, [router, load]);

  async function act(action: string, json: Record<string, unknown>, done?: string) {
    setBusy(action); setErr(""); setMsg("");
    const r = await api<{ ok?: boolean; error?: string; sent?: boolean; made?: number; sentCount?: number; teams?: number; duties?: number; metrics?: number; tech?: string; waiting?: number; empty?: string[]; stats?: Record<string, number | boolean> }>("/api/manager", { method: "POST", json: { action, ...json } });
    setBusy("");
    if (!r.ok) { setErr(r.data.error || T("Could not save. Try again.", "Save नहीं हुआ, फिर से करें।")); return false; }
    if (action === "task_add" && (r.data.made ?? 0) > 1) setMsg(T(`${r.data.made} pieces of work given, ${r.data.sentCount ?? 0} sent on WhatsApp.`, `${r.data.made} काम दिए, ${r.data.sentCount ?? 0} WhatsApp पर भेजे।`) + (r.data.empty?.length ? T(` No one in: ${r.data.empty.join(", ")}.`, ` इनमें कोई आदमी नहीं: ${r.data.empty.join(", ")}।`) : ""));
    else if (action === "task_add") setMsg(r.data.sent ? T("Sent to them on WhatsApp.", "WhatsApp पर भेज दिया।") : T("Saved. It goes on WhatsApp as soon as your WhatsApp is linked.", "Save हो गया। WhatsApp जुड़ते ही भेज दिया जाएगा।"));
    else if (action === "checkin_now") setMsg(T(`Asked ${r.data.stats?.asked ?? 0} people.`, `${r.data.stats?.asked ?? 0} लोगों से पूछ लिया।`));
    else if (action === "complaint_add") setMsg(r.data.sent ? T("Complaint given on WhatsApp.", "शिकायत WhatsApp पर दे दी।") : T("Saved. It goes on WhatsApp as soon as your WhatsApp is linked.", "Save हो गई। WhatsApp जुड़ते ही भेज दी जाएगी।"));
    else if (action === "job_add" && !r.data.tech) setMsg(T("Saved. No technician in this city yet: the job waits, and goes out as soon as you add one.", "Save हो गया। इस शहर में अभी technician नहीं है: जोड़ते ही काम उसे चला जाएगा।"));
    else if (action === "job_add") setMsg(r.data.sent ? T(`Sent to ${r.data.tech} on WhatsApp.`, `${r.data.tech} को WhatsApp पर भेज दिया।`) : T(`Given to ${r.data.tech}. It goes on WhatsApp as soon as your WhatsApp is linked.`, `${r.data.tech} को दे दिया। WhatsApp जुड़ते ही भेज दिया जाएगा।`));
    else if (action === "job_give") setMsg(T(`Given to ${r.data.tech}.`, `${r.data.tech} को दे दिया।`));
    else if ((action === "person_add" || action === "person_edit") && r.data.waiting) setMsg(T(`Saved. ${r.data.waiting} waiting jobs given.`, `Save हो गया। रुके हुए ${r.data.waiting} काम दे दिए।`));
    else if (action === "kit_apply") setMsg(T(`Ready: ${r.data.teams} teams, ${r.data.duties} fixed works, ${r.data.metrics} numbers. Now add your people below and tick their team.`, `तैयार: ${r.data.teams} टीम, ${r.data.duties} तय काम, ${r.data.metrics} अंक। अब नीचे अपने लोग जोड़ें और उनकी टीम चुनें।`));
    else if (action === "report_now") setMsg(T("Report sent to you.", "Report आपको भेज दी।"));
    else if (done) setMsg(done);
    await load();
    return true;
  }

  if (!d || !st) return <div className="grid place-items-center py-20"><Loader2 className="h-6 w-6 animate-spin text-muted" /></div>;
  const unitName = (id: string | null) => d.units.find((u) => u.id === id)?.name ?? "";
  const personName = (id: string | null) => d.people.find((p) => p.id === id)?.name ?? "—";
  const open = d.tasks.filter((t) => t.status === "open" || t.status === "stuck");
  const deptOf = (id: string | null | undefined) => d.depts.find((x) => x.id === id);
  const deptLabel = (x: MgrDept) => `${x.name}${d.units.length > 1 ? ` · ${unitName(x.unit_id)}` : ""}`;
  const deptsOfPerson = (id: string) => d.roles.filter((r) => r.person_id === id).map((r) => deptOf(r.dept_id)).filter((x): x is MgrDept => !!x);
  const membersOf = (id: string) => d.people.filter((p) => d.roles.some((r) => r.dept_id === id && r.person_id === p.id));
  const missed = d.tasks.filter((t) => t.status === "missed");
  const active = d.people.filter((p) => p.active);
  const today = new Date((now || 0) + 5.5 * 3600_000).toISOString().slice(0, 10), thisMonth = today.slice(0, 7), month = payMonth || thisMonth;
  const attOf = (id: string) => d.att.find((a) => a.person_id === id && a.day === today)?.status ?? "";
  const paidPeople = d.people.filter((p) => (p.salary ?? 0) > 0);
  const sheet = paidPeople.map((p) => ({ p, s: salaryLine({ id: p.id, salary: p.salary ?? 0, week_off: p.week_off ?? 0, ot_rate: p.ot_rate ?? 0 }, month, d.att, d.pay, st.paid_leaves ?? 1, today) }));
  const fmt = (m: { unit: string }, n: number) => (m.unit === "₹" ? rs(n) : String(Math.round(n * 100) / 100));
  const deptMembers = (id: string) => active.filter((p) => d.roles.some((r) => r.dept_id === id && r.person_id === p.id));
  const numDepts = d.depts.filter((x) => d.metrics.some((m) => m.dept_id === x.id));
  function downloadMoney() {
    const rows: (string | number)[][] = [["Date", "Company", "In / Out", "Category", "Amount", "Note"], ...d!.money.slice().reverse().map((x) => [x.day, unitName(x.unit_id), x.kind === "in" ? "In" : "Out", x.category ?? "", x.amount, x.note])];
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" })); a.download = `money-${thisMonth}.csv`; a.click(); URL.revokeObjectURL(a.href);
  }
  const scores = active.map((p) => ({ p, s: scoreLine(p.id, d.tasks, d.weekCheckins, d.att, addDays(today, -6), today, now) })).filter((x) => x.s.score !== null).sort((a, b) => (b.s.score ?? 0) - (a.s.score ?? 0));
  const done = d.tasks.filter((t) => t.status === "done");
  const answered = d.checkins.filter((c) => c.answered_at);
  const late = open.filter((t) => t.due_at && new Date(t.due_at).getTime() < now);
  const pendingLeave = d.leaves.filter((l) => l.status === "pending"), noTech = open.filter((t) => !!t.city && !t.person_id), sameNumber = d.settings.line_phone ? active.find((p) => p.phone === d.settings.line_phone) : undefined;
  const needs = pendingLeave.length + (noTech.length ? 1 : 0) + (sameNumber ? 1 : 0);

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[#7c3aed] to-[#a78bfa] text-white"><BrainCircuit className="h-6 w-6" /></span>
        <div className="min-w-0 flex-1">
          <h1 className="text-lg font-bold">AI Manager</h1>
          <p className="text-sm text-muted">{T("You give the work; the AI follows up with everyone on WhatsApp, reports to you at night, and calls you in only when it matters.", "आप काम बताइए — AI हर किसी से WhatsApp पर follow-up करेगा, रात को आपको report देगा, और ज़रूरत हो तभी आपको बुलाएगा।")}</p>
        </div>
      </div>

      {d.missing && <p className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />{T("One database step is pending (migration 0106). Saving will work after it is run.", "Database का एक step बाकी है (migration 0106)। उसके बाद save होगा।")}</p>}
      {err && <p className="rounded-xl bg-red-500/10 p-3 text-sm text-red-600">{err}</p>}
      {msg && <p className="rounded-xl bg-green-500/10 p-3 text-sm text-green-600">{msg}</p>}

      {/* On / off and today: shown once it has been set up; before that the setup stands here */}
      {st.enabled || d.missing ? (
      <section className="rounded-2xl border border-border bg-surface p-4">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold">{st.enabled ? T("The AI Manager is on", "AI Manager चालू है") : T("The AI Manager is off", "AI Manager बंद है")}</p>
            <p className="text-xs text-muted">{T(`Asks everyone at ${hourLabel(st.checkin_hour)}, reports to you at ${hourLabel(st.report_hour)}.`, `सबसे ${hourLabel(st.checkin_hour)} पर पूछेगा, आपको ${hourLabel(st.report_hour)} पर report।`)}</p>
          </div>
          <Toggle on={st.enabled} busy={busy === "settings"} label="AI Manager" onClick={() => void act("settings", { ...st, enabled: !st.enabled })} />
        </div>
        <div className="mt-3 grid grid-cols-4 gap-2 text-center">
          {[[T("People", "लोग"), d.people.filter((p) => p.active).length], [T("Open work", "खुले काम"), open.length], [T("Late", "देर"), late.length], [T("Replied today", "आज जवाब"), `${answered.length}/${d.checkins.length}`]].map(([l, n]) => (
            <div key={String(l)} className="rounded-xl bg-surface2 p-2"><p className="text-lg font-bold">{n}</p><p className="text-[11px] text-muted">{l}</p></div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button disabled={!!busy || !d.people.length} onClick={() => void act("checkin_now", {})} className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-xs font-semibold disabled:opacity-50">{busy === "checkin_now" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}{T("Ask everyone now", "अभी सबसे पूछें")}</button>
          <button disabled={!!busy} onClick={() => void act("report_now", {})} className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-xs font-semibold disabled:opacity-50">{busy === "report_now" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}{T("Send me the report now", "Report अभी भेजें")}</button>
        </div>
      </section>
      ) : <ManagerSetup settings={d.settings} people={d.people} depts={d.depts} roles={d.roles} units={d.units} ownNumber={d.round9} busy={busy} act={act} reload={load} />}

      {/* One thing at a time: five parts instead of one long page (24 Dec 2026) */}
      <nav className="grid grid-cols-5 gap-1 rounded-2xl border border-border bg-surface p-1">
        {([["today", T("Today", "आज"), needs], ["work", T("Work", "काम"), 0], ["people", T("People", "लोग"), 0], ["money", T("Money", "हिसाब"), 0], ["settings", "Settings", 0]] as const).map(([k, label, n]) => (
          <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)} className={`relative rounded-xl px-1 py-2.5 text-xs font-semibold sm:text-sm ${tab === k ? "bg-brand text-white" : "text-muted hover:bg-surface2"}`}>{label}{n > 0 && <span className="absolute -right-0.5 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">{n}</span>}</button>
        ))}
      </nav>

      {tab === "today" && <>
      {/* First on the screen: tell it what to do, or ask (24 Dec 2026). It answers questions too, so the Ask box below goes when this is there. */}
      {tellReady && <ManagerTell onChange={() => { setTold((n) => n + 1); void load(); }} />}
      {/* The three things that matter most today, what stands where around the business, the week's review (phase 4, 25 Dec 2026) */}
      <ManagerEyes tick={told} onTab={setTab} />
      {/* What waits for the owner: alerts, leave to allow, cities without a technician, a number that clashes */}
      {(needs > 0 || d.alerts.length > 0) && (
        <Card title={T("Needs you", "आपका ध्यान चाहिए")}>
          <ul className="space-y-2">
            {pendingLeave.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-2.5 text-sm">
                <span className="min-w-0 flex-1">🌴 <b>{personName(l.person_id)}</b>: {T("asks for leave", "छुट्टी माँग रहे हैं")} · {l.from_day}{l.to_day !== l.from_day ? ` → ${l.to_day}` : ""}{l.reason ? ` · ${l.reason}` : ""}</span>
                <button disabled={busy === "leave_decide"} onClick={() => void act("leave_decide", { id: l.id, approve: true }, T("Approved. They are told.", "मंज़ूर। उन्हें बता दिया।"))} className="rounded-lg bg-green-600 px-3 py-1.5 text-xs font-semibold text-white">{T("Approve", "मंज़ूर")}</button>
                <button disabled={busy === "leave_decide"} onClick={() => void act("leave_decide", { id: l.id, approve: false }, T("Refused. They are told.", "नामंज़ूर। उन्हें बता दिया।"))} className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold">{T("Refuse", "नामंज़ूर")}</button>
              </li>
            ))}
            {noTech.length > 0 && <li><button type="button" onClick={() => setTab("work")} className="w-full rounded-xl border border-amber-500/40 bg-amber-500/10 p-2.5 text-left text-sm">🔧 {T("No technician yet for", "अभी technician नहीं है")}: <b>{[...new Set(noTech.map((t) => t.city))].join(", ")}</b> ({noTech.length} {T("jobs waiting", "काम रुके")})</button></li>}
            {sameNumber && <li><SameNumber person={sameNumber} busy={busy} act={act} /></li>}
            {d.alerts.slice(0, 5).map((a) => <li key={a.id} className="rounded-xl bg-red-500/10 p-2.5 text-sm">🚨 {a.text}<span className="block text-[11px] text-muted">{when(a.created_at)}</span></li>)}
          </ul>
        </Card>
      )}

      {/* What it thinks: its advice (yes / no), the goals, what sells and why, where leads come from (24 Dec 2026) */}
      <ManagerGm onChange={load} />
      {/* Its file on the business: what it knows, what is still missing, one thing at a time (phase 3, 25 Dec 2026) */}
      <ManagerFile tick={told} canTell={!!tellReady} onPeople={() => setTab("people")} />
      <ManagerLearn tick={told} />

      {tellReady === false && d.round9 && <ManagerAsk />}

      {late.length > 0 && (
        <Card title={T("Late work", "देर वाले काम")}>
          <ul className="divide-y divide-border">{late.slice(0, 8).map((t) => <li key={t.id} className="py-2 text-sm"><b>{t.person_id ? personName(t.person_id) : T("Nobody yet", "अभी किसी के पास नहीं")}</b>: {t.title}<span className="block text-[11px] text-muted">{t.due_at ? T(`was due ${when(t.due_at)}`, `${when(t.due_at)} तक होना था`) : ""}</span></li>)}</ul>
          {late.length > 8 && <button type="button" onClick={() => setTab("work")} className="mt-2 text-xs font-semibold text-muted underline">{T(`All ${late.length}`, `सब ${late.length} देखें`)}</button>}
        </Card>
      )}

      {/* Today's answers */}
      {d.checkins.length > 0 && (
        <Card title={T("Today's answers", "आज के जवाब")}>
          <ul className="space-y-2">
            {d.checkins.map((c) => (
              <li key={c.id} className="rounded-xl bg-surface2 p-2.5 text-sm">
                <span className="font-semibold">{personName(c.person_id)}</span>{" "}
                {c.answered_at ? <span className="text-muted">— {c.summary?.line || c.answer.slice(0, 160)}</span> : <span className="text-muted">— {T("no reply yet", "अभी जवाब नहीं")}</span>}
                {c.summary?.stuck && <span className="block text-xs text-amber-600">⚠️ {c.summary.stuck}</span>}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {d.reports[0] && (
        <Card title={T("Last report", "पिछली report")} sub={d.reports[0].day}>
          <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed">{d.reports[0].text.replace(/\*/g, "")}</pre>
        </Card>
      )}
      </>}

      {tab === "work" && <>
      {/* Give work */}
      <Card title={T("Give work", "काम दें")} sub={T("Goes to them on WhatsApp at once. The AI reminds them if it is late and tells you after the second reminder.", "उसी समय WhatsApp पर चला जाएगा। देर हुई तो AI याद दिलाएगा, दूसरी बार के बाद आपको बताएगा।")}>
        {d.people.length === 0 ? <p className="text-sm text-muted">{T("Add a person first (below).", "पहले नीचे एक आदमी जोड़ें।")}</p> : (
          <form onSubmit={(e) => { e.preventDefault(); if (!task.person_ids.length && !task.dept_ids.length) { setErr(T("Pick who will do it: a person or a department.", "चुनें कौन करेगा: आदमी या department।")); return; } void act("task_add", task).then((ok) => ok && setTask({ ...task, title: "", details: "", due_at: "" })); }} className="grid gap-2.5">
            <div>
              <p className="mb-1.5 text-xs font-semibold text-muted">{T("People (pick one or many)", "लोग (एक या कई चुनें)")}</p>
              <div className="flex flex-wrap gap-1.5">{active.map((p) => <button type="button" key={p.id} aria-pressed={task.person_ids.includes(p.id)} onClick={() => setTask({ ...task, person_ids: flip(task.person_ids, p.id) })} className={chip(task.person_ids.includes(p.id))}>{p.name}</button>)}</div>
            </div>
            {d.depts.length > 0 && (
              <div>
                <p className="mb-1.5 text-xs font-semibold text-muted">{T("Departments (pick one or many)", "Department (एक या कई चुनें)")}</p>
                <div className="flex flex-wrap gap-1.5">{d.depts.map((x) => <button type="button" key={x.id} aria-pressed={task.dept_ids.includes(x.id)} onClick={() => setTask({ ...task, dept_ids: flip(task.dept_ids, x.id) })} className={chip(task.dept_ids.includes(x.id))}>{deptLabel(x)} ({membersOf(x.id).length})</button>)}</div>
                {task.dept_ids.length > 0 && <label className="mt-2 flex items-center gap-2 text-xs"><input type="checkbox" checked={task.everyone} onChange={(e) => setTask({ ...task, everyone: e.target.checked })} />{T("Give it to everyone in the department (otherwise only its head)", "Department के हर आदमी को दें (नहीं तो सिर्फ़ उसके head को)")}</label>}
              </div>
            )}
            <textarea value={task.title} onChange={(e) => setTask({ ...task, title: e.target.value })} required minLength={2} rows={3} placeholder={T("The work. One per line for several, e.g.\n5 demos this week\nCall old customers", "काम लिखें। कई काम हों तो हर लाइन में एक, जैसे:\nइस हफ़्ते 5 demo\nपुराने ग्राहकों को call")} className={box} />
            <input value={task.details} onChange={(e) => setTask({ ...task, details: e.target.value })} placeholder={T("Details (optional)", "Detail (ज़रूरी नहीं)")} className={box} />
            {d.round4 && <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={task.need_photo} onChange={(e) => setTask({ ...task, need_photo: e.target.checked })} />📷 {T("A photo is needed to finish it", "पूरा करने के लिए photo ज़रूरी")}</label>}
            <label className="text-xs text-muted">{T("By when", "कब तक")}<input type="datetime-local" value={task.due_at} onChange={(e) => setTask({ ...task, due_at: e.target.value })} className={`${box} mt-1`} /></label>
            <button disabled={busy === "task_add"} className={btn}>{busy === "task_add" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}{T("Give work", "काम भेजें")}</button>
          </form>
        )}
        {open.length > 0 && (
          <ul className="mt-4 divide-y divide-border">
            {open.map((t) => {
              const isLate = t.due_at && new Date(t.due_at).getTime() < now;
              return (
                <li key={t.id} className="flex items-start gap-2 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{t.title}</p>
                    <p className="text-[11px] text-muted">{t.duty_id ? "🔁 " : ""}{t.kind === "complaint" ? "🛠 " : ""}{t.need_photo ? "📷 " : ""}{personName(t.person_id)}{deptOf(t.dept_id) ? ` · ${deptOf(t.dept_id)!.name}` : ""}{t.due_at ? ` · ${when(t.due_at)}` : ""}{t.status === "stuck" ? T(" · stuck", " · अटका") : isLate ? T(" · late", " · देर") : ""}{t.sent_at ? "" : T(" · not sent yet", " · अभी भेजा नहीं")}</p>
                    {t.note && <p className="text-[11px] text-ink">“{t.note}”</p>}
                  </div>
                  <button onClick={() => void act("task_edit", { id: t.id, status: "done" })} aria-label={T("Mark done", "हो गया")} className="rounded-lg p-1.5 text-good hover:bg-surface2"><Check className="h-4 w-4" /></button>
                  <button onClick={() => void act("task_del", { id: t.id })} aria-label={T("Delete", "हटाएँ")} className="rounded-lg p-1.5 text-muted hover:bg-surface2"><Trash2 className="h-4 w-4" /></button>
                </li>
              );
            })}
          </ul>
        )}
        {missed.length > 0 && <p className="mt-2 text-xs text-red-600">❌ {T(`${missed.length} fixed work missed in the last 7 days`, `पिछले 7 दिन में ${missed.length} तय काम छूटे`)}: {[...new Set(missed.map((t) => personName(t.person_id)))].join(", ")}</p>}
        {done.length > 0 && <p className="mt-2 text-xs text-muted">✅ {T(`${done.length} done in the last 7 days`, `पिछले 7 दिन में ${done.length} काम पूरे`)}</p>}
      </Card>

      {/* Installation and service by city (round 8, migration 0123) */}
      {d.round8 && <ManagerJobs people={d.people} tasks={d.tasks} now={now} busy={busy} act={act} startOpen={d.depts.some((x) => x.kind === "service") || d.people.some((p) => !!p.cities)} />}

      {/* Customer complaints */}
      {d.round6 && active.length > 0 && (() => {
        const openC = d.tasks.filter((t) => t.kind === "complaint" && (t.status === "open" || t.status === "stuck")).sort((a, b) => a.created_at.localeCompare(b.created_at));
        const closed = d.tasks.filter((t) => t.kind === "complaint" && t.status === "done").length;
        return (
          <Card title={T("Customer complaints", "ग्राहक की शिकायतें")} sub={T("Give a complaint to a person or a department. It is chased like any work until it is closed, and the report shows how long it has been open.", "शिकायत किसी आदमी या department को दें। बंद होने तक काम की तरह follow-up होता है, और report में दिखता है कितने दिन से खुली है।")}>
            {openC.length > 0 && (
              <ul className="mb-3 divide-y divide-border">
                {openC.map((t) => { const n = daysOpen(t.created_at, now); return (
                  <li key={t.id} className="flex items-start gap-2 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold">{t.title}</p>
                      <p className="text-[11px] text-muted">{[t.customer, t.customer_phone].filter(Boolean).join(" · ") || T("Customer", "ग्राहक")} → {personName(t.person_id)} · <span className={n >= 3 ? "font-semibold text-red-600" : ""}>{T(`${n} days open`, `${n} दिन से खुली`)}</span>{t.status === "stuck" ? T(" · stuck", " · अटकी") : ""}</p>
                      {t.note && <p className="text-[11px] text-ink">“{t.note}”</p>}
                    </div>
                    <button onClick={() => void act("task_edit", { id: t.id, status: "done" })} aria-label={T("Closed", "बंद")} className="rounded-lg p-1.5 text-good hover:bg-surface2"><Check className="h-4 w-4" /></button>
                  </li>); })}
              </ul>
            )}
            {closed > 0 && <p className="mb-3 text-xs text-muted">✅ {T(`${closed} closed in the last 7 days`, `पिछले 7 दिन में ${closed} बंद हुईं`)}</p>}
            <form onSubmit={(e) => { e.preventDefault(); const [k, id] = cmp.to.split(":"); void act("complaint_add", { customer: cmp.customer, customer_phone: cmp.customer_phone, title: cmp.title, need_photo: cmp.need_photo, [k === "d" ? "dept_id" : "person_id"]: id }).then((ok) => ok && setCmp({ ...cmp, customer: "", customer_phone: "", title: "" })); }} className="grid gap-2 sm:grid-cols-2">
              <input value={cmp.customer} onChange={(e) => setCmp({ ...cmp, customer: e.target.value })} placeholder={T("Customer's name", "ग्राहक का नाम")} className={box} />
              <input value={cmp.customer_phone} onChange={(e) => setCmp({ ...cmp, customer_phone: e.target.value })} inputMode="tel" placeholder={T("Customer's number", "ग्राहक का नंबर")} className={box} />
              <input value={cmp.title} onChange={(e) => setCmp({ ...cmp, title: e.target.value })} required minLength={2} placeholder={T("The complaint, e.g. RO is leaking", "शिकायत, जैसे: RO से पानी टपक रहा है")} className={`${box} sm:col-span-2`} />
              <select value={cmp.to} onChange={(e) => setCmp({ ...cmp, to: e.target.value })} required className={box}>
                <option value="">{T("Give it to", "किसे दें")}</option>
                {d.depts.length > 0 && <optgroup label={T("Departments", "Department")}>{d.depts.map((x) => <option key={x.id} value={`d:${x.id}`}>{deptLabel(x)}</option>)}</optgroup>}
                <optgroup label={T("People", "लोग")}>{active.map((p) => <option key={p.id} value={`p:${p.id}`}>{p.name}</option>)}</optgroup>
              </select>
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={cmp.need_photo} onChange={(e) => setCmp({ ...cmp, need_photo: e.target.checked })} />📷 {T("Photo needed to close it", "बंद करने के लिए photo ज़रूरी")}</label>
              <button disabled={busy === "complaint_add"} className={`${btn} sm:col-span-2`}>{busy === "complaint_add" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}{T("Register and give", "दर्ज करें और दें")}</button>
            </form>
          </Card>
        );
      })()}

      {/* Fixed work that repeats */}
      {d.round3 && (d.depts.length > 0 || d.people.length > 0) && (
        <Card title={T("Fixed work (repeats by itself)", "तय काम (अपने-आप दोहराए जाते हैं)")} sub={T("Write it once. It is in their morning list on its day; if it is not done that day, the report shows it as missed. A department's fixed work goes to its head, or to everyone in it when it has no head.", "एक बार लिखें। अपने दिन पर सुबह की list में आएगा; उस दिन न हुआ तो report में 'छूटा' दिखेगा। Department का तय काम उसके head को जाता है; head न हो तो उसके हर आदमी को।")}>
          {d.duties.length > 0 && (
            <ul className="mb-3 divide-y divide-border">
              {d.duties.map((x) => (
                <li key={x.id} className={`flex items-center gap-2 py-2 ${x.active ? "" : "opacity-50"}`}>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{x.need_photo ? "📷 " : ""}{x.title}</p>
                    <p className="text-[11px] text-muted">{x.dept_id ? (deptOf(x.dept_id) ? deptLabel(deptOf(x.dept_id)!) : "—") : personName(x.person_id)} · {hi ? FREQ_HI[x.freq] : FREQ_EN[x.freq]}{x.freq === "weekly" ? ` · ${(hi ? DAYS_HI : DAYS_EN)[x.on_day ?? 1]}` : x.freq === "monthly" ? T(` · on the ${x.on_day ?? 1}`, ` · ${x.on_day ?? 1} तारीख़`) : ""}</p>
                  </div>
                  <button onClick={() => void act("duty_edit", { id: x.id, active: !x.active })} className="rounded-lg px-2 py-1 text-[11px] font-semibold text-muted hover:bg-surface2">{x.active ? T("Pause", "रोकें") : T("Resume", "चालू")}</button>
                  <button onClick={() => void act("duty_del", { id: x.id })} aria-label={T("Delete", "हटाएँ")} className="rounded-lg p-1.5 text-muted hover:bg-surface2"><Trash2 className="h-4 w-4" /></button>
                </li>
              ))}
            </ul>
          )}
          <form onSubmit={(e) => { e.preventDefault(); const [k, id] = duty.target.split(":"); void act("duty_add", { [k === "p" ? "person_id" : "dept_id"]: id, title: duty.title, freq: duty.freq, on_day: duty.on_day, need_photo: duty.need_photo }, T("Added.", "जोड़ दिया।")).then((ok) => ok && setDuty({ ...duty, title: "" })); }} className="grid gap-2 sm:grid-cols-2">
            <select value={duty.target} onChange={(e) => setDuty({ ...duty, target: e.target.value })} required className={box}>
              <option value="">{T("Whose work?", "किसका काम?")}</option>
              {d.depts.length > 0 && <optgroup label={T("Departments", "Department")}>{d.depts.map((x) => <option key={x.id} value={`d:${x.id}`}>{deptLabel(x)}</option>)}</optgroup>}
              {active.length > 0 && <optgroup label={T("People", "लोग")}>{active.map((p) => <option key={p.id} value={`p:${p.id}`}>{p.name}</option>)}</optgroup>}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <select value={duty.freq} onChange={(e) => setDuty({ ...duty, freq: e.target.value, on_day: 1 })} aria-label={T("How often", "कितनी बार")} className={box}>{["daily", "weekly", "monthly"].map((k) => <option key={k} value={k}>{hi ? FREQ_HI[k] : FREQ_EN[k]}</option>)}</select>
              {duty.freq === "weekly" && <select value={duty.on_day} onChange={(e) => setDuty({ ...duty, on_day: Number(e.target.value) })} aria-label={T("Day", "दिन")} className={box}>{(hi ? DAYS_HI : DAYS_EN).map((n, i) => <option key={n} value={i}>{n}</option>)}</select>}
              {duty.freq === "monthly" && <select value={duty.on_day} onChange={(e) => setDuty({ ...duty, on_day: Number(e.target.value) })} aria-label={T("Date", "तारीख़")} className={box}>{Array.from({ length: 28 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{T(`On the ${n}`, `${n} तारीख़`)}</option>)}</select>}
            </div>
            <input value={duty.title} onChange={(e) => setDuty({ ...duty, title: e.target.value })} required minLength={2} placeholder={T("The work, e.g. Send today's plant reading", "काम, जैसे: Plant की आज की reading भेजें")} className={`${box} sm:col-span-2`} />
            {d.round4 && <label className="flex items-center gap-2 text-xs sm:col-span-2"><input type="checkbox" checked={duty.need_photo} onChange={(e) => setDuty({ ...duty, need_photo: e.target.checked })} />📷 {T("A photo is needed each time", "हर बार photo ज़रूरी")}</label>}
            <button disabled={busy === "duty_add"} className={`${btn} sm:col-span-2`}><Plus className="h-4 w-4" />{T("Add fixed work", "तय काम जोड़ें")}</button>
          </form>
        </Card>
      )}

      {/* The owner's own work and reminders (a one-person business needs nothing else) */}
      {!d.missing && d.round7 && (() => {
        const todays = d.self.filter((x) => selfToday(x, today)), later = d.self.filter((x) => !selfToday(x, today) && !x.done_at);
        const when = (x: MgrSelf) => x.repeat ? `${x.repeat === "daily" ? T("Daily", "रोज़") : x.repeat === "weekly" ? `${T("Every", "हर")} ${[T("Sunday", "रविवार"), T("Monday", "सोमवार"), T("Tuesday", "मंगलवार"), T("Wednesday", "बुधवार"), T("Thursday", "गुरुवार"), T("Friday", "शुक्रवार"), T("Saturday", "शनिवार")][x.on_day ?? 1]}` : T(`Every month on the ${x.on_day ?? 1}`, `हर महीने ${x.on_day ?? 1} तारीख़`)}${x.at_hour != null ? ` · ${hourLabel(x.at_hour)}` : ""}` : x.due_at ? new Date(x.due_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "";
        const row = (x: MgrSelf, canDo: boolean) => (
          <li key={x.id} className="flex items-center gap-2 py-2">
            <div className="min-w-0 flex-1"><p className="text-sm font-semibold">{x.repeat ? "🔁 " : ""}{x.title}</p>{when(x) && <p className="text-[11px] text-muted">{when(x)}</p>}</div>
            {canDo && <button disabled={busy === "self_done"} onClick={() => void act("self_done", { id: x.id })} aria-label={T("Done", "पूरा")} className="rounded-lg p-1.5 text-good hover:bg-surface2"><Check className="h-4 w-4" /></button>}
            <button onClick={() => { if (confirm(T(`Remove "${x.title}"?`, `"${x.title}" हटाएँ?`))) void act("self_del", { id: x.id }); }} aria-label={T("Remove", "हटाएँ")} className="rounded-lg p-1.5 text-muted hover:bg-surface2"><Trash2 className="h-3.5 w-3.5" /></button>
          </li>);
        return (
          <Card title={T("My own work", "मेरा अपना काम")} sub={T("Your own work and reminders — also if you work alone. You get the list on WhatsApp in the morning and a reminder at each work's time.", "आपके अपने काम और याद — अकेले काम करते हों तब भी। सुबह list और हर काम के समय पर याद आपके WhatsApp पर आती है।")}>
            {todays.length > 0 && <><p className="text-xs font-semibold text-muted">{T("Today", "आज")}</p><ul className="mb-2 divide-y divide-border">{todays.map((x) => row(x, true))}</ul></>}
            {later.length > 0 && <details className="mb-3"><summary className="cursor-pointer text-xs font-semibold text-muted">{T(`Other days (${later.length})`, `बाकी दिनों के (${later.length})`)}</summary><ul className="divide-y divide-border">{later.map((x) => row(x, false))}</ul></details>}
            <form onSubmit={(e) => { e.preventDefault(); void act("self_add", { title: mine.title, repeat: mine.repeat, due_at: !mine.repeat && mine.when ? new Date(mine.when).toISOString() : null, on_day: mine.on_day, at_hour: mine.at_hour }, T("Added.", "जोड़ दिया।")).then((ok) => ok && setMine({ ...mine, title: "", when: "" })); }} className="grid grid-cols-2 gap-2 sm:grid-cols-[2fr_auto_auto_auto_auto]">
              <input value={mine.title} onChange={(e) => setMine({ ...mine, title: e.target.value })} required minLength={2} placeholder={T("My work, e.g. Deposit cash in the bank", "मेरा काम, जैसे: बैंक में cash जमा करना")} className={`${box} col-span-2 sm:col-span-1`} />
              <select value={mine.repeat} onChange={(e) => setMine({ ...mine, repeat: e.target.value, on_day: 1 })} aria-label={T("Repeats", "दोहराना")} className={box}><option value="">{T("Once", "एक बार")}</option><option value="daily">{T("Daily", "रोज़")}</option><option value="weekly">{T("Weekly", "हर हफ़्ते")}</option><option value="monthly">{T("Monthly", "हर महीने")}</option></select>
              {!mine.repeat && <input type="datetime-local" value={mine.when} onChange={(e) => setMine({ ...mine, when: e.target.value })} aria-label={T("Remind me at", "कब याद दिलाएँ")} className={box} />}
              {mine.repeat === "weekly" && <select value={mine.on_day} onChange={(e) => setMine({ ...mine, on_day: Number(e.target.value) })} aria-label={T("Day", "दिन")} className={box}>{[T("Sunday", "रविवार"), T("Monday", "सोमवार"), T("Tuesday", "मंगलवार"), T("Wednesday", "बुधवार"), T("Thursday", "गुरुवार"), T("Friday", "शुक्रवार"), T("Saturday", "शनिवार")].map((n, i) => <option key={i} value={i}>{n}</option>)}</select>}
              {mine.repeat === "monthly" && <select value={mine.on_day} onChange={(e) => setMine({ ...mine, on_day: Number(e.target.value) })} aria-label={T("Date", "तारीख़")} className={box}>{Array.from({ length: 28 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}</select>}
              {mine.repeat && <select value={mine.at_hour} onChange={(e) => setMine({ ...mine, at_hour: e.target.value })} aria-label={T("Remind me at", "कब याद दिलाएँ")} className={box}><option value="">{T("Morning list only", "सिर्फ़ सुबह की list में")}</option>{hours.map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}</select>}
              <button disabled={busy === "self_add"} className={`${btn} col-span-2 sm:col-span-1`}><Plus className="h-4 w-4" />{T("Add", "जोड़ें")}</button>
            </form>
            {!st.enabled && <p className="mt-2 text-[11px] text-amber-600">{T("The list and reminders go only while AI Manager is switched on (top).", "List और याद तभी जाती है जब ऊपर AI Manager चालू हो।")}</p>}
          </Card>
        );
      })()}
      </>}

      {tab === "people" && <>
      <ManagerTeam tick={told} />
      {/* People */}
      <Card title={T("People", "लोग")} sub={T("Everyone the AI follows up with. They only need WhatsApp — no app.", "जिनसे AI follow-up करेगा। उन्हें बस WhatsApp चाहिए, कोई app नहीं।")}>
        {d.people.length > 0 && (
          <ul className="mb-3 divide-y divide-border">
            {d.people.map((p) => (
              <li key={p.id} className="flex items-start gap-2 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{p.name}{!p.active && <span className="text-xs text-muted"> · {T("paused", "रुका")}</span>}</p>
                  <p className="text-[11px] text-muted">{[p.role, unitName(p.unit_id), p.phone, p.cities ? `📍 ${p.cities}` : ""].filter(Boolean).join(" · ")}</p>
                  {deptsOfPerson(p.id).length > 0 && <p className="mt-0.5 flex flex-wrap gap-1">{deptsOfPerson(p.id).map((x) => <span key={x.id} className="rounded-full bg-surface2 px-2 py-0.5 text-[10px] font-semibold">{deptLabel(x)}{x.head_id === p.id ? " ★" : ""}</span>)}</p>}
                  {p.duties && <p className="text-[11px] text-muted">{p.duties}</p>}
                </div>
                <button onClick={() => { setPerson({ id: p.id, name: p.name, phone: p.phone.replace(/^\+91/, ""), role: p.role, duties: p.duties, unit_id: p.unit_id ?? "", salary: p.salary ? String(p.salary) : "", week_off: p.week_off ?? 0, lang: p.lang ?? "", ot_rate: p.ot_rate ? String(p.ot_rate) : "", cities: p.cities ?? "", jobs_only: p.jobs_only === true, dept_ids: deptsOfPerson(p.id).map((x) => x.id) }); document.getElementById("mgr-person-form")?.scrollIntoView({ behavior: "smooth", block: "center" }); }} aria-label={T("Edit", "बदलें")} className="rounded-lg p-1.5 text-muted hover:bg-surface2"><Pencil className="h-3.5 w-3.5" /></button>
                <button onClick={() => void act("person_edit", { ...p, active: !p.active })} className="rounded-lg px-2 py-1 text-[11px] font-semibold text-muted hover:bg-surface2">{p.active ? T("Pause", "रोकें") : T("Resume", "चालू")}</button>
                <button onClick={() => { if (confirm(T(`Remove ${p.name}? Their work is removed too.`, `${p.name} को हटाएँ? उनके काम भी हट जाएँगे।`))) void act("person_del", { id: p.id }); }} aria-label={T("Remove", "हटाएँ")} className="rounded-lg p-1.5 text-muted hover:bg-surface2"><Trash2 className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
        )}
        <form id="mgr-person-form" onSubmit={(e) => { e.preventDefault(); const was = d.people.find((p) => p.id === person.id); void act(person.id ? "person_edit" : "person_add", { ...person, ...(d.round8 ? {} : { cities: undefined, jobs_only: undefined }), active: was ? was.active : true, checkin: was && !was.jobs_only ? was.checkin : true }, person.id ? T("Saved.", "Save हो गया।") : T("Added.", "जोड़ दिया।")).then((ok) => ok && setPerson(NO_PERSON)); }} className="grid gap-2 sm:grid-cols-2">
          {person.id && <p className="flex items-center justify-between rounded-xl bg-surface2 px-3 py-2 text-xs font-semibold sm:col-span-2">{T(`Changing: ${person.name}`, `बदल रहे हैं: ${person.name}`)}<button type="button" onClick={() => setPerson(NO_PERSON)} aria-label={T("Cancel", "रहने दें")} className="rounded-lg p-1 text-muted hover:bg-surface"><X className="h-3.5 w-3.5" /></button></p>}
          <input value={person.name} onChange={(e) => setPerson({ ...person, name: e.target.value })} required minLength={2} placeholder={T("Name", "नाम")} className={box} />
          <input value={person.phone} onChange={(e) => setPerson({ ...person, phone: e.target.value })} required inputMode="tel" placeholder={T("WhatsApp number", "WhatsApp नंबर")} className={box} />
          <input value={person.role} onChange={(e) => setPerson({ ...person, role: e.target.value })} placeholder={T("Post, e.g. Plant manager", "पद, जैसे: Plant manager")} className={box} />
          {d.round4 && <input value={person.salary} onChange={(e) => setPerson({ ...person, salary: e.target.value })} inputMode="numeric" placeholder={T("Monthly salary ₹ (optional)", "महीने की salary ₹ (ज़रूरी नहीं)")} className={box} />}
          {d.round7 && <input value={person.ot_rate} onChange={(e) => setPerson({ ...person, ot_rate: e.target.value })} inputMode="decimal" placeholder={T("Overtime ₹ an hour (empty = from salary)", "Overtime ₹ प्रति घंटा (खाली = salary से)")} className={box} />}
          {d.round4 && <select value={person.week_off} onChange={(e) => setPerson({ ...person, week_off: Number(e.target.value) })} aria-label={T("Weekly day off", "साप्ताहिक छुट्टी")} className={box}>{(hi ? DAYS_HI : DAYS_EN).map((n, i) => <option key={n} value={i}>{T(`Day off: ${n}`, `छुट्टी का दिन: ${n}`)}</option>)}<option value={7}>{T("No weekly day off", "कोई साप्ताहिक छुट्टी नहीं")}</option></select>}
          <select value={person.lang} onChange={(e) => setPerson({ ...person, lang: e.target.value })} aria-label={T("Language of their messages", "इनके message की भाषा")} className={box}><option value="">{T("Language: same as the business", "भाषा: business वाली")}</option>{MGR_LANGS.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}</select>
          <select value={person.unit_id} onChange={(e) => setPerson({ ...person, unit_id: e.target.value })} className={box}>
            <option value="">{T("Main company (optional)", "मुख्य कंपनी (ज़रूरी नहीं)")}</option>
            {d.units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
          {d.depts.length > 0 && (
            <div className="sm:col-span-2">
              <p className="mb-1.5 text-xs font-semibold text-muted">{T("Their departments (one or many, in any company)", "इनके department (एक या कई, किसी भी कंपनी में)")}</p>
              <div className="flex flex-wrap gap-1.5">{d.depts.map((x) => <button type="button" key={x.id} aria-pressed={person.dept_ids.includes(x.id)} onClick={() => setPerson({ ...person, dept_ids: flip(person.dept_ids, x.id) })} className={chip(person.dept_ids.includes(x.id))}>{deptLabel(x)}</button>)}</div>
            </div>
          )}
          <input value={person.duties} onChange={(e) => setPerson({ ...person, duties: e.target.value })} placeholder={T("What they look after daily (the AI asks about it)", "रोज़ क्या संभालते हैं (AI इसी के बारे में पूछेगा)")} className={`${box} sm:col-span-2`} />
          {d.round8 && <input value={person.cities} onChange={(e) => setPerson({ ...person, cities: e.target.value })} placeholder={T("Technician: the cities they cover, e.g. Jaipur, Ajmer", "Technician हों तो इनके शहर, जैसे: Jaipur, Ajmer")} className={`${box} sm:col-span-2`} />}
          {d.round8 && <label className="flex items-center gap-2 text-xs sm:col-span-2"><input type="checkbox" checked={person.jobs_only} onChange={(e) => setPerson({ ...person, jobs_only: e.target.checked })} />{T("Outside technician: only gets jobs (no attendance, no evening question)", "बाहर का technician: सिर्फ़ काम जाए (न हाज़िरी, न शाम का सवाल)")}</label>}
          <button disabled={busy === "person_add" || busy === "person_edit"} className={`${btn} sm:col-span-2`}>{busy === "person_add" || busy === "person_edit" ? <Loader2 className="h-4 w-4 animate-spin" /> : person.id ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}{person.id ? T("Save changes", "बदलाव save करें") : T("Add person", "आदमी जोड़ें")}</button>
        </form>
      </Card>

      {/* Attendance today */}
      {d.round4 && active.length > 0 && (
        <Card title={T("Attendance today", "आज की हाज़िरी")} sub={T("People mark it themselves on WhatsApp in the morning. Tap to mark or correct; tap the same again to clear.", "लोग सुबह WhatsApp पर खुद लगाते हैं। आप दबाकर लगा या ठीक कर सकते हैं; वही दोबारा दबाने से हट जाएगी।")}>
          <ul className="divide-y divide-border">
            {active.filter((p) => !p.jobs_only).map((p) => {
              const cur = attOf(p.id), off = weekdayOf(today) === (p.week_off ?? 0), mark = d.att.find((a) => a.person_id === p.id && a.day === today);
              return (
                <li key={p.id} className="flex flex-wrap items-center gap-2 py-2">
                  <p className="min-w-0 flex-1 text-sm font-semibold">{p.name}{off && <span className="text-[11px] font-normal text-muted"> · {T("weekly day off", "साप्ताहिक छुट्टी")}</span>}{mark?.lat != null && mark.lng != null && <a href={`https://maps.google.com/?q=${mark.lat},${mark.lng}`} target="_blank" rel="noreferrer" className={`ml-1.5 text-[11px] font-semibold underline ${Number(mark.dist_m ?? 0) > FAR_M ? "text-red-600" : "text-good"}`}>📍 {mark.dist_m != null ? T(`${distText(mark.dist_m)} from the workplace`, `काम की जगह से ${distText(mark.dist_m)}`) : T("see on map", "नक्शे पर देखें")}</a>}</p>
                  {d.round7 && <label className="flex items-center gap-1 text-[11px] text-muted">{T("Overtime", "Overtime")}<input key={`${p.id}-${mark?.ot_hours ?? 0}`} type="number" min={0} max={16} step={0.25} defaultValue={mark?.ot_hours || ""} placeholder="0" onBlur={(e) => { const v = Number(e.target.value) || 0; if (v !== Number(mark?.ot_hours ?? 0)) void act("ot_set", { person_id: p.id, hours: v }); }} className="w-14 rounded-lg border border-border bg-bg px-2 py-1 text-xs text-ink" />{T("h", "घंटे")}</label>}
                  <div className="flex flex-wrap gap-1">{ATT.map(([k, en, h]) => <button type="button" key={k} disabled={busy === "att_set"} aria-pressed={cur === k} onClick={() => void act("att_set", { person_id: p.id, status: cur === k ? "" : k })} className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${cur === k ? (k === "present" ? "border-green-600 bg-green-600 text-white" : k === "absent" ? "border-red-600 bg-red-600 text-white" : "border-amber-500 bg-amber-500 text-white") : "border-border bg-surface2"}`}>{hi ? h : en}</button>)}</div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {/* Leave */}
      {d.round6 && d.people.length > 0 && (
        <Card title={T("Leave", "छुट्टी")} sub={T("People ask on WhatsApp (\"I need leave on the 15th\"); you say yes or no here or on WhatsApp. Approved days are marked as leave by themselves.", "लोग WhatsApp पर माँगते हैं (\"15 तारीख को छुट्टी चाहिए\"); आप यहाँ या WhatsApp पर हाँ/ना करें। मंज़ूर दिन अपने-आप छुट्टी में लग जाते हैं।")}>
          {d.leaves.filter((l) => l.status === "pending").length > 0 && (
            <ul className="mb-3 space-y-2">
              {d.leaves.filter((l) => l.status === "pending").map((l) => (
                <li key={l.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-2.5">
                  <p className="min-w-0 flex-1 text-sm"><b>{personName(l.person_id)}</b> · {l.from_day}{l.to_day !== l.from_day ? ` → ${l.to_day}` : ""}{l.reason ? <span className="block text-[11px] text-muted">{l.reason}</span> : null}</p>
                  <button disabled={busy === "leave_decide"} onClick={() => void act("leave_decide", { id: l.id, approve: true }, T("Approved. They are told.", "मंज़ूर। उन्हें बता दिया।"))} className="rounded-lg bg-green-600 px-3 py-1.5 text-xs font-semibold text-white">{T("Approve", "मंज़ूर")}</button>
                  <button disabled={busy === "leave_decide"} onClick={() => void act("leave_decide", { id: l.id, approve: false }, T("Refused. They are told.", "नामंज़ूर। उन्हें बता दिया।"))} className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold">{T("Refuse", "नामंज़ूर")}</button>
                </li>
              ))}
            </ul>
          )}
          {d.leaves.filter((l) => l.status === "approved").length > 0 && <p className="mb-3 text-xs text-muted">🌴 {T("Coming leave", "आने वाली छुट्टी")}: {d.leaves.filter((l) => l.status === "approved").map((l) => `${personName(l.person_id)} (${l.from_day}${l.to_day !== l.from_day ? ` → ${l.to_day}` : ""})`).join(" · ")}</p>}
          <form onSubmit={(e) => { e.preventDefault(); void act("leave_add", lv, T("Leave given. They are told.", "छुट्टी दे दी। उन्हें बता दिया।")).then((ok) => ok && setLv({ person_id: "", from_day: "", to_day: "", reason: "" })); }} className="grid grid-cols-2 gap-2 sm:grid-cols-[2fr_auto_auto_2fr_auto]">
            <select value={lv.person_id} onChange={(e) => setLv({ ...lv, person_id: e.target.value })} required className={box}><option value="">{T("Give leave to", "किसे छुट्टी देनी है")}</option>{d.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
            <input type="date" min={today} value={lv.from_day} onChange={(e) => setLv({ ...lv, from_day: e.target.value })} required aria-label={T("From", "कब से")} className={box} />
            <input type="date" min={lv.from_day || today} value={lv.to_day} onChange={(e) => setLv({ ...lv, to_day: e.target.value })} aria-label={T("To", "कब तक")} className={box} />
            <input value={lv.reason} onChange={(e) => setLv({ ...lv, reason: e.target.value })} placeholder={T("Reason (optional)", "कारण (ज़रूरी नहीं)")} className={box} />
            <button disabled={busy === "leave_add"} className={`${btn} col-span-2 sm:col-span-1`}><Plus className="h-4 w-4" />{T("Give", "दें")}</button>
          </form>
        </Card>
      )}

      {/* Companies */}
      <Card title={T("Businesses and teams (departments)", "Business और टीमें (department)")} sub={T("Open a company to set its departments. Work, fixed work and the report go by these.", "कंपनी खोलकर उसके department चुनें। काम, तय काम और report इन्हीं के हिसाब से चलेंगे।")}>
        {d.units.length > 0 && (
          <ul className="mb-3 space-y-2">
            {d.units.map((u) => {
              const mine = d.depts.filter((x) => x.unit_id === u.id), isOpen = openUnit === u.id;
              return (
                <li key={u.id} className="rounded-xl border border-border">
                  {d.round7 && <div className="flex flex-wrap items-center justify-end gap-2 px-2.5 pt-1.5 text-[11px] text-muted">
                    {u.lat != null && <span className="text-good">📍 {T("Workplace location is set", "काम की जगह की location लगी है")}</span>}
                    <button type="button" disabled={busy === "unit_loc"} onClick={() => { if (!navigator.geolocation) { setMsg(T("This browser cannot give the location.", "इस browser से location नहीं मिल सकती।")); return; } navigator.geolocation.getCurrentPosition((pos) => void act("unit_loc", { id: u.id, lat: pos.coords.latitude, lng: pos.coords.longitude }, T("Workplace location saved.", "काम की जगह की location save हो गई।")), () => setMsg(T("Could not get the location. Allow location for this site and try again.", "Location नहीं मिली। इस site के लिए location की इजाज़त देकर दोबारा दबाएँ।")), { enableHighAccuracy: true, timeout: 15000 }); }} className="font-semibold underline">{u.lat != null ? T("Set again from here", "यहाँ से दोबारा लगाएँ") : T("📍 Set the workplace location (stand there and tap)", "📍 काम की जगह की location लगाएँ (वहीं खड़े होकर दबाएँ)")}</button>
                    {u.lat != null && <button type="button" onClick={() => void act("unit_loc", { id: u.id, lat: null })} className="underline">{T("Clear", "हटाएँ")}</button>}
                  </div>}
                  <div className="flex items-center gap-2 p-2.5">
                    <button type="button" onClick={() => { setOpenUnit(isOpen ? "" : u.id); setDeptName(""); }} aria-expanded={isOpen} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                      <ChevronDown className={`h-4 w-4 shrink-0 text-muted transition ${isOpen ? "rotate-180" : ""}`} />
                      <span className="min-w-0"><span className="block truncate text-sm font-semibold">{u.name}</span><span className="block text-[11px] text-muted">{mine.length ? T(`${mine.length} departments`, `${mine.length} department`) : T("No departments yet — tap to choose", "अभी कोई department नहीं — चुनने के लिए दबाएँ")}</span></span>
                    </button>
                    <button onClick={() => { if (confirm(T(`Remove ${u.name}? Its departments go too.`, `${u.name} हटाएँ? इसके department भी हट जाएँगे।`))) void act("unit_del", { id: u.id }); }} aria-label={T("Remove", "हटाएँ")} className="rounded-lg p-1.5 text-muted hover:bg-surface2"><Trash2 className="h-4 w-4" /></button>
                  </div>
                  {isOpen && d.round3 && (
                    <div className="space-y-3 border-t border-border p-2.5">
                      {mine.length > 0 && (
                        <ul className="divide-y divide-border">
                          {mine.map((x) => {
                            const people = membersOf(x.id), fixed = d.duties.filter((y) => y.dept_id === x.id), more = (stdDept(x.kind)?.duties ?? []).some((y) => !fixed.some((z) => z.title === y.title));
                            return (
                              <li key={x.id} className="py-2">
                                <div className="flex items-center gap-2">
                                  <p className="min-w-0 flex-1 text-sm font-semibold">{x.name}<span className="block text-[11px] font-normal text-muted">{people.length ? people.map((p) => p.name).join(", ") : T("No one yet — add people to it in People", "अभी कोई नहीं — 'लोग' में जाकर जोड़ें")}{fixed.length ? T(` · ${fixed.length} fixed work`, ` · ${fixed.length} तय काम`) : ""}</span></p>
                                  <button onClick={() => { if (confirm(T(`Remove ${x.name}? Its fixed work goes too.`, `${x.name} हटाएँ? इसके तय काम भी हट जाएँगे।`))) void act("dept_del", { id: x.id }); }} aria-label={T("Remove", "हटाएँ")} className="rounded-lg p-1.5 text-muted hover:bg-surface2"><Trash2 className="h-3.5 w-3.5" /></button>
                                </div>
                                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                                  <label className="flex items-center gap-1.5 text-[11px] text-muted">{T("Head", "Head (ज़िम्मेदार)")}
                                    <select value={x.head_id ?? ""} onChange={(e) => void act("dept_edit", { id: x.id, head_id: e.target.value || null })} className="rounded-lg border border-border bg-bg px-2 py-1 text-xs text-ink">
                                      <option value="">{T("No one", "कोई नहीं")}</option>
                                      {active.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                                    </select>
                                  </label>
                                  {d.round5 && (STD_METRICS[x.kind] ?? []).some((y) => !d.metrics.some((z) => z.dept_id === x.id && z.name.toLowerCase() === y.name.toLowerCase())) && <button onClick={() => void act("metric_std", { dept_id: x.id }, T("Its usual numbers are added. Set the targets in Numbers and targets.", "इसके आम अंक जोड़ दिए। Target 'अंक और target' में भरें।"))} className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-[11px] font-semibold">🎯 {T("Add its usual numbers", "इसके आम अंक जोड़ें")}</button>}
                                  {more && <button onClick={() => void act("duty_std", { dept_id: x.id }, T("Its usual work is added.", "इसके आम काम जोड़ दिए।"))} className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-[11px] font-semibold"><Repeat className="h-3 w-3" />{T("Add its usual fixed work", "इसके आम तय काम जोड़ें")}</button>}
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                      <div>
                        <p className="mb-1.5 text-xs font-semibold text-muted">{T("Tap to add a department", "Department जोड़ने के लिए दबाएँ")}</p>
                        <div className="flex flex-wrap gap-1.5">{STD_DEPTS.filter((x) => !mine.some((y) => y.name.toLowerCase() === x.en.toLowerCase())).map((x) => <button type="button" key={x.kind} disabled={busy === "dept_add"} onClick={() => void act("dept_add", { unit_id: u.id, kinds: [x.kind] })} className={chip(false)}>+ {hi ? x.hi : x.en}</button>)}</div>
                      </div>
                      <form onSubmit={(e) => { e.preventDefault(); void act("dept_add", { unit_id: u.id, name: deptName }).then((ok) => ok && setDeptName("")); }} className="grid grid-cols-[1fr_auto] gap-2">
                        <input value={deptName} onChange={(e) => setDeptName(e.target.value)} required minLength={2} placeholder={T("Or type your own department", "या अपना department लिखें")} className={box} />
                        <button disabled={busy === "dept_add"} className={btn}><Plus className="h-4 w-4" />{T("Add", "जोड़ें")}</button>
                      </form>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <form onSubmit={(e) => { e.preventDefault(); void act("unit_add", unit, T("Added. Now open it and choose its departments.", "जोड़ दिया। अब इसे खोलकर department चुनें।")).then((ok) => ok && setUnit({ name: "", about: "" })); }} className="grid gap-2 sm:grid-cols-[1fr_2fr_auto]">
          <input value={unit.name} onChange={(e) => setUnit({ ...unit, name: e.target.value })} required minLength={2} placeholder={T("Company name", "कंपनी का नाम")} className={box} />
          <input value={unit.about} onChange={(e) => setUnit({ ...unit, about: e.target.value })} placeholder={T("What it does, in a line", "क्या करती है, एक लाइन में")} className={box} />
          <button disabled={busy === "unit_add"} className={btn}><Plus className="h-4 w-4" />{T("Add", "जोड़ें")}</button>
        </form>
      </Card>

      {/* Quick start: a ready setup for the owner's kind of business */}
      {!d.missing && d.round3 && (() => {
        const body = (
          <>
            <div className="mb-3 flex flex-wrap gap-1.5">
              {BIZ_KITS.map((k) => <button type="button" key={k.id} onClick={() => setKit({ ...kit, id: kit.id === k.id ? "" : k.id })} className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${kit.id === k.id ? "border-primary bg-primary text-white" : "border-border text-ink"}`}>{k.emoji} {T(k.en, k.hi)}</button>)}
            </div>
            {(() => { const k = BIZ_KITS.find((x) => x.id === kit.id); if (!k) return null; return (
              <div className="rounded-xl bg-surface2 p-3">
                <p className="mb-2 text-xs font-semibold">{T("This will be made (you can change or remove anything later):", "ये बनेगा (बाद में कुछ भी बदल या हटा सकते हैं):")}</p>
                <ul className="mb-3 space-y-1.5">
                  {k.teams.map((t) => <li key={t.name} className="text-xs"><b>{t.name}</b> — {t.duties.map((x) => `${x.photo ? "📷 " : ""}${x.title}`).join(" · ")}{t.metrics.length ? <span className="text-muted"> · {T("Numbers", "अंक")}: {t.metrics.map((x) => x.name).join(", ")}</span> : null}</li>)}
                </ul>
                <form onSubmit={(e) => { e.preventDefault(); void act("kit_apply", { kit: kit.id, unit_id: kit.unit_id, name: kit.name }).then((ok) => ok && setKit({ id: "", unit_id: "", name: "" })); }} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                  {d.units.length > 0 && <select value={kit.unit_id} onChange={(e) => setKit({ ...kit, unit_id: e.target.value })} className={box}><option value="">{T("A new business", "नया business")}</option>{d.units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>}
                  {!kit.unit_id && <input value={kit.name} onChange={(e) => setKit({ ...kit, name: e.target.value })} required minLength={2} placeholder={T("Your business name", "आपके business का नाम")} className={box} />}
                  <button disabled={busy === "kit_apply"} className={btn}>{busy === "kit_apply" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}{T("Set it up", "Setup कर दें")}</button>
                </form>
                <p className="mt-2 text-[11px] text-muted">{T("Nothing is sent to anyone now. Work starts going only after you add people to a team.", "अभी किसी को कुछ नहीं जाता। काम तभी जाना शुरू होता है जब आप किसी टीम में लोग जोड़ते हैं।")}</p>
              </div>); })()}
          </>
        );
        const title = T("Quick start: what do you run?", "झटपट शुरुआत: आपका काम क्या है?"), sub = T("Pick it. Its teams, daily work and numbers are made in one tap.", "चुनिए। उसकी टीमें, रोज़ का काम और अंक एक बटन में बन जाते हैं।");
        return d.depts.length === 0 ? <Card title={title} sub={sub}>{body}</Card>
          : <details className="rounded-2xl border border-border bg-surface p-4"><summary className="cursor-pointer text-sm font-semibold">{title} <span className="font-normal text-muted">— {T("add another ready setup", "एक और तैयार setup जोड़ें")}</span></summary><div className="mt-3">{body}</div></details>;
      })()}

      {/* Numbers and targets */}
      {d.round5 && d.depts.length > 0 && (
        <Card title={T("Numbers and targets", "अंक और target")} sub={T("Each department's own numbers. People say them in the evening answer and they are filled by themselves. Target = per person, per month.", "हर department के अपने अंक। लोग शाम के जवाब में बताते हैं और ये अपने-आप भर जाते हैं। Target = हर आदमी का, महीने का।")}>
          {numDepts.length === 0 && <p className="mb-3 text-sm text-muted">{T("No numbers yet. Open a company below and tap \"Add its usual numbers\" on a department, or add your own here.", "अभी कोई अंक नहीं। नीचे कंपनी खोलकर department पर \"इसके आम अंक जोड़ें\" दबाएँ, या यहाँ अपना जोड़ें।")}</p>}
          {numDepts.map((x) => {
            const members = deptMembers(x.id), ids = members.map((p) => p.id);
            return (
              <div key={x.id} className="mb-3 rounded-xl border border-border p-2.5">
                <p className="text-sm font-bold">{deptLabel(x)} <span className="text-[11px] font-normal text-muted">· {members.length ? members.map((p) => p.name).join(", ") : T("no one in it yet", "अभी कोई आदमी नहीं")}</span></p>
                <ul className="mt-1 divide-y divide-border">
                  {d.metrics.filter((m) => m.dept_id === x.id).map((m) => {
                    const l = metricLine(m, d.numbers, ids, today);
                    return (
                      <li key={m.id} className="py-2">
                        <div className="flex items-center gap-2">
                          <p className="min-w-0 flex-1 text-sm font-semibold">{m.name}{l.behind && <span className="ml-1 text-[11px] font-semibold text-red-600">⚠️ {T("behind", "पीछे")}</span>}</p>
                          <label className="flex items-center gap-1 text-[11px] text-muted">{T("Target", "Target")}<input key={`${m.id}-${m.target}`} type="number" min={0} defaultValue={m.target || ""} placeholder="0" onBlur={(e) => { const v = Number(e.target.value) || 0; if (v !== m.target) void act("metric_edit", { id: m.id, target: v }); }} className="w-20 rounded-lg border border-border bg-bg px-2 py-1 text-xs text-ink" /></label>
                          <button onClick={() => { if (confirm(T(`Remove ${m.name}? Its saved numbers go too.`, `${m.name} हटाएँ? इसके भरे अंक भी हट जाएँगे।`))) void act("metric_del", { id: m.id }); }} aria-label={T("Remove", "हटाएँ")} className="rounded-lg p-1.5 text-muted hover:bg-surface2"><Trash2 className="h-3.5 w-3.5" /></button>
                        </div>
                        <p className="text-xs">{T("Today", "आज")} <b>{fmt(m, l.today)}</b> · {T("Month", "महीना")} <b>{fmt(m, l.month)}</b>{l.target > 0 && <> / {fmt(m, l.target)} ({l.pct}%)</>}</p>
                        {l.target > 0 && <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface2"><div className={`h-full ${l.behind ? "bg-red-500" : "bg-green-600"}`} style={{ width: `${Math.min(100, l.pct ?? 0)}%` }} /></div>}
                        {members.length > 1 && <p className="mt-1 text-[11px] text-muted">{members.map((p) => { const o = metricLine(m, d.numbers, [p.id], today); return `${p.name}: ${fmt(m, o.month)}${o.behind ? " ⚠️" : ""}`; }).join(" · ")}</p>}
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
          {d.metrics.length > 0 && (
            <form onSubmit={(e) => { e.preventDefault(); void act("number_set", { ...num, value: Number(num.value) }, T("Saved for today.", "आज के लिए save हो गया।")).then((ok) => ok && setNum({ ...num, value: "" })); }} className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1fr_auto_auto]">
              <select value={num.person_id} onChange={(e) => setNum({ ...num, person_id: e.target.value, metric_id: "" })} required className={box}><option value="">{T("Fill today's number: who?", "आज का अंक भरें: किसका?")}</option>{active.filter((p) => d.metrics.some((m) => d.roles.some((r) => r.person_id === p.id && r.dept_id === m.dept_id))).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
              <select value={num.metric_id} onChange={(e) => setNum({ ...num, metric_id: e.target.value })} required className={box}><option value="">{T("Which number?", "कौन सा अंक?")}</option>{d.metrics.filter((m) => d.roles.some((r) => r.person_id === num.person_id && r.dept_id === m.dept_id)).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
              <input value={num.value} onChange={(e) => setNum({ ...num, value: e.target.value })} required inputMode="decimal" placeholder="0" className={box} />
              <button disabled={busy === "number_set"} className={btn}><Check className="h-4 w-4" />{T("Save", "Save")}</button>
            </form>
          )}
          <form onSubmit={(e) => { e.preventDefault(); void act("metric_add", { ...metric, target: Number(metric.target) || 0 }, T("Added.", "जोड़ दिया।")).then((ok) => ok && setMetric({ ...metric, name: "", target: "" })); }} className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1fr_auto_auto_auto]">
            <select value={metric.dept_id} onChange={(e) => setMetric({ ...metric, dept_id: e.target.value })} required className={box}><option value="">{T("New number for: department?", "नया अंक: किस department का?")}</option>{d.depts.map((x) => <option key={x.id} value={x.id}>{deptLabel(x)}</option>)}</select>
            <input value={metric.name} onChange={(e) => setMetric({ ...metric, name: e.target.value })} required minLength={2} placeholder={T("What is counted, e.g. Calls", "क्या गिनना है, जैसे: Calls")} className={box} />
            <select value={metric.unit} onChange={(e) => setMetric({ ...metric, unit: e.target.value })} aria-label={T("Count or rupees", "गिनती या रुपये")} className={box}><option value="">{T("Count", "गिनती")}</option><option value="₹">₹</option></select>
            <input value={metric.target} onChange={(e) => setMetric({ ...metric, target: e.target.value })} inputMode="decimal" placeholder={T("Target / month", "Target / महीना")} className={box} />
            <button disabled={busy === "metric_add"} className={`${btn} col-span-2 sm:col-span-1`}><Plus className="h-4 w-4" />{T("Add", "जोड़ें")}</button>
          </form>
        </Card>
      )}

      {/* The sales people's CRM */}
      {d.round5 && (d.crm.length > 0 || d.crmFree > 0) && (
        <Card title={T("Sales team (from the CRM)", "Sales टीम (CRM से)")} sub={T("For team members who are also CRM agents with the same mobile number. They see their own figures in the evening question.", "उन लोगों के लिए जो इसी mobile नंबर से CRM में agent भी हैं। शाम के सवाल में उन्हें अपने आँकड़े दिखते हैं।")}>
          <ul className="divide-y divide-border">
            {d.crm.map((c) => (
              <li key={c.person_id} className="py-2">
                <p className="text-sm font-semibold">{personName(c.person_id)}</p>
                <p className="text-xs">{T(`${c.open} open leads`, `${c.open} lead खुली`)}{c.fresh > 0 && <span className="text-amber-600"> · {T(`${c.fresh} new, not worked`, `${c.fresh} नई, काम नहीं हुआ`)}</span>}{c.overdue > 0 && <span className="text-red-600"> · {T(`${c.overdue} follow-ups late`, `${c.overdue} follow-up देर से`)}</span>} · {T(`${c.sales} sales this month`, `इस महीने ${c.sales} sale`)}{c.sold > 0 ? ` (${rs(c.sold)})` : ""}</p>
              </li>
            ))}
          </ul>
          {d.crmFree > 0 && <p className="mt-2 rounded-xl bg-amber-500/10 p-2.5 text-xs text-amber-600">⚠️ {T(`${d.crmFree} new leads are not given to anyone.`, `${d.crmFree} नई lead किसी को दी ही नहीं गई।`)}</p>}
        </Card>
      )}

      {/* Salary sheet */}
      {d.round4 && d.people.length > 0 && (
        <Card title={T("Salary", "Salary")} sub={T("Cut = absent days + half of each half day + leave beyond the paid leave, at salary ÷ days in the month. Days nobody marked are not cut.", "कटौती = गैरहाज़िर दिन + आधे दिन का आधा + तय छुट्टी से ज़्यादा छुट्टी, salary ÷ महीने के दिन के हिसाब से। जिस दिन हाज़िरी नहीं लगी, वह नहीं कटता।")}>
          <div className="mb-3 flex gap-1.5">{[thisMonth, prevMonth(thisMonth)].map((m) => <button type="button" key={m} onClick={() => setPayMonth(m === thisMonth ? "" : m)} className={chip(month === m)}>{m === thisMonth ? T(`This month (${m})`, `इस महीने (${m})`) : T(`Last month (${m})`, `पिछला महीना (${m})`)}</button>)}</div>
          {sheet.length === 0 ? <p className="text-sm text-muted">{T("Fill each person's monthly salary in People (the pencil).", "'लोग' में पेंसिल दबाकर हर आदमी की महीने की salary भरें।")}</p> : (
            <ul className="divide-y divide-border">
              {sheet.map(({ p, s }) => (
                <li key={p.id} className="py-2.5">
                  <div className="flex items-baseline justify-between gap-2"><p className="text-sm font-semibold">{p.name}{d.round6 && <button type="button" disabled={busy === "pay_slip"} onClick={() => { if (confirm(T(`Send ${p.name} the ${month} salary slip on WhatsApp?`, `${p.name} को ${month} की salary slip WhatsApp पर भेजें?`))) void act("pay_slip", { person_id: p.id, month }, T("Slip sent.", "Slip भेज दी।")); }} className="ml-2 rounded-lg border border-border px-2 py-0.5 text-[11px] font-semibold text-muted">🧾 {T("Send slip", "Slip भेजें")}</button>}</p><p className="text-sm font-bold">{T("To pay", "देना बाकी")}: {rs(s.balance)}</p></div>
                  <p className="text-[11px] text-muted">{T(`Present ${s.present} · half ${s.half} · leave ${s.leave} · absent ${s.absent} · not marked ${s.unmarked}`, `हाज़िर ${s.present} · आधा ${s.half} · छुट्टी ${s.leave} · गैरहाज़िर ${s.absent} · नहीं लगी ${s.unmarked}`)}</p>
                  <p className="text-[11px] text-muted">{T("Salary", "Salary")} {rs(p.salary ?? 0)}{s.cut ? ` − ${T("cut", "कटौती")} ${rs(s.cut)}` : ""}{s.otPay ? ` + overtime ${s.otHours} ${T("h", "घंटे")} ${rs(s.otPay)}` : ""}{s.advance ? ` − advance ${rs(s.advance)}` : ""}{s.paid ? ` − ${T("paid", "दिया")} ${rs(s.paid)}` : ""}</p>
                </li>
              ))}
              <li className="flex items-baseline justify-between py-2.5 text-sm font-bold"><span>{T("Total to pay", "कुल देना बाकी")}</span><span>{rs(sheet.reduce((a, x) => a + x.s.balance, 0))}</span></li>
            </ul>
          )}
          {d.pay.filter((x) => x.month === month).length > 0 && (
            <ul className="mt-2 space-y-1">{d.pay.filter((x) => x.month === month).map((x) => <li key={x.id} className="flex items-center gap-2 rounded-lg bg-surface2 px-2.5 py-1.5 text-xs"><span className="min-w-0 flex-1">{x.day} · {personName(x.person_id)} · {x.kind === "advance" ? "Advance" : T("Salary paid", "Salary दी")} {rs(x.amount)}{x.note ? ` · ${x.note}` : ""}</span><button onClick={() => { if (confirm(T("Remove this entry?", "यह entry हटाएँ?"))) void act("pay_del", { id: x.id }); }} aria-label={T("Delete", "हटाएँ")} className="rounded p-1 text-muted hover:bg-surface"><Trash2 className="h-3.5 w-3.5" /></button></li>)}</ul>
          )}
          <form onSubmit={(e) => { e.preventDefault(); void act("pay_add", { ...pay, amount: Number(pay.amount), month }, T("Added. It is in the money list too.", "जोड़ दिया। पैसे के हिसाब में भी आ गया।")).then((ok) => ok && setPay({ ...pay, amount: "", note: "" })); }} className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-[2fr_auto_1fr_2fr_auto]">
            <select value={pay.person_id} onChange={(e) => setPay({ ...pay, person_id: e.target.value })} required className={box}><option value="">{T("Who", "किसे")}</option>{d.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
            <select value={pay.kind} onChange={(e) => setPay({ ...pay, kind: e.target.value })} className={box}><option value="advance">Advance</option><option value="salary">{T("Salary paid", "Salary दी")}</option></select>
            <input value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} required inputMode="decimal" placeholder="₹" className={box} />
            <input value={pay.note} onChange={(e) => setPay({ ...pay, note: e.target.value })} placeholder={T("Note", "Note")} className={box} />
            <button disabled={busy === "pay_add"} className={`${btn} col-span-2 sm:col-span-1`}><Plus className="h-4 w-4" />{T("Add", "जोड़ें")}</button>
          </form>
        </Card>
      )}

      {/* The week's score */}
      {d.round4 && scores.length > 0 && (
        <Card title={T("This week's score (out of 100)", "इस हफ़्ते का score (100 में से)")} sub={T("Last 7 days: work 50, answering the evening question 30, attendance 20. Sent to you with Sunday's report.", "पिछले 7 दिन: काम 50, शाम के सवाल का जवाब 30, हाज़िरी 20। रविवार की report के साथ आपको भेजा जाता है।")}>
          <ul className="divide-y divide-border">
            {scores.map(({ p, s }) => (
              <li key={p.id} className="flex items-center gap-3 py-2">
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-sm font-bold text-white ${(s.score ?? 0) >= 75 ? "bg-green-600" : (s.score ?? 0) >= 50 ? "bg-amber-500" : "bg-red-600"}`}>{s.score}</span>
                <div className="min-w-0 flex-1"><p className="text-sm font-semibold">{p.name}</p><p className="text-[11px] text-muted">{[s.work !== null && `${T("work", "काम")} ${s.work}%`, s.reply !== null && `${T("answers", "जवाब")} ${s.reply}%`, s.attendance !== null && `${T("attendance", "हाज़िरी")} ${s.attendance}%`].filter(Boolean).join(" · ")}</p></div>
              </li>
            ))}
          </ul>
        </Card>
      )}
      </>}

      {tab === "money" && <>
      {/* Money: this month by company, and the dues */}
      {d.round2 && (
        <Card title={T("Money this month", "इस महीने का पैसा")} sub={T("Filled from the evening answers by itself. Add anything else here, or just tell the AI on WhatsApp.", "शाम के जवाबों से अपने-आप भरता है। बाकी यहाँ जोड़ें, या WhatsApp पर AI को बता दें।")}>
          {(() => {
            const sum = (rows: MgrMoney[], k: string) => rows.filter((x) => x.kind === k).reduce((a, x) => a + x.amount, 0);
            const groups = [...d.units.map((u) => ({ name: u.name, rows: d.money.filter((x) => x.unit_id === u.id) })), { name: T("Other", "बाकी"), rows: d.money.filter((x) => !d.units.some((u) => u.id === x.unit_id)) }].filter((g) => g.rows.length);
            return groups.length === 0 ? <p className="text-sm text-muted">{T("Nothing yet this month.", "इस महीने अभी कुछ नहीं।")}</p> : (
              <ul className="divide-y divide-border">
                {groups.map((g) => { const i = sum(g.rows, "in"), o = sum(g.rows, "out"); return (
                  <li key={g.name} className="flex items-center justify-between gap-2 py-2 text-sm">
                    <span className="font-semibold">{g.name}</span>
                    <span className="text-right text-xs"><span className="text-good">+{rs(i)}</span> · <span className="text-red-600">−{rs(o)}</span> · <b>{rs(i - o)}</b></span>
                  </li>); })}
              </ul>
            );
          })()}
          {d.round5 && byCategory(d.money, "out").length > 0 && (
            <div className="mt-3 rounded-xl bg-surface2 p-2.5">
              <p className="text-xs font-semibold">{T("Where the money went", "खर्च कहाँ गया")}</p>
              <ul className="mt-1 space-y-0.5">{byCategory(d.money, "out").map((c) => <li key={c.category} className="flex justify-between text-xs"><span>{hi ? CAT_HI[c.category] ?? c.category : c.category || "No category"}</span><b>{rs(c.amount)}</b></li>)}</ul>
              {byCategory(d.money, "in").length > 0 && <p className="mt-2 text-xs text-muted">{T("Came from", "आया कहाँ से")}: {byCategory(d.money, "in").map((c) => `${hi ? CAT_HI[c.category] ?? c.category : c.category || "No category"} ${rs(c.amount)}`).join(" · ")}</p>}
            </div>
          )}
          {d.money.length > 0 && (
            <details className="mt-3">
              <summary className="cursor-pointer text-xs font-semibold text-muted">{T(`All entries this month (${d.money.length})`, `इस महीने की सारी entry (${d.money.length})`)}</summary>
              <ul className="mt-2 max-h-72 space-y-1 overflow-y-auto">{d.money.map((x, i) => <li key={x.id || i} className="flex items-center gap-2 rounded-lg bg-surface2 px-2.5 py-1.5 text-xs"><span className="min-w-0 flex-1">{x.day} · <b className={x.kind === "in" ? "text-good" : "text-red-600"}>{x.kind === "in" ? "+" : "−"}{rs(x.amount)}</b>{x.category ? ` · ${hi ? CAT_HI[x.category] ?? x.category : x.category}` : ""}{x.unit_id ? ` · ${unitName(x.unit_id)}` : ""}{x.note ? ` · ${x.note}` : ""}</span>{x.id && <button onClick={() => { if (confirm(T("Remove this entry?", "यह entry हटाएँ?"))) void act("money_del", { id: x.id }); }} aria-label={T("Delete", "हटाएँ")} className="rounded p-1 text-muted hover:bg-surface"><Trash2 className="h-3.5 w-3.5" /></button>}</li>)}</ul>
              <button type="button" onClick={downloadMoney} className="mt-2 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold">⬇ {T("Download for Excel", "Excel के लिए download")}</button>
            </details>
          )}
          <form onSubmit={(e) => { e.preventDefault(); void act("money_add", { ...money, amount: Number(money.amount) }, T("Added.", "जोड़ दिया।")).then((ok) => ok && setMoney({ ...money, amount: "", note: "" })); }} className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-[auto_1fr_1fr_2fr_auto]">
            <select value={money.kind} onChange={(e) => setMoney({ ...money, kind: e.target.value, category: "" })} className={box}><option value="out">{T("Spent", "खर्च")}</option><option value="in">{T("Received", "आया")}</option></select>
            <input value={money.amount} onChange={(e) => setMoney({ ...money, amount: e.target.value })} required inputMode="decimal" placeholder="₹" className={box} />
            {d.round5 && <select value={money.category} onChange={(e) => setMoney({ ...money, category: e.target.value })} aria-label={T("Category", "श्रेणी")} className={`${box} col-span-2 sm:col-span-5 sm:order-last`}><option value="">{T("Category (what for)", "श्रेणी (किस चीज़ का)")}</option>{(money.kind === "in" ? IN_CATS : OUT_CATS).map((c) => <option key={c} value={c}>{hi ? CAT_HI[c] : c}</option>)}</select>}
            <select value={money.unit_id} onChange={(e) => setMoney({ ...money, unit_id: e.target.value })} className={box}><option value="">{T("Company", "कंपनी")}</option>{d.units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
            <input value={money.note} onChange={(e) => setMoney({ ...money, note: e.target.value })} placeholder={T("For what", "किस लिए")} className={box} />
            <button disabled={busy === "money_add"} className={`${btn} col-span-2 sm:col-span-1`}><Plus className="h-4 w-4" />{T("Add", "जोड़ें")}</button>
          </form>
        </Card>
      )}
      {d.round2 && (
        <Card title={T("To pay and to receive", "देना और लेना")} sub={T("You are reminded two days before and on the day.", "2 दिन पहले और उसी दिन आपको याद दिलाया जाएगा।")}>
          {partyBalances(d.dues).length > 1 && (
            <div className="mb-3 rounded-xl bg-surface2 p-2.5">
              <p className="text-xs font-semibold">{T("By party", "पार्टी के हिसाब से")}</p>
              <ul className="mt-1 space-y-0.5">{partyBalances(d.dues).map((x) => <li key={x.party} className="flex justify-between gap-2 text-xs"><span className="truncate">{x.party}</span><span>{x.pay > 0 && <b className="text-red-600">{T("pay", "देना")} {rs(x.pay)}</b>}{x.pay > 0 && x.receive > 0 ? " · " : ""}{x.receive > 0 && <b className="text-good">{T("receive", "लेना")} {rs(x.receive)}</b>}</span></li>)}</ul>
              <p className="mt-1.5 flex justify-between border-t border-border pt-1.5 text-xs font-bold"><span>{T("Total", "कुल")}</span><span>{T("pay", "देना")} {rs(d.dues.filter((x) => x.kind === "pay").reduce((a, x) => a + x.amount, 0))} · {T("receive", "लेना")} {rs(d.dues.filter((x) => x.kind === "receive").reduce((a, x) => a + x.amount, 0))}</span></p>
            </div>
          )}
          {d.dues.length > 0 && (
            <ul className="mb-3 divide-y divide-border">
              {d.dues.map((x) => (
                <li key={x.id} className="flex items-center gap-2 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{x.kind === "pay" ? T("Pay", "देना") : T("Receive", "लेना")}: {x.party} — {rs(x.amount)}</p>
                    <p className="text-[11px] text-muted">{x.due_on}{x.note ? ` · ${x.note}` : ""}{x.remind ? T(` · 🔔 reminding them (${x.party_nudges ?? 0}/3 sent)`, ` · 🔔 इन्हें याद दिलाई जा रही है (${x.party_nudges ?? 0}/3 भेजी)`) : ""}</p>
                  </div>
                  <button onClick={() => void act("due_paid", { id: x.id }, T("Marked done.", "पूरा मार्क किया।"))} aria-label={T("Done", "हो गया")} className="rounded-lg p-1.5 text-good hover:bg-surface2"><Check className="h-4 w-4" /></button>
                  <button onClick={() => void act("due_del", { id: x.id })} aria-label={T("Delete", "हटाएँ")} className="rounded-lg p-1.5 text-muted hover:bg-surface2"><Trash2 className="h-4 w-4" /></button>
                </li>
              ))}
            </ul>
          )}
          <form onSubmit={(e) => { e.preventDefault(); void act("due_add", { ...due, amount: Number(due.amount) }, T("Added.", "जोड़ दिया।")).then((ok) => ok && setDue({ kind: due.kind, party: "", amount: "", due_on: "", note: "", phone: "", remind: false })); }} className="grid grid-cols-2 gap-2 sm:grid-cols-[auto_2fr_1fr_auto_auto]">
            <select value={due.kind} onChange={(e) => setDue({ ...due, kind: e.target.value })} className={box}><option value="pay">{T("I have to pay", "मुझे देना है")}</option><option value="receive">{T("I will receive", "मुझे लेना है")}</option></select>
            <input value={due.party} onChange={(e) => setDue({ ...due, party: e.target.value })} required minLength={2} placeholder={T("Whose (name)", "किसका (नाम)")} className={box} />
            <input value={due.amount} onChange={(e) => setDue({ ...due, amount: e.target.value })} required inputMode="decimal" placeholder="₹" className={box} />
            <input type="date" value={due.due_on} onChange={(e) => setDue({ ...due, due_on: e.target.value })} required aria-label={T("Date", "तारीख़")} className={box} />
            {d.round6 && due.kind === "receive" && (
              <div className="col-span-2 grid gap-2 rounded-xl bg-surface2 p-2.5 sm:col-span-5 sm:order-last sm:grid-cols-[1fr_2fr]">
                <input value={due.phone} onChange={(e) => setDue({ ...due, phone: e.target.value, remind: e.target.value ? due.remind : false })} inputMode="tel" placeholder={T("Their WhatsApp number", "उनका WhatsApp नंबर")} className={box} />
                <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={due.remind} disabled={!due.phone} onChange={(e) => setDue({ ...due, remind: e.target.checked })} />{T("Remind them on WhatsApp by itself: on the due day, then every 3rd day, 3 times in all", "इन्हें WhatsApp पर अपने-आप याद दिलाएँ: तारीख़ वाले दिन, फिर हर तीसरे दिन, कुल 3 बार")}</label>
              </div>
            )}
            <button disabled={busy === "due_add"} className={`${btn} col-span-2 sm:col-span-1`}><Plus className="h-4 w-4" />{T("Add", "जोड़ें")}</button>
          </form>
        </Card>
      )}

      {/* Stock */}
      {d.round6 && (
        <Card title={T("Stock", "Stock (माल)")} sub={T("Store, purchase, dispatch and production people can also just say it on WhatsApp (\"50 filters came, 20 went\"). You are told when an item reaches its low mark.", "Store, purchase, dispatch और production वाले WhatsApp पर बोलकर भी बता सकते हैं (\"50 filter आए, 20 गए\")। माल सीमा तक पहुँचे तो आपको बताया जाता है।")}>
          {d.stock.length > 0 && (
            <ul className="mb-3 divide-y divide-border">
              {d.stock.map((x) => { const low = x.low_at > 0 && x.qty <= x.low_at; return (
                <li key={x.id} className="flex items-center gap-2 py-2">
                  <p className="min-w-0 flex-1 text-sm font-semibold">{x.name}{x.unit_id ? <span className="text-[11px] font-normal text-muted"> · {unitName(x.unit_id)}</span> : null}{low && <span className="ml-1 text-[11px] font-semibold text-red-600">⚠️ {T("low", "कम")}</span>}</p>
                  <p className={`text-sm font-bold ${low ? "text-red-600" : ""}`}>{x.qty} {x.unit}</p>
                  <label className="flex items-center gap-1 text-[11px] text-muted">{T("Low at", "सीमा")}<input key={`${x.id}-${x.low_at}`} type="number" min={0} defaultValue={x.low_at || ""} placeholder="0" onBlur={(e) => { const v = Number(e.target.value) || 0; if (v !== x.low_at) void act("stock_edit", { id: x.id, low_at: v }); }} className="w-16 rounded-lg border border-border bg-bg px-2 py-1 text-xs text-ink" /></label>
                  <button onClick={() => { if (confirm(T(`Remove ${x.name}?`, `${x.name} हटाएँ?`))) void act("stock_del", { id: x.id }); }} aria-label={T("Remove", "हटाएँ")} className="rounded-lg p-1.5 text-muted hover:bg-surface2"><Trash2 className="h-3.5 w-3.5" /></button>
                </li>); })}
            </ul>
          )}
          {d.stock.length > 0 && (
            <form onSubmit={(e) => { e.preventDefault(); void act("stock_move", { id: mv.id, delta: (mv.dir === "in" ? 1 : -1) * Math.abs(Number(mv.n)), note: mv.note }, T("Saved.", "Save हो गया।")).then((ok) => ok && setMv({ ...mv, n: "", note: "" })); }} className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-[2fr_auto_1fr_2fr_auto]">
              <select value={mv.id} onChange={(e) => setMv({ ...mv, id: e.target.value })} required className={box}><option value="">{T("Item", "माल")}</option>{d.stock.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
              <select value={mv.dir} onChange={(e) => setMv({ ...mv, dir: e.target.value })} className={box}><option value="out">{T("Went out", "गया")}</option><option value="in">{T("Came in", "आया")}</option></select>
              <input value={mv.n} onChange={(e) => setMv({ ...mv, n: e.target.value })} required inputMode="decimal" placeholder={T("How many", "कितना")} className={box} />
              <input value={mv.note} onChange={(e) => setMv({ ...mv, note: e.target.value })} placeholder={T("Note", "Note")} className={box} />
              <button disabled={busy === "stock_move"} className={`${btn} col-span-2 sm:col-span-1`}><Check className="h-4 w-4" />{T("Save", "Save")}</button>
            </form>
          )}
          {d.moves.length > 0 && (
            <details className="mb-3"><summary className="cursor-pointer text-xs font-semibold text-muted">{T("Last movements", "पिछला आना-जाना")}</summary>
              <ul className="mt-2 space-y-1">{d.moves.map((m) => <li key={m.id} className="rounded-lg bg-surface2 px-2.5 py-1.5 text-xs">{m.day} · {d.stock.find((x) => x.id === m.item_id)?.name ?? "—"} <b className={m.delta > 0 ? "text-good" : "text-red-600"}>{m.delta > 0 ? "+" : ""}{m.delta}</b>{m.person_id ? ` · ${personName(m.person_id)}` : ""}{m.note ? ` · ${m.note}` : ""}</li>)}</ul>
            </details>
          )}
          <form onSubmit={(e) => { e.preventDefault(); void act("stock_add", item, T("Added.", "जोड़ दिया।")).then((ok) => ok && setItem({ ...item, name: "", qty: "", low_at: "" })); }} className="grid grid-cols-2 gap-2 sm:grid-cols-[2fr_1fr_1fr_1fr_1fr_auto]">
            <input value={item.name} onChange={(e) => setItem({ ...item, name: e.target.value })} required minLength={2} placeholder={T("New item, e.g. RO filter", "नया माल, जैसे: RO filter")} className={box} />
            <input value={item.unit} onChange={(e) => setItem({ ...item, unit: e.target.value })} placeholder={T("Unit (pcs, kg)", "इकाई (pcs, kg)")} className={box} />
            <input value={item.qty} onChange={(e) => setItem({ ...item, qty: e.target.value })} inputMode="decimal" placeholder={T("In stock now", "अभी कितना है")} className={box} />
            <input value={item.low_at} onChange={(e) => setItem({ ...item, low_at: e.target.value })} inputMode="decimal" placeholder={T("Warn at", "कितने पर चेतावनी")} className={box} />
            <select value={item.unit_id} onChange={(e) => setItem({ ...item, unit_id: e.target.value })} className={box}><option value="">{T("Company", "कंपनी")}</option>{d.units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
            <button disabled={busy === "stock_add"} className={`${btn} col-span-2 sm:col-span-1`}><Plus className="h-4 w-4" />{T("Add", "जोड़ें")}</button>
          </form>
        </Card>
      )}
      </>}

      {tab === "settings" && <>
      {d.round9 && (st.enabled || !!st.line_phone) && (
        <Card title={T("The AI Manager's WhatsApp number", "AI Manager का WhatsApp number")} sub={T("Only you and your team talk to it. Customers stay on your business number.", "इस पर सिर्फ़ आप और आपके लोग बात करते हैं। ग्राहक आपके business number पर ही रहेंगे।")}>
          <ManagerLine linePhone={d.settings.line_phone ?? ""} people={d.people} busy={busy} act={act} reload={load} />
        </Card>
      )}
      {d.round9 && (
        <Card title={T("What it looks after by itself", "वो खुद क्या-क्या देखता है")} sub={T("From your bills, stock and customers. The same work is never given twice.", "आपके bill, stock और ग्राहकों से। एक ही काम दो बार नहीं देता।")}>
          <ManagerWatch watch={d.settings.watch ?? {}} busy={busy} act={act} />
        </Card>
      )}

      {/* Settings */}
      <Card title={T("Times and rules", "समय और नियम")}>
        <div className="grid gap-2 sm:grid-cols-2">
          {d.round2 && <label className="text-xs text-muted">{T("Morning work list at", "सुबह काम की list का समय")}<select value={st.morning_hour ?? 9} onChange={(e) => setSt({ ...st, morning_hour: Number(e.target.value) })} className={`${box} mt-1`}>{hours.filter((h) => h <= 12).map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}</select></label>}
          <label className="text-xs text-muted">{T("Language of the WhatsApp messages (a person can have their own, in People)", "WhatsApp message की भाषा (किसी एक की अलग भाषा \"लोग\" में चुनें)")}<select value={st.lang || "hi"} onChange={(e) => setSt({ ...st, lang: e.target.value })} className={`${box} mt-1`}>{MGR_LANGS.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}</select></label>
          <label className="text-xs text-muted">{T("Ask everyone at", "सबसे पूछने का समय")}<select value={st.checkin_hour} onChange={(e) => setSt({ ...st, checkin_hour: Number(e.target.value) })} className={`${box} mt-1`}>{hours.map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}</select></label>
          <label className="text-xs text-muted">{T("Your report at", "आपकी report का समय")}<select value={st.report_hour} onChange={(e) => setSt({ ...st, report_hour: Number(e.target.value) })} className={`${box} mt-1`}>{hours.map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}</select></label>
          <label className="text-xs text-muted">{T("Your own WhatsApp number (report and alerts)", "आपका अपना WhatsApp नंबर (report और alert)")}<input value={st.owner_phone} onChange={(e) => setSt({ ...st, owner_phone: e.target.value })} inputMode="tel" placeholder="98XXXXXXXX" className={`${box} mt-1`} /></label>
          {d.round4 && <label className="text-xs text-muted">{T("Paid leave days a month (not cut from salary)", "महीने में कितनी छुट्टी पर salary नहीं कटेगी")}<input type="number" min={0} max={10} value={st.paid_leaves ?? 1} onChange={(e) => setSt({ ...st, paid_leaves: Number(e.target.value) })} className={`${box} mt-1`} /></label>}
          {d.round4 && <label className="flex items-center gap-2 self-end pb-2.5 text-xs"><input type="checkbox" checked={st.attendance !== false} onChange={(e) => setSt({ ...st, attendance: e.target.checked })} />{T("Ask everyone for attendance each morning", "हर सुबह सबसे हाज़िरी पूछें")}</label>}
          {d.round7 && d.round4 && <label className="text-xs text-muted">{T("Proof with attendance", "हाज़िरी के साथ सबूत")}<select value={st.att_proof ?? ""} onChange={(e) => setSt({ ...st, att_proof: e.target.value })} className={`${box} mt-1`}><option value="">{T("None — the word \"present\" is enough", "कुछ नहीं — \"हाज़िर\" लिखना काफ़ी है")}</option><option value="photo">{T("Selfie (a photo)", "Selfie (photo)")}</option><option value="location">{T("WhatsApp location (distance from the workplace is shown)", "WhatsApp location (काम की जगह से दूरी दिखती है)")}</option></select></label>}
          <label className="text-xs text-muted">{T("Tell me at once about money above ₹", "इससे ऊपर के पैसे की बात तुरंत बताएँ ₹")}<input type="number" min={0} value={st.approval_limit} onChange={(e) => setSt({ ...st, approval_limit: Number(e.target.value) })} className={`${box} mt-1`} /></label>
        </div>
        {d.round2 && <p className="mt-2 rounded-xl bg-surface2 p-2.5 text-xs">{T("Give orders on WhatsApp: from your own number above, write or speak to the AI Manager — \"Tell Nitin 5 demos by tomorrow evening\", \"3000 spent at the plant\", \"Pay Sharma 50000 on the 20th\", \"send report\". It confirms when done.", "WhatsApp से हुक्म दें: ऊपर वाले अपने नंबर से AI Manager के WhatsApp पर लिखें या बोलें — \"नितिन को बोलो कल शाम तक 5 demo\", \"Plant में 3000 खर्च\", \"शर्मा जी को 20 तारीख को 50000 देना है\", \"report भेजो\"। 15 मिनट के अंदर हो जाएगा, और जवाब आएगा।")}</p>}
        <p className="mt-2 text-[11px] text-muted">{T(st.line_phone ? "Messages to you and your team go only from the AI Manager's number." : "Messages go from your linked WhatsApp (Connections → WhatsApp). Your team's replies are never answered by the sales bot.", st.line_phone ? "आपको और आपके लोगों को message सिर्फ़ AI Manager के number से जाते हैं।" : "Message आपके जुड़े WhatsApp से जाते हैं (Connections → WhatsApp)। आपकी team के जवाब पर sales bot कुछ नहीं बोलेगा।")}</p>
        <button disabled={busy === "settings"} onClick={() => void act("settings", { ...st }, T("Saved.", "Save हो गया।"))} className={`${btn} mt-3`}>{busy === "settings" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}{T("Save", "Save करें")}</button>
      </Card>
      </>}
    </div>
  );
}
