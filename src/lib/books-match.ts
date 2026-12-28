// What does not agree, before the year is closed (docs/ca-books.md): the books against the GST page and the suppliers' own statement (2B),
// against the bank's statement, against the TDS that others and the shop itself kept back, and against what the year-end sheets still ask
// for. Every line opens the page where it is put right. Pure. Money in paise. Tested in books-year.test.mjs.
import { accOf, between, entryPage, gstRowsOf, partyName, type Books, type Entry, type Say } from "@/lib/books";
import { daysIn, fyEnd, fyName } from "@/lib/books-assets";
import { reconcile } from "@/lib/books-bank";
import { banksOf, type BankTop, type KeptLine } from "@/lib/books-bank-view";
import { NEW_ACT, TAX_FROM, TDS_FROM } from "@/lib/books-law";
import { daySay, spanSay, type Column, type Report, type ReportRow } from "@/lib/books-report";
import { yearPage, type YearFacts } from "@/lib/books-year-facts";
import { build3b, gstSums, matchMonth, noTax, okGstin, taxOf, type Basis, type BookRow, type Heads, type MatchRow, type TwoBDoc } from "@/lib/gst";
import type { BillRow } from "@/lib/mobile";

const w = (en: string, hi: string): Say => ({ en, hi }), sum = (xs: number[]) => xs.reduce((a, p) => a + p, 0), rs = (p: number) => `₹${Math.round(Math.abs(p) / 100).toLocaleString("en-IN")}`;
const col = (en: string, hi: string, k: Column["k"], width: number): Column => ({ en, hi, k, w: width }), money = (en: string, hi: string) => col(en, hi, "money", 15), text = (en: string, hi: string, width = 28) => col(en, hi, "text", width);
export const GROUPS_OF = ["gst", "bank", "tds", "books"] as const;
export type GapGroup = (typeof GROUPS_OF)[number];
export type Gap = { id: string; g: GapGroup; say: Say; sub: Say | null; p: number | null; href: string };
export type Matched = { gaps: Gap[]; /** by group: what was compared and agrees */ fine: { g: GapGroup; say: Say }[]; tables: Partial<Record<GapGroup, Report[]>> };
/** What is kept of a month on the GST page. */
export type GstRow = { month: string; docs: TwoBDoc[] | null; opening: Heads; basis: Basis };
export type MatchIn = { v: YearFacts; /** "off": the GST page is not switched on */ gst: GstRow[] | "off" | null; /** months whose GSTR-3B is given */ filed: string[] | null; bank: KeptLine[] | "off" | null; /** things to put right on the overview and on the TDS page */ fix: number; tds: number };

/* ---------------- GST ---------------- */

