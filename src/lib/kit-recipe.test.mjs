// Run: node --test src/lib/kit-recipe.test.mjs
// Phase 7: a drafted section is DATA. Whatever the AI (or anyone) hands in is either a safe recipe or refused, and a recipe draws only
// what the shop's own card has.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const k = await jiti.import("./kit-recipe.ts");

const good = () => JSON.parse(JSON.stringify(k.EXAMPLE_RECIPES[0]));
const refused = (input, re) => {
  const r = k.validateRecipe(input);
  assert.equal(r.ok, false, `should be refused: ${JSON.stringify(input).slice(0, 120)}`);
  assert.match(r.errors.join(" | "), re);
};

const content = (over = {}) => ({
  name: "TEST Sharma Sweets", hm: { headline: "Fresh every morning", sub: "Sweets and namkeen made in our own kitchen", photo: { src: "/cover.jpg" } },
  facts: [{ value: "1987", label: "Since" }, { value: "4.8★", label: "Rating" }, { value: "60+", label: "Sweets" }],
  highlights: ["Pure desi ghee", "Made fresh daily", "Home delivery"],
  about: { title: "Our story", paras: ["Three generations in one kitchen."], image: "/about.jpg" },
  offerings: { title: "Our sweets", items: [
    { name: "Kaju Katli", desc: "Thin, soft, silver leaf", price: "₹980 / kg", images: ["/kaju.jpg"], no: 1 },
    { name: "Motichoor Laddu", price: "₹520 / kg", images: [], no: 2 },
    { name: "Samosa", images: ["/samosa.jpg"], no: 4 },
  ] },
  steps: [{ name: "Order", desc: "On WhatsApp" }, { name: "Pick up", desc: "" }],
  gallery: [{ url: "/g1.jpg", label: "The counter" }, { url: "/g2.jpg", label: "" }, { url: "/about.jpg", label: "" }],
  reviews: { items: [{ name: "Asha", text: "Best laddu in town", rating: 5 }, { name: "", text: "Sample review", rating: 5, sample: true }, { name: "Ravi", text: "Always fresh", rating: 4 }] },
  faq: [{ q: "Do you deliver?", a: "Yes, within the city." }, { q: "Bulk orders?", a: "Two days' notice." }],
  visit: { address: "Main Bazaar", mapUrl: "https://maps.example/x", hours: [{ day: "Mon–Sat", time: "8am–9pm" }, { day: "Sun", time: "8am–2pm" }] },
  ...over,
});
const draw = (recipe, c = content(), o = {}) => k.drawRecipe(recipe, c, { n: 1, hi: false, can: { whatsapp: true, call: true, map: true }, ...o });

test("the examples are valid and come back unchanged", () => {
  for (const ex of k.EXAMPLE_RECIPES) {
    const r = k.validateRecipe(ex);
    assert.equal(r.ok, true, r.errors?.join("; "));
    assert.deepEqual(r.recipe, ex);
    assert.deepEqual(r.notes, []);
  }
});

test("refused: not a recipe, wrong version, too long", () => {
  refused(null, /not a recipe/); refused("<div>", /not a recipe/); refused([], /not a recipe/);
  refused({ ...good(), v: 2 }, /version/);
  refused({ ...good(), junk: "x".repeat(4000) }, /too long/);
  refused({ ...good(), parts: "all" }, /parts/);
  refused({ ...good(), parts: [good().parts[0]] }, /parts: 2 to 6/);
  refused({ ...good(), parts: Array.from({ length: 7 }, () => ({ p: "facts" })) }, /parts: 2 to 6/);
});

