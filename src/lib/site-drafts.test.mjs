// Run: node --test src/lib/site-drafts.test.mjs
// Phase 7 round 2 (docs/kit-grows.md): the drafted sections one card carries — the save's cleaner, the on-page bar's rows and moves,
// adding / dropping, typing a recipe's own words, and what "More sections" offers (lib/site-drafts.ts, lib/kit-sections-client.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const { EXAMPLE_RECIPES, validateRecipe } = await jiti.import("./kit-recipe.ts");
const { SAMPLE_SHOP } = await jiti.import("./kit-draft-sample.ts");
const D = await jiti.import("./site-drafts.ts");
const K = await jiti.import("./kit-sections-client.ts");
const { textSlotTarget } = await jiti.import("./slot-target.ts");

const [A, B] = EXAMPLE_RECIPES;
const third = { ...A, id: "third-one", name: { en: "Third one" } };
const fourth = { ...A, id: "fourth-one", name: { en: "Fourth one" } };
const ROW = "0f8fad5b-d9cb-469f-a165-70867728950e";
const clone = (x) => JSON.parse(JSON.stringify(x));
const cardWith = (drafts) => ({ id: "c", username: "t", name: "T", company: "TEST Shop", links: [], pages: [], site: { enabled: true, ...(drafts ? { drafts } : {}) } });

test("cleanDrafts: only recipes that pass, one of each id, at most three, the row id only when it is one", () => {
  assert.deepEqual(D.cleanDrafts(undefined), []);
  assert.deepEqual(D.cleanDrafts({ recipe: A }), []);
  const out = D.cleanDrafts([
    { recipe: A, draft: ROW, extra: "<script>" },          // kept, the unknown key dropped
    B,                                                      // a bare recipe is taken too
    { recipe: { ...A, id: "bad-words", parts: [{ p: "heading", words: { en: "Best in town since 1990" } }, { p: "facts", max: 4 }] } }, // refused: number + claim
    { recipe: { ...A, id: "has-code", parts: [...A.parts.slice(0, 3), { p: "html", code: "<b>x</b>" }] } },                          // refused: unknown primitive
    "nonsense", null, 7,
    { recipe: A },                                          // the same id again: dropped
    { recipe: third, draft: "not-a-row" },
    { recipe: fourth },                                     // a fourth: over the limit
  ]);
  assert.deepEqual(out.map((d) => d.recipe.id), [A.id, B.id, "third-one"]);
  assert.deepEqual(Object.keys(out[0]).sort(), ["draft", "recipe"]);
  assert.equal(out[0].draft, ROW);
  assert.equal("draft" in out[2], false);
  for (const d of out) assert.equal(validateRecipe(d.recipe).ok, true);
  // What is stored is the validator's own output, never the browser's object.
  const dirty = D.cleanDrafts([{ recipe: { ...A, onclick: "x()", tone: "neon" } }])[0].recipe;
  assert.equal("onclick" in dirty, false);
  assert.equal(dirty.tone, "paper");
});

test("cleanDrafts / addDraft / draftsForSave keep a valid `at` (the page it was added on), drop an invalid one", () => {
  const out = D.cleanDrafts([
    { recipe: A, at: { page: "look-1", after: "blk-2", x: 1 } },
    { recipe: B, at: { page: "<script>", after: "blk-2" } },   // not a page slug: no `at`, it stands as before
    { recipe: third, at: { page: "about", after: "a b" } },    // a bad `after` alone is dropped
  ]);
  assert.deepEqual(out.map((d) => d.at), [{ page: "look-1", after: "blk-2" }, undefined, { page: "about" }]);
  assert.equal("at" in out[1], false);
  const added = D.addDraft([{ recipe: A }], B, ROW, { page: "home", after: "b1" });
  assert.deepEqual(added[1], { recipe: B, draft: ROW, at: { page: "home", after: "b1" } });
  assert.equal("at" in D.addDraft([], B, undefined, { page: "" })[0], false);
  assert.equal("at" in D.addDraft([], B)[0], false, "no `at` given: as before");
  assert.deepEqual(D.draftsForSave(added, [{ recipe: A }], true)[1].at, { page: "home", after: "b1" });
  assert.deepEqual(D.draftsForSave([{ recipe: A, at: { page: "faq" } }], [{ recipe: A }], false)[0].at, { page: "faq" }, "moving one to a page is not adding");
});

