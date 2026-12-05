// Run: node --test src/lib/google-sync.test.mjs
// "Sync from Google" (round 6): hours, photos and reviews into the card's own fields — what would change is worked out first, and only
// the owner's picks are applied.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const g = await jiti.import("./google-sync.ts");
const seo = await jiti.import("./seo.ts");

const t = (h, m = 0) => ({ hours: h, minutes: m });
const week = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"].map((d) => ({ openDay: d, openTime: t(10), closeDay: d, closeTime: t(20, 30) }));

test("hours: same days joined, a missing day is Closed, read back by the structured data", () => {
  const rows = g.hoursFromPeriods(week);
  assert.deepEqual(rows, [{ day: "Mon – Sat", time: "10 am – 8:30 pm" }, { day: "Sun", time: "Closed" }]);
  const card = { pages: [{ id: "h", slug: "home", label: "Home", blocks: [{ id: "x", kind: "hours", title: "", rows }] }], links: [] };
  assert.deepEqual(seo.openingHours(card), [{ "@type": "OpeningHoursSpecification", dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], opens: "10:00", closes: "20:30" }]);
});

test("hours: split shifts and 24 hours", () => {
  const rows = g.hoursFromPeriods([
    { openDay: "MONDAY", openTime: t(9), closeDay: "MONDAY", closeTime: t(13) },
    { openDay: "MONDAY", openTime: t(16), closeDay: "MONDAY", closeTime: t(21) },
    { openDay: "SUNDAY", openTime: {}, closeDay: "MONDAY", closeTime: {} },
  ]);
  assert.equal(rows[0].time, "9 am – 1 pm, 4 pm – 9 pm");
  assert.deepEqual(rows.at(-1), { day: "Sun", time: "Open 24 hours" });
  assert.deepEqual(g.hoursFromPeriods([]), []);
});

test("review words: the original, not Google's translation", () => {
  assert.equal(g.reviewWords("Bahut accha\n\n(Translated by Google)\nVery good"), "Bahut accha");
  assert.equal(g.reviewWords("(Translated by Google) Very good\n\n(Original)\nBahut accha"), "Bahut accha");
});

const card = () => ({
  username: "test-x", name: "A", company: "TEST A", language: "en", links: [],
  pages: [
    { id: "h", slug: "home", label: "Home", blocks: [
      { id: "gal", kind: "gallery", title: "Photos", images: [{ url: "https://lh3.example/old.jpg", color: "#eee", label: "" }] },
      { id: "rev", kind: "testimonials", title: "Reviews", items: [{ name: "Ravi", text: "Fresh sweets", rating: 5 }, { name: "x", text: "placeholder", rating: 5, sample: true }] },
    ] },
    { id: "c", slug: "contact", label: "Contact", blocks: [{ id: "loc", kind: "location", title: "", address: "Jaipur" }] },
  ],
});
const snap = {
  periods: week,
  photos: [{ id: "p1", url: "https://lh3.example/old.jpg" }, { id: "p2", url: "https://lh3.example/new.jpg" }, { id: "p3", url: "http://insecure/x.jpg" }],
  reviews: [
    { id: "r1", name: "Ravi", text: "Fresh sweets", rating: 5, when: "" },
    { id: "r2", name: "Meena", text: "Good, a bit costly", rating: 4, when: "" },
    { id: "r3", name: "Ankit", text: "", rating: 3, when: "" },
  ],
  rating: 4.5, count: 30,
};

test("plan: only what is new — new hours, photos not on the card, reviews not on the card", () => {
  const p = g.syncPlan(card(), snap);
  assert.deepEqual(p.hours.before, []);
  assert.equal(p.hours.after.length, 2);
  assert.deepEqual(p.photos.map((x) => x.id), ["p2"]);
  assert.deepEqual(p.reviews.map((x) => x.id), ["r2"]);
  assert.equal(g.nothingToSync(p), false);
  // Google gave nothing → nothing to do.
  assert.equal(g.nothingToSync(g.syncPlan(card(), { periods: null, photos: null, reviews: null, rating: null, count: 0 })), true);
});

test("apply: nothing picked → the same card", () => {
  const c = card();
  const p = g.syncPlan(c, snap);
  assert.deepEqual(g.applySync(c, p, { hours: false, photos: [], reviews: [] }, 1), c);
});

test("apply: picks go into the card's own fields; reviews marked google; samples make way", () => {
  const c = card();
  const p = g.syncPlan(c, snap);
  const n = g.applySync(c, p, { hours: true, photos: ["p2"], reviews: ["r2"] }, 7);
  const contact = n.pages.find((x) => x.slug === "contact");
  assert.deepEqual(contact.blocks.at(-1), { id: "g-hours-7", kind: "hours", title: "Opening hours", rows: p.hours.after });
  const home = n.pages[0];
  assert.equal(home.blocks[0].images.length, 2);
  assert.equal(home.blocks[0].images[1].url, "https://lh3.example/new.jpg");
  assert.deepEqual(home.blocks[1].items.map((i) => [i.name, i.source ?? ""]), [["Meena", "google"], ["Ravi", ""]]);
  // The original is untouched.
  assert.equal(c.pages[0].blocks[1].items.length, 2);
  // A second sync finds nothing new.
  assert.equal(g.nothingToSync(g.syncPlan(n, snap)), true);
});

test("apply: an existing hours block is replaced in place", () => {
  const c = card();
  c.pages[1].blocks.push({ id: "hrs", kind: "hours", title: "Timings", rows: [{ day: "Mon – Sun", time: "9 am – 9 pm" }] });
  const p = g.syncPlan(c, snap);
  const n = g.applySync(c, p, { hours: true, photos: [], reviews: [] });
  const b = n.pages[1].blocks.find((x) => x.id === "hrs");
  assert.equal(b.title, "Timings");
  assert.deepEqual(b.rows, p.hours.after);
});
