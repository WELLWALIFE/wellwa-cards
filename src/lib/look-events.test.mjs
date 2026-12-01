// Run: node --test src/lib/look-events.test.mjs
// Phase 7 round 2: which look events one visit to the on-page editor gives (kept / undone / replaced), and when.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const l = await jiti.import("./look-events.ts");
const a = await jiti.import("./site-advanced.ts");

const S = a.VARIANT_IDS.services, F = a.VARIANT_IDS.faq;
const site = (sections = {}, extra = {}) => ({ advanced: { seed: "shop|cat|u", archetype: "the corner shop", hero: a.HERO_IDS[0], sections, ...extra } });
const looks = (sections, extra) => l.looksOf(site(sections, extra));
const start = (sections) => { const s = l.newLookSession(); assert.deepEqual(l.lookStep(s, looks(sections), "load"), []); return s; };
const ev = (kind, section, variant) => ({ kind, section, variant });

test("looksOf: the hero and every section's variant, the first id where none is chosen; nothing without a design", () => {
  const k = looks({ services: S[1] });
  assert.equal(k.looks.hero, a.HERO_IDS[0]);
  assert.equal(k.looks.services, S[1]);
  assert.equal(k.looks.faq, F[0], "an unset section wears its first look");
  assert.equal(l.looksOf({ advanced: site().advanced, advancedOn: false }), null);
  assert.equal(l.looksOf({}), null);
  assert.equal(l.looksOf(null), null);
});

test("looksOf: a whole-page design's looks are its own parts; the bridal store has none", () => {
  const sr = l.looksOf({ advanced: { seed: "x|motors|u|fix:motors-showroom", hero: "split", sections: { services: S[1] }, parts: { hero: "cover", order: ["why"], hide: [] } } });
  assert.deepEqual(sr.looks, { "showroom.header": "float", "showroom.hero": "cover", "showroom.models": "feature" });
  // the Kitchen: the first look of each part when none is chosen; a look of another design ("stage" is the Showroom's) is not worn
  assert.deepEqual(l.looksOf({ advanced: { seed: "x|sweets|u|fix:sweets-kitchen", hero: "split", sections: { services: S[1] } } }).looks, { "kitchen.hero": "cover", "kitchen.menu": "card" });
  assert.deepEqual(l.looksOf({ advanced: { seed: "x|sweets|u|fix:sweets-kitchen", parts: { hero: "stage", menu: "tiles" } } }).looks, { "kitchen.hero": "cover", "kitchen.menu": "tiles" });
  assert.deepEqual(l.looksOf({ advanced: { seed: "x|clinic|u|fix:clinic-care", parts: { "care-treat": "rail" } } }).looks, { "care.hero": "arch", "care.care-treat": "rail" });
  assert.deepEqual(l.looksOf({ advanced: { seed: "x|bridal|u|fix:bridal-couture-house", hero: "split", parts: { hero: "cover" } } }).looks, {});
});

test("a look of one of the six designs: tried, saved → kept + replaced; every event is one the route takes", () => {
  const at = (parts) => l.looksOf({ advanced: { seed: "x|stay|u|fix:stay-estate", parts } });
  const s = l.newLookSession();
  l.lookStep(s, at({}), "load");
  assert.deepEqual(l.lookStep(s, at({ "estate-listings": "rows" }), "edit"), []);
  assert.deepEqual(l.lookStep(s, at({ "estate-listings": "rail" }), "edit"), []);
  const sent = l.lookSaved(s, at({ "estate-listings": "rail" }));
  assert.deepEqual(sent, [ev("kept", "estate.estate-listings", "rail"), ev("replaced", "estate.estate-listings", "feature"), ev("replaced", "estate.estate-listings", "rows")]);
  for (const e of sent) assert.ok(l.knownLook(e.section, e.variant), JSON.stringify(e));
});

test("designMark: a finished design's id, else the composition's name", () => {
  assert.equal(l.designMark({ seed: "x|motors|u|fix:motors-showroom", archetype: "the showroom" }), "fix:motors-showroom");
  assert.equal(l.designMark({ seed: "x|y|z", archetype: "the corner shop" }), "the corner shop");
  assert.equal(l.designMark(null), "");
});

test("knownLook: only looks the kit has", () => {
  assert.ok(l.knownLook("services", S[0]));
  assert.ok(l.knownLook("hero", a.HERO_IDS[1]));
  assert.ok(l.knownLook("showroom.models", "rail"));
  assert.ok(!l.knownLook("services", "made-up"));
  assert.ok(!l.knownLook("showroom.wheels", "rail"));
  assert.ok(l.knownLook("kitchen.menu", "board"));
  assert.ok(l.knownLook("care.care-treat", "cards"));
  assert.ok(l.knownLook("profile.hero", "type"));
  assert.ok(!l.knownLook("kitchen.hero", "stage"), "a look of another design");
  assert.ok(!l.knownLook("kitchen.models", "rail"), "a part of another design");
  assert.ok(!l.knownLook("store.hero", "cover"));
  assert.ok(!l.knownLook("constructor.hero", "cover"));
  assert.ok(!l.knownLook("constructor", "name"));
  assert.ok(!l.knownLook("draft", "anything"), "drafted sections are not recorded yet");
});

