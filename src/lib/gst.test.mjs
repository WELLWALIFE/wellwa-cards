// GST: purchases' tax, the month's GSTR-3B, how the credit pays, GSTR-2B matching, and the e-way bill / e-invoice files.
// All names and numbers are made up. Run: node --test src/lib/gst.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const G = await jiti.import("./gst.ts"), M = await jiti.import("./mobile.ts"), R = await jiti.import("./mobile-reports.ts");

const gstin = (first14) => first14 + G.gstinEnd(first14);
const OWN = "07", MINE = gstin("07AAAAA0001A1Z"), NEAR = gstin("07BBBBB0002B1Z"), OTHER = gstin("07CCCCC0003C1Z"), FAR = gstin("27DDDDD0004D1Z");
const NOV = "2026-11", nov = G.monthRange(NOV);
const at = (day) => `${day}T06:30:00.000Z`;   // noon in India
const line = (x = {}) => ({ ...M.cleanLine({ itemId: "", name: "Filter", qty: 1, price: 11800, hsn: "8421" }), gstBp: 1800, ...x });
let n = 0;
const bill = (x = {}) => ({ id: `b${++n}`, kind: "sale", status: "paid", code: `MB/2026-27/${n}`, customer_name: "Asha", customer_phone: "", customer_gstin: "", customer_state: "", lines: [line()], payments: [], discount_paise: 0, total_paise: 0, gst_on: true, created_at: at("2026-11-10"), balance_paise: 0, ...x });
const rows = (taxable, bp = 1800, inter = false, more = {}) => [{ name: "", hsn: "8421", bp, taxable, ...G.taxFor(taxable, bp, inter), credit: true, ...more }];
const gst = (taxable, o = {}) => ({ kind: "tax", inter: false, with: false, rcm: false, rows: rows(taxable, o.bp, o.inter, o.row), ...(o.inter ? { inter: true } : {}), ...(o.rcm ? { rcm: true } : {}), ...(o.no ? { no: o.no } : {}), ...(o.day ? { day: o.day } : {}) });
const book = (x = {}) => { const g = x.gst === undefined ? gst(100000) : x.gst; return { id: `p${++n}`, kind: "purchase", code: "", name: "Sample Traders", gstin: NEAR, no: "INV/1", day: "2026-11-05", total: g ? G.gstSums(g).total : 118000, ...x, gst: g }; };
const doc = (x = {}) => { const { taxable = 100000, bp = 1800, inter = false, ...rest } = x, t = G.taxFor(taxable, bp, inter); return { kind: "inv", gstin: NEAR, name: "SAMPLE TRADERS", no: "INV/1", day: "2026-11-05", pos: "07", value: taxable + G.taxOf(t), cess: 0, rcm: false, itc: true, amend: false, rates: [{ bp, taxable, ...t }], taxable, ...t, ...rest }; };
const H = (igst, cgst, sgst) => ({ igst, cgst, sgst });

test("months", () => {
  assert.equal(G.addMonths("2026-12", 1), "2027-01"); assert.equal(G.addMonths("2026-01", -1), "2025-12"); assert.equal(G.addMonths("2026-11", -11), "2025-12");
  assert.deepEqual(G.monthRange("2028-02"), { from: "2028-02-01", to: "2028-02-29" }); assert.deepEqual(nov, { from: "2026-11-01", to: "2026-11-30" });
  assert.equal(G.workMonth("2026-12-10"), NOV); assert.equal(G.workMonth("2026-12-28"), "2026-12"); assert.equal(G.workMonth("2027-01-05"), "2026-12");
  assert.ok(G.isMonth(NOV) && !G.isMonth("2026-13") && !G.isMonth("26-11"));
});

test("a wrong letter in a GSTIN shows, and tells the state", () => {
  assert.equal(G.gstinLooksWrong(NEAR), false); assert.equal(G.gstinLooksWrong(""), false);
  assert.equal(G.gstinLooksWrong(NEAR.replace("0002", "0003")), true); assert.equal(G.gstinLooksWrong(NEAR.slice(0, 14)), true);
  assert.equal(G.cleanGstin(" 07 bbbbb-0002 "), "07BBBBB0002");
  assert.equal(G.interOf(NEAR, OWN), false); assert.equal(G.interOf(FAR, OWN), true); assert.equal(G.interOf("", OWN), null); assert.equal(G.interOf(FAR, ""), null);
});

test("GST of a purchase from its own lines, typed with or without tax", () => {
  assert.deepEqual(G.taxFor(100050, 1800, false), H(0, 9005, 9005)); assert.deepEqual(G.taxFor(100050, 1800, true), H(18009, 0, 0));
  const ls = [{ name: "Filter", hsn: "84-21", bp: 1800, amount: 118000 }, { name: "Free", bp: 500, amount: 0 }, { name: "Book", bp: 0, amount: 5000 }];
  const w = G.taxRowsFor(ls, { with: true, inter: false });
  assert.deepEqual(w.map((r) => [r.hsn, r.bp, r.taxable, r.cgst, r.sgst, r.igst, r.credit]), [["8421", 1800, 100000, 9000, 9000, 0, true], ["", 0, 5000, 0, 0, 0, true]]);
  assert.deepEqual(G.taxRowsFor(ls, { with: false, inter: true })[0].igst, 21240);
  const g = gst(100000);
  assert.equal(G.billTotalOf(100000, g), 118000);                                   // costs without GST: the supplier is owed the tax too
  assert.equal(G.billTotalOf(118000, { ...g, with: true }), 118000); assert.equal(G.billTotalOf(100000, null), 100000);
  assert.equal(G.billTotalOf(100000, { ...g, rcm: true }), 100000);                 // reverse charge is not paid to the supplier
});