test("draftNsOn + the bar on each page: a page lists its own drafted sections, ↑ ↓ among them only", () => {
  const list = [{ recipe: A, at: { page: "look-1" } }, { recipe: B }, { recipe: third, at: { page: "gone" } }, { recipe: fourth, at: { page: "look-1" } }];
  const slugs = new Set(["home", "look-1"]);
  assert.deepEqual(D.draftNsOn(list, "home", "home", slugs), [2, 3], "old ones and a gone page's on home");
  const look = D.draftNsOn(list.slice(0, 3).concat([{ recipe: { nope: 1 } }]), "look-1", "home", slugs);
  assert.deepEqual(look, [1]);
  const ns = [1, 3];
  const rows = D.draftBarRows([{ recipe: A }, { recipe: B }, { recipe: third }], false, ns);
  assert.deepEqual(rows.map((r) => [r.id, r.up, r.down]), [["draft:1", false, true], ["draft:3", true, false]]);
  const ids = (l) => l.map((d) => d.recipe.id);
  assert.deepEqual(ids(D.draftAct([{ recipe: A }, { recipe: B }, { recipe: third }], 1, "down", ns)), ["third-one", B.id, A.id], "swaps with the next one of this page");
  assert.equal(D.draftAct([{ recipe: A }, { recipe: B }, { recipe: third }], 3, "down", ns), null);
  assert.equal(D.draftAct([{ recipe: A }, { recipe: B }, { recipe: third }], 2, "up", ns), null, "not one of this page");
});

test("draftsForSave: with every switch off a save can remove, move and retype — never add", () => {
  const prev = [{ recipe: A }, { recipe: B }];
  assert.deepEqual(D.draftsForSave([{ recipe: B }, { recipe: A }, { recipe: third }], prev, false).map((d) => d.recipe.id), [B.id, A.id]);
  assert.deepEqual(D.draftsForSave([{ recipe: third }], undefined, false), []);
  assert.deepEqual(D.draftsForSave([], prev, false), []);
  assert.deepEqual(D.draftsForSave([{ recipe: B }, { recipe: third }], prev, true).map((d) => d.recipe.id), [B.id, "third-one"]);
  const retyped = clone(A); retyped.parts[1].words.en = "What we stand for";
  assert.equal(D.draftsForSave([{ recipe: retyped }], prev, false)[0].recipe.parts[1].words.en, "What we stand for");
});

test("draftBarRows: one row per drafted section, ↑ ↓ among them, a New tag, never looks", () => {
  assert.deepEqual(D.draftBarRows(undefined), []);
  const rows = D.draftBarRows([{ recipe: A }, { recipe: B }, { recipe: third }, { recipe: fourth }], false);
  assert.deepEqual(rows.map((r) => [r.id, r.up, r.down, r.hide, r.tag]), [["draft:1", false, true, true, "New"], ["draft:2", true, true, true, "New"], ["draft:3", true, false, true, "New"]]);
  assert.equal(rows.some((r) => "looks" in r), false);
  assert.equal(D.draftBarRows([{ recipe: A }], true)[0].label, A.name.hi);
  assert.equal(D.draftBarRows([{ recipe: A }], true)[0].tag, "नया");
  // An entry that does not pass draws nothing, so it gets no bar; the others keep the renderer's numbers.
  assert.deepEqual(D.draftBarRows([{ recipe: { nope: 1 } }, { recipe: B }]).map((r) => r.id), ["draft:2"]);
});

test("draftAct: move among the drafted sections, hide takes it out, the edges and unknown taps change nothing", () => {
  const list = [{ recipe: A }, { recipe: B }, { recipe: third }];
  const ids = (l) => l.map((d) => d.recipe.id);
  assert.deepEqual(ids(D.draftAct(list, 1, "down")), [B.id, A.id, "third-one"]);
  assert.deepEqual(ids(D.draftAct(list, 3, "up")), [A.id, "third-one", B.id]);
  assert.deepEqual(ids(D.draftAct(list, 2, "hide")), [A.id, "third-one"]);
  assert.deepEqual(D.draftAct([{ recipe: A }], 1, "hide"), []);
  assert.equal(D.draftAct(list, 1, "up"), null);
  assert.equal(D.draftAct(list, 3, "down"), null);
  assert.equal(D.draftAct(list, 4, "hide"), null);
  assert.equal(D.draftAct(list, 0, "hide"), null);
  assert.equal(D.draftAct(list, NaN, "hide"), null);
  assert.equal(D.draftAct(list, 1, "look+"), null);
  assert.equal(D.draftAct(list, 1, "show"), null);
  assert.equal(D.draftAct(undefined, 1, "hide"), null);
  assert.deepEqual(ids(list), [A.id, B.id, "third-one"]); // the list given is not changed
});

