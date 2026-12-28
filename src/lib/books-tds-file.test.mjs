// The statement of a quarter as a text file and as tables. The places of the fields are those of the published layout (version 1.2 of
// 22 July 2026, lib/books-law.ts): FH 18, BH 72, CD 30, DD 45 fields. Run: node --test src/lib/books-tds-file.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const F = await jiti.import("./books-tds-file.ts"), T = await jiti.import("./books-tds.ts"), P = await jiti.import("./books-print.ts"), S = await jiti.import("./books-setup.ts");

const rs = (n) => n * 100, PERSON = "TSTPA0001A", CO = "TSTCA0003C";
const payer = { ...S.NO_TDS, tan: "TSTA01234B", pan: "TSTFA0002B", name: "TEST Traders", entity: "firm", gstin: "07TSTFA0002B1Z5", person: "TEST Owner One", role: "Partner", ppan: PERSON, flat: "Shop 12", road: "Main Road", area: "TEST Bazaar", district: "New Delhi", state: "07", pin: "110001", email: "test@example.com", phone: "9000000001" };
const cut = (n, o) => ({ id: `tds:${n}`, form: "140", co: false, party: `n:p${n}`, name: `TEST Payee ${n}`, pan: PERSON, type: "own", kind: "rent", code: "1009", day: "2026-07-05", cut_day: "2026-07-05", paise: rs(60000), bp: 1000, tax: rs(6000), flag: "", cert: "", entry: "", challan: "a", ...o });
const challan = (id, o) => ({ id, day: "2026-08-06", bsr: "0001234", serial: "00007", tax_paise: rs(12000), interest_paise: rs(180), fee_paise: 0, other_paise: rs(20), minor: "200", form: "140", covers: [], entry: "", voucher_id: null, note: "", created_at: "", created_by_name: "", ...o });
const stat = (rows, challans, form = "140", q = 2) => T.statementsOf(rows, challans, {}, 2026, q, "2026-12-28").find((s) => s.form === form), read = (txt) => txt.split("\r\n").slice(0, -1).map((l) => ["", ...l.split("^")]);
const X = { y: 2026, today: "2026-12-28", last: "" };

