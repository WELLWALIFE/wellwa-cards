// GSTR-1 and GSTR-3B of a month: the data as the GST system takes it, what stops filing, and our figures against the portal's.
// All names and numbers are made up. Run: node --test src/lib/gst-filing.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const F = await jiti.import("./gst-filing.ts"), G = await jiti.import("./gst.ts"), M = await jiti.import("./mobile.ts");

const gstin = (first14) => first14 + G.gstinEnd(first14);
const MINE = gstin("07AAAPA0001A1Z"), NEAR = gstin("07BBBBB0002B1Z"), FAR = gstin("27DDDDD0004D1Z");
const NOV = "2026-11", at = (day) => `${day}T06:30:00.000Z`;
const line = (x = {}) => ({ ...M.cleanLine({ itemId: "", name: "Filter", qty: 1, price: 11800, hsn: "8421" }), gstBp: 1800, ...x });
let n = 0;
/** A bill as it is kept: its total and GST are worked out the way the app does when it is made. */
const bill = (x = {}) => {
  n += 1;
  const b = { id: `b${n}`, kind: "sale", number: n, fin_year: "2026-27", status: "paid", code: `${x.kind === "return" ? "CN" : "MB"}/2026-27/${n}`, customer_name: "Asha", customer_phone: "", customer_gstin: "", customer_state: "", lines: [line()], payments: [], discount_paise: 0, gst_on: true, created_at: at("2026-11-10"), balance_paise: 0, ref_bill_id: null, ...x };
  const t = M.billTotals(M.billInputOf(b), { gstOn: b.gst_on, stateCode: "07" });
  return { ...b, total_paise: x.total_paise ?? t.total, gst_paise: x.gst_paise ?? t.gst };
};
const numbersOf = (bills) => bills.map((b) => ({ kind: b.kind, number: b.number, code: b.code, fin_year: b.fin_year, cancelled: b.status === "cancelled" }));
const make = (bills, x = {}) => F.gstr1Of({ month: NOV, today: "2026-12-28", gstOn: true, gstin: MINE, stateCode: "07", bills, numbers: numbersOf(bills), ...x });
const keys = (list) => list.map((s) => s.key);

test("every sale goes into its own table, in rupees", () => {
  const big = [line({ price: 11_800_000 })];                                               // ₹1,18,000 with 18% inside
  const bills = [
    bill({ customer_gstin: NEAR, customer_state: "07", lines: [line({ qty: 2 }), line({ name: "Book", hsn: "4901", gstBp: 0, price: 5000 })] }),
    bill({ customer_gstin: FAR, customer_state: "27" }), bill({ customer_state: "27", lines: big }), bill({ customer_state: "27" }), bill(), bill({ lines: [line({ gstBp: 500, price: 10500, hsn: "6109" })] }),
  ];
  const r = make(bills), j = r.json;
  assert.deepEqual(r.stops, []); assert.equal(r.nil, false); assert.equal(j.gstin, MINE); assert.equal(j.fp, "112026");
  assert.deepEqual(j.b2b.map((c) => c.ctin), [NEAR, FAR]);
  assert.deepEqual(j.b2b[0].inv[0], { inum: bills[0].code, idt: "10-11-2026", val: 286, pos: "07", rchrg: "N", inv_typ: "R", itms: [{ num: 1, itm_det: { rt: 18, txval: 200, camt: 18, samt: 18, csamt: 0 } }] });
  assert.deepEqual(j.b2b[1].inv[0].itms[0].itm_det, { rt: 18, txval: 100, iamt: 18, csamt: 0 });
  assert.deepEqual(j.b2cl, [{ pos: "27", inv: [{ inum: bills[2].code, idt: "10-11-2026", val: 118000, itms: [{ num: 1, itm_det: { rt: 18, txval: 100000, iamt: 18000, csamt: 0 } }] }] }]);
  assert.deepEqual(j.b2cs, [
    { sply_ty: "INTRA", typ: "OE", pos: "07", rt: 5, txval: 100, camt: 2.5, samt: 2.5, csamt: 0 }, { sply_ty: "INTRA", typ: "OE", pos: "07", rt: 18, txval: 100, camt: 9, samt: 9, csamt: 0 },
    { sply_ty: "INTER", typ: "OE", pos: "27", rt: 18, txval: 100, iamt: 18, csamt: 0 },
  ]);
  assert.deepEqual(j.nil, { inv: [{ sply_ty: "INTRAB2B", nil_amt: 50, expt_amt: 0, ngsup_amt: 0 }] });
  assert.deepEqual(j.hsn.hsn_b2b.map((h) => [h.hsn_sc, h.uqc, h.qty, h.rt, h.txval, h.iamt, h.camt, h.samt]), [["4901", "NOS", 1, 0, 50, 0, 0, 0], ["8421", "NOS", 3, 18, 300, 18, 18, 18]]);
  assert.deepEqual(j.hsn.hsn_b2c.map((h) => [h.hsn_sc, h.rt, h.txval]), [["6109", 5, 100], ["8421", 18, 100200]]);
  assert.deepEqual(j.doc_issue.doc_det, [{ doc_num: 1, docs: [{ num: 1, from: bills[0].code, to: bills[5].code, totnum: 6, cancel: 0, net_issue: 6 }] }]);
  // What the portal fills into GSTR-3B from this is the same as the GST page shows.
  const s = G.salesOf(bills, "07", G.monthRange(NOV));
  assert.deepEqual(r.tax, s.tax); assert.equal(r.zero, s.nil); assert.deepEqual(r.far, s.far);
  assert.ok(!("version" in j) && !("cdnr" in j) && !("cdnur" in j));
});

