// Run: node --test src/components/site-adv/draft-host.test.mjs
// Phase 7 round 2: every design draws a card's drafted sections. Drawn to HTML here (no browser): the whole-page designs get them
// through <HomeDrafts /> in their own tokens, the basic site through <BasicDrafts /> with the few frame rules it lacks; a card with
// no drafts gets nothing at all — no section, no CSS.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { jsx: true, alias: { "@": new URL("../..", import.meta.url).pathname } });
globalThis.React = await jiti.import("react");
const { createElement: h } = globalThis.React;
const { renderToStaticMarkup } = await jiti.import("react-dom/server");
const host = await jiti.import("./draft-host.tsx");
const { DRAFT_CSS } = await jiti.import("./draft.tsx");
const { EXAMPLE_RECIPES } = await jiti.import("../../lib/kit-recipe.ts");
const { SAMPLE_SHOP } = await jiti.import("../../lib/kit-draft-sample.ts");

const link = (type, value) => ({ id: type, type, label: type, value });
const x = { hi: false, t: (s) => s, ui: (en) => en, waHref: () => "https://wa.me/910000000000", track() {}, zoom() {}, wa: link("whatsapp", "+910000000000"), phone: link("phone", "+910000000000"), mapLink: undefined };
const drafts = EXAMPLE_RECIPES.map((recipe) => ({ recipe }));
/** A small basic-site card: products, good-to-know points, questions, an address. TEST data. */
const card = (site = {}) => ({
  id: "t1", username: "test-shop", name: "Test Kumar", company: "TEST Sharma Sweets", jobTitle: "Sweet shop", tagline: "Fresh every morning", about: "A TEST shop for the engine.", language: "en", themeColor: "#b23a17",
  links: [link("whatsapp", "+910000000000"), link("phone", "+910000000000")], seo: { categoryKey: "sweets", city: "Rewari" },
  pages: [{ id: "p1", slug: "home", label: "Home", blocks: [
    { id: "b1", kind: "product", title: "Our sweets", items: [{ id: "i1", name: "Kaju Katli", price: "₹980 / kg" }, { id: "i2", name: "Motichoor Laddu", price: "₹520 / kg" }] },
    { id: "b2", kind: "highlights", items: ["Pure desi ghee", "Made fresh every morning", "Home delivery in the city"] },
    { id: "b3", kind: "faq", title: "Questions", items: [{ q: "Do you deliver?", a: "Yes, anywhere in the city." }, { q: "Bulk orders?", a: "Tell us two days before." }] },
  ] }],
  site: { enabled: true, ...site },
});

test("what a card carries: a list of at most three, anything else is no drafts", () => {
  assert.deepEqual(host.draftsOf({ site: undefined }), []);
  assert.deepEqual(host.draftsOf({ site: { enabled: true } }), []);
  assert.deepEqual(host.draftsOf({ site: { enabled: true, drafts: "x" } }), []);
  assert.equal(host.draftsOf({ site: { enabled: true, drafts: [1, 2, 3, 4, 5] } }).length, 3);
});

