// Everything the papers of a company stand on, worked out once for a year (docs/ca-books.md, "Company"): the final accounts in whole rupees,
// the shares by their register, directors and meetings of the year, whose money the loans are, what was sold, and whether the company is a
// small one. The report, the figures for the forms, the notes to the accounts and the dates read from here, so they can never say different
// things. Pure. Money in paise. Tested in books-co.test.mjs.
import { accOf, balancesOn, balOf, between, slipMonth, type Books, type Facts, type Say } from "@/lib/books";
import { nameKey } from "@/lib/books-accounts";
import { addDays, fyEnd, fyName, fyOf, fyStart, type LoanData } from "@/lib/books-assets";
import { agmOf, boardFor, companyOf, coYearOf, directorsIn, heldIn, heldOn, holdersOn, NO_CO, totalOn, type Company, type CoPrefs, type CoYear, type Holder, type Item, type Lender, type Meeting, type Pay, type Person, type ShareMove } from "@/lib/books-co";
import { finalAccounts, type Final, type FinalIn, type Place } from "@/lib/books-final";
import { SMALL_CO } from "@/lib/books-law";
import type { Loaded } from "@/lib/books-server";
import { istDate } from "@/lib/jewellery-reports";
import { billInputOf, billTotals } from "@/lib/mobile";

const w = (en: string, hi: string): Say => ({ en, hi });
const cr = (p: number) => (p / 1e9).toLocaleString("en-IN", { maximumFractionDigits: 2 });
export type LoanLine = { key: string; name: Say; lender: Lender | ""; /** nobody said it, the name does */ guess: boolean; now: number; was: number; /** of it to be paid back within a year */ soon: number; wasSoon: number; secured: boolean; /** interest of a year */ bp: number };
export type Small = { yes: boolean; /** by the CA's word */ typed: boolean; capital: number; /** turnover of the year before; null = not in the books */ sales: number | null; why: Say };
export type SoldLine = { hsn: string; name: string; p: number };
export type CoFacts = {
  x: Loaded; y: number; today: string; /** the days of the year in the books */ from: string; to: string; over: boolean; name: string; co: CoPrefs; c: Company; t: CoYear;
  /** whole rupees, last year beside this one */ final: Final; at: (p: Place) => { now: number; was: number }; /** has the balance sheet a last year; has the profit and loss one */ had: { bs: boolean; pl: boolean };
  /** paid-up share capital by the register, and in the books */ capital: number; booked: number; shares: { open: number; close: number; moves: ShareMove[] }; holders: Holder[]; before: Holder[];
  /** in office on at least one day of the year */ dirs: Person[]; board: Meeting[]; agm: Meeting | null; members: Meeting[]; /** the Board meetings that approved the accounts and the report */ okAccounts: Meeting | null; okReport: Meeting | null;
  small: Small; loans: LoanLine[]; worth: number; profit: { before: number; tax: number; after: number; wasBefore: number; wasTax: number; wasAfter: number }; income: { now: number; was: number };
};

/* ---------------- small or not ---------------- */

export function smallOf(v: { co: CoPrefs; capital: number; sales: number | null; own: number; typed: CoYear["small"] }): Small {
  const { co, capital, sales, typed } = v, turn = sales ?? v.own, base = { capital, sales };
  if (typed) return { ...base, yes: typed === "yes", typed: true, why: typed === "yes" ? w("By the CA's word it is a small company.", "CA के कहने पर यह small company है।") : w("By the CA's word it is not a small company.", "CA के कहने पर यह small company नहीं है।") };
  if (co.group) return { ...base, yes: false, typed: false, why: w("A holding or a subsidiary company is never a small company.", "Holding या subsidiary company कभी small नहीं होती।") };
  const yes = capital <= SMALL_CO.capital && turn <= SMALL_CO.sales, en = `Paid-up capital ₹${cr(capital)} crore (limit ${cr(SMALL_CO.capital)}), sales ${sales === null ? "so far" : "of the year before"} ₹${cr(turn)} crore (limit ${cr(SMALL_CO.sales)})`, hi = `Paid-up capital ₹${cr(capital)} करोड़ (limit ${cr(SMALL_CO.capital)}), ${sales === null ? "अब तक की" : "पिछले साल की"} बिक्री ₹${cr(turn)} करोड़ (limit ${cr(SMALL_CO.sales)})`;
  return { ...base, yes, typed: false, why: yes ? w(`A small company: ${en}.`, `Small company: ${hi}।`) : w(`Not a small company: ${en}.`, `Small company नहीं: ${hi}।`) };
}

