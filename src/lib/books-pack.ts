// The sheets that only the CA's file of a year has (docs/ca-books.md): registers of bills, purchases, expenses and salaries, GST month by
// month, the bank's lines with what each one is, every customer and supplier entry by entry, the months with their ticks and locks, the
// questions and the history. In English, as every file of the books. Pure; what is read and sent is lib/books-pack-server.ts. The
// statements themselves come from lib/books-report.ts. Read back in books-ca.test.mjs.
import { accOf, balancesOn, balOf, between, gstRowsOf, partyName, type Books, type Facts, type Say } from "@/lib/books";
import { isOpen } from "@/lib/books-bank";
import type { KeptLine, ReconView } from "@/lib/books-bank-view";
import { traceSay, type NoteView, type TraceRow } from "@/lib/books-ca";
import { monthSay } from "@/lib/books-locks";
import type { MonthView } from "@/lib/books-months";
import type { Report } from "@/lib/books-report";
import { aboutOf } from "@/lib/books-view";
import { WARN_SAY } from "@/lib/books-words";
import { salaryNet } from "@/lib/biz";
import { gstSums, taxOf, type Gst3b } from "@/lib/gst";
import { istDate } from "@/lib/jewellery-reports";
import { billInputOf, billTotals } from "@/lib/mobile";
import type { OutCell, OutSheet } from "@/lib/sheet-write";

type Span = { from: string; to: string };
const H = (words: string[]): OutCell[] => words.map((t) => ({ t, b: true })), P = (p: number): OutCell => ({ p }), D = (d: string): OutCell => (d ? { d } : null), sumOf = (rows: { p: number }[]) => rows.reduce((a, r) => a + r.p, 0);
/** A table with its headings on top and, when it adds up, a last line in bold. */
export function sheet(name: string, cols: [head: string, wide: number][], rows: OutCell[][], total?: OutCell[]): OutSheet { return { name, cols: cols.map((c) => c[1]), top: 1, rows: [H(cols.map((c) => c[0])), ...rows, ...(total && rows.length ? [total.map((c) => (c && typeof c === "object" && "p" in c ? { p: c.p, b: true } : typeof c === "string" && c ? { t: c, b: true } : c))] : [])] }; }
/** A report of the books as a plain sheet under a short name. */
export const named = (r: Report): string => r.title.en.replace(/^(Ledger|Statement of): ?/, "");

/* ---------------- registers ---------------- */