/** Differences below a rupee are rounding. */
const FREE = 100, off = (a: number, b: number) => Math.abs(a - b) >= FREE;
/** Why the credit of the books is not the one of the return: in no file, in a later month's, of another month, the amounts differ, not to be had. */
export const WHYS = ["none", "later", "other", "amount", "noitc"] as const;
export type Why = (typeof WHYS)[number];
export type GstMonthRow = { month: string; sales: [number, number]; tax: [number, number]; credit: [number, number]; /** books less return, by reason; what is left over is "rest" */ why: Record<Why, number>; rest: number; file: boolean; filed: boolean; match: MatchRow[] | null };
const monthsIn = (from: string, to: string): string[] => { const out: string[] = []; for (let y = Number(from.slice(0, 4)), m = Number(from.slice(5, 7)); ;) { const k = `${y}-${String(m).padStart(2, "0")}`; if (k > to.slice(0, 7)) return out; out.push(k); m += 1; if (m > 12) { m = 1; y += 1; } } };
const PAPERS = new Set<Entry["src"]>(["bill", "return", "purchase", "debit"]);
/** Credit of a purchase in the books. Reverse charge stands in books and return alike and is left out here. */
const bookCredit = (r: BookRow | undefined): number => { const g = r?.gst; if (!r || !g || g.kind !== "tax" || g.rcm || !okGstin(r.gstin)) return 0; const s = gstSums(g); return (r.kind === "debit" ? -1 : 1) * (taxOf(s) - taxOf(s.blocked)); };
const fileCredit = (r: MatchRow): number => { const d = r.doc; if (!d || d.amend || d.rcm || !d.itc || r.state === "only2b") return 0; return (d.kind === "credit" ? -1 : 1) * (taxOf(d) - (r.book?.gst ? taxOf(gstSums(r.book.gst).blocked) : 0)); };
function whyOf(month: string, match: MatchRow[]): Record<Why, number> {
  const out: Record<Why, number> = { none: 0, later: 0, other: 0, amount: 0, noitc: 0 };
  for (const r of match) {
    const mine = r.book?.day.slice(0, 7) === month && !r.notes.includes("older"), off = (mine ? bookCredit(r.book) : 0) - fileCredit(r); if (!off) continue;
    out[r.state === "onlybook" ? (r.where ? "later" : "none") : !mine ? "other" : r.doc && !r.doc.itc ? "noitc" : "amount"] += off;
  }
  return out;
}
/** Each month by the books and by the return as the GST page makes it. */
export function gstMonths(v: YearFacts, kept: GstRow[], filed: string[]): GstMonthRow[] {
  const { b, facts: f } = v.x, rows = gstRowsOf(f.purchases, f.papers), files = kept.filter((m) => m.docs).map((m) => ({ month: m.month, docs: m.docs as TwoBDoc[] })), list = between(b, v.from, v.to), by = new Map<string, Entry[]>(), /** a bill without GST stands on the GST page with its rounded sum */ whole = new Set(f.bills.filter((x) => !x.gst_on).map((x) => `bill:${x.id}`)); for (const e of list) { const k = e.day.slice(0, 7), had = by.get(k); if (had) had.push(e); else by.set(k, [e]); }
  return monthsIn(v.from, v.to).map((month): GstMonthRow => {
    const row = kept.find((m) => m.month === month), match = row?.docs ? matchMonth(month, files, rows) : null, r = build3b({ month, bills: f.bills as BillRow[], books: rows, file: match, basis: row?.basis ?? "2b", stateCode: v.ms.stateCode, opening: row?.opening ?? noTax() });
    let sales = 0, tax = 0, credit = 0; for (const e of by.get(month) ?? []) if (PAPERS.has(e.src)) for (const l of e.lines) { if (accOf(b, l.acc).g === "sales" || (l.acc === "round_off" && whole.has(e.id))) sales -= l.p; else if (l.acc.startsWith("out_")) tax -= l.p; else if (l.acc.startsWith("in_")) credit += l.p; }
    const net = taxOf(r.credit.net), why = whyOf(month, r.basis === "2b" && match ? match : []); return { month, sales: [sales, r.sales.tax.taxable + r.sales.nil + r.sales.off.value], tax: [tax, taxOf(r.sales.tax)], credit: [credit, net], why, rest: credit - net - sum(Object.values(why)), file: !!match, filed: filed.includes(month), match };
  });
}
/** Entries by hand that change what is owed for GST. One that only sets credit against tax changes nothing. */
const handGst = (b: Books, from: string, to: string) => between(b, from, to).filter((e) => !PAPERS.has(e.src)).map((e) => ({ e, p: sum(e.lines.filter((l) => /^(in|out|rcm)_/.test(l.acc)).map((l) => l.p)) })).filter((r) => r.p);
const names = (ms: GstMonthRow[]): Say => { const say = (m: GstMonthRow) => daySay(`${m.month}-01`), x = ms.slice(0, 3).map(say), more = ms.length > 3 ? ms.length - 3 : 0, cut = (s: string) => s.replace(/^1 /, ""); return w(`${x.map((s) => cut(s.en)).join(", ")}${more ? ` and ${more} more` : ""}`, `${x.map((s) => cut(s.hi)).join(", ")}${more ? ` और ${more}` : ""}`); };
const gstPage = (m: string, tab = "") => `/poster/mobile/gst?m=${m}${tab ? `&tab=${tab}` : ""}`;
type Side = { rows: { r: MatchRow; month: string }[]; tax: number };
const docTax = (r: MatchRow) => (r.doc ? (r.doc.kind === "credit" ? -1 : 1) * taxOf(r.doc) : 0);
/** Purchases with GST that are in no 2B file, bills in the file that are not among the purchases, and those with another amount. */
function twoSides(ms: GstMonthRow[]): { mine: Side; theirs: Side; diff: Side } {
  const of = (ok: (r: MatchRow) => boolean, tax: (r: MatchRow) => number): Side => { const rows = ms.flatMap((m) => (m.match ?? []).filter((r) => ok(r) && tax(r)).map((r) => ({ r, month: m.month }))); return { rows, tax: sum(rows.map((x) => tax(x.r))) }; };
  return { mine: of((r) => r.state === "onlybook" && !r.where && !r.notes.includes("older"), (r) => bookCredit(r.book)), theirs: of((r) => r.state === "only2b" && !r.doc?.amend, docTax), diff: of((r) => r.state === "diff", (r) => bookCredit(r.book) - docTax(r)) };
}
function gstPart(v: YearFacts, x: MatchIn): Pick<Matched, "gaps" | "fine"> & { tables: Report[] } {
  if (!v.ms.gstin) return { gaps: [], fine: [], tables: [] }; if (x.gst === "off" || x.gst === null) return { gaps: [{ id: "gstoff", g: "gst", say: x.gst === "off" ? w("The GST page is not switched on yet", "GST वाला page अभी चालू नहीं है") : w("The GST months could not be read", "GST के महीने पढ़े नहीं जा सके"), sub: null, p: null, href: "/poster/mobile/gst" }], fine: [], tables: [] };
  const ms = gstMonths(v, x.gst, x.filed ?? []), gaps: Gap[] = [], over = ms.filter((m) => m.month < v.today.slice(0, 7)), put = (id: string, en: string, hi: string, p: number | null, href: string, sub: Say | null) => gaps.push({ id, g: "gst", say: w(en, hi), sub, p, href });
  for (const [k, en, hi] of [["sales", "Sales in the books and on the GST page", "किताबों और GST page की बिक्री"], ["tax", "GST on sales in the books and on the GST page", "किताबों और GST page का बिक्री वाला GST"], ["credit", "GST credit in the books and in the return", "किताबों और return का GST credit"]] as const) { const gap = (m: GstMonthRow) => (k === "credit" ? m.rest : m[k][0] - m[k][1]), bad = ms.filter((m) => off(gap(m), 0)); if (bad.length) put(k, `${en}: ${bad.length === 1 ? "one month" : `${bad.length} months`} with a difference`, `${hi}: ${bad.length} महीने में फ़र्क़`, sum(bad.map(gap)), gstPage(bad[0].month), names(bad)); }
  const s = twoSides(ms); if (s.mine.rows.length) put("mine", `${s.mine.rows.length === 1 ? "One purchase" : `${s.mine.rows.length} purchases`} with GST not in the suppliers' statement (2B)`, `${s.mine.rows.length} ख़रीद का GST सप्लायर के statement (2B) में नहीं`, s.mine.tax, yearPage(v.y, "match", "mine"), w("The credit is at risk until the supplier has given the bill in.", "जब तक सप्लायर bill नहीं भरता, credit पर ख़तरा है।"));
  if (s.theirs.rows.length) put("theirs", `${s.theirs.rows.length === 1 ? "One bill" : `${s.theirs.rows.length} bills`} in the 2B not among your purchases`, `2B के ${s.theirs.rows.length} bill आपकी ख़रीद में नहीं`, s.theirs.tax, yearPage(v.y, "match", "theirs"), w("Bought and not entered, or not yours.", "ख़रीदा पर लिखा नहीं, या आपका नहीं है।"));
  if (s.diff.rows.length) put("differ", `${s.diff.rows.length === 1 ? "One purchase has" : `${s.diff.rows.length} purchases have`} another amount in the 2B`, `${s.diff.rows.length} ख़रीद की रक़म 2B में अलग है`, s.diff.tax, gstPage(s.diff.rows[0].month, "match"), null);
  const none = over.filter((m) => !m.file), open = x.filed ? over.filter((m) => !m.filed) : []; if (none.length) put("no2b", `No 2B file added for ${none.length === 1 ? "one month" : `${none.length} months`}`, `${none.length} महीने की 2B file नहीं डाली`, null, gstPage(none[0].month, "match"), names(none));
  if (open.length) put("unfiled", `GSTR-3B not marked as given for ${open.length === 1 ? "one month" : `${open.length} months`}`, `${open.length} महीने की GSTR-3B दी हुई नहीं लिखी`, null, gstPage(open[0].month, "return"), names(open));
  const hand = handGst(v.x.b, v.from, v.to); if (hand.length) put("hand", `${hand.length === 1 ? "One entry" : `${hand.length} entries`} by hand on the GST accounts`, `GST के खातों पर हाथ से ${hand.length} entry`, sum(hand.map((h) => h.p)), hand[0].e.href, w("They stand in the books, not in the return.", "ये किताबों में हैं, return में नहीं।"));
  const same = !gaps.some((g) => ["sales", "tax", "credit"].includes(g.id)); return { gaps, fine: same && ms.length ? [{ g: "gst", say: w(`Sales, GST and credit are the same in the books and on the GST page in ${ms.length === 1 ? "the one month" : `all ${ms.length} months`}.`, `सभी ${ms.length} महीनों में बिक्री, GST और credit किताबों और GST page पर एक जैसे हैं।`) }] : [], tables: gstTables(v, ms, s) };
}
function gstTables(v: YearFacts, ms: GstMonthRow[], s: ReturnType<typeof twoSides>): Report[] {
  const sub = spanSay(v.from, v.to), F = ["sales", "tax", "credit"] as const, cut = (m: string): Say => { const d = daySay(`${m}-01`); return w(d.en.slice(2), d.hi.slice(2)); };
  const whys = WHYS.map((k) => ({ k, p: sum(ms.map((m) => m.why[k])) })).filter((r) => r.p), rest = sum(ms.map((m) => m.rest)), credit: Report[] = whys.length || rest ? [{ key: "itc", title: w("GST credit: from the books to the returns", "GST credit: किताबों से return तक"), sub, cols: [text("", "", 70), money("GST", "GST")], rows: [{ c: [w("Credit in the books", "किताबों में credit"), sum(ms.map((m) => m.credit[0]))], s: "sum" }, ...whys.map((r): ReportRow => ({ c: [WHY_SAY[r.k], -r.p], in: 1 })), ...(rest ? [{ c: [w("Not explained", "वजह पता नहीं"), -rest], in: 1 } as ReportRow] : []), { c: [w("Credit in the returns, by the GST page", "Return में credit, GST page से"), sum(ms.map((m) => m.credit[1]))], s: "total" }], notes: [] }] : [];
  const months: Report = { key: "gstmonths", title: w("GST month by month: books and return", "GST महीने के हिसाब से: किताबें और return"), sub, cols: [text("Month", "महीना", 20), money("Sales, books", "बिक्री, किताबें"), money("Sales, GST page", "बिक्री, GST page"), money("GST on sales, books", "बिक्री का GST, किताबें"), money("GST on sales, GST page", "बिक्री का GST, GST page"), money("Credit, books", "Credit, किताबें"), money("Credit, return", "Credit, return"), text("2B file", "2B file", 9), text("GSTR-3B", "GSTR-3B", 15)],
    rows: [...ms.map((m): ReportRow => ({ c: [cut(m.month), ...F.flatMap((k) => m[k]), m.file ? w("added", "है") : w("no", "नहीं"), m.filed ? w("given", "दी") : w("not marked", "नहीं लिखा")], href: gstPage(m.month) })), { c: [w("Total", "कुल"), ...F.flatMap((k) => [sum(ms.map((m) => m[k][0])), sum(ms.map((m) => m[k][1]))]), null, null], s: "total" }], notes: [w("Credit in the return follows the 2B file when one was added and chosen on the GST page, else the purchases.", "Return का credit 2B file से है जब वह डाली और GST page पर चुनी हो, नहीं तो ख़रीद से।")] };
  const list = (key: string, title: Say, rows: ReportRow[]): Report[] => (rows.length ? [{ key, title, sub, cols: [text("Month", "महीना", 16), text("Supplier", "सप्लायर", 30), text("GSTIN", "GSTIN", 18), text("Bill", "Bill", 18), col("Day", "तारीख़", "day", 13), money("GST", "GST")], rows, notes: [] }] : []);
  return [months, ...credit, ...list("mine", w("Purchases with GST that are not in the 2B", "ख़रीद जिनका GST 2B में नहीं"), s.mine.rows.map(({ r, month }) => ({ c: [cut(month), r.book?.name ?? "", r.book?.gstin ?? "", r.book?.no ?? "", r.book?.day ?? null, bookCredit(r.book)], href: r.book ? entryPage(`${r.book.kind === "purchase" ? "purchase" : "paper"}:${r.book.id}`) : gstPage(month, "match") }))), ...list("theirs", w("Bills in the 2B that are not among the purchases", "2B के bill जो ख़रीद में नहीं"), s.theirs.rows.map(({ r, month }) => ({ c: [cut(month), r.doc?.name ?? "", r.doc?.gstin ?? "", r.doc?.no ?? "", r.doc?.day ?? null, docTax(r)], href: gstPage(month, "match") })))];
}

