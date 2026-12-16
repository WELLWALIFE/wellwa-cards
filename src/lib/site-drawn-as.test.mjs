// Run: node --test src/lib/site-drawn-as.test.mjs
// Retired designs (16 Dec 2026): a stored old id stays valid and is DRAWN as its stand-in; new sites never get one.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const adv = await jiti.import("./site-advanced.ts");
const arch = await jiti.import("./site-advanced-archetypes.ts");

const RETIRED = {
  hero: { "kinetic-type": "editorial-marquee", "pinned-story": "full-bleed", "parallax-collage": "mosaic" },
  services: { "category-tabs": "shop-grid", "rate-list": "price-list" },
  gallery: { "pinned-reel": "filmstrip", bento: "mosaic" },
  proof: { "clients-strip": "testimonial-carousel" },
  process: { "step-accordion": "numbered-list" },
  about: { "owner-card": "founder-letter" },
  faq: { "numbered-accordion": "accordion" },
  visit: { "address-poster": "hours-timeline" },
  footer: { columns: "mega", atelier: "big-wordmark" },
};
const retired = (k, id) => !!RETIRED[k]?.[id];

test("every retired id still passes validateSpec and is drawn as its stand-in", () => {
  for (const [k, map] of Object.entries(RETIRED)) for (const [id, to] of Object.entries(map)) {
    const spec = adv.validateSpec(k === "hero" ? { v: 1, hero: id } : { v: 1, sections: { [k]: id } });
    assert.equal(adv.variantOf(spec, k), id, `${k}:${id} kept by validateSpec`);
    assert.equal(adv.drawnAs(k, id), to, `${k}:${id}`);
    assert.ok(adv.VARIANT_IDS[k].includes(to), `${k}:${to} exists`);
  }
});

test("video-first is drawn as editorial-marquee only when there is no clip", () => {
  assert.equal(adv.drawnAs("hero", "video-first", false), "editorial-marquee");
  assert.equal(adv.drawnAs("hero", "video-first", true), "video-first");
  assert.equal(adv.drawnAs("hero", "video-first"), "video-first");
});

test("every other id is drawn as itself", () => {
  for (const k of adv.SECTION_KEYS) for (const id of adv.VARIANT_IDS[k]) {
    if (retired(k, id) || (k === "hero" && id === "video-first")) continue;
    assert.equal(adv.drawnAs(k, id), id, `${k}:${id}`);
    assert.equal(adv.drawnAs(k, id, false), id, `${k}:${id}`);
  }
  assert.equal(adv.drawnAs("nav", "lean"), "lean", "an unknown key is left alone");
});

test("the picker and the strong pools never offer a retired id", () => {
  for (const k of adv.SECTION_KEYS) {
    const pick = adv.pickable(k);
    for (const id of pick) assert.ok(!retired(k, id), `picker ${k}:${id}`);
    assert.deepEqual(pick, adv.VARIANT_IDS[k].filter((id) => !retired(k, id)), `${k}: same order`);
    for (const id of adv.STRONG_IDS[k]) {
      assert.ok(adv.VARIANT_IDS[k].includes(id), `strong ${k}:${id} exists`);
      assert.ok(!retired(k, id) && !(k === "hero" && id === "video-first"), `strong ${k}:${id}`);
    }
  }
  assert.ok(adv.pickable("hero").includes("video-first"), "video-first stays offered (a site with a clip)");
});

test("new sites are compact; the safe spec too", () => {
  assert.equal(adv.SAFE_SPEC.density, "compact");
  assert.match(adv.DENSITY_VARS.airy, /--section-pad:clamp\(3\.5rem,7vw,6rem\)/);
  assert.match(adv.DENSITY_VARS.compact, /--section-pad:clamp\(2\.25rem,5vw,3\.75rem\)/);
});

const card = (cat, i, extra = {}) => ({
  id: `c${i}`, username: `u${i}`, name: "", company: `Business ${i} ${cat}`, language: i % 5 ? "en" : "hi", links: [],
  seo: { categoryKey: cat }, site: { enabled: true },
  pages: [{ id: "home", slug: "home", label: "Home", blocks: [] }], ...extra,
});

test("a few hundred no-AI designs: no retired id, random fill from what the card and trade allow", () => {
  const cats = Object.keys(arch.TRADE_GROUP);
  assert.ok(cats.length > 10);
  let n = 0;
  for (let i = 0; i < 400; i++) {
    const cat = cats[i % cats.length];
    const c = card(cat, i, i % 3 ? {} : { coverUrl: "https://x/y.jpg" });
    const spec = arch.specFromSeed(c);
    assert.ok(!retired("hero", spec.hero), `${cat}: hero ${spec.hero}`);
    for (const k of adv.SECTION_KEYS) if (k !== "hero") {
      const id = adv.variantOf(spec, k);
      assert.ok(!retired(k, id), `${cat}: ${k}:${id}`);
      assert.ok(arch.tradeAllows(arch.groupOfCard(c), k, id), `${cat}: ${k}:${id} is another trade's`);
    }
    const g = arch.groupOfCard(c);
    if (!["bridal", "jewellery", "stay"].includes(g)) assert.equal(spec.density, "compact", `${cat} (${g}) density`);
    // A card with no banner never gets a photo hero.
    if (!c.coverUrl) assert.ok(!arch.PHOTO_HEROES.has(spec.hero), `${cat}: photo hero ${spec.hero} with no banner`);
    n++;
  }
  assert.equal(n, 400);
});

test("the finished templates and the archetype library carry no retired id", () => {
  for (const [g, list] of Object.entries(arch.ARCHETYPES_BY_GROUP)) for (const x of list) {
    assert.ok(!retired("hero", x.hero), `${g}/${x.id}: hero ${x.hero}`);
    for (const [k, v] of Object.entries(x.sections)) assert.ok(!retired(k, v), `${g}/${x.id}: ${k}:${v}`);
  }
  assert.deepEqual(arch.checkArchetypes(), []);
});
