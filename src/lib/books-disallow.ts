// Payments that the income tax looks at one by one (docs/ca-books.md): large sums in cash, loans, dues to the State and to small suppliers
// that were not paid in time, provident fund paid late, expenses without TDS. What is found here is added to the income
// (lib/books-income.ts) and stands in the data sheet of the tax audit (lib/books-audit.ts). Pure. Money in paise. Limits: lib/books-law.ts.
//
// Two amounts of each: `sure` is lost for the year in any case; `open` only if it is not paid by the day the law gives. Whether an exception
// of the law fits a payment is the CA's to say. Tested in books-disallow.test.mjs.
import { accOf, balancesOn, balOf, between, COUNTER, entryPage, isMoneyAcc, isPl, partyName, type BookAccount, type Books, type Entry, type Facts, type Say } from "@/lib/books";
import { agesOf } from "@/lib/books-ages";
import { addDays, addMonthsTo, fyEnd, fyOf, fyStart } from "@/lib/books-assets";
import { CASH_LIMITS, MSME_DAYS, NO_TDS_BP, PF_DAY, TDS_FROM } from "@/lib/books-law";
import { standingOn } from "@/lib/books-statements";
import { kindName, type Cut } from "@/lib/books-tds";
import { yearBook, type TdsBook } from "@/lib/books-tds-view";

const w = (en: string, hi: string): Say => ({ en, hi }), sum = (xs: number[]) => xs.reduce((a, p) => a + p, 0);
export type Span = { from: string; to: string };

/* ---------------- cash ---------------- */

