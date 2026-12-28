import "server-only";
// The year in one ZIP for the CA (docs/ca-books.md): the statements, every account, the registers, GST, the bank, Tally's files, the
// questions and the history, and the photos and documents themselves. The files are made one after the other while they are being sent
// (lib/zip-stream.ts), with a pause between them, so that the server goes on answering others. What could not be put in is written in a
// last file, never left out silently.
import { fyName } from "@/lib/books-assets";
import { bankLines } from "@/lib/books-bank-server";
import { checkLinks } from "@/lib/books-bank";
import { reconView, type KeptLine } from "@/lib/books-bank-view";
import type { NoteView } from "@/lib/books-ca";
import { monthRows, monthsFor, notesOf, traceOf } from "@/lib/books-ca-server";
import { coPack } from "@/lib/books-co-server";
import { coBook } from "@/lib/books-co-view";
import { finalIn, finalParts, paperFor, partsFor, type Ask, type Parts } from "@/lib/books-file-server";
import { accOf, sideOf, trialByAcc, trialOf } from "@/lib/books";
import { isMonthKey } from "@/lib/books-locks";
import { isOver, monthsOf } from "@/lib/books-months";
import { bankSheets, cancelledSheet, cellsSheet, expenseSheet, gstSheet, historySheet, monthsSheet, named, notesSheet, peopleSheet, purchaseSheet, readMe, salarySheet, salesSheet, type GstLine } from "@/lib/books-pack";
import { readFile, registerFiles, yearFiles, type BookFile, type DocRow } from "@/lib/books-paper-server";
import { printHtml, rowsOf, PDF_ROWS, sheetsOf } from "@/lib/books-print";
import { daySay, ledgerReport } from "@/lib/books-report";
import { allRows, type Loaded } from "@/lib/books-server";
import { yearSpan } from "@/lib/books-setup";
import { tallyLedgers, tallyMasters, tallyVouchers } from "@/lib/books-tally";
import { factsFor, YEAR_SHEETS, yearParts } from "@/lib/books-year-server";
import { challansFor } from "@/lib/books-tds-server";
import { bookOf, tdsOfYear } from "@/lib/books-tds-view";
import { aboutOf } from "@/lib/books-view";
import { docxOf } from "@/lib/doc-write";
import { rows3b } from "@/lib/gst";
import { closedMonths } from "@/lib/gst-filing-server";
import { gstMonth } from "@/lib/gst-server";
import type { MsSetup } from "@/lib/mobile";
import { billLink } from "@/lib/mobile-server";
import { browserAvailable, htmlToPdf } from "@/lib/render-page";
import { xlsxOf, type OutSheet, type ZipFile } from "@/lib/sheet-write";
import { ZIP_MOST } from "@/lib/zip-stream";

export type Pack = { o: string; ms: MsSetup; today: string; x: Loaded; y: number };
type Extra = { photos: BookFile[]; docs: DocRow[] };
const rest = () => new Promise<void>((r) => setImmediate(r)), extOf = (name: string) => /\.([a-z0-9]{2,5})$/i.exec(name)?.[1].toLowerCase() ?? "jpg";

/** Is everything there to begin? Read before the first byte is sent, so that a failure can still be told. */
export async function packStart(p: Pack): Promise<Extra | null> { const [photos, docs] = await Promise.all([yearFiles(p.o, p.y), registerFiles(p.o)]); return photos && docs ? { photos, docs } : null; }

