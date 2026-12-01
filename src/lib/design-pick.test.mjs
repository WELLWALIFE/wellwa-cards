// Run: node --test src/lib/design-pick.test.mjs
// Phase 5: three clearly different designs first, and a new website never wears the look a neighbour of its trade already wears.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const d = await jiti.import("./design-pick.ts");

const sp = (id, tone, heading, density = "airy", key = "slate", extra = {}) => ({ spec: { seed: `x|${id}`, archetype: id, palette: { key, tone }, fonts: { heading, body: "Inter" }, density, ...extra }, id });

test("lookSig names composition, colour and heading face", () => {
  assert.equal(d.lookSig(sp("a", "light", "Inter").spec), "a|slate||light|Inter");
  assert.equal(d.lookSig(null), "");
});

test("the first three differ; finished designs stay first as they are", () => {
  const fixed = { spec: { seed: "x|fix:motors-showroom", archetype: "the showroom", palette: { key: "slate", tone: "light" }, fonts: { heading: "Space Grotesk", body: "DM Sans" }, density: "airy" }, id: "fixed" };
  const items = [fixed, sp("a1", "light", "Inter"), sp("a2", "light", "Inter"), sp("b", "dark", "Playfair Display", "compact", "crimson"), sp("c", "light", "Playfair Display", "airy", "gold")];
  const out = d.distinctTrio(items).map((x) => x.id);
  assert.equal(out[0], "fixed");
  assert.equal(out.length, items.length);
  assert.deepEqual(new Set(out), new Set(items.map((x) => x.id)), "nothing lost");
  // After the finished one (light, sans): the dark serif compact one is placed before the near-copies.
  assert.equal(out[1], "b");
  assert.ok(out.indexOf("a2") > out.indexOf("c"), "a near-copy of an earlier one waits");
});

test("firstFree skips a look already worn nearby, else takes the first", () => {
  const items = [sp("a", "light", "Inter"), sp("b", "dark", "Lora")];
  assert.equal(d.firstFree(items, new Set([d.lookSig(items[0].spec)])).id, "b");
  assert.equal(d.firstFree(items, new Set()).id, "a");
  assert.equal(d.firstFree(items, new Set(items.map((x) => d.lookSig(x.spec)))).id, "a", "all taken: the first, never nothing");
});

// ---- Phase 7 round 2: usage teaches the kit (only with KIT_USAGE_ORDER=1) ----
const u = await jiti.import("./kit-usage.ts");
const evs = (kind, section, variant, n, extra = {}) => Array.from({ length: n }, () => ({ kind, section, variant, ...extra }));
// Six library designs that differ only in their services look, so only usage can tell them apart; plus a finished one.
const lib = (id, services, tone = "light", heading = "Inter", density = "airy", key = "slate") => sp(id, tone, heading, density, key, { hero: "h1", sections: { services, faq: "fold" } });
const fixed = { spec: { seed: "x|fix:motors-showroom", archetype: "the showroom", palette: { key: "slate", tone: "light" }, fonts: { heading: "Space Grotesk", body: "DM Sans" }, density: "airy", hero: "h1", sections: { services: "bad" } }, id: "fixed" };
const ids = (xs) => xs.map((x) => x.id);

test("usagePick: no scores (the switch's off state, or no events yet) is exactly distinctTrio", () => {
  const items = [fixed, lib("a", "grid"), lib("b", "list", "dark", "Playfair Display", "compact", "crimson"), lib("c", "menu", "light", "Playfair Display", "airy", "gold"), lib("e", "grid")];
  const base = ids(d.distinctTrio(items));
  assert.deepEqual(ids(d.usagePick(items, null)), base);
  assert.deepEqual(ids(d.usagePick(items, u.scoreLooks([]))), base);
  assert.deepEqual(ids(d.byUsage(items, u.scoreLooks([]))), ids(items));
  // Events about looks none of these designs wear change nothing either.
  assert.deepEqual(ids(d.usagePick(items, u.scoreLooks(evs("undone", "visit", "map", 30)))), base);
});

