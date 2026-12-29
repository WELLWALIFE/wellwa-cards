// E-invoice and e-way bill straight from a bill, the pure part (lib/einvoice.ts, lib/eway.ts): the JSON of a sample bill adds up to the
// paisa as the portal wants, what is missing is said in both languages, the ₹50,000 rule, the 24 hours to cancel, the portal's answer
// read into the numbers the bill prints (QR included). All names and numbers are made up. Run: node --test src/lib/einvoice.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const E = await jiti.import("./einvoice.ts"), W = await jiti.import("./eway.ts"), F = await jiti.import("./gst-files.ts"), G = await jiti.import("./gst.ts"), M = await jiti.import("./mobile.ts");

const gstin = (first14) => first14 + G.gstinEnd(first14);
const MINE = gstin("07AAAAA0001A1Z"), NEAR = gstin("07BBBBB0002B1Z"), FAR = gstin("27DDDDD0004D1Z");
const line = (x = {}) => ({ ...M.cleanLine({ itemId: "", name: "Water filter", qty: 1, price: 11800, hsn: "8421" }), gstBp: 1800, ...x });
let n = 0;
const bill = (x = {}) => {
  const b = { id: `b${++n}`, kind: "sale", status: "paid", code: `MB/2026-27/${n}`, customer_name: "Asha Traders", customer_phone: "", customer_gstin: NEAR, customer_state: "07", lines: [line()], payments: [], discount_paise: 0, total_paise: 0, gst_paise: 0, gst_on: true, created_at: "2026-11-10T06:30:00.000Z", balance_paise: 0, ...x };
  const t = M.billTotals(M.billInputOf(b), { gstOn: b.gst_on, stateCode: "07" }); return { ...b, total_paise: t.total, gst_paise: t.igst + t.cgst + t.sgst };
};
const seller = { legal: "Sample Electronics", addr1: "12 Main Road", addr2: "", place: "New Delhi", pin: "110001" };
const SETUP = { gstin: MINE, stateCode: "07" };
/** The form as it opens for a bill, with the customer's address filled in and transport by road. */
const govOf = (b, more = {}) => { const d = F.docOfBill(b, SETUP), g = F.startGov(d, null); return [d, { ...g, to: { ...g.to, addr1: "5 Market Street", place: "New Delhi", pin: "110002" }, move: { ...g.move, km: "12", vehicle: "DL01AB1234" }, ...more }]; };

test("the e-invoice JSON of a sample bill adds up to the paisa, and the portal's own sums agree", () => {
  // Three lines with prices that leave odd paise: 3 × ₹118, 2 × ₹99.99 at 12 %, one service at 18 %.
  const b = bill({ lines: [line({ qty: 3 }), line({ name: "Cover", price: 9999, hsn: "3926", gstBp: 1200, qty: 2 }), line({ name: "Fitting", price: 50000, hsn: "998714", gstBp: 1800 })] });
  const [d, g] = govOf(b), p = E.irnPayload(d, seller, g);
  assert.equal(p.Version, "1.1"); assert.equal(p.TranDtls.SupTyp, "B2B"); assert.equal(p.DocDtls.Typ, "INV"); assert.equal(p.DocDtls.No, b.code.toUpperCase()); assert.equal(p.DocDtls.Dt, "10/11/2026");
  assert.equal(p.SellerDtls.Gstin, MINE); assert.equal(p.BuyerDtls.Gstin, NEAR); assert.equal(p.BuyerDtls.Pos, "07"); assert.equal(p.SellerDtls.Pin, 110001);
  assert.equal(p.ItemList.length, 3); assert.deepEqual(p.ItemList.map((i) => [i.HsnCd, i.IsServc, i.GstRt]), [["8421", "N", 18], ["3926", "N", 12], ["998714", "Y", 18]]);
  assert.equal(p.ValDtls.TotInvVal, b.total_paise / 100, "the bill's own total, to the paisa");
  assert.deepEqual(E.sumsWrong(p), [], "AssVal, the three taxes, the round-off and every item agree");
  // Inside the state: CGST + SGST, no IGST; the payload has no e-way part without transport asked.
  assert.equal(p.ValDtls.IgstVal, 0); assert.ok(p.ValDtls.CgstVal > 0 && p.ValDtls.CgstVal === p.ValDtls.SgstVal); assert.equal(p.EwbDtls, undefined);
  // A wrong total is caught before anything is sent.
  assert.match(E.sumsWrong({ ...p, ValDtls: { ...p.ValDtls, TotInvVal: p.ValDtls.TotInvVal + 5 } })[0], /TotInvVal/);
});

