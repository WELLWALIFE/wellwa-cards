// Locked months of the books, the small part that everything else rests on (docs/ca-books.md; table ms_book_months). Months are closed one
// after the other, so there is one last locked day, and everything up to it stands still. Two rules follow from it:
//  · a paper of a locked month is not changed or removed any more (the routes ask lib/books-lock-server.ts);
//  · a paper written after its month was locked counts on the day it was written (lib/books.ts, `late`), so nobody has to type a wrong
//    date and a locked month never moves.
// Pure. Tested in books-locks.test.mjs.
import type { Say } from "@/lib/books-accounts";
import { addDays, addMonthsTo } from "@/lib/books-assets";
import { istDate } from "@/lib/jewellery-reports";

/** What a lock keeps of its month because no paper says it: the worth of the goods in its last evening, and what each salary slip took of
 *  an advance (slip → paise). The item list and the advances go on after the lock; the month does not. */
export type Keep = { goods: number; adv: Record<string, number> };
export type Locks = { /** the last locked day, "" = nothing is locked */ to: string; /** month → when it was locked */ at: Record<string, string>; /** month → what its lock kept */ keep?: Record<string, Keep> };
export const NO_LOCKS: Locks = { to: "", at: {} };
export const isMonthKey = (v: unknown): v is string => typeof v === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
export const endOf = (month: string) => addDays(addMonthsTo(`${month}-01`, 1), -1);
export const monthAfter = (month: string, n = 1) => addMonthsTo(`${month}-01`, n).slice(0, 7);

export function locksOf(rows: { month: string; locked_at: string | null; keep?: unknown }[]): Locks {
  const shut = rows.filter((r) => r.locked_at), at = Object.fromEntries(shut.map((r) => [r.month, r.locked_at as string])), last = Object.keys(at).sort().at(-1);
  const keep = Object.fromEntries(shut.flatMap((r) => { const x = r.keep as Partial<Keep> | null | undefined; return x && typeof x.goods === "number" ? [[r.month, { goods: x.goods, adv: x.adv && typeof x.adv === "object" ? x.adv : {} }] as const] : []; }));
  return last ? { to: endOf(last), at, ...(Object.keys(keep).length ? { keep } : {}) } : NO_LOCKS;
}
/** Since when a month has been closed: the lock of a month closes the ones before it too. */
export function shutAt(k: Locks, month: string): string {
  let first = ""; for (const [m, at] of Object.entries(k.at)) if (m >= month && (!first || Date.parse(at) < Date.parse(first))) first = at; return first;
}
/** The day a paper counts on in the books: its own, or the day it was written when its month was locked by then. */
export function countDay(day: string, written: string | null | undefined, k?: Locks | null): string {
  if (!k?.to || day > k.to || !written || !(Date.parse(written) > Date.parse(shutAt(k, day.slice(0, 7))))) return day;
  const d = istDate(written); return d > day ? d : day;
}
/** Does a paper of this day stand still? One written after the lock counts later and may still be changed. */
export const isShut = (k: Locks, day: string, written?: string | null) => !!k.to && countDay(day, written, k) <= k.to;
/** The worth of the goods on a day, a locked month as its lock kept it. The item list goes back from today's count, so a count put right after
 *  the lock, a new item or another cost would change every day before it. A month's last evening is what was kept; a day inside a locked
 *  month moves by as much as its end does (31 March by the end of February: its own value may be the one that was counted). */
export function goodsAt(live: (day: string) => number, k?: Locks | null): (day: string) => number {
  const keep = k?.keep, to = k?.to ?? ""; if (!keep || !to) return live;
  return (day) => {
    const m = day.slice(0, 7), own = day <= to ? keep[m] : undefined; if (!own) return live(day); if (day === endOf(m)) return own.goods;
    const last = monthAfter(m, -1), by = m.endsWith("-03") && keep[last] ? last : m; return Math.max(0, live(day) + keep[by].goods - live(endOf(by)));
  };
}
/** The first day on which something can still be written. */
export const firstFree = (k: Locks, begin: string) => (k.to && k.to >= begin ? addDays(k.to, 1) : begin);

const EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"], HI = ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"];
/** "2026-10" → October 2026 */
export const monthSay = (month: string): Say => { const i = Number(month.slice(5, 7)) - 1, y = month.slice(0, 4); return { en: `${EN[i]} ${y}`, hi: `${HI[i]} ${y}` }; };
const dayWords = (day: string): Say => { const m = monthSay(day.slice(0, 7)), n = Number(day.slice(8)); return { en: `${n} ${m.en}`, hi: `${n} ${m.hi}` }; };

/** What is told when a date in a locked month was typed. */
export const lockedDay = (k: Locks): Say => { const d = dayWords(k.to); return { en: `The books are locked up to ${d.en}. Choose a later date.`, hi: `${d.hi} तक का हिसाब बंद (lock) है। उसके बाद की तारीख़ चुनें।` }; };
/** … and when a paper of a locked month was to be changed. `how` = what can be done instead. */
export const lockedPaper = (day: string, how?: Say): Say => { const m = monthSay(day.slice(0, 7)); return { en: `${m.en} is locked in the books, so this can no longer be changed. ${how?.en ?? "If it has to be, open the month again under Books → CA."}`, hi: `${m.hi} का हिसाब बंद (lock) है, इसलिए यह अब नहीं बदल सकता। ${how?.hi ?? "ज़रूरी हो तो बही-खाता → CA में जाकर महीना दोबारा खोलें।"}` }; };