test("goods back: listed for a customer with a GSTIN and for a big bill, else taken off the total", () => {
  const big = bill({ customer_state: "27", lines: [line({ price: 11_800_000, qty: 2 })], created_at: at("2026-10-10") });
  const bills = [
    bill({ customer_gstin: NEAR, customer_state: "07", lines: [line({ qty: 3 })] }), bill({ kind: "return", customer_gstin: NEAR, customer_state: "07" }), bill({ lines: [line({ qty: 5 })] }), bill({ kind: "return" }),
    bill({ kind: "return", customer_state: "27", ref_bill_id: big.id, lines: [line({ price: 1180000 })] }), bill({ kind: "return", customer_state: "27", ref_bill_id: "small" }),
  ];
  const r = make(bills, { from: { [big.id]: { total: big.total_paise }, small: { total: 11800 } } }), j = r.json;
  assert.deepEqual(j.cdnr, [{ ctin: NEAR, nt: [{ ntty: "C", nt_num: bills[1].code, nt_dt: "10-11-2026", val: 118, pos: "07", rchrg: "N", inv_typ: "R", itms: [{ num: 1, itm_det: { rt: 18, txval: 100, camt: 9, samt: 9, csamt: 0 } }] }] }]);
  assert.equal(j.cdnur.length, 1); assert.equal(j.cdnur[0].typ, "B2CL"); assert.equal(j.cdnur[0].val, 11800); assert.equal(j.cdnur[0].pos, "27");
  assert.deepEqual(j.b2cs.map((x) => [x.sply_ty, x.txval, x.camt ?? x.iamt]), [["INTRA", 400, 36], ["INTER", -100, -18]]);
  assert.deepEqual(r.tax, G.salesOf(bills, "07", G.monthRange(NOV)).tax); assert.ok(keys(r.looks).includes("minus"));
  assert.deepEqual(j.doc_issue.doc_det.map((d) => d.doc_num), [1, 5]);
  assert.ok(!j.b2cl);
});

test("an odd paisa: CGST and SGST go as two equal halves", () => {
  const b = bill({ customer_gstin: NEAR, customer_state: "07", lines: [line({ price: 11900 })] }), t = M.billTotals(M.billInputOf(b), { gstOn: true, stateCode: "07" });
  assert.equal(t.gst % 2, 1);
  const d = make([b]).json.b2b[0].inv[0].itms[0].itm_det; assert.equal(d.camt, d.samt); assert.equal(Math.round(d.camt * 200) - t.gst, 1);
  const back = make([bill({ kind: "return", lines: [line({ price: 11900 })] })]).json.b2cs[0]; assert.equal(back.camt, back.samt); assert.equal(back.camt, -d.camt);
});

