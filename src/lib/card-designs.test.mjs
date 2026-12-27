// Run: node --test src/lib/card-designs.test.mjs
// One set of twelve designs for every website (owner, 27 Dec 2026): three before the payment, the same twelve after it, made for the line of
// work; changing the design never changes a word, and an earlier design comes back as it was left.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { jsx: true, alias: { "@": new URL("..", import.meta.url).pathname } });
const { byStyle, cardDesigns, fullTemplate, others, previewDesigns, putOn, wornNext } = await jiti.import("./card-designs.ts");
const { PREVIEW_DESIGNS, SET_SIZE, sameDesign } = await jiti.import("./design-set.ts");
const { groupOfCard } = await jiti.import("./site-advanced-archetypes.ts");
const { validateSpec } = await jiti.import("./site-advanced.ts");
const { CATEGORIES } = await jiti.import("./poster-categories.ts");

/** A website that came complete from the template of its work, as the free preview makes it (lib/template-fill.ts: no sample prices). */
const site = (key, extra = {}) => { const t = fullTemplate(key), d = structuredClone(t.data); for (const b of d.pages.flatMap((p) => p.blocks)) if (b.kind === "product") b.items = b.items.map((i) => ({ ...i, price: "", mrp: "" })); return { ...d, id: "c1", username: "rao", name: "Asha Rao", company: "Rao House", jobTitle: "", seo: { ...d.seo, categoryKey: key }, site: { ...d.site, templateKey: t.key, advancedOn: true, ...extra } }; };
const sorted = (x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, sorted(v)])) : x);
const live = (list) => list.filter((d) => d.live).map((d) => d.n);

test("every line of work: twelve designs, no two alike, its own complete website the first, three of them before the payment", () => {
  for (const { key } of CATEGORIES) {
    const card = site(key), set = cardDesigns(card);
    assert.equal(set.length, SET_SIZE, key); assert.deepEqual(set.map((d) => d.n), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], key);
    for (let i = 0; i < set.length; i++) for (let j = 0; j < i; j++) assert.ok(!sameDesign(set[i].spec.seed, set[j].spec.seed), `${key}: ${i + 1} is ${j + 1}`);
    assert.deepEqual(live(set), [1], key); assert.ok(set.every((d) => d.en && d.hi && validateSpec(d.spec)), key);
    assert.deepEqual(previewDesigns(card).map((d) => [d.n, d.spec.seed]), set.slice(0, PREVIEW_DESIGNS).map((d) => [d.n, d.spec.seed]), key);
    assert.deepEqual(others(card, set), [], key);
  }
});

test("two lines of work are not offered the same twelve", () => {
  const seen = new Map();
  for (const { key } of CATEGORIES) { const k = cardDesigns(site(key)).map((d) => d.spec.hero + "/" + (d.spec.seed.match(/fix:(?!set-)[a-z-]+/)?.[0] ?? "")).join(" "); assert.ok(!seen.has(k), `${key} = ${seen.get(k)}`); seen.set(k, key); }
});

test("another design: every word, photo and price stays, and the one before comes back as it was", () => {
  const card = site("sweets"); card.site.hero = { ...card.site.hero, headline: "My own words" };
  const five = putOn(card, cardDesigns(card)[4].spec);
  assert.deepEqual(five.pages, card.pages); assert.equal(five.site.hero.headline, "My own words"); assert.equal(five.about, card.about); assert.equal(five.site.advancedOn, true);
  assert.deepEqual(live(cardDesigns(five)), [5]); assert.equal(five.site.worn.length, 1);
  const back = putOn(five, cardDesigns(five)[0].spec);
  assert.deepEqual(sorted(back.site.advanced), sorted(card.site.advanced)); assert.deepEqual(live(cardDesigns(back)), [1]);
  assert.deepEqual(back.site.worn.map((w) => w.seed), [five.site.advanced.seed], "one entry for each design");
});