test("what comes from outside is cleaned", () => {
  assert.equal(G.cleanPurchaseGst(null), null); assert.equal(G.cleanPurchaseGst({ kind: "x" }), null); assert.equal(G.cleanPurchaseGst({ kind: "tax", rows: [] }), null);
  assert.deepEqual(G.cleanPurchaseGst({ kind: "none", rows: [{ taxable: 5 }] }), { kind: "none", inter: false, with: true, rcm: false, rows: [] });
  const c = G.cleanPurchaseGst({ kind: "tax", inter: true, rows: [{ hsn: "84.21", bp: 99999, taxable: 1000.4, igst: 180, cgst: 90, sgst: 90 }, { taxable: -5 }], day: "2026-13-40", no: " CN 1 " });
  assert.deepEqual(c.rows, [{ name: "", hsn: "8421", bp: 4000, taxable: 1000, igst: 180, cgst: 0, sgst: 0, credit: true }]); assert.equal(c.no, "CN 1"); assert.ok(!("day" in c));
});

test("typing the tax details: worked out from the lines until a row is changed by hand", () => {
  const ls = [{ name: "Filter", hsn: "8421", bp: 1800, amount: 118000 }], d = { ...G.newTax(), kind: "tax" };
  assert.equal(G.draftGst(G.newTax(), ls, false), null);
  assert.deepEqual(G.draftGst(d, ls, false).rows[0], { name: "Filter", hsn: "8421", bp: 1800, taxable: 100000, igst: 0, cgst: 9000, sgst: 9000, credit: true });
  const hand = { ...d, rows: [{ name: "Filter", hsn: "8421", bp: 1800, taxable: "1,000.50", tax: "", credit: false }, { name: "", hsn: "", bp: 500, taxable: "200", tax: "10.01", credit: true }] };
  assert.deepEqual(G.draftGst(hand, ls, false).rows.map((r) => [r.taxable, r.cgst, r.sgst, r.credit]), [[100050, 9005, 9005, false], [20000, 500, 501, true]]);
  assert.deepEqual(G.draftGst(hand, ls, true).rows.map((r) => r.igst), [18009, 1001]);
  const g = G.draftGst(hand, ls, true); assert.deepEqual(G.draftGst(G.draftOf(g), [], true), g);                 // opened again: the same
  assert.equal(G.draftOf(g).rows[0].tax, ""); assert.equal(G.draftOf(g).rows[1].tax, "10.01");
  assert.equal(G.draftGst({ ...d, kind: "none" }, ls, false).kind, "none"); assert.equal(G.draftGst({ ...d, rows: [] }, ls, false), null);
});

test("the sales of a month: returns off, GST-off bills apart, other states by state, cancelled and estimates never", () => {
  const bills = [
    bill({ customer_gstin: NEAR, customer_state: "07" }),                                            // 100 + 9 + 9
    bill({ lines: [line({ qty: 3, price: 3333 })], discount_paise: 100 }),
    bill({ customer_state: "27", lines: [line({ price: 23600 }), line({ name: "Book", gstBp: 0, price: 5000 })] }),
    bill({ customer_state: "27", customer_gstin: FAR, lines: [line({ price: 11800 })] }),
    bill({ kind: "return", customer_state: "27", lines: [line({ price: 11800 })] }),
    bill({ gst_on: false, lines: [line({ price: 50000 })] }),
    bill({ status: "cancelled" }), bill({ kind: "estimate" }), bill({ created_at: at("2026-12-01") }),
    bill({ created_at: "2026-10-31T19:00:00.000Z", lines: [line({ gstBp: 0, price: 700 })], code: "LONGSHOP/2026-27/1" }),   // half past midnight in India: 1 November
  ];
  const s = G.salesOf(bills, OWN, nov), rep = R.buildMsReport(bills, [], OWN, nov);
  assert.deepEqual([s.bills, s.returns, s.off.count, s.off.value], [5, 1, 1, 50000]);
  assert.equal(s.tax.igst, 3600 + 1800 - 1800); assert.equal(s.nil, 5700);
  assert.deepEqual(s.far, [{ pos: "27", taxable: 20000 - 10000, igst: 3600 - 1800 }]);
  // The same figures as the Reports page, and the lines by rate add up to them to the paisa.
  assert.deepEqual([s.tax.igst, s.tax.cgst, s.tax.sgst], [rep.igst, rep.cgst, rep.sgst]);
  assert.equal(s.tax.taxable + s.nil + 50000, rep.taxable);
  const by = s.byRate.reduce((a, r) => H(a.igst + r.igst, a.cgst + r.cgst, a.sgst + r.sgst), H(0, 0, 0));
  assert.deepEqual(by, H(s.tax.igst, s.tax.cgst, s.tax.sgst)); assert.deepEqual(s.byRate.map((r) => r.bp), [0, 1800]);
  assert.deepEqual(s.long, ["LONGSHOP/2026-27/1"]);
  assert.deepEqual(G.halves([3, 3, 1]).map((x) => [x.cgst, x.sgst]), [[1, 2], [2, 1], [0, 1]]);
});

