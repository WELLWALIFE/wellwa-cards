// Run: node --test src/components/site-adv/draft.test.mjs
// Phase 7: the one renderer of drafted sections, drawn to HTML here (no browser): what it draws sits in named slots, an unsafe recipe
// or a thin shop draws nothing, and nothing from the recipe reaches the page as markup or style.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { jsx: true, alias: { "@": new URL("../..", import.meta.url).pathname } });
// jiti compiles JSX to React.createElement: the files written for the automatic runtime import no React.
globalThis.React = await jiti.import("react");
const { createElement } = globalThis.React;
const { renderToStaticMarkup } = await jiti.import("react-dom/server");
const { DraftSection, DRAFT_CSS } = await jiti.import("./draft.tsx");
const { EXAMPLE_RECIPES } = await jiti.import("../../lib/kit-recipe.ts");
const { SAMPLE_SHOP } = await jiti.import("../../lib/kit-draft-sample.ts");
const { slotDef } = await jiti.import("../../lib/site-slots.ts");

const ctx = (over = {}) => ({
  hi: false, t: (s) => s, ui: (en, hi) => (over.hi ? hi : en), waHref: () => "https://wa.me/910000000000", track() {}, zoom() {},
  wa: { id: "w", type: "whatsapp", label: "WhatsApp", value: "+910000000000" }, phone: { id: "p", type: "phone", label: "Call", value: "+91 00000 00000" }, mapLink: undefined, ...over,
});
const html = (draft, c = SAMPLE_SHOP, x = ctx(), n = 1) => renderToStaticMarkup(createElement(DraftSection, { draft, n, c, x }));
const slotsIn = (s) => [...s.matchAll(/data-slot="([^"]+)"/g)].map((m) => m[1]);

test("every example draws on the sample shop, everything in a known slot", () => {
  for (const ex of EXAMPLE_RECIPES) {
    const s = html(ex);
    assert.match(s, new RegExp(`<section id="adv-draft-1" data-draft="${ex.id}"`));
    const slots = slotsIn(s);
    assert.ok(slots.length >= 5, `${ex.id}: ${slots.length} slots`);
    for (const name of slots) assert.ok(slotDef(name), `${ex.id}: slot "${name}" is not in the vocabulary`);
    assert.equal(/style=/.test(s), false, "no inline style");
    assert.equal(/<script|javascript:|\son[a-z]+=/i.test(s), false);
  }
});

test("the card's words and the recipe's words each sit in their slot; a card wrapper { recipe } is read too", () => {
  const s = html({ recipe: EXAMPLE_RECIPES[0], draft: "row-id" }, SAMPLE_SHOP, ctx(), 2);
  assert.match(s, /<h2 class="dr-h dr-h-l" data-slot="draft\.2\.title">What you can count on<\/h2>/);
  assert.match(s, /data-slot="about\.1\.point">Pure desi ghee</);
  assert.match(s, /data-slot="about\.photo"/);
  assert.match(s, /href="https:\/\/wa\.me\/910000000000"[^>]*data-slot="contact\.whatsapp"/);
  assert.match(s, /href="tel:\+910000000000"[^>]*data-slot="contact\.phone"/);
  assert.match(s, /dr-split/);
});

test("Hindi: the recipe's Hindi words and the design's Hindi buttons", () => {
  const s = html(EXAMPLE_RECIPES[0], SAMPLE_SHOP, ctx({ hi: true }));
  assert.match(s, /जिस पर आप भरोसा कर सकते हैं/);
  assert.match(s, /WhatsApp पर पूछें/);
});

test("no number and no button: none drawn", () => {
  const s = html(EXAMPLE_RECIPES[0], SAMPLE_SHOP, ctx({ wa: undefined, phone: undefined }));
  assert.equal(s.includes("dr-btns"), false);
  assert.equal(s.includes("contact."), false);
});

test("an unsafe recipe draws nothing; a thin shop draws nothing", () => {
  assert.equal(html({ id: "x-y-z", name: "X", kin: "about", parts: [{ p: "html", code: "<img src=x onerror=alert(1)>" }, { p: "facts" }] }), "");
  assert.equal(html({ ...EXAMPLE_RECIPES[0], parts: [{ p: "heading", words: { en: "Save 50 today" }, size: "m" }, { p: "facts" }] }), "");
  assert.equal(html(null), "");
  assert.equal(html("recipe"), "");
  const thin = { ...SAMPLE_SHOP, highlights: [], facts: [], faq: [], about: undefined };
  for (const ex of EXAMPLE_RECIPES) assert.equal(html(ex, thin), "");
});

test("the owner's words are text, never markup", () => {
  const c = { ...SAMPLE_SHOP, highlights: ["<img src=x onerror=alert(1)>", "Plain point"] };
  const s = html(EXAMPLE_RECIPES[0], c);
  assert.equal(s.includes("<img src=x"), false);
  assert.match(s, /&lt;img src=x/);
});

test("the CSS is the renderer's own: dr- classes only, phone first, no fixed widths that could overflow a phone", () => {
  const selectors = DRAFT_CSS.replace(/@container[^{]+\{|@media[^{]+\{/g, "").split("}").map((r) => r.split("{")[0].trim()).filter(Boolean);
  for (const sel of selectors) assert.match(sel, /\.dr-|\.dr\b|^\.site:lang\(hi\) \.dr-/, `selector "${sel}"`);
  assert.equal(/@media[^{]*max-width/.test(DRAFT_CSS), false);
  assert.match(DRAFT_CSS, /@container dr \(min-width:900px\)/);
  assert.equal(/width:\s*(?:[4-9]\d\d|\d{4,})px/.test(DRAFT_CSS.replace(/max-width:[^;}]+/g, "").replace(/min-width:[^;})]+/g, "")), false);
});
