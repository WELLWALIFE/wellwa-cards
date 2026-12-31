// node --test src/lib/mobile-more.test.mjs — the wholesale price and the reason of a corrected count (migration 0160).
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const M = await jiti.import("./mobile.ts");

test("the wholesale price: only when asked for, and only where the item has one", () => {
  const both = { price_paise: 10000, price2_paise: 8500 }, one = { price_paise: 10000, price2_paise: 0 }, old = { price_paise: 10000 };
  assert.equal(M.priceFor(both, false), 10000); assert.equal(M.priceFor(both, true), 8500);
  assert.equal(M.priceFor(one, true), 10000); assert.equal(M.priceFor(old, true), 10000);
  assert.equal(M.cleanItemFields({ kind: "accessory", name: "Cover", price_paise: 10000, price2_paise: "8500.4" }).price2_paise, 8500);
  assert.equal(M.cleanItemFields({ kind: "accessory", name: "Cover", price_paise: 10000 }).price2_paise, 0);
  assert.equal(M.cleanItemFields({ kind: "accessory", name: "Cover", price2_paise: -5 }).price2_paise, 0);
  assert.ok(M.ITEM_COLS_MORE.endsWith(",price2_paise")); assert.ok(!M.ITEM_COLS.includes("price2_paise"));   // the old list still works before the migration
});

test("why a count was corrected: one of the listed reasons, or none", () => {
  assert.equal(M.stockReason("damage"), "damage"); assert.equal(M.stockReason("anything"), ""); assert.equal(M.stockReason(undefined), "");
  assert.equal(M.stockReasonWord("lost"), "Lost / stolen"); assert.equal(M.stockReasonWord("lost", true), "खो गया / चोरी"); assert.equal(M.stockReasonWord("x"), "");
  for (const [k, en, hi] of M.STOCK_REASONS) assert.ok(k && en && hi);
});
