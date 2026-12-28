// The books (lib/books.ts) as statements: profit and loss, balance sheet, and why the profit here is not the one of the profit report.
// Pure. Money in paise; every balance sheet adds up because the books do. Tested in books.test.mjs.
import { accOf, balancesOn, balOf, between, fyRangeOf, GROUPS, isFirm, isOwn, isPl, partyName, profitIn, putLine, shareOut, sideOf, stockLines, type Acc, type Bal, type Books, type Facts, type GroupKey, type Say } from "@/lib/books";
import { addDays, fyOf, fyStart } from "@/lib/books-assets";
import type { StockBook } from "@/lib/books-stock";
import { istDate } from "@/lib/jewellery-reports";
import { billInputOf, billTotals } from "@/lib/mobile";

/** One line of a statement. `acc` (and `party`) open its page. */
export type Row = Say & { p: number; acc?: string; party?: string; /** lines inside it */ sub?: Row[] };
const row = (a: Acc, p: number): Row => ({ en: a.en, hi: a.hi, p, acc: a.key });
const sum = (rows: Row[]) => rows.reduce((a, r) => a + r.p, 0);
const word = (en: string, hi: string, p: number, sub?: Row[]): Row => ({ en, hi, p, ...(sub?.length ? { sub } : {}) });

/* ---------------- profit and loss ---------------- */

export type ProfitLoss = {
  from: string; to: string;
  /** goods in the shop at both ends, at cost */ open: number; close: number;
  sales: Row[]; purchases: Row[]; direct: Row[]; /** sales + goods at the end − goods at the start − purchases − direct expenses */ gross: number;
  income: Row[]; costs: { g: GroupKey; rows: Row[]; p: number }[];
  /** before income tax */ net: number; tax: number; after: number;
};
/** A period inside one financial year. The first day is never before the books begin. */
export function profitLoss(b: Books, from0: string, to: string): ProfitLoss {
  const from = from0 < b.setup.begin ? b.setup.begin : from0, by = new Map<string, number>();
  for (const e of between(b, from, to)) for (const l of e.lines) if (isPl(accOf(b, l.acc).g)) by.set(l.acc, (by.get(l.acc) ?? 0) + l.p);
  const whole = from === fyStart(fyOf(from)) || from === b.setup.begin, open = whole ? balOf(balancesOn(b, from), "stock") : b.stockAt(addDays(from, -1)), close = b.stockAt(to);
  // Goods written straight into the stock account in the period (by hand) are part of what is there at the end, not a profit.
  const rows = (g: GroupKey, sign: number) => [...b.accs.values()].filter((a) => a.g === g && a.key !== "stock_change" && by.get(a.key)).map((a) => row(a, sign * (by.get(a.key) as number)));
  let moved = 0; for (const e of between(b, from, to)) for (const l of e.lines) if (l.acc === "stock") moved += l.p;
  const sales = rows("sales", -1), purchases = [...rows("purchases", 1), ...(moved ? [word("Goods entered by hand", "हाथ से चढ़ाया माल", moved)] : [])], direct = rows("direct", 1), income = rows("other_income", -1);
  const costs = (["staff", "expenses", "finance", "wear"] as GroupKey[]).map((g) => { const r = rows(g, 1).sort((x, y) => y.p - x.p); return { g, rows: r, p: sum(r) }; }).filter((x) => x.rows.length);
  const gross = sum(sales) + close - open - sum(purchases) - sum(direct), net = gross + sum(income) - costs.reduce((a, c) => a + c.p, 0), tax = sum(rows("tax", 1));
  return { from, to, open, close, sales, purchases, direct, gross, income, costs, net, tax, after: net - tax };
}

/* ---------------- balance sheet ---------------- */

