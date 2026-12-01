// Run: node --test src/lib/kit-fit.test.mjs
// Phase 7 round 2: which approved recipes FIT a shop (they draw, are not thin, do not repeat a section the page has), and how a card
// carries them (site.drafts: validated, at most three, only that field changed).
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const f = await jiti.import("./kit-fit.ts");
const { EXAMPLE_RECIPES, validateRecipe } = await jiti.import("./kit-recipe.ts");
const { SAMPLE_SHOP, SAMPLE_SHOP_SPARSE } = await jiti.import("./kit-draft-sample.ts");

const [PROMISE, ANSWERS] = EXAMPLE_RECIPES;   // about: about.photo + point   ·   faq: facts + faq
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const entry = (recipe, n = 1, group = "sweets") => ({ draft: uuid(n), group, recipe });
const recipe = (over) => { const v = validateRecipe({ ...JSON.parse(JSON.stringify(PROMISE)), ...over }); assert.ok(v.ok, v.errors?.join("; ")); return v.recipe; };
const can = { whatsapp: true, call: true, map: true };
const opts = (c, over = {}) => ({ can, present: f.presentKins(c, true), ...over });

// A recipe that shows the products with the steps: neither the products section nor the steps section shows both.
const HOW_TO_ORDER = recipe({ id: "how-to-order", name: { en: "How to order" }, kin: "process", layout: "stack", parts: [
  { p: "heading", words: { en: "Ordering is simple", hi: "ऑर्डर करना आसान है" }, size: "m" },
  { p: "list", from: "step", fields: ["name", "text"], show: "numbered", cols: 1, max: 4 },
  { p: "list", from: "item", fields: ["name", "price"], show: "chips", cols: 1, max: 6 },
  { p: "buttons", actions: ["whatsapp"] },
] });
// Only what the products section already shows.
const JUST_ITEMS = recipe({ id: "items-again", name: { en: "Our range again" }, kin: "services", layout: "stack", parts: [
  { p: "heading", words: { en: "Our range", hi: "हमारी रेंज" }, size: "m" },
  { p: "list", from: "item", fields: ["name", "price"], show: "rows", cols: 1, max: 6 },
] });

test("the sources a recipe reads, and the sections a page has", () => {
  assert.deepEqual(f.recipeSources(PROMISE), ["about.photo", "point"]);
  assert.deepEqual(f.recipeSources(ANSWERS), ["facts", "faq"]);
  assert.deepEqual([...f.presentKins(SAMPLE_SHOP, true)].sort(), ["about", "cta", "faq", "gallery", "process", "proof", "services", "trust", "visit"]);
  assert.deepEqual([...f.presentKins(SAMPLE_SHOP_SPARSE, false)].sort(), ["about", "services", "visit"]);
  // A placeholder review is nobody's words: no proof section from it.
  assert.equal(f.presentKins({ ...SAMPLE_SHOP_SPARSE, reviews: { items: [{ text: "Sample", sample: true }] } }, false).has("proof"), false);
});

test("a recipe that only repeats its own kit section is a duplicate; one that brings another list is not", () => {
  // The full shop has an About section, and "promise beside a photo" reads only what About shows.
  assert.deepEqual(f.fitOf(PROMISE, SAMPLE_SHOP, opts(SAMPLE_SHOP)), { fits: false, why: "duplicate" });
  assert.deepEqual(f.fitOf(JUST_ITEMS, SAMPLE_SHOP, opts(SAMPLE_SHOP)), { fits: false, why: "duplicate" });
  // The FAQ band also shows the trust facts, which the FAQ section does not; the order steps come with the products.
  assert.deepEqual(f.fitOf(ANSWERS, SAMPLE_SHOP, opts(SAMPLE_SHOP)), { fits: true });
  assert.deepEqual(f.fitOf(HOW_TO_ORDER, SAMPLE_SHOP, opts(SAMPLE_SHOP)), { fits: true });
  // A page WITHOUT that kit section: the recipe is the only place the data shows, so it fits.
  const noAbout = new Set([...f.presentKins(SAMPLE_SHOP, true)].filter((k) => k !== "about"));
  assert.deepEqual(f.fitOf(PROMISE, SAMPLE_SHOP, opts(SAMPLE_SHOP, { present: noAbout })), { fits: true });
});