/** Goods without GST stand in a column of their own, so that "Taxable value" is the figure of the GST month by month. */
export function salesSheet(f: Pick<Facts, "bills" | "stateCode">, s: Span, link: (id: string) => string): OutSheet {
  const t = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  const rows = f.bills.map((b) => ({ b, day: istDate(b.created_at) })).filter((x) => x.day >= s.from && x.day <= s.to).map(({ b, day }): OutCell[] => {
    const k = b.kind === "return" ? -1 : 1, a = billTotals(billInputOf(b), { gstOn: b.gst_on, stateCode: f.stateCode }), bare = b.gst_on ? (b.lines ?? []).reduce((n, l, i) => n + (l.gstBp > 0 ? 0 : a.lines[i].taxable), 0) : a.taxable, x = [a.taxable - bare, bare, a.igst, a.cgst, a.sgst, a.roundOff, a.total, a.total - b.balance_paise, b.balance_paise].map((v) => k * v);
    x.forEach((v, i) => { t[i] += v; });
    return [D(day), b.code, k < 0 ? "Goods back" : "Bill", b.customer_name, b.customer_gstin, b.customer_state, ...x.map(P), b.gst_on ? "" : "GST off", link(b.id)];
  });
  return sheet("Sales", [["Date", 11], ["Number", 16], ["Kind", 11], ["Customer", 26], ["GSTIN", 18], ["State", 7], ["Taxable value", 15], ["Without GST", 15], ["IGST", 12], ["CGST", 12], ["SGST", 12], ["Rounding", 10], ["Total", 15], ["Received or set off", 17], ["Still to come", 14], ["Note", 10], ["The bill", 60]], rows, ["Total", "", "", "", "", "", ...t.map(P)]);
}
export const cancelledSheet = (rows: { code: string; created_at: string; customer_name: string; total_paise: number; cancel_reason: string }[]): OutSheet => sheet("Cancelled bills", [["Date", 11], ["Number", 16], ["Customer", 26], ["Total", 15], ["Reason", 50]], rows.map((r) => [D(istDate(r.created_at)), r.code, r.customer_name, P(r.total_paise), r.cancel_reason]));
export function purchaseSheet(f: Pick<Facts, "purchases" | "papers">, s: Span, papers: (entry: string) => string): OutSheet {
  const t = [0, 0, 0, 0, 0, 0], rows = gstRowsOf(f.purchases, f.papers).filter((r) => r.day >= s.from && r.day <= s.to).sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0)).map((r): OutCell[] => {
    const k = r.kind === "debit" ? -1 : 1, g = r.gst?.kind === "tax" ? gstSums(r.gst) : null, x = g ? [g.taxable, g.igst, g.cgst, g.sgst, taxOf(g.blocked), r.total] : [0, 0, 0, 0, 0, r.total]; x.forEach((v, i) => { t[i] += k * v; });
    return [D(r.day), k < 0 ? "Goods sent back" : "Purchase", r.name, r.gstin, (k < 0 ? r.gst?.no : r.no) || r.no || r.code, ...x.map((v) => P(k * v)), !r.gst ? "GST details not filled in" : r.gst.kind === "none" ? "No GST on this bill" : [r.gst.rcm ? "Reverse charge" : "", r.gstin ? "" : "No GSTIN: no credit"].filter(Boolean).join(", "), papers(`${r.kind === "debit" ? "paper" : "purchase"}:${r.id}`)];
  });
  return sheet("Purchases", [["Date", 11], ["Kind", 15], ["Supplier", 26], ["GSTIN", 18], ["Bill number", 18], ["Taxable value", 15], ["IGST", 12], ["CGST", 12], ["SGST", 12], ["Of it no credit", 14], ["Total", 15], ["Note", 28], ["Papers in this file", 40]], rows, ["Total", "", "", "", "", ...t.map(P)]);
}
export function expenseSheet(b: Books, f: Pick<Facts, "expenses">, s: Span, papers: (entry: string) => string): OutSheet {
  const at = new Map(b.entries.filter((e) => e.src === "expense" && e.day >= s.from && e.day <= s.to).map((e) => [e.id, e])); let all = 0;
  const rows = f.expenses.flatMap((x): OutCell[][] => { const e = at.get(`expense:${x.id}`); if (!e) return []; const to = e.lines.find((l) => l.p > 0), from = e.lines.find((l) => l.p < 0); all += x.amount_paise; return [[D(e.day), to ? accOf(b, to.acc).en : "", P(x.amount_paise), from ? accOf(b, from.acc).en : "", x.note, x.created_by_name, e.late ? `Dated ${e.late}, written after that month was locked` : "", papers(e.id)]]; });
  return sheet("Expenses", [["Date", 11], ["Account", 28], ["Amount", 14], ["Paid from", 22], ["Note", 44], ["Written by", 18], ["Remark", 30], ["Papers in this file", 40]], rows, ["Total", "", P(all)]);
}
export function salarySheet(b: Books, f: Pick<Facts, "slips">, s: Span): OutSheet {
  const on = new Map(b.entries.filter((e) => e.src === "salary" && e.day >= s.from && e.day <= s.to).map((e) => [e.id, e])), n = (v: unknown) => Math.round(Number(v) || 0), t = [0, 0, 0, 0, 0, 0, 0];
  const rows = f.slips.flatMap((x): OutCell[][] => { const e = on.get(`slip:${x.id}`); if (!e) return []; const d = x.data as Record<string, string | number>, v = [n(d.basic), n(d.allow), n(d.overtime), n(d.cut), n(d.advance), n(d.pf), salaryNet(d)]; v.forEach((a, i) => { t[i] += a; }); return [[D(e.day), x.title, x.person, ...v.map(P), x.status === "paid" ? "Paid" : "To pay"]]; });
  return sheet("Salaries", [["Date", 11], ["Month", 16], ["Name", 26], ["Basic", 13], ["Allowances", 13], ["Overtime", 12], ["Cut", 12], ["Advance taken back", 16], ["PF", 12], ["Paid out", 14], ["State", 9]], rows, ["Total", "", "", ...t.map(P)]);
}

