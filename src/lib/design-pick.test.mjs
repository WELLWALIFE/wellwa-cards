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