test("a recipe that draws nothing, or too little, does not fit", () => {
  assert.deepEqual(f.fitOf(ANSWERS, SAMPLE_SHOP_SPARSE, opts(SAMPLE_SHOP_SPARSE)), { fits: false, why: "nothing" });
  // On the sparse shop "how to order" has no steps: the products chips and a heading are left of four parts — and no button without a number.
  const noPhone = { ...opts(SAMPLE_SHOP_SPARSE), can: {} };
  assert.deepEqual(f.fitOf(HOW_TO_ORDER, SAMPLE_SHOP_SPARSE, noPhone), { fits: true });
  const sixParts = recipe({ id: "big-one", name: { en: "Everything" }, kin: "cta", layout: "stack", parts: [
    { p: "photo", from: "hero.photo", pick: 1, ratio: "16/9" }, { p: "photo", from: "about.photo", pick: 1, ratio: "4/3" },
    { p: "list", from: "review", fields: ["text", "name"], show: "cards", cols: 2, max: 4 }, { p: "facts", max: 4 },
    { p: "list", from: "point", fields: ["point"], show: "chips", cols: 1, max: 6 }, { p: "buttons", actions: ["whatsapp", "call"] },
  ] });
  // Only the two good-to-know chips of six parts: thin.
  assert.deepEqual(f.fitOf(sixParts, SAMPLE_SHOP_SPARSE, noPhone), { fits: false, why: "thin" });
});

test("what the card already carries is never offered again — by id, or as the same kin reading the same sources", () => {
  const on = [{ recipe: ANSWERS, draft: uuid(9) }];
  assert.deepEqual(f.fitOf(ANSWERS, SAMPLE_SHOP, opts(SAMPLE_SHOP, { on })), { fits: false, why: "on-card" });
  const twin = recipe({ ...JSON.parse(JSON.stringify(ANSWERS)), id: "answers-twin", name: { en: "Answers, again" } });
  assert.deepEqual(f.fitOf(twin, SAMPLE_SHOP, opts(SAMPLE_SHOP, { on })), { fits: false, why: "duplicate" });
  assert.deepEqual(f.fitOf(HOW_TO_ORDER, SAMPLE_SHOP, opts(SAMPLE_SHOP, { on })), { fits: true });
  // Rubbish stored on the card is ignored, never an error.
  assert.deepEqual(f.fitOf(ANSWERS, SAMPLE_SHOP, opts(SAMPLE_SHOP, { on: [null, 7, { recipe: { p: "script" } }] })), { fits: true });
  assert.deepEqual(f.fitOf(ANSWERS, SAMPLE_SHOP, opts(SAMPLE_SHOP, { on: "x" })), { fits: true });
});

test("the chooser: fitting ones only, in the order given, at most two, no twins", () => {
  const twin = recipe({ ...JSON.parse(JSON.stringify(ANSWERS)), id: "answers-twin", name: { en: "Answers, again" } });
  const third = recipe({ ...JSON.parse(JSON.stringify(HOW_TO_ORDER)), id: "reviews-and-range", name: { en: "Loved and ordered" }, kin: "proof", parts: [
    { p: "list", from: "review", fields: ["text", "name"], show: "cards", cols: 2, max: 4 }, { p: "list", from: "item", fields: ["name"], show: "chips", cols: 1, max: 6 },
  ] });
  const kit = [entry(PROMISE, 1), entry(ANSWERS, 2), entry(twin, 3), entry(ANSWERS, 4), entry(HOW_TO_ORDER, 5), entry(third, 6)];
  const got = f.fittingRecipes(kit, SAMPLE_SHOP, opts(SAMPLE_SHOP));
  assert.deepEqual(got.map((e) => e.recipe.id), ["quick-answers-band", "how-to-order"]);
  assert.equal(got[0].draft, uuid(2));
  assert.deepEqual(f.fittingRecipes(kit, SAMPLE_SHOP, opts(SAMPLE_SHOP), 5).map((e) => e.recipe.id), ["quick-answers-band", "how-to-order", "reviews-and-range"]);
  assert.deepEqual(f.fittingRecipes([], SAMPLE_SHOP, opts(SAMPLE_SHOP)), []);
  assert.equal(f.FIT_MAX, 2);
});