/* ---------------- customers and suppliers, entry by entry ---------------- */

/** Everybody on an account with what each one began with, every entry and what is left; read in one go, however many there are. */
export function peopleSheet(b: Books, acc: string, s: Span): OutSheet | null {
  const open = balancesOn(b, s.from), who = new Map<string, { p: number; rows: { day: string; what: string; no: string; p: number }[] }>(), of = (k: string) => { let w = who.get(k); if (!w) { w = { p: balOf(open, acc, k), rows: [] }; who.set(k, w); } return w; };
  for (const [k, p] of open.get(acc) ?? []) if (p) of(k);
  for (const e of between(b, s.from, s.to)) { const by = new Map<string, number>(); for (const l of e.lines) if (l.acc === acc) by.set(l.party ?? "", (by.get(l.party ?? "") ?? 0) + l.p); for (const [k, p] of by) if (p) of(k).rows.push({ day: e.day, what: aboutOf(b, e).title.en, no: e.no, p }); }
  if (!who.size) return null; const rows: OutCell[][] = [];
  for (const [k, w] of [...who].map(([k, w]) => [k, w, partyName(b, acc, k, false)] as const).sort((x, y) => (x[2].toLowerCase() < y[2].toLowerCase() ? -1 : 1)).map((x) => [x[0], x[1]] as const)) {
    let run = w.p; rows.push([{ t: partyName(b, acc, k, false), b: true }, null, null, null, null, { p: w.p, b: true }]);
    for (const r of w.rows) { run += r.p; rows.push(["", D(r.day), r.what, r.p > 0 ? P(r.p) : null, r.p < 0 ? P(-r.p) : null, P(run)]); } rows.push(["", null, "Balance", { p: w.rows.reduce((a, r) => a + Math.max(0, r.p), 0), b: true }, { p: -w.rows.reduce((a, r) => a + Math.min(0, r.p), 0), b: true }, { p: run, b: true }], []);
  }
  return { name: accOf(b, acc).en, cols: [30, 11, 34, 15, 15, 16], top: 1, rows: [H(["Name", "Date", "What", "Debit", "Credit", "Balance (+ = Dr)"]), ...rows] };
}

/* ---------------- GST ---------------- */

export type GstLine = { month: string; sum: Gst3b; r1: string; r3: string };
export function gstSheet(rows: GstLine[]): OutSheet {
  const cells = rows.map(({ month, sum: s, r1, r3 }): OutCell[] => [monthSay(month).en, P(s.sales.tax.taxable), P(s.sales.tax.igst), P(s.sales.tax.cgst), P(s.sales.tax.sgst), P(s.sales.nil), P(s.credit.net.igst), P(s.credit.net.cgst), P(s.credit.net.sgst), P(taxOf(s.credit.rcm)), P(s.toPay), r1, r3, s.basis === "2b" ? "GSTR-2B file" : "Purchases entered"]), add = (i: number) => P(cells.reduce((a, c) => { const x = c[i]; return a + (x && typeof x === "object" && "p" in x ? x.p : 0); }, 0));
  return sheet("GST month by month", [["Month", 18], ["Taxable sales", 16], ["IGST", 13], ["CGST", 13], ["SGST", 13], ["Nil rated", 13], ["Credit IGST", 13], ["Credit CGST", 13], ["Credit SGST", 13], ["Reverse charge", 14], ["To pay in money", 15], ["GSTR-1 in the app", 18], ["GSTR-3B in the app", 18], ["Credit taken from", 18]], cells, ["Total", ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(add)]);
}
/** The summary of one month as the GST page gives it, amounts as numbers. */
export const cellsSheet = (name: string, rows: (string | number)[][]): OutSheet => ({ name, cols: [14, 74, 16, 14, 14, 14], rows: rows.map((r) => r.map((c, i): OutCell => (typeof c === "number" && i > 1 ? { p: Math.round(c * 100) } : c === "" ? null : String(c)))) });

