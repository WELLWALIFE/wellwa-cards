// Run: node --test src/lib/mobile-reports.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const M = await jiti.import("./mobile.ts");
const R = await jiti.import("./mobile-reports.ts");

const L = (o = {}) => ({ itemId: "", name: "Cover", hsn: "3926", qty: 2, price: 11800, discount: 0, gstBp: 1800, imei: "", unitId: "", warrantyMonths: 0, cost: 5000, ...o });
const B = (o = {}) => ({ kind: "sale", status: "paid", code: "MB/1", customer_name: "", customer_phone: "", customer_gstin: "", customer_state: "", lines: [L()], payments: [], discount_paise: 0, total_paise: 23600, gst_paise: 3600, balance_paise: 0, profit_paise: 10000, gst_on: true, created_at: "2026-11-23T06:00:00Z", ...o });
const day = { from: "2026-11-23", to: "2026-11-23" };

test("return lines: pieces come back at what was really paid, and never more than were sold", () => {
  const bill = B({ lines: [L(), L({ name: "Glass", qty: 1, price: 10000 })], discount_paise: 3360 });   // ₹336 off ₹336: 10% → cover 212.40, glass 90
  assert.equal(M.returnLines(bill, [0, 0], [3, 0]), null);
  assert.equal(M.returnLines(bill, [0, 0], [0, 0]), null);
  const r = M.returnLines(bill, [1, 0], [1, 1]);
  assert.equal(r.length, 2); assert.equal(r[0].ref, 0); assert.equal(r[0].qty, 1);
  const t = M.billTotals({ lines: r, payments: [], discountPaise: 0, customerState: "" }, { gstOn: true, stateCode: "" });
  assert.equal(t.lines[0].net, 10620); assert.equal(t.lines[1].net, 9000);
  assert.deepEqual(M.returnedQty(bill, [{ status: "paid", lines: r }, { status: "cancelled", lines: r }]), [1, 1]);
});

test("report: sale less return, GST by HSN, money by mode; a return-adjust payment is not money", () => {
  const sale = B({ payments: [{ mode: "cash", paise: 11800, ref: "", at: "2026-11-23T06:00:00Z" }, { mode: "other", paise: 11800, ref: "Return CN/1", at: "2026-11-23T07:00:00Z" }] });
  const ret = B({ kind: "return", code: "CN/1", lines: [L({ qty: 1, ref: 0 })], total_paise: 11800, payments: [] });
  const old = B({ code: "MB/0", created_at: "2026-11-20T06:00:00Z", payments: [{ mode: "upi", paise: 5000, ref: "", at: "2026-11-23T08:00:00Z" }] });
  const jobs = [{ status: "received", bill_id: null, created_at: "2026-11-23T05:00:00Z", delivered_at: null, labour_paise: 0, payments: [{ mode: "cash", paise: 20000, ref: "", at: "2026-11-23T05:00:00Z" }] }];
  const r = R.buildMsReport([sale, ret, old], jobs, "22", day);
  assert.equal(r.sale, 23600); assert.equal(r.returns, 11800); assert.equal(r.net, 11800); assert.equal(r.bills, 1); assert.equal(r.qty, 1);
  assert.equal(r.taxable, 10000); assert.equal(r.gst, 1800); assert.equal(r.profit, 5000);
  assert.equal(r.money.cash, 31800); assert.equal(r.money.upi, 5000); assert.equal(r.money.other, 0); assert.equal(r.moneyTotal, 36800);
  assert.equal(r.hsn.length, 1); assert.equal(r.hsn[0].taxable, 10000); assert.equal(r.hsn[0].cgst + r.hsn[0].sgst, 1800);
  assert.equal(r.items[0].qty, 1); assert.equal(r.repair.received, 1);
  assert.match(R.msSalesCsv(r), /CN\/1,Return/);
});

test("day close: a return today comes off today's sale and drawer", () => {
  const ret = B({ kind: "return", lines: [L({ qty: 1 })], total_paise: 11800, gst_paise: 1800, profit_paise: 5000, payments: [{ mode: "cash", paise: 11800, ref: "", at: "2026-11-23T07:00:00Z" }] });
  const c = M.dayClose([B({ payments: [{ mode: "cash", paise: 23600, ref: "", at: "2026-11-23T06:00:00Z" }] }), ret], "2026-11-23");
  assert.equal(c.sale, 11800); assert.equal(c.money.cash, 11800); assert.equal(c.profit, 5000); assert.equal(c.qty, 1);
});

