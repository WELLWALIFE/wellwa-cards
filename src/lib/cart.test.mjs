// Run: node --test src/lib/cart.test.mjs
// Modules B (round 7): the menu / cart reads only the owner's own prices and types the order out for WhatsApp.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const k = await jiti.import("./cart.ts");

test("readPrice: the owner's plain prices, with a unit when written", () => {
  assert.deepEqual(k.readPrice("₹1,099 / kg"), { amount: 1099, cur: "₹", unit: "kg" });
  assert.deepEqual(k.readPrice("₹60 / piece"), { amount: 60, cur: "₹", unit: "piece" });
  assert.deepEqual(k.readPrice("₹2,499"), { amount: 2499, cur: "₹", unit: "" });
  assert.deepEqual(k.readPrice("84,999"), { amount: 84999, cur: "₹", unit: "" });
  assert.deepEqual(k.readPrice("1,09,999"), { amount: 109999, cur: "₹", unit: "" });
  assert.deepEqual(k.readPrice("Rs. 450/-"), { amount: 450, cur: "Rs.", unit: "" });
  assert.deepEqual(k.readPrice("₹520 per kg"), { amount: 520, cur: "₹", unit: "kg" });
  assert.deepEqual(k.readPrice("₹ 99.50"), { amount: 99.5, cur: "₹", unit: "" });
  assert.deepEqual(k.readPrice("₹40 / प्लेट"), { amount: 40, cur: "₹", unit: "प्लेट" });
});

test("readPrice: never guesses — ranges, 'onwards', words and nothing are not a price", () => {
  for (const s of ["₹1,299 onwards", "From ₹500", "₹500 - ₹800", "₹500–800", "Ask", "price on request", "", null, undefined, "0", "₹0", "Starting 999", "2 for ₹100"]) {
    assert.equal(k.readPrice(s), null, String(s));
  }
});

test("inr: Indian grouping", () => {
  assert.equal(k.inr(999), "999");
  assert.equal(k.inr(2198), "2,198");
  assert.equal(k.inr(1234567), "12,34,567");
  assert.equal(k.inr(12.5), "12.50");
});

test("cart: add, grow, set, remove, limits", () => {
  let c = k.addToCart([], "Kaju Katli", "₹1,099 / kg");
  c = k.addToCart(c, "Kaju Katli", "₹1,099 / kg");
  c = k.addToCart(c, "Samosa", "");
  assert.deepEqual(c, [{ name: "Kaju Katli", price: "₹1,099 / kg", qty: 2 }, { name: "Samosa", price: "", qty: 1 }]);
  assert.equal(k.cartCount(c), 3);
  c = k.setQty(c, "Samosa", 4);
  assert.equal(c[1].qty, 4);
  assert.equal(k.setQty(c, "Samosa", 0).length, 1);
  assert.equal(k.addToCart([{ name: "A", price: "", qty: 98 }], "A", "", 5)[0].qty, 99);
  const full = Array.from({ length: 30 }, (_, i) => ({ name: `I${i}`, price: "", qty: 1 }));
  assert.equal(k.addToCart(full, "New", "₹1").length, 30);
});

test("cleanCart: whatever was stored becomes a safe cart", () => {
  assert.deepEqual(k.cleanCart("x"), []);
  assert.deepEqual(k.cleanCart([{ name: "  Laddu ", price: "₹10", qty: 2.4 }, { name: "Laddu", qty: 1 }, { name: "", qty: 1 }, { name: "X", qty: 0 }, null, { name: "Y", qty: 500 }]),
    [{ name: "Laddu", price: "₹10", qty: 2 }, { name: "Y", price: "", qty: 99 }]);
});

test("cartTotal: only plain prices count; the rest are 'price on WhatsApp'", () => {
  const c = [{ name: "Kaju Katli", price: "₹1,099 / kg", qty: 2 }, { name: "Samosa", price: "₹60 / piece", qty: 3 }, { name: "Thali", price: "₹200 onwards", qty: 1 }];
  assert.deepEqual(k.cartTotal(c), { total: 2378, cur: "₹", unpriced: 1 });
  assert.equal(k.lineAmount(c[0]), "₹2,198");
  assert.equal(k.lineAmount(c[2]), null);
});

test("orderText: items × qty, total, note, name and address — only what was given", () => {
  const c = [{ name: "Kaju Katli", price: "₹1,099 / kg", qty: 2 }, { name: "Gift box", price: "₹2,499", qty: 1 }, { name: "Samosa", price: "", qty: 4 }];
  assert.equal(k.orderText(c, "TEST Sweets", false, { note: " less sugar ", name: "Asha" }), [
    "Hi TEST Sweets, I'd like to order (from your website):",
    "1. Kaju Katli × 2 — ₹1,099 / kg = ₹2,198",
    "2. Gift box × 1 — ₹2,499",
    "3. Samosa × 4 — price on WhatsApp",
    "Total: ₹4,697 + 1 item priced on WhatsApp",
    "Note: less sugar",
    "Name: Asha",
  ].join("\n"));
  const hi = k.orderText([{ name: "समोसा", price: "", qty: 2 }], "TEST मिठाई", true, { address: "रेवाड़ी" });
  assert.match(hi, /^नमस्ते TEST मिठाई/);
  assert.match(hi, /समोसा × 2 — दाम WhatsApp पर/);
  assert.match(hi, /कृपया कुल दाम बताइए।/);
  assert.match(hi, /पता: रेवाड़ी$/);
  assert.equal(k.orderText([], "X", false), "");
});

test("priceText: one plain price gets Indian commas and ₹; anything else stays as written", () => {
  assert.equal(k.priceText("125000"), "₹1,25,000");
  assert.equal(k.priceText("₹125000"), "₹1,25,000");
  assert.equal(k.priceText("₹11800"), "₹11,800");
  assert.equal(k.priceText("₹1,25,000"), "₹1,25,000");
  assert.equal(k.priceText("999"), "₹999");
  assert.equal(k.priceText("Rs 1500/kg"), "Rs 1,500/kg");
  assert.equal(k.priceText("₹60 / piece"), "₹60 / piece");
  assert.equal(k.priceText("₹1,299 onwards"), "₹1,299 onwards");
  assert.equal(k.priceText("₹500–800"), "₹500–800");
  assert.equal(k.priceText("Ask"), "Ask");
  assert.equal(k.priceText(""), "");
});

test("rupeeCommas: a ₹ amount inside a caption gets Indian commas; nothing else changes", () => {
  assert.equal(k.rupeeCommas("Aura Plus 7-Plate — ₹125000"), "Aura Plus 7-Plate — ₹1,25,000");
  assert.equal(k.rupeeCommas("Pack ₹11800, set ₹ 90000"), "Pack ₹11,800, set ₹90,000");
  assert.equal(k.rupeeCommas("₹1,25,000 only"), "₹1,25,000 only");
  assert.equal(k.rupeeCommas("₹999 and 125000 views"), "₹999 and 125000 views");
  assert.equal(k.rupeeCommas("₹1500.50"), "₹1500.50");
  assert.equal(k.rupeeCommas("₹5000-8000"), "₹5,000-8000");
  assert.equal(k.rupeeCommas("₹1250,00"), "₹1250,00");
  assert.equal(k.rupeeCommas(""), "");
});
