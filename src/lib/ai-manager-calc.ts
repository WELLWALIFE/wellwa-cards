// AI Manager: the salary sheet and the weekly score (owner, 13 Dec 2026). Plain maths on rows, no server imports — used by the
// engine (WhatsApp report) and by the screen, and checked by scripts/test-ai-manager-calc.ts.
export type AttStatus = "present" | "half" | "leave" | "absent";
export type AttRow = { person_id: string; day: string; status: AttStatus; source?: string };
export type PayRow = { id: string; person_id: string; month: string; kind: "advance" | "salary"; amount: number; day: string; note: string };
type TaskRow = { person_id: string | null; status: string; due_at: string | null; done_at: string | null; day?: string | null };
type CheckRow = { person_id: string; day: string; answered_at: string | null };

const IST = 5.5 * 3600_000;
const istDay = (iso: string) => new Date(new Date(iso).getTime() + IST).toISOString().slice(0, 10);
/** Every date of a month ("YYYY-MM"). */
export function monthDays(month: string): string[] {
  const [y, m] = month.split("-").map(Number);
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
}
export const weekdayOf = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();
export const prevMonth = (month: string) => { const [y, m] = month.split("-").map(Number); return new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7); };
export const addDays = (day: string, n: number) => new Date(new Date(`${day}T00:00:00Z`).getTime() + n * 86_400_000).toISOString().slice(0, 10);

export type SalaryLine = { present: number; half: number; leave: number; absent: number; unmarked: number; cutDays: number; cut: number; earned: number; advance: number; paid: number; balance: number };
/** One person's month. Cut = absent days + half of each half day + leave beyond the paid leaves, at salary ÷ days in the month.
 *  A working day nobody marked is not cut (it is shown, for the owner to mark). */
export function salaryLine(p: { id: string; salary: number; week_off: number }, month: string, att: AttRow[], pay: PayRow[], paidLeaves: number, today: string): SalaryLine {
  const days = monthDays(month), mine = att.filter((a) => a.person_id === p.id && a.day.startsWith(month));
  const n = (s: AttStatus) => mine.filter((a) => a.status === s).length;
  const present = n("present"), half = n("half"), leave = n("leave"), absent = n("absent");
  const unmarked = days.filter((d) => d <= today && weekdayOf(d) !== p.week_off && !mine.some((a) => a.day === d)).length;
  const cutDays = absent + half * 0.5 + Math.max(0, leave - Math.max(0, paidLeaves));
  const salary = Number(p.salary) || 0;
  const cut = Math.min(salary, Math.round((salary / days.length) * cutDays));
  const sum = (k: string) => pay.filter((x) => x.person_id === p.id && x.month === month && x.kind === k).reduce((a, x) => a + Number(x.amount), 0);
  const advance = sum("advance"), paid = sum("salary"), earned = salary - cut;
  return { present, half, leave, absent, unmarked, cutDays, cut, earned, advance, paid, balance: earned - advance - paid };
}

export type ScoreLine = { score: number | null; work: number | null; reply: number | null; attendance: number | null; done: number; bad: number };
/** A person's score out of 100 for the days from..to: work 50 (done; done late counts half; late, stuck and missed count against),
 *  answering the evening question 30, attendance 20. A part with nothing to judge is left out and the rest is scaled up. */
export function scoreLine(personId: string, tasks: TaskRow[], checkins: CheckRow[], att: AttRow[], from: string, to: string, now = Date.now()): ScoreLine {
  const inRange = (d: string | null | undefined) => !!d && d >= from && d <= to;
  let good = 0, bad = 0, done = 0;
  for (const t of tasks.filter((x) => x.person_id === personId)) {
    if (t.status === "done" && t.done_at && inRange(istDay(t.done_at))) { done += 1; good += t.due_at && new Date(t.done_at).getTime() > new Date(t.due_at).getTime() ? 0.5 : 1; if (t.due_at && new Date(t.done_at).getTime() > new Date(t.due_at).getTime()) bad += 0.5; }
    else if (t.status === "missed" && inRange(t.day)) bad += 1;
    else if (t.status === "stuck") bad += 1;
    else if (t.status === "open" && t.due_at && new Date(t.due_at).getTime() < now) bad += 1;
  }
  const work = good + bad > 0 ? good / (good + bad) : null;
  const asked = checkins.filter((c) => c.person_id === personId && inRange(c.day));
  const reply = asked.length ? asked.filter((c) => c.answered_at).length / asked.length : null;
  const marks = att.filter((a) => a.person_id === personId && inRange(a.day) && a.status !== "leave");
  const attendance = marks.length ? marks.reduce((s, a) => s + (a.status === "present" ? 1 : a.status === "half" ? 0.5 : 0), 0) / marks.length : null;
  const parts = ([[work, 50], [reply, 30], [attendance, 20]] as const).filter(([v]) => v !== null) as [number, number][];
  const weight = parts.reduce((s, [, w]) => s + w, 0);
  const pct = (v: number | null) => (v === null ? null : Math.round(v * 100));
  return { score: weight ? Math.round((parts.reduce((s, [v, w]) => s + v * w, 0) / weight) * 100) : null, work: pct(work), reply: pct(reply), attendance: pct(attendance), done, bad: Math.round(bad * 10) / 10 };
}
