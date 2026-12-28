// The statement of any bank: the same eight lines, printed in more than twenty ways, must come out the same.
// Run: node --test src/lib/books-bank-read.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
import { csvOf, htmlOf, LINES, SHAPES, withBal, xlsOf, xml2003 } from "./books-bank-sample.mjs";

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const { amountIn, colsOf, dayIn, headingOf, readStatement, whatIsNew } = await jiti.import("./books-bank-read.ts");
const { readSheetFile } = await jiti.import("./sheet-read.ts");
const TODAY = "2026-12-28", from = (file) => { const f = readSheetFile(Buffer.isBuffer(file) ? file : Buffer.from(file)); assert.ok(f.ok, f.why); return readStatement(f.sheets, TODAY); };
const core = (rows) => rows.map((r) => [r.day, r.paise]), bare = (s) => s.replace(/\s+/g, "");
/** The cells as they come out of the file: ="…" is only the way a CSV writes a text. */
const cells = (rows) => rows.map((r) => r.map((c) => (typeof c === "string" ? c.replace(/^="(.*)"$/, "$1") : c)));

test("a date as banks write it", () => {
  for (const s of ["01/04/2026", "1/4/26", "01-04-2026", "01.04.2026", "1 Apr 2026", "01-APR-2026", "01-Apr-26", "01APR2026", "1st April 2026", "Apr 1, 2026", "2026-04-01", "2026-04-01 10:05:00", "01/04/2026 10:05:00 AM", "20260401", "01-Apr'26"]) assert.equal(dayIn(s), "2026-04-01", s);
  for (const s of ["", "31/02/2026", "12345.00", "Total", "1,234.00", "99/99/9999", "12-34", "633412345671"]) assert.equal(dayIn(s), "", s);
  assert.equal(dayIn("4/13/2026", "mdy"), "2026-04-13"); assert.equal(dayIn(46113, "dmy", true), "2026-04-01"); assert.equal(dayIn(46113), "");
});
test("an amount as banks write it", () => {
  const is = (s, p, side = 0) => assert.deepEqual(amountIn(s), { p, side }, String(s));
  is("1,23,456.50", 12345650); is("₹ 500", 50000); is("Rs.500.5", 50050); is("INR 25,000.00", 2500000); is("500.00 Dr", 50000, -1); is("500.00(Cr)", 50000, 1); is("500.00 (Dr)", 50000, -1); is("25000.00Cr", 2500000, 1); is("1,234.00 Cr.", 123400, 1); is("Cr 20", 2000, 1); is("(500.00)", -50000); is("-500", -50000); is("500.00-", -50000); is("+7.1", 710); is(".50", 50); is(12.345, 1235); is("0.00", 0); is(-3.2, -320);
  for (const s of ["", "-", "N/A", "12/11/2026", "12 34", "abc 12", "1.2.3", "TEST 500"]) assert.equal(amountIn(s), null, s);
});
test("headings: what each one is", () => {
  const is = { "Txn Date": "day", "Txn Posted Date": "day", "Value Dt": "vday", "Value Dat": "vday", "Chq./Ref.No.": "ref", "Cheque Details": "ref", "Transaction ID": "ref", "Withdrawal Amt.": "out", "DR": "out", "Deposit Amount (INR )": "in", "CR": "in", "Withdrawal (Dr)/Deposit (Cr)": "amount", "Transaction Amount(INR)": "amount", "Cr/Dr": "side", "Debit/Credit": "side", "Closing Balance": "bal", "BAL": "bal", "Transaction Remarks": "text", "Narration": "text", "Date of Birth": "", "S No.": "", "SOL": "", "Branch Code": "", "Opening Date": "" };
  for (const [h, k] of Object.entries(is)) assert.equal(headingOf(h), k, h);
  assert.equal(colsOf(["Date", "Narration", "Balance"]), null, "no amount, no statement"); assert.equal(colsOf(["TEST ROAD", "Debit", "Credit"]), null);
});
test("every bank's shape gives the same lines, and the balances agree", () => {
  for (const [name, make] of Object.entries(SHAPES)) {
    const s = readStatement([{ name: "", rows: cells(make(LINES)) }], TODAY); assert.ok(s.ok, `${name}: ${s.why}`);
    assert.deepEqual(core(s.rows), core(LINES), name); assert.equal(s.holes.length, 0, name); assert.equal(s.checked, LINES.length - 1, name); assert.equal(s.odd, 0, name); assert.equal(s.from, "2026-11-01", name); assert.equal(s.to, "2026-11-30", name);
    const od = /^Overdraft/.test(name) ? 5_00_000_00 : 0; assert.equal(s.open, 25_000_00 - od, name); assert.equal(s.close, LINES[LINES.length - 1].bal - od, name);
    s.rows.forEach((r, i) => assert.ok(bare(r.text).includes(bare(LINES[i].text)), `${name}: words of line ${i + 1}: ${r.text}`));
  }
});
test("the account's number is found above the lines", () => { for (const n of ["HDFC (Excel)", "SBI (text named .xls)", "ICICI (Excel)", "Axis (CSV)", "Kotak (two Dr/Cr)"]) assert.equal(readStatement([{ name: "", rows: SHAPES[n](LINES) }], TODAY).no, "5678", n); assert.equal(readStatement([{ name: "", rows: SHAPES.PNB(LINES) }], TODAY).no, ""); });
test("through every kind of file", () => {
  const want = core(LINES);
  for (const [name, make] of Object.entries(SHAPES)) {
    const rows = make(LINES), files = { csv: csvOf(rows), tab: csvOf(rows, "\t"), page: htmlOf(cells(rows)), xls: xlsOf(cells(rows)), xml: xml2003(cells(rows)) };
    for (const [kind, file] of Object.entries(files)) { const s = from(file); assert.ok(s.ok, `${name} as ${kind}: ${s.why}`); assert.deepEqual(core(s.rows), want, `${name} as ${kind}`); assert.equal(s.holes.length, 0, `${name} as ${kind}`); }
  }
});
test("a number in the date column under the lines is no date; the summary of the bank is no line", () => { const rows = SHAPES["HDFC (Excel)"](LINES), s = readStatement([{ name: "", rows }], TODAY); assert.equal(s.rows.length, LINES.length); assert.equal(s.close, LINES[LINES.length - 1].bal); });
test("a missing line is seen, and so is a statement that ends in the middle", () => {
  const rows = SHAPES.PNB(LINES); rows.splice(4, 1); const s = readStatement([{ name: "", rows }], TODAY); assert.ok(s.ok); assert.deepEqual(s.holes, [{ after: "2026-11-02", before: "2026-11-07", paise: -5_000_00 }]);
  const none = readStatement([{ name: "", rows: SHAPES.PNB([]) }], TODAY); assert.equal(none.ok, false); assert.equal(none.why, "none");
});
test("lines of tomorrow are not taken", () => { const L = withBal(0, [["2026-12-27", "a", "", 100], ["2026-12-28", "b", "", 200], ["2026-12-29", "c", "", 300]]), s = readStatement([{ name: "", rows: SHAPES.PNB(L) }], TODAY); assert.equal(s.rows.length, 2); assert.equal(s.odd, 1); });
test("no heading: the first rows are shown, and the owner's choice of columns reads it", () => {
  const rows = SHAPES.PNB(LINES).slice(1), no = readStatement([{ name: "S1", rows: [["TEST BANK"], ...rows] }], TODAY); assert.equal(no.ok, false); assert.equal(no.why, "columns"); assert.equal(no.sample[0].at, 1); assert.equal(no.sample[0].rows[0][0], "01/11/2026");
  const s = readStatement([{ name: "S1", rows: [["TEST BANK"], ...rows] }], TODAY, { sheet: 0, head: 0, cols: { day: 0, out: 2, in: 3, bal: 4, text: 5 } }); assert.ok(s.ok); assert.deepEqual(core(s.rows), core(LINES));
});
test("without balances the lines still come, in the order of the days", () => { const rows = SHAPES["Newest first"](LINES).map((r) => r.slice(0, 4)), s = readStatement([{ name: "", rows }], TODAY); assert.deepEqual(core(s.rows).map((r) => r[0]), LINES.map((r) => r.day)); assert.equal(s.open, null); assert.equal(s.checked, 0); });

