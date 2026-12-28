// A table out of a file that a bank or an office gives: CSV and other text, "Excel" files that are really a web page or XML, XLSX, and the
// old XLS. The app has no package for this, so it is read here by hand. Only the values are read: no formula is worked out, nothing inside
// the file is run or fetched. A date comes out as "2026-12-28" (with the time behind it when there is one), whatever it looked like in
// Excel. What cannot be read reliably (a PDF, a photo, a file with a password) is said, not guessed. Server only. Tested in sheet-read.test.mjs.
import { inflateRawSync } from "node:zlib";

/** "" = an empty cell */
export type Cell = string | number;
export type Sheet = { name: string; rows: Cell[][] };
export type ReadWhy = "pdf" | "photo" | "locked" | "big" | "unknown" | "broken" | "empty";
export type SheetFile = { ok: true; kind: "text" | "html" | "xml" | "xlsx" | "xls"; sheets: Sheet[] } | { ok: false; why: ReadWhy };

export const SHEET_MAX = 8 * 1024 * 1024;
/** One part of a file unpacked, the rows of one sheet, the columns of one row. */
const OUT_MAX = 64 * 1024 * 1024, ROWS = 40_000, COLS = 80, SHEETS = 8;

export function readSheetFile(buf: Buffer): SheetFile {
  if (buf.length > SHEET_MAX) return { ok: false, why: "big" }; if (buf.length < 4) return { ok: false, why: "empty" };
  const head = buf.subarray(0, 1024).toString("latin1");
  if (head.slice(0, 1024).includes("%PDF-")) return { ok: false, why: "pdf" };
  if (/^(\x89PNG|\xff\xd8\xff|GIF8|RIFF....WEBP|II\*\0|MM\0\*|....ftyp(heic|heix|mif1|avif))/.test(head)) return { ok: false, why: "photo" };
  try {
    const got: SheetFile = buf.readUInt32BE(0) === 0x504b0304 ? xlsx(buf) : buf.readUInt32BE(0) === 0xd0cf11e0 ? xls(oleBook(buf)) : buf[0] === 9 && [0, 2, 4, 8].includes(buf[1]) && buf[3] === 0 ? xls(buf) : textFile(buf);
    if (!got.ok) return got;
    const sheets = got.sheets.filter((s) => s.rows.some((r) => r.some((c) => c !== "")));
    return sheets.length ? { ...got, sheets } : { ok: false, why: "empty" };
  } catch (e) { return { ok: false, why: e instanceof Refuse ? e.why : "broken" }; }
}
class Refuse extends Error { constructor(readonly why: ReadWhy) { super(why); } }

/** Rows by their number → a plain list; a hole of any size becomes one empty row. */
function listOf(rows: Map<number, Cell[]>): Cell[][] {
  const out: Cell[][] = []; let last = -1;
  for (const n of [...rows.keys()].sort((a, b) => a - b)) { if (out.length && n > last + 1) out.push([]); const r = rows.get(n) as Cell[]; for (let i = 0; i < r.length; i++) if (r[i] === undefined) r[i] = ""; out.push(r); last = n; }
  return out;
}

/* ---------------- dates that are numbers ---------------- */

