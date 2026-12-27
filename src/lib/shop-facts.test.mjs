import { test } from "node:test";
import assert from "node:assert/strict";
import { shopFactsOf, ITEMS_MAX } from "./shop-facts-calc.ts";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const { strangeFigures } = await jiti.import("./ai-manager-biz-calc.ts");

const site = [{ name: "Aura 5-Plate Alkaline Water Ionizer", price: "80000", benefits: ["5 plates", ""] }, { name: "Aura Plus 7-Plate Water Ionizer", price: "125000" }, { name: "Filter", price: null }];
test("the website's products come with their price, and a missing price is said", () => {
  const f = shopFactsOf(site, [], "price of 5 plate");
  assert.deepEqual(f.products_on_website[0], { name: "Aura 5-Plate Alkaline Water Ionizer", price: "80000", about: ["5 plates"] });
  assert.equal(f.products_on_website[2].price, "not entered");
  assert.equal("items_in_bill_book" in f, false);
});
test("a price from the list passes the check of figures", () => {
  assert.deepEqual(strangeFigures("Aura Plus 7-Plate: ₹1,25,000", JSON.stringify(shopFactsOf(site, [], ""))), []);
});
test("a long bill book keeps what the talk is about and says how many are left out", () => {
  const items = Array.from({ length: 200 }, (_, i) => ({ name: `Cover ${1000 + i}`, price_paise: 9900, qty: 2, kind: "part" }));
  items.push({ name: "Tempered glass", brand: "Zeta", price_paise: 14950, qty: 7, kind: "part" });
  const f = shopFactsOf([], items, "tempered glass ka daam?");
  assert.equal(f.items_in_bill_book.length, ITEMS_MAX);
  assert.deepEqual(f.items_in_bill_book[0], { name: "Zeta Tempered glass", price: 149.5, left_in_stock: 7 });
  assert.equal(f.items_not_shown_here, 201 - ITEMS_MAX);
});
test("stock is not told for a service or for goods counted by serial number", () => {
  const f = shopFactsOf([], [{ name: "Fitting", kind: "service", qty: 0, price_paise: 50000 }, { name: "Phone", serial: true, qty: 0, price_paise: 100 }], "");
  assert.equal(f.items_in_bill_book.some((x) => "left_in_stock" in x), false);
});
