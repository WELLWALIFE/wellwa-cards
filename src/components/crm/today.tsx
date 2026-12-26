"use client";
// Today (docs/crm-pro.md 3.1): what to do now — overdue, due today, unread, fresh untouched leads, today's bookings,
// call-backs, leads going cold. Every row: Call · WhatsApp · Done. "Start calling" walks the due ones (CallList).
// Redesigned 27 Dec 2026: the counts on top are the buttons, and ONE list stands under them. Before, seven lists stood one under the other
// (150 unread chats in the middle), and the first five were said twice.
import { useCallback, useEffect, useState } from "react";
import { LoaderCircle, PhoneCall, UserPlus } from "lucide-react";
import { api } from "@/lib/poster-client";
import { useShell, telLink, fmtTime, ago, type LeadPro, type Task, starsOf, previewOf, tempOf } from "@/components/crm/shared";
import type { CallListItem } from "@/components/crm/call";
import { LeadLine, dueOf } from "@/components/crm/lead-line";
import { OUTCOME_LABEL } from "@/components/crm/i18n";
import { openTab, type TodayTab } from "@/lib/crm-place";

type Item = { lead: LeadPro; task?: Task; booking?: { id: string; service: string; starts_at: string }; why: string };
type Today = { overdue: Item[]; due: Item[]; unread: Item[]; fresh: Item[]; bookings: Item[]; callbacks: Item[]; cold: Item[]; counts: { due: number; unread: number; fresh: number; hot: number; calledToday: number; target: number } };
/** One line of a list: the row, and how it reads there. */
type Line = { x: Item; sub: string; next?: string; num?: number };
const PAGE = 12;

