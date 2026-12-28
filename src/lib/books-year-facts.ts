// Everything the year-end sheets stand on, worked out once for a year (docs/ca-books.md): the income (lib/books-income.ts), the payments
// looked at one by one (lib/books-disallow.ts), sales by the way the money came, TDS, the final accounts, and whether the accounts have to
// be audited. The four sheets (income tax, figures for the return, audit, what does not agree) read from here, so they can never say
// different things. Pure. Money in paise. Tested in books-year.test.mjs.
import { balancesOn, balOf, isFirm, isOwn, type Entity, type Say } from "@/lib/books";
import { fyEnd, fyOf, fyStart } from "@/lib/books-assets";
import { advanceOf, paidFor, taxPaidIn, type Advance, type TaxPaid } from "@/lib/books-advance";
import { cashIn, cashOut, duesAt, flowOf, loanRows, marksOf, noTdsOf, pfMonths, smallDues, within, type CashIn, type CashOut, type Due, type Flow, type LoanRow, type MsmeMark, type NoTds, type PfMonth, type SmallDue, type Span } from "@/lib/books-disallow";
import { finalAccounts, type Final, type FinalIn } from "@/lib/books-final";
import { incomeOf, type Income, type IncomeIn } from "@/lib/books-income";
import { LLP_AUDIT, NEW_ACT, returnDates, SLABS, TAX_AUDIT } from "@/lib/books-law";
import type { Loaded } from "@/lib/books-server";
import { yearsOf } from "@/lib/books-setup";
import { itemOf, payerOf, type Watcher } from "@/lib/books-tds";
import { yearBook, type TdsBook } from "@/lib/books-tds-view";
import { taxInOf, type TaxIn } from "@/lib/books-tax-in";
import { presumeOf, turnOf, type Presumed, type Turn } from "@/lib/books-turnover";
import type { MsSetup } from "@/lib/mobile";

const w = (en: string, hi: string): Say => ({ en, hi }), sum = (xs: number[]) => xs.reduce((a, p) => a + p, 0);
export type Need = { need: "yes" | "no" | "ask"; why: Say; /** cash of all that came in, and of all that went out, in hundredths of a per cent */ inBp: number; outBp: number };
export type YearFacts = {
  x: Loaded; tds: TdsBook; ms: Pick<MsSetup, "gstin" | "shopName" | "address" | "stateCode" | "phone">; y: number; today: string; /** the days of the year that are in the books */ from: string; to: string; /** 31 March has passed */ over: boolean; /** the books began after 1 April */ part: boolean;
  t: TaxIn; /** what was typed for the year after it: payments of tax that belong to this one */ next: TaxIn; /** last day for the return; the day it was given, or today */ due: string; until: string;
  turn: Turn; flow: Flow; need: Need; presumed: Presumed; income: Income; paid: TaxPaid[]; advance: Advance; final: Final;
  /** the same year the other way: by the books instead of the presumptive scheme, or by the scheme; tax of a person in both regimes */ alt: Income | null; regime: { neu: number; old: number } | null; /** tax paid between April and March, whatever year it is for */ inYear: TaxPaid[];
  cash: CashOut[]; cashIn: CashIn[]; loans: LoanRow[]; dues: Due[]; pf: PfMonth[]; small: SmallDue[]; marks: Map<string, MsmeMark>; noTds: NoTds[];
};

/* ---------------- is an audit needed ---------------- */

