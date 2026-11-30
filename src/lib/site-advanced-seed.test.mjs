// Run: node --test src/lib/site-advanced-seed.test.mjs
// A finished whole-page design (the Showroom, the bridal store) is picked by the "|fix:<id>" mark at the END of the spec's seed. The seed
// is kept to 80 characters, and cutting it from the end dropped the mark for a long business name: the shop silently got the library
// design (found by the engine test bench, 30 Nov 2026 — docs/website-engine-roadmap.md).
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const adv = await jiti.import("./site-advanced.ts");
const arch = await jiti.import("./site-advanced-archetypes.ts");

test("cleanSeed: short seeds as they are, long ones cut to 80", () => {
  assert.equal(adv.cleanSeed("vipin motors|auto|vipin"), "vipin motors|auto|vipin");
  assert.equal(adv.cleanSeed("x".repeat(120)).length, 80);
  assert.equal(adv.cleanSeed(42), "");
});

test("cleanSeed: a finished design's mark survives a long name, and the seed stays within 80", () => {
  const long = `${"shri laxmi narayan bridal collection & lehenga house rewari"}|textile|shrilaxminarayanbridalhouse|fix:bridal-couture-house`;
  const s = adv.cleanSeed(long);
  assert.ok(s.length <= 80, `length ${s.length}`);
  assert.ok(s.endsWith("|fix:bridal-couture-house"), s);
  assert.ok(s.startsWith("shri laxmi narayan"), s);
});

test("validateSpec keeps the mark, so the page still draws the finished design", () => {
  const seed = `${"a very long dealer name for electric scooters and loaders"}|auto|averylongdealernameforscooters|fix:motors-showroom`;
  const spec = adv.validateSpec({ v: 1, seed }, "adv");
  assert.match(spec.seed, /\|fix:[a-z]+-showroom\b/, "isShowroom reads this mark");
  // Read back the way the renderer reads a stored spec.
  const again = adv.activeAdvanced({ advanced: spec, advancedOn: true });
  assert.match(again.seed, /\|fix:motors-showroom$/);
});

test("fixedSpecs: a long-named bridal store still gets the Couture House", () => {
  const card = { id: "c", username: "shrilaxminarayanbridalhouse", name: "", company: "Shri Laxmi Narayan Bridal Collection & Lehenga House Rewari",
    language: "en", seo: { categoryKey: "textile" }, links: [], pages: [{ id: "home", slug: "home", label: "Home", blocks: [] }], site: { enabled: true } };
  const specs = arch.fixedSpecs(card);
  assert.ok(specs.length >= 2, "the bridal group has its finished templates");
  assert.ok(specs[0].seed.includes("|fix:bridal-couture-house"), specs[0].seed);
  assert.ok(specs[1].seed.includes("|fix:bridal-lookbook"), specs[1].seed);
});
