// Run: node --test src/lib/catalogue.test.mjs
// The catalogue page reads the website's own products with the website's own rules.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const C = await jiti.import("./catalogue.ts");
const item = (name, more = {}) => ({ name, features: [], specs: [], ...more });
const card = (items, site = {}, hidden = false) => ({ username: "asha", site, pages: [{ id: "h", slug: "home", label: "Home", blocks: [] }, { id: "p", slug: "products", label: "Products", hidden, blocks: [{ id: "b", kind: "product", title: "", items }] }] });

test("no products, sample items and hidden pages give nothing", () => {
  assert.deepEqual(C.catalogueOf(card([])), { groups: [], count: 0 });
  assert.equal(C.catalogueOf(card([item("Sample fan", { sample: true }), item("   ")])).count, 0);
  assert.equal(C.catalogueOf(card([item("Plan A")], {}, true)).count, 0);
});

test("one list under six products; by kind from six up; prices with Indian commas, hidden when the owner hid them", () => {
  let c = C.catalogueOf(card([item("Fan", { price: "2400", mrp: "3000", images: ["https://x.test/a.jpg", "https://x.test/b.jpg"], desc: "  Quiet   and strong " }), item("Bulb", { price: "₹90 each", mrp: "₹90 each", imageUrl: "javascript:alert(1)", features: ["9 W", "2 year warranty", "cool white"] })]));
  assert.equal(c.groups.length, 1); assert.equal(c.groups[0].name, "");
  assert.deepEqual(c.groups[0].items[0], { name: "Fan", slug: "p-fan", photo: "https://x.test/a.jpg", price: "₹2,400", mrp: "₹3,000", desc: "Quiet and strong", badge: "" });
  assert.deepEqual([c.groups[0].items[1].photo, c.groups[0].items[1].price, c.groups[0].items[1].mrp, c.groups[0].items[1].desc], ["", "₹90 each", "", "9 W · 2 year warranty"]);
  const six = [item("A", { category: "Fans" }), item("B", { category: "Lights" }), item("C", { category: "Fans" }), item("D"), item("E", { category: "Lights" }), item("F", { category: "Fans", price: "100" })];
  c = C.catalogueOf(card(six));
  assert.deepEqual(c.groups.map((g) => [g.name, g.items.map((i) => i.name).join("")]), [["Fans", "ACF"], ["Lights", "BE"], ["", "D"]]);
  assert.equal(c.count, 6);
  assert.equal(C.catalogueOf(card(six.slice(0, 5))).groups.length, 1);                       // five: one list
  c = C.catalogueOf(card(six, { catalog: { price: "off" } }));
  assert.equal(c.groups[0].items[2].price, "");                                               // prices switched off on the website
  assert.match(C.askText("Fan", "Asha Store", false), /"Fan" \(from your catalogue\)/);
  assert.match(C.askText("Fan", "", true), /^नमस्ते, मुझे "Fan"/);
});
