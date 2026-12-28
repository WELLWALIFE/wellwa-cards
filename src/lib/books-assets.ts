// The books (lib/books.ts): machines, furniture and vehicles with their yearly wear (depreciation), and loans with their EMI. Pure.
// Two ways of wear, chosen on each thing:
//  · "it"  the income-tax way most small firms use in their books too: a rate on the value left, half of it when the thing was used for
//          less than 180 days of its first year, nothing in the year it is sold;
//  · "wdv" / "slm"  the Companies Act way, by years of use (Schedule II), counted by days, never below the 5% that stays.
// The rates and years themselves stand in lib/books-law.ts with their sources. Money in paise. Tested in books.test.mjs.

const DAY = 86400_000;
const at = (day: string) => Date.parse(`${day}T00:00:00Z`);
export const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(at(v)) && new Date(at(v)).toISOString().slice(0, 10) === v;
export const addDays = (day: string, n: number) => new Date(at(day) + n * DAY).toISOString().slice(0, 10);
/** Days from one to the other, both counted. */
export const daysIn = (from: string, to: string) => Math.round((at(to) - at(from)) / DAY) + 1;

/* ---------------- the financial year: 1 April to 31 March, called by its first year ---------------- */

export const fyOf = (day: string): number => (Number(day.slice(5, 7)) >= 4 ? Number(day.slice(0, 4)) : Number(day.slice(0, 4)) - 1);
export const fyStart = (y: number) => `${y}-04-01`;
export const fyEnd = (y: number) => `${y + 1}-03-31`;
export const fyRange = (y: number) => ({ from: fyStart(y), to: fyEnd(y) });
/** 2026 → "2026-27" */
export const fyName = (y: number) => `${y}-${String((y + 1) % 100).padStart(2, "0")}`;

/* ---------------- machines, furniture, vehicles ---------------- */

export type WearWay = "it" | "wdv" | "slm";
export type AssetData = {
  /** lib/books-law.ts, ASSET_CLASSES */ cls: string;
  cost: number; /** the bill's day, and the day it was first used (empty = the same day) */ bought: string; used?: string;
  way: WearWay; /** "it" / "wdv": a year's rate */ bp: number; /** "wdv" / "slm": years of use */ life: number;
  /** what it was paid from: an account of the books ("suppliers" = still to be paid to the vendor); empty = the owner's own money */ from?: string; vendor?: string;
  /** GST on its bill that is taken as credit: not part of the cost */ gst?: { igst: number; cgst: number; sgst: number };
  /** given away or sold: the day, the money, and the account it went into */ sold?: string; got?: number; into?: string;
};
/** What is never written off under the Companies Act way: 5% of the cost. */
const STAYS = 0.05;
const rupee = (p: number) => Math.round(p / 100) * 100;

export type WearYear = { year: number; open: number; add: number; /** the year's wear */ wear: number; /** value that went out with a sale */ out: number; close: number; /** money got − value left */ gain: number };
/** Year by year, from the year it comes into the books to `upTo`. `opening` = its value on the day the books begin (null: bought later). */
export function wearYears(a: AssetData, opening: number | null, begin: string, upTo: number): WearYear[] {
  const out: WearYear[] = [];
  const first = opening === null ? fyOf(a.bought) : fyOf(begin);
  let value = opening ?? 0;
  const floor = a.way === "it" ? 0 : Math.round(a.cost * STAYS);
  for (let y = first; y <= upTo; y++) {
    const open = value, add = opening === null && y === first ? a.cost : 0, r = fyRange(y);
    const sold = isDay(a.sold) && a.sold >= r.from && a.sold <= r.to ? a.sold : "";
    // From the first day of use, also when that is in a later year; never from before the books or before the year.
    const start = [r.from, isDay(a.used) && a.used > a.bought ? a.used : a.bought, opening !== null && y === first ? begin : ""].sort().at(-1) as string;
    const end = sold || r.to, days = start > end ? 0 : daysIn(start, end), all = daysIn(r.from, r.to), before = open + add;
    let wear = 0;
    if (a.way === "it") wear = sold || start > r.to ? 0 : (before * a.bp) / 10000 / (add && days < 180 ? 2 : 1);
    else if (a.way === "wdv") wear = ((before * a.bp) / 10000) * (days / all);
    else wear = a.life > 0 ? ((a.cost * (1 - STAYS)) / a.life) * (days / all) : 0;
    wear = Math.max(0, Math.min(rupee(wear), Math.max(0, before - floor)));
    const left = before - wear;
    out.push({ year: y, open, add, wear, out: sold ? left : 0, close: sold ? 0 : left, gain: sold ? (a.got ?? 0) - left : 0 });
    value = sold ? 0 : left;
    if (sold) break;
  }
  return out;
}
/** The rate on the value left that brings a thing down to 5% in `life` years. */
export const wdvBp = (life: number) => (life > 0 ? Math.round((1 - Math.pow(STAYS, 1 / life)) * 10000) : 0);