const DATE_IDS = new Set([14, 15, 16, 17, 22, 27, 28, 29, 30, 31, 34, 35, 36, 50, 51, 52, 53, 54, 55, 56, 57, 58]);
/** Does a number format show a date? Words in quotes, colours and currency signs do not count. */
export function isDateFormat(id: number, code: string | undefined): boolean {
  if (code === undefined) return DATE_IDS.has(id);
  return /[dy]/i.test(code.replace(/"[^"]*"|\\.|\[[^\]]*\]|_.|\*./g, "").replace(/general|standard/gi, ""));
}
/** Excel's day number → "2026-12-28", or "2026-12-28 14:05:00". Outside every calendar it stays a number. */
export function serialDay(n: number, from1904 = false): Cell {
  if (!(n >= 1) || n > 2_900_000) return n;
  const ms = Date.UTC(1899, 11, 30) + Math.round((n + (from1904 ? 1462 : 0)) * 86400) * 1000, s = new Date(ms).toISOString();
  return s.slice(11, 19) === "00:00:00" ? s.slice(0, 10) : `${s.slice(0, 10)} ${s.slice(11, 19)}`;
}

/* ---------------- text: CSV, TSV ---------------- */

function decode(buf: Buffer): string {
  if (buf[0] === 0xff && buf[1] === 0xfe) return buf.subarray(2).toString("utf16le");
  if (buf[0] === 0xfe && buf[1] === 0xff) return Buffer.from(buf.subarray(2, buf.length - (buf.length % 2))).swap16().toString("utf16le");
  let zero = 0; const n = Math.min(400, buf.length); for (let i = 1; i < n; i += 2) if (buf[i] === 0) zero++;
  if (zero > n / 4) return buf.toString("utf16le");
  try { return new TextDecoder("utf-8", { fatal: true }).decode(buf); } catch { return new TextDecoder("windows-1252").decode(buf); }
}
function textFile(buf: Buffer): SheetFile {
  const text = decode(buf).replace(/^\ufeff/, ""), start = text.slice(0, 4000);
  if ((start.match(/[\x00-\x08\x0e-\x1f]/g)?.length ?? 0) > start.length / 50) return { ok: false, why: "unknown" };
  if (/^\s*</.test(start) || /<table[\s>]/i.test(text)) {
    if (/<(\w+:)?Workbook[\s>]/.test(start)) return { ok: true, kind: "xml", sheets: xmlBook(text) };
    return /<table[\s>]/i.test(text) ? { ok: true, kind: "html", sheets: htmlTables(text) } : { ok: false, why: "unknown" };
  }
  const sep = separatorOf(text); if (!sep) return { ok: false, why: "unknown" };
  return { ok: true, kind: "text", sheets: [{ name: "", rows: splitText(text, sep, ROWS) }] };
}
/** The sign between the columns: the one that cuts most lines into the same number of parts. */
export function separatorOf(text: string): string {
  let best = "", most = 0;
  for (const sep of ["\t", ",", ";", "|"]) {
    const count = new Map<number, number>(); for (const r of splitText(text.slice(0, 60_000), sep, 300)) if (r.length >= 3) count.set(r.length, (count.get(r.length) ?? 0) + 1);
    const score = Math.max(0, ...[...count].map(([n, k]) => (k > 1 ? k * Math.min(n, 12) : 0))); if (score > most) { most = score; best = sep; }
  }
  return best;
}
export function splitText(text: string, sep: string, most: number): string[][] {
  const out: string[][] = []; let row: string[] = [], cell = "", quoted = false, started = false;
  const put = () => { const c = cell.trim(); if (row.length < COLS) row.push(/^="?.*"?$/.test(c) ? c.replace(/^="?/, "").replace(/"$/, "").trim() : c); cell = ""; started = false; };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) { if (ch !== '"') cell += ch; else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; continue; }
    if (ch === '"' && (!started || cell.trim() === "=" || cell.trim() === "")) { quoted = true; started = true; if (cell.trim() !== "=") cell = ""; continue; }
    if (ch === sep) { put(); continue; }
    if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; put(); out.push(row); row = []; if (out.length >= most) return out; continue; }
    cell += ch; started = true;
  }
  if (cell || row.length) { put(); out.push(row); }
  return out;
}