const share = (part: number, whole: number) => (whole > 0 ? Math.ceil((part * 10_000) / whole) : 0), cr = (p: number) => `₹${(p / 1e9).toLocaleString("en-IN")} crore`, crH = (p: number) => `₹${(p / 1e9).toLocaleString("en-IN")} करोड़`;
/** Up to this income nobody pays tax; a firm has no such limit. */
const freeOf = (e: Entity, t: TaxIn) => (isFirm(e) || e === "company" ? 0 : SLABS[t.regime !== "old" ? "new" : t.age === "80" ? "old80" : t.age === "60" ? "old60" : "old"][0][0] ?? 0);
/** The tax audit (section 44AB, new 63). The audit of a company or an LLP under its own Act is another matter: ownAudit. */
export function needOf(x: { y: number; entity: Entity; turn: Turn; flow: Flow; t: TaxIn; presumed: Presumed; /** income of the business, and all of it */ business: number; total: number }): Need {
  const { y, entity, turn, flow, t, presumed } = x, A = TAX_AUDIT, inBp = share(flow.cashIn, flow.in), outBp = share(flow.cashOut, flow.out), out = (need: Need["need"], en: string, hi: string): Need => ({ need, why: w(en, hi), inBp, outBp }), few = within(flow.cashIn, flow.in, A.cashBp) && within(flow.cashOut, flow.out, A.cashBp);
  if (t.presume && presumed.ok) return out("no", "The income is declared by the presumptive scheme.", "कमाई presumptive तरीक़े से बताई जा रही है।");
  if (t.work === "prof") { if (turn.total > A.profession) return out("yes", "A profession with more than ₹50 lakh in the year.", "पेशे (profession) की कमाई साल में ₹50 लाख से ज़्यादा है।"); }
  else if (turn.total > A.lowCash) return out("yes", `Sales are above ${cr(A.lowCash)}.`, `बिक्री ${crH(A.lowCash)} से ऊपर है।`);
  else if (turn.total > A.business) return few ? out("no", `Sales are above ${cr(A.business)}, but at most 5% of all that came in and of all that went out was cash; then the limit is ${cr(A.lowCash)}.`, `बिक्री ${crH(A.business)} से ऊपर है, पर आए और गए पैसे में नक़द 5% से ज़्यादा नहीं; तब limit ${crH(A.lowCash)} है।`) : out("yes", `Sales are above ${cr(A.business)}, and more than 5% of the money that came in or went out was cash.`, `बिक्री ${crH(A.business)} से ऊपर है, और आए या गए पैसे में 5% से ज़्यादा नक़द है।`);
  // Below the limits a low profit can still ask for one, when the presumptive scheme could have been used.
  const low = presumed.ok && x.business < presumed.income && x.total > freeOf(entity, t);
  if (low && y >= NEW_ACT) return out("ask", "Sales are below the limit, but the profit is lower than the presumptive scheme would give. Whether that needs an audit under the new Act is read in two ways: the CA decides.", "बिक्री limit से नीचे है, पर मुनाफ़ा presumptive तरीक़े से कम है। नए क़ानून में इस पर audit चाहिए या नहीं, इसके दो मतलब निकाले जाते हैं: CA तय करेंगे।");
  if (low && (t.used || t.work === "prof")) return out("yes", "The profit is lower than the presumptive scheme gives, and that scheme was used in one of the years before (or it is a profession).", "मुनाफ़ा presumptive तरीक़े से कम है, और पिछले सालों में वह तरीक़ा लिया था (या यह profession है)।");
  return out("no", t.work === "prof" ? "Income of the profession is not above ₹50 lakh." : `Sales are not above ${cr(A.business)}.`, t.work === "prof" ? "पेशे की कमाई ₹50 लाख से ऊपर नहीं है।" : `बिक्री ${crH(A.business)} से ऊपर नहीं है।`);
}
/** The audit under the Companies Act or the LLP Act. */
export function ownAudit(v: Pick<YearFacts, "x" | "turn" | "y">): Say | null {
  const { b } = v.x, e = b.setup.entity; if (e === "company") return w("A company's accounts are audited every year under the Companies Act, whatever its sales.", "Company का audit Companies Act में हर साल होता है, बिक्री कितनी भी हो।"); if (e !== "llp") return null;
  const put = -sum([...b.partners].map((p) => balOf(balancesOn(b, fyStart(v.y) < b.setup.begin ? b.setup.begin : fyStart(v.y)), p.key))); return v.turn.total > LLP_AUDIT.sales || put > LLP_AUDIT.contribution
    ? w("The LLP's accounts must also be audited under the LLP Act: sales above ₹40 lakh or contribution above ₹25 lakh.", "LLP का audit LLP Act में भी ज़रूरी है: बिक्री ₹40 लाख से या पूँजी ₹25 लाख से ऊपर है।") : w("Under the LLP Act no audit is needed: sales not above ₹40 lakh and contribution not above ₹25 lakh.", "LLP Act में audit ज़रूरी नहीं: बिक्री ₹40 लाख और पूँजी ₹25 लाख से ऊपर नहीं है।");
}

/* ---------------- one year ---------------- */