test("credit pays the tax in the order of the law", () => {
  const cash = (d, c) => G.setOff(d, c).cash;
  assert.deepEqual(cash(H(0, 100, 100), H(0, 60, 60)), H(0, 40, 40));
  assert.deepEqual(cash(H(0, 100, 100), H(150, 0, 0)), H(0, 25, 25));                                // IGST credit half and half
  assert.deepEqual(cash(H(0, 100, 100), H(50, 100, 20)), H(0, 0, 30));                               // … and first where the other credit does not reach
  assert.deepEqual(cash(H(0, 0, 100), H(0, 500, 0)), H(0, 0, 100));                                  // CGST credit never pays SGST
  assert.deepEqual(cash(H(0, 100, 0), H(0, 0, 500)), H(0, 100, 0));
  const all = G.setOff(H(0, 100, 100), H(150, 100, 100));                                             // IGST credit is used up before the others are touched
  assert.deepEqual([all.igst.cgst + all.igst.sgst, all.left.igst, all.left.cgst + all.left.sgst, G.taxOf(all.cash)], [150, 0, 150, 0]);
  const i = G.setOff(H(100, 0, 0), H(0, 80, 50));
  assert.deepEqual([i.cgst.igst, i.sgst.igst, i.left], [80, 20, H(0, 0, 30)]);
  assert.deepEqual(G.setOff(H(-50, 10, 10), H(5, -3, 0)).cash, H(0, 7, 8));                          // a minus never pays or adds
});

test("no other way of using the credit leaves less to pay, and nothing is lost", () => {
  const nums = [0, 1, 3, 6];
  const least = (D, C) => {                                                                            // every way of splitting the IGST credit
    let best = Infinity; const i = Math.min(D.igst, C.igst), rest = C.igst - i, I = D.igst - i, use = Math.min(rest, D.cgst + D.sgst);
    for (let c = 0; c <= use; c++) { const s = use - c; if (c > D.cgst || s > D.sgst) continue;
      const c1 = Math.max(0, C.cgst - (D.cgst - c)), s1 = Math.max(0, C.sgst - (D.sgst - s));
      best = Math.min(best, Math.max(0, D.cgst - c - C.cgst) + Math.max(0, D.sgst - s - C.sgst) + Math.max(0, I - c1 - s1)); }
    return best;
  };
  for (const a of nums) for (const b of nums) for (const c of nums) for (const x of nums) for (const y of nums) for (const z of nums) {
    const D = H(a, b, c), C = H(x, y, z), o = G.setOff(D, C);
    assert.equal(G.taxOf(o.cash), least(D, C), JSON.stringify({ D, C }));
    const used = H(o.igst.igst + o.igst.cgst + o.igst.sgst, o.cgst.cgst + o.cgst.igst, o.sgst.sgst + o.sgst.igst);
    assert.deepEqual(H(used.igst + o.left.igst, used.cgst + o.left.cgst, used.sgst + o.left.sgst), C);
    assert.deepEqual(H(o.igst.igst + o.cgst.igst + o.sgst.igst + o.cash.igst, o.igst.cgst + o.cgst.cgst + o.cash.cgst, o.igst.sgst + o.sgst.sgst + o.cash.sgst), D);
    if (o.left.igst > 0) assert.equal(G.taxOf(o.cash) + G.taxOf({ igst: 0, ...o.cgst, sgst: 0 }) + o.sgst.sgst + o.sgst.igst, 0);
  }
});

test("GSTR-3B from the books: blocked credit, reverse charge, goods sent back, last month's credit, whole rupees", () => {
  const bills = [bill({ lines: [line({ price: 1180000 })] })];                                         // 10,000 + 900 + 900
  const books = [
    book({ gst: gst(400000) }),                                                                        // credit 360 + 360
    book({ no: "F/9", gst: gst(100000, { bp: 500, row: { credit: false } }) }),                        // food: 25 + 25, no credit
    book({ kind: "debit", code: "DN/1", no: "", gst: gst(50000) }),                                    // 45 + 45 taken off
    book({ gstin: FAR, no: "T/7", gst: gst(200000, { inter: true, bp: 500, rcm: true }) }),            // transport, reverse charge: 100 IGST
    book({ gstin: "", no: "44", gst: gst(100000) }), book({ gst: null, no: "45" }),                    // no GSTIN · no details
    book({ gstin: FAR, no: "C/1", gst: { kind: "none", inter: true, with: true, rcm: false, rows: [] }, total: 30000 }),
    book({ no: "D/1", gst: gst(20000, { bp: 0 }) }), book({ day: "2026-12-01", no: "Z/1" }),
  ];
  const s = G.build3b({ month: NOV, bills, books, file: null, basis: "2b", stateCode: OWN, opening: H(1050, 0, 0) });
  assert.equal(s.basis, "books");                                                                      // no file yet: the purchases are used
  const c = s.credit;
  assert.deepEqual(c.a5, H(0, 36000 + 2500 - 4500, 36000 + 2500 - 4500)); assert.deepEqual(c.back, H(0, 4500, 4500)); assert.deepEqual(c.b1, H(0, 2500, 2500));
  assert.deepEqual([c.rcm.taxable, c.rcm.igst], [200000, 10000]); assert.deepEqual(c.a3, H(10000, 0, 0)); assert.deepEqual(c.net, H(10000, 31500, 31500));
  assert.deepEqual([c.none, c.noGstin, c.missing], [{ inter: 30000, intra: 20000 }, 1, 1]);
  // Tax 900 + 900. IGST credit 110.50 goes half and half, then CGST 315 and SGST 315: 529.75 each is left → ₹530 each.
  assert.deepEqual(s.due, H(0, 90000, 90000)); assert.deepEqual(s.used.igst, H(0, 5525, 5525)); assert.deepEqual(s.used.cash, H(0, 52975, 52975));
  assert.deepEqual(s.pay, H(0, 53000, 53000)); assert.deepEqual(s.payRcm, H(10000, 0, 0)); assert.equal(s.toPay, 116000);
  assert.deepEqual([49, 50, 149, 150, -5].map(G.wholeRupee), [0, 100, 100, 200, 0]);
});

