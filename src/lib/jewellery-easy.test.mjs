// node --test src/lib/jewellery-easy.test.mjs — the jewellery bill line: five boxes first, "More" opens by itself when it holds something.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const E = await jiti.import("./jewellery-easy.ts");
const page = readFileSync(new URL("../app/poster/jewellery/bill/page.tsx", import.meta.url), "utf8");

const fresh = { stone: "", net: "", stoneRs: "", otherRs: "", huid: "", pieces: "1", desc: "" };

test("a fresh line keeps More closed", () => {
  assert.equal(E.lineHasMore(fresh), false);
  assert.equal(E.lineHasMore({}), false);
  assert.equal(E.lineHasMore({ ...fresh, pieces: "" }), false);
  assert.equal(E.lineHasMore({ ...fresh, stone: "0", net: "0.000", stoneRs: " ", otherRs: "0" }), false);
});

test("any one box under More with a value opens it", () => {
  assert.equal(E.lineHasMore({ ...fresh, stone: "0.25" }), true);
  assert.equal(E.lineHasMore({ ...fresh, net: "9.5" }), true);
  assert.equal(E.lineHasMore({ ...fresh, stoneRs: "1,200" }), true);
  assert.equal(E.lineHasMore({ ...fresh, otherRs: "45" }), true);
  assert.equal(E.lineHasMore({ ...fresh, huid: "AB12CD" }), true);
  assert.equal(E.lineHasMore({ ...fresh, pieces: "2" }), true);
  assert.equal(E.lineHasMore({ ...fresh, desc: "Ladies ring" }), true);
});

test("the bill page: five boxes first, the seven others inside More, nothing dropped", () => {
  const start = page.indexOf("The five boxes a counter fills");
  const more = page.indexOf("{open && (", start);
  const end = page.indexOf('<p className="rounded-lg bg-surface2/70', more);
  assert.ok(start > 0 && more > start && end > more);
  const first = page.slice(start, more), under = page.slice(more, end);
  for (const k of ['T("Purity"', 'T("Rate ₹ / 10 g"', 'T("Gross wt (g)"', 'T("Wastage / VA %"', 'T("Making",']) {
    assert.ok(first.includes(k), `first five: ${k}`);
    assert.ok(!under.includes(k), `not under More: ${k}`);
  }
  assert.equal(first.split("<label").length - 1, 5);
  for (const k of E.MORE_BOXES) {
    assert.ok(new RegExp(`setM\\(i, \\{ ${k}:`).test(under), `under More: ${k}`);
    assert.ok(!new RegExp(`set[LM]\\(i, \\{ ${k}:`).test(first), `not in the first five: ${k}`);
  }
  assert.equal(under.split("<label").length - 1, E.MORE_BOXES.length);
  assert.ok(page.includes("l.more ?? lineHasMore(l)"));
  // The screen-only switch is never sent: the saved line is built field by field.
  const toLine = page.slice(page.indexOf("function toLine"), page.indexOf("const toOld"));
  assert.ok(!toLine.includes("more"));
});