test("another state: IGST, and the e-way bill goes in the same step when the transport is there", () => {
  const b = bill({ customer_gstin: FAR, customer_state: "27", lines: [line({ qty: 2, price: 250000 })] });
  const [d, g] = govOf(b), p = E.irnPayload(d, seller, g, true);
  assert.equal(p.BuyerDtls.Pos, "27"); assert.ok(p.ValDtls.IgstVal > 0 && p.ValDtls.CgstVal === 0);
  assert.deepEqual(E.sumsWrong(p), []);
  assert.deepEqual(p.EwbDtls, { Distance: 12, TransMode: "1", VehType: "R", VehNo: "DL01AB1234" });
  // Without a vehicle and without a transporter the transport is left out: the e-way bill is made later.
  const q = E.irnPayload(d, seller, { ...g, move: { ...g.move, vehicle: "" } }, true); assert.equal(q.EwbDtls, undefined);
});

test("what is missing is said in plain words, in both languages, stops first", () => {
  const b = bill({ customer_gstin: "", lines: [line({ hsn: "" })] });
  const d = F.docOfBill(b, SETUP), g = F.startGov(d, null), miss = E.irnChecks(d, { legal: "", addr1: "", addr2: "", place: "", pin: "" }, g);
  const keys = miss.map((m) => m.key);
  assert.ok(keys.includes("b2c") && miss.find((m) => m.key === "b2c").stop, "a customer without a GSTIN gets no e-invoice");
  for (const k of ["seller.legal", "seller.addr1", "seller.place", "seller.pin", "to.addr1", "to.pin", "items.0.hsn"]) assert.ok(keys.includes(k), k);
  for (const m of miss) { assert.ok(m.en.length > 3 && /[\u0900-\u097F]/.test(m.hi), `${m.key} has English and Hindi`); }
  assert.deepEqual(E.sayMissing(miss.slice(0, 1), true), [miss[0].hi]);
  // A bill that has an IRN already is stopped before anything else.
  const ok = govOf(bill()); const again = E.irnChecks(ok[0], seller, ok[1], { irn: "a".repeat(64) }); assert.equal(again[0].key, "has"); assert.ok(again[0].stop);
  assert.deepEqual(E.irnChecks(ok[0], seller, ok[1], null), [], "a whole bill has nothing missing");
  // The owner's own GSTIN as the customer's.
  const self = govOf(bill({ customer_gstin: MINE })); assert.ok(E.irnChecks(self[0], seller, self[1]).some((m) => m.key === "self"));
});

test("the ₹50,000 rule of the e-way bill, and its validity by distance", () => {
  const at = (paise) => { const b = bill({ lines: [line({ price: paise })] }); const [d, g] = govOf(b); return [W.ewbNeeded(d, g), b.total_paise]; };
  // Prices on a bill are tax in, so ₹50,000 typed is a total of exactly ₹50,000: not above the limit. One rupee more is.
  const [small, total] = at(50_000_00); assert.equal(total, 50_000_00); assert.equal(small.needed, false); assert.equal(small.goods, true); assert.match(small.say.hi, /ज़रूरी नहीं/);
  const [big, more] = at(50_001_00); assert.equal(more, 50_001_00); assert.equal(big.needed, true); assert.match(big.say.en, /needed/); assert.equal(big.value, more);
  const svc = bill({ lines: [line({ hsn: "998714", price: 100_000_00 })] }); const [d, g] = govOf(svc); assert.equal(W.ewbNeeded(d, g).needed, false); assert.match(W.ewbNeeded(d, g).say.en, /No goods/);
  assert.equal(W.EWB_LIMIT, 50_000_00); assert.match(W.EWB_RULE.en, /50,000/); assert.match(W.EWB_RULE.hi, /50,000/);
  assert.equal(W.ewbDays(0, false), 1); assert.equal(W.ewbDays(200, false), 1); assert.equal(W.ewbDays(201, false), 2); assert.equal(W.ewbDays(1000, false), 5); assert.equal(W.ewbDays(50, true), 3);
  assert.equal(E.EINV_LIMIT, 5_00_00_000_00); assert.match(E.EINV_RULE.en, /5 crore/); assert.match(E.EINV_RULE.hi, /5 करोड़/);
});