export type Part = Say & { key: string; rows: Row[]; p: number };
export type Sheet = { day: string; from: string; /** what the business owes, and to whom it belongs */ owes: Part[]; /** what it has */ has: Part[]; total: number; /** always 0: the books balance */ diff: number; profit: number };
/** How everything stands in the evening of a day, the goods counted in and the year's profit still in its own accounts. */
export function standingOn(b: Books, day: string): Bal {
  const start = fyStart(fyOf(day)), out = balancesOn(b, start < b.setup.begin ? b.setup.begin : start);
  for (const e of between(b, start, day)) for (const l of e.lines) putLine(out, l);
  for (const l of stockLines(b, out, day)) putLine(out, l);
  return out;
}
/** A person's page can stand on either side: a customer who paid in advance is somebody the shop owes. */
export function split(b: Books, bal: Bal, key: string): { has: Row[]; owes: Row[] } {
  const has: Row[] = [], owes: Row[] = [];
  for (const [party, v] of bal.get(key) ?? []) { if (!v) continue; const r: Row = { en: partyName(b, key, party, false), hi: partyName(b, key, party, true), p: Math.abs(v), acc: key, party }; (v > 0 ? has : owes).push(r); }
  const big = (x: Row, y: Row) => y.p - x.p; return { has: has.sort(big), owes: owes.sort(big) };
}
/** Where the capital came from: what it was, what was put in, the profit, what was taken out. */
export function capitalRows(b: Books, day: string, profit: number): Row[] {
  const start = fyStart(fyOf(day)), from = start < b.setup.begin ? b.setup.begin : start, open = balancesOn(b, from), list = between(b, from, day);
  const moves = (key: string) => { let put = 0, took = 0, work = 0; for (const e of list) for (const l of e.lines) if (l.acc === key) { if (l.p > 0) took += l.p; else if (e.lines.some((x) => x.acc === "partner_salary" || x.acc === "partner_interest")) work -= l.p; else put -= l.p; } return { put, took, work }; };
  const four = (was: number, put: number, gain: number, took: number, work = 0): Row[] => [word("At the start", "शुरू में", was), word("Money put in", "जो पैसा लगाया", put), word("Salary and interest", "तनख़्वाह और ब्याज", work), word(gain < 0 ? "Loss of the year" : "Profit of the year", gain < 0 ? "इस साल का नुक़सान" : "इस साल का मुनाफ़ा", gain), word("Taken out", "जो निकाला", -took)].filter((r, i) => r.p || i === 0);
  if (isOwn(b.setup.entity)) {
    const m = moves("capital"), d = moves("drawings"), sub = four(-balOf(open, "capital") - balOf(open, "drawings"), m.put, profit, m.took + d.took - d.put); return [{ ...word("Owner's capital", "मालिक की पूँजी", sum(sub), sub), acc: "capital" }];
  }
  const out: Row[] = [], ps = b.partners.filter((p) => p.share > 0), parts = isFirm(b.setup.entity) && ps.length ? shareOut(profit, ps.map((p) => p.share)) : [];
  for (const p of b.partners) { const a = accOf(b, p.key), m = moves(p.key), i = ps.findIndex((x) => x.key === p.key), sub = four(-balOf(open, p.key), m.put, i < 0 ? 0 : parts[i] ?? 0, m.took, m.work); if (sum(sub) || sub.some((r) => r.p)) out.push({ en: a.en, hi: a.hi, p: sum(sub), sub, acc: p.key }); }
  const rest = parts.length ? 0 : profit;
  for (const k of ["capital", "share_capital", "premium", "reserves", "drawings"]) { const m = moves(k), was = -balOf(open, k), gain = k === "reserves" ? rest : 0; if (was || m.put || m.took || gain) { const a = accOf(b, k), sub = four(was, m.put, gain, m.took); out.push({ en: a.en, hi: a.hi, p: sum(sub), ...(k === "reserves" ? { sub } : {}), acc: k }); } }
  return out;
}
export function balanceSheet(b: Books, day: string): Sheet {
  const bal = standingOn(b, day), profit = profitIn(b, bal), owes: Part[] = [], has: Part[] = [];
  const part = (to: Part[], key: string, en: string, hi: string, rows: Row[]) => { const r = rows.filter((x) => x.p || x.sub?.length); if (r.length) to.push({ key, en, hi, rows: r, p: sum(r) }); };
  const one = (g: GroupKey) => [...b.accs.values()].filter((a) => a.g === g && !sideOf(a.key) && balOf(bal, a.key)).map((a) => ({ a, v: balOf(bal, a.key) }));
  const plus = (g: GroupKey) => one(g).filter((x) => x.v > 0).map((x) => row(x.a, x.v)), minus = (g: GroupKey) => one(g).filter((x) => x.v < 0).map((x) => row(x.a, -x.v));
  const cust = split(b, bal, "customers"), sup = split(b, bal, "suppliers"), pay = split(b, bal, "salary_pay"), adv = split(b, bal, "staff_adv"), gst = one("gst").reduce((a, x) => a + x.v, 0), gstRows = one("gst").map((x) => row(x.a, x.v)), sus = one("suspense");
  part(owes, "capital", "Capital", "पूँजी", capitalRows(b, day, profit));
  part(owes, "loans", "Loans taken", "लिए हुए loan", [...minus("loans"), ...one("bank").filter((x) => x.v < 0).map((x) => ({ ...row(x.a, -x.v), en: `${x.a.en} (overdrawn)`, hi: `${x.a.hi} (bank का उधार)` }))]);
  part(owes, "creditors", "Suppliers to pay", "सप्लायर को देना", sup.owes);
  part(owes, "advances", "Advance from customers", "ग्राहकों का advance", cust.owes);
  part(owes, "payables", "Other money to pay", "बाक़ी देना", [...(pay.owes.length ? [{ ...word("Salary to pay", "देने की salary", sum(pay.owes), pay.owes), acc: "salary_pay" }] : []), ...adv.owes, ...minus("payables"), ...minus("duties"), ...minus("provisions"), ...minus("other_assets"), ...minus("given"), ...minus("tax_assets"), ...minus("deposits"), ...minus("invest"), ...minus("fixed"), ...(gst < 0 ? [word("GST to pay", "देना है GST", -gst, gstRows.map((r) => ({ ...r, p: -r.p })))] : []), ...sus.filter((x) => x.v < 0).map((x) => row(x.a, -x.v))]);
  part(has, "fixed", "Machines, furniture, vehicles", "मशीन, furniture, गाड़ी", plus("fixed"));
  part(has, "invest", "Investments and deposits", "निवेश और deposit", [...plus("invest"), ...plus("deposits")]);
  part(has, "stock", "Stock of goods", "माल का stock", one("stock").map((x) => row(x.a, x.v)));
  part(has, "debtors", "Customers who owe", "ग्राहकों से लेना", cust.has);
  part(has, "cash", "Cash and bank", "नक़द और bank", [...one("cash").map((x) => row(x.a, x.v)), ...plus("bank")]);
  part(has, "other", "Other money to come", "बाक़ी आने वाला पैसा", [...(sup.has.length ? [{ ...word("Advance to suppliers", "सप्लायर को दिया advance", sum(sup.has), sup.has), acc: "suppliers" }] : []), ...(adv.has.length ? [{ ...word("Advance to staff", "Staff को advance", sum(adv.has), adv.has), acc: "staff_adv" }] : []), ...pay.has, ...plus("given"), ...plus("other_assets"), ...plus("tax_assets"), ...plus("payables"), ...plus("duties"), ...plus("provisions"), ...plus("loans"), ...(gst > 0 ? [word("GST credit left", "बचा हुआ GST credit", gst, gstRows)] : []), ...sus.filter((x) => x.v > 0).map((x) => row(x.a, x.v))]);
  const total = has.reduce((a, x) => a + x.p, 0);
  return { day, from: fyRangeOf(b, day).from, owes, has, total, diff: total - owes.reduce((a, x) => a + x.p, 0), profit };
}

