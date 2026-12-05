// Run: node --test src/lib/review-stars.test.mjs
// Review stars (round 6, Google): only real reviews the page shows, never fewer than 2, never a made-up number.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const s = await jiti.import("./review-stars.ts");
const seo = await jiti.import("./seo.ts");

const block = (items) => ({ id: "t", kind: "testimonials", title: "Reviews", items });
const card = (items, more = {}) => ({ username: "test-x", name: "Asha", company: "TEST Asha Sweets", jobTitle: "Sweet shop", links: [], seo: { city: "Jaipur" }, pages: [{ id: "h", slug: "home", label: "Home", blocks: [block(items)] }], ...more });

test("fewer than 2 real reviews → nothing", () => {
  assert.equal(s.reviewMarkup(card([])), null);
  assert.equal(s.reviewMarkup(card([{ name: "Ravi", text: "Great", rating: 5 }])), null);
  // Samples and empty ones do not count.
  assert.equal(s.reviewMarkup(card([{ name: "Ravi", text: "Great", rating: 5 }, { name: "x", text: "Your first review here", rating: 5, sample: true }, { name: "y", text: "", rating: 5 }])), null);
});

test("2+ real reviews → their own average and count, up to 3 Review items", () => {
  const m = s.reviewMarkup(card([
    { name: "Ravi Kumar", text: "Fresh sweets", rating: 5 },
    { name: "Meena", text: "Good, a bit costly", rating: 4 },
    { name: "Ravi Kumar", text: "Fresh sweets", rating: 5 },             // the same review twice counts once
    { name: "Google user", text: "Nice", rating: 4, source: "google" },
    { name: "Ankit", text: "Fine", rating: 3 },
  ]));
  assert.deepEqual(m.aggregateRating, { "@type": "AggregateRating", ratingValue: 4, reviewCount: 4, bestRating: 5, worstRating: 1 });
  assert.equal(m.review.length, 3);
  assert.ok(m.review.every((r) => r.author.name !== "Google user"));
});

test("a hidden page's reviews and bad ratings are not counted", () => {
  const c = card([{ name: "A", text: "x", rating: 5 }, { name: "B", text: "y", rating: 9 }], {});
  c.pages.push({ id: "z", slug: "shubhora", label: "S", hidden: true, blocks: [block([{ name: "C", text: "z", rating: 5 }])] });
  assert.equal(s.realReviews(c).length, 1);
  assert.equal(s.reviewMarkup(c), null);
});

test("Google's numbers only when the page shows them, and only with 2+ reviews", () => {
  const c = card([]);
  assert.equal(s.reviewMarkup(c, { google: { rating: 4.62, count: 120 } }), null);
  assert.deepEqual(s.reviewMarkup(c, { google: { rating: 4.62, count: 120 }, googleShown: true }).aggregateRating.ratingValue, 4.6);
  assert.equal(s.reviewMarkup(c, { google: { rating: 5, count: 1 }, googleShown: true }), null);
  assert.equal(s.reviewMarkup(c, { google: { rating: null, count: 10 }, googleShown: true }), null);
});

test("the business node carries the stars; a Person never does", () => {
  const items = [{ name: "Ravi", text: "Fresh", rating: 5 }, { name: "Meena", text: "Good", rating: 4 }];
  const c = card(items);
  const stars = s.reviewMarkup(c);
  const ld = seo.seoJsonLd(c, { url: "https://x.in", homeUrl: "https://x.in", stars });
  assert.equal(ld["@graph"][0].aggregateRating.reviewCount, 2);
  const person = card(items, { company: "", seo: {} });
  const ld2 = seo.seoJsonLd(person, { url: "https://x.in", homeUrl: "https://x.in", stars });
  assert.equal(ld2["@graph"][0]["@type"], "Person");
  assert.equal(ld2["@graph"][0].aggregateRating, undefined);
  // Without stars, nothing changes.
  assert.equal(seo.seoJsonLd(c, { url: "https://x.in", homeUrl: "https://x.in" })["@graph"][0].aggregateRating, undefined);
});

test("switch off by default", () => {
  const was = process.env.REVIEW_STARS;
  delete process.env.REVIEW_STARS;
  assert.equal(s.reviewStarsOn(), false);
  if (was !== undefined) process.env.REVIEW_STARS = was;
});