test("the auto-add picks one — and never for a card that has ever carried drafts", () => {
  const kit = [entry(PROMISE, 1), entry(ANSWERS, 2), entry(HOW_TO_ORDER, 3)];
  assert.equal(f.autoPick(kit, SAMPLE_SHOP, opts(SAMPLE_SHOP)).recipe.id, "quick-answers-band");
  assert.equal(f.autoPick(kit, SAMPLE_SHOP, opts(SAMPLE_SHOP, { on: [] })), null);
  assert.equal(f.autoPick(kit, SAMPLE_SHOP, opts(SAMPLE_SHOP, { on: [{ recipe: HOW_TO_ORDER }] })), null);
  assert.equal(f.autoPick([entry(PROMISE, 1)], SAMPLE_SHOP, opts(SAMPLE_SHOP)), null);
});

test("site.drafts: read back safely, add (max three, never twice), remove (the list stays a list)", () => {
  assert.deepEqual(f.cleanSiteDrafts(undefined), []);
  assert.deepEqual(f.cleanSiteDrafts("x"), []);
  const stored = [{ recipe: PROMISE, draft: uuid(1) }, { recipe: { v: 1, id: "bad", parts: [{ p: "script" }] } }, PROMISE, { recipe: ANSWERS, draft: "<script>" }, null];
  const clean = f.cleanSiteDrafts(stored);
  assert.deepEqual(clean.map((d) => [d.recipe.id, d.draft]), [["promise-beside-photo", uuid(1)], ["quick-answers-band", undefined]]);

  const one = f.addSiteDraft(undefined, entry(ANSWERS, 2));
  assert.equal(one.ok, true);
  assert.deepEqual(one.drafts.map((d) => [d.recipe.id, d.draft]), [["quick-answers-band", uuid(2)]]);
  assert.deepEqual(f.addSiteDraft(one.drafts, entry(ANSWERS, 7)), { ok: false, why: "on-card" });
  const two = f.addSiteDraft(one.drafts, entry(HOW_TO_ORDER, 3));
  const three = f.addSiteDraft(two.drafts, entry(PROMISE, 1));
  assert.equal(three.drafts.length, f.SITE_DRAFTS_MAX);
  assert.deepEqual(f.addSiteDraft(three.drafts, entry(JUST_ITEMS, 4)), { ok: false, why: "full" });
  assert.deepEqual(f.addSiteDraft([], { draft: uuid(5), group: "general", recipe: { id: "x" } }), { ok: false, why: "unsafe" });

  const less = f.removeSiteDraft(three.drafts, uuid(3));
  assert.deepEqual([less.removed, less.drafts.map((d) => d.recipe.id)], [true, ["quick-answers-band", "promise-beside-photo"]]);
  assert.equal(f.removeSiteDraft(three.drafts, "promise-beside-photo").drafts.length, 2);
  assert.deepEqual(f.removeSiteDraft(three.drafts, "nope"), { drafts: three.drafts, removed: false });
  assert.deepEqual(f.removeSiteDraft(one.drafts, uuid(2)), { drafts: [], removed: true });
});

test("only site.drafts changes on the card; a card with no website is left alone", () => {
  const card = { id: "c1", name: "X", site: { enabled: true, hero: { headline: "Hi" }, photoKinds: { a: "photo" } }, pages: [{ slug: "home" }] };
  const drafts = [{ recipe: ANSWERS, draft: uuid(2) }];
  const next = f.withSiteDrafts(card, drafts);
  assert.deepEqual(next, { ...card, site: { ...card.site, drafts } });
  assert.equal(card.site.drafts, undefined);
  assert.equal(next.pages, card.pages);
  assert.equal(f.withSiteDrafts({ id: "c2", pages: [] }, drafts), null);
  assert.deepEqual(f.withSiteDrafts(card, []).site.drafts, []);
});