test("refused: an unknown primitive, slot, field or action", () => {
  const withPart = (part) => ({ ...good(), parts: [...good().parts.slice(0, 3), part] });
  refused(withPart({ p: "html", code: "<script>alert(1)</script>" }), /unknown primitive "html"/);
  refused(withPart({ p: "script" }), /unknown primitive/);
  refused(withPart({ p: "list", from: "card.botKnowledge" }), /unknown slot "card.botKnowledge"/);
  refused(withPart({ p: "list", from: "constructor" }), /unknown slot/);
  refused(withPart({ p: "list", from: "item", fields: ["name", "mrp"] }), /unknown slot "item.mrp"/);
  refused(withPart({ p: "photo", from: "https://evil.example/x.png" }), /unknown slot/);
  refused({ ...good(), parts: [{ p: "heading", from: "contact.phone", size: "m" }, { p: "facts" }] }, /unknown slot "contact.phone"/);
  refused({ ...good(), parts: [{ p: "facts" }, { p: "buttons", actions: ["whatsapp", "pay"] }] }, /unknown action "pay"/);
  refused({ ...good(), kin: "hero" }, /kin/);
});

test("refused: words that are too long, carry a number, a link, markup or a claim", () => {
  const h = (words) => ({ ...good(), parts: [{ p: "heading", words, size: "m" }, { p: "facts" }] });
  refused(h({ en: "x".repeat(61) }), /too long/);
  refused(h({ en: "Save 20 today" }), /has a number/);
  refused(h({ en: "Our story", hi: "२० साल का भरोसा" }), /words\.hi: has a number/);
  refused(h({ en: "Call us at shop@example.com" }), /link, an address or a price/);
  refused(h({ en: "Only ₹ for you" }), /price/);
  refused(h({ en: "<b>Hello</b>" }), /code or markup/);
  refused(h({ en: "Hello {{name}}" }), /code or markup/);
  refused(h({ en: "The best sweets in town" }), /claim/);
  refused(h({ en: "Quality guaranteed" }), /claim/);
  refused(h({ hi: "सिर्फ़ हिंदी" }), /English words are missing/);
  refused(h(undefined), /needs words or a slot/);
  refused({ ...good(), name: { en: "A name that is far too long to be the name of one section" } }, /name\.en: too long/);
});

test("refused: no slot — nothing reads the shop's own data", () => {
  refused({ ...good(), parts: [{ p: "heading", words: { en: "Hello" }, size: "m" }, { p: "lede", words: { en: "We are open" } }, { p: "buttons", actions: ["call"] }] }, /no slot/);
});

test("refused: too many of one primitive", () => {
  refused({ ...good(), parts: [{ p: "facts" }, { p: "facts" }] }, /more than 1 facts/);
  refused({ ...good(), parts: [{ p: "list", from: "faq" }, { p: "list", from: "item" }, { p: "list", from: "step" }] }, /more than 2 list/);
});

test("repaired with a note: style tokens, counts, unknown keys — never refused for style", () => {
  const r = k.validateRecipe({
    id: "Brands We Stock!", name: "Brands we stock", kin: "services", tone: "neon", layout: "zigzag", align: "justify", onclick: "x()", style: "color:red",
    parts: [{ p: "list", from: "item", show: "carousel", cols: 9, max: 500, className: "x" }, { p: "photo", from: "gallery.photo", pick: -3, ratio: "21/9" }, { p: "heading", from: "services.title", words: { en: "ignored" }, size: "xxl" }],
  });
  assert.equal(r.ok, true, r.errors?.join("; "));
  assert.deepEqual(r.recipe, {
    v: 1, id: "brands-we-stock", name: { en: "Brands we stock" }, kin: "services", tone: "paper", layout: "stack", align: "start",
    parts: [{ p: "list", from: "item", fields: ["name", "line", "price", "photo"], show: "rows", cols: 3, max: 8 }, { p: "photo", from: "gallery.photo", pick: 1, ratio: "1/1" }, { p: "heading", from: "services.title", size: "m" }],
  });
  assert.ok(r.notes.length >= 6);
  assert.equal(JSON.stringify(r.recipe).includes("onclick"), false);
  assert.equal(JSON.stringify(r.recipe).includes("className"), false);
});

test("a valid recipe validates to itself (safe to run on every draw)", () => {
  const once = k.validateRecipe({ id: "x-y-z", name: "N", kin: "faq", parts: [{ p: "facts" }, { p: "list", from: "faq", fields: ["a", "q"] }] }).recipe;
  assert.deepEqual(k.validateRecipe(once).recipe, once);
  assert.deepEqual(once.parts[1].fields, ["q", "a"], "fields come back in the source's own order");
  assert.equal(k.safeRecipe({ p: "nope" }), null);
});