test("addDraft / dropDraft: at the end, once, three at most, only a recipe that passes", () => {
  assert.deepEqual(D.addDraft(undefined, A).map((d) => d.recipe.id), [A.id]);
  assert.equal(D.addDraft([{ recipe: A }], B, ROW)[1].draft, ROW);
  assert.equal("draft" in D.addDraft([], B, "x")[0], false);
  assert.equal(D.addDraft([{ recipe: A }], A), null);
  assert.equal(D.addProblem([{ recipe: A }], A), "there");
  assert.equal(D.addDraft([{ recipe: A }, { recipe: B }, { recipe: third }], fourth), null);
  assert.equal(D.addProblem([{ recipe: A }, { recipe: B }, { recipe: third }], fourth), "full");
  assert.equal(D.addProblem([], { ...A, parts: [] }), "invalid");
  assert.equal(D.addDraft([], "<script>"), null);
  assert.deepEqual(D.dropDraft([{ recipe: A }, { recipe: B }], A.id).map((d) => d.recipe.id), [B.id]);
  assert.deepEqual(D.dropDraft(undefined, A.id), []);
});

test("draftsPatch: nothing is sent when the drafted sections are as saved — a card with none sends nothing", () => {
  assert.deepEqual(D.draftsPatch(undefined, undefined), {});
  assert.deepEqual(D.draftsPatch([], undefined), {});
  assert.deepEqual(D.draftsPatch([{ recipe: A }], [{ recipe: clone(A) }]), {});
  assert.deepEqual(D.draftsPatch([{ recipe: A }], undefined), { drafts: [{ recipe: A }] });
  assert.deepEqual(D.draftsPatch(undefined, [{ recipe: A }]), { drafts: [] });
  assert.deepEqual(D.draftsPatch([{ recipe: B }, { recipe: A }], [{ recipe: A }, { recipe: B }]).drafts.length, 2);
  assert.deepEqual(D.draftsPatch(undefined, undefined, true), { drafts: [] });
});

test("typing on a drafted section: draft.<n>.title writes the recipe's words in the language on show", () => {
  const c = cardWith([{ recipe: B, draft: ROW }, { recipe: A }]);
  const en = textSlotTarget(c, "draft.2.title");
  assert.equal(en.value, "What you can count on");
  const out = en.write(c, "  Why   families come back  ");
  assert.equal(out.site.drafts[1].recipe.parts[1].words.en, "Why families come back");
  assert.equal(out.site.drafts[1].recipe.parts[1].words.hi, A.parts[1].words.hi);          // the other language stays
  assert.equal(c.site.drafts[1].recipe.parts[1].words.en, "What you can count on");        // the card given is not changed
  assert.deepEqual(out.site.drafts[0], c.site.drafts[0]);                                  // the other section, and its row id, untouched
  assert.equal(validateRecipe(out.site.drafts[1].recipe).ok, true);

  const hi = textSlotTarget(c, "draft.1.title", undefined, undefined, { hi: true });
  assert.equal(hi.value, "आने से पहले");
  const outHi = hi.write(c, "मिलने से पहले");
  assert.deepEqual(outHi.site.drafts[0].recipe.parts[0].words, { en: "Before you visit", hi: "मिलने से पहले" });
  assert.equal(outHi.site.drafts[0].draft, ROW);
  // Hindi emptied: the line falls back to the English one. English emptied: nothing changes.
  assert.deepEqual(hi.write(c, "  ").site.drafts[0].recipe.parts[0].words, { en: "Before you visit" });
  assert.equal(textSlotTarget(c, "draft.1.title").write(c, ""), c);
});

test("typing on a drafted section keeps the recipe's rules: the limit, and no number, price, link, markup or claim", () => {
  const c = cardWith([{ recipe: A }]);
  const t = textSlotTarget(c, "draft.1.title");
  assert.equal(Array.from(t.write(c, "x".repeat(200)).site.drafts[0].recipe.parts[1].words.en).length, 60);
  for (const bad of ["Open since 1987", "Only ₹99 today", "See www.shop.in", "<b>Hello</b>", "The best in town", "१० साल से"]) assert.equal(t.write(c, bad), c, bad);
});

