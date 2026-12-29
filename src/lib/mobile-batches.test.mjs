// node --test src/lib/mobile-batches.test.mjs — batch and expiry (migration 0147): the FEFO choice, the expiry buckets, a line split
// by batches, and the cleaners that keep a line without a batch exactly as it was.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const M = await jiti.import("./mobile.ts");
const uid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const batch = (n, expiry, qty, o = {}) => ({ id: uid(n), owner_id: uid(99), item_id: uid(1), batch_no: `B${n}`, mfg_date: null, expiry_date: expiry, qty, cost: 10000, mrp: 15000, purchase_id: null, note: "", created_at: `2026-0${n}-01T06:00:00.000Z`, ...o });
const TODAY = "2026-12-29";

test("FEFO: the batch that expires first goes first; no expiry comes after every dated one; empty and expired batches are never taken by themselves", () => {
  const all = [batch(1, "2027-06-30", 5), batch(2, "2027-01-15", 3), batch(3, null, 8), batch(4, "2026-12-01", 4), batch(5, "2027-01-15", 2), batch(6, "2027-02-01", 0)];
  assert.deepEqual(M.fefoOrder(all, TODAY).map((b) => b.batch_no), ["B2", "B5", "B1", "B3"], "B4 expired, B6 empty; B2 before B5 (same expiry, older)");
  assert.equal(M.daysToExpiry("2026-12-29", TODAY), 0); assert.equal(M.daysToExpiry("2026-12-28", TODAY), -1); assert.equal(M.daysToExpiry("2027-01-28", TODAY), 30); assert.equal(M.daysToExpiry(null, TODAY), null);
  assert.deepEqual(M.fefoOrder([batch(1, TODAY, 2)], TODAY).length, 1, "expires today: still sold today");
});

test("picking pieces: across batches in FEFO order; more than the batches hold comes without a batch", () => {
  const all = [batch(1, "2027-06-30", 5), batch(2, "2027-01-15", 3), batch(4, "2026-12-01", 4)];
  assert.deepEqual(M.pickBatches(all, 2, TODAY), { picks: [{ batchId: uid(2), batchNo: "B2", expiry: "2027-01-15", qty: 2 }], left: 0 });
  assert.deepEqual(M.pickBatches(all, 6, TODAY), { picks: [{ batchId: uid(2), batchNo: "B2", expiry: "2027-01-15", qty: 3 }, { batchId: uid(1), batchNo: "B1", expiry: "2027-06-30", qty: 3 }], left: 0 });
  assert.deepEqual(M.pickBatches(all, 10, TODAY).left, 2, "8 in date, 2 come with no batch (the expired 4 are not taken by themselves)");
  assert.deepEqual(M.pickBatches([], 3, TODAY), { picks: [], left: 3 });
});

test("a line split by its batches keeps the pieces and shares the discount to the paisa; a line of an item without batches is not touched", () => {
  const line = M.cleanLine({ itemId: uid(1), name: "Syrup", qty: 5, price: 12000, discount: 1000, gstBp: 1200, cost: 8000 });
  const { picks, left } = M.pickBatches([batch(2, "2027-01-15", 3), batch(1, "2027-06-30", 5)], 5, TODAY);
  const parts = M.splitByBatches(line, picks, left);
  assert.deepEqual(parts.map((p) => [p.qty, p.discount, p.batchNo, p.expiry]), [[3, 600, "B2", "2027-01-15"], [2, 400, "B1", "2027-06-30"]]);
  assert.equal(parts.reduce((a, p) => a + p.discount, 0), 1000); assert.equal(parts.reduce((a, p) => a + p.qty, 0), 5);
  assert.ok(parts.every((p) => p.name === "Syrup" && p.price === 12000 && p.gstBp === 1200 && p.cost === 8000));
  // More asked than the batches hold: the rest is a line with no batch.
  const over = M.splitByBatches({ ...line, qty: 7, discount: 700 }, M.pickBatches([batch(2, "2027-01-15", 3)], 7, TODAY).picks, 4);
  assert.deepEqual(over.map((p) => [p.qty, p.discount, p.batchId ?? ""]), [[3, 300, uid(2)], [4, 400, ""]]);
  assert.deepEqual(M.splitByBatches(line, [], 0), [line], "nothing to split: the line as it is");
  // The same bill, same totals: splitting a line changes no rupee of the bill.
  const whole = M.billTotals({ lines: [line], payments: [], discountPaise: 0, customerState: "" }, { gstOn: true, stateCode: "22" });
  const split = M.billTotals({ lines: parts, payments: [], discountPaise: 0, customerState: "" }, { gstOn: true, stateCode: "22" });
  assert.deepEqual([split.total, split.cost], [whole.total, whole.cost]);
  assert.ok(Math.abs(split.gst - whole.gst) <= 1, "the tax is taken out of each line, so two lines may differ from one by a paisa — as any two-line bill does");
});