test("what stops filing", () => {
  assert.deepEqual(keys(make([bill()], { today: "2026-11-30" }).stops), ["month"]); assert.deepEqual(keys(make([bill()], { month: "2027-01" }).stops), ["month"]);
  assert.deepEqual(keys(make([bill()], { gstOn: false }).stops), ["settings"]); assert.deepEqual(keys(make([bill()], { gstin: "" }).stops), ["settings"]); assert.deepEqual(keys(make([bill()], { stateCode: "" }).stops), ["settings"]);
  assert.deepEqual(keys(make([bill()], { stateCode: "27" }).stops).includes("state"), true);
  assert.deepEqual(keys(make([bill({ code: "SHOP-MAIN/2026-27/1001" })]).stops), ["number"]); assert.deepEqual(keys(make([bill({ code: "MB 26/1" })]).stops), ["number"]);
  assert.deepEqual(keys(make([bill({ customer_gstin: "07ABC" })]).stops), ["gstin"]); assert.deepEqual(keys(make([bill({ customer_gstin: MINE, customer_state: "07" })]).stops), ["own"]);
  assert.deepEqual(keys(make([bill({ total_paise: 11700 })]).stops), ["sums"]); assert.deepEqual(keys(make([bill({ gst_paise: 1 })]).stops), ["sums"]);
  const h = make([bill({ lines: [line({ hsn: "" }), line({ name: "Cap", itemId: "i1", hsn: "842" })] }), bill({ lines: [line({ hsn: "" })] })]);
  assert.deepEqual(keys(h.stops), ["hsn", "hsn"]); assert.match(h.stops[0].en, /Filter.*2 bills/); assert.match(h.stops[0].href, /gst\/file\?bill=/); assert.equal(h.stops[1].href, "/poster/mobile/items");
  // Every stop and every look is in both languages.
  for (const s of [...h.stops, ...make([bill({ gst_on: false }), bill()]).looks]) assert.ok(s.en && /[ऀ-ॿ]/.test(s.hi));
});

test("an HSN code and a unit typed later are used", () => {
  const b = bill({ lines: [line({ hsn: "" }), line({ itemId: "i1", hsn: "" }), line({ name: "Fitting", hsn: "9987" })] }), back = bill({ kind: "return", ref_bill_id: b.id, lines: [line({ hsn: "", ref: 0 })] });
  const r = make([b, back], { gov: { [b.id]: { items: [{ hsn: "84212190", unit: "KGS" }] } }, hsn: { i1: "8536" } });
  assert.deepEqual(r.stops, []);
  // Services go without a quantity, unit "NA"; goods that were sold and came back leave no row.
  assert.deepEqual(r.json.hsn.hsn_b2c.map((h) => [h.hsn_sc, h.uqc, h.qty]), [["8536", "NOS", 1], ["9987", "NA", 0]]);
});

test("what is only told", () => {
  const r = make([bill({ customer_gstin: FAR, customer_state: "" }), bill({ customer_gstin: "07BBBBB0002B1Z0", customer_state: "07" }), bill({ gst_on: false }), bill({ lines: [line({ gstBp: 1700 })] }), bill({ lines: [line({ gstBp: 0 })] })], { gov: {} });
  assert.deepEqual(r.stops, []); assert.deepEqual(new Set(keys(r.looks)), new Set(["side", "hint", "off", "rate", "zero", "unit"]));
  assert.equal(r.secs.B2B.count, 2);                                                        // the bill with GST off is in no table
  const e = bill({ customer_gstin: NEAR, customer_state: "07" }); assert.ok(keys(make([e], { gov: { [e.id]: { num: { irn: "a".repeat(64) } } } }).looks).includes("irn"));
});

test("a month without sales", () => {
  const r = make([]); assert.equal(r.nil, true); assert.deepEqual(r.stops, []); assert.deepEqual(r.json, { gstin: MINE, fp: "112026" });
  const gone = bill({ status: "cancelled" }), c = make([gone]); assert.equal(c.nil, true); assert.ok(!c.json.doc_issue);
  assert.deepEqual(keys(make([bill({ gst_on: false })]).stops), ["off"]);                    // bills were made: not a nil month
});

