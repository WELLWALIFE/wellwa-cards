// Everything the year-end sheets stand on, worked out once for a year (docs/ca-books.md): the income (lib/books-income.ts), the payments
// looked at one by one (lib/books-disallow.ts), sales by the way the money came, TDS, the final accounts, and whether the accounts have to
// be audited. The four sheets (income tax, figures for the return, audit, what does not agree) read from here, so they can never say
// different things. Pure. Money in paise. Tested in books-year.test.mjs.
import { balancesOn, balOf, isFirm, isOwn, type Books, type Entity, type Say } from "@/lib/books";
import { daysIn, fyEnd, fyOf, fyStart } from "@/lib/books-assets";
import { advanceOf, paidFor, taxPaidIn, type Advance, type TaxPaid } from "@/lib/books-advance";
import { carried, cashDays, cashIn, duesAt, flowOf, isSmall, loanRows, marksOf, noTdsBack, noTdsOf, overLimit, pfBack, pfMonths, smallDues, within, type CashIn, type CashOut, type Due, type Flow, type LoanRow, type MsmeMark, type NoTds, type PfMonth, type SmallDue, type Span } from "@/lib/books-disallow";
import { finalAccounts, type Final, type FinalIn } from "@/lib/books-final";
import { incomeOf, type Income, type IncomeIn, type Line } from "@/lib/books-income";
import { LLP_AUDIT, MUST_FILE, NEW_ACT, returnDates, SLABS, TAX_AUDIT, TAX_FROM } from "@/lib/books-law";
import type { Loaded } from "@/lib/books-server";
import { yearsOf } from "@/lib/books-setup";
import { itemOf, payerOf, type Watcher } from "@/lib/books-tds";
import { yearBook, type TdsBook } from "@/lib/books-tds-view";
import { taxInOf, type TaxIn } from "@/lib/books-tax-in";
import { presumeOf, turnOf, type Presumed, type Turn } from "@/lib/books-turnover";
import type { MsSetup } from "@/lib/mobile";

