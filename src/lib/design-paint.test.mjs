// Run: node --test src/lib/design-paint.test.mjs
// The owner's colour and corners in the designs that draw their whole page (lib/design-paint.ts), and the header's own button.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const { ownColours, paintAccent, paintCss } = await jiti.import("./design-paint.ts");
const { SITE_PALETTES, contrastOf, brandPalette } = await jiti.import("./site-style.ts");
const { DESIGN_PARTS, headerButtonOf } = await jiti.import("./design-parts.ts");
const SEED = { showroom: "a|fix:shop-showroom", kitchen: "a|fix:food-kitchen", care: "a|fix:clinic-care", campus: "a|fix:study-campus", desk: "a|fix:work-desk", estate: "a|fix:place-estate", profile: "a|fix:leader-profile" };
const vars = (css) => Object.fromEntries([...css.matchAll(/--([a-z0-9-]+):([^;}]+)/g)].map((m) => [m[1], m[2]]));

test("nothing chosen: not one letter of CSS, whatever the palette (a live website stays as it is)", () => {
  assert.deepEqual(Object.keys(SEED).sort(), Object.keys(DESIGN_PARTS).sort());
  for (const seed of Object.values(SEED)) for (const p of Object.values(SITE_PALETTES)) for (const shape of ["sharp", "soft", "pill"]) { assert.equal(paintCss({ seed, shape, palette: { key: "x", tone: "light" } }, p), ""); assert.equal(paintAccent({ seed, palette: { key: "x", tone: "light" } }, p), ""); }
  assert.equal(paintCss({ seed: "Rao|sweets|2", shape: "sharp", palette: { key: "x", tone: "light", paint: true, corners: true } }, SITE_PALETTES.emerald), "", "a design made of sections has its own way");
});

test("a chosen colour: words on it and in it can be read, in every design and every colour, also a brand's own", () => {
  const list = [...Object.entries(SITE_PALETTES), ...["#ffff00", "#ff0000", "#00ffcc", "#111111", "#f5f5f5", "#8a5cff"].map((c) => [c, brandPalette(c)])];
  for (const [k, seed] of Object.entries(SEED)) for (const [name, p] of list) {
    if (!p) continue;
    const v = vars(paintCss({ seed, shape: "soft", palette: { key: name, tone: "light", paint: true } }, p));
    if (k === "kitchen") { assert.ok(contrastOf(v.acc, "#ffffff") >= 4.5, `${k} ${name} ${v.acc}`); assert.ok(contrastOf(v.acc, "#fbf5ec") >= 4.5, `${k} ${name}`); }
    if (k === "campus") { assert.ok(contrastOf(v.ind, "#ffffff") >= 7 && contrastOf(v.deep, "#ffffff") >= 7 && contrastOf(v.mu, "#ffffff") >= 4.5 && contrastOf(v.ink, v.bg) >= 7, `${k} ${name}`); }
    if (k === "desk") assert.ok(contrastOf(v.acc, "#11161d") >= 7, `${k} ${name} ${v.acc}`);
    if (k === "estate") assert.ok(contrastOf(v.acc, "#ffffff") >= 7 && contrastOf(v["acc-2"], "#ffffff") >= 4.5 && contrastOf(v.ft, "#ffffff") >= 7, `${k} ${name}`);
    if (k === "profile") assert.ok(contrastOf(v.deep, "#ffffff") >= 4.5 && contrastOf(v.deep2, "#ffffff") >= 7 && contrastOf(v.mu, "#ffffff") >= 4.5, `${k} ${name} ${v.deep}`);
    if (k === "showroom" && v.acc) assert.ok(contrastOf(v.acc, "#ffffff") >= 4.5 && contrastOf(v.band, "#ffffff") >= 7, `${k} ${name}`);
    if (k === "care" && v.acc) assert.ok(contrastOf(v.acc, "#ffffff") >= 4.5, `${k} ${name}`);
    const a = paintAccent({ seed, palette: { key: name, tone: "light", paint: true } }, p); assert.ok(a === "" || /^#[0-9a-f]{6}/i.test(a), `${k} ${name} ${a}`);
  }
});

test("corners: only with their mark, and three different ones in every design", () => {
  for (const [k, seed] of Object.entries(SEED)) {
    const css = ["sharp", "soft", "pill"].map((shape) => paintCss({ seed, shape, palette: { key: "x", tone: "light", corners: true } }, SITE_PALETTES.emerald));
    assert.equal(new Set(css).size, 3, k); for (const c of css) assert.match(c, /^\.site\[data-adv\] \.[a-z]+\{--/);
  }
});

test("the first swatch shows the design's own colours; the header's button is said for the designs that have one", () => {
  for (const seed of [...Object.values(SEED), "a|fix:bridal-couture-house"]) assert.equal(ownColours(seed).length, 3); assert.equal(ownColours("Rao|sweets|2"), null);
  assert.equal(headerButtonOf(SEED.care), "book"); assert.equal(headerButtonOf(SEED.desk), "call"); assert.equal(headerButtonOf(SEED.kitchen), ""); assert.equal(headerButtonOf("a|fix:bridal-lookbook"), "book"); assert.equal(headerButtonOf(undefined), "");
});