test("bill numbers of the month: cancelled, never used, a new prefix, two years", () => {
  const nr = (number, x = {}) => ({ kind: "sale", number, fin_year: "2026-27", code: `MB/2026-27/${number}`, cancelled: false, ...x });
  assert.deepEqual(F.docRows([nr(9), nr(7), nr(8, { cancelled: true }), nr(11), nr(12, { code: "S/2026-27/12" }), nr(13, { code: "S/2026-27/13" })]), [{ doc_num: 1, unused: 1, docs: [
    { num: 1, from: "MB/2026-27/7", to: "MB/2026-27/11", totnum: 5, cancel: 2, net_issue: 3 }, { num: 2, from: "S/2026-27/12", to: "S/2026-27/13", totnum: 2, cancel: 0, net_issue: 2 }] }]);
  assert.equal(F.docRows([nr(400, { fin_year: "2025-26", code: "MB/2025-26/400" }), nr(1)])[0].docs.length, 2); assert.deepEqual(F.docRows([]), []);
});

test("the file for the portal", () => {
  const r = make([bill()]), f = F.gstr1File(r); assert.equal(f.name, `GSTR1-${MINE}-112026.json`); assert.equal(f.tooBig, false); assert.deepEqual(JSON.parse(f.text), r.json);
  assert.equal(F.gstr1File({ ...r, json: { x: "a".repeat(5 * 1024 * 1024) } }).tooBig, true);
});

test("who signs, and with what", () => {
  assert.equal(F.isCompany(gstin("07AAACA0001A1Z")), true); assert.equal(F.isCompany(MINE), false);
  assert.equal(F.ownPan(MINE), "AAAPA0001A"); assert.equal(F.ownPan(NEAR), ""); assert.equal(F.cleanPan(" aaapa0001a "), "AAAPA0001A"); assert.equal(F.cleanPan("12345"), "");
});

/* ---------------- GSTR-3B ---------------- */

const tax = (taxable, inter = false) => ({ kind: "tax", inter, with: false, rcm: false, rows: [{ name: "", hsn: "8421", bp: 1800, taxable, ...G.taxFor(taxable, 1800, inter), credit: true }] });
const book = (x = {}) => ({ id: `p${++n}`, kind: "purchase", code: "", name: "Sample Traders", gstin: NEAR, no: `INV/${n}`, day: "2026-11-05", total: 118000, gst: tax(100000), ...x });
const file2b = (books) => G.matchMonth(NOV, [{ month: NOV, docs: books.map((b) => ({ kind: "inv", gstin: b.gstin, name: "S", no: b.no, day: b.day, pos: "07", value: b.total, cess: 0, rcm: false, itc: true, amend: false, rates: [], ...G.gstSums(b.gst) })) }], books);
const make3 = (bills, books = [], o = {}) => {
  const match = o.noFile ? null : file2b(o.inFile ?? books), sum = G.build3b({ month: NOV, bills, books, file: match, basis: o.basis ?? "2b", stateCode: "07", opening: G.noTax() });
  return F.gstr3bOf({ month: NOV, today: "2026-12-28", gstOn: true, gstin: MINE, stateCode: "07", sum, r1: make(bills), file: !o.noFile, ...(o.x ?? {}) });
};

test("GSTR-3B from the same figures as the GST page", () => {
  const bills = [bill({ customer_gstin: NEAR, customer_state: "07" }), bill({ customer_state: "27" }), bill({ lines: [line({ gstBp: 0, price: 5000 })] })];
  const rcm = book({ gst: { ...tax(20000), rcm: true } }), r = make3(bills, [book(), rcm, book({ gst: { kind: "none", inter: false, with: true, rcm: false, rows: [] }, total: 7000 })], { inFile: [] , basis: "books" }), j = r.json;
  assert.equal(r.nil, false); assert.equal(j.ret_period, "112026");
  assert.deepEqual(j.sup_details, { osup_det: { txval: 200, iamt: 18, camt: 9, samt: 9, csamt: 0 }, osup_zero: { txval: 0, iamt: 0, csamt: 0 }, osup_nil_exmp: { txval: 50 }, isup_rev: { txval: 200, iamt: 0, camt: 18, samt: 18, csamt: 0 }, osup_nongst: { txval: 0 } });
  assert.deepEqual(j.inter_sup.unreg_details, [{ pos: "27", txval: 100, iamt: 18 }]);
  const row = (list, ty) => list.find((x) => x.ty === ty);
  assert.deepEqual(row(j.itc_elg.itc_avl, "OTH"), { ty: "OTH", iamt: 0, camt: 90, samt: 90, csamt: 0 }); assert.deepEqual(row(j.itc_elg.itc_avl, "ISRC"), { ty: "ISRC", iamt: 0, camt: 18, samt: 18, csamt: 0 });
  assert.deepEqual(j.itc_elg.itc_net, { iamt: 0, camt: 108, samt: 108, csamt: 0 }); assert.deepEqual(j.itc_elg.itc_avl.map((x) => x.ty), ["IMPG", "IMPS", "ISRC", "ISD", "OTH"]);
  assert.deepEqual(row(j.inward_sup.isup_details, "GST"), { ty: "GST", inter: 0, intra: 70 }); assert.ok(!("intr_ltfee" in j));                   // interest and late fee are the portal's
});