test("a month where more came back than was sold pays nothing; more credit given back than there is must be paid", () => {
  const back = G.build3b({ month: NOV, bills: [bill({ kind: "return" })], books: [], file: null, basis: "books", stateCode: OWN, opening: H(0, 0, 0) });
  assert.deepEqual([back.toPay, back.minus], [0, -1800]);
  const s = G.build3b({ month: NOV, bills: [], books: [book({ kind: "debit", no: "", gst: gst(100000) })], file: null, basis: "books", stateCode: OWN, opening: H(0, 5000, 9000) });
  assert.deepEqual(s.pay, H(0, 4000, 0));
});

const file = (docdata, more = {}) => ({ chksum: "x", data: { gstin: MINE, rtnprd: "112026", gendt: "14-12-2026", version: "1.0", docdata, ...more } });
const inv = (x = {}) => ({ inum: "INV/2026-27/0012", dt: "05-11-2026", val: 1180, pos: "07", rev: "N", itcavl: "Y", items: [{ num: 1, rt: 18, txval: 1000, igst: 0, cgst: 90, sgst: 90, cess: 0 }], ...x });
test("the GSTR-2B file is read, and any other file is refused", () => {
  const f = G.read2b(file({
    b2b: [{ ctin: NEAR, trdnm: "SAMPLE TRADERS", supfildt: "10-12-2026", supprd: "112026", inv: [inv({ items: [{ num: 1, rt: 18, txval: "1,000.10", cgst: 90.01, sgst: 90.01 }, { num: 2, rt: 0.25, txval: 100, cgst: 0.13, sgst: 0.13 }] }), inv({ inum: 7, items: undefined, txval: 200, igst: 0, cgst: 18, sgst: 18, itcavl: "N", rev: "Y" })] }],
    cdnr: [{ ctin: FAR, trdnm: "FAR CO", nt: [{ ntnum: "CN-1", dt: "20-11-2026", typ: "C", val: 118, pos: "07", rev: "N", itcavl: "Y", items: [{ rt: 18, txval: 100, igst: 18 }] }, { ntnum: "D-1", dt: "21-11-2026", typ: "D", val: 118, itcavl: "Y", txval: 100, igst: 18 }] }],
    b2ba: [{ ctin: NEAR, inv: [inv({ oinum: "9", oidt: "01-10-2026" })] }], impg: [{ boenum: "1" }, { boenum: "2" }],
  }, { docRejdata: { b2b: [{ ctin: NEAR, inv: [inv()] }] } }));
  assert.deepEqual([f.gstin, f.month, f.made, f.other, f.rejected], [MINE, NOV, "2026-12-14", 2, 1]);
  assert.deepEqual(f.docs.map((d) => [d.kind, d.no, d.day, d.taxable, G.taxOf(d), d.rcm, d.itc, d.amend]), [
    ["inv", "INV/2026-27/0012", "2026-11-05", 110010, 18028, false, true, false], ["inv", "7", "2026-11-05", 20000, 3600, true, false, false],
    ["inv", "INV/2026-27/0012", "2026-11-05", 100000, 18000, false, true, true], ["credit", "CN-1", "2026-11-20", 10000, 1800, false, true, false], ["debit", "D-1", "2026-11-21", 10000, 1800, false, true, false]]);
  assert.deepEqual(f.docs[0].rates.map((r) => r.bp), [1800, 25]);
  assert.deepEqual(G.clean2bDocs(JSON.parse(JSON.stringify(f.docs))), f.docs);                         // kept and read again: the same
  const bare = file({}).data; assert.equal(G.read2b({ data: { ...bare, docdata: undefined, b2b: [{ ctin: NEAR, inv: [inv()] }] } }).docs.length, 1);   // tables straight under data
  for (const bad of [null, [], "x", {}, { gstin: MINE, fp: "112026", b2b: [] }, { version: "1.0.0621", billLists: [] }, { data: { gstin: MINE, rtnprd: "112026" } }]) assert.ok("error" in G.read2b(bad));
  assert.ok("error" in G.read2b(file({ b2b: [{ ctin: NEAR, inv: [inv(), { inum: "9", idt: "05-11-2026", itms: [] }] }] })));   // one bill it cannot read: nothing is taken
  assert.deepEqual(G.read2b(file({})).docs, []);                                                       // a month with no bills
});