test("designUsageScore: the mean of its looks; one event decides nothing", () => {
  const s = u.scoreLooks([...evs("kept", "services", "good", 30), ...evs("undone", "services", "bad", 30), ...evs("undone", "services", "once", 1)]);
  assert.ok(d.designUsageScore(lib("x", "good").spec, s) > 0.5);
  assert.ok(d.designUsageScore(lib("x", "bad").spec, s) < d.WEAK_DESIGN);
  assert.equal(d.designUsageScore(lib("x", "once").spec, s), 0.5);
  assert.equal(d.designUsageScore(lib("x", "never-seen").spec, s), 0.5);
  assert.equal(d.designUsageScore(null, s), 0.5);
});

test("byUsage: kept looks rise, undone looks fall, the rest keep their order, finished designs never move, nothing is lost", () => {
  const s = u.scoreLooks([...evs("kept", "services", "good", 30), ...evs("undone", "services", "bad", 30)]);
  const items = [fixed, lib("n1", "plain"), lib("bad1", "bad"), lib("n2", "plain2"), lib("good1", "good"), lib("n3", "plain3")];
  assert.deepEqual(ids(d.byUsage(items, s)), ["fixed", "good1", "n1", "n2", "n3", "bad1"]);
  // A finished design stays where it is even when its own looks are disliked, and even in the middle of the list.
  const mid = [lib("n1", "plain"), fixed, lib("good1", "good")];
  assert.deepEqual(ids(d.byUsage(mid, s)), ["good1", "fixed", "n1"]);
  assert.deepEqual(new Set(d.byUsage(items, s)), new Set(items));
});

test("byUsage: a trade's own taste counts for that trade", () => {
  const s = u.scoreLooks([...evs("kept", "services", "menu", 40, { group: "shop" }), ...evs("undone", "services", "menu", 40, { group: "sweets" })]);
  const items = [lib("n1", "plain"), lib("m", "menu"), lib("n2", "plain2")];
  assert.equal(ids(d.byUsage(items, s, "shop"))[0], "m");
  assert.equal(ids(d.byUsage(items, s, "sweets"))[2], "m");
});

test("usagePick keeps Phase 5's rules: finished first, the first three clearly different, a weak design not among them", () => {
  const s = u.scoreLooks([...evs("kept", "services", "good", 30), ...evs("undone", "services", "bad", 30)]);
  // "weak" is the most different from everything (dark, serif, compact, crimson) — Phase 5 alone would place it right after the fixed one.
  const weak = lib("weak", "bad", "dark", "Playfair Display", "compact", "crimson");
  const items = [fixed, lib("a1", "plain"), lib("a2", "plain"), weak, lib("c", "plain", "light", "Playfair Display", "airy", "gold"), lib("g", "good", "dark", "Inter", "airy", "teal")];
  assert.equal(ids(d.distinctTrio(items))[1], "weak");
  const out = d.usagePick(items, s);
  assert.equal(out[0].id, "fixed");
  assert.deepEqual(new Set(out), new Set(items), "nothing lost");
  const trio = out.slice(1, 4);
  assert.ok(!ids(trio).includes("weak"), "a look owners undo is not one of the three");
  assert.equal(out[out.length - 1].id, "weak");
  assert.ok(ids(trio).includes("g"), "the kept look is one of the three");
  // The three are still clearly different: no two share tone, face kind, density and colour all at once.
  const sig = (x) => [x.spec.palette.tone, x.spec.fonts.heading.includes("Playfair") ? "serif" : "sans", x.spec.density, x.spec.palette.key].join("|");
  assert.equal(new Set(trio.map(sig)).size, 3);
  assert.ok(!(ids(trio).includes("a1") && ids(trio).includes("a2")), "two near-copies are never both in the three");
});

test("usagePick: with fewer than three other designs a weak one is still offered, and firstFree still skips a neighbour's look", () => {
  const s = u.scoreLooks(evs("undone", "services", "bad", 30));
  const items = [lib("w1", "bad"), lib("n", "plain", "dark", "Lora"), lib("w2", "bad", "light", "Lora")];
  const out = d.usagePick(items, s);
  assert.equal(out.length, 3);
  assert.equal(out[0].id, "n");
  // The best-kept design is first, but a new website next to one that wears it takes the next one.
  assert.equal(d.firstFree(out, new Set([d.lookSig(out[0].spec)])).id, out[1].id);
});