const dueDay = (y: number, e: Entity, need: Need["need"]) => { const d = returnDates(y); return e === "company" || need === "yes" ? d.audit : d.plain; };
const first = (a: string, z: string) => (a < z ? a : z), later = (a: string, z: string) => (a > z ? a : z);
/** Who is paid for what: the same reading of an entry as on the TDS page, for a year before the TDS page begins too. */
const watcherOf = (t: TdsBook, y: number): Watcher => { const { b, head } = t.x; return y >= NEW_ACT ? yearBook(t, y).w : { b, payer: payerOf(b.setup.entity, 0, false), payees: t.payees, moved: head.moves, no: t.prefs.no, rows: t.rows }; };
/** What was not allowed in the year before because it was not paid in time, and was paid in this one. */
function backIn(v: { x: Loaded; y: number; to: string; marks: Map<string, MsmeMark> }, need: Need["need"]): { dues: number; small: number } {
  const { b, facts } = v.x, p = v.y - 1; if (p < fyOf(b.setup.begin)) return { dues: 0, small: 0 };
  const due = dueDay(p, b.setup.entity, need), of = (day: string) => duesAt(b, p, day).find((r) => r.k === "pf")?.paid ?? 0, pf = pfMonths(b, { from: later(fyStart(p), b.setup.begin), to: fyEnd(p) }, v.to), all = sum(pf.map((m) => m.own + m.staff));
  return { dues: due < v.to && all ? Math.round(((of(v.to) - of(due)) * sum(pf.map((m) => m.own))) / all) : 0, small: sum(smallDues(b, facts, v.marks, p, v.to).map((r) => r.since)) };
}
/** `last`: last year's figures as typed, `place`: the lines the owner or the CA chose — as for the final accounts. */
export function yearFacts(x: Loaded, tds: TdsBook, ms: YearFacts["ms"], y: number, final: Pick<FinalIn, "place" | "small" | "last" | "shares">): YearFacts {
  const { b, facts: f, head } = x, today = b.today, begin = b.setup.begin, entity = b.setup.entity, end = fyEnd(y), span: Span = { from: later(fyStart(y), begin), to: first(end, today) }, t = taxInOf(head.years, y), w0 = watcherOf(tds, y), marks = marksOf(b, head.parties);
  const flow = flowOf(b, span), cash = cashOut(b, span, { payee: (e) => itemOf(e, w0, true)?.payee ?? "", pan: (k) => tds.payees.get(k)?.pan ?? "", free: t.free }), noTds = noTdsOf(tds, y), pf = pfMonths(b, span, today);
  const work = (due: string) => {
    const until = first(t.filed || today, due), turn = turnOf(b, f, span.from, span.to, until), presumed = presumeOf(turn, entity, t), dues = duesAt(b, y, first(today, due)), small = smallDues(b, f, marks, y, today);
    const given: IncomeIn = { b, accounts: head.accounts, y, today, t, typed: (yy) => taxInOf(head.years, yy).blocks, presumed, due, cash, dues, pf, small, noTds, back: backIn({ x, y, to: span.to, marks }, "no") }; return { given, rest: { turn, presumed, dues, small, income: incomeOf(given), due, until } };
  };
  // The last day hangs on the audit, the audit on the sales and now and then on the income.
  const early = work(dueDay(y, entity, "no")), e = early.rest, need = needOf({ y, entity, turn: e.turn, flow, t, presumed: e.presumed, business: e.income.business, total: e.income.total }), { given, rest: r } = need.need === "yes" && e.due !== dueDay(y, entity, "yes") ? work(dueDay(y, entity, "yes")) : early;
  const other = (more: Partial<TaxIn>) => incomeOf({ ...given, t: { ...t, ...more } }), alt = r.presumed.ok ? other({ presume: !t.presume }) : null, turned = isOwn(entity) ? other({ regime: t.regime === "old" ? "" : "old" }).all : 0, regime = !isOwn(entity) ? null : t.regime === "old" ? { neu: turned, old: r.income.all } : { neu: r.income.all, old: turned };
  const next = taxInOf(head.years, y + 1), paid = paidFor(b, y, t, next), advance = advanceOf({ y, today, net: r.income.net, income: r.income.total, paid, one: r.income.presume, due: r.due, filed: t.filed });
  return { x, tds, ms, y, today, ...span, over: end <= today, part: span.from > fyStart(y), t, next, flow, need, cash, cashIn: cashIn(b, span), loans: loanRows(b, head.accounts, span), pf, marks, noTds, paid, advance, ...r, alt, regime, inYear: taxPaidIn(b, fyStart(y), end, t.before), final: finalAccounts({ b, accounts: head.accounts, ...final }, y, span.to, 100) };
}
/** The address of a sheet of the page "Year end", with a list of it opened. */
export const yearPage = (y: number, r: "match" | "tax" | "itr" | "audit" | "ask", open = "") => `/poster/mobile/books/year?r=${r}&y=${y}${open ? `&open=${open}` : ""}`;
/** Years the sheets can be made for, the newest first. */
export const taxYears = (x: Pick<Loaded, "b">): number[] => yearsOf(x.b.setup.begin, x.b.today);
export const isFirmYear = (v: Pick<YearFacts, "x">) => isFirm(v.x.b.setup.entity);
