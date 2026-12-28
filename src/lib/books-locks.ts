// Locked months of the books, the small part that everything else rests on (docs/ca-books.md; table ms_book_months). Months are closed one
// after the other, so there is one last locked day, and everything up to it stands still. Two rules follow from it:
//  · a paper of a locked month is not changed or removed any more (the routes ask lib/books-lock-server.ts);
//  · a paper written after its month was locked counts on the day it was written (lib/books.ts, `late`), so nobody has to type a wrong
//    date and a locked month never moves.
// Pure. Tested in books-locks.test.mjs.
import type { Say } from "@/lib/books-accounts";
import { addDays, addMonthsTo } from "@/lib/books-assets";
import { istDate } from "@/lib/jewellery-reports";

export type Locks = { /** the last locked day, "" = nothing is locked */ to: string; /** month → when it was locked */ at: Record<string, string> };
export const NO_LOCKS: Locks = { to: "", at: {} };
export const isMonthKey = (v: unknown): v is string => typeof v === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
export const endOf = (month: string) => addDays(addMonthsTo(`${month}-01`, 1), -1);
export const monthAfter = (month: string, n = 1) => addMonthsTo(`${month}-01`, n).slice(0, 7);

export function locksOf(rows: { month: string; locked_at: string | null }[]): Locks {
  const at = Object.fromEntries(rows.flatMap((r) => (r.locked_at ? [[r.month, r.locked_at] as const] : []))), last = Object.keys(at).sort().at(-1);
  return last ? { to: endOf(last), at } : NO_LOCKS;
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