test("the e-way bill JSON and the three calls", () => {
  const b = bill({ lines: [line({ qty: 10, price: 600000 })] });
  const [d, g] = govOf(b), p = W.ewbPayload(d, seller, g);
  assert.equal(p.docType, "INV"); assert.equal(p.docNo, b.code); assert.equal(p.totInvValue, b.total_paise / 100); assert.equal(p.vehicleNo, "DL01AB1234"); assert.equal(p.transDistance, 12); assert.equal(p.itemList.length, 1);
  assert.deepEqual(W.ewbChecks(d, seller, g, null), []);
  assert.equal(W.ewbChecks(d, seller, g, { ewb: "123456789012" })[0].key, "has");
  assert.deepEqual(W.ewbByIrnPayload("f".repeat(64), g), { Irn: "f".repeat(64), Distance: 12, TransMode: "1", VehType: "R", VehNo: "DL01AB1234" });
  const ch = { vehicle: "DL02CD5678", fromPlace: "Gurugram", fromState: "06", reason: "1", remark: "", mode: "1", docNo: "", docDay: "", big: false };
  assert.deepEqual(W.vehicleMissing(ch), []);
  assert.deepEqual(W.vehicleMissing({ ...ch, vehicle: "12", fromState: "", reason: "3" }).map((m) => m.key), ["vehicle", "fromState", "remark"]);
  assert.deepEqual(W.vehiclePayload("123456789012", ch), { ewbNo: 123456789012, vehicleNo: "DL02CD5678", fromPlace: "Gurugram", fromState: 6, reasonCode: "1", reasonRem: "Breakdown", transDocNo: "", transDocDate: "", transMode: "1", vehicleType: "R" });
  assert.deepEqual(W.cancelEwbPayload("123456789012", "3", "typed twice"), { ewbNo: 123456789012, cancelRsnCode: 3, cancelRmrk: "typed twice" });
  assert.deepEqual(E.cancelIrnPayload("a".repeat(64), "2", ""), { Irn: "a".repeat(64), CnlRsn: "2", CnlRem: "Cancelled" });
});

test("the 24 hours to cancel, on both", () => {
  const made = Date.parse("2026-12-29T05:00:00.000Z");
  const soon = E.mayCancelIrn(new Date(made).toISOString(), made + 23 * 3600_000 + 59 * 60_000); assert.equal(soon.ok, true); assert.match(soon.left.en, /^0 h 1 min/); assert.match(soon.left.hi, /0 घंटे 1 मिनट/);
  const late = E.mayCancelIrn(new Date(made).toISOString(), made + 24 * 3600_000 + 60_000); assert.equal(late.ok, false); assert.match(late.left.en, /credit note/); assert.equal(late.until, new Date(made + 24 * 3600_000).toISOString());
  assert.equal(E.mayCancelIrn("", made).ok, false, "no acknowledgement time = nothing to cancel");
  assert.equal(W.mayCancelEwb(new Date(made).toISOString(), made + 3600_000).ok, true); assert.equal(W.mayCancelEwb(new Date(made).toISOString(), made + 25 * 3600_000).ok, false);
  assert.ok(E.okCancelReason("1") && !E.okCancelReason("5") && W.okEwbCancelReason("4") && !W.okEwbCancelReason(""));
  assert.equal(W.ewbValid("2026-12-30T18:29:00.000Z", Date.parse("2026-12-30T10:00:00.000Z")), true); assert.equal(W.ewbValid("2026-12-30T18:29:00.000Z", Date.parse("2026-12-31T10:00:00.000Z")), false);
});

