// The tables of the books (lib/books-report.ts) as an A4 document for the PDF, and as sheets for Excel (docs/ca-books.md). Pure: the PDF is
// printed by lib/render-page.ts, the Excel file written by lib/sheet-write.ts. The files are in English, because the CA, the bank and the
// tax office read them; names stand as the owner wrote them. No word here says that anybody has audited or filed anything: the places of
// the signatures are empty. Tested in books-report.test.mjs.
import type { Say } from "@/lib/books-accounts";
import { daySay, moneyText, UNITS, type Cell, type Column, type Report } from "@/lib/books-report";
import type { OutCell, OutSheet } from "@/lib/sheet-write";

/** Text between the tables: how the accounts are made. */
export type TextPart = { key: "text"; title: string; lines: string[] };
export type Paper = {
  /** the name on the papers */ name: string; /** address, GSTIN, PAN */ lines: string[]; /** the day it is made */ today: string; parts: (Report | TextPart)[];
  /** who signs for the business: "Proprietor", "Partner", "Director" … ("" = no places for signatures) */ sign: string; /** by name: the lines under each place */ by?: string[][];
};
export const isText = (p: Report | TextPart): p is TextPart => p.key === "text";
/** Statements that carry the places for the signatures. */
const SIGNED = new Set(["bs", "pl"]);
export const footOf = (today: string) => `Prepared by the business from its own books in the Shubhora app on ${daySay(today).en}. Not audited.`;
/** Rows a PDF takes; longer lists are for Excel, or for fewer days. */
export const PDF_ROWS = 4000;
export const rowsOf = (p: Paper) => p.parts.reduce((a, x) => a + (isText(x) ? x.lines.length : x.rows.length), 0);

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const en = (c: Cell): string => (c === null ? "" : typeof c === "object" ? (c as Say).en : String(c));
const dmy = (d: string) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? d.split("-").reverse().join("-") : d);
function cellText(c: Cell, k: Column, unit: Report["unit"]): string { if (c === null || typeof c === "object") return en(c); return k.k === "money" && typeof c === "number" ? moneyText(c, unit) : k.k === "day" ? dmy(String(c)) : k.k === "num" && typeof c === "number" ? c.toLocaleString("en-IN") : String(c); }

const CSS = `@import url('https://fonts.googleapis.com/css2?family=Noto+Sans:wght@400;600;700&family=Noto+Sans+Devanagari:wght@400;600;700&display=swap');
@page{size:A4;margin:12mm 11mm 15mm;@bottom-left{content:NAME;font:7.5pt "Noto Sans","Noto Sans Devanagari",Arial,sans-serif;color:#555}@bottom-right{content:"Page " counter(page) " of " counter(pages);font:7.5pt "Noto Sans",Arial,sans-serif;color:#555}}
@page wide{size:A4 landscape;margin:11mm 11mm 14mm}
*{box-sizing:border-box}body{margin:0;font:8.6pt/1.38 "Noto Sans","Noto Sans Devanagari",Arial,sans-serif;color:#111}
section{break-before:page}section:first-child{break-before:auto}section.wide{page:wide}section.next{break-before:auto;margin:20pt 0 0}section.whole{break-inside:avoid}
.head{text-align:center;margin:0 0 6pt}.head b{display:block;font-size:13pt}.head small{display:block;font-size:8pt;color:#333;white-space:pre-wrap}h1{font-size:11pt;margin:6pt 0 0;text-align:center}.sub{text-align:center;font-size:8.6pt;margin:0 0 4pt}.unit{text-align:right;font-size:7.6pt;color:#333;margin:0 0 2pt}
table{width:100%;border-collapse:collapse;table-layout:fixed}thead{display:table-header-group}tr{break-inside:avoid}th{font-weight:600;text-align:left;border-top:.8pt solid #111;border-bottom:.8pt solid #111;padding:3pt 4pt;vertical-align:bottom;font-size:7.8pt}td{padding:2pt 4pt;vertical-align:top;overflow-wrap:anywhere}
.r{text-align:right;font-variant-numeric:tabular-nums;overflow-wrap:normal}.list td{border-bottom:.3pt solid #ddd}.d{white-space:nowrap}tr.head-row{break-after:avoid}tr.head-row td{font-weight:700;padding-top:5pt;border-bottom:0}tr.sum td{font-weight:600}tr.sum td.r{border-top:.5pt solid #555}tr.total td{font-weight:700;border-top:.8pt solid #111;border-bottom:1.6pt double #111}tr.small td{color:#444;font-size:7.6pt}tr.up{break-after:avoid}tr.low,tr.sum,tr.total{break-before:avoid}
.snug td{padding:.8pt 4pt}.snug tr.head-row td{padding-top:3.2pt}.dense td{padding:.5pt 4pt}.dense tr.head-row td{padding-top:2.2pt}.dense+.foot{margin-top:5pt}.dense+.foot+.sign{margin-top:9pt}
.notes{margin:6pt 0 0;padding:0 0 0 12pt;font-size:7.8pt;color:#222}.text{padding:0 0 0 14pt;margin:8pt 0}.text li{margin:0 0 5pt}.foot{margin:8pt 0 0;font-size:7.4pt;color:#444}
.sign{display:flex;justify-content:space-between;gap:24pt;margin:22pt 0 0;break-inside:avoid;font-size:8.2pt}.sign div{width:46%}.sign i{display:block;height:30pt;border-bottom:.6pt solid #111;margin:0 0 3pt}`;