const match = (docs, books, more = []) => G.matchMonth(NOV, [{ month: NOV, docs }, ...more], books);
const brief = (rs) => rs.map((r) => [r.state, r.doc?.no ?? null, r.book?.no ?? null, ...r.notes]);
test("the same bill written in different ways is one bill; rounding is not a difference", () => {
  for (const [a, b] of [["INV/2026-27/0012", "inv-2026-27-12"], ["INV/2026-27/0012", "INV 2026-27 / 012"], ["0045", "45"], ["GST/0007", "gst-7"]]) assert.equal(G.billKey(a), G.billKey(b));
  assert.notEqual(G.billKey("1/11"), G.billKey("11/1"));
  assert.deepEqual(brief(match([doc({ no: "INV/2026-27/0012" })], [book({ no: "inv-2026-27-12" })])), [["same", "INV/2026-27/0012", "inv-2026-27-12"]]);
  assert.deepEqual(brief(match([doc({ taxable: 100080 })], [book()])), [["same", "INV/1", "INV/1"]]);        // 80 paise
  const d = match([doc({ taxable: 120000 })], [book()])[0];
  assert.equal(d.state, "diff"); assert.deepEqual(d.off, { taxable: 20000, igst: 0, cgst: 1800, sgst: 1800 });
  // Only the last part was typed: taken with the same money, and pointed out.
  assert.deepEqual(brief(match([doc({ no: "INV/2026-27/0012" })], [book({ no: "12" })])), [["same", "INV/2026-27/0012", "12", "number"]]);
  assert.deepEqual(brief(match([doc({ no: "INV/2026-27/0012", taxable: 90000 })], [book({ no: "12" })])), [["diff", "INV/2026-27/0012", "12", "number"]]);
  // Another number, the same money and day: most likely a slip of the pen.
  assert.deepEqual(brief(match([doc({ no: "A/81" })], [book({ no: "A/18" })])), [["same", "A/81", "A/18", "number"]]);
});

test("a date in another month, a late supplier, and a bill that is in no file", () => {
  assert.deepEqual(brief(match([doc({ day: "2026-10-28" })], [book({ day: "2026-10-28" })])), [["same", "INV/1", "INV/1", "month"]]);
  assert.deepEqual(brief(match([doc({ day: "2026-10-31" })], [book({ day: "2026-11-02" })])), [["same", "INV/1", "INV/1", "month", "date"]]);
  const dec = { month: "2026-12", docs: [doc()] }, late = match([], [book()], [dec]);
  assert.deepEqual(late.map((r) => [r.state, r.where, ...r.notes]), [["onlybook", "2026-12", "later"]]);
  // October's file was read and had nothing: the older bill is shown again; with no October file nothing can be said.
  assert.deepEqual(brief(match([], [book({ day: "2026-10-05" })], [{ month: "2026-10", docs: [] }])), [["onlybook", null, "INV/1", "older"]]);
  assert.deepEqual(match([], [book({ day: "2026-10-05" })]), []);
  assert.deepEqual(brief(match([], [book()])), [["onlybook", null, "INV/1"]]); assert.deepEqual(brief(match([doc()], [])), [["only2b", "INV/1", null]]);
});

test("one number from two suppliers is two bills", () => {
  assert.deepEqual(brief(match([doc({ gstin: OTHER })], [book()])), [["only2b", "INV/1", null, "twin"], ["onlybook", null, "INV/1", "twin"]]);
  assert.deepEqual(brief(match([doc({ gstin: OTHER, taxable: 70000 })], [book()])), [["only2b", "INV/1", null], ["onlybook", null, "INV/1"]]);
  const both = match([doc({ gstin: OTHER, taxable: 70000 }), doc()], [book(), book({ gstin: OTHER, gst: gst(70000) })]);
  assert.deepEqual(both.map((r) => [r.state, r.doc.gstin === r.book.gstin, r.notes.length]), [["same", true, 0], ["same", true, 0]]);
});

test("numbers start again every year, and a monthly bill has the same amount each time", () => {
  const last = book({ day: "2026-02-05", gst: gst(50000) }), now = book();
  const r = match([doc()], [last, now]); assert.equal(r[0].book.id, now.id); assert.equal(r.length, 1);
  assert.deepEqual(brief(match([doc()], [last])), [["only2b", "INV/1", null]]);                         // last year's bill 1 is not this one
  // Rent: OCT/1 came late in November's file, our books have only NOV/1.
  assert.deepEqual(brief(match([doc({ no: "OCT/1", day: "2026-10-01" })], [book({ no: "NOV/1", day: "2026-11-01" })])), [["only2b", "OCT/1", null, "month"], ["onlybook", null, "NOV/1"]]);
  assert.deepEqual(match([doc({ no: "8" }), doc({ no: "7" })], [book({ no: "7" }), book({ no: "8" })]).map((x) => x.doc.no === x.book.no), [true, true]);
});

test("tax details missing, GSTIN missing, IGST on one side, reverse charge, no credit", () => {
  assert.deepEqual(brief(match([doc()], [book({ gst: null, total: 118000 })])), [["fill", "INV/1", "INV/1"]]);
  const f = G.gstFrom2b(doc(), 100000); assert.deepEqual([f.with, f.rows[0].taxable, f.rows[0].cgst, G.gstFrom2b(doc(), 118000).with], [false, 100000, 9000, true]);
  assert.deepEqual(brief(match([doc()], [book({ gstin: "" })])), [["same", "INV/1", "INV/1", "gstin"]]);
  assert.deepEqual(brief(match([doc()], [book({ gstin: "", gst: null, total: 5000 })])), [["only2b", "INV/1", null]]);   // other money: not the same bill
  assert.deepEqual(brief(match([doc(), doc({ gstin: OTHER })], [book({ gstin: "" })])).map((x) => x[0]), ["same", "only2b"]);
  assert.deepEqual(brief(match([doc({ inter: true })], [book()])), [["diff", "INV/1", "INV/1", "heads"]]);
  assert.deepEqual(brief(match([doc({ rcm: true, itc: false })], [book()])), [["same", "INV/1", "INV/1", "noitc", "rcm"]]);
  // A bill without GST, and a small supplier without GSTIN or details, are not expected in the file.
  assert.deepEqual(match([], [book({ gst: { kind: "none", inter: false, with: true, rcm: false, rows: [] }, total: 500 }), book({ gstin: "", gst: null })]), []);
});

