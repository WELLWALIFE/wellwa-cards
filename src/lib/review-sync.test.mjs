// Run: node --test src/lib/review-sync.test.mjs
// A review written in the app shows on the website (owner, 22 Dec 2026: "maine review likha, lekin site par nazar nahi aa raha").
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const { withAppReviews } = await jiti.import("./review-sync.ts");

const sample = (n) => ({ sample: true, rating: 0, name: `Your customer's name ${n}`, text: "Your customer's review will show here." });
const card = (blocks) => ({ language: "en", links: [], pages: [{ id: "h", slug: "home", label: "Home", blocks }] });
const rev = (id, name, text, extra = {}) => ({ id, customer_name: name, text, rating: 5, city: "", ...extra });
const items = (c) => c.pages[0].blocks.find((b) => b.kind === "testimonials")?.items;

test("a real review takes the place of the placeholders", () => {
  const c = withAppReviews(card([{ id: "t", kind: "testimonials", title: "What customers say", items: [sample(1), sample(2), sample(3)] }]), [rev("r1", "JS Yadav", "Really Fantastic Experience.", { city: "Rewari" })]);
  assert.deepEqual(items(c), [{ name: "JS Yadav, Rewari", text: "Really Fantastic Experience.", rating: 5, rid: "r1" }]);
});

test("an edit and a delete are followed; the owner's own and Google's lines stay; nothing is shown twice", () => {
  const own = { name: "Asha", text: "Typed on the card", rating: 4 }, g = { name: "Ravi", text: "From Google", rating: 5, source: "google" };
  const copied = { name: "JS Yadav", text: "Really Fantastic Experience.", rating: 5 };   // an old build copied it in, without rid
  const c0 = card([{ id: "t", kind: "testimonials", title: "", items: [own, g, copied] }]);
  const c1 = withAppReviews(c0, [rev("r1", "JS Yadav", "Really Fantastic Experience.")]);
  assert.deepEqual(items(c1).map((i) => i.name), ["JS Yadav", "Asha", "Ravi"]);
  const c2 = withAppReviews(c1, [rev("r1", "JS Yadav", "Changed words")]);
  assert.equal(items(c2)[0].text, "Changed words");
  assert.equal(items(c2).length, 3);
  const c3 = withAppReviews(c2, []);
  assert.deepEqual(items(c3), [own, g]);
  assert.equal(withAppReviews(c3, []), c3, "nothing to change = the same card");
});

test("no review at all keeps the placeholders; no reviews section gets one on the home page before the contact form", () => {
  const c0 = card([{ id: "t", kind: "testimonials", title: "", items: [sample(1)] }]);
  assert.equal(withAppReviews(c0, []), c0);
  const c1 = withAppReviews(card([{ id: "a", kind: "about", title: "", body: "" }, { id: "c", kind: "contact", title: "" }]), [rev("r1", "A", "Good")], 7);
  assert.deepEqual(c1.pages[0].blocks.map((b) => b.id), ["a", "app-reviews-7", "c"]);
  const c2 = card([{ id: "a", kind: "about", title: "", body: "" }]);
  assert.equal(withAppReviews(c2, []), c2);
  assert.equal(withAppReviews(c2, [rev("r1", "", "no name")]), c2);
});

test("saving, approving and deleting a review write it to the website", () => {
  const api = readFileSync(new URL("../app/api/poster/testimonials/route.ts", import.meta.url), "utf8");
  assert.equal((api.match(/await reviewsToCards\(me\.id\)/g) ?? []).length, 2, "after POST and after DELETE");
});