/* ---------------- tags: the web page, the XML book, the parts of an XLSX ---------------- */

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rupee: "₹" };
const plain = (s: string) => (s.includes("&") ? s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, k: string) => { if (k[0] !== "#") return NAMED[k.toLowerCase()] ?? m; const n = k[1] === "x" || k[1] === "X" ? parseInt(k.slice(2), 16) : Number(k.slice(1)); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ""; }) : s);
type OnTag = (name: string, attrs: string, open: boolean, close: boolean) => void;
/** Goes through the tags in order. The name comes without its prefix (x:row → row). */
function scan(xml: string, onTag: OnTag, onText: (s: string) => void): void {
  for (let i = 0; i < xml.length;) {
    const a = xml.indexOf("<", i); if (a < 0) { onText(plain(xml.slice(i))); return; }
    if (a > i) onText(plain(xml.slice(i, a)));
    if (xml.startsWith("<!--", a)) { const e = xml.indexOf("-->", a + 4); i = e < 0 ? xml.length : e + 3; continue; }
    if (xml.startsWith("<![CDATA[", a)) { const e = xml.indexOf("]]>", a + 9), z = e < 0 ? xml.length : e; onText(xml.slice(a + 9, z)); i = z + 3; continue; }
    let e = xml.indexOf(">", a + 1); if (e < 0) return;
    // A ">" inside a quoted value does not end the tag.
    for (let k = 0; k < 20 && (xml.slice(a, e).split('"').length & 1) === 0; k++) { const f = xml.indexOf(">", e + 1); if (f < 0) break; e = f; }
    const shut = xml[a + 1] === "/", body = xml.slice(a + (shut ? 2 : 1), e), m = /^(?:[\w.-]+:)?([\w.-]+)/.exec(body); i = e + 1; if (!m) continue;
    const name = m[1]; if (shut) onTag(name, "", false, true); else onTag(name, body.slice(m[0].length), true, body.endsWith("/"));
  }
}
const ATTR = new Map<string, RegExp>();
function attr(attrs: string, name: string): string | undefined {
  let re = ATTR.get(name); if (!re) { re = new RegExp(`(?:^|\\s)(?:[\\w.-]+:)?${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>/]+))`, "i"); ATTR.set(name, re); }
  const m = re.exec(attrs); return m ? plain(m[1] ?? m[2] ?? m[3] ?? "") : undefined;
}
const tidy = (s: string) => s.replace(/[\s\u00a0]+/g, " ").trim();

/** Every table of a web page is a sheet; tables inside tables stand by themselves. At the end all rows together, for a page that keeps its headings in one table and the lines in another. */
function htmlTables(html: string): Sheet[] {
  type T = { rows: Cell[][]; row: string[] | null; cell: string | null; span: number };
  const done: T[] = [], open: T[] = [], all: Cell[][] = []; let mute = "";
  const endCell = (t: T) => { if (t.cell === null) return; if (!t.row) t.row = []; if (t.row.length < COLS) { t.row.push(tidy(t.cell)); for (let i = 1; i < t.span && t.row.length < COLS; i++) t.row.push(""); } t.cell = null; };
  const endRow = (t: T) => { endCell(t); if (t.row && t.rows.length < ROWS) { t.rows.push(t.row); all.push(t.row); } t.row = null; };
  scan(html, (raw, attrs, opens, closes) => {
    const name = raw.toLowerCase(); if (mute) { if (name === mute && closes) mute = ""; return; }
    if (opens && !closes && (name === "script" || name === "style" || name === "title")) { mute = name; return; }
    const t = open[open.length - 1];
    if (name === "table") { if (opens) { const n: T = { rows: [], row: null, cell: null, span: 1 }; open.push(n); done.push(n); } else if (t) { endRow(t); open.pop(); } return; }
    if (!t) return;
    if (name === "tr") { endRow(t); if (opens) t.row = []; }
    else if (name === "td" || name === "th") { endCell(t); if (opens) { t.cell = ""; t.span = Math.min(COLS, Math.max(1, Number(attr(attrs, "colspan")) || 1)); } }
    else if (name === "br" || name === "p" || name === "div") { if (t.cell !== null) t.cell += " "; }
  }, (s) => { const t = open[open.length - 1]; if (!mute && t?.cell !== null && t?.cell !== undefined) t.cell += s; });
  for (const t of open) endRow(t);
  const own = done.filter((t) => t.rows.length > 1).slice(0, 200).map((t, i) => ({ name: `table ${i + 1}`, rows: t.rows }));
  return own.length > 1 ? [...own, { name: "all", rows: all.slice(0, ROWS) }] : own.length ? own : [{ name: "all", rows: all.slice(0, ROWS) }];
}