export async function* packFiles(p: Pack, extra: Extra): AsyncGenerator<ZipFile> {
  const { x, ms, o, y, today } = p, { b, facts, head } = x, span = yearSpan(y, b.setup.begin, today), missing: string[] = [], xl = (name: string, sheets: OutSheet[]): ZipFile => ({ name: `${name}.xlsx`, data: xlsxOf(sheets), plain: true });
  const paper = (parts: Parts) => paperFor(x, ms, today, parts), top = paper([]), ask = (what: string): Ask => ({ what, y, from: span.from, to: span.to, acc: "", party: null, unit: b.setup.entity === "company" ? "hundreds" : "rupees" });
  const sheets = (what: string) => sheetsOf(paper(partsFor(x, ask(what), true)?.parts ?? []));
  const rows = (await monthRows(o)) ?? [], months = monthsOf(span.from, span.to), gstOn = ms.gstOn || facts.purchases.some((r) => r.gst);
  // Names of the photos first: the registers say which of them belongs to which line.
  const nameOf = new Map<string, string[]>(), photos = extra.photos.map((f) => { const n = (nameOf.get(f.entry)?.length ?? 0) + 1, name = `${f.day ?? "no date"} ${f.title || "paper"}${n > 1 ? ` ${n}` : ""}.${extOf(f.name)}`.replace(/[/\\]/g, "-"); nameOf.set(f.entry, [...(nameOf.get(f.entry) ?? []), name]); return { f, name }; }), papers = (entry: string) => (nameOf.get(entry) ?? []).join("; ");
  yield { name: "READ ME.txt", data: readMe({ name: top.name, lines: top.lines, year: fyName(y), from: daySay(span.from).en, to: daySay(span.to).en, today: daySay(today).en, over: `${y + 1}-03-31` < today, locked: months.filter((m) => rows.some((r) => r.month === m && r.locked_at)).length, months: months.length, gst: gstOn, company: b.setup.entity === "company", photos: photos.length, docs: extra.docs.length }) };

  /* 1 the statements */
  yield xl(`1 Final accounts/Final accounts ${fyName(y)}`, sheets("final")); await rest();
  const print = paper(finalParts(x, y, span.to, ask("final").unit)), pdf = browserAvailable() && rowsOf(print) <= PDF_ROWS ? await htmlToPdf(printHtml(print), { format: "A4" }).catch(() => null) : null;
  if (pdf) yield { name: `1 Final accounts/Final accounts ${fyName(y)}.pdf`, data: pdf, plain: true }; else missing.push("Final accounts as PDF: could not be made just now. The Excel file has the same figures; the PDF is under Reports in the app.");
  yield xl("1 Final accounts/Trial balance", sheets("trial")); await rest();
  const cs = await challansFor(o), book = cs ? bookOf(x, cs) : null;
  if (book) { const all = { x, tds: book }, v = factsFor(all, ms, y); for (const what of YEAR_SHEETS) { const r = await yearParts(o, ms, all, what, y, v); yield xl(`1 Final accounts/${r.name}`, sheetsOf(paper(r.parts))); await rest(); } } else missing.push("Income tax, figures for the return, audit data sheet and the comparison with GST, bank and TDS: could not be read.");

  /* 2 the books */
  const ledger = (acc: string) => { const r = ledgerReport(b, acc, null, span.from, span.to); return sheetsOf(paper([r])).map((s) => ({ ...s, name: named(r) })); };
  const used = trialByAcc(trialOf(b, span.from, span.to)).map((r) => r.acc), cash = used.filter((k) => k === "cash" || k.startsWith("bank:"));
  yield xl("2 Books/All accounts", used.length ? used.flatMap(ledger) : [{ name: "Accounts", cols: [40], rows: [["There is no entry in this year yet."]] }]); await rest();
  if (cash.length) { yield xl("2 Books/Cash and bank books", cash.flatMap(ledger)); await rest(); }
  yield xl("2 Books/Day book", sheets("day")); await rest();
  for (const acc of [...b.accs.keys()].filter((k) => sideOf(k))) { const s = peopleSheet(b, acc, span); if (s) { yield xl(`2 Books/${accOf(b, acc).en.replace(/[/\\]/g, " ")} one by one`, [s]); await rest(); } }

  /* 3 the lists */
  for (const [what, name] of [["owed", "Customers who owe"], ["owing", "Suppliers to pay"], ["stock", "Goods in stock"], ["assets", "Machines and depreciation"]] as const) if (what !== "assets" || head.accounts.some((a) => a.kind === "asset")) yield xl(`3 Lists/${name}`, sheets(what)); await rest();

  /* 4 GST */
  if (gstOn) {
    const filed = await closedMonths(o), state = (k: "gstr1" | "gstr3b", m: string) => (!filed ? "not known" : filed.unsure.includes(`${k} ${m}`) ? "sent, not confirmed" : filed[k].includes(m) ? "filed" : "not filed from here"), lines: GstLine[] = [], each: OutSheet[] = [];
    for (const m of months.filter(isMonthKey)) { const g = await gstMonth(o, ms, m); if (!g || g === "off") { missing.push(`GST figures of ${m}: ${g === "off" ? "the GST page is not switched on" : "could not be read"}.`); if (g === "off") break; continue; } lines.push({ month: m, sum: g.sum, r1: state("gstr1", m), r3: state("gstr3b", m) }); each.push(cellsSheet(m, rows3b(g.sum))); await rest(); }
    if (lines.length) yield xl("4 GST/GST month by month", [gstSheet(lines), ...each]);
  }

  /* 5 the bank */
  const raw = await bankLines(o, b.setup.begin), all = raw && (checkLinks(b, raw) as KeptLine[]); if (!all) missing.push("Lines of the bank statements: could not be read.");
  for (const a of head.accounts.filter((v) => v.kind === "bank")) { const ls = (all ?? []).filter((l) => l.account === a.id && l.day >= span.from && l.day <= span.to); if (ls.length) { yield xl(`5 Bank/${a.name.replace(/[/\\]/g, " ")}`, bankSheets(b, a.name, ls, reconView(b, all ?? [], a.id, span.to))); await rest(); } }

  /* 6 the registers */
  const at = `created_at=gte.${span.from}T00:00:00%2B05:30&created_at=lte.${span.to}T23:59:59.999%2B05:30`, [tokens, off] = await Promise.all([allRows<{ id: string; token: string }>(`ms_bills?owner_id=eq.${o}&kind=in.(sale,return)&${at}&select=id,token&order=created_at,id`), allRows<{ code: string; created_at: string; customer_name: string; total_paise: number; cancel_reason: string }>(`ms_bills?owner_id=eq.${o}&kind=in.(sale,return)&status=eq.cancelled&${at}&select=code,created_at,customer_name,total_paise,cancel_reason&order=created_at,id`)]);
  if (!tokens || !off) missing.push("Links to the bills or the list of cancelled bills: could not be read."); const token = new Map((tokens ?? []).map((t) => [t.id, t.token]));
  yield xl("6 Registers/Sales", [salesSheet(facts, span, (id) => { const t = token.get(id); return t ? billLink({ id, token: t }) : ""; }), ...(off?.length ? [cancelledSheet(off)] : [])]); await rest();
  yield xl("6 Registers/Purchases", [purchaseSheet(facts, span, papers)]); yield xl("6 Registers/Expenses", [expenseSheet(b, facts, span, papers)]); const pay = salarySheet(b, facts, span); if (pay.rows.length > 1) yield xl("6 Registers/Salaries", [pay]); await rest();
  const tds = book ? tdsOfYear(book, y) : []; if (!book) missing.push("TDS register and challans: could not be read."); if (tds.length) { yield xl("6 Registers/TDS and TCS", sheetsOf(paper(tds.map((r) => r.part))).map((s, i) => ({ ...s, name: tds[i].name }))); await rest(); }

  /* 7 Tally */
  const ls = tallyLedgers(b, head.accounts, span.from, span.to), v = tallyVouchers(b, ls, span.from, span.to); yield { name: "7 Tally/1 accounts.xml", data: tallyMasters(ls) }; if (v.n) yield { name: "7 Tally/2 entries.xml", data: v.xml }; await rest();

  /* 8 what was asked, ticked and changed */
  const [view, notes, trace] = await Promise.all([monthsFor(o, x), notesOf(o), traceOf(o, 1000)]), get = new Map(b.entries.map((e) => [e.id, e])); if (!view || !notes || !trace) missing.push("Months, questions or the history: could not be read.");
  const over = (view ?? []).filter((m) => months.includes(m.month) && (isOver(m.month, today) || m.n > 0)), asked = (notes ?? []).filter((n) => !n.day || (n.day >= span.from && n.day <= span.to)).map((n): NoteView => { const e = get.get(n.entry); return { ...n, now: e ? aboutOf(b, e) : null }; });
  yield xl("8 Checks and questions", [monthsSheet(over), ...(asked.length ? [notesSheet(asked)] : []), ...(trace?.length ? [historySheet(trace)] : [])]);

  /* 11 a company's own papers, before the photos, which may be many */
  if (b.setup.entity === "company") {
    const { docs, sheets: tables } = coPack(coBook(x, ms, finalIn(x)), y), used = new Map<string, number>(); for (const t of tables) { yield xl(`11 Company papers/${t.name}`, sheetsOf(paper(t.parts))); await rest(); }
    for (const d of docs) { const n = (used.get(d.name) ?? 0) + 1; used.set(d.name, n); yield { name: `11 Company papers/${d.name.replace(/[/\\]/g, "-")}${n > 1 ? ` ${n}` : ""}.docx`, data: docxOf(d), plain: true }; await rest(); }
  }

  /* 9 and 10 the papers themselves, one after the other */
  let size = 0; const file = async (folder: string, name: string, path: string): Promise<ZipFile | null> => {
    const data = size < ZIP_MOST - 400_000_000 ? await readFile(o, path) : null; if (!data) { missing.push(`${folder}/${name}: ${data === null && size >= ZIP_MOST - 400_000_000 ? "the file would have become too big" : "could not be read"}.`); return null; } size += data.length; return { name: `${folder}/${name}`, data, plain: true };
  };
  for (const { f, name } of photos) { const z = await file("9 Papers", name, f.path); if (z) yield z; }
  for (const d of extra.docs) { const z = await file("10 Documents", `${(d.title || "document").replace(/[/\\]/g, "-")}.${extOf(String(d.data.fileName ?? d.data.file ?? ""))}`, String(d.data.file)); if (z) yield z; }
  if (missing.length) yield { name: "NOT IN HERE.txt", data: `\ufeffThis could not be put into the file:\r\n\r\n${missing.map((m) => `- ${m}`).join("\r\n")}\r\n` };
}