const WHY_SAY: Record<Why, Say> = { none: w("Purchases that are in no 2B file", "ख़रीद जो किसी 2B में नहीं"), later: w("In the file of another month", "दूसरे महीने की file में मिली"), other: w("Bills of another month, in this month's file", "दूसरे महीने के bill, इस महीने की file में"), amount: w("The amount differs, or the purchase has no GST written here", "रक़म अलग है, या ख़रीद में GST नहीं लिखा"), noitc: w("Not to be had by the 2B (ITC not available)", "2B के मुताबिक़ नहीं मिलेगा (ITC not available)") };

/* ---------------- bank ---------------- */

const bankPage = (acc: string, tab = "") => `/poster/mobile/books/bank?acc=${acc}${tab ? `&tab=${tab}` : ""}`;
function bankPart(v: YearFacts, x: MatchIn): Pick<Matched, "gaps" | "fine"> & { tables: Report[] } {
  const { b, head } = v.x; if (x.bank === "off" || x.bank === null) return { gaps: [{ id: "bankoff", g: "bank", say: w("The bank's lines could not be read", "Bank की लाइनें पढ़ी नहीं जा सकीं"), sub: null, p: null, href: "/poster/mobile/books/bank" }], fine: [], tables: [] };
  const lines = x.bank.filter((l) => l.day <= v.to), tops = banksOf(b, head.accounts, lines), gaps: Gap[] = [], fine: Matched["fine"] = [], rows: ReportRow[] = [];
  for (const t of tops) { const r = bankGaps(v, lines, t); gaps.push(...r.gaps); if (r.row) rows.push(r.row); if (!r.gaps.length) fine.push({ g: "bank", say: w(`${t.name}: the books and the statement agree on ${daySay(t.day).en}.`, `${t.name}: ${daySay(t.day).hi} को किताबें और statement एक जैसे हैं।`) }); }
  return { gaps, fine, tables: rows.length ? [{ key: "banks", title: w("Banks: statement and books", "Bank: statement और किताबें"), sub: spanSay(v.from, v.to), cols: [text("Bank", "Bank", 26), col("Statement until", "Statement कब तक", "day", 14), money("Balance on the statement", "Statement का balance"), money("Balance in the books", "किताबों का balance"), money("In the books, not at the bank yet", "किताबों में, bank में अभी नहीं"), money("At the bank, not in the books", "Bank में, किताबों में नहीं")], rows, notes: [] }] : [] };
}
function bankGaps(v: YearFacts, lines: KeptLine[], t: BankTop): { gaps: Gap[]; row: ReportRow | null } {
  const { b } = v.x, gaps: Gap[] = [], put = (id: string, en: string, hi: string, p: number | null, tab: string, sub: Say | null = null) => gaps.push({ id: `${id}:${t.id}`, g: "bank", say: w(`${t.name}: ${en}`, `${t.name}: ${hi}`), sub, p, href: bankPage(t.id, tab) }); if (!t.lines) { const used = between(b, v.from, v.to).some((e) => e.lines.some((l) => l.acc === `bank:${t.id}`)); if (used) put("nofile", "no statement added yet", "अभी कोई statement नहीं डाला", null, "files"); return { gaps, row: null }; }
  const r = reconcile(b, t.id, lines, t.day), late = daysIn(t.day, v.to) - 1; if (t.open) put("open", `${t.open === 1 ? "one line" : `${t.open} lines`} of the statement not sorted`, `statement की ${t.open} लाइन अभी नहीं छाँटी`, null, "open"); if (!r) return { gaps, row: null };
  if (late > (v.over ? 0 : 35)) put("until", `the statement ends on ${daySay(t.day).en}`, `statement ${daySay(t.day).hi} तक का है`, null, "files"); if (r.holes.length) put("holes", `days are missing inside the statement`, `statement के बीच में दिन छूटे हैं`, null, "check");
  const wait = r.waiting.filter((m) => daysIn(m.day, t.day) > 90); if (wait.length) put("old", `${wait.length === 1 ? "one payment is" : `${wait.length} payments are`} in the books for more than 90 days and not at the bank`, `${wait.length} payment 90 दिन से ज़्यादा से किताबों में हैं, bank में नहीं`, sum(wait.map((m) => m.p)), "check", w("A cheque that was never cashed, or written twice.", "Cheque जो भुनाया नहीं गया, या दो बार लिखा।"));
  if (r.start && !r.missing.length) put("start", "the balance on the first day is not the bank's", "पहले दिन का balance bank जैसा नहीं", r.start, "check"); return { gaps, row: { c: [t.name, t.day, r.bank, r.books, sum(r.waiting.map((m) => m.p)), sum(lines.filter((l) => r.missing.includes(l.id)).map((l) => l.paise))], href: bankPage(t.id, "check") } };
}