/* ---------------- the same statement twice ---------------- */

const keep = (fresh, had = []) => [...had, ...fresh.map((f, i) => ({ id: `k${had.length + i}`, day: f.day, paise: f.paise, n: f.n, text: f.text, ref: f.ref, bal: f.bal }))];
test("the same statement twice adds nothing, in whatever shape it comes the second time", () => {
  const first = whatIsNew([], readStatement([{ name: "", rows: SHAPES["HDFC (Excel)"](LINES) }], TODAY).rows); assert.equal(first.fresh.length, LINES.length); const kept = keep(first.fresh);
  for (const [name, make] of Object.entries(SHAPES)) { if (/^Overdraft/.test(name)) continue; const again = whatIsNew(kept, readStatement([{ name: "", rows: cells(make(LINES)) }], TODAY).rows); assert.equal(again.fresh.length, 0, name); assert.equal(again.same.length, LINES.length, name); assert.equal(new Set(again.same.map((s) => s.id)).size, LINES.length, name); }
});
test("equal amounts on one day are counted, not swallowed", () => {
  const all = withBal(0, [["2026-11-05", "UPI/TEST A/633400000001", "", 500_00], ["2026-11-05", "UPI/TEST B/633400000002", "", 500_00], ["2026-11-05", "UPI/TEST C/633400000003", "", 500_00], ["2026-11-06", "UPI/TEST D/633400000004", "", 500_00]]);
  const noon = whatIsNew([], all.slice(0, 2)), kept = keep(noon.fresh); assert.deepEqual(noon.fresh.map((f) => f.n), [1, 2]);
  const night = whatIsNew(kept, all); assert.deepEqual(night.fresh.map((f) => [f.text, f.n]), [["UPI/TEST C/633400000003", 3], ["UPI/TEST D/633400000004", 1]]); assert.equal(whatIsNew(keep(night.fresh, kept), all).fresh.length, 0);
  // Another shape, without balances and with other words: the count of the day still holds.
  const other = all.map((r) => ({ ...r, bal: null, text: "BY TRANSFER", ref: "" })); assert.equal(whatIsNew(keep(night.fresh, kept), other).fresh.length, 0); assert.equal(whatIsNew(kept, other).fresh.length, 2);
});
test("a file that an American Excel had open: 1 December is not 12 January", () => {
  const L = withBal(10_000_00, [["2026-11-30", "A", "", 100_00], ["2026-12-01", "B", "", -50_00], ["2026-12-02", "C", "", 70_00], ["2026-12-12", "D", "", 5_00], ["2026-12-13", "E", "", -7_00], ["2026-12-27", "F", "", 9_00]]), two = (n) => String(n).padStart(2, "0");
  // It takes 01/12/2026 for 12 January and keeps 13/12/2026 as a text; both stand in one column.
  const seen = (day) => { const [y, m, d] = day.split("-"); return Number(d) <= 12 ? `${y}-${two(Number(d))}-${two(Number(m))}` : `${d}/${m}/${y}`; }, sheet = (rows, more = []) => readStatement([{ name: "", rows: [["Date", "Narration", "Debit", "Credit", "Balance"], ...rows.map((r) => [seen(r.day), r.text, r.paise < 0 ? -r.paise / 100 : "", r.paise > 0 ? r.paise / 100 : "", r.bal / 100]), ...more] }], TODAY);
  const s = sheet(L); assert.deepEqual(core(s.rows), core(L)); assert.equal(s.turned, "fixed"); assert.equal(s.odd, 0);
  // The bank's own dates, cells or words, stay as they are.
  const own = readStatement([{ name: "", rows: [["Date", "Narration", "Debit", "Credit", "Balance"], ...L.map((r) => [r.day, r.text, r.paise < 0 ? -r.paise / 100 : "", r.paise > 0 ? r.paise / 100 : "", r.bal / 100])] }], TODAY); assert.deepEqual(core(own.rows), core(L)); assert.equal(own.turned, undefined);
  // Only the first days of a month: all became dates on the 12th. Nothing in the file proves it, so it is said.
  const few = L.filter((r) => r.day >= "2026-12-01" && r.day <= "2026-12-12").concat(withBal(0, [["2026-12-05", "G", "", 3_00], ["2026-12-08", "H", "", 3_00]])).sort((a, b) => (a.day < b.day ? -1 : 1)), t = sheet(few); assert.equal(t.turned, "maybe"); assert.ok(t.rows.every((r) => r.day.endsWith("-12")));
  for (const [name, make] of Object.entries(SHAPES)) assert.equal(readStatement([{ name: "", rows: cells(make(LINES)) }], TODAY).turned, undefined, name);
});
test("a minus in the column of withdrawals is money that came back; a column of only minuses is money that went", () => {
  const L = withBal(1000_00, [["2026-11-01", "A", "", -500_00], ["2026-11-02", "REVERSAL A", "", 500_00], ["2026-11-03", "B", "", -200_00], ["2026-11-04", "C", "", 900_00], ["2026-11-05", "CHQ RETURN C", "", -900_00]]);
  const rows = [["Date", "Narration", "Withdrawal", "Deposit", "Balance"], ["01/11/2026", "A", 500, "", 500], ["02/11/2026", "REVERSAL A", -500, "", 1000], ["03/11/2026", "B", 200, "", 800], ["04/11/2026", "C", "", 900, 1700], ["05/11/2026", "CHQ RETURN C", "", -900, 800]], s = readStatement([{ name: "", rows }], TODAY); assert.deepEqual(core(s.rows), core(L)); assert.deepEqual(s.holes, []);
  const bare0 = readStatement([{ name: "", rows: rows.map((r) => r.slice(0, 4)) }], TODAY); assert.deepEqual(core(bare0.rows), core(L), "also when no balance is printed");
  const all = readStatement([{ name: "", rows: [["Date", "Narration", "Withdrawal", "Deposit", "Balance"], ["01/11/2026", "A", -500, "", 500], ["03/11/2026", "B", -200, "", 300], ["04/11/2026", "C", "", 900, 1200], ["", "Total", 700, 900, ""]] }], TODAY); assert.deepEqual(core(all.rows), [["2026-11-01", -500_00], ["2026-11-03", -200_00], ["2026-11-04", 900_00]]);
});
test("a file that begins in the middle of a day: its line of the same amount is another payment", () => {
  const day = withBal(1000_00, [["2026-11-05", "UPI/TEST RAM", "", 500_00], ["2026-11-05", "UPI/TEST SHYAM", "", 500_00], ["2026-11-06", "UPI/TEST SITA", "", 500_00]]), kept = [{ id: "k1", day: day[0].day, paise: 500_00, n: 1, text: day[0].text, ref: "", bal: day[0].bal }];
  const got = whatIsNew(kept, day.slice(1)); assert.deepEqual(got.fresh.map((f) => [f.text, f.n]), [["UPI/TEST SHYAM", 2], ["UPI/TEST SITA", 1]]); assert.equal(got.same.length, 0);
  // The whole day in other words, balances printed: one by one the same. Without a balance the count of the day decides, as before.
  const both = day.slice(0, 2).map((r, i) => ({ id: `k${i}`, day: r.day, paise: r.paise, n: i + 1, text: r.text, ref: "", bal: r.bal })); assert.equal(whatIsNew(both, day.slice(0, 2).map((r) => ({ ...r, text: "BY TRANSFER" }))).fresh.length, 0);
  assert.equal(whatIsNew(kept, [{ ...day[1], bal: null }]).fresh.length, 0);
});
test("money back on the next day with the same balance is a line of its own", () => {
  const all = withBal(1000_00, [["2026-11-05", "UPI/TEST A/633400000001", "", -500_00], ["2026-11-06", "REV UPI/TEST A/633400000001", "", 500_00], ["2026-11-06", "UPI/TEST A/633400000009", "", -500_00]]), kept = keep(whatIsNew([], all.slice(0, 1)).fresh), next = whatIsNew(kept, all.slice(1));
  assert.equal(next.fresh.length, 2); assert.equal(next.same.length, 0);
});
test("the day of the payment in one file, the day of booking in the other: one line", () => { const a = { day: "2026-11-05", text: "UPI/TEST A/633400000001", ref: "", paise: 700_00, bal: 1700_00 }, kept = keep(whatIsNew([], [a]).fresh); assert.equal(whatIsNew(kept, [{ ...a, day: "2026-11-06" }]).fresh.length, 0); assert.equal(whatIsNew(kept, [{ ...a, day: "2026-11-06", bal: 2400_00 }]).fresh.length, 1); });