test("typing on a drafted section: only its own words — a lede it lacks, a `from` part, a missing section and other slots are not touched", () => {
  const fromShop = { ...A, id: "from-shop", parts: [{ p: "heading", from: "about.title", size: "m" }, { p: "lede", words: { en: "A line of our own" } }, A.parts[2]] };
  const c = cardWith([{ recipe: A }, { recipe: fromShop }]);
  assert.equal(textSlotTarget(c, "draft.1.lede"), null);          // this recipe has no lede
  assert.equal(textSlotTarget(c, "draft.2.title"), null);         // its heading is the shop's About title: edited as about.title, as before
  assert.equal(textSlotTarget(c, "draft.2.lede").value, "A line of our own");
  assert.equal(Array.from(textSlotTarget(c, "draft.2.lede").write(c, "y ".repeat(200)).site.drafts[1].recipe.parts[1].words.en).length <= 160, true);
  assert.equal(textSlotTarget(c, "draft.3.title"), null);
  assert.equal(textSlotTarget(c, "draft.4.title"), null);
  assert.equal(textSlotTarget(c, "draft.1.name"), null);
  assert.equal(textSlotTarget(cardWith(), "draft.1.title"), null);
  assert.equal(textSlotTarget(cardWith([{ recipe: { junk: true } }]), "draft.1.title"), null);
  // A card with no drafts: the other slots answer exactly as before.
  const plain = { ...cardWith(), site: { enabled: true, hero: { headline: "Old", sub: "" } } };
  assert.equal(textSlotTarget(plain, "hero.title").value, "Old");
  assert.equal(textSlotTarget(plain, "hero.title", undefined, undefined, { hi: true }).write(plain, "New").site.hero.headline, "New");
});

test("cleanNeed and cardHas: what the AI box accepts, and the card's facts as counts only", () => {
  assert.equal(D.cleanNeed("  brands   we stock "), "brands we stock");
  assert.equal(D.cleanNeed("ab"), "");
  assert.equal(D.cleanNeed(undefined), "");
  assert.equal(D.cleanNeed({ need: "x" }), "");
  assert.equal(D.cleanNeed("x".repeat(900)).length, 300);
  const card = {
    ...cardWith(), coverUrl: "https://x.test/cover.jpg",
    pages: [
      { id: "h", slug: "home", label: "Home", blocks: [
        { id: "p", kind: "product", title: "Sweets", items: [{ name: "Kaju Katli SECRET", price: "₹980" }, { name: "Laddu" }, { name: " " }] },
        { id: "s", kind: "services", title: "How it works", items: [{ name: "1. Call" }, { name: "2. Visit" }] },
        { id: "f", kind: "faq", title: "Q", items: [{ q: "Open?", a: "Yes" }, { q: "No answer", a: "" }] },
        { id: "hl", kind: "highlights", title: "Why", items: ["Fresh", "Pure", "Fast"] },
        { id: "ab", kind: "about", title: "About", body: "Story", imageUrl: "https://x.test/a.jpg" },
      ] },
      { id: "x", slug: "old", label: "Old", hidden: true, blocks: [{ id: "g", kind: "gallery", title: "G", images: [{ url: "https://x.test/1.jpg" }, { url: "https://x.test/2.jpg" }] }] },
    ],
  };
  const has = D.cardHas(card);
  assert.deepEqual(has, ["item ×2", "step ×2", "point ×3", "about.photo", "hero.photo"]);  // one answered question is no list; a hidden page is not read
  assert.equal(/SECRET|980|Kaju/.test(has.join(" ")), false);
  assert.deepEqual(D.cardHas(cardWith()), []);
});

