// Income tax worked out (docs/ca-books.md): the tax on an income by the rates of lib/books-law.ts, and the tax to keep back from a salary.
// Used by the TDS page and by the year-end sheets. A preparation for the CA, never a return. Paise. Tested in books-tax.test.mjs.
import { CESS, FLAT, REBATE, SLABS, STANDARD_OFF, SURCHARGE, type Slab } from "@/lib/books-law";

/** new, old: a person or HUF, below 60 · old60, old80: a resident person of that age · firm: firm, LLP · co25 … co15: a company */
export type TaxAs = keyof typeof SLABS | keyof typeof FLAT;
export type TaxOf = { /** by the slabs */ tax: number; rebate: number; surcharge: number; cess: number; total: number };
const slabTax = (income: number, slabs: Slab[]): number => { let from = 0, t = 0; for (const [to, bp] of slabs) { const top = to === null ? income : Math.min(income, to); if (top > from) t += ((top - from) * bp) / 10000; if (to === null || income <= to) break; from = to; } return t; };
const surcharges = (as: TaxAs): Slab[] => (as === "new" ? SURCHARGE.new : as in SLABS ? SURCHARGE.old : as === "firm" ? SURCHARGE.firm : as === "co22" || as === "co15" ? SURCHARGE.flat10 : SURCHARGE.company);
const before = (income: number, as: TaxAs) => (as in FLAT ? (income * FLAT[as as "firm"]) / 10000 : slabTax(income, SLABS[as as "new"]));
/** Income in whole tens of rupees, as the law rounds it (section 516). */
export const round10 = (p: number) => Math.round(p / 1000) * 1000;
/** `person`: a resident person (an HUF and everybody else gets no rebate). */
export function taxOn(income: number, as: TaxAs, person = false): TaxOf {
  const x = Math.max(0, income), tax = Math.round(before(x, as)), r = as === "new" ? REBATE.new : REBATE.old; let rebate = 0;
  if (person && as in SLABS) rebate = x <= r.upTo ? Math.min(tax, r.most) : r.relief ? Math.max(0, tax - (x - r.upTo)) : 0;
  const left = tax - rebate, steps = surcharges(as), i = steps.findIndex(([to]) => to === null || x <= to); let surcharge = Math.round((left * steps[i][1]) / 10000);
  // Just above a step, tax and surcharge together never grow by more than the income does.
  if (i > 0 && surcharge) { const at = steps[i - 1][0] as number, then = before(at, as) * (1 + steps[i - 1][1] / 10000); surcharge = Math.max(0, Math.min(surcharge, Math.round(then + (x - at) - left))); }
  const cess = Math.round(((left + surcharge) * CESS) / 10000); return { tax, rebate, surcharge, cess, total: left + surcharge + cess };
}
/** The tax of a year's salary in the new regime, which counts for everybody who did not choose the old one in writing. */
export const salaryTax = (year: number) => taxOn(year - Math.min(year, STANDARD_OFF.new), "new", true).total;
/** Below this yearly salary there is no tax in the new regime. */
export const SALARY_FREE = REBATE.new.upTo + STANDARD_OFF.new;
