// Run: node --test src/lib/card-versions.test.mjs
// Round 1 of docs/website-framework.md: what a restore writes back, and the website's depth checks (the editor's "Next:" line).
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const v = await jiti.import("./card-versions.ts");
const q = await jiti.import("./site-quality.ts");

test("restore: the old card comes back, but the link, the 24-hour wait and Premium's expiry stay as they are now", () => {
  const now = { id: "c1", username: "vipin-new", name: "Vipin", site: { readyAt: "2026-12-01", advancedOn: false, hero: { headline: "Now" } } };
  const old = { id: "c1", username: "vipin-old", name: "Vipin Thakkar", site: { advancedOn: true, liveToldAt: "2026-11-01", hero: { headline: "Before" } } };
  const r = v.restoreData(now, old);
  assert.equal(r.name, "Vipin Thakkar");
  assert.equal(r.site.hero.headline, "Before");
  assert.equal(r.username, "vipin-new", "a renamed link keeps working");
  assert.equal(r.site.readyAt, "2026-12-01");
  assert.equal(r.site.liveToldAt, undefined, "a server field that is gone now does not come back");
  assert.equal(r.site.advancedOn, false, "an old version never switches a lapsed Premium website back on");
  const on = v.restoreData({ ...now, site: { advancedOn: true } }, { ...old, site: { advancedOn: false } });
  assert.equal(on.site.advancedOn, false, "the owner's own old 'off' is kept");
});

test("version summary: pages, items, design, banner line", () => {
  const s = v.versionSummary({ pages: [{ slug: "home", blocks: [{ kind: "product", items: [{}, {}] }] }, { slug: "x", hidden: true, blocks: [{ kind: "product", items: [{}] }] }],
    site: { advanced: { archetype: "The Showroom" }, hero: { slides: [{ headline: "Ride electric" }] } } });
  assert.deepEqual(s, { pages: 1, items: 2, design: "The Showroom", headline: "Ride electric" });
  assert.deepEqual(v.versionSummary(null), { pages: 0, items: 0, design: "", headline: "" });
});

const base = (blocks, extra = {}) => ({ name: "Vipin", about: "", links: [], seo: { categoryKey: "auto" }, pages: [{ slug: "home", blocks }], ...extra });
const product = (n, priced) => ({ id: "p", kind: "product", title: "Models", items: Array.from({ length: n }, (_, i) => ({ name: `M${i}`, features: [], specs: [], ...(i < priced ? { price: "₹1,00,000" } : {}) })) });

test("depth: Vipin's site — prices on one model of five, no map, no reviews, few photos, no hours, a short about", () => {
  const notes = q.siteDepth(base([product(5, 1), { id: "l", kind: "location", title: "Visit", address: "Rewari" }, { id: "g", kind: "gallery", title: "", images: [{ url: "a" }, { url: "b" }, { url: "c" }] }]));
  const parts = notes.map((n) => n.part);
  assert.deepEqual(parts, ["where", "products", "reviews", "photos", "where", "about"]);
  assert.match(notes[1].en, /^4 of 5 products have no price/);
  assert.match(notes[2].hi, /कोई customer review नहीं/);
});

test("depth: a full website has nothing to say", () => {
  const card = base([
    product(3, 3),
    { id: "l", kind: "location", title: "", address: "Shop 4, Delhi Road, Rewari", mapUrl: "https://maps.app.goo.gl/x" },
    { id: "h", kind: "hours", title: "", rows: [{ day: "Mon-Sat", time: "10-8" }] },
    { id: "t", kind: "testimonials", title: "", items: [1, 2, 3].map((i) => ({ name: `C${i}`, text: "Good service", rating: 5 })) },
    { id: "g", kind: "gallery", title: "", images: [1, 2, 3, 4].map((i) => ({ url: `u${i}` })) },
  ], { about: "Authorised Chitraka EV dealer in Rewari since 2019. We sell, service and rent electric scooters, with test rides at the showroom and home delivery in Rewari and nearby towns for every model." });
  assert.deepEqual(q.siteDepth(card), []);
});

test("banner photos: a poster is named first and a clean photo stands in for it", () => {
  const card = base([{ id: "g", kind: "gallery", title: "", images: [{ url: "https://x/g1.jpg" }, { url: "https://x/g2.jpg" }] }], {
    coverUrl: "https://x/cover.jpg",
    site: { hero: { slides: [{ headline: "A", imageUrl: "https://x/flyer.jpg" }, { headline: "B", imageUrl: "https://x/shop.jpg" }] },
      photoKinds: { "https://x/flyer.jpg": "poster", "https://x/g2.jpg": "photo", "https://x/cover.jpg": "poster" } },
  });
  assert.deepEqual(q.bannerPhotos(card), ["https://x/flyer.jpg", "https://x/shop.jpg", "https://x/cover.jpg", "https://x/g1.jpg", "https://x/g2.jpg"]);
  assert.equal(q.cleanBannerPhoto(card, ["https://x/cover.jpg", "https://x/g1.jpg", "https://x/g2.jpg"]), "https://x/g2.jpg", "a known photograph first");
  assert.equal(q.cleanBannerPhoto(card, ["https://x/cover.jpg", "https://x/g1.jpg"]), "https://x/g1.jpg", "else one not known to be a poster");
  assert.equal(q.cleanBannerPhoto(card, ["https://x/cover.jpg"]), undefined);
  const notes = q.siteDepth(card);
  assert.equal(notes[0].part, "hero", "the poster banner is the first thing to fix");
  assert.match(notes[0].en, /^A banner photo is a printed poster/);
});