test("every slot a recipe draws is in the vocabulary", () => {
  const all = { v: 1, id: "all-lists", name: { en: "All" }, kin: "about", tone: "paper", layout: "stack", align: "start", parts: [] };
  const slots = new Set();
  for (const from of Object.keys(k.LIST_SOURCES)) {
    const d = draw({ ...all, parts: [{ p: "heading", words: { en: "T" }, size: "m" }, { p: "lede", words: { en: "L" } }, { p: "list", from, fields: [...k.LIST_SOURCES[from]], show: "rows", cols: 1, max: 8 }, { p: "facts", max: 4 }] });
    for (const p of d.parts) {
      if (p.p === "heading" || p.p === "lede") slots.add(p.line.slot);
      if (p.p === "facts") p.rows.forEach((r) => slots.add(r.slot));
      if (p.p === "list") { if (p.slot) slots.add(p.slot); p.rows.forEach((r) => [r.title, r.text, r.meta, r.photo].forEach((x) => x && slots.add(x.slot))); }
    }
  }
  for (const from of k.PHOTO_SOURCES) slots.add(draw({ ...all, parts: [{ p: "heading", from: "about.title", size: "m" }, { p: "photo", from, pick: 2, ratio: "1/1" }] }).parts[1].slot);
  for (const t of k.TEXT_SOURCES) slots.add(t);
  slots.delete("");
  assert.ok(slots.size > 20);
  for (const s of slots) assert.ok(k.slotKnown(s), `slot "${s}" is not in site-slots.ts`);
});

test("drawRecipe: the shop's own data, numbered as the data is", () => {
  const d = draw(k.EXAMPLE_RECIPES[0]);
  assert.equal(d.layout, "split");
  assert.deepEqual(d.side, { p: "photo", src: "/about.jpg", slot: "about.photo", alt: "TEST Sharma Sweets", ratio: "4/5" });
  assert.deepEqual(d.parts.map((p) => p.p), ["heading", "list", "buttons"]);
  assert.deepEqual(d.parts[0].line, { text: "What you can count on", slot: "draft.1.title", own: false });
  assert.deepEqual(d.parts[1].rows.map((r) => r.title), [{ text: "Pure desi ghee", slot: "about.1.point", own: true }, { text: "Made fresh daily", slot: "about.2.point", own: true }, { text: "Home delivery", slot: "about.3.point", own: true }]);
  // A product keeps its own number (Offering.no), not its place in this list.
  const items = draw({ ...good(), parts: [{ p: "facts", max: 4 }, { p: "list", from: "item", fields: ["name", "price", "photo"], show: "cards", cols: 3, max: 8 }] }).parts[1].rows;
  assert.equal(items[2].title.slot, "item.4.name");
  assert.equal(items[1].photo, undefined, "no photo, none drawn");
  assert.equal(items[2].meta, undefined, "no price, none drawn — never made up");
  assert.equal(draw(k.EXAMPLE_RECIPES[0], content(), { hi: true, n: 2 }).parts[0].line.text, "जिस पर आप भरोसा कर सकते हैं");
  assert.equal(draw(k.EXAMPLE_RECIPES[0], content(), { hi: true, n: 2 }).parts[0].line.slot, "draft.2.title");
});

test("drawRecipe: a primitive with nothing to show is left out", () => {
  const r = { ...good(), parts: [{ p: "heading", from: "about.title", size: "m" }, { p: "photo", from: "about.photo", pick: 1, ratio: "1/1" }, { p: "list", from: "step", fields: ["name", "text"], show: "rows", cols: 1, max: 8 }, { p: "facts", max: 4 }, { p: "buttons", actions: ["whatsapp", "map"] }] };
  const d = draw(r, content({ about: undefined, steps: [{ name: "Only one", desc: "" }], facts: [{ value: "1987", label: "Since" }, { value: "4.8", label: "Rating" }] }), { can: { map: true } });
  assert.deepEqual(d.parts.map((p) => p.p), ["facts", "buttons"]);
  assert.deepEqual(d.parts[1].actions, ["map"], "a button needs something behind it");
  assert.equal(d.layout, "stack", "no photo: split falls back to a stack");
});