/* ---------------- why this profit is not the one of the profit report ---------------- */

export type Why = Say & { key: string; p: number };
/** The profit report (lib/mobile-reports.ts) counts each bill's own cost and what was written in Expenses. The books also know the goods
 *  bought and left, the salary by its month, and everything that is not on a bill. The lines add up to the difference, to the paisa. */
export function explainProfit(b: Books, f: Pick<Facts, "bills" | "expenses" | "stateCode">, stock: Pick<StockBook, "net">, from0: string, to: string): { report: number; books: number; lines: Why[] } {
  const pl = profitLoss(b, from0, to), from = pl.from, inside = (d: string) => d >= from && d <= to, lines: Why[] = [];
  let taxable = 0, cost = 0, net = 0;
  for (const x of f.bills) {
    const day = istDate(x.created_at); if (x.status === "cancelled" || (x.kind !== "sale" && x.kind !== "return") || !inside(day)) continue;
    const s = x.kind === "return" ? -1 : 1, t = billTotals(billInputOf(x), { gstOn: x.gst_on, stateCode: f.stateCode }); taxable += s * t.taxable; cost += s * t.cost;
    for (const l of x.lines ?? []) net += s * (l.itemId ? stock.net(l, day) : l.qty * (l.cost || 0));
  }
  const spent = f.expenses.filter((e) => inside(e.day)).reduce((a, e) => a + e.amount_paise, 0), list = between(b, from, to);
  const of = (src: string[], pick: (acc: string) => boolean) => { let t = 0; for (const e of list) if (src.includes(e.src)) for (const l of e.lines) if (pick(l.acc)) t += l.p; return t; };
  const why = (key: string, en: string, hi: string, p: number) => { if (p) lines.push({ key, en, hi, p }); };
  const goods = of(["purchase", "debit"], (a) => accOf(b, a).g === "purchases"), pay = of(["salary"], (a) => a === "salary"), written = of(["expense"], (a) => isPl(accOf(b, a).g));
  const other = list.reduce((t, e) => (e.src === "expense" && !isPl(accOf(b, e.lines[0].acc).g) ? t + e.lines[0].p : t), 0);
  why("gst", "GST inside the costs typed on purchases: it comes back as credit, so it is not a cost", "ख़रीद की क़ीमत के अंदर का GST: वह credit में वापस मिलता है, इसलिए ख़र्च नहीं है", cost - net);
  why("stock", "Goods: what was bought and what is left in the shop, against the cost written on the bills", "माल: जो ख़रीदा और जो दुकान में बचा, बिलों पर लिखी लागत के सामने", net - (pl.open + goods - pl.close));
  why("salary", "Salary counts in the month it was earned; the report counts it on the day it was paid", "Salary उस महीने में गिनी जिसकी वह है; report उसे देने के दिन गिनती है", spent - other - written - pay);
  why("other", "Written in Expenses, but not an expense of the business (the owner's own, a machine, a deposit)", "Expenses में लिखा, पर कारोबार का ख़र्च नहीं (मालिक का अपना, मशीन, deposit)", other);
  why("points", "Points that customers used are a discount", "ग्राहकों ने जो points इस्तेमाल किए, वे छूट हैं", -of(["points"], (a) => a === "discount"));
  why("round", "Rounding of bills to whole rupees", "बिल को पूरे रुपये में करने का फ़र्क़", -of(["bill", "return"], (a) => a === "round_off"));
  const known = new Set(["bill", "return", "points", "purchase", "debit", "expense", "salary"]), rest = new Map<string, number>();
  for (const e of list) if (!known.has(e.src)) for (const l of e.lines) { const g = accOf(b, l.acc).g; if (isPl(g) && g !== "tax") rest.set(l.acc, (rest.get(l.acc) ?? 0) - l.p); else if (l.acc === "stock") rest.set("purchases", (rest.get("purchases") ?? 0) - l.p); }
  for (const [k, p] of rest) { const a = accOf(b, k); why(`acc:${k}`, `${a.en}: not in the profit report`, `${a.hi}: profit report में नहीं है`, p); }
  return { report: taxable - cost - spent, books: pl.net, lines };
}
export const groupWord = (g: GroupKey): Say => GROUPS[g];
