// The months of the books as the CA goes through them (docs/ca-books.md; table ms_book_months): ticked as checked, locked, and what is
// different since. When a month is locked, every account of it is kept as it stood; the books themselves are still worked out from the
// papers, so if one of them changed after all (a way that no rule closes), the difference stands here with its account.
// Pure; the engine is lib/books.ts, the rules of the lock lib/books-locks.ts. Tested in books-locks.test.mjs.
import { accOf, balancesOn, balOf, between, trialByAcc, trialOf, type Books, type Say, type Warn } from "@/lib/books";
import { addDays, fyEnd, fyOf } from "@/lib/books-assets";
import { endOf, isMonthKey, monthAfter, type Keep } from "@/lib/books-locks";

/** An account in a locked month: how it stood, what came on each side. */
export type SnapRow = [acc: string, open: number, dr: number, cr: number, /** the group of an account made by hand: it can be changed */ g?: string];
export type Snap = { /** entries */ n: number; rows: SnapRow[]; keep?: Keep };
export type MonthRow = { month: string; checked_at: string | null; checked_by_name: string; checked_sum: string; locked_at: string | null; locked_by_name: string; snap: Snap | null };

/** The months from the first day of the books to today's, the oldest first. */
export function monthsOf(begin: string, today: string): string[] { const out: string[] = []; for (let m = begin.slice(0, 7); m <= today.slice(0, 7); m = monthAfter(m)) out.push(m); return out; }
/** Only a month that is over can be checked or locked. */
export const isOver = (month: string, today: string) => isMonthKey(month) && endOf(month) < today;
export const daysOfMonth = (b: Pick<Books, "setup">, month: string) => { const from = `${month}-01`; return { from: from < b.setup.begin ? b.setup.begin : from, to: endOf(month) }; };

/** 14 letters that change when one of the words does (cyrb53, enough to notice a change; not a protection). */
export function mark(words: string[]): string {
  let a = 0xdeadbeef, b = 0x41c6ce57; const s = [...words].sort().join("\n");
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(16).padStart(14, "0");
}
/** An account made by hand can be put into another group, and with it from the profit into the balance sheet: the group is part of its name here. */
const named = (b: Books, k: string) => (k.startsWith("ledger:") ? `${k}/${accOf(b, k).g}` : k);
/** An entry by day and accounts. The person is left out on purpose: two names of one supplier become one when his GSTIN is written later. */
const entryWords = (b: Books, from: string, to: string) => between(b, from, to).map((e) => { const by = new Map<string, number>(); for (const l of e.lines) by.set(l.acc, (by.get(l.acc) ?? 0) + l.p); return `${e.day} ${e.kind} ${[...by].filter(([, p]) => p).map(([a, p]) => `${named(b, a)}=${p}`).sort().join(" ")}`; });
const standing = (b: Books, day: string) => { const bal = balancesOn(b, day); return [...bal.keys()].flatMap((k) => { const p = balOf(bal, k); return p ? [`${named(b, k)}=${p}`] : []; }); };

/** The figures of one month in one word: kept with the tick of the CA. */
export const monthSum = (b: Books, month: string): string => { const { from, to } = daysOfMonth(b, month); return mark(entryWords(b, from, to)); };
export function snapOf(b: Books, month: string): Snap {
  const { from, to } = daysOfMonth(b, month), list = between(b, from, to), took = list.flatMap((e) => (e.src === "salary" ? e.lines.filter((l) => l.acc === "staff_adv").map((l) => [e.id.slice(5), -l.p] as const) : []));
  return { n: list.length, rows: trialByAcc(trialOf(b, from, to)).map((r): SnapRow => (r.acc.startsWith("ledger:") ? [r.acc, r.open, r.dr, r.cr, accOf(b, r.acc).g] : [r.acc, r.open, r.dr, r.cr])), keep: { goods: b.stockAt(to), adv: Object.fromEntries(took) } };
}
/** Would everything up to this day stay as it is? Asked before the first balances, a loan or a machine is changed. */
export const sameUpTo = (a: Books, b: Books, day: string): boolean => a.setup.begin === b.setup.begin && a.setup.entity === b.setup.entity
  && mark([...standing(a, a.setup.begin), "", ...entryWords(a, a.setup.begin, day), "", ...standing(a, addDays(day, 1))]) === mark([...standing(b, b.setup.begin), "", ...entryWords(b, b.setup.begin, day), "", ...standing(b, addDays(day, 1))]);