test("a whole-page design: the shell hands the sections down, <HomeDrafts /> places them in the design's tokens", () => {
  const page = (value) => renderToStaticMarkup(h(host.DraftsProvider, { value }, h("main", null, h("p", null, "the design's own home"), h(host.HomeDrafts))));
  const s = page(h(host.WholeDrafts, { drafts, c: SAMPLE_SHOP, x }));
  assert.match(s, /<p>the design&#x27;s own home<\/p><div class="dr-host dr-whole"><section id="adv-draft-1" data-draft="promise-beside-photo"/);
  assert.match(s, /id="adv-draft-2" data-draft="quick-answers-band" data-tone="ink"/);
  assert.equal((s.match(/data-draft=/g) ?? []).length, 2);
  // Nothing handed down (another page, or a card with no drafts): the design's page is exactly as it was.
  assert.equal(page(null), "<main><p>the design&#x27;s own home</p></main>");
  assert.equal(renderToStaticMarkup(h("main", null, h(host.HomeDrafts))), "<main></main>");
  assert.equal(renderToStaticMarkup(h(host.WholeDrafts, { drafts: [], c: SAMPLE_SHOP, x })), "");
  // A stored entry that is not a safe recipe draws nothing; the others still draw.
  const mixed = renderToStaticMarkup(h(host.WholeDrafts, { drafts: [{ recipe: { parts: [{ p: "script" }] } }, drafts[1]], c: SAMPLE_SHOP, x }));
  assert.equal((mixed.match(/data-draft=/g) ?? []).length, 1);
});

test("the design's short token names are mapped to the ones the renderer reads", () => {
  for (const [from, to] of [["--bg", "--paper"], ["--mu", "--muted"], ["--ln", "--line"], ["--acc", "--accent"], ["--r", "--r-card"]]) {
    assert.match(host.DRAFT_WHOLE_CSS, new RegExp(`${to}:[^;]*var\\(${from}[,)]`), `${to} from ${from}`);
  }
  assert.match(host.DRAFT_WHOLE_CSS, /^\s*\.dr-whole\{/);
});

test("every whole-page design places the drafts with one line, inside its main and before its footer", () => {
  for (const f of ["showroom", "food", "care", "estate", "campus", "desk", "profile", "store1"]) {
    const src = readFileSync(new URL(`./${f}.tsx`, import.meta.url), "utf8");
    assert.equal((src.match(/<HomeDrafts \/>/g) ?? []).length, 1, f);
    assert.match(src, /\{body\}<HomeDrafts \/><\/main>/, f);
    assert.match(src, /import \{ HomeDrafts \} from "@\/components\/site-adv\/draft-host";/, f);
  }
});

test("the basic site: the drafts with the renderer's CSS and the frame rules, each section keeping data-draft and its slots", () => {
  const props = (c) => ({ card: c, lang: "en", t: (s) => s, wa: c.links[0], phone: c.links[1], mapLink: undefined, waHref: () => "https://wa.me/910000000000" });
  const s = renderToStaticMarkup(h(host.BasicDrafts, props(card({ drafts }))));
  assert.match(s, /^<div class="dr-host dr-basic"><style>/);
  assert.ok(s.includes(".dr-basic .adv-wrap{") && s.includes(".dr-box{container-type:inline-size"));
  // The card has the good-to-know list (no About photo): the first example draws as a stack; the FAQ band draws its questions.
  assert.match(s, /data-draft="promise-beside-photo"/);
  assert.match(s, /data-slot="about\.1\.point">Pure desi ghee</);
  assert.match(s, /data-draft="quick-answers-band"/);
  assert.match(s, /data-slot="faq\.1\.q">Do you deliver\?</);
  assert.match(s, /data-slot="draft\.1\.title"/);
  assert.match(s, /href="https:\/\/wa\.me\/910000000000"[^>]*class="btn-primary/);
  // No drafts — today, every card: nothing at all, not even the CSS.
  assert.equal(renderToStaticMarkup(h(host.BasicDrafts, props(card()))), "");
  assert.equal(renderToStaticMarkup(h(host.BasicDrafts, props(card({ drafts: [] })))), "");
});

test("the renderer's CSS reads the type and corner tokens with a fallback, so it stands outside the Premium page too", () => {
  for (const v of ["--font-display", "--display-w", "--display-tr", "--display-w-hi", "--r-pill", "--r-img", "--r-card"]) {
    assert.equal(DRAFT_CSS.includes(`var(${v})`), false, `${v} has no fallback`);
    assert.ok(DRAFT_CSS.includes(`var(${v},`), v);
  }
  // The basic frame gives the dark tone its own button colours (the site's default would draw the button in the band's colour).
  assert.match(host.DRAFT_BASIC_CSS, /\.dr-basic \.dr-sec\.hero-dark \.btn-primary\{background:var\(--hero-text/);
});

/* ---- round 3: a page draws only the sections placed on it, each with its number in the whole list ---- */

test("WholeDrafts: `at` gives each section its own number (its place in site.drafts), so its id and slots do not move", () => {
  const s = renderToStaticMarkup(h(host.WholeDrafts, { drafts: [drafts[1]], at: [3], c: SAMPLE_SHOP, x }));
  assert.match(s, /<section id="adv-draft-3" data-draft="quick-answers-band"/);
  assert.match(s, /data-slot="draft\.3\.title"/);
  assert.doesNotMatch(s, /adv-draft-1"/);
});

test("AdvPageBody: the sections placed on an inner page stand before its closing band, or at its end when it has none", async () => {
  const { placeDrafts } = await jiti.import("./pages.tsx");
  const slot = (k, i) => h("i", { "data-k": k }, i);
  const drawn = h("b", null, "drafted");
  const page = ({ slot: s, tail }) => renderToStaticMarkup(h("main", null, s("faq", 1), s("cta", 2), tail));
  // With a closing band: the sections stand just before it, and every other section is untouched.
  assert.equal(page(placeDrafts(drawn, true, slot)), '<main><i data-k="faq">1</i><b>drafted</b><i data-k="cta">2</i></main>');
  // No band on this website: after the page.
  assert.equal(renderToStaticMarkup(h("main", null, slot("faq", 1), placeDrafts(drawn, false, slot).tail)), '<main><i data-k="faq">1</i><b>drafted</b></main>');
  // No sections placed here (every page today): the very same slot function, nothing added.
  const none = placeDrafts(null, true, slot);
  assert.equal(none.slot, slot);
  assert.equal(none.tail, null);
  // Every page template that can end with the closing band asks for it through `slot("cta", …)` — that is where the drafts go in.
  for (const file of ["./page-more.tsx", "./pages.tsx"]) {
    const t = readFileSync(new URL(file, import.meta.url), "utf8");
    assert.ok((t.match(/has\("cta"\) && slot\("cta"/g) ?? []).length >= 2, `${file}: the templates end with slot("cta")`);
  }
});