test("goods sent back match the supplier's credit note, never a bill", () => {
  const dn = book({ kind: "debit", code: "DN/2026-27/1", no: "", day: "2026-11-20", gst: gst(100000) });
  assert.deepEqual(match([doc({ kind: "credit", no: "CN/4", day: "2026-11-28" })], [dn]).map((r) => [r.state, ...r.notes]), [["same", "date"]]);
  assert.deepEqual(match([doc()], [dn]).map((r) => r.state), ["only2b", "onlybook"]);
  const known = { ...dn, gst: gst(100000, { no: "cn-4", day: "2026-11-28" }) };
  assert.deepEqual(match([doc({ kind: "credit", no: "CN/4", day: "2026-11-28" })], [known]).map((r) => [r.state, r.notes.length]), [["same", 0]]);
});

test("credit from the GSTR-2B file: what is not in our purchases waits, amended and unavailable bills stay out", () => {
  const docs = [doc(), doc({ no: "INV/2", taxable: 200000 }), doc({ no: "INV/3", itc: false }), doc({ no: "INV/4", rcm: true }), doc({ no: "INV/5", amend: true }), doc({ kind: "credit", no: "CN/1", taxable: 10000 })];
  const books = [book({ gst: { ...gst(100000), rows: [...rows(60000), ...rows(40000, 1800, false, { credit: false })] } }), book({ no: "INV/3" })];
  const c = G.creditOf(books, nov, OWN, match(docs, books));
  assert.deepEqual(c.a5, H(0, 9000 + 18000 - 900, 9000 + 18000 - 900)); assert.deepEqual(c.back, H(0, 900, 900));
  assert.deepEqual(c.b1, H(0, 3600, 3600)); assert.deepEqual(c.b2, H(0, 18000, 18000)); assert.deepEqual(c.d2, H(0, 9000, 9000));
  assert.deepEqual(c.net, H(0, 26100 - 3600 - 18000, 26100 - 3600 - 18000)); assert.deepEqual(c.a3, H(0, 0, 0));
});

test("the file for the CA has the summary, every purchase and the match", () => {
  const books = [book(), book({ gst: null, no: "X/2", total: 5000 }), book({ kind: "debit", code: "DN/1", no: "", gst: gst(1000) })], m = match([doc()], books);
  const s = G.build3b({ month: NOV, bills: [bill()], books, file: m, basis: "2b", stateCode: OWN, opening: H(0, 0, 0) }), csv = G.caCsv("My Shop, Delhi", MINE, s, books, m);
  for (const has of ["\"My Shop, Delhi — GST, 2026-11\"", "3.1(a)", "4(A)(5)", "from the GSTR-2B file", "Tax details missing", "Sent back", "Matched", "To be checked by the CA"]) assert.ok(csv.includes(has), has);
  assert.ok(!G.caCsv("S", MINE, s, books, null).includes("Matched"));
  // A business without a name of its own: the app's stand-in for it goes into no file.
  assert.deepEqual(["our business", "हमारी दुकान", "Our Business Hub"].map(G.ownName), ["", "", "Our Business Hub"]); assert.ok(G.caCsv("", MINE, s, books, null).split(/\r?\n/)[0].includes("GST, 2026-11")); assert.ok(!G.caCsv("", MINE, s, books, null).includes("—"));
});

/* ---------------- e-way bill and e-invoice files ---------------- */

const F = await jiti.import("./gst-files.ts"), P = await jiti.import("./papers.ts");
const own = { gstin: MINE, stateCode: OWN }, seller = { legal: "Sample Shop", addr1: "12 Main Road", addr2: "", place: "Delhi", pin: "110001" };
const place = (x = {}) => ({ name: "Sample Traders", addr1: "5 Market (Old)", addr2: "", place: "Delhi", pin: "110006", state: "07", ...x });
const gov = (d, x = {}) => ({ ...F.startGov(d, null), to: place({ state: d.to.gstin.slice(0, 2) || "07" }), ...x, move: { ...F.cleanGov(null).move, km: "12", vehicle: "DL01AB1234", ...(x.move ?? {}) } });
const keys = (ms) => ms.map((m) => m.key);
const b2b = (x = {}) => bill({ code: "MB/2026-27/7", customer_name: "Sample Traders", customer_gstin: NEAR, customer_state: "07", lines: [line({ qty: 3, price: 3333, hsn: "8421" }), line({ name: "फ़िटिंग", hsn: "998719", price: 11800 })], ...x });

