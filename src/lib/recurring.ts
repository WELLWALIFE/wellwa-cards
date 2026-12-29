// Recurring bills — the pure part (owner, 23 Dec 2026: coaching fees, gym, tiffin, rent — the same bill every month by itself).
// A plan = one customer, one line ("Monthly fees"), an amount, the day of the month and how often. The daily cron makes the bill on
// its day and sends it on WhatsApp. Kept in owner_prefs.crm.msRecurring. Money in paise, dates as India days "YYYY-MM-DD".
// Tested in recurring.test.mjs.
export type RecurEvery = 1 | 3 | 6 | 12;
export type RecurPlan = {
  id: string; name: string; phone: string; what: string; paise: number; gstBp: number; hsn: string;
  /** day of the month, 1–28 (so every month has it) */
  day: number; every: RecurEvery;
  /** the day its next bill is made */
  next: string; on: boolean; lastCode: string; lastAt: string;
  /** no bill is made after this day ("" = it goes on until switched off) */
  until: string;
};
export const RECUR_MAX = 300;
export const RECUR_EVERY: { v: RecurEvery; en: string; hi: string }[] = [
  { v: 1, en: "Every month", hi: "हर महीने" }, { v: 3, en: "Every 3 months", hi: "हर 3 महीने" },
  { v: 6, en: "Every 6 months", hi: "हर 6 महीने" }, { v: 12, en: "Every year", hi: "हर साल" },
];

const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const txt = (v: unknown, n: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const int = (v: unknown, min: number, max: number, d: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d; };
const ymd = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

/** The first bill day on or after `today`: this month's `day`, or next month's when it has passed. */
export function firstDue(today: string, day: number): string {
  const [y, m, d] = today.split("-").map(Number);
  if (day >= d) return ymd(y, m, day);
  return m === 12 ? ymd(y + 1, 1, day) : ymd(y, m + 1, day);
}
/** The bill day after one was made on `made` (an India day): `every` months on, on the plan's `day`. Counted from the day the bill
 *  was really made, so a plan that was paused for months does not make all the missed bills at once. */
export function nextDue(made: string, day: number, every: number): string {
  const [y, m] = made.split("-").map(Number);
  const k = (y * 12 + (m - 1)) + every;
  return ymd(Math.floor(k / 12), (k % 12) + 1, day);
}
export function cleanPlan(v: unknown, today: string): RecurPlan | null {
  const x = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const name = txt(x.name, 80), what = txt(x.what, 120), paise = int(x.paise, 0, 1e11, 0);
  let phone = String(x.phone ?? "").replace(/\D/g, "");
  if (phone.length === 12 && phone.startsWith("91")) phone = phone.slice(2);
  if (phone.length === 11 && phone.startsWith("0")) phone = phone.slice(1);
  if (!name || !what || paise < 100 || phone.length !== 10) return null;
  const day = int(x.day, 1, 28, 1);
  const every = ([1, 3, 6, 12] as const).find((e) => e === Number(x.every)) ?? 1;
  const id = /^[a-z0-9]{6,20}$/.test(String(x.id ?? "")) ? String(x.id) : "";
  return { id, name, phone, what, paise, gstBp: int(x.gstBp, 0, 2800, 0), hsn: txt(x.hsn, 8), day, every,
    next: isDay(x.next) ? x.next : firstDue(today, day), on: x.on !== false, lastCode: txt(x.lastCode, 40), lastAt: isDay(x.lastAt) ? x.lastAt : "", until: isDay(x.until) ? x.until : "" };
}
export function cleanPlans(v: unknown, today: string): RecurPlan[] {
  const out: RecurPlan[] = [];
  for (const p of (Array.isArray(v) ? v : []).slice(0, RECUR_MAX)) { const c = cleanPlan(p, today); if (c && c.id && !out.some((o) => o.id === c.id)) out.push(c); }
  return out;
}
/** The plans whose bill is to be made today (or was missed: the server was down, the plan was switched on late). */
export const duePlans = (plans: RecurPlan[], today: string) => plans.filter((p) => p.on && p.next <= today && (!p.until || p.next <= p.until));

/** The day a recurring bill is to be paid by: seven days after it is made (printed on the bill, read by the udhaar list). */
export function recurDueDate(made: string): string { const d = new Date(`${made}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 7); return d.toISOString().slice(0, 10); }
/** The WhatsApp of a recurring bill: what it is for and which month, the amount, by when, and the link that takes the payment (UPI QR,
 *  and "Pay online" when the shop connected Razorpay). Not the "thank you for shopping" of a counter bill. */
export function recurMessage(p: Pick<RecurPlan, "name" | "what">, b: { code: string; total_paise: number; due_date: string | null }, shop: string, link: string, made: string, hi = true): string {
  const rs = `₹${Math.round(b.total_paise / 100).toLocaleString("en-IN")}`;
  const month = new Date(`${made}T00:00:00Z`).toLocaleDateString(hi ? "hi-IN" : "en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
  const by = b.due_date ? new Date(`${b.due_date}T00:00:00Z`).toLocaleDateString(hi ? "hi-IN" : "en-IN", { day: "numeric", month: "short", timeZone: "UTC" }) : "";
  const who = p.name.trim() ? (hi ? `${p.name.trim()} जी` : p.name.trim()) : "";
  return (hi
    ? [`नमस्ते ${who} 🙏`, `${shop}: ${p.what} — ${month}`, `बिल ${b.code}: ${rs}`, by ? `कृपया ${by} तक भर दें।` : "", `यहाँ भरें / बिल देखें: ${link}`, "भर दिया हो तो धन्यवाद 🙏"]
    : [`Hello ${who} 🙏`, `${shop}: ${p.what} — ${month}`, `Bill ${b.code}: ${rs}`, by ? `Please pay by ${by}.` : "", `Pay here / see the bill: ${link}`, "Already paid? Thank you 🙏"]).filter(Boolean).join("\n");
}
