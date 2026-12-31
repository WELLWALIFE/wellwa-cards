// node --test src/lib/jewellery-stock-take.test.mjs — the stock-take: which tags were not seen, which should not be here.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const T = await jiti.import("./jewellery-stock-take.ts");

const piece = (tag, status = "in_stock", counter = "") => ({ tag, status, item_type: "ring", descr: "Ring", purity: "g22", net_mg: 5000, counter });
const stock = [
  piece("RI00001", "in_stock", "Counter 1"), piece("RI00002", "in_stock", "Counter 1"), piece("CH00003", "in_stock", "Locker"),
  piece("RI00004", "approval", "Counter 1"), piece("RI00005", "sold", "Counter 1"), piece("RI00006", "melted"), piece("RI00007", "returned"),
];
const tags = (a) => a.map((p) => p.tag);

test("what a scanner or a person types: split, cleaned, each tag once", () => {
  assert.deepEqual(T.tagsFrom(" ri-00001\nRI00002, ch00003;;  "), ["RI00001", "RI00002", "CH00003"]);
  assert.deepEqual(T.tagsFrom(""), []);
  const a = T.addScans(["RI00001"], ["ri00001", "RI00002", "RI00002", ""]);
  assert.deepEqual(a.list, ["RI00001", "RI00002"]); assert.deepEqual(a.fresh, ["RI00002"]); assert.deepEqual(a.repeats, ["RI00001", "RI00002"]);
});

test("nothing scanned: every piece in stock is missing; approval pieces are apart; sold ones are not expected", () => {
  const r = T.stockTake(stock, []);
  assert.equal(r.expected, 3);
  assert.deepEqual(tags(r.missing), ["RI00001", "RI00002", "CH00003"]);
  assert.deepEqual(tags(r.onApproval), ["RI00004"]);
  assert.deepEqual(r.seen, []); assert.deepEqual(r.odd, []);
});

test("scanned: seen and missing add up to what is expected; odd tags say why", () => {
  const r = T.stockTake(stock, ["RI00001", "ch00003", "RI00004", "RI00005", "RI00006", "RI00007", "ZZ99999", "RI00001"]);
  assert.deepEqual(tags(r.seen), ["RI00001", "CH00003"]);
  assert.deepEqual(tags(r.missing), ["RI00002"]);
  assert.equal(r.seen.length + r.missing.length, r.expected);
  assert.deepEqual(r.onApproval, []);                                  // it was scanned, so it is here: shown as odd instead
  assert.deepEqual(r.odd.map((o) => [o.tag, o.why]), [["RI00004", "approval"], ["RI00005", "sold"], ["RI00006", "melted"], ["RI00007", "returned"], ["ZZ99999", "unknown"]]);
  assert.equal(r.odd.at(-1).piece, null);
});

test("one counter at a time: only its pieces are expected; a piece of another counter scanned here is odd", () => {
  assert.deepEqual(T.countersOf(stock), ["Counter 1", "Locker"]);
  const r = T.stockTake(stock, ["RI00001", "CH00003"], "Counter 1");
  assert.equal(r.expected, 2);
  assert.deepEqual(tags(r.seen), ["RI00001"]); assert.deepEqual(tags(r.missing), ["RI00002"]);
  assert.deepEqual(r.odd.map((o) => [o.tag, o.why]), [["CH00003", "other_counter"]]);
  assert.deepEqual(tags(r.onApproval), ["RI00004"]);
  const all = T.stockTake(stock, ["RI00001", "RI00002", "CH00003"]);
  assert.equal(all.missing.length, 0); assert.equal(all.seen.length, 3);
});

test("the missing list as CSV rows", () => {
  const r = T.stockTake(stock, ["RI00001"]);
  assert.deepEqual(T.missingRows(r.missing, (k) => (k === "g22" ? "22K (916)" : k)), [["Tag", "Item", "Purity", "Net (g)", "Counter"], ["RI00002", "Ring", "22K (916)", "5.000", "Counter 1"], ["CH00003", "Ring", "22K (916)", "5.000", "Locker"]]);
});
