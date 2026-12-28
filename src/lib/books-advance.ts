// Advance tax of a year: how much had to be there by which day, what was paid, and the interest for what came late (docs/ca-books.md).
// Pure. Money in paise. Days, percentages and interest: lib/books-law.ts. In a running year it stands on the estimate of the income, so it
// moves with it. Tested in books-income.test.mjs.
import { accOf, between, entryPage, isMoneyAcc, type Books, type Say } from "@/lib/books";
import { addDays, addMonthsTo, fyEnd, fyStart } from "@/lib/books-assets";
import { ADVANCE, LATE_RETURN } from "@/lib/books-law";
import type { TaxIn } from "@/lib/books-tax-in";

export type TaxPaid = { /** the entry in the books, "" = typed */ id: string; day: string; p: number; note: string; href: string; /** it was marked as tax of the year before */ old: boolean };
/** Income tax paid between two days, by the books: what went to "Advance income tax paid" or straight to the tax of the year. */
export function taxPaidIn(b: Books, from: string, to: string, old: string[]): TaxPaid[] {
  return between(b, from, to).flatMap((e): TaxPaid[] => {
    if (!e.lines.some((l) => isMoneyAcc(l.acc) && l.p < 0)) return []; const of = (k: string) => e.lines.filter((l) => l.acc === k && l.p > 0).reduce((a, l) => a + l.p, 0), prov = of("tax_prov"), p = of("advance_tax") + of("income_tax") + prov;
    // Money against a provision pays the year the provision was made for.
    return p > 0 ? [{ id: e.id, day: e.day, p, note: e.note || accOf(b, prov ? "tax_prov" : "advance_tax").en, href: entryPage(e.id), old: prov > 0 || old.includes(e.id) }] : [];
  });
}
/** Everything paid for the income of the year `y`: in the year itself, and after it what is marked as belonging to it. */
export function paidFor(b: Books, y: number, t: TaxIn, next: TaxIn): TaxPaid[] {
  const typed = t.paid.map((r): TaxPaid => ({ id: "", day: r.day, p: r.p, note: "", href: "", old: false }));
  return [...taxPaidIn(b, fyStart(y), fyEnd(y), t.before).filter((r) => !r.old), ...taxPaidIn(b, fyStart(y + 1), fyEnd(y + 1), next.before).filter((r) => r.old), ...typed].sort((a, z) => (a.day < z.day ? -1 : a.day > z.day ? 1 : 0));
}

export type Step = { day: string; /** so much of the year's tax by then */ bp: number; need: number; paid: number; short: number; interest: number; state: "over" | "next" | "later" };
export type Advance = {
  /** below the limit nothing has to be paid in advance */ none: boolean; steps: Step[]; /** in time as advance tax, and after 31 March */ paid: number; after: number;
  /** interest for short instalments, for too little by 31 March, for a late return; the fee for one */ part: number; less: number; late: number; fee: number;
  /** still to be paid now, with interest and fee; minus = comes back */ left: number; /** the return was, or would be today, after its last day */ isLate: boolean;
};
/** Months from a day to another, a part of one counts as a whole. */
export function monthsFrom(from: string, to: string): number { let n = 0; while (addMonthsTo(from, n) <= to && n < 600) n++; return n; }
const hundreds = (p: number) => Math.floor(Math.max(0, p) / ADVANCE.step) * ADVANCE.step, percent = (p: number, months: number) => Math.round((hundreds(p) * ADVANCE.month * months) / 10_000);
const upTo = (paid: TaxPaid[], day: string) => paid.reduce((a, r) => (r.day <= day ? a + r.p : a), 0);
/** Interest month by month from `from` until `to` on what is still missing at the start of each month. */
function monthly(owed: number, paid: TaxPaid[], from: string, to: string): number { let t = 0; const had = upTo(paid, addDays(from, -1)); for (let i = 0, n = monthsFrom(from, to); i < n; i++) { const start = addMonthsTo(from, i); t += percent(owed - (upTo(paid, addDays(start, -1)) - had), 1); } return t; }

/** `net`: the year's tax less TDS. `one`: presumptive income pays all of it by the last day. `must`: a return has to be given at all; without one there is no fee for a late one. */
export function advanceOf(x: { y: number; today: string; net: number; income: number; paid: TaxPaid[]; one: boolean; due: string; filed: string; must?: boolean }): Advance {
  const { y, today, net, paid, one, due, filed } = x, end = fyEnd(y), none = net < ADVANCE.from, day = filed || today, steps: Step[] = []; let next = true;
  ADVANCE.steps.forEach(([md, bp, enough], i) => {
    if (one && i < ADVANCE.steps.length - 1) return; const d = `${md >= "04" ? y : y + 1}-${md}`, need = Math.ceil((Math.max(0, net) * bp) / 10_000 / 100) * 100, had = upTo(paid, d), over = d < today, short = Math.max(0, need - had);
    const interest = none || !over || had * 10_000 >= net * enough ? 0 : percent((net * bp) / 10_000 - had, ADVANCE.short[i]); steps.push({ day: d, bp, need, paid: had, short: none ? 0 : short, interest, state: over ? "over" : next ? "next" : "later" }); if (!over) next = false;
  });
  const inTime = upTo(paid, end), after = upTo(paid, "9999-12-31") - inTime, part = steps.reduce((a, s) => a + s.interest, 0), over = end < today;
  const less = !none && over && inTime * 10_000 < net * ADVANCE.enough ? monthly(net - inTime, paid.filter((r) => r.day > end), addDays(end, 1), day) : 0, isLate = day > due;
  // The interest for the late return runs on what was missing on its last day until it is given: tax paid in between does not stop it.
  const late = isLate ? percent(net - upTo(paid, due), monthsFrom(addDays(due, 1), day)) : 0, fee = isLate && over && (x.must ?? x.income > 0) ? (x.income > LATE_RETURN.upTo ? LATE_RETURN.most : LATE_RETURN.small) : 0; return { none, steps, paid: inTime, after, part, less, late, fee, left: net - inTime - after + part + less + late + fee, isLate };
}
export const STATE_SAY: Record<Step["state"], Say> = { over: { en: "over", hi: "निकल गई" }, next: { en: "next", hi: "अगली" }, later: { en: "later", hi: "बाद में" } };
