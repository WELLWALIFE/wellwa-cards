// Run: node --test src/lib/module-property.test.mjs
// Modules C — property listing: the owner's items read as listings from their own Details rows; nothing made up.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const p = await jiti.import("./module-property.ts");
const m = await jiti.import("./site-modules.ts");

const item = (name, specs, extra = {}) => ({ name, features: [], specs: specs.map(([label, value]) => ({ label, value })), ...extra });

test("listingOf: an item with none of the rows is not a listing; samples and nameless items neither", () => {
  assert.equal(p.listingOf(item("Sofa", [["Material", "Teak"], ["Warranty", "5 years"]])), null);
  assert.equal(p.listingOf(item("3 BHK Flat", [])), null);
  assert.equal(p.listingOf(item("X", [["BHK", "3"]], { sample: true })), null);
  assert.equal(p.listingOf(item(" ", [["BHK", "3"]])), null);
  assert.equal(p.listingOf(null), null);
});

test("listingOf: English rows, as written; price, budget, photos once", () => {
  const l = p.listingOf(item("Green Valley 3 BHK", [["Type", "Apartment"], ["BHK", "3"], ["Carpet area", "1,450 sq ft"], ["Locality", "Sector 4, Rewari"], ["Status", "Ready to move"]],
    { price: "₹68 lakh", images: ["/a.jpg", "/b.jpg"], imageUrl: "/a.jpg", desc: "Corner flat" }));
  assert.equal(l.kind, "flat");
  assert.equal(l.kindText, "Apartment");
  assert.equal(l.bhk, 3);
  assert.equal(l.bhkText, "3 BHK");
  assert.equal(l.area, "1,450 sq ft");
  assert.equal(l.locality, "Sector 4, Rewari");
  assert.equal(l.status, "ready");
  assert.equal(l.price, "₹68 lakh");
  assert.equal(l.rupees, 6800000);
  assert.equal(l.budget, "50-100");
  assert.deepEqual(l.photos, ["/a.jpg", "/b.jpg"]);
});

test("listingOf: Hindi rows, a price on request, an area without a number is the place", () => {
  const l = p.listingOf(item("शिव एन्क्लेव प्लॉट", [["प्रकार", "प्लॉट"], ["क्षेत्रफल", "200 गज"], ["Area", "धारूहेड़ा रोड"], ["स्थिति", "निर्माणाधीन"]], { price: "On request" }));
  assert.equal(l.kind, "plot");
  assert.equal(l.bhk, 0);
  assert.equal(l.area, "200 गज");
  assert.equal(l.locality, "धारूहेड़ा रोड");
  assert.equal(l.status, "uc");
  assert.equal(l.price, "");
  assert.equal(l.rupees, null);
  assert.equal(l.budget, "");
  const k = p.listingOf(item("Kothi", [["Locality", "Model Town"]], { category: "Independent house" }));
  assert.equal(k.kind, "house");
  assert.equal(p.listingOf(item("2 BHK Builder Floor", [["Locality", "Sector 3"]])).bhk, 2);
});

test("rupeesOf: lakhs, crores, commas, Hindi; a range or a request is not one amount", () => {
  assert.equal(p.rupeesOf("₹45 lakh"), 4500000);
  assert.equal(p.rupeesOf("45 L"), 4500000);
  assert.equal(p.rupeesOf("1.2 Cr"), 12000000);
  assert.equal(p.rupeesOf("₹ 45,00,000"), 4500000);
  assert.equal(p.rupeesOf("1.25 करोड़"), 12500000);
  assert.equal(p.rupeesOf("₹38 लाख"), 3800000);
  assert.equal(p.rupeesOf("Rs. 90 lacs onwards"), 9000000);
  assert.equal(p.rupeesOf("45–50 lakh"), null);
  assert.equal(p.rupeesOf("Price on request"), null);
  assert.equal(p.rupeesOf(""), null);
  const shop = p.listingOf(item("Shop on rent", [["Type", "Shop"]], { price: "₹18,000 / month" }));
  assert.equal(shop.rent, true);
  assert.equal(shop.rupees, 18000);
  assert.equal(shop.budget, "rent");
  assert.equal(p.budgetOf(2.1e7, false), "200+");
  assert.equal(p.budgetOf(2.4e6, false), "u25");
});

test("kindOf / bhkOf / statusOf", () => {
  assert.equal(p.kindOf("Showroom"), "shop");
  assert.equal(p.kindOf("ऑफ़िस स्पेस"), "office");
  assert.equal(p.kindOf("Villa"), "house");
  assert.equal(p.kindOf("मकान"), "house");
  assert.equal(p.kindOf("Farm"), "");
  assert.equal(p.bhkOf("3BHK + study"), 3);
  assert.equal(p.bhkOf("1 RK"), 1);
  assert.equal(p.bhkOf("Studio"), 0);
  assert.equal(p.statusOf("Possession in Dec 2027"), "uc");
  assert.equal(p.statusOf("रेडी टू मूव"), "ready");
  assert.equal(p.statusOf("Resale"), "");
});

test("listingsOf, chipsOf, matches: only what the listings carry; a filter of one choice is not offered", () => {
  const items = [
    item("A 2 BHK", [["Type", "Flat"], ["BHK", "2"]], { price: "₹32 lakh" }),
    item("B 3 BHK", [["Type", "Flat"], ["BHK", "3 BHK"]], { price: "₹68 lakh" }),
    item("C 5 BHK", [["Type", "Villa"], ["BHK", "5"]], { price: "₹2.4 crore" }),
    item("D Plot", [["Type", "Plot"], ["Area", "200 sq yd"]], { price: "₹45 lakh" }),
    item("a 2 bhk", [["Type", "Flat"]]),
    item("Sofa", [["Material", "Teak"]]),
  ];
  const list = p.listingsOf(items);
  assert.deepEqual(list.map((l) => l.name), ["A 2 BHK", "B 3 BHK", "C 5 BHK", "D Plot"]);
  const c = p.chipsOf(list, false);
  assert.deepEqual(c.kind.map((x) => x.label), ["Flats", "Houses", "Plots"]);
  assert.deepEqual(c.bhk.map((x) => x.label), ["2 BHK", "3 BHK", "4+ BHK"]);
  assert.deepEqual(c.budget.map((x) => x.label), ["₹25–50 lakh", "₹50 lakh–1 crore", "₹2 crore +"]);
  assert.equal(p.chipsOf(list, true).budget[2].label, "₹2 करोड़ +");
  const by = (f) => list.filter((l) => p.matches(l, { ...p.NO_FILTER, ...f })).map((l) => l.name);
  assert.deepEqual(by({}), ["A 2 BHK", "B 3 BHK", "C 5 BHK", "D Plot"]);
  assert.deepEqual(by({ bhk: 4 }), ["C 5 BHK"]);
  assert.deepEqual(by({ kind: "flat", budget: "25-50" }), ["A 2 BHK"]);
  assert.deepEqual(by({ kind: "plot", bhk: 2 }), []);
  assert.deepEqual(p.chipsOf([list[0]], false), { kind: [], bhk: [], budget: [] });
});

test("site.modules.property: kept only when on; live when on", () => {
  assert.deepEqual(m.cleanModules({ property: { on: true, junk: 1 } }), { property: { on: true } });
  assert.equal(m.cleanModules({ property: { on: false } }), null);
  assert.equal(m.moduleLive({ property: { on: true } }, "property"), true);
  assert.equal(m.moduleLive({}, "property"), false);
});
