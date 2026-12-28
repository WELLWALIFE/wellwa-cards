// Depreciation as the income tax counts it: not thing by thing but block by block, all things of one rate together (docs/ca-books.md).
// What was left + what was bought − what was got for sold things, and the year's rate on that; half the rate on what was used for less than
// 180 days. A block that is used up by a sale, or has nothing left in it, gives a gain or a loss instead (section 50, new 74). Rates:
// lib/books-law.ts. The books may wear things down another way (Companies Act): then both figures stand in the computation of the income.
// Pure. Money in paise. Tested in books-income.test.mjs.
import type { BookAccount, Say } from "@/lib/books-accounts";
import { daysIn, fyEnd, fyOf, fyStart, type AssetData } from "@/lib/books-assets";
import { ASSET_CLASSES, CASH_LIMITS, HALF_BELOW_DAYS } from "@/lib/books-law";

type Group = "building" | "furniture" | "machine" | "rights";
const NAMES: Record<Group, Say> = { building: { en: "Buildings", hi: "Building" }, furniture: { en: "Furniture and fittings", hi: "Furniture और fitting" }, machine: { en: "Plant and machinery", hi: "मशीन, computer, गाड़ी (plant and machinery)" }, rights: { en: "Intangible assets", hi: "जो छू नहीं सकते (intangible)" } };
const ORDER: Group[] = ["building", "furniture", "machine", "rights"];
const groupOf = (cls: string): Group => (["building", "factory", "home"].includes(cls) ? "building" : cls === "furniture" ? "furniture" : cls === "rights" ? "rights" : "machine");
const rateOf = (a: AssetData) => (a.way === "it" && a.bp > 0 ? a.bp : ASSET_CLASSES.find((c) => c.key === a.cls)?.bp ?? 1500);
export const blockKey = (a: AssetData) => `${groupOf(a.cls)}${rateOf(a)}`;
export const blockSay = (key: string): Say => { const m = /^([a-z]+)(\d+)$/.exec(key), g = NAMES[(m?.[1] ?? "machine") as Group] ?? NAMES.machine, r = Number(m?.[2] ?? 0) / 100; return { en: `${g.en}, ${r}%`, hi: `${g.hi}, ${r}%` }; };

export type Block = {
  key: string; say: Say; bp: number;
  /** left on 1 April */ open: number; /** bought: used 180 days or more, or fewer */ long: number; short: number; /** paid for in cash: not part of the cost */ cash: number; /** not used yet on 31 March: it stands in the block but does not wear down */ idle: number;
  /** got for what was sold */ sold: number; /** the year's depreciation */ wear: number; close: number; /** a block used up or emptied: taxed as a short-term gain (minus = a loss) */ gain: number;
  /** where the value on 1 April comes from: the year before here, the return (typed), or worked out from the price and the day */ from: "chain" | "typed" | "guess" | "books" | "new";
};
const firstUse = (a: AssetData) => (a.used && a.used > a.bought ? a.used : a.bought);
/** The value left for the tax of a thing bought before the books: its price, less the rate of every year since its first use. The half rate is only for the year it was bought in. */
export function leftAt(a: AssetData, day: string): number {
  const bp = rateOf(a), first = fyOf(a.bought), used = firstUse(a); let v = a.cost;
  for (let y = first; fyEnd(y) < day; y++) if (used <= fyEnd(y)) v -= (v * bp) / 10_000 / (y === first && daysIn(used, fyEnd(y)) < HALF_BELOW_DAYS ? 2 : 1);
  return Math.round(v);
}
type Thing = { a: AssetData; key: string; /** bought before the year in which the books begin */ old: boolean; opening: number };
const thingsOf = (accounts: BookAccount[], begin: string): Thing[] => accounts.filter((x) => x.kind === "asset").map((x) => { const a = x.data as unknown as AssetData; return { a, key: blockKey(a), old: fyOf(a.bought) < fyOf(begin), opening: Math.max(0, x.opening ?? 0) }; });
/** Paid for in cash above the limit: the income tax does not count it as cost at all. */
const inCash = (t: Thing) => !t.old && t.a.from === "cash" && t.a.cost > CASH_LIMITS.expense;

