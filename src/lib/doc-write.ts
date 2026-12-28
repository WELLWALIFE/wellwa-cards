// A Word file (DOCX) from the blocks of lib/doc-blocks.ts, made by hand because the app has no package for it: A4, a letterhead, headings,
// numbered points, tables, places for signatures, a line at the foot with the page number. What is still missing is marked yellow. Nothing
// in it runs. Server only (node:zlib). Tested in books-co-papers.test.mjs; opened in Word 16 on 28 Dec 2026.
import { runsOf, type Block, type Col, type Doc } from "@/lib/doc-blocks";
import { zipOf } from "@/lib/sheet-write";

const esc = (s: string) => s.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', MAIN = "http://schemas.openxmlformats.org/wordprocessingml/2006/main", REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships", PK = "http://schemas.openxmlformats.org/package/2006";
/** Width of the text in twentieths of a point: A4 less 18 mm on each side. */
const WIDE = 11906 - 2 * 1021;
type Look = { style?: string; bold?: boolean };
const run = (s: string, bold: boolean, gap: boolean) => `<w:r>${bold || gap ? `<w:rPr>${bold ? "<w:b/><w:bCs/>" : ""}${gap ? '<w:highlight w:val="yellow"/>' : ""}</w:rPr>` : ""}${s.split("\n").map((l, i) => `${i ? "<w:br/>" : ""}<w:t xml:space="preserve">${esc(l)}</w:t>`).join("")}</w:r>`;
const runs = (s: string, bold = false) => runsOf(s).map((r) => run(r.s, bold || !!r.b, !!r.gap)).join("");
/** One paragraph. The order of the settings is fixed by the file format. */
const para = (s: string, k: Look & { tab?: string; own?: string } = {}) => `<w:p>${k.style || k.own ? `<w:pPr>${k.style ? `<w:pStyle w:val="${k.style}"/>` : ""}${k.own ?? ""}</w:pPr>` : ""}${k.tab !== undefined ? `${runs(k.tab, k.bold)}<w:r><w:tab/></w:r>` : ""}${runs(s, k.bold)}</w:p>`;
const EDGE = ["top", "left", "bottom", "right", "insideH", "insideV"].map((e) => `<w:${e} w:val="single" w:sz="4" w:space="0" w:color="777777"/>`).join("");
const widths = (cols: { w: number }[]) => { const all = cols.reduce((a, c) => a + c.w, 0) || 1; return cols.map((c) => Math.round((c.w / all) * WIDE)); };
function table(cols: Col[], rows: string[][]): string {
  const w = widths(cols), cell = (s: string, i: number, head: boolean) => `<w:tc><w:tcPr><w:tcW w:w="${w[i]}" w:type="dxa"/>${head ? '<w:shd w:val="clear" w:color="auto" w:fill="F2F2F2"/>' : ""}</w:tcPr>${para(s, { style: cols[i].right ? "CellRight" : "Cell", bold: head })}</w:tc>`;
  const row = (r: string[], head: boolean) => `<w:tr><w:trPr><w:cantSplit/>${head ? "<w:tblHeader/>" : ""}</w:trPr>${cols.map((_, i) => cell(r[i] ?? "", i, head)).join("")}</w:tr>`;
  return `<w:tbl><w:tblPr><w:tblW w:w="${WIDE}" w:type="dxa"/><w:tblBorders>${EDGE}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="85" w:type="dxa"/><w:right w:w="85" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${w.map((n) => `<w:gridCol w:w="${n}"/>`).join("")}</w:tblGrid>${cols.some((c) => c.s) ? row(cols.map((c) => c.s), true) : ""}${rows.map((r) => row(r, false)).join("")}</w:tbl>${para("", { style: "After" })}`;
}
const NEXT = "<w:keepNext/>";
/** Two places beside each other, a line to sign on over each. `keep`: on the page of what follows. */
function signs(who: string[][], keep: boolean): string {
  const out: string[] = [], half = Math.round(WIDE / 2), hold = keep ? NEXT : "", cell = (l: string[] | undefined) => `<w:tc><w:tcPr><w:tcW w:w="${half}" w:type="dxa"/></w:tcPr>${l ? l.map((s, i) => para(s, { style: "Cell", own: i ? hold : `${hold}<w:pBdr><w:top w:val="single" w:sz="4" w:space="3" w:color="111111"/></w:pBdr><w:spacing w:before="700" w:after="0"/><w:ind w:right="400"/>` })).join("") : para("", { style: "Cell", own: hold })}</w:tc>`;
  for (let i = 0; i < who.length; i += 2) out.push(`<w:tr><w:trPr><w:cantSplit/></w:trPr>${cell(who[i].length ? who[i] : [""])}${cell(who[i + 1])}</w:tr>`);
  return `<w:tbl><w:tblPr><w:tblW w:w="${WIDE}" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid><w:gridCol w:w="${half}"/><w:gridCol w:w="${half}"/></w:tblGrid>${out.join("")}</w:tbl>${para("", { style: "After", own: hold })}`;
}
/** A signature never stands alone on a page: the two paragraphs before it, and a line after it, stay with it. */
function blockXml(b: Block, i: number, all: Block[]): string {
  const keep = b.t === "signs" ? all[i + 1]?.t === "p" : all[i + 1]?.t === "signs" || (all[i + 1]?.t === "p" && all[i + 2]?.t === "signs");
  switch (b.t) {
    case "title": return `${para(b.s, { style: "Title" })}${b.sub ? para(b.sub, { style: "Sub" }) : ""}`; case "h": return para(b.s, { style: "Heading1" }); case "n": return para(b.s, { style: "Point", tab: b.no });
    case "p": return para(b.s, { style: b.mid ? "Middle" : b.in ? "Resolution" : b.small ? "Small" : undefined, own: keep ? NEXT : "" }); case "table": return table(b.cols, b.rows); case "signs": return signs(b.who, keep); case "break": return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
  }
}
const style = (id: string, name: string, p: string, r = "", more = "") => `<w:style w:type="paragraph"${id === "Normal" ? ' w:default="1"' : ' w:customStyle="1"'} w:styleId="${id}"><w:name w:val="${name}"/>${id === "Normal" ? "" : '<w:basedOn w:val="Normal"/>'}${more}<w:qFormat/>${p ? `<w:pPr>${p}</w:pPr>` : ""}${r ? `<w:rPr>${r}</w:rPr>` : ""}</w:style>`;
const size = (half: number) => `<w:sz w:val="${half}"/><w:szCs w:val="${half}"/>`, B = "<w:b/><w:bCs/>";
const STYLES = `${X}<w:styles xmlns:w="${MAIN}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Nirmala UI"/>${size(21)}<w:lang w:val="en-IN" w:bidi="hi-IN"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>${[
  style("Normal", "Normal", ""), style("Title", "Paper title", '<w:keepNext/><w:spacing w:before="160" w:after="40"/><w:jc w:val="center"/>', `${B}${size(26)}`), style("Sub", "Under the title", '<w:spacing w:after="200"/><w:jc w:val="center"/>'), style("Heading1", "Paper heading", '<w:keepNext/><w:spacing w:before="220" w:after="60"/><w:outlineLvl w:val="0"/>', `${B}${size(22)}`),
  style("Middle", "Middle", '<w:jc w:val="center"/>'), style("Small", "Small", "", size(17)), style("Resolution", "Resolution", '<w:ind w:left="360"/>'), style("Point", "Point", '<w:tabs><w:tab w:val="left" w:pos="480"/></w:tabs><w:spacing w:after="100"/><w:ind w:left="480" w:hanging="480"/>'), style("Cell", "Cell", '<w:spacing w:before="30" w:after="30" w:line="240" w:lineRule="auto"/>', size(19)), style("CellRight", "Cell right", '<w:spacing w:before="30" w:after="30" w:line="240" w:lineRule="auto"/><w:jc w:val="right"/>', size(19)),
  style("After", "After a table", '<w:spacing w:after="60" w:line="120" w:lineRule="auto"/>', size(8)), style("Company", "Company", '<w:spacing w:after="20"/><w:jc w:val="center"/>', `${B}${size(28)}`), style("Address", "Address", '<w:spacing w:after="0"/><w:jc w:val="center"/>', size(17)), style("Foot", "Foot", '<w:tabs><w:tab w:val="right" w:pos="' + WIDE + '"/></w:tabs><w:spacing w:after="0"/>', `<w:color w:val="555555"/>${size(15)}`),
].join("")}</w:styles>`;
const field = (code: string) => `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ${code} </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`;

