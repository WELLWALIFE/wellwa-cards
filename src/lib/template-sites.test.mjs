// Run: node --test src/lib/template-sites.test.mjs
// The eight complete websites (27 Dec 2026): each one's photos are there, its words obey the banner's rules, its design is known, and
// nothing that is only true of the sample is left on the card of an owner who takes it.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createJiti } from "jiti";
const src = new URL("..", import.meta.url).pathname;
const jiti = createJiti(import.meta.url, { alias: { "@": src } });
const { SITE_TEMPLATES, siteTemplateFor } = await jiti.import("./template-sites.ts");
const { ALL_TEMPLATES, TRADE_TEMPLATES } = await jiti.import("./template-catalog.ts");
const { demoCard, previewCardOf } = await jiti.import("./template-demo.ts");
const { personalize } = await jiti.import("./card-personalize.ts");
const adv = await jiti.import("./site-advanced.ts");
const parts = await jiti.import("./design-parts.ts");
const { categoryOf } = await jiti.import("./poster-categories.ts");
const photosOf = (v) => [...new Set(JSON.stringify(v).match(/\/art\/tpl\/[a-z]+\/[a-z-]+\.jpg/g) ?? [])];
const blocksOf = (d) => d.pages.flatMap((p) => p.blocks);

test("eight of them, first in the list, one key each, of the trades the owner named", () => {
  assert.deepEqual(SITE_TEMPLATES.map((t) => t.data.seo.categoryKey), ["dentist", "political", "doctor", "astro", "guru", "union", "ngo", "mobile"]);
  assert.deepEqual(ALL_TEMPLATES.slice(0, 8).map((t) => t.key), SITE_TEMPLATES.map((t) => t.key));
  const keys = ALL_TEMPLATES.map((t) => t.key); assert.equal(new Set(keys).size, keys.length, "no key twice");
  assert.ok(TRADE_TEMPLATES.length > 300 && ALL_TEMPLATES.length > TRADE_TEMPLATES.length + 8, "the others are still there");
  for (const t of SITE_TEMPLATES) {
    assert.ok(t.full, t.key); assert.equal(siteTemplateFor(t.data.seo.categoryKey), t);
    assert.equal(t.name.split(" — ")[0], categoryOf(t.data.seo.categoryKey).en, `${t.key}: it stands with its trade`);
  }
});

test("every photo is a file of ours, and the pages have enough of them", () => {
  for (const t of SITE_TEMPLATES) {
    assert.ok(fs.existsSync(new URL(`../../public${t.data.coverUrl.replace("/hero.jpg", "/card.jpg")}`, import.meta.url)), `${t.key}: card.jpg`);
    const list = photosOf(t.data); assert.ok(list.length >= 12, `${t.key}: ${list.length}`);
    for (const p of list) { const f = new URL(`../../public${p}`, import.meta.url); assert.ok(fs.existsSync(f), p); assert.ok(fs.statSync(f).size < 900_000, `${p}: light enough`); }
    assert.ok(!/https?:\/\/(?!shubhora)/.test(JSON.stringify(t.data).replace(/https:\/\/www\.google\.com\/maps[^"]*/g, "")), `${t.key}: no picture from elsewhere`);
  }
});

test("five pages, block ids once, the banner's words short", () => {
  for (const t of SITE_TEMPLATES) {
    assert.equal(t.data.pages.length, 5, t.key); assert.equal(new Set(t.data.pages.map((p) => p.slug)).size, 5);
    const ids = blocksOf(t.data).map((b) => b.id); assert.equal(new Set(ids).size, ids.length, `${t.key}: ids`);
    const h = t.data.site.hero; assert.ok(h.headline.split(/\s+/).length <= 6 && !h.headline.includes("/"), h.headline); assert.ok(h.sub.length <= 90, `${t.key}: ${h.sub.length}`);
    assert.match(h.focus, /^\d{1,3}% \d{1,3}%$/); assert.equal(h.imageUrl, t.data.coverUrl);
    assert.ok([undefined, 3, 4, 6, 8].includes(t.data.site.catalog?.count));
    for (const p of t.data.pages) assert.ok(p.blocks.filter((b) => b.kind === "form" || b.kind === "contact").length <= 1, `${t.key}/${p.slug}: one form on a page`);
  }
});

test("the design is one the app knows, and its looks and colours survive the check every saved design goes through", () => {
  for (const t of SITE_TEMPLATES) {
    const a = t.data.site.advanced, v = adv.validateSpec(a), d = parts.designKey(a.seed);
    assert.ok(d, `${t.key}: ${a.seed}`); assert.ok(v, t.key); assert.deepEqual(v.parts, a.parts, t.key); assert.equal(v.seed, a.seed); assert.ok(a.seed.length <= 80);
    assert.equal(v.archetype, a.archetype); assert.deepEqual(v.fonts, a.fonts); assert.equal(v.palette.key, a.palette.key);
  }
});

test("the preview has the sample's city, number and map; its username finds it again; another name finds nothing", () => {
  for (const t of SITE_TEMPLATES) {
    const c = demoCard(t); assert.equal(c.username, `preview-${t.key}`); assert.equal(c.seo.city, t.demo.city);
    assert.ok(c.links.every((l) => l.value) && c.links.some((l) => l.type === "whatsapp")); assert.equal(previewCardOf(c.username).id, c.id);
    assert.ok(!t.data.seo.city, "the city is not on the template itself");
  }
  assert.equal(previewCardOf("preview-nothing"), null); assert.equal(previewCardOf("dentist-smile-studio"), null);
});

test("an owner who takes one: their own name and number, no sample reviews, prices, people, questions or face", () => {
  const own = { name: "Asha Rao", business: "Rao House", type: "", photo: "", logo: "", phone: "+918888800000", email: "a@example.com", city: "Pune", address: "", about: "" };
  for (const t of SITE_TEMPLATES) {
    const d = personalize(structuredClone(t.data), own, {}); const s = JSON.stringify(d), b = blocksOf(d);
    assert.ok(!s.includes(t.demo.phone) && !s.includes("9876543210"), `${t.key}: the sample's number`);
    assert.ok(!b.some((x) => /-demo$/.test(x.id) || x.kind === "faq" || x.kind === "offer"), `${t.key}: sample blocks`);
    assert.ok(b.filter((x) => x.kind === "testimonials").every((x) => !x.items.length), `${t.key}: reviews`);
    assert.ok(b.filter((x) => x.kind === "product").every((x) => x.items.every((i) => !i.price && !i.mrp)), `${t.key}: prices`);
    assert.ok(!d.avatarUrl, `${t.key}: a stranger's face`);
  }
});