test("Tally: every voucher balances; receipts, refund and exchange go to their ledgers", () => {
  const sale = B({ lines: [L({ qty: 1, price: 11850 })], payments: [{ mode: "cash", paise: 5000, ref: "", at: "2026-11-23T06:00:00Z" }, { mode: "other", paise: 3000, ref: "Exchange Redmi 9", at: "2026-11-23T06:00:00Z" }, { mode: "other", paise: 2000, ref: "EMI Bajaj", at: "2026-11-23T06:00:00Z" }] });
  const ret = B({ kind: "return", code: "CN/1", lines: [L({ qty: 1, ref: 0 })], payments: [{ mode: "upi", paise: 11800, ref: "Refund", at: "2026-11-23T07:00:00Z" }] });
  const r = R.buildMsReport([sale, ret], [], "22", day);
  const v = R.msTallyVouchers(r);
  for (const x of v) assert.equal(x.entries.reduce((a, e) => a + e.amount, 0), 0, `${x.type} ${x.number} does not balance`);
  assert.deepEqual(v.map((x) => x.type).sort(), ["Credit Note", "Journal", "Payment", "Receipt", "Receipt", "Sales"]);
  const s = v.find((x) => x.type === "Sales");
  assert.equal(s.entries[0].amount, -11900); assert.equal(s.entries.find((e) => e.ledger === "Round Off").amount, 50);
  assert.ok(v.some((x) => x.type === "Receipt" && x.entries[0].ledger === "EMI Finance Receivable" && x.entries[0].amount === -2000));
  assert.ok(v.some((x) => x.type === "Payment" && x.entries[1].ledger === "UPI Collection"));
  const x = R.msTallyVouchersXml(r);
  assert.match(x, /<DATE>20261123<\/DATE><VOUCHERTYPENAME>Sales<\/VOUCHERTYPENAME>/); assert.match(x, /<ISDEEMEDPOSITIVE>Yes<\/ISDEEMEDPOSITIVE><ISPARTYLEDGER>Yes<\/ISPARTYLEDGER><ISLASTDEEMEDPOSITIVE>Yes<\/ISLASTDEEMEDPOSITIVE><AMOUNT>-119.00<\/AMOUNT>/);
  assert.match(R.msTallyMastersXml(), /<LEDGER Action="Create"><NAME>Shubhora Counter Sales<\/NAME><PARENT>Sundry Debtors<\/PARENT>/);
});

test("GSTR-1 data: a customer with a GSTIN is listed bill by bill and rate by rate; the others are summed by state and rate, returns taken off", () => {
  const at = "2026-11-23T06:00:00.000Z";
  const bills = [
    B({ code: "MB/1", gst_on: true, created_at: at, customer_gstin: "08ABCDE1234F1Z5", customer_name: "Ravi Traders", customer_state: "08", lines: [L(), L({ hsn: "8517", gstBp: 1200, qty: 1, price: 11200 })] }),
    B({ code: "MB/2", gst_on: true, created_at: at, lines: [L()] }),
    B({ code: "MB/3", gst_on: true, created_at: at, lines: [L({ qty: 1 })] }),
    B({ code: "CN/1", kind: "return", gst_on: true, created_at: at, lines: [L({ qty: 1 })] }),
    B({ code: "MB/4", gst_on: false, created_at: at, lines: [L()] }),
  ];
  const r = R.buildMsReport(bills, [], "08", day);
  assert.equal(r.gstr1.b2b.length, 2);
  assert.deepEqual(r.gstr1.b2b.map((x) => [x.code, x.gstBp, x.taxable, x.gst]), [["MB/1", 1800, 20000, 3600], ["MB/1", 1200, 10000, 1200]]);
  assert.equal(r.gstr1.b2c.length, 1);
  assert.deepEqual([r.gstr1.b2c[0].pos, r.gstr1.b2c[0].gstBp, r.gstr1.b2c[0].taxable, r.gstr1.b2c[0].gst], ["08", 1800, 20000, 3600]);
  assert.equal(r.gstr1.notes.length, 0);
  const csv = R.msGstr1Csv(r);
  assert.match(csv, /08ABCDE1234F1Z5/); assert.match(csv, /B2C/); assert.match(csv, /HSN summary/);
});

