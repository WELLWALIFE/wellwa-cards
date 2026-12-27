// Run: node --test src/lib/design-parts.test.mjs
// The looks of each whole-page design (Phase 6): one registry, the first id of a part is the look it always had, and a saved look is
// kept only when THIS design has it — a card can never make a design draw a look it does not know.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const p = await jiti.import("./design-parts.ts");
const a = await jiti.import("./site-advanced.ts");

const SEED = { showroom: "x|motors|u|fix:motors-showroom", kitchen: "x|sweets|u|fix:sweets-kitchen", care: "x|beauty|u|fix:beauty-care", campus: "x|school|u|fix:school-campus", desk: "x|advisory|u|fix:advisory-desk", estate: "x|stay|u|fix:stay-estate", profile: "x|leader|u|fix:leader-profile" };

test("the registry: seven designs, every part with 2–3 looks, labels in both languages for each", () => {
  assert.deepEqual(p.DESIGN_KEYS, ["showroom", "kitchen", "care", "campus", "desk", "estate", "profile"]);
  for (const d of p.DESIGN_KEYS) {
    const parts = p.DESIGN_PARTS[d];
    assert.ok(parts.hero.length === 3, `${d}: three banner looks`);
    for (const [k, ids] of Object.entries(parts)) {
      assert.ok(ids.length >= 2 && ids.length <= 3 && new Set(ids).size === ids.length, `${d}.${k}`);
      const L = p.DESIGN_PART_LABELS[d][k];
      assert.ok(L && L.name[0] && L.name[1], `${d}.${k}: a name`);
      for (const id of ids) { assert.ok(L.opts[id]?.[0] && L.opts[id]?.[1], `${d}.${k}.${id}: words`); assert.match(id, /^[a-z][a-z0-9-]*$/); }
      assert.deepEqual(Object.keys(L.opts).sort(), [...ids].sort(), `${d}.${k}: no words for a look that is not there`);
    }
  }
});

test("the Showroom's saved values stay valid: its keys, its ids, their order (the first is the default)", () => {
  assert.deepEqual(p.DESIGN_PARTS.showroom, { header: ["float", "bar", "center"], hero: ["stage", "cover", "split"], models: ["feature", "grid", "rail"] });
  assert.equal(a.SHOWROOM_PARTS, p.DESIGN_PARTS.showroom);
  assert.equal(a.SHOWROOM_PART_LABELS.models.opts.rail[0], "Sliding row");
});

test("each of the six designs: a banner and its main list section, named by the section's own key", () => {
  const list = { kitchen: ["menu", a.FOOD_SECTIONS], care: ["care-treat", a.CARE_SECTIONS], campus: ["campus-courses", a.CAMPUS_SECTIONS], desk: ["desk-services", a.DESK_SECTIONS], estate: ["estate-listings", a.ESTATE_SECTIONS], profile: ["profile-work", a.PROFILE_SECTIONS] };
  for (const [d, [key, sections]] of Object.entries(list)) {
    assert.deepEqual(Object.keys(p.DESIGN_PARTS[d]), ["hero", key]);
    assert.ok(sections.includes(key), `${d}: ${key} is one of its home sections (the on-page bar finds it by data-wsec)`);
  }
});

test("designKey / designParts: by the seed's mark; a library design and the bridal store have none", () => {
  for (const [d, seed] of Object.entries(SEED)) { assert.equal(p.designKey(seed), d); assert.equal(p.designParts(seed), p.DESIGN_PARTS[d]); }
  assert.equal(p.designKey("x|dining|u|fix:dining-kitchen"), "kitchen");
  for (const seed of ["shop|cat|u", "x|bridal|u|fix:bridal-couture-house", "x|bridal|u|fix:bridal-lookbook", "x|fix:motors-constructor", "", null, undefined, 7]) { assert.equal(p.designKey(seed), null); assert.equal(p.designParts(seed), null); }
  // every seed mark wholeSections knows as one of the seven is in the registry, and the other way round
  for (const [d, seed] of Object.entries(SEED)) assert.ok(a.wholeSections(seed), d);
});

test("partLook / partAttr: the saved look when this design has it, else the first; no attribute for the first", () => {
  assert.equal(p.partLook("kitchen", { menu: "tiles" }, "menu"), "tiles");
  assert.equal(p.partLook("kitchen", {}, "menu"), "card");
  assert.equal(p.partLook("kitchen", undefined, "hero"), "cover");
  assert.equal(p.partLook("kitchen", { hero: "stage" }, "hero"), "cover", "the Showroom's look is not the Kitchen's");
  assert.equal(p.partLook("kitchen", { hero: 3 }, "hero"), "cover");
  assert.equal(p.partLook("kitchen", { models: "rail" }, "models"), "", "not a part of this design");
  assert.equal(p.partAttr("care", { hero: "cover" }, "hero"), "cover");
  assert.equal(p.partAttr("care", { hero: "arch" }, "hero"), undefined);
  assert.equal(p.partAttr("care", {}, "care-treat"), undefined);
  assert.equal(p.partAttr("care", { "care-treat": "nope" }, "care-treat"), undefined);
  for (const d of p.DESIGN_KEYS) for (const [k, ids] of Object.entries(p.DESIGN_PARTS[d])) for (const id of ids) assert.equal(p.partLook(d, { [k]: id }, k), id);
});