type Spent = { side: "s" | "e" | ""; party: string; acc: string; p: number };
/** What a payment is for, when the law counts it as an expense: a supplier, a worker, an expense. Loans, tax, the owner's own and money to customers are not. */
function costsIn(b: Books, e: Entry): Spent[] {
  return e.lines.filter((l) => l.p > 0).flatMap((l): Spent[] => {
    const g = accOf(b, l.acc).g; if (l.acc === "suppliers") return [{ side: "s", party: l.party ?? "", acc: l.acc, p: l.p }]; if (l.acc === "salary_pay") return [{ side: "e", party: l.party ?? "", acc: l.acc, p: l.p }];
    return (isPl(g) && !["sales", "other_income", "tax", "wear"].includes(g) && l.acc !== "round_off") || l.acc === "exp_pay" || l.acc === "audit_pay" ? [{ side: "", party: "", acc: l.acc, p: l.p }] : [];
  });
}
/** Cash that went out with an entry; 0 when it only went to the bank or came from there. */
const cashOf = (e: Entry) => { let cash = 0, all = 0; for (const l of e.lines) if (isMoneyAcc(l.acc)) { all += l.p; if (l.acc === "cash") cash += l.p; } return all === 0 && cash !== 0 ? 0 : cash; };
export type Paid = { id: string; no: string; p: number; what: Say; href: string };
export type CashOut = { /** kept when the CA lets it pass */ key: string; day: string; who: Say; pan: string; p: number; /** of it in the costs: GST that came back is not */ cost: number; parts: Paid[]; /** nobody wrote how it was paid, the books only take it for cash */ guess: boolean; free: boolean; /** nothing but transport and freight: a goods vehicle may get more in cash */ goods: boolean };
export type CashAsk = { /** whom an expense was paid to, when somebody said it */ payee?: (e: Entry) => string; pan?: (party: string) => string; free?: string[] };
/** Nobody wrote how it was paid, and the CA has not said anything: not counted. */
export const unsaid = (r: Pick<CashOut, "guess" | "free">) => r.guess && !r.free;
const CARRIAGE = new Set(["transport", "freight"]);
/** What each person got in cash on a day. An expense without a name stands by itself: two of them may be for two people. */
export function cashDays(b: Books, { from, to }: Span, ask: CashAsk = {}): CashOut[] {
  const by = new Map<string, CashOut>(), share = costShare(b, { from, to });
  for (const e of between(b, from, to)) {
    const cash = -cashOf(e); if (cash <= 0) continue; const costs = costsIn(b, e), all = sum(costs.map((c) => c.p)); if (!all) continue; let left = Math.min(cash, all);
    for (const c of costs) {
      const p = Math.min(left, c.p); if (p <= 0) break; left -= p; const said = c.side ? "" : ask.payee?.(e) || (e.who ? b.keyOf.s({ name: e.who }) : ""), named = c.side ? c.party : said, known = !!named && named !== COUNTER, side = c.side || "s";
      const key = known ? `${e.day}|${side}|${named}` : `${e.day}|${e.id}`, partner = named.startsWith("partner:") ? accOf(b, named) : null, name: Say = partner ? { en: partner.en, hi: partner.hi } : known ? w(partyName(b, side === "e" ? "salary_pay" : "suppliers", named, false), partyName(b, side === "e" ? "salary_pay" : "suppliers", named, true)) : e.who ? w(e.who, e.who) : w("No name", "बिना नाम"), a = accOf(b, c.acc);
      let r = by.get(key); if (!r) { r = { key, day: e.day, who: name, pan: known ? ask.pan?.(named) ?? "" : "", p: 0, cost: 0, parts: [], guess: false, free: false, goods: true }; by.set(key, r); }
      r.p += p; r.cost += Math.round(p * (c.side === "s" ? share.get(c.party) ?? 1 : 1)); r.guess ||= !!e.warn?.includes("mode"); r.goods &&= CARRIAGE.has(c.acc); r.parts.push({ id: e.id, no: e.no, p, what: { en: a.en, hi: a.hi }, href: entryPage(e.id) });
    }
  }
  const free = new Set(ask.free ?? []); return [...by.values()].map((r) => ({ ...r, free: free.has(r.key) }));
}
/** More than the limit to one person on one day, those that nobody wrote a way of payment for at the end. */
export const overLimit = (days: CashOut[]) => days.filter((r) => r.p > (r.goods ? CASH_LIMITS.carriage : CASH_LIMITS.expense)).sort((a, z) => Number(unsaid(a)) - Number(unsaid(z)) || (a.day < z.day ? -1 : a.day > z.day ? 1 : z.p - a.p));
export const cashOut = (b: Books, span: Span, ask: CashAsk = {}): CashOut[] => overLimit(cashDays(b, span, ask));
/** Transport and freight above the usual limit, let through only by that of the goods vehicles. */
export const carried = (days: CashOut[]) => sum(days.filter((r) => r.goods && !r.guess && r.p > CASH_LIMITS.expense && r.p <= CASH_LIMITS.carriage).map((r) => r.p));
/** Of what a supplier's bills say, the part that became a cost. */
function costShare(b: Books, { from, to }: Span): Map<string, number> {
  const of = new Map<string, { owed: number; cost: number }>();
  for (const e of between(b, from, to)) if (e.src === "purchase") { const l = e.lines.find((x) => x.acc === "suppliers"); if (!l?.party) continue; const r = of.get(l.party) ?? { owed: 0, cost: 0 }; r.owed -= l.p; r.cost += costIn(b, e); of.set(l.party, r); }
  return new Map([...of].filter(([, r]) => r.owed > 0).map(([k, r]) => [k, Math.min(1, r.cost / r.owed)]));
}
const costIn = (b: Books, e: Entry) => sum(e.lines.filter((l) => isPl(accOf(b, l.acc).g) && l.acc !== "round_off").map((l) => l.p));

export type CashIn = { why: "day" | "bill"; day: string; who: string; no: string; p: number; href: string; n: number };
/** Two lakh or more in cash from one customer: on one day, or for one bill on several days. */
export function cashIn(b: Books, { from, to }: Span): CashIn[] {
  const days = new Map<string, CashIn>(), bills = new Map<string, CashIn>();
  const put = (m: Map<string, CashIn>, k: string, r: CashIn) => { const x = m.get(k); if (x) { x.p += r.p; x.n += 1; if (!x.no.split(", ").includes(r.no) && r.no) x.no = [x.no, r.no].filter(Boolean).join(", "); } else m.set(k, r); };
  for (const e of between(b, from, to)) {
    const cash = cashOf(e); if (cash <= 0) continue; const l = e.lines.find((x) => x.acc === "customers" && x.p < 0), gain = !l && e.lines.some((x) => x.p < 0 && ["sales", "other_income"].includes(accOf(b, x.acc).g)); if (!l && !gain) continue;
    const party = l?.party && l.party !== COUNTER ? l.party : "", r: CashIn = { why: "day", day: e.day, who: e.who || (party ? partyName(b, "customers", party, false) : ""), no: e.no, p: cash, href: entryPage(e.id), n: 1 };
    if (party) put(days, `${e.day}|${party}`, { ...r }); else if (gain) put(days, `${e.day}|${e.id}`, { ...r }); if (e.no) put(bills, e.no, { ...r, why: "bill" });
  }
  const out = [...days.values()].filter((r) => r.p >= CASH_LIMITS.receipt), seen = new Set(out.flatMap((r) => r.no.split(", ")));
  return [...out, ...[...bills.values()].filter((r) => r.p >= CASH_LIMITS.receipt && !seen.has(r.no))].sort((a, z) => (a.day < z.day ? -1 : 1));
}