test("profit and loss file: sale without tax, cost of goods, expenses by head and the net profit", () => {
  const r = R.buildMsReport([B({ code: "MB/1", gst_on: true, created_at: "2026-11-23T06:00:00.000Z", lines: [L()] })], [], "08", day);
  const csv = R.msPnlCsv(r, { total: 150000, byCat: { rent: 100000, tea: 50000 } }, (k) => k.toUpperCase());
  assert.match(csv, /Profit and loss/); assert.match(csv, /RENT,1000\r/); assert.match(csv, /Total expenses,1500\r/);
  assert.ok(csv.includes(`Net profit,${(r.profit - 150000) / 100}\r`));
  assert.ok(csv.indexOf("RENT") < csv.indexOf("TEA"));
});

test("sale customer by customer: one line per mobile, returns taken off, no-mobile sales by name", () => {
  const at = "2026-11-23T06:00:00.000Z";
  const r = R.buildMsReport([
    B({ code: "MB/1", created_at: at, customer_name: "Ramesh", customer_phone: "+919000000001", lines: [L()] }),
    B({ code: "MB/2", created_at: at, customer_name: "Ramesh ji", customer_phone: "9000000001", lines: [L()] }),
    B({ code: "MB/3", created_at: at, customer_name: "Walk in", customer_phone: "", lines: [L()] }),
  ], [], "08", day);
  const c = R.msCustomers(r);
  assert.equal(c.length, 2); assert.equal(c[0].phone, "9000000001"); assert.equal(c[0].bills, 2); assert.equal(c[0].name, "Ramesh");
  assert.equal(c[0].total, 2 * c[1].total); assert.equal(c[1].name, "Walk in");
  assert.match(R.msCustomersCsv(r), /Ramesh,9000000001,2,/);
});

test("money by payment mode: what came in, what was given back on returns, and the rest adds up to Money in", () => {
  const at = "2026-11-23T06:00:00.000Z", pay = (mode, paise, o = {}) => ({ mode, paise, ref: "", at, ...o });
  const bills = [
    B({ code: "MB/1", created_at: at, payments: [pay("cash", 10000), pay("upi", 13600)] }),
    B({ code: "MB/2", created_at: at, payments: [pay("card", 23600)] }),
    B({ code: "MB/3", created_at: "2026-11-20T06:00:00.000Z", payments: [pay("cheque", 5000), pay("bank", 4000, { at: "2026-11-20T06:00:00.000Z" })] }),   // old udhaar paid today by cheque; the bank part was another day
    B({ code: "MB/4", created_at: at, status: "cancelled", payments: [pay("cash", 99900)] }),
    B({ code: "MR/1", kind: "return", created_at: at, lines: [L({ qty: 1 })], total_paise: 11800, payments: [pay("cash", 4000)] }),
  ];
  const r = R.buildMsReport(bills, [], "08", day), m = R.msModes(r), by = Object.fromEntries(m.map((x) => [x.mode, x]));
  assert.deepEqual(by.cash, { mode: "cash", in: 10000, back: 4000, net: 6000 });
  assert.deepEqual(by.upi, { mode: "upi", in: 13600, back: 0, net: 13600 });
  assert.equal(by.card.net, 23600); assert.equal(by.cheque.net, 5000);
  assert.equal(by.bank, undefined); assert.equal(by.other, undefined);
  assert.equal(m.reduce((a, x) => a + x.net, 0), r.moneyTotal);
  // The same day counted by dayClose gives the same money, mode by mode.
  const dc = M.dayClose(bills, "2026-11-23");
  for (const x of m) assert.equal(x.net, dc.money[x.mode]);
  assert.equal(dc.moneyTotal, r.moneyTotal);
  const csv = R.msModesCsv(r);
  assert.match(csv, /Cash,100\.00,40\.00,60\.00/); assert.match(csv, /Total,522\.00,40\.00,482\.00/);
  // Nothing in the period: cash and UPI still show, as zero.
  assert.deepEqual(R.msModes(R.buildMsReport([], [], "08", day)).map((x) => x.mode), ["cash", "upi"]);
});
