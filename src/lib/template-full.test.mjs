// Run: node --test src/lib/template-full.test.mjs
// A complete website for every line of work, and the free preview made from it without AI (28 Dec 2026).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createJiti } from "jiti";
const src = new URL("..", import.meta.url).pathname;
const jiti = createJiti(import.meta.url, { alias: { "@": src } });
const { FULL_TEMPLATES, ALL_TEMPLATES } = await jiti.import("./template-catalog.ts");
const { SITE_TEMPLATES } = await jiti.import("./template-sites.ts");
const { CATEGORIES } = await jiti.import("./poster-categories.ts");
const { dressTemplate, applyWords, NO_COPY } = await jiti.import("./template-fill.ts");
const { fullTemplate, previewDesigns } = await jiti.import("./card-designs.ts");
const { wearDesign } = await jiti.import("./home-parts.ts");
const { composeCard } = await jiti.import("./card-compose.ts");
const { normalizeFacts } = await jiti.import("./card-facts.ts");
const adv = await jiti.import("./site-advanced.ts");
const parts = await jiti.import("./design-parts.ts");
const blocksOf = (d) => d.pages.flatMap((p) => p.blocks);
const photosOf = (v) => [...new Set(JSON.stringify(v).match(/\/art\/tpl\/[a-z-]+\/[a-z0-9-]+\.jpg/g) ?? [])];
const OWNER = { kind: "business", categoryLabel: "", persona: "business", gstin: "", logo: "", photo: "", person: "Asha Rao", business: "Rao House", category: "", city: "Testnagar", phone: "8888800000", whatsapp: "8888800000", email: "", about: "", address: "12 Naya Bazar, Testnagar", website: "", map: "", role: "business", reach: "local" };

test("every line of work has a complete website, one each", () => {
  const have = [...SITE_TEMPLATES, ...FULL_TEMPLATES].map((t) => t.data.seo.categoryKey);
  assert.deepEqual(CATEGORIES.map((c) => c.key).filter((k) => !have.includes(k)), []);
  assert.equal(new Set(have).size, have.length);
  const keys = ALL_TEMPLATES.map((t) => t.key); assert.equal(new Set(keys).size, keys.length);
});

test("the banner's photo keeps its people in view: a point of its own for every trade, never the middle of the picture", () => {
  for (const t of [...SITE_TEMPLATES, ...FULL_TEMPLATES]) {
    const h = t.data.site.hero; assert.equal(h.focusOwn, true, t.key); assert.match(h.focus, /^\d{1,3}% \d{1,3}%$/, t.key); assert.notEqual(h.focus, "50% 35%", t.key);
    const [x, y] = h.focus.split(" ").map((v) => parseInt(v, 10)); assert.ok(x <= 100 && y <= 60, `${t.key} ${h.focus}`);
  }
});

test("its photos are there, its words fit the banner, its design survives the check", () => {
  const missing = [];
  for (const t of FULL_TEMPLATES) {
    const list = photosOf(t.data); assert.ok(list.length >= 12, `${t.key}: ${list.length}`);
    for (const p of [...list, t.data.coverUrl.replace("/hero.jpg", "/card.jpg")]) { const f = new URL(`../../public${p}`, import.meta.url); if (!fs.existsSync(f)) missing.push(p); else assert.ok(fs.statSync(f).size < 900_000, p); }
    assert.equal(t.data.pages.length, 5, t.key); assert.equal(new Set(t.data.pages.map((p) => p.slug)).size, 5, t.key);
    const ids = blocksOf(t.data).map((b) => b.id); assert.equal(new Set(ids).size, ids.length, t.key);
    const h = t.data.site.hero; assert.ok(h.headline.split(/\s+/).length <= 6 && h.sub.length <= 90, t.key);
    const a = t.data.site.advanced, v = adv.validateSpec(a);
    assert.ok(parts.designKey(a.seed), t.key); assert.deepEqual(v.parts, a.parts, t.key); assert.deepEqual(v.fonts, a.fonts, t.key); assert.equal(v.palette.key, a.palette.key, t.key);
  }
  assert.deepEqual(missing, []);
});