test("drawRecipe: a sample review is never shown; one photo is drawn once", () => {
  const rev = draw({ ...good(), parts: [{ p: "facts", max: 4 }, { p: "list", from: "review", fields: ["text", "name"], show: "cards", cols: 2, max: 8 }] }).parts[1].rows;
  assert.deepEqual(rev.map((r) => r.text.slot), ["review.1.text", "review.3.text"]);
  const d = draw({ ...good(), layout: "stack", parts: [{ p: "photo", from: "about.photo", pick: 1, ratio: "1/1" }, { p: "photo", from: "gallery.photo", pick: 3, ratio: "1/1" }, { p: "list", from: "gallery", fields: ["photo", "caption"], show: "cards", cols: 3, max: 8 }] });
  assert.deepEqual(d.parts.map((p) => p.p), ["photo", "list"], "the gallery's third photo is the About photo: not drawn twice");
  assert.deepEqual(d.parts[1].rows.map((r) => r.photo.src), ["/g1.jpg", "/g2.jpg"]);
});

test("drawRecipe: too thin → null", () => {
  const empty = content({ facts: [], highlights: [], about: undefined, offerings: undefined, steps: [], gallery: [], reviews: { items: [] }, faq: [], visit: undefined, hm: { headline: "", sub: "" } });
  for (const ex of k.EXAMPLE_RECIPES) assert.equal(draw(ex, empty), null);
  // A heading and buttons alone are not a section.
  assert.equal(draw(k.EXAMPLE_RECIPES[0], content({ highlights: ["One point"], about: undefined })), null);
  // A photo with no words beside it is not a section either; with words it is.
  const photoOnly = { ...good(), parts: [{ p: "photo", from: "hero.photo", pick: 1, ratio: "16/9" }, { p: "list", from: "step", fields: ["name"], show: "rows", cols: 1, max: 8 }] };
  assert.equal(draw(photoOnly, content({ steps: [] })), null);
  assert.ok(draw({ ...photoOnly, parts: [photoOnly.parts[0], { p: "lede", from: "hero.sub" }] }));
});

test("the prompt names the whole vocabulary and the shop's need", () => {
  const p = k.draftPrompt({ need: "a strip of\n the brands we stock", group: "shop", groupAbout: "range, price", trade: "Mobile shop", has: k.contentHas(content()) });
  for (const w of [...k.PRIMITIVES, ...Object.keys(k.LIST_SOURCES), ...k.PHOTO_SOURCES, ...k.ACTIONS, ...k.KIN]) assert.ok(p.system.includes(w), `system prompt lacks "${w}"`);
  assert.match(p.system, /never write a number/i);
  assert.match(p.user, /a strip of the brands we stock/);
  assert.match(p.user, /item ×3/);
  assert.match(p.user, /review ×2/, "the sample review is not counted");
  assert.match(p.user, /about\.photo/);
});

test("cleanDraftOutput: fenced or wrapped JSON becomes a recipe; anything else is refused", () => {
  const json = JSON.stringify(k.EXAMPLE_RECIPES[1]);
  assert.deepEqual(k.cleanDraftOutput("```json\n" + json + "\n```").recipe, k.EXAMPLE_RECIPES[1]);
  assert.deepEqual(k.cleanDraftOutput(`Here is the recipe: {"recipe": ${json}} hope it helps`).recipe, k.EXAMPLE_RECIPES[1]);
  assert.deepEqual(k.cleanDraftOutput(k.EXAMPLE_RECIPES[1]).recipe, k.EXAMPLE_RECIPES[1]);
  assert.equal(k.cleanDraftOutput("Sorry, I cannot.").ok, false);
  assert.equal(k.cleanDraftOutput("{ not json }").ok, false);
  assert.equal(k.cleanDraftOutput('{"id":"x","parts":[{"p":"iframe","src":"https://x"}]}').ok, false);
  assert.equal(k.cleanDraftOutput(undefined).ok, false);
});

