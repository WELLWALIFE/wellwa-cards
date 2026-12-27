// Run: node --test src/lib/keep-in-view.test.mjs
// "Keep in view" (the Banner panel: which part of the photo stays when it is cut to fit) works in every whole-page design and in every look of
// its banner (28 Dec 2026: five of the seven ignored it); a website whose owner never chose a part is drawn as before.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
globalThis.React = React;   // (jiti turns a .tsx file into plain React.createElement calls)
const jiti = createJiti(import.meta.url, { jsx: true, alias: { "@": new URL("..", import.meta.url).pathname } });
const { AdvancedSite } = await jiti.import("../components/site-adv/index.tsx");
const { fullTemplate, putOn } = await jiti.import("./card-designs.ts");
const { DESIGN_KEYS, partLooks } = await jiti.import("./design-parts.ts");
const { designSet } = await jiti.import("./design-set.ts");

/** One work that wears each whole-page design as its own (Design 1), and the seed mark the design is known by. */
const WORK = { showroom: "mobile", kitchen: "restaurant", care: "dentist", campus: "coaching", desk: "electrician", estate: "realestate", profile: "political" };
const FIX = { showroom: "shop-showroom", kitchen: "food-kitchen", care: "clinic-care", campus: "study-campus", desk: "work-desk", estate: "place-estate", profile: "person-profile" };
const AT = "12% 34%", PIC = "https://pics.example.com/banner.jpg", TWO = "https://pics.example.com/second.jpg";
const page = (design, look, hero) => {
  const t = fullTemplate(WORK[design]), d = structuredClone(t.data), own = d.site.advanced;
  const card = putOn({ ...d, id: "c1", username: "u", published: true, site: { ...d.site, enabled: true, advancedOn: true, bannerUrl: PIC, hero: { ...d.site.hero, imageUrl: PIC, focus: undefined, focusOwn: undefined, ...hero } }, coverUrl: PIC },
    { ...own, seed: `t|fix:${FIX[design]}`, parts: { ...(own.parts ?? {}), hero: look } });
  return renderToStaticMarkup(createElement(AdvancedSite, { card, spec: card.site.advanced, qr: "", initialLang: "en" }));
};
/** The style of every drawn copy of a photo. */
const stylesOf = (html, src) => [...html.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]).filter((i) => i.includes(src.replace("https://", "")) || i.includes(encodeURIComponent(src))).map((i) => /style="([^"]*)"/.exec(i)?.[1] ?? "");

test("the part the owner chose is kept in view in every whole-page design and every look of its banner", () => {
  for (const design of DESIGN_KEYS) for (const look of partLooks(design, "hero")) {
    const got = stylesOf(page(design, look, { focus: AT, focusOwn: true }), PIC);
    assert.ok(got.length, `${design} ${look}: the banner photo is not drawn`);
    assert.ok(got.some((s) => s.includes(`--focus:${AT}`)), `${design} ${look}: ${JSON.stringify(got)}`);
  }
});

test("nobody chose a part: the photo carries no point of its own, also when one was read from the photo by itself", () => {
  for (const design of DESIGN_KEYS) for (const look of partLooks(design, "hero")) for (const hero of [{}, { focus: AT }]) {
    const got = stylesOf(page(design, look, hero), PIC);
    assert.ok(got.length && got.every((s) => !s.includes("--focus")), `${design} ${look} ${JSON.stringify(hero)}: ${JSON.stringify(got)}`);
  }
});

test("a second sliding banner keeps the part of its own photo, never the first one's", () => {
  for (const design of DESIGN_KEYS) {
    const slides = [{ imageUrl: PIC, headline: "One good thing", focus: AT, focusOwn: true }, { imageUrl: TWO, headline: "Another good thing", focus: "77% 20%", focusOwn: true }];
    const html = page(design, partLooks(design, "hero")[0], { focus: AT, focusOwn: true, slides });
    const two = stylesOf(html, TWO); assert.ok(two.length, `${design}: the second banner's photo is not drawn`);
    assert.ok(two.every((s) => !s.includes(AT)), `${design}: ${JSON.stringify(two)}`); assert.ok(two.some((s) => s.includes("77% 20%")), `${design}: ${JSON.stringify(two)}`);
  }
});

test("a finished template's photo has a part of its own in the whole-page design it wears", () => {
  for (const work of Object.values(WORK)) {
    const t = fullTemplate(work), set = designSet(work, t.data.site.advanced); assert.equal(set[0].n, 1);
    assert.match(t.data.site.hero.focus ?? "", /^\d+% \d+%$/, work); assert.equal(t.data.site.hero.focusOwn, true, work);
  }
});