export function docxOf(d: Doc, at = new Date()): Buffer {
  const [name = "", ...lines] = d.head, last = '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="6" w:color="111111"/></w:pBdr><w:spacing w:after="200"/>';
  const head = `${para(name, { style: "Company", own: lines.length ? "" : last })}${lines.map((l, i) => para(l, { style: "Address", own: i === lines.length - 1 ? last : "" })).join("")}`;
  const body = `${X}<w:document xmlns:w="${MAIN}" xmlns:r="${REL}"><w:body>${head}${d.blocks.map(blockXml).join("")}<w:sectPr><w:footerReference w:type="default" r:id="rId2"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1021" w:right="1021" w:bottom="1134" w:left="1021" w:header="567" w:footer="510" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const foot = `${X}<w:ftr xmlns:w="${MAIN}"><w:p><w:pPr><w:pStyle w:val="Foot"/></w:pPr>${runs(d.foot)}<w:r><w:tab/></w:r>${run("Page ", false, false)}${field("PAGE")}${run(" of ", false, false)}${field("NUMPAGES")}</w:p></w:ftr>`, DOC = "application/vnd.openxmlformats-officedocument.wordprocessingml";
  return zipOf([
    { name: "[Content_Types].xml", data: `${X}<Types xmlns="${PK}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${DOC}.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${DOC}.styles+xml"/><Override PartName="/word/footer1.xml" ContentType="${DOC}.footer+xml"/><Override PartName="/word/settings.xml" ContentType="${DOC}.settings+xml"/></Types>` },
    { name: "_rels/.rels", data: `${X}<Relationships xmlns="${PK}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="word/document.xml"/></Relationships>` },
    { name: "word/document.xml", data: body }, { name: "word/_rels/document.xml.rels", data: `${X}<Relationships xmlns="${PK}/relationships"><Relationship Id="rId1" Type="${REL}/styles" Target="styles.xml"/><Relationship Id="rId2" Type="${REL}/footer" Target="footer1.xml"/><Relationship Id="rId3" Type="${REL}/settings" Target="settings.xml"/></Relationships>` },
    { name: "word/styles.xml", data: STYLES }, { name: "word/footer1.xml", data: foot },
    // Without this line Word opens the paper in its "compatibility mode".
    { name: "word/settings.xml", data: `${X}<w:settings xmlns:w="${MAIN}"><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>` },
  ], at);
}