/* ---- round 3: a recipe may say which page it belongs on ---- */

test("place: home is the default and is never stored; an inner page is kept; an unknown page is repaired to home", () => {
  // A recipe from before round 3 (no `place`) is exactly what it was.
  assert.deepEqual(k.validateRecipe(good()).recipe, k.EXAMPLE_RECIPES[0]);
  assert.equal("place" in k.validateRecipe({ ...good(), place: "home" }).recipe, false);
  for (const place of k.PLACES.filter((p) => p !== "home")) assert.equal(k.validateRecipe({ ...good(), place }).recipe.place, place);
  const odd = k.validateRecipe({ ...good(), place: "checkout" });
  assert.ok(odd.ok);
  assert.equal("place" in odd.recipe, false);
  assert.match(odd.notes.join(" | "), /place/);
  // Not a text at all: still only a style repair, never a broken recipe.
  assert.equal(k.validateRecipe({ ...good(), place: { x: 1 } }).ok, true);
});

test("placeOf / standsOn: a stored draft's page, and home when the website has no such page", () => {
  const faq = k.validateRecipe({ ...good(), place: "faq" }).recipe;
  assert.equal(k.placeOf(faq), "faq");
  assert.equal(k.placeOf({ recipe: faq, draft: "x" }), "faq");
  assert.equal(k.placeOf(k.EXAMPLE_RECIPES[0]), "home");
  for (const junk of [null, 7, "faq", { recipe: null }, { place: "nowhere" }]) assert.equal(k.placeOf(junk), "home");
  assert.equal(k.standsOn("faq", new Set(["home", "faq"])), "faq");
  assert.equal(k.standsOn("faq", new Set(["home", "contact"])), "home");
  assert.equal(k.standsOn("faq", null), "home");
  assert.equal(k.standsOn("home", new Set(["home"])), "home");
});

test("draftsOnPage: each page draws the sections placed on it, and every section keeps its number in the whole list", () => {
  const at = (place) => ({ recipe: k.validateRecipe({ ...good(), id: `on-${place}`, place }).recipe });
  const drafts = [at("faq"), { recipe: k.EXAMPLE_RECIPES[0] }, at("gallery")];
  const roles = new Set(["home", "catalogue", "faq", "contact"]);
  const ns = (page, r = roles) => k.draftsOnPage(drafts, page, r).map((x) => x.n);
  assert.deepEqual(ns("faq"), [1]);
  // No gallery page on this website: that section falls back to the home page. Numbers are places in site.drafts, not on the page.
  assert.deepEqual(ns("home"), [2, 3]);
  assert.deepEqual(ns("gallery"), []);
  assert.deepEqual(ns("contact"), []);
  assert.deepEqual(ns(""), [], "an item page, or a second page of a role, draws none");
  // A website that draws drafts on home only (the basic site): everything is on home, as before round 3.
  assert.deepEqual(ns("home", null), [1, 2, 3]);
  // Stored drafts with no `place` stay on home whatever pages the website has.
  assert.deepEqual(k.draftsOnPage(k.EXAMPLE_RECIPES, "home", new Set(k.PLACES)).map((x) => x.n), [1, 2]);
  assert.equal(k.draftsOnPage(drafts, "faq", roles)[0].d, drafts[0]);
});

test("cleanAt / atOf: a page slug and a section id are kept, anything else is no `at`", () => {
  assert.deepEqual(k.cleanAt({ page: "Look_1", after: "0f8fad5b-d9cb-469f-a165-70867728950e" }), { page: "Look_1", after: "0f8fad5b-d9cb-469f-a165-70867728950e" });
  assert.deepEqual(k.cleanAt({ page: "home" }), { page: "home" });
  assert.deepEqual(k.cleanAt({ page: "सेवाएँ" }), { page: "सेवाएँ" }, "a page slug in Hindi");
  assert.deepEqual(k.cleanAt({ page: "about", after: "<b>x</b>" }), { page: "about" }, "a bad `after` alone is dropped");
  for (const junk of [null, "home", 7, {}, { page: "" }, { page: "a b" }, { page: "x".repeat(81) }, { page: "-x" }, { page: "<script>" }, { page: ["home"] }]) assert.equal(k.cleanAt(junk), null);
  const r = k.EXAMPLE_RECIPES[0];
  assert.deepEqual(k.atOf({ recipe: r, at: { page: "faq", after: "b1", extra: 1 } }), { page: "faq", after: "b1" });
  assert.equal(k.atOf({ recipe: r }), null, "a draft from before 16 Dec 2026");
  assert.equal(k.atOf(r), null, "a bare recipe has none");
});