const w = (en: string, hi: string): Say => ({ en, hi }), sum = (xs: number[]) => xs.reduce((a, p) => a + p, 0), first = (a: string, z: string) => (a < z ? a : z), later = (a: string, z: string) => (a > z ? a : z);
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
export function needOf(x: { y: number; entity: Entity; turn: Turn; flow: Flow; t: TaxIn; presumed: Presumed; /** income of the business, and all of it */ business: number; total: number; /** the books began after 1 April: without the sales before that there is no certain "no" */ part?: boolean }): Need {
  const { y, entity, turn, flow, t, presumed } = x, A = TAX_AUDIT, inBp = share(flow.cashIn, flow.in), outBp = share(flow.cashOut, flow.out), few = within(flow.cashIn, flow.in, A.cashBp) && within(flow.cashOut, flow.out, A.cashBp);
  const out = (need: Need["need"], en: string, hi: string): Need => (need === "no" && x.part ? { need: "ask", why: w(`${en} But the books began after 1 April, and the sales before that are not known here: ask your CA.`, `${hi} पर किताबें 1 अप्रैल के बाद शुरू हुईं, और उससे पहले की बिक्री यहाँ पता नहीं: CA से पूछें।`), inBp, outBp } : { need, why: w(en, hi), inBp, outBp });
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
/** An LLP is audited under its own Act when its sales or its partners' contribution pass the limits. */
function llpAudit(b: Books, y: number, sales: number): boolean {
  if (b.setup.entity !== "llp") return false; const open = balancesOn(b, later(fyStart(y), b.setup.begin)); return sales > LLP_AUDIT.sales || -sum(b.partners.map((p) => balOf(open, p.key))) > LLP_AUDIT.contribution;
}
/** The audit under the Companies Act or the LLP Act. */
export function ownAudit(v: Pick<YearFacts, "x" | "turn" | "y">): Say | null {
  const { b } = v.x, e = b.setup.entity; if (e === "company") return w("A company's accounts are audited every year under the Companies Act, whatever its sales.", "Company का audit Companies Act में हर साल होता है, बिक्री कितनी भी हो।"); if (e !== "llp") return null;
  return llpAudit(b, v.y, v.turn.total)
    ? w("The LLP's accounts must also be audited under the LLP Act: sales above ₹40 lakh or contribution above ₹25 lakh.", "LLP का audit LLP Act में भी ज़रूरी है: बिक्री ₹40 लाख से या पूँजी ₹25 लाख से ऊपर है।") : w("Under the LLP Act no audit is needed: sales not above ₹40 lakh and contribution not above ₹25 lakh.", "LLP Act में audit ज़रूरी नहीं: बिक्री ₹40 लाख और पूँजी ₹25 लाख से ऊपर नहीं है।");
}

/* ---------------- one year ---------------- */

/** `audit`: a company, and everybody whose accounts must be audited under the income tax or another law. */
const dueDay = (y: number, audit: boolean) => { const d = returnDates(y); return audit ? d.audit : d.plain; };
/** The sales of a running year carried on to 31 March. */
const grown = (t: Turn, k: number): Turn => { const [total, bank, cash] = [t.total, t.bank, t.cash].map((p) => Math.round(p * k)); return { total, bank, cash, other: total - bank - cash }; };
/** Who is paid for what: the same reading of an entry as on the TDS page, for a year before the TDS page begins too. */
const watcherOf = (t: TdsBook, y: number): Watcher => { const { b, head } = t.x; return y >= NEW_ACT ? yearBook(t, y).w : { b, payer: payerOf(b.setup.entity, 0, false), payees: t.payees, moved: head.moves, no: t.prefs.no, rows: t.rows }; };
/** What was not allowed in an earlier year because it was not paid in time, and was paid in this one. What was owed from before the books is
 *  only named (`older`): nobody here knows what that year's return did with it. */
function backIn(x: Loaded, tds: TdsBook, y: number, span: Span, marks: Map<string, MsmeMark>): IncomeIn["back"] {
  const { b, facts } = x, { begin } = b.setup, y0 = fyOf(begin), due = (p: number) => basicsOf(x, tds, p).due, mine = (r: SmallDue) => fyOf(r.day) >= y0;
  if (y <= y0) return { dues: 0, small: 0, older: begin > fyStart(y) ? 0 : sum(b.opening.filter((l) => l.acc === "suppliers" && isSmall(marks.get(l.party ?? ""))).map((l) => Math.max(0, -l.p))) };
  const rows = smallDues(b, facts, marks, y - 1, span.to); return { dues: pfBack(b, span, due), small: sum(rows.filter(mine).map((r) => r.since)), tds: noTdsBack(tds, span, due), older: sum(rows.filter((r) => !mine(r)).map((r) => r.left)) };
}
type Basics = Pick<YearFacts, "t" | "from" | "to" | "part" | "flow" | "cash" | "pf" | "marks" | "small" | "need" | "turn" | "presumed" | "dues" | "noTds" | "income" | "due" | "until"> & { given: IncomeIn };
const MADE = new WeakMap<TdsBook, Map<number, Basics>>();
/** What hangs on the books alone: the payments looked at one by one, whether an audit is needed and with it the return's last day, the income. Kept, because the years after it ask for that day. */
function basicsOf(x: Loaded, tds: TdsBook, y: number): Basics {
  const had = MADE.get(tds) ?? new Map<number, Basics>(), was = had.get(y); if (was) return was; MADE.set(tds, had);
  const { b, facts: f, head } = x, { today } = b, { begin, entity } = b.setup, end = fyEnd(y), span: Span = { from: later(fyStart(y), begin), to: first(end, today) }, part = span.from > fyStart(y), t = taxInOf(head.years, y), w0 = watcherOf(tds, y), marks = marksOf(b, head.parties);
  const flow = flowOf(b, span), days = cashDays(b, span, { payee: (e) => itemOf(e, w0, true)?.payee ?? "", pan: (k) => tds.payees.get(k)?.pan ?? "", free: t.free }), cash = overLimit(days), pf = pfMonths(b, span, today), small = smallDues(b, f, marks, y, today), back = backIn(x, tds, y, span, marks);
  const work = (due: string) => {
    const until = first(t.filed || today, due), turn = turnOf(b, f, span.from, span.to, until), presumed = presumeOf(turn, entity, t), dues = duesAt(b, y, first(today, due)), noTds = noTdsOf(tds, y, due);
    const given: IncomeIn = { b, accounts: head.accounts, y, today, t, typed: (yy) => taxInOf(head.years, yy).blocks, presumed, due, cash, carried: carried(days), dues, pf, small, noTds, back }; return { given, rest: { turn, presumed, dues, noTds, income: incomeOf(given), due, until } };
  };
  // The last day hangs on the audit, the audit on the sales and now and then on the income. The income of a running year is carried on to
  // 31 March already; when the sales, carried on as well, would give another answer than "no", that one is told as a question.
  const early = work(dueDay(y, entity === "company")), e = early.rest, ask = (turn: Turn) => needOf({ y, entity, turn, flow, t, presumed: presumeOf(turn, entity, t), business: e.income.business, total: e.income.total, part }), now = ask(e.turn), then = end <= today || now.need !== "no" ? now : ask(grown(e.turn, daysIn(span.from, end) / daysIn(span.from, span.to)));
  const need: Need = then.need === "no" || then === now ? now : { ...then, need: "ask", why: w(`If sales go on like this until 31 March: ${then.why.en}`, `बिक्री 31 मार्च तक ऐसी ही चली तो: ${then.why.hi}`) }, due = dueDay(y, entity === "company" || need.need === "yes" || llpAudit(b, y, e.turn.total)), { given, rest } = due === e.due ? early : work(due);
  const made: Basics = { t, ...span, part, flow, cash, pf, marks, small, need, given, ...rest }; had.set(y, made); return made;
}
/** Who must give a return at all: a firm and a company always; a person above the free income, or with so much in sales or in TDS. */
const mustFile = (e: Entity, t: TaxIn, turn: Turn, i: Income) => !isOwn(e) || i.gross > freeOf(e, t) || turn.total > (t.work === "prof" ? MUST_FILE.profession : MUST_FILE.sales) || i.cut >= (t.age ? MUST_FILE.cut60 : MUST_FILE.cut);
const NO_FEE: Line = { id: "nofee", s: "small", p: null, say: w("No fee for a late return is counted: the income is below the free amount. Some must give a return all the same, for example with large deposits in the bank, a trip abroad above ₹2 lakh or electricity above ₹1 lakh: ask your CA.", "देर से return की fee नहीं जोड़ी: कमाई उस सीमा से नीचे है जिस तक tax नहीं लगता। कुछ लोगों को फिर भी return देनी होती है, जैसे bank में बड़ी रक़म जमा करने, ₹2 लाख से ऊपर की विदेश यात्रा या ₹1 लाख से ऊपर की बिजली पर: CA से पूछें।") };
/** `last`: last year's figures as typed, `place`: the lines the owner or the CA chose — as for the final accounts. */
export function yearFacts(x: Loaded, tds: TdsBook, ms: YearFacts["ms"], y: number, final: Pick<FinalIn, "place" | "small" | "last" | "shares">): YearFacts {
  const { b, head } = x, { today } = b, { entity } = b.setup, end = fyEnd(y), over = end <= today, { given, ...r } = basicsOf(x, tds, y), { t } = r, span: Span = { from: r.from, to: r.to };
  const other = (more: Partial<TaxIn>) => incomeOf({ ...given, t: { ...t, ...more } }), alt = r.presumed.ok ? other({ presume: !t.presume }) : null, turned = isOwn(entity) ? other({ regime: t.regime === "old" ? "" : "old" }).all : 0, regime = !isOwn(entity) ? null : t.regime === "old" ? { neu: turned, old: r.income.all } : { neu: r.income.all, old: turned };
  const next = taxInOf(head.years, y + 1), paid = paidFor(b, y, t, next), known = y >= TAX_FROM, must = known && mustFile(entity, t, r.turn, r.income), advance = advanceOf({ y, today, net: r.income.net, income: r.income.total, paid: known ? paid : [], one: r.income.presume, due: r.due, filed: t.filed, must }), income = known && !must && over && advance.isLate ? { ...r.income, lines: [...r.income.lines, NO_FEE] } : r.income;
  return { x, tds, ms, y, today, ...r, over, next, cashIn: cashIn(b, span), loans: loanRows(b, head.accounts, span), paid, advance, income, alt, regime, inYear: taxPaidIn(b, fyStart(y), end, t.before), final: finalAccounts({ b, accounts: head.accounts, ...final }, y, span.to, 100) };
}
/** The address of a sheet of the page "Year end", with a list of it opened. */
export const yearPage = (y: number, r: "match" | "tax" | "itr" | "audit" | "ask", open = "") => `/poster/mobile/books/year?r=${r}&y=${y}${open ? `&open=${open}` : ""}`;
/** Years whose income tax is worked out here, the newest first. An older year of the books keeps its statements (Reports) and its comparison with GST and bank. */
export const taxYears = (x: Pick<Loaded, "b">): number[] => yearsOf(x.b.setup.begin, x.b.today).filter((y) => y >= TAX_FROM);
export const isFirmYear = (v: Pick<YearFacts, "x">) => isFirm(v.x.b.setup.entity);