/* ---------------- TDS ---------------- */

function tdsPart(v: YearFacts, x: MatchIn): Pick<Matched, "gaps" | "fine"> & { tables: Report[] } {
  const { b } = v.x, by = new Map<string, { name: string; p: number; n: number }>(), gaps: Gap[] = [], fine: Matched["fine"] = []; let mine = 0; const form = v.y >= NEW_ACT ? "Form 168" : "Form 26AS";
  for (const e of between(b, v.from, v.to)) for (const l of e.lines) if (l.acc === "tds_rec" && l.p) { const c = e.lines.find((k) => k.acc === "customers" && k.party), key = c?.party ?? e.who, had = by.get(key) ?? { name: c?.party ? partyName(b, "customers", c.party, false) : e.who, p: 0, n: 0 }; had.p += l.p; had.n += 1; mine += l.p; by.set(key, had); }
  const typed = v.t.form168, put = (id: string, en: string, hi: string, p: number | null, href: string, sub: Say | null = null) => gaps.push({ id, g: "tds", say: w(en, hi), sub, p, href });
  if (typed === null) { if (mine) put("f168", `TDS kept back by others: nobody has compared it with ${form} yet`, `दूसरों का काटा TDS: ${form} से अभी मिलाया नहीं`, mine, yearPage(v.y, "ask"), w("Its total is typed under Details.", "उसका जोड़ \"ब्योरा\" में लिखें।")); }
  else if (off(typed, mine + v.t.cut)) put("f168", `TDS kept back by others: ${form} and the books differ`, `दूसरों का काटा TDS: ${form} और किताबों में फ़र्क़`, mine + v.t.cut - typed, yearPage(v.y, "match", "got"), w(`Books and Details ${rs(mine + v.t.cut)}, ${form} ${rs(typed)}.`, `किताबें और ब्योरा ${rs(mine + v.t.cut)}, ${form} ${rs(typed)}।`)); else fine.push({ g: "tds", say: w(`TDS kept back by others is the same as in ${form}.`, `दूसरों का काटा TDS ${form} जैसा ही है।`) });
  if (x.tds && fyEnd(v.y) >= TDS_FROM) put("todo", `${x.tds === 1 ? "One thing waits" : `${x.tds} things wait`} on the TDS page`, `TDS page पर ${x.tds} काम बाक़ी`, null, "/poster/mobile/books/tds");
  const rows = [...by.values()].filter((r) => r.p).sort((p, q) => q.p - p.p).map((r): ReportRow => ({ c: [r.name || w("no name", "बिना नाम"), r.n, r.p] })); return { gaps, fine, tables: rows.length ? [{ key: "got", title: w("TDS and TCS that others kept back, by the books", "दूसरों का काटा TDS और TCS, किताबों से"), sub: spanSay(v.from, v.to), cols: [text("Who", "किसने", 40), col("Entries", "कितनी बार", "num", 10), money("TDS", "TDS")], rows: [...rows, { c: [w("Total", "कुल"), null, mine], s: "total" }], notes: [w(`Compare name by name with ${form} on the income tax portal.`, `Income tax portal के ${form} से नाम-नाम मिलाएँ।`)] }] : [] };
}