/* ---------------- loans ---------------- */

const guessOf = (name: string): Lender | "" => (/\bbank\b|बैंक/i.test(name) ? "bank" : /financ|capital|nbfc|फ़ाइनेंस|फाइनेंस/i.test(name) ? "nbfc" : "");
/** Every loan of the balance sheet, with who lent it. */
function loansOf(x: Loaded, co: CoPrefs, final: Final): LoanLine[] {
  const by = new Map<string, LoanLine>(), data = new Map(x.head.accounts.filter((a) => a.kind === "loan").map((a) => [`loan:${a.id}`, a.data as unknown as LoanData]));
  for (const p of ["lt_loans", "st_loans"] as const) for (const k of final.bs.find((r) => r.at === p)?.kids ?? []) {
    const key = k.id.replace(/:soon$/, ""), loan = data.get(key), a = accOf(x.b, key), said = co.loans[key], guess = key.startsWith("bank:") ? "bank" : guessOf(`${loan?.lender ?? ""} ${a.en}`), l = by.get(key) ?? { key, name: { en: a.en, hi: a.hi }, lender: said ?? guess, guess: !said, now: 0, was: 0, soon: 0, wasSoon: 0, secured: loan?.secured ?? key.startsWith("bank:"), bp: loan?.bp ?? 0 };
    l.now += k.now ?? 0; l.was += k.was ?? 0; if (p === "st_loans") { l.soon += k.now ?? 0; l.wasSoon += k.was ?? 0; } by.set(key, l);
  }
  return [...by.values()];
}
/** Is there money to report as a loan on the evening of a day? null = the books do not go there. */
export function loansOn(b: Books, day: string): boolean | null {
  if (addDays(day, 1) < b.setup.begin || day > b.today) return null; const bal = balancesOn(b, addDays(day, 1)); return [...b.accs.values()].some((a) => (a.g === "loans" && balOf(bal, a.key) < 0) || (a.g === "bank" && balOf(bal, a.key) < 0));
}

/* ---------------- what was sold ---------------- */

/** Sales without GST by the code of the goods; without a code by their name. */
export function soldBy(f: Pick<Facts, "bills" | "stateCode">, from: string, to: string): SoldLine[] {
  const by = new Map<string, SoldLine>();
  for (const x of f.bills) {
    const day = istDate(x.created_at); if (day < from || day > to) continue; const s = x.kind === "return" ? -1 : 1, sum = billTotals(billInputOf(x), { gstOn: x.gst_on, stateCode: f.stateCode });
    (x.lines ?? []).forEach((l, i) => { const hsn = (l.hsn ?? "").replace(/\D/g, "").slice(0, 8), key = hsn || nameKey(l.name), was = by.get(key) ?? { hsn, name: l.name, p: 0 }; was.p += s * (sum.lines[i]?.taxable ?? 0); by.set(key, was); });
  }
  return [...by.values()].filter((r) => r.p > 0).sort((a, b) => b.p - a.p);
}

/* ---------------- pay ---------------- */

/** What the salary slips of the year say for a director of the same name. */
export function slipPay(f: Pick<Facts, "slips">, name: string, from: string, to: string): number {
  const k = nameKey(name), n = (v: unknown) => Math.round(Number(v) || 0); if (!k) return 0;
  return f.slips.filter((s) => nameKey(s.person) === k).reduce((a, s) => { const m = `${slipMonth(s.title, s.created_at)}-15`, d = (s.data ?? {}) as Record<string, unknown>; return m >= from && m <= to ? a + Math.max(0, n(d.basic) + n(d.allow) + n(d.overtime) - n(d.cut)) : a; }, 0);
}
export const payOf = (v: Pick<CoFacts, "t" | "x" | "from" | "to">, p: Person): Pay & { slips: boolean } => { const t = v.t.pay[p.id]; return t ? { ...t, slips: false } : { salary: slipPay(v.x.facts, p.name, v.from, v.to), commission: 0, other: 0, slips: true }; };

/* ---------------- the year ---------------- */

