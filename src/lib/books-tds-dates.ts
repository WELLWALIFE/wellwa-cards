// The days and the interest of TDS (docs/ca-books.md): until when a tax has to be deposited, and what it costs to be late. Small and pure,
// because the page works the interest out again for the day the owner types. The figures come from lib/books-law.ts. Tested in
// books-tds.test.mjs.
import { addDays, addMonthsTo } from "@/lib/books-assets";
import { TDS_DATES, TDS_INTEREST } from "@/lib/books-law";

export type TdsForm = "138" | "140" | "141" | "143";
const monthEnd = (m: string) => addDays(addMonthsTo(`${m}-01`, 1), -1);
/** The last day for the money: the 7th of the next month, for March 30 April; with Form 141 thirty days after the month. */
export function dueOf(cutDay: string, form: TdsForm): string {
  const m = cutDay.slice(0, 7); if (form === "141") return addDays(monthEnd(m), TDS_DATES.days141);
  return m.endsWith("-03") ? `${m.slice(0, 4)}-${TDS_DATES.march}` : `${addMonthsTo(`${m}-01`, 1).slice(0, 7)}-${String(TDS_DATES.pay).padStart(2, "0")}`;
}
/** Calendar months touched from one day to the other. */
export const monthsTouched = (from: string, to: string) => (to < from ? 0 : (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7)) + 1);
const interestOn = (tax: number, months: number, bp: number) => Math.max(0, Math.ceil(((Math.floor(tax / TDS_INTEREST.step) * TDS_INTEREST.step) * bp * months) / 10_000 / 100 - 1e-6)) * 100;
/** Interest when a tax is paid in on `day`: 1.5 % a month from the day it was kept back, if the due day is over; 1 % for keeping it back late. */
export function interestOf(xs: { tax: number; day: string; cut_day: string; form: TdsForm }[], day: string): number {
  const by = new Map<string, number>(); let t = 0;
  for (const x of xs) { if (day > dueOf(x.cut_day, x.form)) by.set(x.cut_day.slice(0, 7), (by.get(x.cut_day.slice(0, 7)) ?? 0) + x.tax); if (x.cut_day > x.day) t += interestOn(x.tax, monthsTouched(x.day, x.cut_day), TDS_INTEREST.late); }
  for (const [m, tax] of by) t += interestOn(tax, monthsTouched(`${m}-01`, day), TDS_INTEREST.unpaid); return t;
}
