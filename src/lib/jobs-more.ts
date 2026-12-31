// Orders & job cards, the additions of the final review (part B, number 27): the trial date and the "Urgent" mark, how an
// advance was paid, the day report, and a karigar's piece-rate wage of a month. Pure: no network, no clock unless a day is
// given. Money in PAISE. Tested in jobs-more.test.mjs.
//
// Where it is kept:
//   urgent, trial_date, karigar_rate_paise on job_orders and rate_paise on job_karigars: migration 0161 (until it has run the
//   app does not ask for them and does not show them);
//   how a payment was made: job_events.status of a "payment" line (that column was empty for payments, so no migration);
//   older lines are read from their note ("Cash", "UPI", "Card").

export const PAY_MODES = [
  { key: "cash", en: "Cash", hi: "नकद" },
  { key: "upi", en: "UPI", hi: "UPI" },
  { key: "card", en: "Card", hi: "Card" },
  { key: "bank", en: "Bank", hi: "बैंक" },
] as const;
export type PayMode = (typeof PAY_MODES)[number]["key"];

/** A mode from anything a form sends; "" when it is none of ours. */
export function cleanMode(v: unknown): PayMode | "" {
  const s = String(v ?? "").trim().toLowerCase();
  return PAY_MODES.find((m) => m.key === s)?.key ?? "";
}
/** How a payment line was paid: what was picked, else what its note says, else "" (not said). */
export function modeOf(e: { status?: string | null; note?: string | null }): PayMode | "" {
  const picked = cleanMode(e.status);
  if (picked) return picked;
  const note = String(e.note ?? "");
  const m = /\b(cash|upi|card|bank)\b/i.exec(note);
  if (m) return cleanMode(m[1]);
  return /नकद/.test(note) ? "cash" : /बैंक/.test(note) ? "bank" : "";
}
export const modeLabel = (mode: string, hi: boolean) => { const m = PAY_MODES.find((x) => x.key === mode); return m ? (hi ? m.hi : m.en) : ""; };

const DAY = /^\d{4}-\d{2}-\d{2}$/, MONTH = /^\d{4}-\d{2}$/;
export const isDay = (v: unknown): v is string => typeof v === "string" && DAY.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
export const isMonth = (v: unknown): v is string => typeof v === "string" && MONTH.test(v) && Number(v.slice(5)) >= 1 && Number(v.slice(5)) <= 12;
/** The India day ("YYYY-MM-DD") of a moment. */
export const istDayOf = (at: string | number | Date) => new Date(at).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
/** A day of the shop's calendar as two moments: from midnight in India to the next midnight. */
export function dayRange(day: string): { start: string; end: string } {
  const start = new Date(`${day}T00:00:00+05:30`);
  return { start: start.toISOString(), end: new Date(start.getTime() + 86400_000).toISOString() };
}
/** A month ("YYYY-MM") the same way. */
export function monthRange(month: string): { start: string; end: string } {
  const y = Number(month.slice(0, 4)), m = Number(month.slice(5, 7));
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  return { start: new Date(`${month}-01T00:00:00+05:30`).toISOString(), end: new Date(`${next}-01T00:00:00+05:30`).toISOString() };
}
/** The day before / after. */
export function dayPlus(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);
}

const CLOSED = ["delivered", "cancelled"];
type Marks = { status: string; urgent?: boolean | null; trial_date?: string | null };
/** Urgent counts only while the work is still in the shop. */
export const isUrgent = (j: Marks) => j.urgent === true && !CLOSED.includes(j.status);
/** The customer comes to try it on today (and it is not handed over yet). */
export const isTrialToday = (j: Marks, today: string) => !!j.trial_date && j.trial_date === today && !CLOSED.includes(j.status);
/** Urgent jobs on top; everything else keeps the order it came in. */
export function urgentFirst<T extends Marks>(jobs: T[]): T[] {
  return jobs.map((j, i) => ({ j, i })).sort((a, b) => Number(isUrgent(b.j)) - Number(isUrgent(a.j)) || a.i - b.i).map((x) => x.j);
}