test("the e-way bill file: the bill's own figures, and what is missing is asked first", () => {
  const d = F.docOfBill(b2b(), own), g = gov(d);
  assert.deepEqual(keys(F.ewbMissing(d, seller, g)), []);
  const { name, json } = F.ewbFile(d, seller, g), w = json.billLists[0];
  assert.equal(name, "eway-MB-2026-27-7.json"); assert.equal(json.version, "1.0.0621");
  assert.deepEqual([w.supplyType, w.subSupplyType, w.docType, w.docNo, w.docDate, w.transType, w.fromStateCode, w.toStateCode, w.toGstin, w.fromPincode], ["O", 1, "INV", "MB/2026-27/7", "10/11/2026", 1, 7, 7, NEAR, 110001]);
  assert.ok(Math.abs(w.totalValue + w.cgstValue + w.sgstValue + w.igstValue + w.OthValue - w.totInvValue) < 0.005); assert.equal(w.totInvValue, d.total / 100);
  assert.equal(w.toAddr1, "5 Market Old");                                                               // signs the site does not take
  assert.deepEqual(w.itemList.map((i) => [i.itemNo, i.productName, i.hsnCode, i.quantity, i.qtyUnit, i.cgstRate, i.sgstRate, i.igstRate]), [[1, "Filter", "8421", 3, "NOS", 9, 9, 0], [2, "Item 2", "998719", 1, "OTH", 9, 9, 0]]);
  assert.deepEqual([w.transMode, w.vehicleNo, w.vehicleType, w.transDistance, w.mainHsnCode], [1, "DL01AB1234", "R", 12, "8421"]);
  // Only the transporter is known: no vehicle, no mode.
  const t = F.ewbFile(d, seller, gov(d, { move: { vehicle: "", transId: FAR } })).json.billLists[0]; assert.ok(!("transMode" in t)); assert.deepEqual([t.vehicleNo, t.vehicleType, t.transporterId], ["", "", FAR]);
  // Another state, delivered somewhere else.
  const f = F.docOfBill(b2b({ customer_gstin: FAR, customer_state: "27" }), own), x = F.ewbFile(f, seller, gov(f, { ship: place({ name: "", place: "Pune", pin: "411001", state: "27", addr1: "Shop 9" }) })).json.billLists[0];
  assert.deepEqual([x.transType, x.toPlace, x.toPincode, x.toStateCode, x.actualToStateCode, x.igstValue > 0, x.cgstValue, x.itemList[0].igstRate], [2, "Pune", 411001, 27, 27, true, 0, 18]);
  const empty = F.ewbMissing(d, F.cleanSeller(null), F.startGov(d, null));
  assert.deepEqual(keys(empty), ["seller.legal", "seller.addr1", "seller.place", "seller.pin", "to.addr1", "to.place", "to.pin", "move.km", "move.vehicle"]);
  assert.ok(empty.every((m) => m.en && m.hi && !m.stop));
});

test("what the e-way site would refuse is told on the page", () => {
  const d = F.docOfBill(b2b(), own), miss = (o, g = {}) => keys(F.ewbMissing({ ...d, ...o }, seller, gov({ ...d, ...o }, g)));
  assert.deepEqual(miss({ gstin: "" }), ["own"]); assert.deepEqual(miss({ code: "LONGSHOP/2026-27/1" }), ["code"]); assert.deepEqual(miss({ kind: "note" }), ["kind"]);
  assert.deepEqual(miss({ lines: [d.lines[1]] }), ["goods"]);
  assert.deepEqual(miss({}, { to: place({ state: "27" }) }), ["state"]);                                 // CGST + SGST on a bill for another state
  assert.deepEqual(miss({}, { to: place({ addr1: "पुराना बाज़ार" }) }), ["to.addr1"]);                     // the site takes only English letters
  assert.deepEqual(miss({}, { to: place({ pin: "01234" }) }), ["to.pin"]); assert.deepEqual(miss({ lines: [{ ...d.lines[0], hsn: "84" }] }), ["items.0.hsn"]);
  assert.deepEqual(miss({}, { move: { km: "4001" } }), ["move.km"]); assert.deepEqual(miss({}, { move: { mode: "2", vehicle: "" } }), ["move.docNo", "move.docDay"]);
  assert.deepEqual(miss({}, { move: { docDay: "2026-11-01" } }), ["move.docDay"]);
  // A bill with no tax on any line is a bill of supply.
  const z = F.docOfBill(b2b({ customer_gstin: "", customer_state: "", lines: [line({ gstBp: 0 })] }), own), w = F.ewbFile(z, seller, gov(z)).json.billLists[0];
  assert.deepEqual([w.docType, w.toGstin, w.itemList[0].cgstRate], ["BIL", "URP", 0]);
});

