// Run: node --test src/lib/kit-build-need.test.mjs
// Phase 7 round 3: after a new website is built, does the shop NEED a section the kit lacks? Conservative and pure: only a Premium
// library home page that clearly lacks something the card has; one need; a daily cap; and which websites carry a draft.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const b = await jiti.import("./kit-build-need.ts");
const f = await jiti.import("./kit-fit.ts");
const { EXAMPLE_RECIPES, validateRecipe } = await jiti.import("./kit-recipe.ts");
const { SAMPLE_SHOP, SAMPLE_SHOP_SPARSE } = await jiti.import("./kit-draft-sample.ts");

const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const home = (...kins) => ({ roles: new Set(["home"]), at: { home: new Set(kins) }, homeOwn: true });
const ALL = ["trust", "about", "services", "gallery", "proof", "process", "faq", "visit", "cta"];

test("no need when the home page shows everything, on a design whose home we cannot read, or after the owner had their say", () => {
  assert.equal(b.buildNeed(SAMPLE_SHOP, home(...ALL), undefined), null);
  // A whole-page design / the basic site: the home page is composed from the whole card — never a need.
  assert.equal(b.buildNeed(SAMPLE_SHOP, { roles: new Set(["home"]), at: {}, homeOwn: false }, undefined), null);
  assert.equal(b.buildNeed(SAMPLE_SHOP, { roles: null, at: {}, homeOwn: false }, undefined), null);
  assert.equal(b.buildNeed(SAMPLE_SHOP, { roles: null, at: { home: new Set() }, homeOwn: false }, undefined), null);
  // The card has carried drafted sections before — even an emptied list is the owner's say.
  assert.equal(b.buildNeed(SAMPLE_SHOP, home("trust", "cta"), []), null);
  assert.equal(b.buildNeed(SAMPLE_SHOP, home("trust", "cta"), [{ recipe: EXAMPLE_RECIPES[0] }]), null);
});

test("one need, the most missed first, and only for material the card clearly has", () => {
  // Nothing of the shop on home: the products come first.
  const first = b.buildNeed(SAMPLE_SHOP, home("trust", "cta"), undefined);
  assert.equal(first.source, "item");
  assert.equal(first.kin, "services");
  assert.equal(first.count, 4);
  // Home shows the products but not what customers say.
  assert.equal(b.buildNeed(SAMPLE_SHOP, home("trust", "cta", "services"), undefined).source, "review");
  assert.equal(b.buildNeed(SAMPLE_SHOP, home("services", "proof"), undefined).source, "faq");
  // Three photos are not "clearly a gallery" (four are); the three steps are next.
  assert.equal(b.buildNeed(SAMPLE_SHOP, home("services", "proof", "faq"), undefined).source, "step");
  assert.equal(b.buildNeed({ ...SAMPLE_SHOP, gallery: [...SAMPLE_SHOP.gallery, { url: "/g4.jpg", label: "" }] }, home("services", "proof", "faq"), undefined).source, "gallery");
  assert.equal(b.buildNeed(SAMPLE_SHOP, home("services", "proof", "faq", "process"), undefined).source, "point");
  // A sparse card (three services, nothing else) whose home shows them: nothing is clearly missing.
  assert.equal(b.buildNeed(SAMPLE_SHOP_SPARSE, home("services"), undefined), null);
  // A placeholder review is nobody's words, and one real review is not enough.
  const oneReview = { ...SAMPLE_SHOP, reviews: { items: [{ name: "Asha", text: "Fresh" }, { text: "Sample", sample: true }, { text: "Sample 2", sample: true }] }, faq: [], steps: [], highlights: [] };
  assert.equal(b.buildNeed(oneReview, home("services"), undefined), null);
  assert.equal(b.countOf(oneReview, "review"), 1);
});

test("the ask carries no word, name or number of the shop", () => {
  for (const n of b.BUILD_NEEDS) {
    const got = b.buildNeed(SAMPLE_SHOP, home(...ALL.filter((k) => k !== n.kin)), undefined);
    if (!got) continue;   // the sample shop has too few photos for a gallery need
    assert.equal(got.source, n.source);
    assert.doesNotMatch(got.need, /[0-9]/);
    assert.doesNotMatch(got.need, /Sharma|Kaju|Laddu|Asha/);
    assert.ok(got.need.includes(`"${n.source}"`));
    assert.ok(got.need.length <= 300);
  }
});