test("what stops GSTR-3B", () => {
  const b = [bill()];
  assert.deepEqual(keys(make3(b, [book()]).stops), []); assert.deepEqual(keys(make3(b, [book()], { noFile: true }).stops), ["2b"]);
  assert.deepEqual(keys(make3(b, [book(), book({ gst: null })], { inFile: [] }).looks), ["missing"]); assert.deepEqual(keys(make3(b, [book({ gst: null })], { basis: "books", inFile: [] }).stops), ["missing"]);
  assert.deepEqual(keys(make3(b, [book({ gstin: "" })], { basis: "books", inFile: [] }).stops), ["nogstin"]);
  assert.deepEqual(keys(make3(b, [], { x: { today: "2026-11-29" } }).stops), ["month"]);
  const blocked = { ...tax(100000), rows: [{ ...tax(100000).rows[0], credit: false }] };
  assert.deepEqual(keys(make3(b, [book({ kind: "debit", gst: blocked })], { basis: "books", inFile: [] }).stops), ["back"]);
});

test("a nil GSTR-3B only when there is nothing at all", () => {
  assert.equal(make3([], []).nil, true); assert.equal(make3([], [], { noFile: true }).nil, true); assert.deepEqual(make3([], [], { noFile: true }).stops, []);
  assert.equal(make3([], [book()]).nil, false); assert.equal(make3([], [book({ gst: null })], { noFile: true }).nil, false);
  const off = make3([bill({ gst_on: false })], []); assert.equal(off.nil, false); assert.deepEqual(keys(off.stops), ["off"]);
});

/* ---------------- held against the portal ---------------- */

/** The summary the GST system gives for what was sent (names of the public API description). */
export const summaryOf = (r, more = []) => ({ chksum: "c1", gstin: r.gstin, newSumFlag: true, ret_period: "112026", sec_sum: [
  ...Object.entries(r.secs).map(([sec_nm, s]) => ({ sec_nm, chksum: "x", ...(sec_nm === "NIL" ? { ttl_nilsup_amt: s.taxable / 100, ttl_expt_amt: 0, ttl_ngsup_amt: 0 } : sec_nm === "DOC_ISSUE" ? { ttl_doc_issued: s.count, net_doc_issued: s.count, ttl_doc_cancelled: 0 } : { ttl_rec: s.count, ttl_tax: s.taxable / 100, ttl_igst: s.igst / 100, ttl_cgst: s.cgst / 100, ttl_sgst: s.sgst / 100, ttl_cess: 0, ttl_val: 1 }) })),
  { sec_nm: "EXP", ttl_rec: 0, ttl_tax: 0, ttl_igst: 0, ttl_val: 0 }, { sec_nm: "AT", ttl_rec: 0, ttl_tax: 0 }, { sec_nm: "TTL_LIAB", ttl_tax: 5, ttl_igst: 5 }, ...more] });

