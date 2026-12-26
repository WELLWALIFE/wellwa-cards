"use client";
// AI Manager → what it thinks (owner, 24 Dec 2026: "na keval report de balki better kaise kar sakte hain soche … jis cheez ki zarurat ho
// uski permission le"): its advice waiting for a yes or a no, the goals and how they stand, what sells and what fell with the facts
// beside it, where leads come from, what it did, and its limits. Data: /api/manager/gm (src/lib/gm-server.ts); the rules and the words
// are in src/lib/gm-calc.ts. Shows nothing until the database step (migration 0128) has run.
import { useCallback, useEffect, useRef, useState } from "react";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { Check, ChevronDown, Loader2, Plus, RefreshCw, Trash2, X } from "lucide-react";
import Link from "next/link";
import { api } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { Toggle } from "@/components/poster/automations";
import { GOAL_KINDS, goalFigure, goalName, sayProposal, sayTodo, sayWhy, sourceName, type GoalKind, type ItemLine, type Limits } from "@/lib/gm-calc";
import type { GmState, GoalRow, ProposalRow } from "@/lib/gm-server";

type Live = Extract<GmState, { missing: false }>;
type Answer = GmState & { ok?: boolean; error?: string; row?: ProposalRow | null };
const box = "w-full rounded-xl border border-border bg-bg px-3 py-2.5 text-sm outline-none focus:border-brand";
const chip = (on: boolean) => `rounded-full border px-3 py-1.5 text-xs font-semibold ${on ? "border-brand bg-brand text-white" : "border-border bg-surface2 text-ink"}`;
const rs = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const dayLabel = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", day: "numeric", month: "short" });
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
/** The first and the last day of the month `add` months after this one. */
const monthOf = (day: string, add: number) => { const [y, m] = day.split("-").map(Number); return [new Date(Date.UTC(y, m - 1 + add, 1)).toISOString().slice(0, 10), new Date(Date.UTC(y, m + add, 0)).toISOString().slice(0, 10)] as const; };
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const hourLabel = (h: number) => `${((h + 11) % 12) + 1}:00 ${h < 12 ? "AM" : "PM"}`;
const NEW_GOAL = { kind: "sale" as GoalKind, title: "", target: "", span: "this", from_day: "", to_day: "" };