/* ---------------- the bank ---------------- */

export function bankSheets(b: Books, name: string, lines: KeptLine[], check: ReconView | null): OutSheet[] {
  const get = new Map(b.entries.map((e) => [e.id, e])), is = (l: KeptLine) => (isOpen(l) ? "NOT SETTLED" : l.state === "skip" ? "Left out of the books" : l.money.map((m) => { const e = get.get(m.id); if (!e) return ""; const a = aboutOf(b, e); return [...new Set([a.title.en, a.who])].filter(Boolean).join(" - "); }).filter(Boolean).slice(0, 6).join("; ") + (l.money.length > 6 ? ` and ${l.money.length - 6} more` : ""));
  const out = [sheet(name, [["Date", 11], ["The bank's words", 60], ["Reference", 20], ["Went out", 14], ["Came in", 14], ["Balance printed", 16], ["In the books", 60]], lines.map((l) => [D(l.day), l.text, l.ref, l.paise < 0 ? P(-l.paise) : null, l.paise > 0 ? P(l.paise) : null, l.bal === null ? null : P(l.bal), is(l)]), ["Total", "", "", P(-sumOf(lines.filter((l) => l.paise < 0).map((l) => ({ p: l.paise })))), P(sumOf(lines.filter((l) => l.paise > 0).map((l) => ({ p: l.paise }))))])];
  if (check) out.push({ name: `${name.slice(0, 18)} compared`, cols: [70, 18], rows: [
    [{ t: `Bank and books on ${check.day}`, b: true }], ["Balance in the books", P(check.books)], ["Written in the books, not at the bank yet: money that is to come in", P(-check.waitingSum.in)], ["Written in the books, not at the bank yet: money that is to go out", P(-check.waitingSum.out)],
    [`At the bank, not settled in the books (${check.missing.n} lines)`, P(check.missing.paise)], [`Left out of the books (${check.left.n} lines)`, P(check.left.paise)], ["At the bank already, in the books on a later day", P(check.early)], ["Lines the statements leave out", P(check.holes.reduce((a, h) => a + h.paise, 0))], ["The balance on the first day of the statements was another", P(check.start)],
    [{ t: "Balance the bank printed", b: true }, check.bank === null ? "not printed in the file" : { p: check.bank, b: true }], [], ...(check.waiting.length ? [H(["Written in the books, not at the bank yet", "Amount"]), ...check.waiting.map((m): OutCell[] => [`${m.day}  ${[...new Set([m.title.en, m.who])].filter(Boolean).join(" - ")}`, P(m.p)])] : []),
  ] });
  return out;
}

/* ---------------- ticks, locks, questions, history ---------------- */