test("the preview of every line of work: the owner's name and number, nothing of the sample, three designs", () => {
  for (const c of CATEGORIES) {
    const setup = { ...OWNER, category: c.key, trade: c.key === "other" ? "Drone repair" : "" }, facts = normalizeFacts({});
    const { card: own } = composeCard({ setup, facts, products: [], brandProducts: [], reviews: [], info: new Map(), siteUrl: null, copy: structuredClone(NO_COPY), businessType: c.en, handle: "rao" });
    const looks = new Set(), tpl = fullTemplate(c.key), base = dressTemplate(tpl, { setup, facts, own }), list = previewDesigns(base); assert.equal(list.length, 3, c.key);
    for (const d of list) {
      // (as lib/template-preview-server.ts puts it on)
      const card = { ...base, site: { ...base.site, advanced: wearDesign(base, d.spec), advancedOn: true } }, s = JSON.stringify(card), b = blocksOf(card);
      looks.add(JSON.stringify(card.site.advanced));
      assert.ok(adv.validateSpec(card.site.advanced), `${c.key}/${d.n}`);
      assert.deepEqual(adv.validateSpec(card.site.advanced).parts, card.site.advanced.parts, `${c.key}/${d.n}`);
      assert.ok(s.includes("Rao House") && s.includes("8888800000"), `${c.key}: the owner`);
      for (const w of [tpl.data.name, tpl.data.company, tpl.demo?.city, tpl.demo?.phone].filter((x) => x && x.length > 3)) assert.ok(!s.includes(w), `${c.key}: "${w}" of the sample`);
      assert.ok(b.filter((x) => x.kind === "testimonials").every((x) => !x.items.length) && !b.some((x) => x.kind === "offer"), `${c.key}: reviews, offer`);
      for (const p of b.filter((x) => x.kind === "product").flatMap((x) => x.items)) { assert.ok(!p.price && !p.mrp, `${c.key}: price`); assert.ok(!/₹|Rs\b/.test(`${p.name} ${p.desc ?? ""}`) && !/\d/.test(p.desc ?? ""), `${c.key}: ${p.name} ${p.desc}`); }
      assert.ok(b.filter((x) => x.kind === "product").some((x) => x.items.length >= 6), `${c.key}: a full list`);
      assert.ok(card.coverUrl && card.pages.length >= 4, `${c.key}: pages ${card.pages.length}`);
    }
    assert.equal(looks.size, 3, `${c.key}: the three look different`);
  }
});

test("the AI's better words go into the same design, and only where the owner changed nothing", () => {
  const setup = { ...OWNER, category: "sweets" }, facts = normalizeFacts({});
  const { card: own } = composeCard({ setup, facts, products: [], brandProducts: [], reviews: [], info: new Map(), siteUrl: null, copy: structuredClone(NO_COPY), businessType: "Sweets", handle: "rao" });
  const base = dressTemplate(fullTemplate("sweets"), { setup, facts, own });
  // The number of products on Home came with the template: marked, so that a design of large cards may show fewer; the sample itself has no mark.
  assert.deepEqual(base.site.catalog, { count: 8, auto: true }); assert.deepEqual(fullTemplate("sweets").data.site.catalog, { count: 8 });
  const ai = { ...structuredClone(base), about: "New about.", site: { ...base.site, hero: { ...base.site.hero, headline: "Sweets made fresh", sub: "New line" } } };
  const kept = applyWords(base, base, ai);
  assert.deepEqual(kept.site.advanced, base.site.advanced); assert.equal(kept.site.hero.headline, "Sweets made fresh"); assert.equal(kept.coverUrl, base.coverUrl);
  const mine = { ...structuredClone(base), site: { ...base.site, hero: { ...base.site.hero, headline: "My own words" } } };
  assert.equal(applyWords(mine, base, ai).site.hero.headline, "My own words");
});