test("a challan: no tax rates, the reason in the site's words, the paper's own total; it is never in the month's GST", () => {
  const p = (meta, x = {}) => ({ id: "c", kind: "challan", code: "DC/2026-27/4", status: "open", party_name: "Asha", party_gstin: "", party_state: "", party_address: "9 Lake Road", ship_to: "", lines: [line({ qty: 2 })], discount_paise: 0, gst_on: true, meta, created_at: at("2026-11-12"), ...x });
  const d = F.docOfPaper(p({ purpose: "jobwork", vehicle: "dl 01 ab 1234", transporter: "Fast Cargo" }), own), g = F.startGov(d, null);
  assert.deepEqual([g.to.addr1, g.to.state, g.move.vehicle, g.move.transName, g.items[0].unit], ["9 Lake Road", "07", "DL01AB1234", "Fast Cargo", "NOS"]);
  const w = F.ewbFile(d, seller, gov(d)).json.billLists[0];
  assert.deepEqual([w.docType, w.subSupplyType, w.subSupplyDesc, w.totalValue, w.cgstValue, w.OthValue, w.totInvValue, w.itemList[0].cgstRate], ["CHL", 4, "", 200, 0, 36, 236, 0]);
  assert.deepEqual(["sale", "approval", "returnable", undefined].map((purpose) => { const b = F.ewbFile(F.docOfPaper(p({ purpose }), own), seller, gov(d)).json.billLists[0]; return [b.subSupplyType, b.subSupplyDesc.length > 0 && b.subSupplyDesc.length <= 20]; }), Array(4).fill([8, true]));
  assert.deepEqual(keys(F.irnMissing(d, seller, gov(d))), ["kind", "b2c"]);
  assert.equal(F.startGov(F.docOfPaper(p({}, { ship_to: "Site 4, Rohini" }), own), null).ship.addr1, "Site 4, Rohini");
  assert.deepEqual(P.cleanMeta({ gov: { x: 1 }, gst: { x: 1 }, vehicle: "a" }), { vehicle: "A" });          // never taken from the paper's own form
});

test("the e-invoice file: a customer with a GSTIN, credit notes with their bill, rounding either way", () => {
  const d = F.docOfBill(b2b(), own), g = gov(d);
  assert.deepEqual(keys(F.irnMissing(d, seller, g)), []);
  const [i] = F.irnFile(d, seller, g).json, sum = (k) => Math.round(i.ItemList.reduce((a, x) => a + x[k], 0) * 100) / 100;
  assert.deepEqual([i.Version, i.DocDtls, i.SellerDtls.Stcd, i.BuyerDtls.Pos, i.BuyerDtls.Gstin], ["1.1", { Typ: "INV", No: "MB/2026-27/7", Dt: "10/11/2026" }, "07", "07", NEAR]);
  assert.deepEqual([sum("AssAmt"), sum("CgstAmt"), sum("SgstAmt")], [i.ValDtls.AssVal, i.ValDtls.CgstVal, i.ValDtls.SgstVal]);
  assert.ok(Math.abs(sum("TotItemVal") - i.ValDtls.Discount + i.ValDtls.RndOffAmt - i.ValDtls.TotInvVal) < 0.005);
  assert.deepEqual(i.ItemList.map((x) => [x.SlNo, x.IsServc, x.Unit, x.GstRt]), [["1", "N", "NOS", 18], ["2", "Y", undefined, 18]]);
  assert.ok(!("EwbDtls" in i)); assert.deepEqual(F.irnFile(d, seller, g, true).json[0].EwbDtls, { Distance: 12, TransMode: "1", VehType: "R", VehNo: "DL01AB1234" });
  assert.ok(!("EwbDtls" in F.irnFile(d, seller, { ...g, ship: place() }, true).json[0]));                 // goods go elsewhere: the e-way bill on its own
  const n = F.docOfBill(b2b({ kind: "return", code: "CN/2026-27/2" }), own, { code: "mb/2026-27/7", day: "2026-11-10" }), [c] = F.irnFile(n, seller, g, true).json;
  assert.deepEqual([c.DocDtls.Typ, c.RefDtls.PrecDocDtls, "EwbDtls" in c], ["CRN", [{ InvNo: "MB/2026-27/7", InvDt: "10/11/2026" }], false]);
  const dn = F.irnFile({ ...d, round: -40 }, seller, g).json[0].ValDtls, up = F.irnFile({ ...d, round: 40 }, seller, g).json[0].ValDtls;
  assert.deepEqual([dn.Discount, dn.RndOffAmt, up.Discount, up.RndOffAmt], [0.4, 0, 0, 0.4]);
  assert.deepEqual(keys(F.irnMissing(F.docOfBill(b2b({ customer_gstin: "" }), own), seller, g)), ["b2c"]);
  assert.deepEqual(keys(F.irnMissing(F.docOfBill(b2b({ gst_on: false }), own), seller, g)), ["nogst"]);
});

test("the numbers received are kept whole, and only then printed", () => {
  const irn = "a1".repeat(32), g = F.cleanGov({ num: { ewb: "1234 5678 9012", ewbTill: "2026-11-12", irn: irn.toUpperCase(), ack: "112010036563310", ackAt: "x", qr: "ey.J_-<script>.x" } });
  assert.deepEqual(g.num, { ewb: "123456789012", ewbTill: "2026-11-12", irn, ack: "112010036563310", ackAt: "", qr: "ey.J_-script.x" });
  assert.equal(F.numWrong(g.num), null); assert.ok(F.numWrong({ ...g.num, ewb: "123" }).hi); assert.ok(F.numWrong({ ...g.num, irn: "ab" }).en); assert.ok(F.numWrong({ ...g.num, qr: "half" }).hi);
  assert.equal(F.govPrint(null), null); assert.equal(F.govPrint({ to: place() }), null); assert.equal(F.govPrint(g).irn, irn);
  const d = F.docOfBill(b2b(), own), saved = { ...gov(d), num: g.num }; assert.deepEqual(F.startGov(d, JSON.parse(JSON.stringify(saved))), F.cleanGov(saved));   // opened again: the same
  assert.deepEqual([F.startGov(d, null, saved).to.pin, F.startGov(d, null, saved).num.ewb], ["110006", ""]);   // an earlier paper of the same customer gives only the address
});