/* About how wide a letter prints, in thousandths of its size (Noto Sans): every column gets the room its longest number needs. */
const LETTER = Array.from({ length: 128 }, (_, i) => { const c = String.fromCharCode(i); return /[MWm@%]/.test(c) ? 900 : /[A-Z&]/.test(c) ? 655 : /\d/.test(c) ? 572 : /[ .,:;'|()/\\ijltfr-]/.test(c) ? 330 : 575; });
const mmOf = (t: string) => { let n = 0; for (let i = 0; i < t.length; i++) n += LETTER[t.charCodeAt(i)] ?? 620; return (n / 1000) * 8.6 * 0.3528; };
/** The longest piece that must not be cut in two; one of more than 30 mm may. */
const wordOf = (t: string) => t.split(/\s+|(?<=[-/])/).reduce((m, s) => Math.max(m, mmOf(s)), 0);
const PAD = 2.9, add = (xs: number[]) => xs.reduce((a, x) => a + x, 0), made = new WeakMap<Report, { at: number[]; wide: boolean }>();
/** Where the first words of a row stand, and how far a row is moved in. */
const firstOf = (r: Report) => r.cols.findIndex((c, i) => c.k === "text" && (i > 0 || !(SIGNED.has(r.key) || r.key === "notes")));
/** The columns in per cent of the page: as the table asks for them, but a number, a day or a word gets the room it needs, taken from where
 *  there is room to spare. A table whose numbers do not fit side by side stands across the page. */
function layout(r: Report): { at: number[]; wide: boolean } {
  const had = made.get(r); if (had) return had;
  const all = add(r.cols.map((c) => c.w)), first = firstOf(r);
  const need = r.cols.map((c, i) => PAD + r.rows.reduce((m, x) => { const t = cellText(x.c[i] ?? null, c, r.unit); return t ? Math.max(m, c.k === "text" ? Math.min(30, wordOf(t)) + (i === first ? (x.in ?? 0) * 3.2 : 0) : mmOf(t)) : m; }, wordOf(c.en) * 0.94));
  const wide = all > 142 || add(need) > 188, mm = wide ? 275 : 188, has = r.cols.map((c) => (c.w / all) * mm), lack = has.map((h, i) => Math.max(0, need[i] - h)), room = has.map((h, i) => Math.max(0, h - Math.max(need[i], r.cols[i].k === "text" ? h * 0.7 : 0)));
  const L = add(lack), R = add(room), k = L ? Math.min(1, R / L) : 0, out = { at: has.map((h, i) => ((h + lack[i] * k - (R ? (room[i] / R) * L * k : 0)) / mm) * 100), wide }; made.set(r, out); return out;
}
/** Small lines that stay with the line below them (a part of a note) or above them (what an entry of the day book is about). */
const STAYS: Record<string, string> = { notes: "small up", day: "small low" };
/** Wider than a page standing up? */
const isWide = (r: Report) => layout(r).wide;

function table(r: Report): string {
  const { at } = layout(r), final = SIGNED.has(r.key) || r.key === "notes";
  const head = r.cols.map((c, i) => `<th style="width:${at[i].toFixed(2)}%"${c.k === "money" || c.k === "num" ? ' class="r"' : ""}>${esc(c.en)}</th>`).join("");
  const first = firstOf(r), rows = r.rows.map((x) => {
    // A heading with nothing beside it runs on to the edge of the table.
    const has = r.cols.map((c, i) => !!cellText(x.c[i] ?? null, c, r.unit)), from = has.indexOf(true), run = x.s === "head" && from >= 0 && from === has.lastIndexOf(true) && r.cols[from].k === "text" ? r.cols.length - from : 1;
    const tds = r.cols.slice(0, run > 1 ? from + 1 : undefined).map((c, i) => { const v = x.c[i] ?? null, t = cellText(v, c, r.unit), right = c.k === "money" || c.k === "num"; return `<td${run > 1 && i === from ? ` colspan="${run}"` : ""}${right ? ' class="r"' : c.k === "day" ? ' class="d"' : ""}${x.in && i === first ? ` style="padding-left:${4 + x.in * 9}pt"` : ""}>${esc(t)}</td>`; });
    return `<tr${x.s ? ` class="${x.s === "head" ? "head-row" : x.s === "small" && STAYS[r.key] ? STAYS[r.key] : x.s}"` : ""}>${tds.join("")}</tr>`;
  }).join("\n");
  // A statement of a company, or a list of a few rows too many, is set closer so that it stays on one page.
  const cls = final ? (SIGNED.has(r.key) && r.rows.length > 34 ? "dense" : "") : r.rows.length > 34 && r.rows.length <= 48 && !isWide(r) ? "list snug" : "list";
  return `<table${cls ? ` class="${cls}"` : ""}><thead><tr>${head}</tr></thead><tbody>\n${rows}\n</tbody></table>${r.notes.length ? `<ul class="notes">${r.notes.map((n) => `<li>${esc(n.en)}</li>`).join("")}</ul>` : ""}`;
}
function signs(p: Paper): string {
  const by = p.by?.length ? p.by : [[p.sign]], two = by.length > 1, wide = two ? ' style="width:31%"' : "", line = two ? "________" : "______________", where = `Place: ${line} &nbsp; Date: ${line}`;
  return `<div class="sign">${by.map((l, i) => `<div${wide}>${i ? "&nbsp;" : `For ${esc(p.name)}`}<i></i>${l.map(esc).join("<br>")}<br>${where}</div>`).join("")}<div${wide}>Chartered Accountant<i></i>Name, firm reg. no., membership no., UDIN: by the CA<br>${where}</div></div>`;
}
/** A short part follows on the same page and stays whole; the notes follow the first of them. Anything longer begins a page of its own. */
function follows(x: Report | TextPart | undefined, before: Report | TextPart | undefined): "" | "next" | "next whole" {
  if (!x || !before || [x, before].some((p) => !isText(p) && SIGNED.has(p.key))) return ""; const wide = (p: Report | TextPart) => !isText(p) && isWide(p); if (wide(x) !== wide(before)) return "";
  if (x.key === "notes") return "next"; return (isText(x) ? x.lines.length * 1.5 : x.rows.length + x.notes.length * 2) <= (wide(x) ? 10 : 26) ? "next whole" : "";
}
/** A name inside a style sheet. */
const cssText = (s: string) => `"${s.replace(/["\\<>\r\n]/g, (c) => `\\${c.charCodeAt(0).toString(16)} `)}"`;
export function printHtml(p: Paper): string {
  const parts = p.parts.map((x, i) => {
    const flow = follows(x, p.parts[i - 1]), cls = [!isText(x) && isWide(x) ? "wide" : "", flow].filter(Boolean).join(" "), open = `<section${cls ? ` class="${cls}"` : ""}>`, head = flow ? "" : `<div class="head"><b>${esc(p.name)}</b>${i ? "" : p.lines.filter(Boolean).map((l) => `<small>${esc(l)}</small>`).join("")}</div>`, foot = follows(p.parts[i + 1], x) ? "" : `<p class="foot">${esc(footOf(p.today))}</p>`;
    if (isText(x)) return `${open}${head}<h1>${esc(x.title)}</h1><ol class="text" type="a">${x.lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ol>${foot}</section>`;
    const unit = x.cols.some((c) => c.k === "money") ? `<p class="unit">${esc(UNITS[x.unit ?? "paise"].en)}</p>` : "";
    return `${open}${head}<h1>${esc(x.title.en)}</h1><p class="sub">${esc(x.sub.en)}</p>${unit}${table(x)}${SIGNED.has(x.key) && p.sign ? `<p class="foot">The notes belong to these accounts. ${esc(footOf(p.today))}</p>${signs(p)}` : foot}</section>`;
  });
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(p.name)}</title><style>${CSS.replace("NAME", () => cssText(p.name))}</style></head><body>${parts.join("\n")}</body></html>`;
}

/* ---------------- Excel ---------------- */

function outCell(c: Cell, k: Column, bold: boolean, deep: number): OutCell {
  if (c === null) return null; if (typeof c === "object" || k.k === "text") { const t = `${"   ".repeat(deep)}${en(c)}`; return bold ? { t, b: true } : t; }
  if (k.k === "money" && typeof c === "number") return bold ? { p: c, b: true } : { p: c }; if (k.k === "day") return { d: String(c) }; return typeof c === "number" ? { n: c } : String(c);
}
/** Every table on a sheet of its own, amounts to the paisa as real numbers. */
export function sheetsOf(p: Paper): OutSheet[] {
  return p.parts.map((x): OutSheet => {
    const top: OutCell[][] = [[{ t: p.name, big: true }], ...p.lines.filter(Boolean).map((l): OutCell[] => [l])];
    if (isText(x)) return { name: "How they are made", cols: [100], rows: [...top, [{ t: x.title, b: true }], ...x.lines.map((l): OutCell[] => [{ t: l, w: true }]), [], [footOf(p.today)]] };
    const first = x.cols.findIndex((c, i) => c.k === "text" && c.en !== "" && (i > 0 || !(SIGNED.has(x.key) || x.key === "notes"))), rows: OutCell[][] = [...top, [{ t: x.title.en, b: true }], [x.sub.en], [], x.cols.map((c): OutCell => ({ t: c.en, b: true }))], at = rows.length;
    for (const r of x.rows) rows.push(x.cols.map((c, i) => outCell(r.c[i] ?? null, c, r.s === "head" || r.s === "sum" || r.s === "total", i === first ? r.in ?? 0 : 0)));
    return { name: x.title.en.replace(/^Statement of /, ""), cols: x.cols.map((c) => Math.max(6, c.w + 2)), top: at, rows: [...rows, [], ...x.notes.map((n): OutCell[] => [n.en]), [footOf(p.today)]] };
  });
}