export type DayJob = Marks & { created_at: string; delivered_at: string | null; due_date: string | null; amount_paise: number; advance_paise: number };
export type DayPay = { amount_paise: number | null; status?: string | null; note?: string | null; at: string };
export type DayMoney = Record<PayMode | "other" | "total", number>;
export type DayReport = {
  day: string;
  /** booked on the day (cancelled ones left out), and their charge */
  taken: { jobs: number; paise: number };
  /** handed over on the day, and their charge */
  delivered: { jobs: number; paise: number };
  /** money that came in on the day, by how it was paid ("other" = not said); a payment undone comes off */
  money: DayMoney;
  /** as it stands now: work still in the shop, and money still to come */
  pending: { jobs: number; urgent: number; late: number; dueJobs: number; duePaise: number };
  /** of the day: to be given, and trials */
  dueThatDay: number; trials: number;
};
/** The day's account of the job cards. `jobs` are the shop's jobs, `pays` its payment lines (any day: only the day's count). */
export function dayReport(jobs: DayJob[], pays: DayPay[], day: string): DayReport {
  const r: DayReport = {
    day, taken: { jobs: 0, paise: 0 }, delivered: { jobs: 0, paise: 0 },
    money: { cash: 0, upi: 0, card: 0, bank: 0, other: 0, total: 0 },
    pending: { jobs: 0, urgent: 0, late: 0, dueJobs: 0, duePaise: 0 }, dueThatDay: 0, trials: 0,
  };
  for (const j of jobs) {
    const cancelled = j.status === "cancelled";
    if (!cancelled && istDayOf(j.created_at) === day) { r.taken.jobs += 1; r.taken.paise += j.amount_paise || 0; }
    if (j.status === "delivered" && j.delivered_at && istDayOf(j.delivered_at) === day) { r.delivered.jobs += 1; r.delivered.paise += j.amount_paise || 0; }
    if (!CLOSED.includes(j.status)) {
      r.pending.jobs += 1;
      if (isUrgent(j)) r.pending.urgent += 1;
      if (j.due_date && j.due_date < day && j.status !== "ready") r.pending.late += 1;
      if (j.due_date === day) r.dueThatDay += 1;
      if (j.trial_date === day) r.trials += 1;
    }
    const due = Math.max(0, (j.amount_paise || 0) - (j.advance_paise || 0));
    if (!cancelled && j.amount_paise > 0 && due > 0) { r.pending.dueJobs += 1; r.pending.duePaise += due; }
  }
  for (const p of pays) {
    const amt = p.amount_paise || 0;
    if (!amt || istDayOf(p.at) !== day) continue;
    r.money[modeOf(p) || "other"] += amt;
    r.money.total += amt;
  }
  return r;
}

/* ---------------- a karigar's wage by the piece ---------------- */
export type WageJob = { id: string; number: number; item: string; work: string; qty: number; karigar_id: string | null; karigar_rate_paise?: number | null };
export type WageKarigar = { id: string; name: string; rate_paise?: number | null };
export type WageRow = { id: string; name: string; jobs: number; pieces: number; paise: number; /** pieces that have no rate yet: not in the total */ noRate: number };
/** The rate of one piece of this job: the job's own, else the karigar's usual one. 0 = none written. */
export const pieceRate = (j: Pick<WageJob, "karigar_rate_paise">, k: Pick<WageKarigar, "rate_paise"> | null | undefined) => Math.max(0, Math.round(Number(j.karigar_rate_paise) || 0)) || Math.max(0, Math.round(Number(k?.rate_paise) || 0));
/** The wage of each karigar for the jobs given: pieces × rate. A karigar with no finished job is not in the list. */
export function wageRows(jobs: WageJob[], karigars: WageKarigar[]): WageRow[] {
  const out = new Map<string, WageRow>();
  for (const j of jobs) {
    const k = karigars.find((x) => x.id === j.karigar_id);
    if (!k) continue;
    const row = out.get(k.id) ?? { id: k.id, name: k.name, jobs: 0, pieces: 0, paise: 0, noRate: 0 };
    const pcs = Math.max(1, Math.round(Number(j.qty) || 1)), rate = pieceRate(j, k);
    row.jobs += 1; row.pieces += pcs; row.paise += pcs * rate;
    if (!rate) row.noRate += pcs;
    out.set(k.id, row);
  }
  return [...out.values()].sort((a, b) => b.paise - a.paise || a.name.localeCompare(b.name));
}
/** The first time each job became ready (or was handed over): that is the month its piece-work counts in. */
export function firstFinished(events: { job_id: string; at: string }[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const e of events) if (!out[e.job_id] || e.at < out[e.job_id]) out[e.job_id] = e.at;
  return out;
}
/** The jobs whose first "ready" falls inside the range. */
export function finishedIn(first: Record<string, string>, start: string, end: string): string[] {
  const a = Date.parse(start), b = Date.parse(end);
  return Object.entries(first).filter(([, at]) => { const t = Date.parse(at); return t >= a && t < b; }).map(([id]) => id);
}