test("cleanLine: a batch only when it is named and valid; a line without one has no batch keys at all", () => {
  const plain = M.cleanLine({ itemId: uid(1), name: "Cover", qty: 1, price: 29900 });
  assert.ok(!("batchId" in plain) && !("batchNo" in plain) && !("expiry" in plain));
  const bad = M.cleanLine({ itemId: uid(1), name: "Cover", qty: 1, price: 29900, batchId: "nope", batchNo: "", expiry: "2027-13-45" });
  assert.ok(!("batchId" in bad) && !("batchNo" in bad) && !("expiry" in bad));
  const good = M.cleanLine({ itemId: uid(1), name: "Cover", qty: 1, price: 29900, batchId: uid(7), batchNo: " B-7 ", expiry: "2027-03-31" });
  assert.deepEqual([good.batchId, good.batchNo, good.expiry], [uid(7), "B-7", "2027-03-31"]);
  assert.equal(M.batchLabel(good), "Batch B-7 · Exp 03/2027"); assert.equal(M.batchLabel(plain), ""); assert.equal(M.batchLabel({ batchNo: "X" }), "Batch X");
});

test("cleaners: the batch switch is only for a counted item; a purchase line carries its batch only when something of it was typed", () => {
  assert.equal(M.cleanItemFields({ name: "Syrup", kind: "accessory", track_batch: true }).track_batch, true);
  assert.equal(M.cleanItemFields({ name: "Phone", kind: "phone", track_batch: true }).track_batch, false, "a phone is one IMEI at a time");
  assert.equal(M.cleanItemFields({ name: "Fitting", kind: "service", track_batch: true }).track_batch, false);
  assert.equal(M.cleanItemFields({ name: "Cover", kind: "accessory" }).track_batch, false);
  const noBatch = M.cleanPurchaseLine({ itemId: uid(1), name: "Cover", qty: 4, cost: 5000 });
  assert.ok(!("batch" in noBatch));
  assert.deepEqual(M.cleanPurchaseLine({ itemId: uid(1), qty: 4, cost: 5000, batch: { batch_no: " L22 ", expiry_date: "2027-05-31", mfg_date: "bad", mrp: 15000 } }).batch, { batch_no: "L22", mfg_date: "", expiry_date: "2027-05-31", mrp: 15000 });
  assert.deepEqual(M.cleanBatchFields({ batch_no: "L1", expiry_date: "2027-01-31", qty: "12", cost: 9900, mrp: -5 }), { batch_no: "L1", mfg_date: null, expiry_date: "2027-01-31", qty: 12, cost: 9900, mrp: 0 });
});

test("expiry buckets: expired, within 30, 60, 90 days — each batch once, soonest first, empty and undated batches left out", () => {
  const all = [batch(1, "2026-12-28", 2), batch(2, "2027-01-28", 1), batch(3, "2027-01-29", 1), batch(4, "2027-02-27", 1), batch(5, "2027-03-29", 1), batch(6, "2027-03-30", 1), batch(7, null, 9), batch(8, "2026-11-01", 0)];
  const b = M.expiryBuckets(all, TODAY);
  assert.deepEqual([b.expired, b.d30, b.d60, b.d90].map((l) => l.map((x) => x.batch_no)), [["B1"], ["B2"], ["B3", "B4"], ["B5"]]);
  assert.deepEqual(M.expiryCounts(all, TODAY), { expired: 1, soon: 1 });
  assert.deepEqual(M.expiryCounts([], TODAY), { expired: 0, soon: 0 });
  assert.equal(M.expiryWord("2027-03-31"), "Exp 03/2027"); assert.equal(M.expiryWord(null), "");
});
