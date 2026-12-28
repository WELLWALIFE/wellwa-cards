// Files that banks give, read without a package: every kind gives the same cells back, and what cannot be read is said.
// Run: node --test src/lib/sheet-read.test.mjs
// Beside these made-up files the reader was tried on workbooks other programs wrote: Microsoft's own .XLS sample and six official .xlsx
// files of Protean, whose cells were compared one by one with another reader's list (docs/ca-books.md).
import { test } from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import { createJiti } from "jiti";
import { csvOf, htmlOf, LINES, oleOf, SHAPES, xlsOf, xml2003 } from "./books-bank-sample.mjs";

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const { readSheetFile, isDateFormat, serialDay, splitText, separatorOf, SHEET_MAX } = await jiti.import("./sheet-read.ts");
const { xlsxOf, zipOf, crc32, colName } = await jiti.import("./sheet-write.ts");
const read = (b) => { const r = readSheetFile(Buffer.isBuffer(b) ? b : Buffer.from(b)); assert.ok(r.ok, `not read: ${r.why}`); return r; };
const full = (rows) => rows.map((r) => r.map((c) => (typeof c === "string" ? c.replace(/\s+/g, " ").trim() : c))).filter((r) => r.some((c) => c !== ""));
const cut = (rows) => full(rows).map((r) => { const x = [...r]; while (x.length && x[x.length - 1] === "") x.pop(); return x; });

const TABLE = [["दिनांक", "Narration", "Amount"], ["2026-11-01", "UPI-TEST <1> & \"A\"", 1500.5], ["2026-11-02", "किराया, नवंबर", -18250.75], ["2026-11-03", "", 12345678.9], [], ["Total", "", 0.07]];

