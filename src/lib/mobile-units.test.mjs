// node --test src/lib/mobile-units.test.mjs — units and part quantities (migration 0158): what may be a part, and the money of it.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const M = await jiti.import("./mobile.ts");
const G = await jiti.import("./gst-files.ts");
const plain = { gstOn: false, stateCode: "" }, gst = { gstOn: true, stateCode: "06" };

test("every unit of an item is a unit the government knows; only weight, volume, length and area are sold in parts", () => {
  for (const [k, en, hi] of M.ITEM_UNITS) { assert.ok(G.UNITS.some(([u]) => u === k), k); assert.ok(en && hi); }
  for (const u of ["KGS", "GMS", "LTR", "MTR", "SQF", "SQM", "QTL", "TON"]) assert.equal(M.isLoose(u), true, u);
  for (const u of ["", "BOX", "DOZ", "PAC", undefined, null, "kgs", "XYZ"]) assert.equal(M.isLoose(u), false, String(u));
  assert.equal(M.cleanUnit("kgs"), "KGS"); assert.equal(M.cleanUnit("XYZ"), ""); assert.equal(M.cleanUnit(undefined), "");
  assert.equal(M.qtyFor("KGS", "1.2345"), 1.235); assert.equal(M.qtyFor("", 1.6), 2); assert.equal(M.qtyFor("BOX", 2.4), 2);
  assert.equal(M.q3(0.1 + 0.2), 0.3);
  assert.equal(M.qtyText(1.5, "KGS"), "1.5 kg"); assert.equal(M.qtyText(1.5, "KGS", true), "1.5 किलो"); assert.equal(M.qtyText(3), "3"); assert.equal(M.qtyText(2, "BOX"), "2 box");
});

test("a line: parts only with a loose unit; a line without a unit is exactly the line it always was", () => {
  const old = M.cleanLine({ name: "Cover", qty: 2.6, price: 29900 });
  assert.equal(old.qty, 3); assert.equal("unit" in old, false);
  assert.equal(M.cleanLine({ name: "Box", qty: 2.6, price: 100, unit: "BOX" }).qty, 3);
  const kg = M.cleanLine({ name: "Sugar", qty: "1.2504", price: 4500, unit: "KGS" });
  assert.equal(kg.qty, 1.25); assert.equal(kg.unit, "KGS");
  assert.equal(M.cleanLine({ name: "Sugar", qty: 0, price: 4500, unit: "KGS" }).qty, 1);          // nothing typed: one, as always
  assert.equal(M.cleanLine({ name: "Sugar", qty: 0.0004, price: 4500, unit: "KGS" }).qty, 0.001);  // never zero
});

test("the money of a part: whole paise, and the bill adds up", () => {
  // 1.5 kg at ₹33.33: 4999.5 paise is 5000 (₹50.00), not a half paisa.
  assert.equal(M.lineAmounts({ qty: 1.5, price: 3333, discount: 0, gstBp: 0 }, false).gross, 5000);
  const lines = [M.cleanLine({ name: "Sugar", qty: 1.25, price: 4500, unit: "KGS", cost: 4000, gstBp: 500 }), M.cleanLine({ name: "Cover", qty: 2, price: 10000, cost: 6000, gstBp: 1800 })];
  const t = M.billTotals({ lines, payments: [], discountPaise: 0, customerState: "" }, gst);
  assert.equal(t.gross, 5625 + 20000); assert.equal(t.total, 25600);            // ₹256.25 rounds to ₹256
  assert.equal(t.cost, 5000 + 12000); assert.equal(t.qty, 3.25);
  assert.equal(t.taxable + t.gst + t.roundOff, t.total); assert.equal(t.cgst + t.sgst, t.gst);
  // Whole pieces: nothing moved (the same numbers as before part quantities).
  const w = M.billTotals({ lines: [M.cleanLine({ name: "Cover", qty: 3, price: 29900, cost: 12000 })], payments: [], discountPaise: 0, customerState: "" }, plain);
  assert.equal(w.gross, 89700); assert.equal(w.cost, 36000); assert.equal(w.qty, 3);
});

test("a return of a part: only as much as was sold, at what was really paid", () => {
  const bill = { lines: [M.cleanLine({ name: "Cloth", qty: 2.5, price: 20000, unit: "MTR" }), M.cleanLine({ name: "Cover", qty: 2, price: 10000 })], payments: [], discount_paise: 0, customer_state: "", gst_on: false };
  const r = M.returnLines(bill, [0, 0], [0.75, 1.4]);
  assert.equal(r.length, 2); assert.equal(r[0].qty, 0.75); assert.equal(r[0].unit, "MTR"); assert.equal(r[1].qty, 1);   // pieces stay whole
  assert.equal(M.lineAmounts(r[0], false).net, 15000);
  assert.equal(M.returnLines(bill, [2, 0], [0.75, 0]), null);                 // 2 of 2.5 are back already: 0.75 is too much
  assert.equal(M.returnLines(bill, [2, 0], [0.5, 0])[0].qty, 0.5);
});

test("an item: a unit only on a counted thing; batches only in whole pieces; the low mark may be a part", () => {
  const f = M.cleanItemFields({ kind: "accessory", name: "Sugar", unit: "kgs", low_qty: "2.5", track_batch: true });
  assert.equal(f.unit, "KGS"); assert.equal(f.low_qty, 2.5); assert.equal(f.track_batch, false);
  assert.equal(M.cleanItemFields({ kind: "phone", name: "Redmi", unit: "KGS" }).unit, "");
  assert.equal(M.cleanItemFields({ kind: "service", name: "Fitting", unit: "MTR" }).unit, "");
  const box = M.cleanItemFields({ kind: "accessory", name: "Tablets", unit: "BOX", low_qty: "2.5", track_batch: true });
  assert.equal(box.low_qty, 3); assert.equal(box.track_batch, true);
  assert.equal(M.cleanPurchaseLine({ itemId: "00000000-0000-4000-8000-000000000001", qty: "12.5", cost: 4000, unit: "KGS" }).qty, 12.5);
  assert.equal(M.cleanPurchaseLine({ itemId: "00000000-0000-4000-8000-000000000001", qty: "12.5", cost: 4000 }).qty, 13);
});