test("More sections: the server's answer is checked again, and only what draws on this card and is not there is offered", () => {
  const items = K.cleanKitItems({ ready: true, items: [
    { id: "x", name: { en: "Lies" }, kin: "faq", recipe: A, draft: ROW },
    { recipe: A },                                        // the same id again
    { recipe: { ...A, id: "evil", parts: [{ p: "script", src: "//x" }] } },
    "junk", null,
    { recipe: B },
  ] });
  assert.deepEqual(items.map((i) => [i.id, i.kin, i.name.en, i.row]), [[A.id, A.kin, A.name.en, ROW], [B.id, B.kin, B.name.en, undefined]]);
  for (const bad of [null, undefined, "x", [], { items: "no" }, { ready: false }]) assert.deepEqual(K.cleanKitItems(bad), []);

  assert.deepEqual(K.offerable(items, SAMPLE_SHOP, undefined).map((i) => i.id), [A.id, B.id]);
  assert.deepEqual(K.offerable(items, SAMPLE_SHOP, [{ recipe: A }]).map((i) => i.id), [B.id]);          // already on the page
  assert.deepEqual(K.offerable([...items, ...items], SAMPLE_SHOP, []).length, 2);                        // each id once
  // A shop with no "good to know" list and no About photo, no facts and no questions: neither example would draw, so neither is offered.
  const thin = { ...SAMPLE_SHOP, highlights: [], facts: [], faq: [], about: undefined };
  assert.deepEqual(K.offerable(items, thin, []), []);
  assert.equal(D.fitsContent(A, SAMPLE_SHOP), true);
  assert.equal(D.fitsContent(A, thin), false);
  assert.equal(D.fitsContent({ nope: 1 }, SAMPLE_SHOP), false);

  assert.deepEqual(K.exampleItems(false), []);
  assert.deepEqual(K.exampleItems(true).map((i) => i.id), EXAMPLE_RECIPES.map((r) => r.id));
  assert.deepEqual(K.exampleItems(), []);                                                               // the env switch is off by default
});

test("the kit's client fails soft: a missing route, an error or a thrown request is 'nothing to offer'", async () => {
  const calls = [];
  const answer = (ok, data, status = ok ? 200 : 404) => async (path, init) => { calls.push([path, init?.method ?? "GET", init?.json]); return { ok, status, data }; };
  const boom = async () => { throw new Error("offline"); };

  assert.deepEqual((await K.fetchKitSections(answer(true, { ready: true, items: [{ recipe: A }] }), "card 1")).map((i) => i.id), [A.id]);
  assert.equal(calls[0][0], "/api/site/kit-sections?cardId=card%201");
  assert.deepEqual(await K.fetchKitSections(answer(false, { error: "nope" }), "c"), []);
  assert.deepEqual(await K.fetchKitSections(answer(true, { ready: false, items: [] }), "c"), []);
  assert.deepEqual(await K.fetchKitSections(answer(true, "<html>404</html>"), "c"), []);
  assert.deepEqual(await K.fetchKitSections(boom, "c"), []);

  calls.length = 0;
  assert.equal(await K.tellKitSection(answer(true, {}), "c1", { add: A.id }), true);
  assert.deepEqual(calls[0], ["/api/site/kit-sections", "POST", { cardId: "c1", action: "add", draft: A.id }]);
  assert.deepEqual((await K.fetchKitSections(answer(true, { ready: true, open: true, fits: [{ draft: "x", recipe: A }] }), "c")).map((i) => i.id), [A.id]);
  assert.equal(await K.tellKitSection(boom, "c1", { remove: A.id }), false);

  assert.equal(await K.kitDraftOn(answer(true, { on: true })), true);
  assert.equal(await K.kitDraftOn(answer(true, { on: "yes" })), false);
  assert.equal(await K.kitDraftOn(answer(false, { on: true })), false);
  assert.equal(await K.kitDraftOn(boom), false);

  calls.length = 0;
  const good = await K.askKitDraft(answer(true, { recipe: B, draft: ROW }), "c1", "brands we stock");
  assert.deepEqual([good.ok, good.recipe.id, good.row], [true, B.id, ROW]);
  assert.deepEqual(calls[0], ["/api/site/kit-draft", "POST", { card_id: "c1", need: "brands we stock" }]);
  // A recipe that does not pass is never handed to the editor, whatever the route said.
  assert.deepEqual(await K.askKitDraft(answer(true, { recipe: { ...B, parts: [{ p: "iframe" }] } }), "c1", "x"), { ok: false, error: "" });
  assert.deepEqual(await K.askKitDraft(answer(false, { error: "AI hourly limit reached. Please try later." }, 429), "c1", "x"), { ok: false, error: "AI hourly limit reached. Please try later." });
  assert.deepEqual(await K.askKitDraft(boom, "c1", "x"), { ok: false, error: "" });
});