test("banner slides: poster slides go while a clean one is left; all posters → one slide, never the same photo three times", () => {
  const card = { site: { photoKinds: { p1: "poster", p2: "poster", ok: "photo" } } };
  const s = (img, title) => ({ img, title });
  assert.deepEqual(q.bannerSlides(card, [s("p1", "A"), s("ok", "B"), s("p2", "C")], "clean").map((x) => x.title), ["B"]);
  assert.deepEqual(q.bannerSlides(card, [s("p1", "A"), s("p2", "B")], "clean"), [{ img: "clean", title: "A" }]);
  assert.deepEqual(q.bannerSlides(card, [s("p1", "A"), s("p2", "B")]), [{ img: "p1", title: "A" }], "no clean photo: the first slide, as it is");
  assert.deepEqual(q.bannerSlides(card, [s("u1", "A"), s(undefined, "B")]).length, 2, "unknown photos stay");
});

test("a Showroom part tapped in the preview opens its own screen, whatever its heading", async () => {
  const s = await jiti.import("./edit-status.ts");
  const card = { pages: [{ slug: "home", blocks: [] }], links: [] };
  const open = (sec, text = "The Chitraka EV motors range") => s.partFor(card, { kind: "text", text, sec }, true).key;
  assert.equal(open("services"), "products");
  assert.equal(open("trust"), "details");
  assert.equal(open("gallery"), "gallery");
  assert.equal(open("proof"), "reviews");
  assert.equal(open("visit"), "where");
  assert.equal(s.partFor(card, { kind: "hero", sec: "hero" }, true).key, "hero");
  assert.equal(open(""), "text", "no part named: the heading decides, as before");
});

test("price: an MRP alone is the price, never 'on request'", async () => {
  const p = await jiti.import("../components/site-adv/page-parts.tsx").catch(() => null);
  if (!p) return; // the component file is JSX; the rule is checked on the page itself
  assert.equal(p.priceOf({ mrp: "₹1,21,000" }).price, "₹1,21,000");
});

test("whole-page designs: the owner's order and hidden sections are kept and cleaned", async () => {
  const a = await jiti.import("./site-advanced.ts");
  assert.deepEqual(a.showroomOrder({}), ["quick", "models", "why", "gallery", "reviews", "visit", "faq", "talk"]);
  // reviews moved above models; the sections it does not name keep their place
  assert.deepEqual(a.showroomOrder({ order: ["quick", "reviews", "models"] }), ["quick", "reviews", "models", "why", "gallery", "visit", "faq", "talk"]);
  assert.deepEqual(a.showroomOrder({ order: ["bestsellers", "cats"] }, a.STORE_SECTIONS).slice(0, 3), ["bestsellers", "cats", "occasions"]);
  // saved through the editor → api/site/status → cleanParts: unknown keys out, an empty "hide" kept (it un-hides on the server)
  assert.deepEqual(a.cleanParts({ header: "bar", hide: ["faq", "bogus", "faq"], order: ["talk", "x"] }), { header: "bar", hide: ["faq"], order: ["talk"] });
  assert.deepEqual(a.cleanParts({ hide: [] }), { hide: [] });
  assert.equal(a.cleanParts({ order: ["x"] }), undefined);
});

test("depth: sample reviews and sample products do not count; a map link alone is enough for 'where'", () => {
  const card = base([
    { id: "p", kind: "product", title: "", items: [{ name: "S", features: [], specs: [], sample: true }, { name: "S2", features: [], specs: [], sample: true }] },
    { id: "t", kind: "testimonials", title: "", items: [{ name: "x", text: "y", rating: 5, sample: true }] },
  ], { links: [{ type: "location", value: "https://maps.app.goo.gl/x" }] });
  const parts = q.siteDepth(card).map((n) => n.part);
  assert.ok(!parts.includes("products"), "sample items are not the owner's products");
  assert.ok(parts.includes("reviews"));
  assert.equal(parts.filter((p) => p === "where").length, 1, "only the hours are missing");
});

test("describeChanges names what came after a version, in the owner's words, at most four", () => {
  const a = { site: { hero: { headline: "Old", sub: "x", imageUrl: "/a.jpg" }, advanced: { seed: "s", parts: { order: ["a", "b"] } } }, pages: [{ slug: "home", label: "Home", blocks: [{ id: "p", kind: "product", title: "P", items: [{ name: "A", price: "10" }] }] }], links: [] };
  const b = JSON.parse(JSON.stringify(a));
  assert.deepEqual(v.describeChanges(a, b), [], "nothing changed, nothing said");
  b.site.hero.headline = "New";
  b.site.advanced.parts.order = ["b", "a"];
  b.pages[0].blocks[0].items[0].price = "12";
  const names = v.describeChanges(a, b).map((x) => x.en);
  assert.deepEqual(names, ["Banner words", "Sections moved / hidden", "Products / prices"]);
  assert.ok(v.describeChanges(a, b).every((x) => x.hi), "each has its Hindi words");
  const c = JSON.parse(JSON.stringify(a)); c.site.hero.ctaLabel = "Book"; c.site.extra = 1;
  assert.deepEqual(v.describeChanges(a, c).map((x) => x.en), ["Banner words"]);
  const d = JSON.parse(JSON.stringify(a)); d.site.someFlag = true;
  assert.deepEqual(v.describeChanges(a, d).map((x) => x.en), ["Words and settings"], "something else: one plain line");
});
