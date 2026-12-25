// Run: node --test src/lib/gm-file-calc.test.mjs
// The AI Manager's file on the business: which things count as known, what is asked for first, and that a part which could not be
// read is never called missing.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const F = await jiti.import("./gm-file-calc.ts");

const EMPTY = { person: "", business: "", trade: "", phone: "", city: "", address: "", map: "", hours: "", about: "", aboutGuessed: false, logo: "", photo: "", gstin: "", upi: "", since: "", areas: "", instagram: "", facebook: "",
  photos: 0, reviews: 0, products: 0, site: false, domain: null, shop: false, items: null, bills: null, google: "none", social: "none", onlinePay: false, team: 0, goals: 0, docs: 0, docsDue: [] };
const FULL = { ...EMPTY, person: "Asha", business: "Asha Sweets", trade: "Sweet shop", phone: "9876543210", city: "Rewari", address: "Shop 12, Main Bazaar", map: "https://maps.app.goo.gl/x", hours: "10-8", about: "We make sweets.",
  logo: "l.png", photo: "p.jpg", gstin: "06ABCDE1234F1Z5", upi: "a@upi", since: "2012", areas: "Rewari", instagram: "asha", photos: 4, reviews: 5, products: 6, site: true, domain: true, shop: true, items: 9, bills: 3,
  google: "ok", social: "ok", onlinePay: true, team: 2, goals: 1, docs: 2 };
const keys = (list) => list.map((i) => i.key);

test("a new account: the needed things are asked for first, each with a way to give it", () => {
  const v = F.fileView(EMPTY, "2026-12-25");
  assert.equal(v.known, 0);
  assert.ok(v.mustLeft >= 8);
  assert.deepEqual(keys(v.next).slice(0, v.mustLeft), keys(v.next.filter((i) => i.need === "must")));
  assert.equal(v.next[0].key, "business");
  for (const i of v.items) assert.ok(i.say || i.href, `${i.key} has a way to be given`);
  // Not asked of an account that cannot have it: bill-book items without the bill book, a domain or online payment without a website or products.
  for (const k of ["items", "domain", "pay"]) assert.ok(!keys(v.items).includes(k), k);
});

test("a full account: everything known, nothing asked", () => {
  const v = F.fileView(FULL, "2026-12-25");
  assert.equal(v.known, v.total);
  assert.equal(v.next.length, 0);
  assert.match(F.fileFactsLine(v), /Nothing is missing/);
});

test("an About the app wrote from the name alone is not the owner's: still asked for, and it says why", () => {
  const v = F.fileView({ ...FULL, aboutGuessed: true }, "2026-12-25");
  assert.deepEqual(keys(v.next), ["about"]);
  assert.match(v.next[0].whyEn, /written by the app/);
  assert.equal(v.items.find((i) => i.key === "about").value, "");
});

test("what could not be read is left out, never called missing", () => {
  const v = F.fileView({ ...FULL, products: null, reviews: null, google: null, social: null, team: null, goals: null, docs: null, site: null, onlinePay: null }, "2026-12-25");
  assert.equal(v.next.length, 0);
  for (const k of ["products", "reviews", "google", "social", "team", "goal", "docs", "site", "pay"]) assert.ok(!keys(v.items).includes(k), k);
});

test("a login that ran out is asked for again; papers near their date are shown, the passed ones marked", () => {
  const v = F.fileView({ ...FULL, google: "reconnect", docsDue: [{ title: "Shop licence", day: "2027-01-10" }, { title: "Insurance", day: "2026-12-01" }] }, "2026-12-25");
  assert.deepEqual(keys(v.next), ["google"]);
  assert.match(v.next[0].en, /connect it again/);
  assert.deepEqual(v.due, [{ title: "Insurance", day: "2026-12-01", late: true }, { title: "Shop licence", day: "2027-01-10", late: false }]);
  assert.match(F.fileFactsLine(v), /Papers running out: Insurance \(2026-12-01\); Shop licence/);
});