test("cleanParts with the card's seed: that design's own keys and ids, everything else dropped", () => {
  assert.deepEqual(a.cleanParts({ hero: "split", menu: "board", header: "bar", models: "rail", "care-treat": "cards", junk: "x" }, SEED.kitchen), { hero: "split", menu: "board" });
  assert.deepEqual(a.cleanParts({ hero: "stage", menu: "grid" }, SEED.kitchen), undefined, "ids of another design");
  assert.deepEqual(a.cleanParts({ hero: "cover", "care-treat": "rail", menu: "tiles" }, SEED.care), { hero: "cover", "care-treat": "rail" });
  assert.deepEqual(a.cleanParts({ hero: "type", "campus-courses": "rows" }, SEED.campus), { hero: "type", "campus-courses": "rows" });
  assert.deepEqual(a.cleanParts({ hero: "light", "desk-services": "cards" }, SEED.desk), { hero: "light", "desk-services": "cards" });
  assert.deepEqual(a.cleanParts({ hero: "split", "estate-listings": "rows" }, SEED.estate), { hero: "split", "estate-listings": "rows" });
  assert.deepEqual(a.cleanParts({ hero: "plate", "profile-work": "lines" }, SEED.profile), { hero: "plate", "profile-work": "lines" });
  // the Showroom as before
  assert.deepEqual(a.cleanParts({ header: "bar", hero: "cover", models: "rail", menu: "tiles" }, SEED.showroom), { header: "bar", hero: "cover", models: "rail" });
  // a design without parts keeps only its order / hidden sections
  assert.deepEqual(a.cleanParts({ hero: "cover", hide: ["about"], order: ["cats"] }, "x|bridal|u|fix:bridal-couture-house"), { hide: ["about"], order: ["cats"] });
  assert.equal(a.cleanParts({ hero: "cover" }, "shop|cat|u"), undefined);
  // hide / order ride along, cleaned as before
  assert.deepEqual(a.cleanParts({ menu: "tiles", hide: ["faq", "bogus", "faq"], order: ["menu", "x"] }, SEED.kitchen), { menu: "tiles", hide: ["faq"], order: ["menu"] });
  // prototype keys are not parts
  assert.equal(a.cleanParts(JSON.parse('{"__proto__":"x","constructor":"cover","toString":"rail"}'), SEED.kitchen), undefined);
});

test("cleanParts without a seed (the save route): a part some design has, with an id that design has", () => {
  assert.deepEqual(a.cleanParts({ header: "bar", hide: ["faq", "bogus", "faq"], order: ["talk", "x"] }), { header: "bar", hide: ["faq"], order: ["talk"] });
  assert.deepEqual(a.cleanParts({ hero: "type", "care-treat": "cards", menu: "tiles", models: "grid" }), { hero: "type", "care-treat": "cards", menu: "tiles", models: "grid" });
  assert.equal(a.cleanParts({ hero: "made-up", wheels: "rail", menu: "grid" }), undefined);
  assert.deepEqual(a.cleanParts({ hide: [] }), { hide: [] });
});

test("validateSpec: a saved look survives on its own design and is dropped on another", () => {
  const spec = (seed, parts) => a.validateSpec({ v: 1, seed, parts });
  assert.deepEqual(spec(SEED.estate, { hero: "split", "estate-listings": "rail", hide: ["faq"] }).parts, { hero: "split", "estate-listings": "rail", hide: ["faq"] });
  assert.deepEqual(spec(SEED.showroom, { header: "center", hero: "split", models: "grid" }).parts, { header: "center", hero: "split", models: "grid" });
  assert.equal(spec(SEED.estate, { hero: "stage", models: "grid" }).parts, undefined);
  assert.deepEqual(spec(SEED.profile, { hero: "type", "profile-work": "rail", menu: "tiles" }).parts, { hero: "type", "profile-work": "rail" });
});

test("knownPartLook / partSection: the look-event names", () => {
  assert.equal(p.partSection("kitchen", "menu"), "kitchen.menu");
  for (const d of p.DESIGN_KEYS) for (const [k, ids] of Object.entries(p.DESIGN_PARTS[d])) for (const id of ids) assert.ok(p.knownPartLook(p.partSection(d, k), id), `${d}.${k}:${id}`);
  assert.ok(!p.knownPartLook("kitchen.hero", "stage"));
  assert.ok(!p.knownPartLook("kitchen", "cover"));
  assert.ok(!p.knownPartLook(".hero", "cover"));
  assert.ok(!p.knownPartLook("toString.hero", "cover"));
});

// ---- the colours of a design that draws in fixed ones (27 Dec 2026)
test("tones: only designs that have them, the first is 'as before' (no attribute), and labels in both languages", () => {
  assert.deepEqual(Object.keys(p.DESIGN_TONES).sort(), ["care", "profile"]);
  for (const [d, ids] of Object.entries(p.DESIGN_TONES)) {
    assert.equal(ids[0], "auto"); assert.equal(new Set(ids).size, ids.length);
    assert.equal(p.partTone(d, undefined), undefined); assert.equal(p.partTone(d, { tone: "auto" }), undefined); assert.equal(p.partTone(d, { tone: "nope" }), undefined);
    for (const id of ids) { const L = p.DESIGN_TONE_LABELS[id]; assert.ok(L.name[0] && L.name[1] && L.dots.length === 2, id); if (id !== "auto") assert.equal(p.partTone(d, { tone: id }), id); }
  }
  assert.equal(p.partTone("care", { tone: "green" }), undefined, "the Desk of a leader has green, a clinic has not");
});

test("tones: kept when saved for the design that has them, dropped for the others", () => {
  assert.equal(p.cleanPartLooks({ tone: "night" }, SEED.care).tone, "night");
  assert.equal(p.cleanPartLooks({ tone: "green" }, SEED.profile).tone, "green");
  for (const [parts, seed] of [[{ tone: "green" }, SEED.care], [{ tone: "night" }, SEED.kitchen], [{ tone: "<b>" }, SEED.care], [{ tone: 4 }, SEED.profile]]) assert.equal((p.cleanPartLooks(parts, seed) ?? {}).tone, undefined);
});
