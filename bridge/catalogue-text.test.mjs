// node --test bridge/catalogue-text.test.mjs — the catalogue on WhatsApp, the part that only thinks (bridge/catalogue-text.mjs):
// which products a customer may be shown, the plain text list for the QR-linked number, and the marks the AI sets.
import test from "node:test";
import assert from "node:assert/strict";
import { CATALOGUE_TAG, asksCatalogue, catalogueItems, catalogueOn, catalogueText, cut, matchLines, paiseOfPrice, splitCatalogue } from "./catalogue-text.mjs";

const card = {
  name: "TEST Asha", company: "TEST Asha Sweets", pages: [
    { id: "h", slug: "home", blocks: [{ id: "b1", kind: "product", title: "Sweets", items: [
      { name: "Kaju Katli", price: "₹900/kg", category: "Barfi", features: [], specs: [], images: ["https://x.test/k.jpg"] },
      { name: "Laddu", price: "300", mrp: "350", badge: "Bestseller", features: [], specs: [] },
      { name: "Sample thing", price: "", sample: true, features: [], specs: [] },
      { name: "Gift box", price: "₹1,200 onwards", features: [], specs: [] },
      { name: "Rasgulla", price: "₹400", badge: "Sold out", features: [], specs: [] },
      { name: "kaju katli", price: "₹900/kg", features: [], specs: [] },   // the home page copy of the first
    ] }] },
    { id: "p", slug: "shubhora", blocks: [{ id: "b2", kind: "product", title: "Plans", items: [{ name: "Growth plan", price: "₹999", features: [], specs: [] }] }] },
    { id: "x", slug: "hidden", hidden: true, blocks: [{ id: "b3", kind: "product", title: "Old", items: [{ name: "Old thing", price: "₹1", features: [], specs: [] }] }] },
  ],
};

test("the items: visible pages only, no samples, no Shubhora plans, each name once, price read, sold out marked", () => {
  const items = catalogueItems(card);
  assert.deepEqual(items.map((i) => i.name), ["Kaju Katli", "Laddu", "Gift box", "Rasgulla"]);
  assert.deepEqual(items.map((i) => i.paise), [90000, 30000, 0, 40000]);
  assert.deepEqual(items.map((i) => i.price), ["₹900/kg", "₹300", "₹1,200 onwards", "₹400"]);
  assert.deepEqual(items.map((i) => i.sold), [false, false, false, true]);
  assert.deepEqual([items[0].category, items[0].image, items[1].badge], ["Barfi", "https://x.test/k.jpg", "Bestseller"]);
  assert.deepEqual(items.map((i) => i.id), ["c1", "c2", "c3", "c4"]);
  assert.deepEqual(catalogueItems({ pages: [] }), []);
  assert.deepEqual(catalogueItems(null), []);
});

test("a price in paise: one plain amount only", () => {
  assert.equal(paiseOfPrice("₹1,200"), 120000);
  assert.equal(paiseOfPrice("Rs. 450/-"), 45000);
  assert.equal(paiseOfPrice("900/kg"), 90000);
  assert.equal(paiseOfPrice("₹500–800"), 0);
  assert.equal(paiseOfPrice("On request"), 0);
  assert.equal(paiseOfPrice(""), 0);
});

test("the plain text list (QR number): numbered, prices, sold out said, the rest counted, the website link last", () => {
  const items = catalogueItems(card);
  const t = catalogueText(items, { shop: "TEST Asha Sweets", link: "https://site.test/c/asha", hi: true });
  assert.match(t, /TEST Asha Sweets/);
  assert.match(t, /1\. Kaju Katli — ₹900\/kg/);
  assert.match(t, /4\. Rasgulla — ₹400 \(अभी खत्म\)/);
  assert.ok(t.trim().endsWith("https://site.test/c/asha"));
  const many = Array.from({ length: 40 }, (_, i) => ({ id: `c${i}`, name: `Item ${i}`, price: "₹10", paise: 1000, sold: false }));
  const long = catalogueText(many, { shop: "S", link: "https://s.test", hi: false });
  assert.match(long, /15\. Item 14/);
  assert.doesNotMatch(long, /16\. Item 15/);
  assert.match(long, /\+25 more/);
  assert.equal(catalogueText([], { shop: "S", link: "https://s.test", hi: true }), "");
});

test("cut: long names end in an ellipsis within the limit", () => {
  assert.equal(cut("Kaju Katli", 24), "Kaju Katli");
  const c = cut("A very long product name that will not fit", 24);
  assert.equal(c.length, 24); assert.ok(c.endsWith("…"));
});

test("the AI's mark: taken out of the reply, and the switch read from the shop's settings", () => {
  assert.deepEqual(splitCatalogue(`Ji, ye rahi list 🙂\n${CATALOGUE_TAG}`), { text: "Ji, ye rahi list 🙂", catalogue: true });
  assert.deepEqual(splitCatalogue("Ji, ₹900/kg hai."), { text: "Ji, ₹900/kg hai.", catalogue: false });
  assert.deepEqual(splitCatalogue(`${CATALOGUE_TAG}`), { text: "", catalogue: true });
  assert.equal(catalogueOn({ waCatalogue: { on: true } }), true);
  assert.equal(catalogueOn({ waCatalogue: { on: "yes" } }), false);
  assert.equal(catalogueOn({}), false);
  assert.equal(catalogueOn(null), false);
});

test("who asks for the catalogue: lists and 'what do you have', not a question about one thing", () => {
  for (const t of ["catalogue bhejo", "price list", "rate list do", "menu card", "aapke paas kya kya hai", "क्या-क्या मिलता है", "कैटलॉग भेजो", "products dikhao", "प्रोडक्ट लिस्ट", "Catalog?"]) assert.ok(asksCatalogue(t), t);
  for (const t of ["kaju katli ka rate?", "hello", "order kar do 2 laddu", "mera phone ban gaya?", ""]) assert.ok(!asksCatalogue(t), t);
});

test("the lines the AI wrote are matched to the items by name, whole or in part; one unknown name = nothing", () => {
  const items = catalogueItems(card);
  assert.deepEqual(matchLines([{ name: "kaju katli", qty: 2 }, { name: "Laddu (1 kg)", qty: 1 }], items), [{ id: "c1", name: "Kaju Katli", qty: 2, paise: 90000 }, { id: "c2", name: "Laddu", qty: 1, paise: 30000 }]);
  assert.equal(matchLines([{ name: "Kaju Katli", qty: 1 }, { name: "Jalebi", qty: 1 }], items), null);
  assert.equal(matchLines([{ name: "Gift box", qty: 1 }], items), null, "no fixed price");
  assert.equal(matchLines([{ name: "Rasgulla", qty: 1 }], items), null, "sold out");
  assert.equal(matchLines([], items), null);
});