test("draftsOnPage with `at`: the page with that slug; home when the website has no such page; old drafts by place as before", () => {
  const r = (id, place) => k.validateRecipe({ ...good(), id, ...(place ? { place } : {}) }).recipe;
  const drafts = [
    { recipe: r("on-look", "faq"), at: { page: "look-1" } },   // added on a custom page: its place (faq) is not read
    { recipe: r("old-faq", "faq") },                           // before 16 Dec 2026: by its place
    { recipe: r("gone"), at: { page: "deleted-page" } },       // its page is gone: home
    { recipe: r("on-home"), at: { page: "home", after: "b2" } },
  ];
  const roles = new Set(["home", "faq"]);
  const slugs = new Set(["home", "look-1", "questions"]);
  const ns = (page, slug, s = slugs) => k.draftsOnPage(drafts, page, roles, { slug, slugs: s }).map((x) => x.n);
  assert.deepEqual(ns("home", "home"), [3, 4]);
  assert.deepEqual(ns("", "look-1"), [1], "a custom page (no role) draws the one added on it");
  assert.deepEqual(ns("faq", "questions"), [2]);
  assert.deepEqual(ns("", "deleted-page"), []);
  // The bridal store (no slugs: home only): every section with an `at` stands on home.
  assert.deepEqual(ns("home", "home", null), [1, 3, 4]);
  // Without `here` (older callers) an `at` means home.
  assert.deepEqual(k.draftsOnPage(drafts, "home", roles).map((x) => x.n), [1, 3, 4]);
});

test("draftSpots: after its section when that section is drawn, else the old place; never twice, order kept", () => {
  const r = k.EXAMPLE_RECIPES[0];
  const on = [
    { d: { recipe: r, at: { page: "home", after: "b1" } }, n: 1 },
    { d: { recipe: r, at: { page: "home", after: "gone" } }, n: 2 },   // its section was deleted or hidden
    { d: { recipe: r }, n: 3 },                                         // no `at`
    { d: { recipe: r, at: { page: "home" } }, n: 4 },                   // no `after`: the page's end
    { d: { recipe: r, at: { page: "home", after: "b1" } }, n: 5 },
  ];
  const s = k.draftSpots(on, new Set(["b1", "b2"]));
  assert.deepEqual([...s.after.keys()], ["b1"]);
  assert.deepEqual(s.after.get("b1").map((x) => x.n), [1, 5]);
  assert.deepEqual(s.rest.map((x) => x.n), [2, 3, 4]);
  // A page with none of its sections drawn here (a whole-page design's home): all in the old place.
  const none = k.draftSpots(on, new Set());
  assert.equal(none.after.size, 0);
  assert.deepEqual(none.rest.map((x) => x.n), [1, 2, 3, 4, 5]);
});

test("the prompt names the pages a section may stand on, and the page that was asked for", () => {
  const p = k.draftPrompt({ need: "questions people ask before they visit", group: "clinic", place: "faq" });
  for (const w of k.PLACES) assert.ok(p.system.includes(`"${w}"`) || p.system.includes(w), `system prompt lacks "${w}"`);
  assert.match(p.system, /"place"/);
  assert.match(p.user, /set "place" to "faq"/);
  assert.doesNotMatch(k.draftPrompt({ need: "questions people ask" }).user, /"place"/);
  assert.doesNotMatch(k.draftPrompt({ need: "questions people ask", place: "<script>" }).user, /script/);
  // What the model answers with a place goes through the same door.
  assert.equal(k.cleanDraftOutput(JSON.stringify({ ...good(), place: "about" })).recipe.place, "about");
});