test("the portal's answer becomes the numbers the bill prints, QR included", () => {
  const irn = "3a".repeat(32), back = E.readIrnBack({ AckNo: 112010036563122, AckDt: "2026-12-29 11:12:13", Irn: irn.toUpperCase(), SignedInvoice: "eyJhbGciOiJSUzI1NiIs.payload.sig", SignedQRCode: "eyJhbGci.eyJkYXRhIjoie1wiU2VsbGVyR3N0aW5cIjpcIjA3XCJ9In0.c2ln", Status: "ACT", EwbNo: 123456789012, EwbDt: "2026-12-29 11:12:13", EwbValidTill: "2026-12-30 23:59:00" });
  assert.equal(back.irn, irn); assert.equal(back.ackNo, "112010036563122"); assert.equal(back.ackDt, "2026-12-29T05:42:13.000Z"); assert.equal(back.ewbValidTill, "2026-12-30T18:29:00.000Z");
  const had = F.cleanGov(null).num, num = E.numOfIrn(back, had);
  assert.equal(num.irn, irn); assert.equal(num.ack, "112010036563122"); assert.equal(num.ackAt, "2026-12-29"); assert.equal(num.qr, back.qr); assert.equal(num.ewb, "123456789012"); assert.equal(num.ewbTill, "2026-12-30");
  // The bill prints it: govPrint gives the numbers, and the QR text is whole (three parts) so numWrong is quiet.
  const printed = F.govPrint({ num }); assert.equal(printed.irn, irn); assert.equal(printed.qr, back.qr); assert.equal(F.numWrong(printed), null);
  // After a cancellation the IRN, the ack and the QR leave the bill; the e-way bill stays unless it went too.
  assert.deepEqual(E.numWithoutIrn(num, false), { ...num, irn: "", ack: "", ackAt: "", qr: "" }); assert.equal(E.numWithoutIrn(num, true).ewb, "");
  assert.equal(E.readIrnBack({ Irn: "short" }), null); assert.equal(E.readIrnBack(null), null);
  assert.equal(E.nicTime("29/12/2026 11:12:13 PM"), "2026-12-29T17:42:13.000Z"); assert.equal(E.nicTime("rubbish"), "");
  const ewb = W.readEwbBack({ ewayBillNo: 123456789012, ewayBillDate: "29/12/2026 11:12:00 AM", validUpto: "30/12/2026 11:59:00 PM", alert: "" });
  assert.equal(ewb.ewbNo, "123456789012"); assert.equal(ewb.ewbDt, "2026-12-29T05:42:00.000Z"); assert.equal(ewb.validUpto, "2026-12-30T18:29:00.000Z");
  assert.deepEqual(W.numOfEwb(ewb, had), { ...had, ewb: "123456789012", ewbTill: "2026-12-30" }); assert.equal(W.readEwbBack({ ewayBillNo: "12" }), null);
  assert.equal(W.readVehicleBack({ vehUpdDate: "2026-12-29 12:00:00", validUpto: "2026-12-31 23:59:00" }).validUpto, "2026-12-31T18:29:00.000Z");
});

test("a credit note's e-invoice points at its bill; a challan or a bill without GST gets none", () => {
  const sale = bill(), note = bill({ kind: "return", ref_bill_id: sale.id, lines: [line({ qty: 1 })] });
  const d = F.docOfBill(note, SETUP, { code: sale.code, day: "2026-11-10" }), g = { ...F.startGov(d, null) }; g.to = { ...g.to, addr1: "5 Market Street", place: "New Delhi", pin: "110002" };
  const p = E.irnPayload(d, seller, g); assert.equal(p.DocDtls.Typ, "CRN"); assert.deepEqual(p.RefDtls, { PrecDocDtls: [{ InvNo: sale.code.toUpperCase(), InvDt: "10/11/2026" }] }); assert.deepEqual(E.sumsWrong(p), []);
  const off = govOf(bill({ gst_on: false })); assert.ok(E.irnChecks(off[0], seller, off[1]).some((m) => m.key === "nogst" && m.stop));
  assert.equal(E.einvFits({ kind: "bill", gstOn: true, sum: { igst: 0, cgst: 900, sgst: 900, taxable: 10000 }, to: { gstin: NEAR } }), true);
  assert.equal(E.einvFits({ kind: "bill", gstOn: true, sum: { igst: 0, cgst: 900, sgst: 900, taxable: 10000 }, to: { gstin: "" } }), false);
});
