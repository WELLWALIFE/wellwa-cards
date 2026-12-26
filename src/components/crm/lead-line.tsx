"use client";
// One customer as one line (owner, 27 Dec 2026: the CRM redesigned) — the same line in Today and in Customers. On a phone, and in the
// narrow list beside an open customer, it is stacked: the name, what was last said, then stage · follow-up · last call. With room these
// three stand in columns of their own.
import { useState, type ReactNode } from "react";
import { Check, CheckSquare, LoaderCircle, MessageCircle, Phone, Square } from "lucide-react";
import { useShell, waLink, waClick, Avatar, StagePill, ago, fmtTime, isPast, isToday, starsOf, tempOf, TEMP_LOOK, CLOSED, type LeadPro, type Task } from "@/components/crm/shared";
import { daysLate } from "@/lib/crm-place";

export type Due = { text: string; tone: "danger" | "lead" | "muted" } | null;
/** When this customer has to be spoken to: "57 days late", "Today 6 pm", "3 Jan". */
export function dueOf(l: LeadPro, hi: boolean, now: number, task?: Task): Due {
  const at = task?.due_at ?? (CLOSED.includes(l.status) ? null : l.next_follow_up);
  if (!at) return null;
  if (isPast(at)) {
    const n = daysLate(at, now);
    return { tone: "danger", text: n >= 1 ? (hi ? `${n} दिन late` : `${n} day${n === 1 ? "" : "s"} late`) : isToday(at) ? (hi ? `आज ${fmtTime(at, hi)} का` : `Due ${fmtTime(at, hi)}`) : (hi ? "कल का" : "Yesterday") };
  }
  return isToday(at) ? { tone: "lead", text: `${hi ? "आज" : "Today"} ${fmtTime(at, hi)}` } : { tone: "muted", text: ago(at, hi) };
}

const TONE = { danger: "font-semibold text-danger", lead: "font-semibold text-lead", muted: "text-muted" };
const round = "grid h-10 w-10 shrink-0 place-items-center rounded-full transition active:scale-95";

export function LeadLine({ l, sub, next, num, due, time, tags, pick, onOpen, onCall, onDone }: {
  l: LeadPro; sub: ReactNode; /** the AI's suggested next step */ next?: string; /** its place in "who first" */ num?: number; due: Due; time?: string;
  tags?: ReactNode; pick?: { on: boolean; toggle: () => void }; onOpen: () => void; onCall: () => void; onDone?: () => Promise<void>;
}) {
  const { L, openId } = useShell();
  const [busy, setBusy] = useState(false);
  const temp = tempOf(l), stars = starsOf(l.tags), active = openId === l.id;
  return (
    <li data-lead={l.id} className={`flex items-center gap-2 px-3 py-2.5 transition ${active ? "bg-brand-soft/70" : pick?.on ? "bg-brand-soft/40" : "hover:bg-surface2/50"}`}>
      {pick && <button type="button" onClick={pick.toggle} className="grid h-10 w-6 shrink-0 place-items-center text-brand-ink" aria-label="select">{pick.on ? <CheckSquare className="h-5 w-5" /> : <Square className="h-5 w-5 text-faint" />}</button>}
      <button type="button" onClick={pick ? pick.toggle : onOpen} aria-current={active ? "true" : undefined} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <span className="relative shrink-0">
          <Avatar name={l.name} phone={l.phone} size={10} />
          {num ? <span className="absolute -left-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-ink text-[11px] font-bold text-white ring-2 ring-surface">{num}</span> : null}
        </span>
        <span className="block min-w-0 flex-1 @3xl:grid @3xl:grid-cols-[minmax(0,1fr)_9rem_7rem_6.5rem] @3xl:items-center @3xl:gap-3">
          <span className="block min-w-0">
            <span className="flex items-center gap-1.5">
              <span className={`truncate text-sm text-ink ${l.unread > 0 ? "font-bold" : "font-semibold"}`}>{l.name || l.phone || "—"}</span>
              {l.unread > 0 && <span className="grid h-[18px] min-w-[18px] shrink-0 place-items-center rounded-full bg-brand px-1 text-[10px] font-bold text-white">{l.unread}</span>}
              {temp && !CLOSED.includes(l.status) && <span className="shrink-0 text-xs" title={TEMP_LOOK[temp].en}>{TEMP_LOOK[temp].icon}</span>}
              {stars > 0 && <span className="shrink-0 text-xs font-bold text-[#b45309]" aria-label={`${stars}/5`}>★{stars}</span>}
              {time && <span className="ml-auto shrink-0 pl-1 text-xs text-faint">{time}</span>}
            </span>
            <span className={`block truncate text-xs ${l.unread > 0 ? "text-ink" : "text-muted"}`}>{sub}</span>
            {next && <span className="block truncate text-xs text-ink"><span className="text-ai">→</span> {next}</span>}
          </span>
          <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs @3xl:contents">
            <span className="inline-flex flex-wrap items-center gap-1"><StagePill status={l.status} hi={L.hi} />{tags}</span>
            <span className={due ? TONE[due.tone] : "hidden text-faint @3xl:block"}>{due ? `⏰ ${due.text}` : "—"}</span>
            {/* In a narrow line the follow-up says enough; the last call is the first thing on the customer's own screen. */}
            <span className={`text-faint ${due ? "hidden @3xl:block" : ""}`}>📞 {l.last_call_at ? ago(l.last_call_at, L.hi) : (L.hi ? "call नहीं की" : "not called")}</span>
          </span>
        </span>
      </button>
      {l.phone && <button type="button" onClick={onCall} className={`${round} bg-brand-soft text-brand-ink`} aria-label={L.call} title={L.call}><Phone className="h-4 w-4" /></button>}
      {/* Beside an open customer the list is narrow: the name gets this button's place (WhatsApp is on the customer's own screen). */}
      {l.phone && !openId && <a href={waLink(l.phone)} onClick={waClick(l.phone)} target="_blank" rel="noreferrer" className={`${round} bg-good/10 text-good`} aria-label={L.whatsapp} title={L.whatsapp}><MessageCircle className="h-4 w-4" /></a>}
      {onDone && <button type="button" disabled={busy} onClick={async () => { setBusy(true); try { await onDone(); } finally { setBusy(false); } }} className={`${round} border border-border text-muted`} aria-label={L.done} title={L.done}>{busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}</button>}
    </li>
  );
}