function yearOf(key: string, ts: Thing[], y: number, open: number, from: Block["from"], typed: boolean): Block {
  const mine = ts.filter((t) => t.key === key), bp = Number(/\d+$/.exec(key)?.[0] ?? 0), end = fyEnd(y), new_ = mine.filter((t) => !t.old && fyOf(t.a.bought) === y), sum = (xs: Thing[]) => xs.reduce((n, t) => n + t.a.cost, 0);
  const counted = new_.filter((t) => !inCash(t)), full = counted.filter((t) => firstUse(t.a) <= end && daysIn(firstUse(t.a), end) >= HALF_BELOW_DAYS), long = sum(full), short = sum(counted) - long;
  // What was not used by 31 March, bought in this year or before, wears down only from the year of its first use on.
  const waits = (ts: Thing[]) => sum(ts.filter((t) => firstUse(t.a) > end && !(t.a.sold && t.a.sold <= end))), idleOld = waits(mine.filter((t) => !t.old && !inCash(t) && fyOf(t.a.bought) < y)), idle = waits(counted) + idleOld;
  const sold = mine.filter((t) => t.a.sold && fyOf(t.a.sold) === y).reduce((n, t) => n + (t.a.got ?? 0), 0), all = open + long + short, base = { key, say: blockSay(key), bp, open, long, short, cash: sum(new_) - sum(counted), idle, sold, from };
  if (sold > all) return { ...base, wear: 0, close: 0, gain: sold - all };
  // Nothing of the block is there any more. With a value typed from the return there may be older things the app has never heard of.
  const there = mine.some((t) => (t.old || fyOf(t.a.bought) <= y) && !(t.a.sold && t.a.sold <= end)); if (sold && !there && !typed) return { ...base, wear: 0, close: 0, gain: sold - all };
  // What was got for a sold thing comes off the part with the full rate first.
  const whole = Math.max(0, open - idleOld + long - sold), half = Math.max(0, all - sold - whole - idle), wear = Math.round((whole * bp) / 10_000 + (half * bp) / 20_000); return { ...base, wear, close: all - sold - wear, gain: 0 };
}
/** The blocks of the year `y`. `typed`: the values on 1 April by the last return, by year. */
export function blocksOf(accounts: BookAccount[], begin: string, y: number, typed: (y: number) => Record<string, number>): Block[] {
  const ts = thingsOf(accounts, begin), y0 = fyOf(begin), keys = new Set(ts.map((t) => t.key)); for (let i = y0; i <= y; i++) for (const k of Object.keys(typed(i))) keys.add(k);
  const out: Block[] = [];
  for (const key of keys) {
    let last: Block | null = null, known = false;
    for (let i = y0; i <= y; i++) {
      const said = typed(i)[key]; let open = last ? (last as Block).close : 0, from: Block["from"] = "chain";
      if (said !== undefined) { open = said; from = "typed"; known = true; }
      else if (i === y0) {
        const old = ts.filter((t) => t.key === key && t.old), it = old.every((t) => t.a.way === "it"); open = old.reduce((n, t) => n + (t.a.way === "it" ? t.opening : leftAt(t.a, fyStart(y0))), 0); from = old.length ? (it ? "books" : "guess") : "new";
      } else if (last && !(last as Block).open && !(last as Block).close) from = "new";
      last = yearOf(key, ts, i, open, from, known);
    }
    const b = last as Block | null; if (b && (b.open || b.long || b.short || b.sold || b.cash)) out.push(b);
  }
  const place = (k: string) => ORDER.findIndex((g) => k.startsWith(g)) * 100_000 + Number(/\d+$/.exec(k)?.[0] ?? 0); return out.sort((a, z) => place(a.key) - place(z.key));
}