/** The XML that Excel 2003 wrote, still given by some banks as ".xls". */
function xmlBook(xml: string): Sheet[] {
  const out: Sheet[] = []; let rows = new Map<number, Cell[]>(), r = -1, c = -1, type = "", text = "", data = false;
  scan(xml, (name, attrs, opens, closes) => {
    if (name === "Worksheet") { if (opens) { rows = new Map(); r = -1; if (out.length < SHEETS) out.push({ name: attr(attrs, "Name") ?? "", rows: [] }); } else if (out.length) out[out.length - 1].rows = listOf(rows); }
    else if (name === "Row" && opens) { r = Number(attr(attrs, "Index")) - 1 || r + 1; c = -1; if (rows.size < ROWS) rows.set(r, []); }
    else if (name === "Cell" && opens) { const at = Number(attr(attrs, "Index")); c = at ? at - 1 : c + 1; }
    else if (name === "Data") {
      if (opens && !closes) { type = attr(attrs, "Type") ?? "String"; text = ""; data = true; return; }
      data = false; const row = rows.get(r); if (!row || c < 0 || c >= COLS) return;
      const n = Number(text); row[c] = type === "Number" && text.trim() && Number.isFinite(n) ? n : type === "DateTime" ? text.trim().replace("T", " ").replace(/\.\d+$/, "").replace(/ 00:00:00$/, "") : tidy(text);
    }
  }, (s) => { if (data) text += s; });
  return out;
}

/* ---------------- XLSX: a zip of XML ---------------- */