test("GSTR-1: the portal's summary against ours", () => {
  const r = make([bill({ customer_gstin: NEAR, customer_state: "07" }), bill({ kind: "return", customer_gstin: NEAR, customer_state: "07" }), bill(), bill({ lines: [line({ gstBp: 0 })] })]);
  const same = F.compare1(r.secs, summaryOf(r)); assert.equal(same.ok, true); assert.deepEqual(same.rows.map((x) => x.no), ["4A", "7", "8", "9B", "12", "13"]); assert.ok(same.rows.every((x) => x.ok));
  // The portal may write a credit note in minus: only the amount counts.
  const s = summaryOf(r), cd = s.sec_sum.find((x) => x.sec_nm === "CDNR"); for (const k of ["ttl_tax", "ttl_cgst", "ttl_sgst"]) cd[k] = -cd[k]; assert.equal(F.compare1(r.secs, s).ok, true);
  const more = summaryOf(r); more.sec_sum.find((x) => x.sec_nm === "B2B").ttl_rec = 2; assert.equal(F.compare1(r.secs, more).ok, false);            // a bill there that is not ours
  const cash = summaryOf(r); cash.sec_sum.find((x) => x.sec_nm === "B2CS").ttl_cgst += 1.5; assert.equal(F.compare1(r.secs, cash).ok, false);
  const paisa = summaryOf(r); paisa.sec_sum.find((x) => x.sec_nm === "B2CS").ttl_cgst += 0.5; assert.equal(F.compare1(r.secs, paisa).ok, true);
  const exp = F.compare1(r.secs, summaryOf(r, [{ sec_nm: "B2BA", ttl_rec: 1, ttl_tax: 100 }])); assert.equal(exp.ok, false); assert.match(exp.rows.at(-1).en, /B2BA/);
  const hsn = summaryOf(r); hsn.sec_sum.find((x) => x.sec_nm === "HSN").ttl_tax = 0; assert.equal(F.compare1(r.secs, hsn).ok, true); assert.equal(F.compare1(r.secs, hsn).rows.some((x) => x.no === "12" && !x.ok), true);
  assert.equal(F.compare1(r.secs, null).ok, false); assert.equal(F.compare1(r.secs, { sec_sum: [] }).ok, false); assert.equal(F.compare1({}, summaryOf(r)).ok, false);   // sold nothing here, but the portal has bills
});

export const autoOf = (a, o = {}) => ({ r3bautopop: { r3bgendt: "14-12-2026", r1fildt: "11-12-2026", r2bgendt: "14-12-2026", liabitc: { gstin: MINE, ret_period: "112026", sup_details: { osup_3_1a: { subtotal: a }, osup_3_1b: { subtotal: { txval: 0, iamt: 0, csamt: 0 } }, osup_3_1c: { subtotal: { txval: o.nil ?? 0 } }, isup_3_1d: { subtotal: { txval: 0, iamt: 0, camt: 0, samt: 0, csamt: 0 } }, osup_3_1e: { subtotal: { txval: 0 } } }, inter_sup: { osup_unreg_3_2: { subtotal: o.far ?? [{ pos: "", txval: 0, iamt: 0 }] } }, elgitc: { itc4a5: { subtotal: { iamt: 0, camt: o.itc ?? 0, samt: o.itc ?? 0, csamt: 0 } } } }, ...(o.top ?? {}) } });

test("GSTR-3B: the figures the portal has locked are taken over, a difference stops it", () => {
  const r = make3([bill(), bill({ customer_state: "27" })], [book()]);
  const ok = F.lock3b(r.json, autoOf({ txval: 200.4, iamt: 18, camt: 9.01, samt: 9.01, csamt: 0 }, { far: [{ pos: "27", txval: 100, iamt: 18 }, { pos: "", txval: 0, iamt: 0 }], itc: 80 }));
  assert.equal(ok.ok, true); assert.equal(ok.r1, "11-12-2026"); assert.deepEqual(ok.json.sup_details.osup_det, { txval: 200.4, iamt: 18, camt: 9.01, samt: 9.01, csamt: 0 }); assert.deepEqual(ok.json.inter_sup.unreg_details, [{ pos: "27", txval: 100, iamt: 18 }]);
  assert.equal(ok.rows.find((x) => x.no === "4(A)(5)").ok, false);                          // another credit is told, not stopped
  assert.deepEqual(ok.json.itc_elg, r.json.itc_elg);
  assert.equal(F.lock3b(r.json, autoOf({ txval: 300, iamt: 18, camt: 18, samt: 18, csamt: 0 }, { far: [{ pos: "27", txval: 100, iamt: 18 }] })).ok, false);
  assert.equal(F.lock3b(r.json, autoOf({ txval: 200, iamt: 18, camt: 9, samt: 9, csamt: 0 }, { far: [{ pos: "29", txval: 100, iamt: 18 }] })).ok, false);   // the same sum, another state
  assert.equal(F.lock3b(r.json, autoOf({ txval: 200, iamt: 18, camt: 9, samt: 9, csamt: 0 }, { top: { r1fildt: "" } })).r1, ""); assert.equal(F.lock3b(r.json, null).ok, false);
  assert.equal(F.compare3b(r.json, structuredClone(r.json)).ok, true); assert.equal(F.compare3b(r.json, {}).ok, false);
  const other = structuredClone(r.json); other.itc_elg.itc_avl[4].camt += 5; assert.equal(F.compare3b(r.json, other).ok, false);
});