/* ---------------- the books themselves ---------------- */

/** The value somebody typed for the goods counted on 31 March; not the app's own one that a lock kept. */
export const typedStock = (x: YearFacts["x"], y: number): number | null => { const r = x.head.years.find((v) => v.year === y); return r?.data.kept === true ? null : r?.stock_paise ?? null; };
function booksPart(v: YearFacts, x: MatchIn): Pick<Matched, "gaps" | "fine"> {
  const gaps: Gap[] = [], put = (id: string, en: string, hi: string, p: number | null, href: string, sub: Say | null = null) => gaps.push({ id, g: "books", say: w(en, hi), sub, p, href }), ask = yearPage(v.y, "ask");
  if (x.fix) put("fix", `${x.fix === 1 ? "One thing" : `${x.fix} things`} on the overview to be put right`, `पहले page पर ${x.fix} बातें ठीक करनी हैं`, null, "/poster/mobile/books"); v.final.open.forEach((s, i) => put(`open${i}`, s.en, s.hi, null, `/poster/mobile/books/reports?r=bs&y=${v.y}`));
  if (v.part && !v.t.early && v.t.expect === null) put("early", `The books began on ${daySay(v.from).en}: the profit from 1 April until then is not known`, `किताबें ${daySay(v.from).hi} से शुरू हैं: 1 अप्रैल से तब तक का मुनाफ़ा पता नहीं`, null, ask, w("Type it under Details; without it the income tax is too low.", "\"ब्योरा\" में लिखें; उसके बिना income tax कम दिखेगा।"));
  const guess = v.income.blocks.filter((k) => k.from === "guess"); if (guess.length) put("blocks", "Machines, vehicles: their value by the last return is not typed", "मशीन, गाड़ी: पिछली return वाली क़ीमत नहीं लिखी", sum(guess.map((k) => k.open)), ask, w("The app worked it out from the price and the day.", "App ने दाम और तारीख़ से निकाली है।"));
  if (v.over && typedStock(v.x, v.y) === null) put("stock", "The goods on 31 March were not counted", "31 मार्च का माल गिना नहीं गया", v.final.gross.close, `/poster/mobile/books/reports?r=stock&y=${v.y}`, w("The app's own figure stands in the accounts.", "हिसाब में app का निकाला आँकड़ा है।"));
  return { gaps, fine: gaps.length ? [] : [{ g: "books", say: w("Nothing is open in the books.", "किताबों में कुछ बाक़ी नहीं है।") }] };
}