const at = (iso: string | null) => (iso ? `${istDate(iso)} ${new Date(Date.parse(iso) + 330 * 60_000).toISOString().slice(11, 16)}` : ""), en = (s: Say | null) => s?.en ?? "";
export const monthsSheet = (ms: MonthView[]): OutSheet => sheet("Months", [["Month", 18], ["Entries", 9], ["Checked by", 24], ["on", 18], ["Changed since the tick", 14], ["Locked by", 24], ["on", 18], ["To put right", 50], ["Bank lines open", 12], ["Questions open", 12], ["Different since the lock", 60]], [...ms].reverse().map((m) => [
  monthSay(m.month).en, { n: m.n }, m.checked?.by ?? "", at(m.checked?.at ?? null), m.checked ? (m.checked.same ? "no" : "YES") : "", m.locked?.by ?? "", at(m.locked?.at ?? null), (Object.entries(m.fix) as [keyof typeof WARN_SAY, number][]).map(([k, n]) => `${WARN_SAY[k].list.en}: ${n}`).join("; "), { n: m.bank }, { n: m.asks }, m.drift.map((d) => `${d.name.en}${d.k === "group" ? " (in another group now)" : ""}: ${(d.was / 100).toFixed(2)} → ${(d.now / 100).toFixed(2)}`).join("; ").slice(0, 2000),
]));
export const notesSheet = (ns: NoteView[]): OutSheet => ({ name: "Questions", cols: [12, 40, 14, 18, 80, 14], top: 1, rows: [H(["Asked on", "About", "Entry of", "By", "Question and answers", "State"]), ...[...ns].sort((a, b) => (a.at < b.at ? -1 : 1)).map((n): OutCell[] => [D(istDate(n.at)), n.title || "The books as a whole", n.day ? D(n.day) : null, `${n.by}${n.ca ? " (CA)" : ""}`, { t: [n.text, ...n.replies.map((r) => `${r.by}${r.ca ? " (CA)" : ""}, ${istDate(r.at)}: ${r.text}`)].join("\n"), w: true }, n.turn === "done" ? "Settled" : n.turn === "ca" ? "Waits for the CA" : "Waits for the owner"])] });
export const historySheet = (rows: TraceRow[]): OutSheet => sheet("History", [["When", 18], ["Who", 26], ["What", 60], ["More", 60]], [...rows].reverse().map((t) => { const s = traceSay(t); return [at(t.at), `${t.by_name}${t.ca ? " (CA)" : ""}`, en(s.title), en(s.more)]; }));

/* ---------------- the letter on top ---------------- */

export function readMe(x: { name: string; lines: string[]; year: string; from: string; to: string; today: string; over: boolean; locked: number; months: number; gst: boolean; company: boolean; photos: number; docs: number }): string {
  const L = [
    `${x.name}`, ...x.lines.filter(Boolean), "", `BOOKS OF THE FINANCIAL YEAR ${x.year}  (${x.from} to ${x.to})`, "",
    `Prepared by the business from its own books in the Shubhora app on ${x.today}.`, "Not audited. The audit, its opinion, the UDIN and every signature are only the Chartered Accountant's.", x.over ? "" : `The year is not over: these are the figures up to ${x.to}.`, `Months locked in the app: ${x.locked} of ${x.months}.`, "",
    "WHAT IS IN HERE", "1 Final accounts       balance sheet, profit and loss, notes, depreciation, dues by age; trial balance; computation of income and tax,", "                       figures for the return, data sheet for the tax audit, and what does not agree with GST, bank and TDS", "2 Books                every account; cash and bank books; day book; customers, suppliers and staff one by one", "3 Lists                who owes, whom to pay, goods at cost, machines and depreciation",
    ...(x.gst ? ["4 GST                  every month in one table, and the GSTR-3B summary of each month"] : []), "5 Bank                 the lines of the bank statements with what each one is in the books, and bank and books compared", "6 Registers            sales (with a link to each bill), cancelled bills, purchases, expenses, salaries, TDS and TCS",
    "7 Tally                two files to import: first the accounts, then the entries (not tried in a real Tally: import into an empty company first)", "8 Checks and questions months checked and locked, questions with their answers, what was changed and by whom", ...(x.photos ? [`9 Papers               ${x.photos} photos and PDFs of bills and receipts, named by date`] : []), ...(x.docs ? [`10 Documents           ${x.docs} papers from the Documents register (licences, certificates)`] : []), ...(x.company ? ["11 Company papers      directors' report, notices and minutes as Word files (drafts), shareholders and directors, figures for AOC-4 and the", "                       annual return; what is still missing is marked yellow"] : []), "",
    "HOW THE FIGURES ARE MADE", "Everything is worked out from the bills, purchases, expenses, payments and salary slips in the app, by double entry; nothing is typed a second time.", "How goods, depreciation, GST and dues are treated stands in the first note of the final accounts.", "Bills are not in here as PDF: the link beside each bill in the register of sales opens it.", "Amounts in the Excel files stand to the paisa.", "",
  ];
  return `\ufeff${L.filter((l, i) => l !== "" || L[i - 1] !== "").join("\r\n")}`;
}
