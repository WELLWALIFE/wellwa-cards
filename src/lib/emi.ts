// Money tools on an item's page (round 2 of docs/website-framework.md, owner 29 Nov 2026 — the EV makers' sites show EMI and
// "savings over petrol"; ours should, for every trade where it fits). Pure numbers; the page draws them.

/** "₹1,21,000" / "Rs. 65000" / "1.2 lakh" → rupees, or 0 when it is not a plain amount ("on request", a range). */
export function rupees(v?: string | null): number {
  const t = String(v ?? "").toLowerCase().replace(/,/g, "").trim();
  const m = /(\d+(?:\.\d+)?)\s*(lakh|lac|l\b|k\b|thousand)?/.exec(t);
  // "₹50,000 - ₹70,000" / "50000 to 70000" is a range, not one price.
  if (!m || /^\s*(?:-|–|to)\s*(?:₹|rs\.?)?\s*\d/.test(t.slice(m.index + m[0].length))) return 0;
  const n = parseFloat(m[1]);
  const mult = m[2] ? (/^l/.test(m[2]) ? 100000 : 1000) : 1;
  return Math.round(n * mult);
}

/** The monthly instalment for `principal` at `annualRate` % a year over `months` (reducing balance). */
export function emi(principal: number, annualRate: number, months: number): number {
  if (!(principal > 0) || !(months > 0)) return 0;
  const r = annualRate / 12 / 100;
  if (r <= 0) return Math.round(principal / months);
  const f = Math.pow(1 + r, months);
  return Math.round((principal * r * f) / (f - 1));
}

/** From what price an "EMI from ₹…/month" line is worth showing (a ₹500 item is not bought on a loan). */
export const EMI_FROM = 15000;
/** The usual two-wheeler / consumer loan: 12 % a year, 36 months, 20 % down. Said as an estimate on the page. */
export const EMI_DEFAULTS = { rate: 12, months: 36, downPct: 20 };

/** The lowest monthly figure for the "from ₹…/month" line: the longest usual term (48 months) after the usual down payment. */
export function emiFrom(price: number, rate = EMI_DEFAULTS.rate): number {
  if (price < EMI_FROM) return 0;
  return emi(price * (1 - EMI_DEFAULTS.downPct / 100), rate, 48);
}

/** Petrol two-wheeler vs electric, a month: `km` a day, petrol at `petrol` ₹/litre for a `mileage` km/litre scooter, against an
 *  electric one at `perKm` ₹ of electricity a km. Rounded to ₹10. */
export function evSavings(km: number, { petrol = 105, mileage = 45, perKm = 0.25, days = 30 } = {}): { petrol: number; ev: number; saved: number } {
  const p = (km * days / mileage) * petrol;
  const e = km * days * perKm;
  const r10 = (n: number) => Math.round(n / 10) * 10;
  return { petrol: r10(p), ev: r10(e), saved: r10(p - e) };
}

/** An electric-vehicle business (the savings tool fits it): its trade, or "EV" / "electric" in its name or the item's. */
export function isEvBusiness(categoryKey?: string, ...names: (string | undefined)[]): boolean {
  if (/^(ev|electric)/i.test(categoryKey ?? "")) return true;
  return names.some((n) => /\b(e-?v|electric|e-?scooter|e-?bike|e-?rickshaw)\b/i.test(n ?? ""));
}
