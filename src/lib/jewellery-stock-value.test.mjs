// node --test src/lib/jewellery-stock-value.test.mjs — the stock's worth at the saved rate, and the profit on tagged pieces, by hand.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const V = await jiti.import("./jewellery-stock-value.ts");
const S = await jiti.import("./jewellery-stock.ts");
const J = await jiti.import("./jewellery.ts");
const R = await jiti.import("./jewellery-reports.ts");
const setup = { ...J.DEFAULT_JW_SETUP, stateCode: "06" };

// ₹7,200 a gram for 24K, ₹90 a gram for silver 999; the other purities are worked out by fineness (sellRate).
const book = { day: "2026-12-31", sell: { g24: 720000, s999: 9000 }, buy: {} };
const rateOf = (k) => J.sellRate(book, setup, k);

test("stock value: net weight × the purity's rate, by purity and by metal; sold pieces left out", () => {
  const rows = [
    { status: "in_stock", purity: "g22", pieces: 1, gross_mg: 5200, net_mg: 5000, cost_paise: 3000000 },
    { status: "approval", purity: "g22", pieces: 2, gross_mg: 10000, net_mg: 10000, cost_paise: 0 },
    { status: "sold", purity: "g22", pieces: 1, gross_mg: 9000, net_mg: 9000, cost_paise: 5000000 },
    { status: "melted", purity: "g24", pieces: 1, gross_mg: 9000, net_mg: 9000, cost_paise: 5000000 },
    { status: "in_stock", purity: "s925", pieces: 1, gross_mg: 100000, net_mg: 100000, cost_paise: 700000 },
    { status: "in_stock", purity: "g18", pieces: 1, gross_mg: 2000, net_mg: 2000 },
  ];
  const v = V.stockValue(rows, setup, rateOf);
  const g22 = v.rows.find((r) => r.purity === "g22");
  const r22 = Math.round((720000 * 916) / 999);                       // 660180 paise a gram
  assert.equal(g22.rate, r22);
  assert.equal(g22.pieces, 3); assert.equal(g22.netMg, 15000); assert.equal(g22.grossMg, 15200);
  assert.equal(g22.value, Math.round((r22 * 5000) / 1000) + Math.round((r22 * 10000) / 1000));   // ₹99,027
  assert.equal(g22.value, 9902700);
  assert.equal(g22.cost, 3000000); assert.equal(g22.costPieces, 1);
  // The weights are the same as the stock screen's own summary.
  const sum = S.stockSummary(rows, setup).find((r) => r.purity === "g22");
  assert.equal(g22.fineMg, sum.fine); assert.equal(g22.netMg, sum.net); assert.equal(g22.pieces, sum.pieces);
  // Gold first, then silver; by metal the purities add up.
  assert.deepEqual(v.rows.map((r) => r.purity), ["g22", "g18", "s925"]);
  const gold = v.byMetal.find((m) => m.metal === "gold"), silver = v.byMetal.find((m) => m.metal === "silver");
  const r18 = Math.round((720000 * 750) / 999);
  assert.equal(gold.value, 9902700 + Math.round((r18 * 2000) / 1000)); assert.equal(gold.pieces, 4); assert.equal(gold.netMg, 17000);
  assert.equal(silver.value, Math.round((Math.round((9000 * 925) / 999) * 100000) / 1000));
  assert.equal(v.total.value, gold.value + silver.value);
  assert.equal(v.total.pieces, 5); assert.equal(v.total.cost, 3700000); assert.equal(v.total.costPieces, 2); assert.equal(v.total.unpriced, 0);
});

test("no rate saved for a purity: no value for it, counted as unpriced, never guessed", () => {
  const v = V.stockValue([{ status: "in_stock", purity: "p950", pieces: 2, gross_mg: 8000, net_mg: 8000 }, { status: "in_stock", purity: "g22", pieces: 1, gross_mg: 1000, net_mg: 1000 }], setup, rateOf);
  const p = v.rows.find((r) => r.purity === "p950");
  assert.equal(p.rate, 0); assert.equal(p.value, 0); assert.equal(v.total.unpriced, 2);
  assert.equal(V.stockValue([], setup, rateOf).total.value, 0);
  assert.deepEqual(V.stockValue([{ status: "in_stock", purity: "g22", pieces: 1, gross_mg: 1000, net_mg: 1000 }], setup, () => 0).total, { pieces: 1, value: 0, cost: 0, costPieces: 0, unpriced: 1 });
});