test("colours and letters the owner gave a design are there when it is put on again; its first swatch still shows the design's own", () => {
  const card = site("sweets"); const three = putOn(card, cardDesigns(card)[2].spec);
  three.site.advanced = { ...three.site.advanced, palette: { ...three.site.advanced.palette, key: "emerald", paint: true }, fonts: { ...three.site.advanced.fonts, heading: "Space Grotesk" } };
  const seven = putOn(three, cardDesigns(three)[6].spec), d3 = cardDesigns(seven)[2];
  assert.equal(d3.spec.palette.key, "emerald"); assert.equal(d3.spec.fonts.heading, "Space Grotesk"); assert.notEqual(d3.palette.key, "emerald"); assert.ok(!d3.live);
  const again = putOn(seven, d3.spec);
  assert.equal(again.site.advanced.palette.key, "emerald"); assert.equal(again.site.advanced.fonts.heading, "Space Grotesk");
});

test("what the owner took off Home stays off, whichever design is put on, and is not brought back by an earlier one", () => {
  const card = site("doctor"); card.site.advanced = { ...card.site.advanced, parts: { ...(card.site.advanced.parts ?? {}), hide: ["faq"] } };
  const two = putOn(card, cardDesigns(card)[1].spec); assert.ok((two.site.advanced.parts?.hide ?? []).includes("faq"));
  two.site.advanced = { ...two.site.advanced, parts: { ...two.site.advanced.parts, hide: [] } };   // shown again in design 2
  const one = putOn(two, cardDesigns(two)[0].spec); assert.ok(!(one.site.advanced.parts?.hide ?? []).includes("faq"), "shown stays shown");
});

test("wedding designs only for a clothes shop whose own words say so", () => {
  const plain = site("garments"); assert.match(JSON.stringify(plain.pages), /lehenga|bridal/i, "(the sample has one)");
  assert.notEqual(groupOfCard(plain), "bridal"); assert.ok(!cardDesigns(plain).some((d) => /bridal/.test(d.spec.seed)));
  const says = site("garments", { wedding: true }), set = cardDesigns(says); assert.equal(set.length, 12); assert.match(set[0].spec.seed, /bridal/);
  assert.deepEqual(others(says, set).map((o) => [o.spec.seed, o.live]), [[says.site.advanced.seed, true]], "the design it wears stays beside them");
  const named = site("garments"); named.company = "Rao Bridal Studio"; assert.equal(groupOfCard(named), "bridal");
  const sells = site("textile"); assert.notEqual(groupOfCard(sells), "bridal", "the list's own name of the work says nothing");
  const block = sells.pages.flatMap((p) => p.blocks).find((b) => b.kind === "product"); block.items = [{ id: "x", name: "Bridal lehenga", price: "₹25,000" }, ...block.items]; assert.equal(groupOfCard(sells), "bridal", "a product of its own");
});

test("an older website keeps the design it has beside the twelve; the list of earlier ones stays short", () => {
  const card = site("gym"); card.site.advanced = { ...card.site.advanced, seed: "Rao|gym|3" }; delete card.site.templateKey;
  const set = cardDesigns(card); assert.deepEqual(live(set), []); assert.deepEqual(others(card, set).map((o) => o.live), [true]);
  let c = card; for (let i = 0; i < 30; i++) c = putOn(c, cardDesigns(c)[i % 12].spec);
  assert.ok(c.site.worn.length <= 12, String(c.site.worn.length)); assert.equal(live(cardDesigns(c)).length, 1);
});

test("a website that never had a Premium design: nothing is live, nothing remembered", () => {
  const card = site("salon", { advanced: undefined, advancedOn: false }), set = cardDesigns(card);
  assert.equal(set.length, 12); assert.deepEqual(live(set), []); assert.equal(wornNext(card, set[0].spec), undefined);
  const on = putOn(card, set[0].spec); assert.equal(on.site.advancedOn, true); assert.ok(!("worn" in on.site)); assert.deepEqual(on.site.advancedBackup, {});
});

test("the owner's style only marks an order; the numbers stay", () => {
  const set = cardDesigns(site("photography")); assert.deepEqual(byStyle(set, ""), set);
  const bold = byStyle(set, "bold"); assert.equal(bold.length, 12); assert.deepEqual([...bold].map((d) => d.n).sort((a, b) => a - b), set.map((d) => d.n));
});