test("a changed look says nothing until Save: then kept for the new one, replaced for the old", () => {
  const s = start({ services: S[0] });
  assert.deepEqual(l.lookStep(s, looks({ services: S[1] }), "edit"), []);
  assert.deepEqual(l.lookSaved(s, looks({ services: S[1] })), [ev("kept", "services", S[1]), ev("replaced", "services", S[0])]);
  // The next stretch starts from what was saved: saving again with nothing changed says nothing.
  assert.deepEqual(l.lookSaved(s, looks({ services: S[1] })), []);
});

test("looks swiped past on the way are replaced once; the one kept is not", () => {
  const s = start({ services: S[0] });
  for (const v of [S[1], S[2], S[1], S[3]]) l.lookStep(s, looks({ services: v }), "edit");
  assert.deepEqual(l.lookSaved(s, looks({ services: S[3] })), [ev("kept", "services", S[3]), ev("replaced", "services", S[0]), ev("replaced", "services", S[1]), ev("replaced", "services", S[2])]);
});

test("tried others and came back to the saved look: the tried ones are replaced, nothing is kept", () => {
  const s = start({ services: S[0] });
  l.lookStep(s, looks({ services: S[1] }), "edit");
  l.lookStep(s, looks({ services: S[0] }), "edit");
  assert.deepEqual(l.lookSaved(s, looks({ services: S[0] })), [ev("replaced", "services", S[1])]);
});

test("Undo takes a look away: undone at once, once — and never the saved look", () => {
  const s = start({ services: S[0] });
  l.lookStep(s, looks({ services: S[1] }), "edit");
  assert.deepEqual(l.lookStep(s, looks({ services: S[0] }), "undo"), [ev("undone", "services", S[1])]);
  assert.deepEqual(l.lookStep(s, looks({ services: S[1] }), "redo"), [], "Redo says nothing");
  assert.deepEqual(l.lookStep(s, looks({ services: S[0] }), "undo"), [], "the same look undone twice is one event");
  // Back on the saved look by hand, then ↶ to the tried one: the saved look was not undone.
  l.lookStep(s, looks({ services: S[1] }), "redo");
  l.lookStep(s, looks({ services: S[0] }), "edit");
  assert.deepEqual(l.lookStep(s, looks({ services: S[1] }), "undo"), []);
  // An undone look is not also "replaced" at Save.
  l.lookStep(s, looks({ services: S[0] }), "redo");
  assert.deepEqual(l.lookSaved(s, looks({ services: S[0] })), []);
});

test("an Undo of something else (a colour) says nothing", () => {
  const s = start({ services: S[0] });
  assert.deepEqual(l.lookStep(s, looks({ services: S[0] }, { shape: "pill" }), "undo"), []);
});

test("put back as before the last Save: the looks that Save put on are undone", () => {
  const s = start({ services: S[0], faq: F[0] });
  l.lookStep(s, looks({ services: S[1], faq: F[0] }), "edit");
  l.lookSaved(s, looks({ services: S[1], faq: F[0] }));
  assert.deepEqual(l.lookSaved(s, looks({ services: S[0], faq: F[0] }), true), [ev("undone", "services", S[1])]);
});

test("a load, another design or the design switched off is a fresh start: nothing is sent", () => {
  const s = start({ services: S[0] });
  l.lookStep(s, looks({ services: S[1] }), "edit");
  assert.deepEqual(l.lookStep(s, looks({ services: S[2] }), "load"), [], "the card came back from the server");
  assert.deepEqual(l.lookSaved(s, looks({ services: S[2] })), []);
  const other = l.looksOf({ advanced: { seed: "another|seed", hero: a.HERO_IDS[1], sections: { services: S[3] } } });
  assert.deepEqual(l.lookStep(s, other, "edit"), []);
  assert.deepEqual(l.lookSaved(s, other), [], "a whole new design is not twelve replaced looks");
  assert.deepEqual(l.lookStep(s, null, "edit"), []);
  assert.deepEqual(l.lookSaved(s, null), []);
});

test("every event the editor can send passes the server's checks", async () => {
  const u = await jiti.import("./kit-usage.ts");
  const s = start({ services: S[0] });
  l.lookStep(s, looks({ services: S[1] }), "edit");
  const sent = [...l.lookStep(s, looks({ services: S[0] }), "undo"), ...(l.lookStep(s, looks({ services: S[2] }), "edit"), l.lookSaved(s, looks({ services: S[2] })))];
  assert.ok(sent.length >= 3);
  for (const e of sent) { assert.ok(u.cleanLookEvent(e), JSON.stringify(e)); assert.ok(l.knownLook(e.section, e.variant)); }
  const sr = l.looksOf({ advanced: { seed: "x|fix:motors-showroom", parts: {} } });
  for (const [k, v] of Object.entries(sr.looks)) { assert.ok(u.cleanLookEvent({ kind: "kept", section: k, variant: v })); assert.ok(l.knownLook(k, v)); }
});
