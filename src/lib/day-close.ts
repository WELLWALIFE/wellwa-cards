// Day close: the cash drawer of one day (migration 0159). Pure maths; lib/day-close-server.ts reads the day's facts.
//   should be in the drawer = opening + cash in - cash expenses - cash paid to suppliers - cash put in the bank
// "Cash in" is what lib/mobile.ts dayClose already works out (bills, udhaar received, advances; returns given back taken off).

export const PAY_MODES = ["cash", "upi", "card", "bank"] as const;
export type PayMode = (typeof PAY_MODES)[number];
/** One payment to a supplier, kept on the purchase (ms_purchases.pays). */
export type SupplierPay = { day: string; paise: number; mode: PayMode };

const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const paise = (v: unknown, max = 1e12) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n > 0 ? Math.min(max, n) : 0; };

export const payMode = (v: unknown): PayMode => PAY_MODES.find((m) => m === v) ?? "cash";
export function cleanPays(v: unknown): SupplierPay[] {
  return (Array.isArray(v) ? v : []).map((x) => (x && typeof x === "object" ? (x as Record<string, unknown>) : {}))
    .filter((x) => isDay(x.day) && paise(x.paise) > 0).map((x) => ({ day: String(x.day), paise: paise(x.paise), mode: payMode(x.mode) })).slice(-200);
}
/** Cash that went to suppliers on a day, from the payments noted on purchases. A cancelled purchase counts for nothing. */
export function supplierCash(rows: { pays?: unknown; status?: string | null }[], day: string): number {
  let out = 0;
  for (const r of rows) if (r.status !== "cancelled") for (const p of cleanPays(r.pays)) if (p.day === day && p.mode === "cash") out += p.paise;
  return out;
}

export type CloseRow = { day: string; opening_paise: number; bank_paise: number; counted_paise: number | null; expected_paise: number; note: string; closed_by_name: string; closed_at: string | null };
export const CLOSE_COLS = "day,opening_paise,bank_paise,counted_paise,expected_paise,note,closed_by_name,closed_at";

export type DayCash = { opening: number; cashIn: number; expenses: number; suppliers: number; bank: number; expected: number; counted: number | null; /** counted - expected: below zero = cash is short */ diff: number | null };
export function dayCash(x: { opening: number; cashIn: number; expenses: number; suppliers: number; bank: number; counted?: number | null }): DayCash {
  const expected = x.opening + x.cashIn - x.expenses - x.suppliers - x.bank;
  const counted = typeof x.counted === "number" && Number.isFinite(x.counted) ? x.counted : null;
  return { opening: x.opening, cashIn: x.cashIn, expenses: x.expenses, suppliers: x.suppliers, bank: x.bank, expected, counted, diff: counted === null ? null : counted - expected };
}
/** The cash a day starts with: what was counted at the last close before it (0 when no day was ever closed). */
export function openingFor(day: string, rows: Pick<CloseRow, "day" | "counted_paise">[]): number {
  let best: Pick<CloseRow, "day" | "counted_paise"> | null = null;
  for (const r of rows) if (r.day < day && r.counted_paise !== null && (!best || r.day > best.day)) best = r;
  return best?.counted_paise ?? 0;
}
/** What the owner typed at the close. */
export function cleanClose(b: Record<string, unknown>): { opening: number; bank: number; counted: number | null; note: string } {
  const has = (v: unknown) => v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v)) && Number(v) >= 0;
  return { opening: paise(b.opening_paise), bank: paise(b.bank_paise), counted: has(b.counted_paise) ? Math.min(1e12, Math.round(Number(b.counted_paise))) : null, note: String(b.note ?? "").replace(/\s+/g, " ").trim().slice(0, 200) };
}