export type Flow = { /** all that came in, all that went out, without what only moved between the own cash and banks */ in: number; out: number; cashIn: number; cashOut: number };
export function flowOf(b: Books, { from, to }: Span): Flow {
  const f: Flow = { in: 0, out: 0, cashIn: 0, cashOut: 0 };
  for (const e of between(b, from, to)) { const all = sum(e.lines.filter((l) => isMoneyAcc(l.acc)).map((l) => l.p)), cash = cashOf(e); if (all > 0) f.in += all; else f.out -= all; if (cash > 0) f.cashIn += cash; else f.cashOut -= cash; }
  return { in: f.in || 0, out: f.out || 0, cashIn: f.cashIn || 0, cashOut: f.cashOut || 0 };
}
/** Is cash at most so many hundredths of a per cent of it? Nothing at all counts as "at most". */
export const within = (part: number, whole: number, bp: number) => part * 10_000 <= whole * bp;

/* ---------------- loans ---------------- */

export type LoanRow = { acc: string; who: string; taken: number; takenCash: number; repaid: number; repaidCash: number; high: number; close: number; days: { day: string; p: number; cash: boolean; id: string; href: string }[] };
/** Loans on which twenty thousand or more was taken in the year or owed at its start. */
export function loanRows(b: Books, accounts: BookAccount[], { from, to }: Span): LoanRow[] {
  const open = balancesOn(b, from < b.setup.begin ? b.setup.begin : from), all = between(b, from, to);
  return ["loan_other", ...accounts.filter((a) => a.kind === "loan").map((a) => `loan:${a.id}`)].flatMap((acc): LoanRow[] => {
    let owed = -balOf(open, acc) || 0; const r: LoanRow = { acc, who: accOf(b, acc).en, taken: 0, takenCash: 0, repaid: 0, repaidCash: 0, high: owed, close: 0, days: [] }, had = owed;
    for (const e of all) {
      const p = -sum(e.lines.filter((l) => l.acc === acc).map((l) => l.p)); if (!p) continue; const cash = Math.min(Math.abs(p), Math.abs(cashOf(e)));
      owed += p; r.high = Math.max(r.high, owed); if (p > 0) { r.taken += p; r.takenCash += cash; } else { r.repaid -= p; r.repaidCash += cash; } if (cash) r.days.push({ day: e.day, p: p > 0 ? cash : -cash, cash: true, id: e.id, href: e.href });
    }
    r.close = owed; return (r.taken || r.repaid || had) && Math.max(r.high, r.taken) >= CASH_LIMITS.loan ? [r] : [];
  });
}

/* ---------------- dues to the State ---------------- */