export function TodayScreen({ onCallList, firstName, startTab, onAdd }: { onCallList: (items: CallListItem[]) => void; firstName: string; startTab: TodayTab | null; onAdd?: () => void }) {
  const { L, as, openCustomer, startCall, version, reload } = useShell();
  const [d, setD] = useState<Today | null>(null);
  const [readBusy, setReadBusy] = useState(false);
  const [err, setErr] = useState("");
  const [chosen, setChosen] = useState<TodayTab | null>(startTab);
  const [shown, setShown] = useState(PAGE);
  /** The moment of the last load (refreshed every 30 s): what counts as "its time has come". */
  const [nowMs, setNowMs] = useState(0);
  const load = useCallback(async () => {
    const r = await api<Today & { error?: string }>(`/api/crm/today?x=1${as ? `&as=${as}` : ""}`).catch(() => null);
    if (!r?.ok) { setNowMs(Date.now()); setErr(!r || r.status >= 500 ? (L.hi ? "नहीं खुल पाया। फिर से कोशिश करें।" : "Could not load. Try again.") : r.data.error || L.failed); setD((x) => x ?? { overdue: [], due: [], unread: [], fresh: [], bookings: [], callbacks: [], cold: [], counts: { due: 0, unread: 0, fresh: 0, hot: 0, calledToday: 0, target: 0 } }); return; }
    setErr(""); setD(r.data); setNowMs(Date.now());
  }, [as, L.failed, L.hi]);
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t); }, [load, version]);
  if (!d) return <div className="grid place-items-center py-16"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
  // The call list, in a fixed order (owner, 23 Oct 2026: "har baar 1st number hi aata hai, jabki uska time abhi nahi aaya"):
  //   1. follow-ups whose time has come (the oldest first; a 6 pm one joins at 6 pm, not before),
  //   2. AI-answered calls that asked for a call back, 3. new leads nobody has called yet.
  // Visits and meetings are not calls; a customer called in the last 30 minutes waits (the call they just had counts).
  const calledJustNow = (x: Item) => !!x.lead.last_call_at && nowMs - new Date(x.lead.last_call_at).getTime() < 30 * 60_000;
  const dueNow = [...d.overdue, ...d.due].filter((x) => x.task && (x.task.kind === "call" || x.task.kind === "whatsapp" || x.task.kind === "other") && new Date(x.task.due_at).getTime() <= nowMs).sort((a, b) => (a.task!.due_at < b.task!.due_at ? -1 : 1));
  const laterToday = d.due.filter((x) => x.task && new Date(x.task.due_at).getTime() > nowMs);
  const callable: CallListItem[] = [...dueNow, ...d.callbacks, ...[...d.fresh].reverse()]
    .filter((x, i, a) => a.findIndex((y) => y.lead.id === x.lead.id) === i && x.lead.phone && !calledJustNow(x))
    .map((x) => ({ lead: x.lead, task: x.task, why: x.why }));
  // "Who first?" (owner, 18 Nov 2026): the five people worth the first calls of the day, each with the reason in words. Worked out from
  // what the CRM already knows - how late the follow-up is, hot / stars, the unread message, the deal's value, the AI's score and its
  // suggested next step - so it costs nothing and is there the moment the screen opens. The lateness, 🔥 and ★ stand on the line itself;
  // `why` holds only what is not drawn there.
  const first = (() => {
    const seen = new Map<string, { x: Item; pts: number; why: string[] }>();
    const add = (x: Item, pts: number, why = "") => {
      if (!x.lead.phone || x.lead.id.startsWith("b-") || calledJustNow(x)) return;
      const e = seen.get(x.lead.id) ?? { x, pts: 0, why: [] as string[] };
      e.pts += pts; if (why && !e.why.includes(why)) e.why.push(why); if (x.task && !e.x.task) e.x = x;
      seen.set(x.lead.id, e);
    };
    for (const x of d.overdue) { const days = x.task ? Math.max(0, Math.floor((nowMs - new Date(x.task.due_at).getTime()) / 864e5)) : 0; add(x, 40 + Math.min(20, days * 4)); }
    for (const x of dueNow) add(x, 30);
    for (const x of d.callbacks) add(x, 34, L.hi ? "call back माँगा था" : "asked for a call back");
    for (const x of d.unread) add(x, 22, L.hi ? "message का जवाब बाकी" : "message waiting for a reply");
    for (const x of d.fresh) add(x, 18, L.hi ? "नया lead, अभी call नहीं हुई" : "new lead, not called yet");
    for (const x of d.cold) add(x, 8, L.hi ? "ठंडा पड़ रहा है" : "going cold");
    for (const e of seen.values()) {
      const l = e.x.lead, t = tempOf(l), st = starsOf(l.tags);
      if (t === "hot") e.pts += 25; else if (t === "warm") e.pts += 8;
      if (st) e.pts += st * 5;
      if (l.value_paise > 0) { e.pts += Math.min(15, Math.log10(l.value_paise / 100 + 1) * 3); e.why.push(`₹${Math.round(l.value_paise / 100).toLocaleString("en-IN")}`); }
      e.pts += Math.min(10, (l.score ?? 0) / 10);
    }
    return [...seen.values()].sort((a, b) => b.pts - a.pts).slice(0, 5);
  })();
  const nextLater = laterToday.map((x) => x.task!.due_at).sort()[0];
  const total = d.overdue.length + d.due.length + d.unread.length + d.fresh.length + d.bookings.length + d.callbacks.length + d.cold.length;
  const date = new Date().toLocaleDateString(L.hi ? "hi-IN" : "en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long" });
  const preview = (l: LeadPro) => previewOf(l, L.hi, (o) => OUTCOME_LABEL[o]?.[L.lang] ?? o);
  /** Starred and hot first in a section (owner, 26 Oct 2026: "Hot / zaruri upar"). */
  const rank = (l: LeadPro) => starsOf(l.tags) * 10 + (tempOf(l) === "hot" ? 5 : tempOf(l) === "warm" ? 2 : 0);

  const n: Record<TodayTab, number> = { first: first.length, due: d.overdue.length + d.due.length, unread: d.counts.unread, fresh: d.fresh.length, callbacks: d.callbacks.length, bookings: d.bookings.length, cold: d.cold.length };
  const tab = openTab(n, chosen);
  const names: Record<TodayTab, string> = { first: L.hi ? "पहले इन्हें" : "Call first", due: L.due, unread: L.hi ? "नए message" : "Unread", fresh: L.hi ? "नए lead" : "New leads", callbacks: "Call back", bookings: "Booking", cold: L.hi ? "ठंडे पड़ रहे" : "Going cold" };
  // The first four always; the others only on a day that has them.
  const tabs = (Object.keys(names) as TodayTab[]).filter((k, i) => i < 4 || n[k] > 0);
  const lines: Line[] = tab === "first" ? first.map((e, i) => ({ x: e.x, num: i + 1, sub: e.why.join(" · ") || preview(e.x.lead), next: e.x.lead.ai_next || undefined }))
    : tab === "due" ? [...d.overdue, ...d.due].map((x) => ({ x, sub: x.task?.title || x.why || preview(x.lead) }))
    : tab === "unread" ? [...d.unread].sort((a, b) => rank(b.lead) - rank(a.lead)).map((x) => ({ x, sub: preview(x.lead) }))
    : tab === "bookings" ? d.bookings.map((x) => ({ x, sub: [x.booking?.service, x.booking ? fmtTime(x.booking.starts_at, L.hi) : ""].filter(Boolean).join(" · ") }))
    : tab === "callbacks" ? d.callbacks.map((x) => ({ x, sub: x.why || preview(x.lead) }))
    : (tab === "fresh" ? d.fresh : d.cold).map((x) => ({ x, sub: preview(x.lead) }));
  const row = ({ x, sub, next, num }: Line) => {
    const slot = x.lead.id.startsWith("b-");   // a booking by somebody who is not in the CRM: call them, there is no screen to open
    return <LeadLine key={`${x.lead.id}-${x.task?.id ?? x.booking?.id ?? ""}`} l={x.lead} sub={sub} next={next} num={num} due={slot ? null : dueOf(x.lead, L.hi, nowMs, x.task)}
      time={tab === "fresh" ? ago(x.lead.created_at, L.hi) : tab === "unread" || tab === "cold" ? ago(x.lead.last_activity_at, L.hi) : undefined}
      onOpen={() => { if (!slot) openCustomer(x.lead.id); }} onCall={() => { if (slot) window.location.href = telLink(x.lead.phone); else startCall(x.lead, load); }}
      onDone={x.task && tab === "due" ? async () => { await api("/api/crm/tasks", { method: "PATCH", json: { id: x.task!.id, as: as ?? undefined, done: true } }); load(); } : undefined} />;
  };
  const late = tab === "due" ? d.overdue.length : 0;
  const head = (t: string, cls = "text-muted") => <li key={t} className={`bg-surface2/50 px-3 py-1.5 text-xs font-bold ${cls}`}>{t}</li>;
  const pill = "shrink-0 rounded-full border border-border bg-surface px-3 text-xs font-semibold";

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5">
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-bold text-ink">{L.greeting(firstName)}</h2>
          <p className="text-xs text-muted">{date}</p>
        </div>
        <p className={`${pill} inline-flex min-h-9 items-center text-muted`}>📞 {L.hi ? "आज" : "Today"} <b className="ml-1 text-ink">{d.counts.target ? `${d.counts.calledToday}/${d.counts.target}` : d.counts.calledToday}</b><span className="ml-1">{L.hi ? "call हुईं" : d.counts.calledToday === 1 ? "call" : "calls"}</span></p>
        {callable.length > 0 && <button type="button" onClick={() => onCallList(callable)} className="grad-brand inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold text-white active:scale-[.99] @2xl:w-auto"><PhoneCall className="h-4 w-4" /> {L.startCalling(callable.length)}</button>}
      </div>
      {err && <p className="text-xs text-danger">{err}</p>}
      {/* Nothing on the list. A day with work done says so; a day (or an account) with nothing at all is told what this screen is
          for and given the first step. The words are true for a new account and for a quiet day alike. Not shown over a failed load. */}
      {total === 0 ? (!err && (d.counts.calledToday > 0
        ? <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted">{L.allClear}</p>
        : (
          <div className="rounded-2xl border border-dashed border-border p-6 text-center">
            <p className="text-sm font-semibold text-ink">{L.hi ? "आज के लिए यहाँ कुछ नहीं है" : "Nothing here for today"}</p>
            <p className="mt-1 text-sm text-muted">{L.hi ? "यह screen रोज़ बताती है कि आज किसे call करना है, कौन-सी नई enquiry आई है और किस message का जवाब बाकी है।" : "Every day this screen tells you who to call today, which new enquiries came in and which messages still need a reply."}</p>
            {onAdd && <button type="button" onClick={onAdd} className="mt-4 inline-flex min-h-11 items-center gap-1.5 rounded-xl grad-brand px-4 text-sm font-semibold text-white"><UserPlus className="h-4 w-4" /> {L.addLead}</button>}
          </div>
        ))) : (
        <>
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
            {tabs.map((k) => (
              <button key={k} type="button" onClick={() => { setChosen(k); setShown(PAGE); }} aria-pressed={tab === k}
                className={`min-w-[5rem] flex-1 shrink-0 rounded-2xl border px-2.5 py-2 text-left transition active:scale-[.98] ${tab === k ? "border-brand bg-brand-soft ring-1 ring-brand" : "border-border bg-surface hover:border-brand/40"}`}>
                <span className={`block text-xl font-extrabold leading-none ${k === "due" && d.overdue.length > 0 ? "text-danger" : n[k] ? "text-ink" : "text-faint"}`}>{n[k]}</span>
                <span className={`mt-1 block whitespace-nowrap text-[11px] font-semibold ${tab === k ? "text-brand-ink" : "text-muted"}`}>{names[k]}</span>
              </button>
            ))}
          </div>
          {tab === "unread" && d.unread.length > 0 && (
            <div className="flex items-center justify-between gap-2 px-1 text-xs text-muted">
              <span>{L.hi ? `${d.unread.length} लोग · ⭐ और 🔥 वाले ऊपर` : `${d.unread.length} ${d.unread.length === 1 ? "person" : "people"} · ⭐ and 🔥 first`}</span>
              <button type="button" disabled={readBusy} onClick={async () => { setReadBusy(true); try { const r = await api("/api/crm/read-all", { method: "POST", json: { as: as ?? undefined } }); if (r.ok) reload(); } finally { setReadBusy(false); } }}
                className={`${pill} min-h-9 text-ink disabled:opacity-50`}>✓ {L.hi ? "सब पढ़ा हुआ करें" : "Mark all read"}</button>
            </div>
          )}
          {lines.length === 0
            ? <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted">{L.hi ? "यहाँ अभी कुछ बाकी नहीं 👍" : "Nothing waiting here 👍"}</p>
            : (
              <section className="overflow-hidden rounded-2xl border border-border bg-surface shadow-card">
                <ul className="divide-y divide-border">
                  {late > 0 && head(`${L.overdue} · ${late}`, "text-danger")}
                  {lines.slice(0, shown).flatMap((x, i) => [...(tab === "due" && i === late && d.due.length > 0 ? [head(`${L.dueToday} · ${d.due.length}`, "text-lead")] : []), row(x)])}
                </ul>
                {lines.length > shown && <button type="button" onClick={() => setShown((x) => x + 25)} className="min-h-11 w-full border-t border-border text-xs font-semibold text-brand-ink">{L.loadMore} ({lines.length - shown})</button>}
              </section>
            )}
          {(tab === "first" || tab === "due") && laterToday.length > 0 && nextLater && <p className="text-center text-xs text-muted">{L.hi ? `⏳ आज बाद में ${laterToday.length} call — अपने समय पर call की सूची में आएँगे (अगली ${fmtTime(nextLater, true)} बजे)` : `⏳ ${laterToday.length} more call${laterToday.length === 1 ? "" : "s"} later today — they join the call list at their time (next at ${fmtTime(nextLater, false)})`}</p>}
        </>
      )}
    </div>
  );
}