const later = (a: string, z: string) => (a > z ? a : z), sooner = (a: string, z: string) => (a < z ? a : z);
export const coPrefsOf = (x: Pick<Loaded, "head">): CoPrefs => x.head.prefs.co ?? NO_CO;
export function coFacts(x: Loaded, shop: string, y: number, final: FinalIn): CoFacts {
  const { b } = x, co = coPrefsOf(x), c = companyOf(x.co ?? []), t = coYearOf(x.head.years, y), today = b.today, begin = b.setup.begin, end = fyEnd(y), from = later(fyStart(y), begin), to = sooner(end, today), f = finalAccounts(final, y, to, 100), rows = new Map([...f.bs, ...f.pl].flatMap((r) => (r.at ? [[r.at, r] as const] : [])));
  const at = (p: Place) => ({ now: rows.get(p)?.now ?? 0, was: rows.get(p)?.was ?? 0 }), sum = (ps: Place[], k: "now" | "was") => ps.reduce((a, p) => a + at(p)[k], 0), costs: Place[] = ["materials", "purchases", "change", "staff", "finance", "wear", "other", "exceptional", "extraordinary", "partners"], tax: Place[] = ["tax", "deferred"], gain: Place[] = ["revenue", "other_income"];
  const before = sum(gain, "now") - sum(costs, "now"), wasBefore = sum(gain, "was") - sum(costs, "was"), yearOpen = addDays(fyStart(y), -1), moves = c.moves.filter((m) => m.day > yearOpen && m.day <= to), close = totalOn(c.moves, to), capital = close * co.face, had = { bs: f.was.bs, pl: f.was.pl !== "none" }, booked = -balOf(balancesOn(b, addDays(to, 1)), "share_capital");
  return {
    x, y, today, from, to, over: end <= today, name: x.head.prefs.legal || shop || "The company", co, c, t, final: f, at, had, capital, booked, shares: { open: totalOn(c.moves, yearOpen), close, moves }, holders: holdersOn(c, to), before: holdersOn(c, yearOpen),
    dirs: directorsIn(c.people, fyStart(y), to), board: heldIn(c, "board", fyStart(y), end), agm: agmOf(c, y), members: c.meetings.filter((m) => m.kind !== "board" && m.held && m.day >= fyStart(y) && m.day <= end), okAccounts: boardFor(c, "accounts", y), okReport: boardFor(c, "report", y),
    small: smallOf({ co, capital: capital || booked, sales: had.pl ? at("revenue").was : null, own: at("revenue").now, typed: t.small }), loans: loansOf(x, co, f), worth: sum(["capital", "reserves"], "now"),
    profit: { before, tax: sum(tax, "now"), after: before - sum(tax, "now"), wasBefore, wasTax: sum(tax, "was"), wasAfter: wasBefore - sum(tax, "was") }, income: { now: sum(gain, "now"), was: sum(gain, "was") },
  };
}
/** Items of a kind that Board meetings of the year decided. */
export const decided = (v: Pick<CoFacts, "board">, k: string): { m: Meeting; i: Item }[] => v.board.flatMap((m) => m.items.filter((i) => i.k === k).map((i) => ({ m, i })));
/** Loans of directors and their relatives: the report must name them. */
export const fromDirectors = (v: Pick<CoFacts, "loans">) => v.loans.filter((l) => l.lender === "director" || l.lender === "relative");
/** Money borrowed and paid back in the year on the loan accounts. */
export function loanFlow(b: Books, from: string, to: string): Map<string, { got: number; back: number }> {
  const out = new Map<string, { got: number; back: number }>(); for (const e of between(b, from, to)) for (const l of e.lines) if (accOf(b, l.acc).g === "loans") { const r = out.get(l.acc) ?? { got: 0, back: 0 }; if (l.p < 0) r.got -= l.p; else r.back += l.p; out.set(l.acc, r); } return out;
}
/** Did somebody hold shares both at the start and at the end: the change of a promoter's part. */
export const partOn = (c: Company, who: string, day: string): number => { const n = heldOn(c.moves, day).get(who) ?? 0, all = totalOn(c.moves, day); return all ? Math.round((n * 10_000) / all) : 0; };
/** Years the papers can be made for: those of the books, and the year before them, whose meeting falls into the first one. */
export const coYears = (x: Pick<Loaded, "b">): number[] => { const last = fyOf(x.b.today), first = fyOf(x.b.setup.begin); return Array.from({ length: last - first + 1 }, (_, i) => last - i); };
export const yearSay = (y: number) => fyName(y);