test("what is still to be paid", () => {
  const z = { tx: 0, intr: 0, fee: 0 }, pay = (tx, open) => ({ tx_pmt: { net_tax_pay: [{ trans_typ: 30002, liab_ldg_id: 77, igst: z, cgst: { tx, intr: 2, fee: 25 }, sgst: { tx, intr: 2, fee: 25 }, cess: z }], tx_py: [{ trans_typ: 30002, igst: z, cgst: { tx: open, intr: 0, fee: 0 }, sgst: { tx: open, intr: 0, fee: 0 }, cess: z }] } });
  const left = pay(450, 450); assert.deepEqual(F.due3b(left), { tax: { igst: 0, cgst: 45000, sgst: 45000 }, interest: 400, fee: 5000, open: 95400 }); assert.equal(F.due3b(null).open, 0);
  // Nothing open in one list, but no payment in the other: it is not paid.
  assert.equal(F.due3b(pay(450, 0)).open, 95400);
  const paid = (cash, credit) => { const p = pay(450, 0); p.tx_pmt.pdcash = [{ liab_ldg_id: 770673261, trans_typ: 30002, cpd: cash, spd: cash, ipd: 0, c_intrpd: 2, s_intrpd: 2, c_lfeepd: 25, s_lfeepd: 25 }]; p.tx_pmt.pditc = { liab_ldg_id: 770673261, trans_typ: 30002, c_pdc: credit, s_pds: credit }; return F.due3b(p).open; };
  assert.equal(paid(150, 300), 0); assert.equal(paid(149, 300), 0); assert.equal(paid(50, 300), 20000);
  const due = { tax: { igst: 0, cgst: 45000, sgst: 45000 }, interest: 0, fee: 0, open: 0 }; assert.equal(F.isPaid(due), true); assert.equal(F.isPaid({ ...due, open: 100 }), false); assert.equal(F.isPaid({ ...due, tax: { igst: 0, cgst: 0, sgst: 0 } }), false, "nothing to pay is not paid"); assert.equal(F.isPaid(null), false);
  // The portal shows zeros while the return has tax: nothing is worked out there yet, so the tax is open, not "nothing to pay".
  const early = { ...pay(0, 0), sup_details: { osup_det: { txval: 1000, iamt: 0, camt: 90, samt: 90 } } }; early.tx_pmt.net_tax_pay = early.tx_pmt.tx_py = [{ trans_typ: 30002, igst: z, cgst: z, sgst: z, cess: z }];
  assert.equal(F.due3b(early).open, 18000); assert.equal(F.isPaid(F.due3b(early)), false); assert.equal(F.due3b({ ...early, tx_pmt: { ...early.tx_pmt, pditc: { trans_typ: 30002, c_pdc: 90, s_pds: 90 } } }).open, 0, "paid by credit");
  // Minus tax of an earlier month was set against it: then the zeros are right.
  assert.deepEqual(F.due3b({ ...early, tx_pmt: { ...early.tx_pmt, adjnegliab: [{ trans_typ: 30002, igst: z, cgst: { tx: 90 }, sgst: { tx: 90 }, cess: z }] } }), { tax: { igst: 0, cgst: 0, sgst: 0 }, interest: 0, fee: 0, open: 0 });
  // Right after the figures were sent the portal may say nothing about paying: then the tax of the return is open.
  assert.deepEqual(F.due3b({ sup_details: { osup_det: { txval: 1000, iamt: 0, camt: 90, samt: 90 }, isup_rev: { txval: 100, iamt: 18, camt: 0, samt: 0 } } }), { tax: { igst: 1800, cgst: 9000, sgst: 9000 }, interest: 0, fee: 0, open: 19800 });
});

test("answers of the GST system in plain words, without anybody's number", () => {
  assert.match(F.errorSay("AUTH002", "API access denied").en, /Manage API Access/); assert.match(F.errorSay("AUTH002").hi, /API access/);
  const x = F.errorSay("XX1", "Refused for 9812345678"); assert.match(x.en, /XX1/); assert.ok(!x.en.includes("9812345678")); assert.ok(/[ऀ-ॿ]/.test(x.hi));
});