export type Due = { k: "pf" | "gst" | "tds" | "tcs"; say: Say; owed: number; paid: number; left: number; /** it stands among the expenses of this year, so what is not paid is not allowed */ cost: boolean; /** of `owed`, from before the books */ older?: number };
const DUES: [Due["k"], Say, string[], string[], boolean][] = [
  ["pf", w("PF / ESI", "PF / ESI"), ["pf_pay"], ["pf_pay"], true], ["gst", w("GST", "GST"), [], ["gst_paid"], false], ["tds", w("TDS", "TDS"), ["tds_pay"], ["tds_pay"], false], ["tcs", w("TCS", "TCS"), ["tcs_pay"], ["tcs_pay"], false],
];
const OLD_PF = w("PF / ESI of earlier years", "PF / ESI, पिछले सालों का");
/** Of the PF and ESI that was open on the morning of `from`, what is still open on the evening of `to`: the oldest is paid first. When the books began later in that year nobody knows, and it counts as this year's. */
function pfStill(b: Books, from: string, to: string): number {
  return from < b.setup.begin ? 0 : Math.max(0, -balOf(balancesOn(b, from), "pf_pay") - sum(between(b, from, to).flatMap((e) => e.lines.filter((l) => l.acc === "pf_pay" && l.p > 0).map((l) => l.p))));
}
/** What stood unpaid on 31 March, and what of it was paid up to `until` (the return's last day, or today when that is earlier). PF and ESI of
 *  earlier years stand by themselves: they were a cost of their own year, and what was not allowed then is not added a second time. */
export function duesAt(b: Books, y: number, until: string): Due[] {
  const end = fyEnd(y), bal = standingOn(b, end), after = b.entries.filter((e) => e.day > end && e.day <= until);
  return DUES.flatMap(([k, say, accs, pays, cost]): Due[] => {
    const keys = accs.length ? accs : [...b.accs.values()].filter((a) => a.g === "gst").map((a) => a.key), owed = Math.max(0, -sum(keys.map((a) => balOf(bal, a)))); if (!owed) return [];
    const paid = Math.min(owed, sum(after.flatMap((e) => (e.lines.some((l) => isMoneyAcc(l.acc) && l.p < 0) ? e.lines.filter((l) => pays.includes(l.acc) && l.p > 0).map((l) => l.p) : [])))), was = k === "pf" ? Math.min(owed, pfStill(b, fyStart(y), end)) : 0, old = Math.min(was, paid), older = was ? pfStill(b, fyStart(fyOf(b.setup.begin)), end) : 0;
    return [...(owed > was ? [{ k, say, owed: owed - was, paid: paid - old, left: owed - was - paid + old, cost }] : []), ...(was ? [{ k, say: OLD_PF, owed: was, paid: old, left: was - old, cost: false, older }] : [])];
  });
}
export type PfMonth = { month: string; /** cut from the salaries */ staff: number; own: number; due: string; /** the days it was paid on */ paid: { day: string; p: number }[]; /** of the workers' part, paid after its day or not at all */ late: number; left: number };
type Pay = { day: string; p: number };
/** Every month of the books with the days it was paid on, and what was paid for the time before them: the oldest month is paid first. */
function pfPaid(b: Books): { first: Pay[]; months: { month: string; staff: number; own: number; paid: Pay[]; left: number }[] } {
  const months = new Map<string, { staff: number; own: number }>(), pays: Pay[] = [];
  for (const e of b.entries) for (const l of e.lines) if (l.acc === "pf_pay") { if (l.p > 0) { pays.push({ day: e.day, p: l.p }); continue; } const m = months.get(e.day.slice(0, 7)) ?? { staff: 0, own: 0 }; if (e.src === "salary") m.staff -= l.p; else m.own -= l.p; months.set(e.day.slice(0, 7), m); }
  const take = (n: number) => { const out: Pay[] = []; let left = n; while (left > 0 && pays.length) { const q = Math.min(left, pays[0].p); out.push({ day: pays[0].day, p: q }); pays[0].p -= q; left -= q; if (!pays[0].p) pays.shift(); } return { out, left }; };
  const first = take(Math.max(0, -sum(b.opening.filter((l) => l.acc === "pf_pay").map((l) => l.p)))).out; return { first, months: [...months].sort(([a], [z]) => (a < z ? -1 : 1)).map(([month, m]) => { const { out, left } = take(m.staff + m.own); return { month, ...m, paid: out, left }; }) };
}
/** PF and ESI month by month. */
export function pfMonths(b: Books, { from, to }: Span, today: string): PfMonth[] {
  return pfPaid(b).months.map((m): PfMonth => {
    const { month, left } = m, all = m.staff + m.own, due = `${addMonthsTo(`${month}-01`, 1).slice(0, 7)}-${String(PF_DAY).padStart(2, "0")}`, after = sum(m.paid.filter((p) => p.day > due).map((p) => p.p)) + (today > due ? left : 0);
    return { ...m, due, late: all ? Math.round((after * m.staff) / all) : 0 };
  }).filter((r) => r.month >= from.slice(0, 7) && r.month <= to.slice(0, 7));
}
/** The workers' part of what was still open of a month on the evening of a day. */
export const staffOpen = (m: PfMonth, day: string) => (m.staff + m.own ? Math.round(((m.staff + m.own - sum(m.paid.filter((p) => p.day <= day).map((p) => p.p))) * m.staff) / (m.staff + m.own)) : 0);
/** PF and ESI of earlier years that came after the last day of their return (`due`) and in these days: the shop's own part is a cost now, the workers' part is lost. */
export function pfBack(b: Books, { from, to }: Span, due: (y: number) => string): number {
  const { first, months } = pfPaid(b), { begin } = b.setup, late = (paid: Pay[], y: number) => sum(paid.filter((p) => p.day >= from && p.day <= to && p.day > due(y)).map((p) => p.p)), of = (month: string) => fyOf(`${month}-01`);
  return Math.round(sum(months.filter((m) => `${m.month}-31` < from && m.own).map((m) => (late(m.paid, of(m.month)) * m.own) / (m.staff + m.own))) + (begin < from && begin > fyStart(fyOf(begin)) ? late(first, fyOf(begin)) : 0));
}

