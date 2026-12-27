// Run: node --test src/lib/home-parts.test.mjs
// What Home is made of, the same list for every design (lib/home-parts.ts), and what a newly chosen design takes over.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const { carryParts, filledKey, homeKeys, homeList, ownBlocks, ownDrawn, wearDesign } = await jiti.import("./home-parts.ts");
const { HOME_SECTIONS, showroomOrder, wholeSections } = await jiti.import("./site-advanced.ts");

const LIB = { v: 1, seed: "sweets|a", order: ["hero", "about", "trust", "services", "gallery", "proof", "process", "faq", "visit", "cta", "footer"] };
const CARE = { v: 1, seed: "doctor|fix:doctor-care" };
const blk = (id, kind = "about", extra = {}) => ({ id, kind, title: id, body: "Words", items: [{ name: "x" }], images: [{ url: "/a.jpg" }], ...extra });
/** A website that came complete from its trade's template, wearing `advanced`; `mine` = what the owner added to Home. */
const filled = (advanced, mine = [], parts) => ({
  site: { enabled: true, templateKey: "full-sweets", advancedOn: true, advanced: { ...advanced, ...(parts ? { parts } : {}) } },
  pages: [{ id: "p1", slug: "home", label: "Home", blocks: [blk("full-sweets-0"), ...mine] }],
});
/** An older website: its Home is its own blocks. */
const older = (advanced, blocks, site = {}) => ({ site: { enabled: true, advancedOn: true, advanced, ...site }, pages: [{ id: "p1", slug: "home", label: "Home", blocks }] });

test("which websites came complete from their trade's template", () => {
  assert.equal(filledKey(filled(LIB)), "full-sweets");
  assert.equal(filledKey(older(LIB, [blk("a")])), "");
  assert.equal(filledKey(older(LIB, [blk("a")], { templateKey: "full-sweets" })), "", "only the look was taken: its blocks are its own");
  assert.equal(filledKey(older(LIB, [blk("salon-1-2")], { templateKey: "salon-1" })), "", "not one of the complete ones");
});

test("a design made of sections: nine sections in the design's order on a filled website, none on an older one", () => {
  assert.deepEqual(homeList(filled(LIB)), ["about", "home-facts", "home-list", "home-photos", "reviews", "home-steps", "faq", "visit", "talk"]);
  assert.equal(homeList(older(LIB, [blk("a")])), null);
  assert.deepEqual(homeKeys(older(LIB, [blk("a")])), [], "Home draws its own blocks one by one, as before");
  assert.equal(homeList({ site: { enabled: true, advancedOn: false, advanced: LIB }, pages: [] }), null, "the simple website");
  for (const k of HOME_SECTIONS) assert.ok(homeList(filled({ seed: "x" })).includes(k), k);
});

test("a whole-page design keeps its own list on every website", () => {
  assert.deepEqual(homeList(filled(CARE)), wholeSections(CARE.seed));
  assert.deepEqual(homeList(older(CARE, [blk("a")])), wholeSections(CARE.seed));
});

test("what the owner adds stands above the last band; given a place, it stays there", () => {
  const c = filled(LIB, [blk("mine", "video", { url: "https://y/x" })]);
  assert.deepEqual(ownBlocks(c).map((b) => b.id), ["mine"]);
  assert.deepEqual(homeKeys(c).slice(-2), ["own-mine", "talk"]);
  assert.deepEqual([...ownDrawn(c)], ["mine"]);
  const at = filled(LIB, [blk("mine")], { order: ["about", "own-mine", "home-list"] });
  assert.equal(homeKeys(at).indexOf("own-mine"), homeKeys(at).indexOf("about") + 1);
  assert.deepEqual(homeKeys(filled(LIB, [], { order: ["own-gone", "about"] })).filter((k) => k.startsWith("own-")), [], "a section that was deleted is not listed");
});

test("an older website on a whole-page design draws a block by itself only where the owner put it", () => {
  const c = older(CARE, [blk("a"), blk("v", "video", { url: "https://y/x" })]);
  assert.deepEqual([...ownDrawn(c)], []);
  const placed = older({ ...CARE, parts: { order: [...wholeSections(CARE.seed), "own-v"] } }, [blk("a"), blk("v", "video", { url: "https://y/x" })]);
  assert.deepEqual([...ownDrawn(placed)], ["v"]);
});

test("another design: what was taken off Home stays off, the owner's own sections keep their place, the order is the new design's", () => {
  const c = filled(LIB, [blk("mine")], { hide: ["home-photos", "faq"], order: ["about", "home-list", "own-mine"] });
  const to = wearDesign(c, CARE);
  assert.ok(to.parts.hide.includes("care-photos") && to.parts.hide.includes("faq"), "photos and questions are still off");
  const next = { ...c, site: { ...c.site, advanced: to } };
  const keys = homeKeys(next);
  assert.equal(keys.indexOf("own-mine"), keys.indexOf("care-treat") + 1, "after the list, as before");
  assert.deepEqual(keys.filter((k) => !k.startsWith("own-")), showroomOrder({}, wholeSections(CARE.seed)), "the design's own order");
  // and back again: the same three choices
  const back = wearDesign(next, LIB);
  assert.ok(back.parts.hide.includes("home-photos") && back.parts.hide.includes("faq"));
});

test("nothing chosen by the owner: a new design comes exactly as it is", () => {
  assert.equal(carryParts(filled(LIB), CARE), undefined);
  assert.deepEqual(wearDesign(filled(LIB), CARE), CARE);
});

test("from a Home of its own blocks to a whole-page design: a video or a button is not lost, a hidden one is not brought back", () => {
  const c = older(LIB, [blk("a"), blk("v", "video", { url: "https://y/x" }), blk("t", "cta", { joinLabel: "Join" })], { home: { hidden: ["t"] } });
  const to = wearDesign(c, CARE);
  const order = to.parts.order.filter((k) => k.startsWith("own-"));
  assert.deepEqual(order, ["own-v"]);
});