function Card({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-surface p-4">
      <h2 className="text-sm font-bold">{title}</h2>
      {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}
/** A part that opens on a tap, so the page stays short. */
function Fold({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <details className="group rounded-2xl border border-border bg-surface">
      <summary className="flex cursor-pointer list-none items-center gap-2 p-4 text-sm font-bold [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">{title}{note && <span className="block text-xs font-normal text-muted">{note}</span>}</span>
        <ChevronDown aria-hidden className="h-4 w-4 shrink-0 text-muted transition group-open:rotate-180" />
      </summary>
      <div className="border-t border-border p-4">{children}</div>
    </details>
  );
}

/** What it remembers about the owner (src/lib/partner-talk.ts): every note is shown and can be forgotten, one by one or all at once. */
type MemNote = { id: string; text: string; created_at: string | null };
function MemoryFold() {
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const [notes, setNotes] = useState<MemNote[] | null>(null);      // null = not read yet, or this part is not ready
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [sure, setSure] = useState(false);                         // the "forget everything" sheet is open
  useEffect(() => {
    let on = true;
    void api<{ missing?: boolean; notes?: MemNote[] }>("/api/manager/memory", { fresh: true }).catch(() => null).then((r) => { if (on && r?.ok && !r.data.missing && Array.isArray(r.data.notes)) setNotes(r.data.notes); });
    return () => { on = false; };
  }, []);
  const forget = async (id?: string) => {
    setBusy(id ?? "all"); setErr("");
    const r = await api<{ notes?: MemNote[] }>(`/api/manager/memory?${id ? `id=${id}` : "all=1"}`, { method: "DELETE" }).catch(() => null);
    setBusy(""); setSure(false);
    if (!r?.ok || !Array.isArray(r.data.notes)) { setErr(T("Could not forget it just now. Try again.", "अभी नहीं भूल पाया, फिर से करें।")); return; }
    setNotes(r.data.notes);
  };
  if (!notes) return null;
  return (
    <>
      <Fold title={T("What I remember about you", "मुझे आपके बारे में क्या याद है")} note={notes.length ? T(`${notes.length} ${notes.length === 1 ? "thing" : "things"}. You can remove any of them.`, `${notes.length} बातें। कोई भी हटा सकते हैं।`) : T("Nothing yet.", "अभी कुछ नहीं।")}>
        <p className="text-xs text-muted">{T("I use this only when I talk to you, never with your customers.", "ये बातें मैं सिर्फ़ आपसे बात करते समय काम में लेता हूँ, आपके ग्राहकों के साथ कभी नहीं।")}</p>
        {err && <p role="alert" className="mt-2 text-xs font-semibold text-red-600">{err}</p>}
        {notes.length === 0 ? (
          <p className="mt-3 text-sm">{T("When you talk to me and tell me something about yourself, such as what to call you or your daily routine, I keep it here.", "जब आप मुझसे बात करते हुए अपने बारे में कुछ बताएँगे, जैसे आपको क्या कहकर बुलाऊँ या आपका रोज़ का routine, तो वह यहाँ दिखेगा।")}</p>
        ) : (
          <>
            <ul className="mt-2 divide-y divide-border">
              {notes.map((n) => (
                <li key={n.id} className="flex items-center gap-2 py-1.5">
                  <span className="min-w-0 flex-1 break-words text-sm">{n.text}</span>
                  <button type="button" disabled={!!busy} onClick={() => { void confirmSheet({ title: T("Forget this?", "यह बात भूल जाऊँ?"), body: T(`“${n.text}” — it cannot be brought back. You can tell me again.`, `“${n.text}” — यह वापस नहीं आएगी। आप मुझे फिर से बता सकते हैं।`), ok: T("Forget", "भूल जाओ"), danger: true, hi }).then((yes) => { if (yes) void forget(n.id); }); }} aria-label={T(`Forget: ${n.text}`, `भूल जाओ: ${n.text}`)} className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border text-muted disabled:opacity-50">{busy === n.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}</button>
                </li>
              ))}
            </ul>
            <button type="button" disabled={!!busy} onClick={() => setSure(true)} className="mt-3 inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-xs font-semibold text-red-600 disabled:opacity-50"><Trash2 className="h-3.5 w-3.5" />{T("Forget everything", "सब कुछ भूल जाओ")}</button>
          </>
        )}
      </Fold>
      {sure && (
        <div role="dialog" aria-modal="true" aria-label={T("Forget everything?", "सब कुछ भूल जाऊँ?")} className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={() => !busy && setSure(false)}>
          <div className="w-full max-w-md rounded-t-2xl bg-surface p-4 pb-6 sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-base font-bold">{T("Forget everything?", "सब कुछ भूल जाऊँ?")}</h3>
            <p className="mt-1 text-sm text-muted">{T(`I will forget all ${notes.length} things I know about you. This cannot be brought back. Your business records are not touched.`, `आपके बारे में याद सभी ${notes.length} बातें मैं भूल जाऊँगा। ये वापस नहीं आएँगी। आपके बिज़नेस का हिसाब जस का तस रहेगा।`)}</p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button type="button" disabled={!!busy} onClick={() => setSure(false)} className="min-h-11 rounded-xl border border-border px-3 text-sm font-semibold disabled:opacity-50">{T("Keep them", "रहने दो")}</button>
              <button type="button" disabled={!!busy} onClick={() => void forget()} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-red-600 px-3 text-sm font-semibold text-white disabled:opacity-50">{busy === "all" && <Loader2 className="h-4 w-4 animate-spin" />}{T("Yes, forget", "हाँ, भूल जाओ")}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function ManagerGm({ onChange }: { onChange?: () => void }) {
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const [d, setD] = useState<Live | null>(null);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [adding, setAdding] = useState(false);
  const [goal, setGoal] = useState(NEW_GOAL);
  const [all, setAll] = useState(false);          // every piece of advice, not only the first three
  const checked = useRef(false);

  const act = useCallback(async (action: string, json: Record<string, unknown> = {}): Promise<Answer | null> => {
    setBusy(action === "decide" ? `decide:${String(json.id)}` : action); setErr(""); setMsg("");
    const r = await api<Answer>("/api/manager/gm", { method: "POST", json: { action, ...json } }).catch(() => null);
    setBusy("");
    if (!r?.ok || r.data.missing) { setErr(r?.data?.error || (hi ? "नहीं हो पाया, फिर से करें।" : "That did not work. Try again.")); return null; }
    setD(r.data);
    return r.data;
  }, [hi]);
  const [careWho, setCareWho] = useState<string[]>([]);      // who a customer's complaint would go to now
  const load = useCallback(async () => {
    const r = await api<GmState & { care_people?: string[] }>("/api/manager/gm", { fresh: true }).catch(() => null);
    if (r?.ok && Array.isArray(r.data.care_people)) setCareWho(r.data.care_people.slice(0, 3));
    if (!r?.ok || r.data.missing) return;
    setD(r.data);
    // Nothing checked yet, or not since half a day: look once now (the daily run does it for an account that is switched on).
    if (!checked.current && (!r.data.checked_at || Date.now() - Date.parse(r.data.checked_at) > 12 * 3600_000)) { checked.current = true; await act("check"); }
  }, [act]);
  useEffect(() => { void load(); }, [load]);

  if (!d) return null;
  const P = d.insight?.products, L = d.insight?.leads, M = d.insight?.money;
  const waiting = d.proposals.filter((p) => p.status === "pending"), shown = all ? waiting : waiting.slice(0, 3);
  const past = d.proposals.filter((p) => p.status !== "pending").sort((a, b) => (b.decided_at ?? b.created_at).localeCompare(a.decided_at ?? a.created_at)).slice(0, 12);
  const fig = (g: GoalRow, n: number) => goalFigure(g.kind, n);

  async function decide(p: ProposalRow, approve: boolean) {
    const a = await act("decide", { id: p.id, approve });
    const r = a?.row?.result ?? {};
    if (!a?.row) return;
    setMsg(!approve ? T("All right, I will not do it.", "ठीक है, ये नहीं करूँगा।")
      : a.row.status !== "done" ? T("It could not be done. Try again.", "ये नहीं हो पाया, फिर से करें।")
      : r.watch ? T("Switched on. From now on I give this work by myself.", "चालू कर दिया। आगे से ये काम मैं खुद दूँगा।")
      : r.who ? T(`Given to ${String(r.who)} on WhatsApp.`, `${String(r.who)} को WhatsApp पर काम दे दिया।`)
      : T("Added to your own work (Work tab).", "आपके अपने काम में जोड़ दिया (काम वाले हिस्से में)।"));
    onChange?.();
  }
  async function saveGoal() {
    const span = goal.span === "next" ? monthOf(d!.day, 1) : goal.span === "three" ? [monthOf(d!.day, 0)[0], monthOf(d!.day, 2)[1]] as const : goal.span === "own" ? [goal.from_day, goal.to_day] as const : monthOf(d!.day, 0);
    if (await act("goal_add", { kind: goal.kind, title: goal.title, target: goal.target, from_day: span[0], to_day: span[1] })) { setGoal(NEW_GOAL); setAdding(false); }
  }
  const saveLimits = (patch: Partial<Limits>) => void act("limits", { ...d.limits, ...patch });
  const resultText = (p: ProposalRow) => {
    const r = p.result ?? {}, auto = r.auto ? T(" (without asking, as you allowed)", " (बिना पूछे, जैसा आपने कहा)") : "";
    if (p.status === "rejected") return T("You said no", "आपने मना किया");
    if (p.status === "expired") return T("No answer in 14 days", "14 दिन जवाब नहीं आया");
    if (p.status !== "done") return T("Could not be done", "नहीं हो पाया");
    return (r.watch ? T("Switched on: I give this work by myself now", "चालू: अब ये काम मैं खुद देता हूँ") : r.who ? T(`Given to ${String(r.who)}`, `${String(r.who)} को काम दिया`) : T("Added to your own work", "आपके अपने काम में जोड़ा")) + auto;
  };
  const outcomeText = (p: ProposalRow) => {
    if (typeof p.outcome?.value !== "number" || typeof p.base?.value !== "number") return "";
    if (p.base.metric === "sale_week") return T(`A week later: sale in 7 days ${rs(p.base.value)} → ${rs(p.outcome.value)}`, `एक हफ़्ते बाद: 7 दिन की बिक्री ${rs(p.base.value)} से ${rs(p.outcome.value)}`);
    return p.base.metric === "leads_week" ? T(`A week later: ${p.base.value} → ${p.outcome.value} leads in a week`, `एक हफ़्ते बाद: हफ़्ते की lead ${p.base.value} से ${p.outcome.value}`)
      : T(`Two weeks later: ${p.base.value} → ${p.outcome.value} sold in 30 days`, `दो हफ़्ते बाद: 30 दिन की बिक्री ${p.base.value} से ${p.outcome.value}`);
  };
  const facts = (xs: ItemLine["why"]) => xs.map((w) => sayWhy(w, hi)).join("; ");
  const item = (x: ItemLine, kind: "top" | "fall" | "out") => (
    <li key={`${kind}:${x.key}`} className="py-2 text-sm">
      <p><b>{x.name}</b> <span className="text-muted">· {kind === "out" ? T(`${x.left ?? 0} left`, `${x.left ?? 0} बचे`) : `${rs(x.rupees)} · ${T(`${x.units} sold`, `${x.units} बिके`)}`}{kind === "fall" && ` (${T("was", "पहले")} ${x.was})`}{kind !== "out" && x.pct !== null && x.pct !== 0 && ` · ${x.pct > 0 ? "+" : ""}${x.pct}%`}</span></p>
      {kind === "out" ? <p className="text-xs text-muted">{(x.left ?? 0) <= 0 ? T(`Sold ${x.units} in 30 days and none is left.`, `30 दिन में ${x.units} बिके और अब एक भी नहीं बचा।`) : T(`Sells ${x.units} in 30 days: about ${x.daysLeft ?? 0} days of stock.`, `30 दिन में ${x.units} बिकते हैं: लगभग ${x.daysLeft ?? 0} दिन का माल है।`)}</p>
        : x.why.length > 0 && <p className="text-xs text-muted">{T("Why", "क्यों")}: {facts(x.why)}</p>}
      {kind === "fall" && x.todo.length > 0 && <p className="text-xs"><b>{T("What to do", "क्या करें")}:</b> {x.todo.map((w) => sayTodo(w, hi)).join(", ")}</p>}
    </li>
  );
  const head = "mt-3 text-xs font-bold uppercase tracking-wide text-muted first:mt-0";

  return (
    <>
      {err && <p className="rounded-xl bg-red-500/10 p-3 text-sm text-red-600">{err}</p>}
      {msg && <p className="rounded-xl bg-green-500/10 p-3 text-sm text-green-600">{msg}</p>}

      <span id="gm-advice" className="block scroll-mt-24" />
      {/* What waits for the owner's yes or no */}
      {waiting.length > 0 && (
        <Card title={T("My advice: your yes or no", "मेरी सलाह: आपकी हाँ या ना")} sub={T("From your own records. Nothing here is done until you say yes.", "आपके अपने हिसाब से निकली हैं। आपकी हाँ के बिना इनमें से कुछ नहीं होगा।")}>
          <ul className="space-y-2">
            {shown.map((p) => { const s = sayProposal(p, hi), on = busy === `decide:${p.id}`; return (
              <li key={p.id} className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3">
                <p className="text-sm font-bold">{s.title}</p>
                <p className="mt-0.5 text-xs text-muted">{s.why}</p>
                <p className="mt-1.5 whitespace-pre-line text-sm">{s.plan}</p>
                {s.links && s.links.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{s.links.map((l) => <Link key={l.href} href={l.href} className="inline-flex min-h-10 items-center rounded-lg border border-border bg-surface px-3 text-xs font-semibold text-brand">{l.label} →</Link>)}</div>}
                <div className="mt-2 flex gap-2">
                  <button type="button" disabled={!!busy} onClick={() => void decide(p, true)} className="inline-flex items-center gap-1.5 rounded-lg bg-green-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-60">{on ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}{T("Yes, do it", "हाँ, कर दो")}</button>
                  <button type="button" disabled={!!busy} onClick={() => void decide(p, false)} className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-4 py-2 text-xs font-semibold disabled:opacity-60"><X className="h-3.5 w-3.5" />{T("No", "नहीं")}</button>
                </div>
              </li>
            ); })}
          </ul>
          {waiting.length > 3 && <button type="button" onClick={() => setAll(!all)} className="mt-2 text-xs font-semibold text-muted underline">{all ? T("Show fewer", "कम दिखाएँ") : T(`Show all ${waiting.length}`, `सब ${waiting.length} देखें`)}</button>}
        </Card>
      )}

      {/* Goals */}
      <span id="gm-goals" className="block scroll-mt-24" />
      <Card title={T("Your goals", "आपके लक्ष्य")} sub={T("Write what you want, how much and by when. I count every day against it.", "लिखिए क्या चाहिए, कितना और कब तक। मैं हर दिन का हिसाब इसी से लगाऊँगा।")}>
        {d.goals.length > 0 && (
          <ul className="mb-3 space-y-3">
            {d.goals.map((g) => { const p = g.pace, name = g.title || goalName(g.kind, hi); return (
              <li key={g.id} className="rounded-xl bg-surface2 p-3">
                <div className="flex items-start gap-2">
                  {g.kind === "other" && <input type="checkbox" checked={!!g.done_at} disabled={!!busy} onChange={(e) => void act("goal_done", { id: g.id, done: e.target.checked })} aria-label={T("Done", "हो गया")} className="mt-1 h-4 w-4" />}
                  <p className={`min-w-0 flex-1 text-sm font-semibold ${g.done_at ? "text-muted line-through" : ""}`}>{name}<span className="block text-[11px] font-normal text-muted">{dayLabel(g.from_day)} → {dayLabel(g.to_day)}</span></p>
                  <button type="button" disabled={!!busy} onClick={() => { void confirmSheet({ title: T(`Remove the goal “${name}”?`, `लक्ष्य “${name}” हटाएँ?`), body: T("It cannot be brought back. You can set a new goal.", "यह वापस नहीं आएगा। आप नया लक्ष्य रख सकते हैं।"), ok: T("Remove", "हटाएँ"), danger: true, hi }).then((yes) => { if (yes) void act("goal_del", { id: g.id }); }); }} aria-label={T(`Remove the goal ${name}`, `लक्ष्य ${name} हटाएँ`)} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface"><Trash2 className="h-4 w-4" /></button>
                </div>
                {g.kind !== "other" && <>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-border" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, p.pct)} aria-label={name}><div className={`h-full rounded-full ${p.reached ? "bg-green-600" : p.behind ? "bg-amber-500" : "bg-brand"}`} style={{ width: `${Math.min(100, Math.max(0, p.pct))}%` }} /></div>
                  <p className="mt-1.5 text-sm"><b>{fig(g, p.done)}</b> / {fig(g, g.target)} <span className="text-muted">({p.pct}%)</span></p>
                  <p className="text-xs text-muted">{p.reached ? T("Reached.", "लक्ष्य पूरा हो गया।")
                    : p.over ? T("The time is over.", "समय पूरा हो गया।")
                    : p.early ? T(`Starts on ${dayLabel(g.from_day)}: ${fig(g, p.perDay)} a day will be needed.`, `${dayLabel(g.from_day)} से शुरू होगा: रोज़ ${fig(g, p.perDay)} चाहिए होगा।`)
                    : p.behind ? T(`Behind: it should have stood at ${fig(g, p.expected)} by last night. It now needs ${fig(g, p.perDay)} a day (${p.daysLeft} days left). At this pace it ends at ${fig(g, p.forecast)}.`, `पीछे हैं: कल रात तक ${fig(g, p.expected)} होना था। अब रोज़ ${fig(g, p.perDay)} चाहिए (${p.daysLeft} दिन बाकी)। इसी रफ़्तार से ${fig(g, p.forecast)} पर रुकेगा।`)
                    : T(`On its way: ${fig(g, p.perDay)} a day is needed (${p.daysLeft} days left).`, `ठीक चल रहा है: रोज़ ${fig(g, p.perDay)} चाहिए (${p.daysLeft} दिन बाकी)।`)}</p>
                  {p.behind && g.kind === "sale" && (P?.falling.length || M?.oldOwed || L?.untouched) ? (
                    <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-xs" aria-label={T("Where the gap is", "कमी कहाँ से है")}>
                      <li className="-ml-4 list-none font-semibold">{T("Where the gap is:", "कमी कहाँ से है:")}</li>
                      {P?.falling.slice(0, 2).map((x) => <li key={x.key}>{T(`${x.name} brings ${rs(x.wasRupees - x.rupees)} less than before`, `${x.name} से पहले के मुकाबले ${rs(x.wasRupees - x.rupees)} कम आ रहा है`)}</li>)}
                      {!!M?.oldOwed && <li>{T(`${rs(M.oldOwed)} is owed to you for over 30 days`, `${rs(M.oldOwed)} का उधार 30 दिन से ज़्यादा पुराना है`)}</li>}
                      {!!L?.untouched && <li>{T(`${L.untouched} new leads have not been spoken to`, `${L.untouched} नई lead से अभी बात नहीं हुई`)}</li>}
                    </ul>
                  ) : null}
                </>}
              </li>
            ); })}
          </ul>
        )}
        {adding ? (
          <div className="space-y-2 rounded-xl border border-border p-3">
            <div className="flex flex-wrap gap-1.5">{GOAL_KINDS.map((k) => <button key={k} type="button" aria-pressed={goal.kind === k} onClick={() => setGoal({ ...goal, kind: k })} className={chip(goal.kind === k)}>{goalName(k, hi)}</button>)}</div>
            {goal.kind === "other"
              ? <input value={goal.title} onChange={(e) => setGoal({ ...goal, title: e.target.value })} maxLength={120} aria-label={T("What you want", "क्या चाहिए")} placeholder={T("What you want, e.g. two more delivery boys", "क्या चाहिए, जैसे: दो और delivery वाले")} className={box} />
              : <input value={goal.target} onChange={(e) => setGoal({ ...goal, target: e.target.value.replace(/[^\d.]/g, "") })} inputMode="decimal" aria-label={T("How much", "कितना")} placeholder={goal.kind === "sale" || goal.kind === "profit" ? T("How much, in rupees", "कितना, रुपये में") : T("How many", "कितनी")} className={box} />}
            <div className="flex flex-wrap gap-1.5">{([["this", T("This month", "इस महीने")], ["next", T("Next month", "अगले महीने")], ["three", T("3 months", "3 महीने")], ["own", T("My dates", "अपनी तारीख़ें")]] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={goal.span === k} onClick={() => setGoal({ ...goal, span: k })} className={chip(goal.span === k)}>{l}</button>)}</div>
            {goal.span === "own" && <div className="grid grid-cols-2 gap-2">
              <label className="text-xs text-muted">{T("From", "कब से")}<input type="date" value={goal.from_day} onChange={(e) => setGoal({ ...goal, from_day: e.target.value })} className={box} /></label>
              <label className="text-xs text-muted">{T("By", "कब तक")}<input type="date" value={goal.to_day} onChange={(e) => setGoal({ ...goal, to_day: e.target.value })} className={box} /></label>
            </div>}
            <div className="flex gap-2">
              <button type="button" disabled={!!busy} onClick={() => void saveGoal()} className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">{busy === "goal_add" && <Loader2 className="h-4 w-4 animate-spin" />}{T("Save the goal", "लक्ष्य save करें")}</button>
              <button type="button" onClick={() => { setAdding(false); setGoal(NEW_GOAL); }} className="rounded-xl border border-border px-4 py-2.5 text-sm font-semibold">{T("Cancel", "रहने दें")}</button>
            </div>
          </div>
        ) : <button type="button" onClick={() => setAdding(true)} className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-xs font-semibold"><Plus className="h-3.5 w-3.5" />{T("Add a goal", "लक्ष्य जोड़ें")}</button>}
      </Card>

      {/* What sells, and what fell */}
      <Fold title={T("What is selling, and why", "क्या बिक रहा है, और क्यों")} note={P && P.total + P.wasTotal > 0 ? T(`Last 30 days ${rs(P.total)} · the 30 before ${rs(P.wasTotal)}`, `पिछले 30 दिन ${rs(P.total)} · उससे पहले के 30 दिन ${rs(P.wasTotal)}`) : undefined}>
        {!P || P.total + P.wasTotal === 0 ? <p className="text-sm text-muted">{T("No bill in the last 60 days, so there is nothing to compare yet. Make your bills in Shubhora and this fills by itself.", "पिछले 60 दिन में कोई bill नहीं है, इसलिए अभी तुलना नहीं हो सकती। Bill Shubhora में बनाएँ, ये अपने आप भर जाएगा।")}</p> : <>
          {P.top.length > 0 && <><p className={head}>{T("Sells the most", "सबसे ज़्यादा बिका")}</p><ul className="divide-y divide-border">{P.top.map((x) => item(x, "top"))}</ul></>}
          {P.falling.length > 0 && <><p className={head}>{T("Sells less than before", "पहले से कम बिक रहा है")}</p><ul className="divide-y divide-border">{P.falling.map((x) => item(x, "fall"))}</ul></>}
          {P.runout.length > 0 && <><p className={head}>{T("Out, or about to run out", "खत्म है, या होने वाला है")}</p><ul className="divide-y divide-border">{P.runout.map((x) => item(x, "out"))}</ul></>}
          {P.rising.filter((x) => !P.top.some((t) => t.key === x.key)).length > 0 && <><p className={head}>{T("Picking up", "तेज़ी पकड़ रहा है")}</p><p className="mt-1 text-sm">{P.rising.filter((x) => !P.top.some((t) => t.key === x.key)).map((x) => `${x.name} (${x.was} → ${x.units})`).join(", ")}</p></>}
          {P.deadCount > 0 && <><p className={head}>{T("Not sold in 60 days", "60 दिन से नहीं बिका")}</p><p className="mt-1 text-sm">{T(`${P.deadCount} items`, `${P.deadCount} सामान`)}{P.deadValue > 0 && T(`, about ${rs(P.deadValue)} of stock lying`, `, लगभग ${rs(P.deadValue)} का माल पड़ा है`)}: <span className="text-muted">{P.dead.map((x) => `${x.name} × ${x.left}`).join(", ")}{P.deadCount > P.dead.length && " …"}</span></p></>}
          {P.pairs.length > 0 && <><p className={head}>{T("Bought together", "साथ में बिकते हैं")}</p><p className="mt-1 text-sm">{P.pairs.map((x) => `${x.a} + ${x.b} (${T(`${x.n} bills`, `${x.n} bill में`)})`).join(", ")}</p></>}
        </>}
        {M && (M.mtd > 0 || M.lastMtd > 0 || M.owed > 0) && <p className="mt-3 border-t border-border pt-3 text-sm">{T(`Sale this month so far ${rs(M.mtd)} · last month up to the same date ${rs(M.lastMtd)}.`, `इस महीने अब तक बिक्री ${rs(M.mtd)} · पिछले महीने इसी तारीख़ तक ${rs(M.lastMtd)}।`)}{M.owed > 0 && ` ${T(`Customers owe ${rs(M.owed)}${M.oldOwed > 0 ? `, of it ${rs(M.oldOwed)} for over 30 days` : ""}.`, `ग्राहकों से लेना ${rs(M.owed)}${M.oldOwed > 0 ? `, इसमें ${rs(M.oldOwed)} 30 दिन से ज़्यादा पुराना` : ""}।`)}`}</p>}
      </Fold>

      {/* Leads */}
      <Fold title={T("Where your leads come from", "Lead कहाँ से आ रही हैं")} note={L ? T(`Last 7 days ${L.a} · the 7 before ${L.b}${L.pct !== null ? ` (${L.pct > 0 ? "+" : ""}${L.pct}%)` : ""}`, `पिछले 7 दिन ${L.a} · उससे पहले के 7 दिन ${L.b}${L.pct !== null ? ` (${L.pct > 0 ? "+" : ""}${L.pct}%)` : ""}`) : undefined}>
        {!L || L.sources.length === 0 ? <p className="text-sm text-muted">{T("No new lead in the last 60 days.", "पिछले 60 दिन में कोई नई lead नहीं आई।")}</p> : <>
          {L.why.length > 0 && <p className="mb-2 rounded-xl bg-amber-500/10 p-2.5 text-sm">{T("Fewer this week", "इस हफ़्ते कम आईं")}: {L.why.map((w) => sayWhy(w, hi)).join("; ")}{(L.todo ?? []).length > 0 && <span className="mt-1 block"><b>{T("What to do", "क्या करें")}:</b> {(L.todo ?? []).map((w) => sayTodo(w, hi)).join("; ")}</span>}</p>}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-muted"><tr><th className="py-1 pr-2 font-semibold">{T("From", "कहाँ से")}</th><th className="px-2 py-1 text-right font-semibold">{T("7 days", "7 दिन")}</th><th className="px-2 py-1 text-right font-semibold">{T("7 before", "उससे पहले")}</th><th className="px-2 py-1 text-right font-semibold">{T("30 days", "30 दिन")}</th><th className="py-1 pl-2 text-right font-semibold">{T("Became customers", "ग्राहक बने")}</th></tr></thead>
              <tbody className="divide-y divide-border">{L.sources.map((s) => <tr key={s.key}><td className="py-1.5 pr-2">{sourceName(s.key, hi)}</td><td className="px-2 py-1.5 text-right tabular-nums">{s.a}</td><td className="px-2 py-1.5 text-right tabular-nums">{s.b}</td><td className="px-2 py-1.5 text-right tabular-nums">{s.m}</td><td className="py-1.5 pl-2 text-right tabular-nums">{s.won} / {s.all}</td></tr>)}</tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-muted">{T("\"Became customers\" is out of the leads of the last 60 days.", "\"ग्राहक बने\" पिछले 60 दिन की lead में से है।")}{L.untouched > 0 && ` ${T(`${L.untouched} new leads have not been spoken to.`, `${L.untouched} नई lead से अभी बात नहीं हुई।`)}`}</p>
        </>}
      </Fold>

      {/* What it did */}
      {past.length > 0 && (
        <Fold title={T("What became of my advice", "मेरी सलाह का क्या हुआ")}>
          <ul className="divide-y divide-border">
            {past.map((p) => <li key={p.id} className="py-2 text-sm">{p.status === "done" ? "✅" : p.status === "rejected" ? "✋" : "⚠️"} {sayProposal(p, hi).title}<span className="block text-xs text-muted">{resultText(p)}{p.decided_at ? ` · ${when(p.decided_at)}` : ""}</span>{outcomeText(p) && <span className="block text-xs font-semibold">{outcomeText(p)}</span>}</li>)}
          </ul>
        </Fold>
      )}

      {/* Its limits */}
      <Fold title={T("How far I may go", "मैं कहाँ तक जा सकता हूँ")} note={d.limits.brief ? T("Advice on WhatsApp is on. Money and messages to customers always wait for your yes.", "WhatsApp पर सलाह चालू है। पैसा और ग्राहकों को message हमेशा आपकी हाँ पर ही।")
        : T("Advice on WhatsApp is off: turn it on here. Money and messages to customers always wait for your yes.", "WhatsApp पर सलाह अभी बंद है, यहाँ से चालू करें। पैसा और ग्राहकों को message हमेशा आपकी हाँ पर ही।")}>
        <div className="space-y-3">
          <div className="flex items-center gap-3"><p className="min-w-0 flex-1 text-sm">{T("Write my advice to me on WhatsApp too", "मेरी सलाह मुझे WhatsApp पर भी लिखो")}<span className="block text-xs text-muted">{T("Once a day at most. Off = only on this screen.", "दिन में ज़्यादा से ज़्यादा एक बार। बंद = सिर्फ़ इस screen पर।")}</span></p><Toggle on={d.limits.brief} busy={busy === "limits"} label={T("Advice on WhatsApp", "सलाह WhatsApp पर")} onClick={() => saveLimits({ brief: !d.limits.brief })} /></div>
          <div className="flex items-center gap-3"><p className="min-w-0 flex-1 text-sm">{T("Give work to the team without asking me first", "टीम को काम मुझसे पूछे बिना दे दो")}<span className="block text-xs text-muted">{T("Only work inside the business, such as asking a supplier's rate or calling a buyer. I am told what was given.", "सिर्फ़ अंदर का काम, जैसे supplier से rate पूछना या ग्राहक को call करना। क्या दिया, ये मुझे बताया जाएगा।")}</span></p><Toggle on={d.limits.auto_team} busy={busy === "limits"} label={T("Work without asking", "बिना पूछे काम")} onClick={() => saveLimits({ auto_team: !d.limits.auto_team })} /></div>
          <div className="flex items-center gap-3"><p className="min-w-0 flex-1 text-sm">{T("Send a customer's complaint to customer care, not to me", "ग्राहक की शिकायत मुझे नहीं, customer care को भेजो")}<span className="block text-xs text-muted">{careWho.length
            ? T(`A complaint, or "I want to talk to a person", on WhatsApp goes to ${careWho.join(", ")}; a complaint is also written down and followed up. Orders and bookings still come to you. If it cannot be sent, it comes to you.`, `WhatsApp पर शिकायत, या "किसी से बात करनी है", ${careWho.join(", ")} को जाएगी; शिकायत लिख भी ली जाएगी और उसका पीछा होगा। Order और booking आपको ही आएँगे। भेजी न जा सके तो आपको आएगी।`)
            : T("Nobody is in a Customer Support department yet (People → departments). Until someone is, these keep coming to you even with this on.", "Customer Support विभाग में अभी कोई नहीं है (People → विभाग)। जब तक कोई नहीं है, यह चालू होने पर भी ये आपको ही आएँगे।")}</span></p><Toggle on={d.limits.care} busy={busy === "limits"} label={T("Complaints to customer care", "शिकायतें customer care को")} onClick={() => saveLimits({ care: !d.limits.care })} /></div>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs text-muted">{T("Do not write to me from", "इस समय से मुझे मत लिखो")}<select value={d.limits.quiet_from} disabled={!!busy} onChange={(e) => saveLimits({ quiet_from: Number(e.target.value) })} className={box}>{HOURS.map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}</select></label>
            <label className="text-xs text-muted">{T("until", "इस समय तक")}<select value={d.limits.quiet_to} disabled={!!busy} onChange={(e) => saveLimits({ quiet_to: Number(e.target.value) })} className={box}>{HOURS.map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}</select></label>
          </div>
        </div>
      </Fold>

      {/* What it remembers about the owner */}
      <MemoryFold />

      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <button type="button" disabled={!!busy} onClick={() => void act("check")} className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 font-semibold text-ink disabled:opacity-50">{busy === "check" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}{T("Check my records now", "मेरा हिसाब अभी जाँचो")}</button>
        {d.checked_at && <span>{T("Last checked", "पिछली जाँच")}: {when(d.checked_at)}</span>}
      </div>
    </>
  );
}