test("with the real pages of a card: a need only where the home page lacks the section", () => {
  const items = { id: "b1", kind: "product", title: "Sweets", items: [{ id: "i1", name: "Kaju Katli" }] };
  const faq = { id: "b2", kind: "faq", title: "Questions", items: [{ q: "Do you deliver?", a: "Yes." }] };
  const reviews = { id: "b3", kind: "testimonials", title: "Reviews", items: [{ name: "Asha", text: "Fresh" }] };
  const card = (homeBlocks, seed = "seed") => ({ pages: [{ id: "p1", slug: "home", label: "Home", blocks: homeBlocks }, { id: "p2", slug: "questions", label: "Questions", blocks: [faq] }], site: { enabled: true, advanced: { seed } } });
  const present = f.presentKins(SAMPLE_SHOP, true);
  assert.equal(b.buildNeed(SAMPLE_SHOP, f.sitePages(card([items]), present), undefined).source, "review");
  assert.equal(b.buildNeed(SAMPLE_SHOP, f.sitePages(card([items, reviews]), present), undefined).source, "faq");
  // The same card on a whole-page design or the basic site: never.
  assert.equal(b.buildNeed(SAMPLE_SHOP, f.sitePages(card([items], "x|fix:sweets-kitchen"), present), undefined), null);
  assert.equal(b.buildNeed(SAMPLE_SHOP, f.sitePages({ ...card([items]), site: { enabled: true } }, present), undefined), null);
});

test("servesNeed / forHome: the answer must read the missing list, and a build's draft always stands on home", () => {
  const [PROMISE, ANSWERS] = EXAMPLE_RECIPES;
  assert.equal(b.servesNeed(ANSWERS, { source: "faq" }), true);
  assert.equal(b.servesNeed(PROMISE, { source: "faq" }), false);
  assert.equal(b.servesNeed(PROMISE, { source: "point" }), true);
  const photo = validateRecipe({ ...JSON.parse(JSON.stringify(PROMISE)), parts: [{ p: "photo", from: "gallery.photo", pick: 1, ratio: "4/3" }, { p: "lede", from: "hero.sub" }] }).recipe;
  assert.equal(b.servesNeed(photo, { source: "gallery" }), true);
  assert.equal(b.servesNeed(photo, { source: "item" }), false);
  const placed = validateRecipe({ ...JSON.parse(JSON.stringify(ANSWERS)), place: "faq" }).recipe;
  assert.equal(placed.place, "faq");
  assert.deepEqual(b.forHome(placed), ANSWERS);
  assert.deepEqual(b.forHome(ANSWERS), ANSWERS);
});

test("the caps: an env value read safely, and the day's count", () => {
  assert.equal(b.capFrom(undefined, 20), 20);
  assert.equal(b.capFrom("", 20), 20);
  assert.equal(b.capFrom("5", 20), 5);
  assert.equal(b.capFrom("0", 20), 0, "0 means none, not the default");
  assert.equal(b.capFrom(" 12 ", 20), 12);
  for (const bad of ["-3", "1.5", "lots", "1e3", "99999"]) assert.equal(b.capFrom(bad, 20), 20);
  assert.equal(b.capFrom("9999", 20), 200);
  assert.equal(b.capFrom("50", 6, 12), 12);

  const t = Date.UTC(2026, 11, 1, 23, 59);
  assert.equal(b.dayKey(t), "2026-12-01");
  assert.equal(b.dayStart(t), "2026-12-01T00:00:00.000Z");
  let c = null;
  c = b.takeOne(c, t, 2); assert.deepEqual(c, { day: "2026-12-01", used: 1 });
  c = b.takeOne(c, t, 2); assert.deepEqual(c, { day: "2026-12-01", used: 2 });
  assert.equal(b.takeOne(c, t, 2), null, "the cap is reached");
  assert.equal(b.takeOne(null, t, 0), null, "a cap of 0 asks nothing");
  // The next day starts from zero.
  assert.deepEqual(b.takeOne(c, t + 2 * 60_000, 2), { day: "2026-12-02", used: 1 });
});

test("carriersOf: which websites carry which kit row", () => {
  const rows = [
    { id: "c1", username: "a-sweets", drafts: [{ recipe: EXAMPLE_RECIPES[0], draft: uuid(1) }, { recipe: EXAMPLE_RECIPES[1], draft: uuid(2) }] },
    { id: "c2", username: "b-sweets", drafts: [{ recipe: EXAMPLE_RECIPES[0], draft: uuid(1) }, { recipe: EXAMPLE_RECIPES[0], draft: uuid(1) }, { recipe: EXAMPLE_RECIPES[1] }] },
    { id: "c3", username: "c", drafts: "x" }, { id: 4, username: "d", drafts: [{ draft: uuid(1) }] }, { id: "c5", username: "e", drafts: [null, 7, { draft: "not-a-row" }] },
  ];
  const m = b.carriersOf(rows);
  assert.deepEqual([...m.keys()].sort(), [uuid(1), uuid(2)]);
  assert.deepEqual(m.get(uuid(1)), { count: 2, cards: ["a-sweets", "b-sweets"], ids: ["c1", "c2"] }, "a card counts once");
  assert.equal(m.get(uuid(2)).count, 1);
  assert.equal(b.carriersOf([]).size, 0);
  const many = b.carriersOf(Array.from({ length: 5 }, (_, i) => ({ id: `c${i}`, username: `u${i}`, drafts: [{ draft: uuid(7) }] }))).get(uuid(7));
  assert.equal(many.count, 5);
  assert.equal(many.cards.length, 3, "only a few names are kept for the inbox");
  assert.equal(many.ids.length, 5);
});