function unzip(buf: Buffer): (name: string) => string | null {
  let end = -1; for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new Refuse("broken");
  const files = new Map<string, { at: number; size: number; way: number; locked: boolean }>(); let p = buf.readUInt32LE(end + 16);
  for (let i = buf.readUInt16LE(end + 10); i > 0 && p + 46 <= buf.length && buf.readUInt32LE(p) === 0x02014b50; i--) {
    const n = buf.readUInt16LE(p + 28); files.set(buf.toString("utf8", p + 46, p + 46 + n).replace(/\\/g, "/").replace(/^\//, "").toLowerCase(), { at: buf.readUInt32LE(p + 42), size: buf.readUInt32LE(p + 20), way: buf.readUInt16LE(p + 10), locked: (buf.readUInt16LE(p + 8) & 1) === 1 });
    p += 46 + n + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
  }
  return (name) => {
    const f = files.get(name.toLowerCase()); if (!f) return null; if (f.locked) throw new Refuse("locked");
    const from = f.at + 30 + buf.readUInt16LE(f.at + 26) + buf.readUInt16LE(f.at + 28), raw = buf.subarray(from, from + f.size);
    if (f.way !== 0 && f.way !== 8) throw new Refuse("unknown");
    try { return (f.way === 0 ? raw : inflateRawSync(raw, { maxOutputLength: OUT_MAX })).toString("utf8").replace(/^\ufeff/, ""); } catch (e) { throw new Refuse((e as { code?: string }).code === "ERR_BUFFER_TOO_LARGE" ? "big" : "broken"); }
  };
}
const colOf = (ref: string) => { let n = 0; for (let i = 0; i < ref.length; i++) { const c = ref.charCodeAt(i) & 0xdf; if (c < 65 || c > 90) break; n = n * 26 + c - 64; } return n - 1; };
function xlsx(buf: Buffer): SheetFile {
  const part = unzip(buf), book = part("xl/workbook.xml"); if (!book) return { ok: false, why: "unknown" };
  /* which file is which sheet */
  const rels = new Map<string, string>(), names: { name: string; id: string }[] = []; let from1904 = false;
  scan(part("xl/_rels/workbook.xml.rels") ?? "", (n, a, o) => { if (n === "Relationship" && o) { const t = attr(a, "Target") ?? ""; rels.set(attr(a, "Id") ?? "", t.startsWith("/") ? t.slice(1) : `xl/${t.replace(/^\.\//, "")}`); } }, () => {});
  scan(book, (n, a, o) => { if (n === "workbookPr" && o) from1904 = /^(1|true)$/.test(attr(a, "date1904") ?? ""); if (n === "sheet" && o) names.push({ name: attr(a, "name") ?? "", id: /(?:^|\s)[\w.-]+:id\s*=\s*["']([^"']*)/.exec(a)?.[1] ?? "" }); }, () => {});
  /* texts, and which styles are dates */
  const texts: string[] = []; let cur = "", inT = false, mute = false;
  scan(part("xl/sharedStrings.xml") ?? "", (n, _a, o, c) => { if (n === "si") { if (o && !c) cur = ""; else texts.push(o ? "" : cur); } else if (n === "rPh") mute = o && !c; else if (n === "t") inT = o && !c; }, (s) => { if (inT && !mute) cur += s; });
  const codes = new Map<number, string>(), dates: boolean[] = []; let inXfs = false;
  scan(part("xl/styles.xml") ?? "", (n, a, o, c) => { if (n === "numFmt" && o) codes.set(Number(attr(a, "numFmtId")), attr(a, "formatCode") ?? ""); else if (n === "cellXfs") inXfs = o && !c; else if (n === "xf" && o && inXfs) { const id = Number(attr(a, "numFmtId")) || 0; dates.push(isDateFormat(id, codes.get(id))); } }, () => {});
  const sheets: Sheet[] = [];
  for (const s of names.slice(0, SHEETS)) {
    const xml = part(rels.get(s.id) ?? ""); if (!xml) continue;
    const rows = new Map<number, Cell[]>(); let r = -1, c = -1, row: Cell[] | null = null, type = "", style = 0, val = "", on = false;
    scan(xml, (n, a, o, closed) => {
      if (n === "row" && o) { r = (Number(attr(a, "r")) || r + 2) - 1; c = -1; if (rows.size < ROWS) { row = []; rows.set(r, row); } else row = null; }
      else if (n === "c") {
        if (o) { const ref = attr(a, "r"); c = ref ? colOf(ref) : c + 1; type = attr(a, "t") ?? ""; style = Number(attr(a, "s")) || 0; val = ""; if (!closed) return; }
        if (!row || c < 0 || c >= COLS || val === "") return;
        const num = Number(val);
        row[c] = type === "s" ? tidy(texts[num] ?? "") : type === "" || type === "n" ? (!Number.isFinite(num) ? tidy(val) : dates[style] ? serialDay(num, from1904) : num) : type === "b" ? (val === "1" ? "TRUE" : "FALSE") : type === "e" ? "" : type === "d" ? val.replace("T", " ").replace(/\.\d+Z?$|Z$/, "").replace(/ 00:00:00$/, "") : tidy(val);
      } else if (n === "v" || n === "t") on = o && !closed; else if (n === "f" || n === "rPh") on = false;
    }, (t) => { if (on) val += t; });
    sheets.push({ name: s.name, rows: listOf(rows) });
  }
  return { ok: true, kind: "xlsx", sheets };
}

/* ---------------- the old XLS: records inside a small file system ---------------- */

/** The stream with the workbook out of the old Office container. */
function oleBook(buf: Buffer): Buffer {
  const size = 1 << buf.readUInt16LE(30), mini = 1 << buf.readUInt16LE(32), cutoff = buf.readUInt32LE(56), END = 0xfffffffa, sector = (n: number) => buf.subarray((n + 1) * size, (n + 2) * size), per = size / 4;
  if (size !== 512 && size !== 4096) throw new Refuse("broken");
  /* where each sector goes on */
  const fatAt: number[] = []; for (let i = 0; i < 109; i++) { const n = buf.readUInt32LE(76 + i * 4); if (n < END) fatAt.push(n); }
  for (let d = buf.readUInt32LE(68), k = 0; d < END && k < 4000; k++) { const s = sector(d); if (s.length < size) break; for (let i = 0; i < per - 1; i++) { const n = s.readUInt32LE(i * 4); if (n < END) fatAt.push(n); } d = s.readUInt32LE(size - 4); }
  const next = (n: number) => { const s = fatAt[Math.floor(n / per)]; if (s === undefined) return END; const at = (s + 1) * size + (n % per) * 4; return at + 4 <= buf.length ? buf.readUInt32LE(at) : END; };
  const chain = (first: number) => { const out: Buffer[] = []; let bytes = 0; for (let n = first, k = 0; n < END && k < 200_000; n = next(n), k++) { const s = sector(n); if (!s.length) break; out.push(s); bytes += s.length; if (bytes > OUT_MAX) throw new Refuse("big"); } return Buffer.concat(out); };
  const dir = chain(buf.readUInt32LE(48)), items: { name: string; type: number; at: number; size: number }[] = [];
  for (let p = 0; p + 128 <= dir.length; p += 128) { const n = dir.readUInt16LE(p + 64), type = dir[p + 66]; if (type) items.push({ name: dir.toString("utf16le", p, p + Math.max(0, Math.min(64, n) - 2)), type, at: dir.readUInt32LE(p + 116), size: dir.readUInt32LE(p + 120) }); }
  if (items.some((x) => x.name === "EncryptedPackage" || x.name === "EncryptionInfo")) throw new Refuse("locked");
  const it = items.find((x) => x.type === 2 && /^workbook$/i.test(x.name)) ?? items.find((x) => x.type === 2 && /^book$/i.test(x.name)); if (!it) throw new Refuse("unknown");
  if (it.size >= cutoff) return chain(it.at).subarray(0, it.size);
  const root = items.find((x) => x.type === 5), small = root ? chain(root.at) : Buffer.alloc(0), map = chain(buf.readUInt32LE(60)), out: Buffer[] = [];
  for (let n = it.at, k = 0; n < END && k < 100_000; k++) { out.push(small.subarray(n * mini, (n + 1) * mini)); if ((n + 1) * 4 > map.length) break; n = map.readUInt32LE(n * 4); }
  return Buffer.concat(out).subarray(0, it.size);
}
/** Texts that run over the end of one record into the next: there a new byte says again whether a letter takes one byte or two. */
class Parts {
  private i = 0; private p = 0;
  constructor(private readonly parts: Buffer[]) {}
  private go() { while (this.i < this.parts.length && this.p >= this.parts[this.i].length) { this.i++; this.p = 0; } return this.i < this.parts.length; }
  get more() { return this.go(); }
  u8() { return this.go() ? this.parts[this.i][this.p++] : 0; }
  u16() { return this.u8() + this.u8() * 256; }
  u32() { return this.u16() + this.u16() * 65_536; }
  skip(n: number) { while (n > 0 && this.go()) { const k = Math.min(n, this.parts[this.i].length - this.p); this.p += k; n -= k; } }
  letters(n: number, wide: boolean): string {
    let out = "";
    while (n > 0) {
      if (this.i >= this.parts.length) break;
      if (this.p >= this.parts[this.i].length) { this.i++; this.p = 0; if (this.i >= this.parts.length) break; wide = (this.parts[this.i][this.p++] & 1) === 1; continue; }
      const b = this.parts[this.i], k = Math.min(n, Math.floor((b.length - this.p) / (wide ? 2 : 1))); if (k <= 0) { this.p = b.length; continue; }
      out += b.toString(wide ? "utf16le" : "latin1", this.p, this.p + k * (wide ? 2 : 1)); this.p += k * (wide ? 2 : 1); n -= k;
    }
    return out;
  }
  /** A text of Excel 97 and later. `short`: its length is one byte. */
  text(short = false): string { const n = short ? this.u8() : this.u16(), f = this.u8(), runs = f & 8 ? this.u16() : 0, ext = f & 4 ? this.u32() : 0, s = this.letters(n, (f & 1) === 1); this.skip(runs * 4 + ext); return s; }
}
const rk = (b: Buffer, at: number) => { const v = b.readInt32LE(at); let n: number; if (v & 2) n = v >> 2; else { const f = Buffer.alloc(8); f.writeInt32LE(v & ~3, 4); n = f.readDoubleLE(0); } return v & 1 ? n / 100 : n; };
function xls(buf: Buffer): SheetFile {
  const names = new Map<number, string>(), order: string[] = [], codes = new Map<number, string>(), fmts: number[] = [], sheets: Sheet[] = []; let texts: string[] = [];
  let depth = 0, old = false, from1904 = false, rows: Map<number, Cell[]> | null = null, name = "", wait: { r: number; c: number } | null = null, count = 0;
  const put = (r: number, c: number, v: Cell) => { if (!rows || c >= COLS) return; let row = rows.get(r); if (!row) { if (rows.size >= ROWS) return; row = []; rows.set(r, row); } row[c] = v; };
  const num = (r: number, c: number, xf: number, v: number) => put(r, c, isDateFormat(fmts[xf] ?? 0, codes.get(fmts[xf] ?? 0)) ? serialDay(v, from1904) : v);
  const say = (b: Buffer, at: number, short = false) => { if (!old) return new Parts([b.subarray(at)]).text(short); const n = short ? b[at] : b.readUInt16LE(at), from = at + (short ? 1 : 2); return new TextDecoder("windows-1252").decode(b.subarray(from, from + n)); };
  for (let p = 0; p + 4 <= buf.length;) {
    const at = p, type = buf.readUInt16LE(p), n = buf.readUInt16LE(p + 2), d = buf.subarray(p + 4, p + 4 + n); p += 4 + n;
    if (d.length < n || (type === 0 && n === 0)) break;
    switch (type) {
      case 0x0009: case 0x0209: case 0x0409: throw new Refuse("unknown");   // Excel 2 to 4
      case 0x0809: {
        if (depth++ > 0) break;
        const v = d.readUInt16LE(0), what = d.readUInt16LE(2); old = v !== 0x0600;
        if (what === 0x0010) { rows = new Map(); name = names.get(at) ?? order[count] ?? ""; count++; } break;
      }
      case 0x000a: if (--depth <= 0) { depth = 0; if (rows) { sheets.push({ name, rows: listOf(rows) }); rows = null; } } break;
      case 0x002f: throw new Refuse("locked");
      case 0x0022: from1904 = d.readUInt16LE(0) === 1; break;
      case 0x0085: if (d[5] === 0) { const s = say(d, 6, true); names.set(d.readUInt32LE(0), s); order.push(s); } break;
      case 0x041e: codes.set(d.readUInt16LE(0), old ? say(d, 2, true) : say(d, 2)); break;
      case 0x00e0: fmts.push(d.readUInt16LE(2)); break;
      case 0x00fc: {
        const parts = [d.subarray(8)]; while (p + 4 <= buf.length && buf.readUInt16LE(p) === 0x003c) { const k = buf.readUInt16LE(p + 2); parts.push(buf.subarray(p + 4, p + 4 + k)); p += 4 + k; }
        const r = new Parts(parts), all = d.readUInt32LE(4); texts = []; for (let i = 0; i < all && r.more; i++) texts.push(r.text()); break;
      }
      case 0x00fd: put(d.readUInt16LE(0), d.readUInt16LE(2), tidy(texts[d.readUInt32LE(6)] ?? "")); break;
      case 0x0203: num(d.readUInt16LE(0), d.readUInt16LE(2), d.readUInt16LE(4), d.readDoubleLE(6)); break;
      case 0x027e: num(d.readUInt16LE(0), d.readUInt16LE(2), d.readUInt16LE(4), rk(d, 6)); break;
      case 0x00bd: { const r = d.readUInt16LE(0), c = d.readUInt16LE(2); for (let i = 0; 4 + (i + 1) * 6 + 2 <= d.length; i++) num(r, c + i, d.readUInt16LE(4 + i * 6), rk(d, 6 + i * 6)); break; }
      case 0x0204: case 0x00d6: put(d.readUInt16LE(0), d.readUInt16LE(2), tidy(say(d, 6))); break;
      case 0x0006: { const r = d.readUInt16LE(0), c = d.readUInt16LE(2); if (d.readUInt16LE(12) !== 0xffff) num(r, c, d.readUInt16LE(4), d.readDoubleLE(6)); else if (d[6] === 0) wait = { r, c }; else if (d[6] === 1) put(r, c, d[8] ? "TRUE" : "FALSE"); break; }
      case 0x0207: if (wait) { const parts = [d]; while (!old && p + 4 <= buf.length && buf.readUInt16LE(p) === 0x003c) { const k = buf.readUInt16LE(p + 2); parts.push(buf.subarray(p + 4, p + 4 + k)); p += 4 + k; } put(wait.r, wait.c, tidy(old ? say(d, 0) : new Parts(parts).text())); wait = null; } break;
    }
  }
  if (rows) sheets.push({ name, rows: listOf(rows) });
  return sheets.length ? { ok: true, kind: "xls", sheets: sheets.slice(0, SHEETS) } : { ok: false, why: "unknown" };
}