/* ---------------- small suppliers ---------------- */

export type MsmeMark = { kind: "micro" | "small" | "medium" | ""; no: string; /** buys and sells: whether the rule holds for a trader is not settled */ trader: boolean; /** days of credit in writing */ days: number };
export const cleanMark = (d: Record<string, unknown> | undefined): MsmeMark => ({ kind: (["micro", "small", "medium"] as const).find((k) => k === d?.msme) ?? "", no: String(d?.udyam ?? "").replace(/[^A-Za-z0-9-]/g, "").toUpperCase().slice(0, 25), trader: d?.trader === true, days: Math.max(0, Math.min(365, Math.round(Number(d?.days)) || 0)) });
/** The marks of all suppliers by the name they go under today; when somebody was kept under an older one too, the newer counts. */
export function marksOf(b: Books, parties: { side: string; key: string; data: Record<string, unknown> }[]): Map<string, MsmeMark> {
  const rows = parties.filter((p) => p.side === "s").map((p) => ({ p, now: b.now.s(p.key) })); return new Map([...rows.filter((r) => r.now !== r.p.key), ...rows.filter((r) => r.now === r.p.key)].map((r) => [r.now, cleanMark(r.p.data)]));
}
export const isSmall = (m: MsmeMark | undefined) => m?.kind === "micro" || m?.kind === "small";
/** Days the law gives to pay this supplier. */
export const msmeDays = (m: Pick<MsmeMark, "days">) => (m.days > 0 ? Math.min(m.days, MSME_DAYS.most) : MSME_DAYS.none);
export type SmallDue = { party: string; name: Say; trader: boolean; no: string; day: string; /** last day to pay by law */ last: string; /** open on 31 March */ left: number; /** not paid by that day */ late: number; /** that day has not come yet */ open: boolean; /** of `late`, the part that is in this year's costs: nothing of a bill of an earlier year, which was added in its own */ cost: number; /** of what was not allowed, in this year or in the bill's own, paid up to the day asked for */ since: number; href: string };
/** The entry of a purchase or a voucher, from the address of its page. */
const entryOf = (href: string) => { const m = /\/(purchase\?open=|papers\/)([0-9a-f-]{36})$/i.exec(href); return m ? entryPage(`${m[1].startsWith("papers") ? "paper" : "purchase"}:${m[2]}`) : href; };
/** Bills of micro and small suppliers that were open on 31 March of the year. `now`: up to which day later payments are looked at. */
export function smallDues(b: Books, f: Pick<Facts, "bills" | "purchases" | "papers" | "jobs">, marks: Map<string, MsmeMark>, y: number, now: string): SmallDue[] {
  const small = new Map([...marks].filter(([, m]) => isSmall(m))); if (!small.size) return [];
  const mine = (e: Entry) => e.lines.some((l) => l.acc === "suppliers" && small.has(l.party ?? "")), slim: Books = { ...b, entries: b.entries.filter(mine), before: b.before.filter(mine) }, end = fyEnd(y), share = costShare(b, { from: b.setup.begin, to: end });
  const seen = new Map<string, Map<string, number>>(), at = (day: string) => { let m = seen.get(day); if (!m) { m = new Map(agesOf(slim, f, "suppliers", day).rows.flatMap((r) => r.docs.map((d): [string, number] => [`${r.party}|${d.href}|${d.no}|${d.day}`, d.left]))); seen.set(day, m); } return m; };
  return agesOf(slim, f, "suppliers", end).rows.filter((r) => small.has(r.party)).flatMap((r) => r.docs.map((d): SmallDue => {
    const m = small.get(r.party) as MsmeMark, key = `${r.party}|${d.href}|${d.no}|${d.day}`, last = addDays(d.day, msmeDays(m)), open = last > now, still = last <= end ? d.left : Math.min(d.left, at(last < now ? last : now).get(key) ?? 0), part = share.get(r.party) ?? 1, off = Math.round(still * part), left = Math.min(still, at(now).get(key) ?? 0);
    return { party: r.party, name: r.name, trader: m.trader, no: d.no, day: d.day, last, left: d.left, late: still, open, cost: fyOf(d.day) < y ? 0 : off, since: off - Math.round(left * part), href: entryOf(d.href) };
  }));
}

