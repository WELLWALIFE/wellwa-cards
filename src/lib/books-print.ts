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
  /** who signs for the business: "Proprietor", "Partner", "Director" … ("" = no places for signatures) */ sign: string;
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
@page{size:A4;margin:12mm 11mm 15mm;@bottom-right{content:"Page " counter(page) " of " counter(pages);font:7.5pt "Noto Sans",Arial,sans-serif;color:#555}}
@page wide{size:A4 landscape;margin:11mm 11mm 14mm}
*{box-sizing:border-box}body{margin:0;font:8.6pt/1.38 "Noto Sans","Noto Sans Devanagari",Arial,sans-serif;color:#111}
section{break-before:page}section:first-child{break-before:auto}section.wide{page:wide}
.head{text-align:center;margin:0 0 6pt}.head b{display:block;font-size:13pt}.head small{display:block;font-size:8pt;color:#333}h1{font-size:11pt;margin:6pt 0 0;text-align:center}.sub{text-align:center;font-size:8.6pt;margin:0 0 4pt}.unit{text-align:right;font-size:7.6pt;color:#333;margin:0 0 2pt}
table{width:100%;border-collapse:collapse;table-layout:fixed}thead{display:table-header-group}tr{break-inside:avoid}th{font-weight:600;text-align:left;border-top:.8pt solid #111;border-bottom:.8pt solid #111;padding:3pt 4pt;vertical-align:bottom;font-size:7.8pt}td{padding:2pt 4pt;vertical-align:top;overflow-wrap:anywhere}
.r{text-align:right;font-variant-numeric:tabular-nums;overflow-wrap:normal}.list td{border-bottom:.3pt solid #ddd}.d{white-space:nowrap}tr.head-row{break-after:avoid}tr.head-row td{font-weight:700;padding-top:5pt;border-bottom:0}tr.sum td{font-weight:600}tr.sum td.r{border-top:.5pt solid #555}tr.total td{font-weight:700;border-top:.8pt solid #111;border-bottom:1.6pt double #111}tr.small td{color:#444;font-size:7.6pt}
.dense td{padding:.7pt 4pt}.dense tr.head-row td{padding-top:2.2pt}.dense+.foot{margin-top:5pt}.dense+.foot+.sign{margin-top:9pt}
.notes{margin:6pt 0 0;padding:0 0 0 12pt;font-size:7.8pt;color:#222}.text{padding:0 0 0 14pt;margin:8pt 0}.text li{margin:0 0 5pt}.foot{margin:8pt 0 0;font-size:7.4pt;color:#444}
.sign{display:flex;justify-content:space-between;gap:24pt;margin:22pt 0 0;break-inside:avoid;font-size:8.2pt}.sign div{width:46%}.sign i{display:block;height:30pt;border-bottom:.6pt solid #111;margin:0 0 3pt}`;

function table(r: Report): string {
  const all = r.cols.reduce((a, c) => a + c.w, 0), final = SIGNED.has(r.key) || r.key === "notes";
  const head = r.cols.map((c) => `<th style="width:${((c.w / all) * 100).toFixed(2)}%"${c.k === "money" || c.k === "num" ? ' class="r"' : ""}>${esc(c.en)}</th>`).join("");
  const first = r.cols.findIndex((c, i) => c.k === "text" && (i > 0 || !final)), rows = r.rows.map((x) => {
    const tds = r.cols.map((c, i) => { const v = x.c[i] ?? null, t = cellText(v, c, r.unit), right = c.k === "money" || c.k === "num"; return `<td${right ? ' class="r"' : c.k === "day" ? ' class="d"' : ""}${x.in && i === first ? ` style="padding-left:${4 + x.in * 9}pt"` : ""}>${esc(t)}</td>`; });
    return `<tr${x.s ? ` class="${x.s === "head" ? "head-row" : x.s}"` : ""}>${tds.join("")}</tr>`;
  }).join("\n");
  return `<table${final ? (SIGNED.has(r.key) && r.rows.length > 34 ? ' class="dense"' : "") : ' class="list"'}><thead><tr>${head}</tr></thead><tbody>\n${rows}\n</tbody></table>${r.notes.length ? `<ul class="notes">${r.notes.map((n) => `<li>${esc(n.en)}</li>`).join("")}</ul>` : ""}`;
}
const signs = (p: Paper) => `<div class="sign"><div>For ${esc(p.name)}<i></i>${esc(p.sign)}<br>Place: ______________ &nbsp; Date: ______________</div><div>Chartered Accountant<i></i>Name, firm reg. no., membership no., UDIN: by the CA<br>Place: ______________ &nbsp; Date: ______________</div></div>`;
/** Wider than a page standing up? */
const isWide = (r: Report) => r.cols.reduce((a, c) => a + c.w, 0) > 142;
export function printHtml(p: Paper): string {
  const parts = p.parts.map((x, i) => {
    const head = `<div class="head"><b>${esc(p.name)}</b>${i ? "" : p.lines.filter(Boolean).map((l) => `<small>${esc(l)}</small>`).join("")}</div>`, foot = `<p class="foot">${esc(footOf(p.today))}</p>`;
    if (isText(x)) return `<section>${head}<h1>${esc(x.title)}</h1><ol class="text" type="a">${x.lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ol>${foot}</section>`;
    const unit = x.cols.some((c) => c.k === "money") ? `<p class="unit">${esc(UNITS[x.unit ?? "paise"].en)}</p>` : "";
    return `<section${isWide(x) ? ' class="wide"' : ""}>${head}<h1>${esc(x.title.en)}</h1><p class="sub">${esc(x.sub.en)}</p>${unit}${table(x)}${SIGNED.has(x.key) && p.sign ? `<p class="foot">The notes belong to these accounts.</p>${signs(p)}` : ""}${foot}</section>`;
  });
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(p.name)}</title><style>${CSS}</style></head><body>${parts.join("\n")}</body></html>`;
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
