// An Excel file (XLSX) and a ZIP, made by hand because the app has no package for them. What a sheet needs for a CA: headings, amounts as
// real numbers with the Indian commas, dates as real dates, bold totals, column widths, and the first rows that stay on top. No formulas
// and nothing that runs. Server only (node:zlib). Tested in sheet-read.test.mjs: what is written here is read back by lib/sheet-read.ts.
import { deflateRawSync } from "node:zlib";

/** p = paise, d = "YYYY-MM-DD", n = a plain number, t = text; b = bold, big = a title, w = the text may break into lines */
export type OutCell = string | null | { p: number; b?: boolean } | { d: string; b?: boolean } | { n: number; b?: boolean } | { t: string; b?: boolean; big?: boolean; w?: boolean };
export type OutSheet = { name: string; /** width of each column in letters */ cols: number[]; rows: OutCell[][]; /** so many rows stay on top while scrolling */ top?: number };

const CRC = /* @__PURE__ */ (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
export function crc32(b: Uint8Array): number { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

export type ZipFile = { name: string; data: Uint8Array | string; /** photos and PDFs are packed already */ plain?: boolean };
/** Files in one ZIP. Names may have folders ("bills/INV-1.pdf") and letters of every language. */
export function zipOf(files: ZipFile[], at = new Date()): Buffer {
  const parts: Buffer[] = [], list: Buffer[] = []; let pos = 0;
  const time = (at.getHours() << 11) | (at.getMinutes() << 5) | (at.getSeconds() >> 1), day = ((Math.max(1980, at.getFullYear()) - 1980) << 9) | ((at.getMonth() + 1) << 5) | at.getDate();
  for (const f of files) {
    const raw = typeof f.data === "string" ? Buffer.from(f.data, "utf8") : Buffer.from(f.data.buffer, f.data.byteOffset, f.data.byteLength), name = Buffer.from(f.name, "utf8"), small = f.plain ? null : deflateRawSync(raw), way = small && small.length < raw.length ? 8 : 0, body = way ? (small as Buffer) : raw, crc = crc32(raw);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(way, 8); h.writeUInt16LE(time, 10); h.writeUInt16LE(day, 12); h.writeUInt32LE(crc, 14); h.writeUInt32LE(body.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(name.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); h.copy(c, 8, 6, 30); c.writeUInt32LE(pos, 42);
    parts.push(h, name, body); list.push(c, name); pos += h.length + name.length + body.length;
  }
  const dir = Buffer.concat(list), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(pos, 16);
  return Buffer.concat([...parts, dir, end]);
}

const esc = (s: string) => s.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const colName = (i: number): string => (i < 26 ? "" : colName(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26));
const serialOf = (day: string) => Math.round((Date.parse(`${day}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 86400_000);
/** Names of sheets: no signs that Excel refuses, 31 letters, none twice. */
const sheetNames = (sheets: OutSheet[]) => { const seen = new Set<string>(); return sheets.map((s, i) => { const base = s.name.replace(/[[\]:*?/\\']/g, " ").replace(/\s+/g, " ").trim().slice(0, 28) || `Sheet ${i + 1}`; let n = base; for (let k = 2; seen.has(n.toLowerCase()); k++) n = `${base} ${k}`; seen.add(n.toLowerCase()); return n; }); };

/* cell styles, by their place in styles.xml */
const ST = { text: 0, bold: 1, amount: 2, amountB: 3, date: 4, dateB: 5, big: 6, wrap: 7, wrapB: 8 };
const INDIA = "[&gt;=10000000]##\\,##\\,##\\,##0.00;[&gt;=100000]##\\,##\\,##0.00;#,##0.00";
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="${INDIA}"/><numFmt numFmtId="165" formatCode="dd\\-mm\\-yyyy"/></numFmts><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="9">${([[0, 0], [0, 1], [164, 0], [164, 1], [165, 0], [165, 1], [0, 2], [0, 0, 1], [0, 1, 1]] as [number, number, number?][]).map(([f, b, w]) => `<xf numFmtId="${f}" fontId="${b}" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"${w ? ' applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>' : "/>"}`).join("")}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

function cellXml(c: OutCell, ref: string): string {
  if (c === null || c === "") return "";
  const num = (n: number, s: number) => `<c r="${ref}" s="${s}"><v>${n}</v></c>`, text = (t: string, s: number) => (t ? `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${esc(t.slice(0, 32_000))}</t></is></c>` : "");
  if (typeof c === "string") return text(c, ST.text);
  if ("p" in c) return num(Math.round(c.p) / 100, c.b ? ST.amountB : ST.amount); if ("n" in c) return num(c.n, c.b ? ST.bold : ST.text);
  if ("d" in c) return /^\d{4}-\d{2}-\d{2}$/.test(c.d) ? num(serialOf(c.d), c.b ? ST.dateB : ST.date) : text(c.d, ST.text);
  return text(c.t, c.big ? ST.big : c.w ? (c.b ? ST.wrapB : ST.wrap) : c.b ? ST.bold : ST.text);
}
export function xlsxOf(sheets: OutSheet[], at = new Date()): Buffer {
  const names = sheetNames(sheets), X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships", MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main", PK = "http://schemas.openxmlformats.org/package/2006";
  const one = (s: OutSheet) => `${X}<worksheet xmlns="${MAIN}"><sheetViews><sheetView workbookViewId="0">${s.top ? `<pane ySplit="${s.top}" topLeftCell="A${s.top + 1}" activePane="bottomLeft" state="frozen"/>` : ""}</sheetView></sheetViews><cols>${s.cols.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols><sheetData>${s.rows.map((r, i) => `<row r="${i + 1}">${r.map((c, k) => cellXml(c, `${colName(k)}${i + 1}`)).join("")}</row>`).join("")}</sheetData><pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="${s.cols.reduce((a, w) => a + w, 0) > 110 ? "landscape" : "portrait"}" fitToHeight="0"/></worksheet>`;
  return zipOf([
    { name: "[Content_Types].xml", data: `${X}<Types xmlns="${PK}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${names.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>` },
    { name: "_rels/.rels", data: `${X}<Relationships xmlns="${PK}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { name: "xl/workbook.xml", data: `${X}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets>${names.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>` },
    { name: "xl/_rels/workbook.xml.rels", data: `${X}<Relationships xmlns="${PK}/relationships">${names.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${names.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>` },
    { name: "xl/styles.xml", data: STYLES },
    ...sheets.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: one(s) })),
  ], at);
}