/* ---------------- expenses without TDS ---------------- */

export type NoTds = { id: string; day: string; who: string; pan: string; what: Say; /** the expense */ p: number; /** 30 % of it */ off: number; /** not kept back; kept back and in no challan yet; paid in, but after the return's last day */ why: "cut" | "paid" | "late"; tax: number; href: string };
const part = (p: number) => Math.round((p * NO_TDS_BP) / 10_000), challanDays = (t: TdsBook) => new Map(t.challans.map((c) => [c.id, c.day])), ofCosts = (c: Cut) => c.form !== "143" && c.tax > 0 && c.kind !== "property";
/** From the TDS page: payments whose tax was not kept back, and tax kept back that was not paid in by the return's last day (`due`). Only for payments from 1 April 2026. */
export function noTdsOf(t: TdsBook, y: number, due = "9999-12-31"): NoTds[] {
  if (fyEnd(y) < TDS_FROM) return []; const paidOn = challanDays(t), ids = new Set(t.x.b.entries.map((e) => e.id)), href = (id: string) => (ids.has(id) ? entryPage(id) : "/poster/mobile/books/tds?tab=list");
  const open = yearBook(t, y).groups.filter((g) => !g.wait).flatMap((g) => g.items.filter((i) => i.open && i.on > 0 && i.tax > 0 && !i.id.startsWith("asset:")).map((i): NoTds => ({ id: i.id, day: i.day, who: g.name, pan: g.pan, what: kindName(g.kind), p: i.on, off: part(i.on), why: "cut", tax: i.tax, href: `/poster/mobile/books/tds?entry=${encodeURIComponent(i.id)}` })));
  const owed = t.cuts.filter((c) => ofCosts(c) && fyOf(c.day) === y && (!c.challan || (paidOn.get(c.challan) ?? "") > due)).map((c): NoTds => ({ id: c.id, day: c.day, who: c.name, pan: c.pan, what: kindName(c.kind), p: c.paise, off: part(c.paise), why: c.challan ? "late" : "paid", tax: c.tax, href: href(c.entry) }));
  return [...open, ...owed].sort((a, z) => (a.day < z.day ? -1 : 1));
}
/** The 30 % of earlier years that is a cost now: their TDS was paid in after the last day of the return (`due`), and in these days. */
export function noTdsBack(t: TdsBook, { from, to }: Span, due: (y: number) => string): number {
  const paidOn = challanDays(t), y0 = fyOf(t.x.b.setup.begin); return sum(t.cuts.filter((c) => { const day = paidOn.get(c.challan) ?? "", y = fyOf(c.day); return ofCosts(c) && c.day < from && y >= y0 && fyEnd(y) >= TDS_FROM && day >= from && day <= to && day > due(y); }).map((c) => part(c.paise)));
}