/** Of a year whose income tax is not worked out here nothing is asked for that is typed for it under Details: that page has only the years after it. */
export function matchOf(x: MatchIn): Matched {
  const { v } = x, ask = yearPage(v.y, "ask"), parts = [["gst", gstPart(v, x)], ["bank", bankPart(v, x)], ["tds", tdsPart(v, x)], ["books", { ...booksPart(v, x), tables: [] as Report[] }]] as const; return { gaps: parts.flatMap(([, p]) => p.gaps).filter((g) => v.y >= TAX_FROM || g.href !== ask), fine: parts.flatMap(([, p]) => p.fine), tables: Object.fromEntries(parts.filter(([, p]) => p.tables.length).map(([g, p]) => [g, p.tables])) };
}
export const GROUP_SAY: Record<GapGroup, Say> = { gst: w("GST", "GST"), bank: w("Bank", "Bank"), tds: w("TDS", "TDS"), books: w("The books", "किताबें") };
export function matchReports(v: YearFacts, m: Matched): Report[] {
  const rows = GROUPS_OF.flatMap((g): ReportRow[] => { const gaps = m.gaps.filter((x) => x.g === g), fine = m.fine.filter((x) => x.g === g); return gaps.length || fine.length ? [{ c: [GROUP_SAY[g], null], s: "head" }, ...gaps.map((x): ReportRow => ({ c: [x.sub ? w(`${x.say.en}. ${x.sub.en}`, `${x.say.hi}। ${x.sub.hi}`) : x.say, x.p], in: 1 })), ...fine.map((x): ReportRow => ({ c: [x.say, null], in: 1, s: "small" }))] : []; });
  return [{ key: "match", title: w(`What does not agree, ${fyName(v.y)}`, `क्या मेल नहीं खाता, ${fyName(v.y)}`), sub: spanSay(v.from, v.to), cols: [text("What", "क्या", 90), money("Amount", "रक़म")], rows, notes: [] }, ...GROUPS_OF.flatMap((g) => m.tables[g] ?? [])];
}