test("Form 140: every line has its number of fields, and the figures stand in their places", () => {
  const rows = [cut(1), cut(2, { challan: "b", code: "1024", kind: "contract", co: true, type: "co", pan: CO, bp: 200, paise: rs(50000), tax: rs(1000), day: "2026-08-31", cut_day: "2026-09-02" }), cut(3, { code: "1027", kind: "fees", pan: "", flag: "C", bp: 2000, tax: rs(12000) }), cut(4, { challan: "", code: "1023", kind: "transport", flag: "T", bp: 0, tax: 0, paise: rs(40000.5) }), cut(5, { flag: "A", cert: "TESTCERT01", bp: 125, tax: rs(750) }), cut(6, { flag: "B", cert: "D000000001202627TSTA01234B", bp: 0, tax: 0, challan: "" })];
  const s = stat(rows, [challan("b", { day: "2026-10-06", serial: "00031", tax_paise: rs(1000), interest_paise: 0, other_paise: 0 }), challan("a", { tax_paise: rs(20000) })]), txt = F.statementFile(s, payer, { ...X, last: "123456789012345" }), l = read(txt); assert.deepEqual(F.fileStops(s, payer, "2026-12-28"), []);
  assert.ok(txt.endsWith("\r\n")); assert.equal(txt.split("\r\n").length - 1, 2 + 2 + 6); assert.deepEqual(l.map((x) => x[2]), ["FH", "BH", "CD", "DD", "DD", "DD", "DD", "DD", "CD", "DD"]); assert.deepEqual(l.map((x) => x.length - 1), [18, 72, 30, 45, 45, 45, 45, 45, 30, 45]); l.forEach((x, i) => assert.equal(x[1], String(i + 1)));
  const [fh, bh, c1, d1, , d5] = l; assert.deepEqual(fh.slice(3, 11), ["NS1", "R", "28122026", "26122802", "D", "TSTA01234B", "1", "Shubhora"]);
  assert.deepEqual([4, 5, 9, 13, 15, 16, 17, 18, 19, 20, 21, 23, 24, 25, 26, 27, 28, 29, 30, 32].map((k) => bh[k]), ["2", "140", "123456789012345", "TSTA01234B", "TSTFA0002B", "202728", "202627", "Q2", "TEST Traders", "INDIA", "Shop 12", "Main Road", "TEST Bazaar", "New Delhi", "09", "110001", "test@example.com", "91", "9000000001", "F"]);
  assert.deepEqual([33, 34, 35, 40, 41, 42, 43, 44, 45, 47, 52, 59, 69].map((k) => bh[k]), ["TEST Owner One", "Partner", "Shop 12", "09", "110001", "test@example.com", "INDIA", "91", "9000000001", "21200.00", "Y", PERSON, "07TSTFA0002B1Z5"]);
  assert.deepEqual([3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 15, 17, 19, 21, 22, 23, 24, 25].map((k) => c1[k]), ["1", "1", "5", "N", "20000.00", "180.00", "0.00", "20.00", "20200.00", "C", "0001234", "00007", "06082026", "18750.00", "18750.00", "200", "180.00", "20.00"]);
  assert.deepEqual([3, 4, 5, 6, 8, 9, 15, 18, 19, 20, 24, 25, 27, 28, 32].map((k) => d1[k]), ["1", "1", "1", "O", PERSON, "TEST Payee 1", "1009", "Y", "05072026", "60000.00", "6000.00", "6000.00", "05072026", "10.0000", ""]);
  const by = (name) => l.find((x) => x[9] === name); assert.deepEqual([by("TEST Payee 3")[8], by("TEST Payee 3")[32], by("TEST Payee 3")[28]], ["PANNOTAVBL", "C", "20.0000"]); assert.deepEqual([d5[9], d5[33], d5[28], d5[31]], ["TEST Payee 5", "TESTCERT01", "1.2500", ""]);
  const t = by("TEST Payee 4"); assert.deepEqual([5, 18, 20, 24, 27, 28, 32].map((k) => t[k]), ["1", "N", "40000.50", "0.00", "", "0.0000", "T"]); assert.equal(by("TEST Payee 6")[31], "D000000001202627TSTA01234B"); assert.equal(by("TEST Payee 6")[33], "");
  const last = l[9]; assert.deepEqual([4, 5, 9, 19, 27].map((k) => last[k]), ["6", "2", "TEST Payee 2", "31082026", "02092026"]); assert.equal(l[8][4], "2"); assert.equal(read(F.statementFile(s, payer, X))[1][52], "N");
  for (const line of txt.split("\r\n")) assert.ok(/^[\x20-\x7e]*$/.test(line));
});

test("nothing deducted, only reported: one nil challan on the last day of the quarter", () => {
  const s = stat([cut(1, { challan: "", kind: "transport", code: "1023", flag: "T", bp: 0, tax: 0 })], []), l = read(F.statementFile(s, payer, X)); assert.deepEqual(F.fileStops(s, payer, "2026-12-28"), []);
  assert.deepEqual([4, 5, 6, 8, 12, 13, 15, 17, 19, 21, 23].map((k) => l[2][k]), ["1", "1", "Y", "0.00", "0.00", "", "", "", "30092026", "0.00", ""]); assert.equal(l[1][47], "0.00"); assert.equal(l[3][5], "1");
});

test("Form 138 without rate and with the day of the deposit; Form 143 with the kind of buyer", () => {
  const w = stat([cut(1, { form: "138", kind: "salary", code: "1002", bp: 0, challan: "a" })], [challan("a", { form: "138" })], "138"), l = read(F.statementFile(w, payer, X)), d = l[3]; assert.equal(l[0][3], "SL1"); assert.equal(l[1][5], "138");
  assert.deepEqual([8, 15, 19, 20, 22, 23, 24, 25, 27, 28, 29, 31, 32].map((k) => d[k]), [PERSON, "1002", "05072026", "60000.00", "", "", "6000.00", "6000.00", "05072026", "", "06082026", "", ""]); assert.ok(F.hasFile({ form: "138", q: 3 }) && !F.hasFile({ form: "138", q: 4 }) && F.hasFile({ form: "140", q: 4 }) && !F.hasFile({ form: "141", q: 1 }));
  const low = stat([cut(1, { form: "138", kind: "salary", code: "1002", pan: "", flag: "C" })], [challan("a", { form: "138" })], "138"); assert.match(F.fileStops(low, payer, "2026-12-28")[0].en, /at least 20 %/);
  const c = stat([cut(1, { form: "143", kind: "scrap", code: "1073", bp: 200, tax: rs(1200) }), cut(2, { form: "143", kind: "scrap", code: "1073", pan: "", type: "co", flag: "C", bp: 500, tax: rs(3000) }), cut(3, { form: "143", pan: "TSTFA0002B", type: "other", kind: "scrap", code: "1073", bp: 200, tax: rs(1200) })], [challan("a", { form: "143" })], "143"), k = read(F.statementFile(c, payer, X));
  assert.equal(k[0][3], "TC1"); assert.deepEqual([11, 12, 13, 14, 15, 28, 31].map((n) => k[3][n]), ["N", "2", "", "N", "1073", "2.0000", ""]); assert.deepEqual([k[4][12], k[4][32], k[5][12]], ["1", "C", "7"]);
});