export type Drift = { acc: string; name: Say; /** moved = inside the month; open = it began the month differently, and no earlier locked month says why; group = the account stands in another group now */ k: "moved" | "open" | "group"; was: number; now: number };
/** What is different in a locked month. A difference that comes from an earlier month stands only there. */
export function driftOf(b: Books, month: string, snap: Snap, before: Snap | null): Drift[] {
  const { from, to } = daysOfMonth(b, month), now = new Map(trialByAcc(trialOf(b, from, to)).map((r) => [r.acc, r])), was = new Map(snap.rows.map((r) => [r[0], r])), out: Drift[] = [];
  const closed = new Map((before?.rows ?? []).map((r) => [r[0], r[1] + r[2] - r[3]])), name = (k: string) => { const a = accOf(b, k); return { en: a.en, hi: a.hi }; };
  for (const k of new Set([...was.keys(), ...now.keys()])) {
    const [, o = 0, dr = 0, cr = 0, g] = was.get(k) ?? [], n = now.get(k);
    if (g && g !== accOf(b, k).g) out.push({ acc: k, name: name(k), k: "group", was: o + dr - cr, now: n ? n.open + n.dr - n.cr : 0 });
    if (dr !== (n?.dr ?? 0) || cr !== (n?.cr ?? 0)) out.push({ acc: k, name: name(k), k: "moved", was: dr - cr, now: (n?.dr ?? 0) - (n?.cr ?? 0) });
    // Carried on from the locked month before: said there. (On 1 April the capital opens with the year's profit in it, so it is looked at again.)
    if (o !== (n?.open ?? 0) && !(before && (closed.get(k) ?? 0) === o)) out.push({ acc: k, name: name(k), k: "open", was: o, now: n?.open ?? 0 });
  }
  return out.sort((x, y) => Math.abs(y.now - y.was) - Math.abs(x.now - x.was));
}

export type MonthView = {
  month: string; /** it is over, so it can be checked and locked */ over: boolean; n: number; /** entries with something to put right, by what it is */ fix: Partial<Record<Warn, number>>;
  /** lines of the bank statement still to settle; questions still open */ bank: number; asks: number;
  checked: { by: string; at: string; /** nothing changed since */ same: boolean } | null; locked: { by: string; at: string } | null; drift: Drift[];
  gst: { gstr1: boolean; gstr3b: boolean; /** it is not known yet whether it was filed */ unsure: boolean };
};
type Filed = { gstr1: string[]; gstr3b: string[]; unsure: string[] };
/** The list of the page, the newest month first. */
export function monthsView(x: { b: Books; rows: MonthRow[]; bank: Record<string, number>; asks: Record<string, number>; filed: Filed | null }): MonthView[] {
  const { b } = x, by = new Map(x.rows.map((r) => [r.month, r])), warned = new Map<string, Partial<Record<Warn, number>>>(), count = new Map<string, number>();
  for (const e of b.entries) { const m = e.day.slice(0, 7); count.set(m, (count.get(m) ?? 0) + 1); for (const w of e.warn ?? []) { const f = warned.get(m) ?? {}; f[w] = (f[w] ?? 0) + 1; warned.set(m, f); } }
  const seen = new Map(monthsOf(b.setup.begin, b.today).map((m) => [m, by.get(m)]));
  return [...seen].map(([month, r]): MonthView => {
    const before = by.get(monthAfter(month, -1)), snap = r?.locked_at ? r.snap : null;
    return {
      month, over: isOver(month, b.today), n: count.get(month) ?? 0, fix: warned.get(month) ?? {}, bank: x.bank[month] ?? 0, asks: x.asks[month] ?? 0,
      checked: r?.checked_at ? { by: r.checked_by_name, at: r.checked_at, same: r.checked_sum === monthSum(b, month) } : null, locked: r?.locked_at ? { by: r.locked_by_name, at: r.locked_at } : null,
      drift: snap ? driftOf(b, month, snap, before?.locked_at ? before.snap : null) : [],
      gst: { gstr1: !!x.filed?.gstr1.includes(month), gstr3b: !!x.filed?.gstr3b.includes(month), unsure: !!x.filed?.unsure.some((u) => u.endsWith(month)) },
    };
  }).reverse();
}

/** The months a lock closes: all that are not closed yet up to this one. Empty = there is nothing to close. */
export const toLock = (month: string, begin: string, rows: Pick<MonthRow, "month" | "locked_at">[]): string[] => { const shut = new Set(rows.filter((r) => r.locked_at).map((r) => r.month)); return monthsOf(begin, `${month}-28`).filter((m) => !shut.has(m)); };
/** The months that open again: this one and all after it. */
export const toOpen = (month: string, rows: Pick<MonthRow, "month" | "locked_at">[]): string[] => rows.filter((r) => r.locked_at && r.month >= month).map((r) => r.month).sort();
/** The years that end inside a lock: their goods have to have a value from then on. */
export const yearsIn = (months: string[]): number[] => [...new Set(months.filter((m) => m.endsWith("-03")).map((m) => fyOf(endOf(m))))].filter((y) => months.includes(fyEnd(y).slice(0, 7)));