export function cleanAsset(v: unknown): AssetData | null {
  const x = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const n = (k: unknown, max: number) => { const y = Math.round(Number(k)); return Number.isFinite(y) && y > 0 ? Math.min(max, y) : 0; };
  const cost = n(x.cost, 1e13); if (!isDay(x.bought) || !cost) return null;
  const txt = (k: unknown) => String(k ?? "").replace(/\s+/g, " ").trim().slice(0, 80), h = (x.gst && typeof x.gst === "object" ? x.gst : {}) as Record<string, unknown>, g = { igst: n(h.igst, 1e12), cgst: n(h.cgst, 1e12), sgst: n(h.sgst, 1e12) };
  const way: WearWay = x.way === "wdv" || x.way === "slm" ? x.way : "it";
  const acc = (k: unknown) => (typeof k === "string" && /^[a-z_]+(:[A-Za-z0-9-]{1,40})?$/.test(k) ? k : "");
  return { cls: String(x.cls ?? "").replace(/[^a-z_]/g, "").slice(0, 20), cost, bought: x.bought, ...(isDay(x.used) && x.used > x.bought ? { used: x.used } : {}), way, bp: n(x.bp, 10000), life: Math.min(100, n(x.life, 100)),
    ...(acc(x.from) ? { from: acc(x.from) } : {}), ...(txt(x.vendor) ? { vendor: txt(x.vendor) } : {}), ...(g.igst + g.cgst + g.sgst > 0 ? { gst: g } : {}), ...(isDay(x.sold) && x.sold >= x.bought ? { sold: x.sold, got: n(x.got, 1e13), into: acc(x.into) || "cash" } : {}) };
}

/* ---------------- loans ---------------- */

export type LoanData = {
  lender: string; /** the day the money came */ day: string; principal: number; /** interest of a year */ bp: number;
  emi: number; /** first EMI */ first: string;
  /** what the EMI is paid from, and where the loan's money went (an account of the books; empty = before the books begin) */ from: string; into?: string;
  /** the bank cuts the EMI by itself: the entries come on their days without anybody typing */ auto: boolean; secured: boolean;
  /** a loan without EMI that need not be paid back within a year */ term?: "long";
  /** put away or closed: the last day on which the bank may still have taken an EMI */ until?: string;
};
/** The same day in the next months; the 31st becomes the last day of a short month. */
export function addMonthsTo(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number), t = y * 12 + (m - 1) + n, yy = Math.floor(t / 12), mm = (t % 12) + 1;
  return `${yy}-${String(mm).padStart(2, "0")}-${String(Math.min(d, new Date(Date.UTC(yy, mm, 0)).getUTCDate())).padStart(2, "0")}`;
}
/** The usual EMI, in whole rupees upwards. */
export function emiFor(principal: number, bp: number, months: number): number {
  if (!(principal > 0) || !(months > 0)) return 0;
  const r = bp / 120000, e = r ? (principal * r) / (1 - Math.pow(1 + r, -months)) : principal / months;
  return Math.ceil(e / 100 - 1e-9) * 100;
}
export type Emi = { n: number; day: string; paise: number; interest: number; principal: number; left: number };
/** The EMIs from `from` to `to` on what is `left` at `from`. The last one is only what remains. `moves`: what else changed the loan, by
 *  its day: plus = more was drawn, minus = a part was paid back early, or all of it. A few paise left after that are nothing. */
export function emisOf(l: Pick<LoanData, "bp" | "emi" | "first" | "until">, left: number, from: string, to: string, moves: { day: string; paise: number }[] = []): Emi[] {
  const out: Emi[] = [], more = moves.filter((m) => m.day >= from).sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0)), least = more.length ? 100 : 1; let rest = Math.max(0, left), k = 0;
  if (!isDay(l.first) || !(l.emi > 0)) return out;
  for (let n = 0; n < 600 && (rest >= least || k < more.length); n++) {
    const day = addMonthsTo(l.first, n);
    if (day > to || (l.until && day > l.until)) break;
    if (day < from) continue;
    for (; k < more.length && more[k].day <= day; k++) rest += more[k].paise;
    if (rest < least) continue;
    const interest = Math.round((rest * l.bp) / 120000), principal = Math.min(rest, Math.max(0, l.emi - interest));
    rest -= principal;
    out.push({ n: n + 1, day, paise: interest + principal, interest, principal, left: rest });
    if (principal === 0) break;   // the EMI does not even pay the interest: nothing sensible to go on with
  }
  return out;
}
export function cleanLoan(v: unknown): LoanData | null {
  const x = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const n = (k: unknown, max: number) => { const y = Math.round(Number(k)); return Number.isFinite(y) && y > 0 ? Math.min(max, y) : 0; };
  const acc = (k: unknown) => (typeof k === "string" && /^[a-z_]+(:[A-Za-z0-9-]{1,40})?$/.test(k) ? k : "");
  const principal = n(x.principal, 1e13); if (!isDay(x.day) || !principal) return null;
  const first = isDay(x.first) ? x.first : addMonthsTo(x.day, 1);
  return { lender: String(x.lender ?? "").replace(/\s+/g, " ").trim().slice(0, 80), day: x.day, principal, bp: n(x.bp, 10000), emi: n(x.emi, 1e12), first, from: acc(x.from) || "cash", ...(acc(x.into) ? { into: acc(x.into) } : {}), auto: x.auto === true, secured: x.secured === true, ...(x.term === "long" ? { term: "long" as const } : {}), ...(isDay(x.until) && x.until >= x.day ? { until: x.until } : {}) };
}
