// Run: node --test src/lib/seo-fix.test.mjs
// What the AI Manager fills in for Google: only what is empty, only from what the owner gave; the AI's words are checked.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const X = await jiti.import("./seo-fix.ts");
const F = { business: "Asha Store", trade: "Sweet shop", city: "Jaipur", areas: ["Malviya Nagar", " ", "Malviya Nagar", "C-Scheme"], reach: "local" };
const about = "x".repeat(90);

test("the gaps: only what is empty, from Setup; what only the owner can give is named", () => {
  let g = X.seoGaps({ pages: [], about: "" }, F, 0);
  assert.deepEqual(g.set, { city: "Jaipur", category: "Sweet shop", areas: ["Malviya Nagar", "C-Scheme"] });
  assert.deepEqual([g.needTitle, g.needDesc, g.left], [true, true, ["about", "items"]]);
  g = X.seoGaps({ pages: [], about, seoTitle: "T", seoDescription: "D", seo: { city: "Delhi", category: "Bakery", areas: ["Rohini"] } }, F, 5);
  assert.deepEqual(g, { set: {}, needTitle: false, needDesc: false, left: [] });
  // no areas given: the reach, else the city
  assert.deepEqual(X.seoGaps({ pages: [], about }, { ...F, areas: [], reach: "india" }, 3).set.areas, ["All India"]);
  assert.deepEqual(X.seoGaps({ pages: [], about }, { ...F, areas: [], reach: "online" }, 3).set.areas, ["Online", "Worldwide"]);
  assert.deepEqual(X.seoGaps({ pages: [], about }, { ...F, areas: [] }, 3).set.areas, ["Jaipur"]);
  assert.deepEqual(X.seoGaps({ pages: [], about, seo: { city: "Delhi" } }, { ...F, areas: [], city: "" }, 3).set.areas, ["Delhi"]);
  // nothing known: nothing invented; the trade "Other" is not a type of business
  assert.deepEqual(X.seoGaps({ pages: [], about }, { business: "", trade: "Other", city: "", areas: [], reach: "local" }, 3).set, {});
});

test("the AI's words are kept only inside their limits", () => {
  const d = "Fresh sweets and namkeen in Jaipur, made daily. Order on WhatsApp or visit the shop today.";
  assert.deepEqual(X.cleanSeoWords({ title: "Asha Store – Sweet Shop in Jaipur", description: d }, "Asha Store"), { title: "Asha Store – Sweet Shop in Jaipur", description: d });
  assert.equal(X.cleanSeoWords({ title: "Best Sweet Shop in Jaipur City", description: d }, "Asha Store").title, "");     // does not name the business
  assert.equal(X.cleanSeoWords({ title: "Asha", description: "short" }, "Asha Store").title, "");
  assert.equal(X.cleanSeoWords({ title: "Asha " + "x".repeat(70), description: "y".repeat(200) }, "Asha Store").description, "");
  assert.deepEqual(X.cleanSeoWords(null, "Asha"), { title: "", description: "" });
});

test("filling in never writes over what is there; the card's lines say each thing", () => {
  const set = { city: "Jaipur", category: "Sweet shop", areas: ["A"], seoTitle: "Asha Store – Sweets in Jaipur", seoDescription: "d".repeat(80) };
  let r = X.applySeo({ pages: [], about: "" }, set);
  assert.equal(r.changed, true);
  assert.deepEqual([r.card.seo, r.card.seoTitle], [{ city: "Jaipur", category: "Sweet shop", areas: ["A"] }, set.seoTitle]);
  r = X.applySeo({ pages: [], seoTitle: "Mine", seoDescription: "Mine too", seo: { city: "Delhi", category: "Bakery", areas: ["Rohini"], googleVerify: "abc" } }, set);
  assert.equal(r.changed, false);
  assert.deepEqual([r.card.seo.city, r.card.seo.googleVerify, r.card.seoTitle], ["Delhi", "abc", "Mine"]);
  r = X.applySeo({ pages: [], seo: { city: "Delhi", googleVerify: "abc" } }, set);
  assert.deepEqual(r.card.seo, { city: "Delhi", googleVerify: "abc", category: "Sweet shop", areas: ["A"] });
  assert.equal(X.seoLines(set, false).length, 5);
  assert.match(X.seoLines({ city: "Jaipur" }, true)[0], /^शहर: “Jaipur”/);
  assert.equal(X.seoLeftLines(["about", "items"], false).length, 2);
});