test("CSV, tabs, semicolons: quotes, commas and new lines inside a cell, and =\"…\" as text", () => {
  for (const sep of [",", "\t", ";", "|"]) assert.deepEqual(cut(read(csvOf([["Date", "What", "Rs"], ["01/11/26", `a${sep}b "c"\nd`, "1,200.00"], ["02/11/26", "x", "5"], ["03/11/26", "y", "6"]], sep)).sheets[0].rows), [["Date", "What", "Rs"], ["01/11/26", `a${sep === "\t" ? " " : sep}b "c" d`, "1,200.00"], ["02/11/26", "x", "5"], ["03/11/26", "y", "6"]], `with ${JSON.stringify(sep)}`);
  assert.deepEqual(splitText('="0012",=" 5",a "b" c,"q""q"\r\nx', ",", 9), [["0012", "5", 'a "b" c', 'q"q'], ["x"]]);
  assert.equal(separatorOf("Address: a, b, c\nDate\tText\tRs\n1\t2\t3\n1\t2\t3\n4\t5\t6"), "\t", "commas of an address do not win");
});
test("letters of every kind of saving: UTF-8 with and without a mark, UTF-16, the old Windows one", () => {
  const rows = [["तारीख़", "ब्योरा", "₹"], ["1", "किराया", "5"], ["2", "चाय", "6"]], t = csvOf(rows, "\t"), le = Buffer.from(t, "utf16le");
  for (const b of [Buffer.from(t), Buffer.from(`\ufeff${t}`), Buffer.concat([Buffer.from([0xff, 0xfe]), le]), Buffer.concat([Buffer.from([0xfe, 0xff]), Buffer.from(le).swap16()]), ]) assert.deepEqual(cut(read(b).sheets[0].rows), rows);
  assert.deepEqual(read(Buffer.from("Date,Caf\xe9,Rs\r\n1,2,3\r\n4,5,6\r\n", "latin1")).sheets[0].rows[0], ["Date", "Café", "Rs"]);
});
test("a web page named .xls: the right table, its signs, no hidden rows", () => {
  const r = read(htmlOf(SHAPES["PNB"](LINES))), s = r.sheets.find((x) => x.rows.length > 5); assert.equal(r.kind, "html"); assert.deepEqual(cut(s.rows), cut(SHAPES["PNB"](LINES)));
  const in2 = read("<table><tr><td colspan=2>A</td><td>x &lt;b&gt; &#8377;5<br>y</td></tr><tr><td>1<table><tr><td>in</td><td>in2</td></tr><tr><td>i3</td></tr></table>2</td><td>3</td></tr></table>").sheets;
  assert.deepEqual(in2[0].rows, [["A", "", "x <b> ₹5 y"], ["12", "3"]]); assert.deepEqual(in2[1].rows, [["in", "in2"], ["i3"]]);
});
test("the XML that Excel 2003 wrote", () => { const r = read(xml2003(TABLE)); assert.equal(r.kind, "xml"); assert.equal(r.sheets[0].name, "Statement"); assert.deepEqual(cut(r.sheets[0].rows), cut(TABLE)); });
test("an XLSX written here is read back the same: dates, paise, Hindi, two sheets with one name", () => {
  const rows = TABLE.map((r) => r.map((c) => (typeof c === "number" ? { p: Math.round(c * 100) } : /^\d{4}-/.test(c) ? { d: c } : c || null))), r = read(xlsxOf([{ name: "Bank: [1]", cols: [12, 40, 16], rows, top: 1 }, { name: "Bank  1", cols: [10], rows: [[{ t: "TEST", b: true, big: true }], [{ n: 7 }, { t: "a\nb", w: true }]] }]));
  assert.equal(r.kind, "xlsx"); assert.deepEqual(r.sheets.map((s) => s.name), ["Bank 1", "Bank 1 2"]); assert.deepEqual(cut(r.sheets[0].rows), cut(TABLE)); assert.deepEqual(cut(r.sheets[1].rows), [["TEST"], [7, "a b"]]);
});
test("the old .xls: texts cut in the middle, whole and broken numbers, dates, results of formulas, small files", () => {
  const rows = [...TABLE, [{ f: 99.5 }, { f: "sum" }], ["x".repeat(3000) + "ह".repeat(900), "after"]], want = cut([...TABLE, [99.5, "sum"], ["x".repeat(3000) + "ह".repeat(900), "after"]]);
  for (const cutAt of [8224, 61, 50, 33]) { const r = read(xlsOf(rows, { cut: cutAt })); assert.equal(r.kind, "xls"); assert.equal(r.sheets[0].name, "Statement"); assert.deepEqual(cut(r.sheets[0].rows), want, `records of ${cutAt}`); }
  assert.deepEqual(cut(read(xlsOf(TABLE, { small: true })).sheets[0].rows), cut(TABLE), "in the little sectors");
  assert.deepEqual(cut(read(xlsOf(SHAPES["HDFC (Excel)"](LINES))).sheets[0].rows), cut(SHAPES["HDFC (Excel)"](LINES)));
  // More than one sector of the file table.
  const many = Array.from({ length: 9000 }, (_, i) => [`T${i}`, i + 0.25]); assert.deepEqual(read(xlsOf(many)).sheets[0].rows, many);
});
test("what cannot be read is said, never half read", () => {
  const why = (b) => { const r = readSheetFile(b); assert.equal(r.ok, false); return r.why; };
  assert.equal(why(Buffer.from("%PDF-1.7 ....")), "pdf"); assert.equal(why(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2])), "photo"); assert.equal(why(Buffer.from("\x89PNG....", "latin1")), "photo");
  assert.equal(why(Buffer.alloc(0)), "empty"); assert.equal(why(Buffer.alloc(SHEET_MAX + 1)), "big"); assert.equal(why(Buffer.from("just some words\nand more")), "unknown");
  assert.equal(why(oleOf({ EncryptedPackage: Buffer.alloc(5000), EncryptionInfo: Buffer.alloc(200) })), "locked"); assert.equal(why(xlsOf(TABLE, { locked: true })), "locked"); assert.equal(why(oleOf({ WordDocument: Buffer.alloc(5000) })), "unknown");
  assert.equal(why(zipOf([{ name: "word/document.xml", data: "<a/>" }])), "unknown", "a Word file");
  const good = xlsxOf([{ name: "a", cols: [5], rows: [["x", "y"]] }]); assert.equal(why(good.subarray(0, good.length - 40)), "broken"); assert.equal(why(Buffer.concat([Buffer.from("PK\x03\x04", "latin1"), Buffer.alloc(300, 7)])), "broken");
  for (let i = 0; i < 60; i++) { const b = Buffer.from(xlsOf(TABLE)); for (let k = 0; k < 25; k++) b[(i * 7919 + k * 104729) % b.length] ^= 0xff; const r = readSheetFile(b); assert.ok(r.ok || r.why); }
  // A small file that unpacks into far too much.
  const bomb = zipOf([{ name: "xl/workbook.xml", data: "<workbook><sheets><sheet name='a' r:id='r1'/></sheets></workbook>" }, { name: "xl/_rels/workbook.xml.rels", data: '<Relationships><Relationship Id="r1" Target="worksheets/s.xml"/></Relationships>' }, { name: "xl/worksheets/s.xml", data: Buffer.alloc(70 * 1024 * 1024, 32) }]); assert.ok(bomb.length < 200_000); assert.equal(why(bomb), "big");
});
test("numbers that are dates, and numbers that are not", () => {
  for (const f of ["dd/mm/yyyy", "[$-4009]d mmmm yyyy", "yy-m", 'd"th" mmm']) assert.ok(isDateFormat(200, f), f);
  for (const f of ["General", "0.00", '#,##0.00" Dr"', "[Red]0", '"day "0', "_(* #,##0_)"]) assert.ok(!isDateFormat(200, f), f);
  assert.ok(isDateFormat(14)); assert.ok(!isDateFormat(4)); assert.equal(serialDay(46327), "2026-11-01"); assert.equal(serialDay(46327.5), "2026-11-01 12:00:00"); assert.equal(serialDay(46327 - 1462, true), "2026-11-01"); assert.equal(serialDay(0.5), 0.5);
});
test("the ZIP: the known check sum, names in Hindi, folders", () => {
  assert.equal(crc32(Buffer.from("123456789")), 0xcbf43926); assert.deepEqual([0, 25, 26, 701, 702].map(colName), ["A", "Z", "AA", "ZZ", "AAA"]);
  const z = zipOf([{ name: "बिल/एक.txt", data: "नमस्ते" }, { name: "p.jpg", data: Buffer.from([1, 2, 3]), plain: true }], new Date(2026, 11, 28)); assert.equal(z.readUInt32LE(0), 0x04034b50); assert.ok(z.includes(Buffer.from("बिल/एक.txt"))); assert.ok(z.includes(Buffer.from("नमस्ते")) || z.includes(deflateRawSync(Buffer.from("नमस्ते"))));
});
