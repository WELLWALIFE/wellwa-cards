// Run: node --test src/lib/gm-own-calc.test.mjs
// Which small work may be done without a yes: nothing until it is switched on, only inside the limits, and money, customers and the
// public never.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const { OWN, cleanOwn, mayDo, plainRupees } = await jiti.import("./gm-own-calc.ts");
const ALL = { notes: true, stock: true, pieces: 20, price: true, pct: 5, day: 10 }, card = {};
const stock = (was, next) => ({ do: "stock", id: "i", name: "Fan", mode: "set", qty: next, was, next });
const price = (was, next, more = {}) => ({ do: "price", name: "Fan", price: next, mrp: null, site: was === null ? null : { id: "p", was, wasMrp: "", next: String(next), nextMrp: null }, bill: null, ...more });

test("the limits: off at the start, rubbish is off, numbers stay inside their bounds", () => {
  assert.deepEqual(cleanOwn(null), OWN);
  assert.deepEqual([OWN.notes, OWN.stock, OWN.price], [false, false, false]);
  assert.deepEqual(cleanOwn({ notes: "yes", stock: 1, price: true, pieces: 9999, pct: 80, day: 0 }), { ...OWN, price: true, pieces: 500, pct: 20, day: 10 });
  assert.deepEqual(cleanOwn({ pieces: "50", pct: 2.4, day: -3 }), { ...OWN, pieces: 50, pct: 2 });
});
test("nothing runs by itself while its switch is off", () => {
  for (const p of [{ do: "remind" }, { do: "lead_note" }, { do: "lead_task" }, { do: "ticket" }, stock(5, 6), { do: "item_add", qty: 1 }, price("100", 101), { do: "work" }]) assert.equal(mayDo(p, card, OWN, false, 0), false, p.do);
});
test("switched on: notes, a small count, a small price; the team's work has its own switch", () => {
  for (const p of [{ do: "remind" }, { do: "lead_note" }, { do: "lead_task" }, { do: "ticket" }, stock(5, 25), { do: "item_add", qty: 20 }, price("₹1,000", 950)]) assert.equal(mayDo(p, card, ALL, false, 0), true, p.do);
  assert.equal(mayDo({ do: "work" }, card, ALL, false, 0), false);
  assert.equal(mayDo({ do: "work" }, card, OWN, true, 0), true);
});
test("outside the limit it asks", () => {
  assert.equal(mayDo(stock(5, 26), card, ALL, false, 0), false);
  assert.equal(mayDo(stock(100, 0), card, ALL, false, 0), false);
  assert.equal(mayDo({ do: "item_add", qty: 21 }, card, ALL, false, 0), false);
  assert.equal(mayDo(price("1000", 949), card, ALL, false, 0), false);
  assert.equal(mayDo(price("1000", 1051), card, ALL, false, 0), false);
  assert.equal(mayDo(price("1000", 1050), card, ALL, false, 0), true);
  assert.equal(mayDo(price("", 1000), card, ALL, false, 0), false);            // no price before: nothing to measure against
  assert.equal(mayDo(price("500 - 700", 600), card, ALL, false, 0), false);
  assert.equal(mayDo(price("1000", 1000, { mrp: 1200 }), card, ALL, false, 0), false);
  assert.equal(mayDo(price("1000", 1010, { bill: { id: "b", was: 50000, wasMrp: 0 } }), card, ALL, false, 0), false);   // far from the bill book's price
  assert.equal(mayDo(price(null, 1010), card, ALL, false, 0), false);
});
test("a warning, a cost, the day's number reached or not known: it asks", () => {
  assert.equal(mayDo({ do: "remind" }, { warn: ["x"] }, ALL, false, 0), false);
  assert.equal(mayDo({ do: "remind" }, { cost: "2 credits" }, ALL, false, 0), false);
  assert.equal(mayDo({ do: "remind" }, card, ALL, false, 9), true);
  assert.equal(mayDo({ do: "remind" }, card, ALL, false, 10), false);
  assert.equal(mayDo({ do: "remind" }, card, ALL, false, null), false);
});
test("money, customers, the public and the website: never by itself, whatever is switched on", () => {
  for (const d of ["site_edit", "product_add", "product_off", "poster_make", "poster_words", "lead_add", "lead_stage", "bill", "bill_pay", "biz_set", "post_today", "review_reply", "google_post", "blog_write", "ad_set", "offer", "dues_remind", "po", "seo_fix", "something_new"])
    assert.equal(mayDo({ do: d, qty: 0, was: 0, next: 0 }, card, { ...ALL, day: 50 }, true, 0), false, d);
});
test("a price as the owner typed it", () => {
  assert.deepEqual(["₹1,200", "Rs. 99.50", "1200/-", " 45 ", "from 500", "500-700", "", "0"].map(plainRupees), [1200, 99.5, 1200, 45, null, null, null, null]);
});