test("the file is not made while something is missing, and it says what", () => {
  const has = (s, p, re, today = "2026-12-28") => { const x = F.fileStops(s, p, today); assert.ok(x.some((m) => re.test(m.en) && /[ऀ-ॿ]/.test(m.hi)), JSON.stringify(x)); }, ok = stat([cut(1)], [challan("a")]);
  has(ok, { ...payer, tan: "" }, /TAN/); has(ok, { ...payer, person: "राम" }, /who signs/); has(ok, { ...payer, email: "a@b" }, /e-mail/); has(ok, { ...payer, phone: "" }, /mobile/); has(ok, { ...payer, pin: "012345" }, /PIN/); has(ok, { ...payer, state: "" }, /state/); has(ok, payer, /runs until 30 September 2026/, "2026-09-30");
  has(stat([cut(1, { challan: "" })], []), payer, /not on a challan yet: TEST Payee 1/); has(stat([cut(1)], [challan("a", { bsr: "" })]), payer, /BSR/); has(stat([cut(1, { name: "मोहन लाल" })], [challan("a")]), payer, /English letters: मोहन लाल/); has(stat([cut(1, { flag: "A", cert: "x" })], [challan("a")]), payer, /certificate/); has(stat([cut(1, { flag: "T", pan: "", tax: 0 })], [challan("a")]), payer, /transporter/);
});

test("the tables: register, challans, statement and Form 141 add up, in both languages, and become sheets", () => {
  const rows = [cut(1), cut(2, { tax: rs(500), challan: "" }), cut(3, { form: "141", kind: "rent141", code: "", challan: "" }), cut(4, { tax: 0, flag: "T", challan: "", kind: "transport" })], cs = [challan("a")], s = stat(rows, cs);
  const all = [F.registerReport(rows, cs, "2026-04-01", "2027-03-31"), F.challanReport(cs, rows, "2026-04-01", "2027-03-31"), F.statementReport(s, 2026), F.form141Report(rows, cs, "2026-04-01", "2027-03-31")];
  for (const r of all) { assert.ok(r.title.en && r.title.hi); for (const x of r.rows) assert.equal(x.c.length, r.cols.length, r.key); for (const c of r.cols) assert.ok(c.hi); }
  const last = (r) => r.rows[r.rows.length - 1].c; assert.equal(last(all[0])[7], rs(12500)); assert.equal(last(all[1])[8], rs(12200)); assert.equal(last(all[1])[9], rs(6000)); assert.deepEqual([last(all[2])[5], last(all[2])[6], last(all[2])[9]], [rs(180000), rs(6500), rs(6000)]); assert.equal(all[3].rows.length, 2);
  assert.match(JSON.stringify(all[2].rows), /Not deposited yet/); assert.equal(all[2].rows.filter((r) => r.s === "head").length, 2); assert.ok(all[0].notes.length > 5);
  const sheets = P.sheetsOf({ name: "TEST Traders", lines: [], today: "2026-12-28", parts: all, sign: "" }); assert.equal(sheets.length, 4); assert.ok(P.printHtml({ name: "TEST Traders", lines: [], today: "2026-12-28", parts: all, sign: "" }).includes("Not audited"));
  assert.equal(F.fileNameTxt({ form: "140", q: 2 }, 2026), "140RQ2_2026-27.txt"); assert.ok(!/\bfiled on\b/i.test(JSON.stringify(all)));
});
