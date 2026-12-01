// Run: node --test src/lib/kit-usage.test.mjs
// Phase 7: looks owners keep rise, looks they undo fall — and one event never decides anything.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const u = await jiti.import("./kit-usage.ts");

const ev = (kind, variant, n, extra = {}) => Array.from({ length: n }, () => ({ kind, section: "services", variant, ...extra }));

test("cleanLookEvent keeps only well-formed events", () => {
  assert.deepEqual(u.cleanLookEvent({ kind: "kept", section: "services", variant: "price-list", group: "sweets", junk: 1 }), { kind: "kept", section: "services", variant: "price-list", group: "sweets" });
  assert.equal(u.cleanLookEvent({ kind: "liked", section: "services", variant: "grid" }), null);
  assert.equal(u.cleanLookEvent({ kind: "kept", section: "services", variant: "<script>" }), null);
  assert.equal(u.cleanLookEvent(null), null);
  assert.equal(u.cleanLookEvent({ kind: "undone", section: "faq", variant: "fold", trade_group: "clinic", at: "not a date" }).group, "clinic", "a database row's column name is read");
});

test("kept raises, undone lowers, replaced lowers half as much", () => {
  const s = u.scoreLooks([...ev("kept", "a", 10), ...ev("undone", "b", 10), ...ev("replaced", "c", 10), ...ev("kept", "d", 5), ...ev("undone", "d", 5), { bad: true }]);
  const sc = (v) => s.all[u.lookKey("services", v)].score;
  assert.ok(sc("a") > 0.8);
  assert.ok(sc("b") < 0.2);
  assert.ok(sc("c") > sc("b") && sc("c") < 0.5, "replaced sits between undone and no opinion");
  assert.equal(sc("d"), 0.5);
  assert.equal(s.all[u.lookKey("services", "a")].n, 10);
});

test("under MIN_EVENTS a look has no opinion", () => {
  const s = u.scoreLooks(ev("undone", "a", u.MIN_EVENTS - 1));
  assert.equal(u.lookScore(s, "services", "a"), 0.5);
  assert.equal(u.lookScore(s, "services", "never-seen"), 0.5);
  assert.ok(u.lookScore(u.scoreLooks(ev("undone", "a", u.MIN_EVENTS)), "services", "a") < 0.5);
});

test("a trade's own taste is blended with everyone's", () => {
  // Everyone keeps "menu"; sweets shops undo it.
  const s = u.scoreLooks([...ev("kept", "menu", 40, { group: "shop" }), ...ev("undone", "menu", 16, { group: "sweets" })]);
  const all = u.lookScore(s, "services", "menu"), sweets = u.lookScore(s, "services", "menu", "sweets"), shop = u.lookScore(s, "services", "menu", "shop");
  assert.ok(sweets < all && all < shop, `${sweets} < ${all} < ${shop}`);
  assert.equal(u.lookScore(s, "services", "menu", "clinic"), all, "a trade with no events of its own gets everyone's score");
});

test("old events fade with a half-life", () => {
  const now = Date.parse("2026-12-01T00:00:00Z");
  const old = ev("undone", "a", 20, { at: "2026-01-01T00:00:00Z" }), fresh = ev("kept", "a", 10, { at: "2026-11-25T00:00:00Z" });
  assert.ok(u.scoreLooks([...old, ...fresh], { now }).all["services:a"].score < 0.5, "without ageing the old undos win");
  assert.ok(u.scoreLooks([...old, ...fresh], { now, halfLifeDays: 60 }).all["services:a"].score > 0.6, "with ageing the fresh keeps win");
});

test("usageOrder: kept looks first, no-opinion looks keep their order, pinned never move, nothing lost", () => {
  const s = u.scoreLooks([...ev("kept", "c", 12), ...ev("undone", "b", 12)]);
  const ids = ["a", "b", "c", "d"];
  assert.deepEqual(u.usageOrder(ids, (x) => x, "services", s), ["c", "a", "d", "b"]);
  assert.deepEqual(u.usageOrder(ids, (x) => x, "services", s, { pinned: (_, i) => i === 0 }), ["a", "c", "d", "b"], "the default stays the default");
  assert.deepEqual(u.usageOrder(ids, (x) => x, "services", u.scoreLooks([])), ids, "no events: the designer's order");
  assert.deepEqual(u.usageOrder(ids, (x) => x, "faq", s), ids, "another section's events do not count");
  const objs = ids.map((id) => ({ id }));
  assert.deepEqual(new Set(u.usageOrder(objs, (x) => x.id, "services", s)), new Set(objs));
});

test("usageOrder: a small difference is a tie", () => {
  const s = u.scoreLooks([...ev("kept", "a", 10), ...ev("undone", "a", 10), ...ev("kept", "b", 11), ...ev("undone", "b", 10)]);
  assert.deepEqual(u.usageOrder(["a", "b"], (x) => x, "services", s), ["a", "b"]);
});

test("weakLooks lists what owners take back", () => {
  const s = u.scoreLooks([...ev("undone", "b", 12), ...ev("kept", "c", 12), ...ev("undone", "e", 2)]);
  assert.deepEqual(u.weakLooks(s).map((x) => x.variant), ["b"]);
});

test("a counted row (the view's n) weighs as that many events", () => {
  const one = u.scoreLooks([...ev("kept", "a", 12), ...ev("undone", "b", 7)]);
  const counted = u.scoreLooks([{ kind: "kept", section: "services", variant: "a", n: 12 }, { kind: "undone", section: "services", variant: "b", n: 7 }]);
  assert.deepEqual(counted.all, one.all);
  assert.equal(u.cleanLookEvent({ kind: "kept", section: "s", variant: "v", n: -3 }).n, undefined, "a bad count is one event");
});