const line = (more) => ({ desc: "Ring", itemType: "ring", purity: "g22", pieces: 1, grossMg: 5000, stoneMg: 0, netMg: 5000, rate: 660000, wastageBp: 0, making: "per_g", makingValue: 50000, stonePaise: 0, otherPaise: 0, huid: "", hsn: "7113", tag: "", ...more });
const bill = (id, code, at, lines, more = {}) => ({ id, kind: "sale", status: "paid", code, lines, old_gold: [], payments: [], discount_paise: 0, discount_on: "making", advance_paise: 0, customer_state: "", created_at: at, ...more });

test("profit: the tagged line's share of the taxable value less the typed cost; unknown costs are counted, not guessed", () => {
  // Each line: metal 5 g × ₹6,600 = ₹33,000, making 5 g × ₹500 = ₹2,500: ₹35,500 before GST.
  const b1 = bill("b1", "J/1", "2026-12-30T06:00:00Z", [line({ tag: "RI00001" }), line({ tag: "RI00002" }), line({})]);
  // A ₹1,000 discount on making on a one-line bill: taxable ₹34,500. Old gold given does not change the sale value.
  const b2 = bill("b2", "J/2", "2026-12-31T06:00:00Z", [line({ tag: "ri00003" })], { discount_paise: 100000, old_gold: [{ desc: "old", metal: "gold", grossMg: 2000, lessMg: 0, touchBp: 9160, rate: 700000 }] });
  const cancelled = bill("b3", "J/3", "2026-12-31T07:00:00Z", [line({ tag: "RI00004" })], { status: "cancelled" });
  const estimate = bill("b4", "E/1", "2026-12-31T07:00:00Z", [line({ tag: "RI00005" })], { kind: "estimate", status: "open" });
  const old = bill("b5", "J/0", "2026-11-30T07:00:00Z", [line({ tag: "RI00006" })]);
  const costs = { "b1:RI00001": 3200000, "b2:RI00003": 3600000, "b3:RI00004": 1, "b4:RI00005": 1, "b5:RI00006": 1, "zz:RI00002": 999 };
  const p = V.tagProfit([b1, b2, cancelled, estimate, old], costs, setup, { from: "2026-12-01", to: "2026-12-31" });
  assert.equal(p.pieces, 2); assert.equal(p.noCost, 1); assert.equal(p.untagged, 1);          // RI00002 has no cost on ITS bill
  assert.deepEqual(p.rows.map((r) => [r.tag, r.code, r.sale, r.cost, r.profit]), [["RI00001", "J/1", 3550000, 3200000, 350000], ["RI00003", "J/2", 3450000, 3600000, -150000]]);
  assert.equal(p.sale, 7000000); assert.equal(p.cost, 6800000); assert.equal(p.profit, 200000);
  // The sale side is the GST report's own taxable value: the shares of a bill add up to it.
  const rep = R.buildReport([b1], [], setup, { from: "2026-12-01", to: "2026-12-31" });
  assert.equal(rep.taxable, 3 * 3550000);
  const all = V.tagProfit([b1], { "b1:RI00001": 1, "b1:RI00002": 1 }, setup, { from: "2026-12-01", to: "2026-12-31" });
  assert.equal(all.sale, 2 * 3550000);
});

test("CSV rows: cost columns only for the owner", () => {
  const v = V.stockValue([{ status: "in_stock", purity: "g22", pieces: 1, gross_mg: 5200, net_mg: 5000, cost_paise: 3000000 }], setup, rateOf);
  const staff = V.stockValueRows(v, false), owner = V.stockValueRows(v, true);
  assert.equal(staff[0].length, 8); assert.equal(owner[0].length, 10);
  assert.deepEqual(owner[1], ["gold", "22K (916)", 1, "5.200", "5.000", "4.580", "6601.80", "33009.00", "30000.00", 1]);
  assert.ok(R.toCsv(owner).includes("Total"));
});
