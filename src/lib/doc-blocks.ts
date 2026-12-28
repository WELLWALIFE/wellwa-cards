// A paper of words (a notice, minutes, a report) as a list of blocks: one source for the screen, the PDF (docHtml) and the Word file
// (lib/doc-write.ts), so that all three say the same. In a text **…** is bold and ⟦…⟧ is a place that somebody still has to fill in: it is
// marked yellow everywhere and listed by gapsOf, so that nothing goes out with a hole that nobody saw. Pure. Tested in books-co-papers.test.mjs.
export type Col = { s: string; /** width against the other columns */ w: number; right?: boolean };
export type Block =
  | { t: "title"; s: string; sub?: string }
  | { t: "h"; s: string }
  /** a paragraph; `in` = moved to the right (a resolution), `mid` = in the middle */
  | { t: "p"; s: string; in?: boolean; mid?: boolean; small?: boolean }
  /** a point with its number */
  | { t: "n"; no: string; s: string }
  | { t: "table"; cols: Col[]; rows: string[][] }
  /** places for signatures: the lines under each */
  | { t: "signs"; who: string[][] }
  | { t: "break" };
export type Doc = { /** name of the file */ name: string; /** the letterhead: the first line is the name of the company */ head: string[]; blocks: Block[]; foot: string };
export type Run = { s: string; b?: boolean; gap?: boolean };

export const gap = (what: string) => `⟦${what}⟧`;
/** The text, or the place where it is missing. */
export const orGap = (v: string | null | undefined, what: string) => (v ? v : gap(what));
/** A line of a text in parts: plain, bold, missing. */
export function runsOf(s: string): Run[] {
  const out: Run[] = []; let bold = false;
  for (const part of s.split(/(\*\*|⟦[^⟧]*⟧)/)) { if (part === "**") bold = !bold; else if (part.startsWith("⟦")) out.push({ s: part.slice(1, -1), gap: true, ...(bold ? { b: true } : {}) }); else if (part) out.push({ s: part, ...(bold ? { b: true } : {}) }); }
  return out;
}
/** Every text of a block. */
export function textsOf(b: Block): string[] {
  switch (b.t) { case "title": return [b.s, b.sub ?? ""]; case "h": case "p": return [b.s]; case "n": return [b.no, b.s]; case "table": return [...b.cols.map((c) => c.s), ...b.rows.flat()]; case "signs": return b.who.flat(); case "break": return []; }
}
/** What is still missing, each once. */
export const gapsOf = (d: Pick<Doc, "blocks" | "head">): string[] => [...new Set([...d.head, ...d.blocks.flatMap(textsOf)].flatMap((s) => runsOf(s).filter((r) => r.gap).map((r) => r.s)))];
/** The words alone, for a search or a copy. */
export const plainOf = (s: string) => runsOf(s).map((r) => (r.gap ? `[${r.s}]` : r.s)).join("");

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const inline = (s: string) => runsOf(s).map((r) => { const t = esc(r.s).replace(/\n/g, "<br>"), g = r.gap ? `<mark>${t}</mark>` : t; return r.b ? `<b>${g}</b>` : g; }).join("");
const CSS = `@import url('https://fonts.googleapis.com/css2?family=Noto+Sans:wght@400;600;700&family=Noto+Sans+Devanagari:wght@400;600;700&display=swap');
@page{size:A4;margin:18mm 18mm 18mm;@bottom-right{content:"Page " counter(page) " of " counter(pages);font:7.5pt "Noto Sans",Arial,sans-serif;color:#555}}
*{box-sizing:border-box}body{margin:0;font:10pt/1.5 "Noto Sans","Noto Sans Devanagari",Arial,sans-serif;color:#111}
.head{text-align:center;border-bottom:.8pt solid #111;padding:0 0 6pt;margin:0 0 12pt}.head b{display:block;font-size:13.5pt}.head small{display:block;font-size:8.4pt;color:#333}.head small,p,.signs span{white-space:pre-wrap}
h1{font-size:12pt;text-align:center;margin:8pt 0 2pt}h1+p:not(.sub){margin-top:8pt}.sub{text-align:center;margin:0 0 10pt;font-size:9.4pt}h2{font-size:10.4pt;margin:11pt 0 3pt;break-after:avoid}p{margin:0 0 6pt;orphans:2;widows:2}.in{margin-left:18pt}.mid{text-align:center}.small{font-size:8.4pt;color:#333}
.n{display:flex;gap:8pt;margin:0 0 5pt}.n span:first-child{min-width:20pt;flex:none}mark{background:#ffe680;color:#111;padding:0 2pt}
table{width:100%;border-collapse:collapse;margin:4pt 0 9pt;font-size:9pt}thead{display:table-header-group}tr{break-inside:avoid}th,td{border:.5pt solid #777;padding:3pt 5pt;text-align:left;vertical-align:top;overflow-wrap:anywhere}th{background:#f2f2f2;font-weight:600}.r{text-align:right;font-variant-numeric:tabular-nums}
.signs{display:flex;flex-wrap:wrap;gap:18pt 24pt;margin:26pt 0 8pt;break-inside:avoid;break-before:avoid}.signs+p{break-before:avoid}.signs div{flex:1 1 40%;max-width:48%}.signs i{display:block;height:30pt;border-bottom:.6pt solid #111;margin:0 0 3pt}.signs span{display:block;font-size:9pt}
.break{break-after:page}.foot{margin:14pt 0 0;font-size:7.6pt;color:#555}`;
function blockHtml(b: Block): string {
  switch (b.t) {
    case "title": return `<h1>${inline(b.s)}</h1>${b.sub ? `<p class="sub">${inline(b.sub)}</p>` : ""}`; case "h": return `<h2>${inline(b.s)}</h2>`;
    case "p": { const c = [b.in && "in", b.mid && "mid", b.small && "small"].filter(Boolean).join(" "); return `<p${c ? ` class="${c}"` : ""}>${inline(b.s)}</p>`; } case "n": return `<div class="n"><span>${inline(b.no)}</span><span>${inline(b.s)}</span></div>`;
    case "table": { const all = b.cols.reduce((a, c) => a + c.w, 0), cls = (c: Col) => (c.right ? ' class="r"' : ""); return `<table>${b.cols.some((c) => c.s) ? `<thead><tr>${b.cols.map((c) => `<th${cls(c)} style="width:${((c.w / all) * 100).toFixed(1)}%">${inline(c.s)}</th>`).join("")}</tr></thead>` : `<colgroup>${b.cols.map((c) => `<col style="width:${((c.w / all) * 100).toFixed(1)}%">`).join("")}</colgroup>`}<tbody>${b.rows.map((r) => `<tr>${b.cols.map((c, i) => `<td${cls(c)}>${inline(r[i] ?? "")}</td>`).join("")}</tr>`).join("")}</tbody></table>`; }
    case "signs": return `<div class="signs">${b.who.map((w) => `<div><i></i>${w.map((l) => `<span>${inline(l)}</span>`).join("")}</div>`).join("")}</div>`; case "break": return '<div class="break"></div>';
  }
}
export function docHtml(d: Doc): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(d.name)}</title><style>${CSS}</style></head><body><div class="head"><b>${inline(d.head[0] ?? "")}</b>${d.head.slice(1).map((l) => `<small>${inline(l)}</small>`).join("")}</div>${d.blocks.map(blockHtml).join("\n")}<p class="foot">${esc(d.foot)}</p></body></html>`;
}
