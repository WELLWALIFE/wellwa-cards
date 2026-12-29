// The clock on a complaint (29 Dec 2026, "भर्ती, event, course, शिकायत": Zoho Desk's best, the SLA timer). A complaint that was
// written by a customer (lib/biz.ts "ticket") has a promise in it: the "Fix by" day the owner typed, or — when none was typed — the
// usual time for its urgency: an urgent one the same day (12 hours), a normal one within 3 days. This file says, for one record, how
// the promise stands (time left, due today, late by how much) and when it is time to escalate: late, or urgent and nobody put on it
// after 4 hours. Pure; the list shows the line. Tested in biz-sla.test.mjs. Isomorphic: no 'use client', no 'server-only'.
import type { BizRecord } from "@/lib/biz";

export type Sla = {
  state: "done" | "ok" | "today" | "late";
  /** hours to the promise (negative = past it), whole hours */
  hours: number;
  /** who should hear of it now: nobody, the one it is given to, or the owner */
  escalate: "" | "staff" | "owner";
  /** the promise, as a day (YYYY-MM-DD) */
  due: string;
  en: string; hi: string;
};
type Rec = Pick<BizRecord, "status" | "day" | "created_at" | "data">;

const HOUR = 3600_000, IST = 5.5 * HOUR;
/** The usual promise when the owner typed no day: by urgency. */
export const USUAL_HOURS = { urgent: 12, normal: 72 } as const;
const istDay = (t: number) => new Date(t + IST).toISOString().slice(0, 10);

/** When the fix is promised: the end of the "Fix by" day (23:59 IST), else the usual hours from when it was written. */
export function dueAt(r: Rec): number {
  const created = Date.parse(r.created_at) || Date.now();
  if (typeof r.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.day)) return Date.parse(`${r.day}T23:59:00+05:30`);
  return created + (r.data?.priority === "urgent" ? USUAL_HOURS.urgent : USUAL_HOURS.normal) * HOUR;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const span = (h: number, hi: boolean) => (h < 24 ? (hi ? `${h} घंटे` : plural(h, "hour", "hours")) : hi ? `${Math.floor(h / 24)} दिन` : plural(Math.floor(h / 24), "day", "days"));

/** How the promise on a complaint stands at `now` (ms). A solved complaint has no clock. */
export function slaOf(r: Rec, now = Date.now()): Sla {
  const due = dueAt(r), dueDay = istDay(due), hours = Math.round((due - now) / HOUR);
  if (r.status === "done") return { state: "done", hours, escalate: "", due: dueDay, en: "Solved", hi: "हल हो गई" };
  const urgent = r.data?.priority === "urgent", staff = String(r.data?.staff ?? "").trim(), age = (now - (Date.parse(r.created_at) || now)) / HOUR;
  if (now > due) {
    const late = Math.max(1, Math.round((now - due) / HOUR));
    return { state: "late", hours, escalate: "owner", due: dueDay, en: `Late by ${span(late, false)} — tell the owner${staff ? ` (on it: ${staff})` : ""}`, hi: `${span(late, true)} देर — मालिक को बताएँ${staff ? ` (${staff} के पास है)` : ""}` };
  }
  // Urgent and nobody on it after four hours: the one who should take it must hear of it before the promise is broken.
  if (urgent && !staff && age >= 4) return { state: istDay(now) === dueDay ? "today" : "ok", hours, escalate: "staff", due: dueDay, en: `Urgent, nobody on it for ${span(Math.floor(age), false)} — give it to someone`, hi: `जल्दी वाली, ${span(Math.floor(age), true)} से किसी के पास नहीं — किसी को दें` };
  if (istDay(now) === dueDay) return { state: "today", hours, escalate: "", due: dueDay, en: hours > 0 ? `Due today — ${span(hours, false)} left` : "Due today", hi: hours > 0 ? `आज तक — ${span(hours, true)} बचे` : "आज तक" };
  return { state: "ok", hours, escalate: "", due: dueDay, en: `${span(hours, false)} left${urgent ? " (urgent)" : ""}`, hi: `${span(hours, true)} बचे${urgent ? " (जल्दी)" : ""}` };
}

/** How many open complaints are late, and how many fall due today — for the top of the list. */
export function slaCounts(rows: Rec[], now = Date.now()): { late: number; today: number } {
  let late = 0, today = 0;
  for (const r of rows) { const s = slaOf(r, now); if (s.state === "late") late++; else if (s.state === "today") today++; }
  return { late, today };
}
