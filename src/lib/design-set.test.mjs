// Run: node --test src/lib/design-set.test.mjs
// The twelve designs of every line of work (lib/design-set.ts): different tops, letters, colours; only tops that suit the work.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const { PREVIEW_DESIGNS, SET_LINES, SET_SIZE, designSet, numberIn, paletteGap, sameDesign, setKey, unknownLooks } = await jiti.import("./design-set.ts");
const { TRADE_GROUP, isFixedSeed, tradeAllows } = await jiti.import("./site-advanced-archetypes.ts");
const { validateSpec } = await jiti.import("./site-advanced.ts");
const { designKey } = await jiti.import("./design-parts.ts");
const { ALL_TEMPLATES } = await jiti.import("./template-catalog.ts");
const { CATEGORIES } = await jiti.import("./poster-categories.ts");
const full = new Map(ALL_TEMPLATES.filter((t) => t.full).map((t) => [t.data.seo.categoryKey, t.data.site.advanced]));
const sets = new Map(CATEGORIES.map((c) => [c.key, designSet(c.key, full.get(c.key))]));

test("every line of work has its own eleven tops, all of them real", () => {
  assert.deepEqual(CATEGORIES.map((c) => c.key).filter((k) => !SET_LINES[k]), []); assert.deepEqual(unknownLooks(), []);
  assert.equal(setKey("Sweets "), "sweets"); assert.equal(setKey("no-such-work"), "other"); assert.equal(setKey(undefined), "other");
});

test("twelve designs: no top twice, no colour twice, at most two in the same letters, at most four dark", () => {
  for (const [k, set] of sets) {
    assert.equal(set.length, SET_SIZE, k); assert.equal(new Set(set.map((d) => d.look)).size, SET_SIZE, `${k}: a top twice`);
    assert.equal(new Set(set.map((d) => d.spec.palette.key + (d.spec.palette.color ?? ""))).size, SET_SIZE, `${k}: a colour twice`);
    const faces = {}; for (const d of set) faces[d.spec.fonts.heading] = (faces[d.spec.fonts.heading] ?? 0) + 1;
    assert.ok(Math.max(...Object.values(faces)) <= 2, `${k}: ${JSON.stringify(faces)}`); assert.ok(set.filter((d) => d.spec.palette.tone === "dark").length <= 4, `${k}: dark`);
  }
});

test("only tops that suit the work; design 1 is the work's own complete website, unchanged", () => {
  for (const [k, set] of sets) {
    assert.deepEqual(set[0].spec, full.get(k), k); assert.equal(set[0].look, "own");
    for (const d of set.slice(1)) assert.ok(d.look.startsWith("@") ? designKey(d.spec.seed) : tradeAllows(TRADE_GROUP[k] ?? "general", "hero", d.look), `${k}: ${d.look}`);
  }
});

test("every design is a valid one, is known again by its seed, and counts as a finished design", () => {
  for (const [k, set] of sets) for (const d of set) {
    const v = validateSpec(d.spec); assert.ok(v, `${k} ${d.n}`); assert.equal(v.hero, d.spec.hero); assert.deepEqual(v.sections, d.spec.sections); assert.deepEqual(v.palette, d.spec.palette); assert.deepEqual(v.fonts, d.spec.fonts);
    assert.equal(numberIn(set, d.spec.seed), d.n, `${k} ${d.n}`); assert.ok(isFixedSeed(d.spec.seed), d.spec.seed);
  }
  assert.equal(numberIn(sets.get("sweets"), "Rao|sweets|4"), 0); assert.ok(!sameDesign("Rao|sweets|4", "Rao|sweets|5"));
});

test("the three before the payment are three different kinds of page", () => {
  for (const [k, set] of sets) {
    const [a, b, c] = set.slice(0, PREVIEW_DESIGNS).map((d) => d.spec);
    assert.ok(paletteGap(a.palette, b.palette) > 0 && paletteGap(b.palette, c.palette) > 0 && paletteGap(a.palette, c.palette) > 0, k);
    assert.equal(new Set([a, b, c].map((s) => `${designKey(s.seed) ?? "sections"}/${s.hero}`)).size, 3, k);
  }
});
