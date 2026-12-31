// Run: node --test src/lib/credits-short.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const C = await jiti.import("./credits-short.ts");

test("credits missing: price minus balance, never below zero", () => {
  assert.equal(C.creditsShort(40, 33), 7);
  assert.equal(C.creditsShort(40, 40), 0);
  assert.equal(C.creditsShort(40, 90), 0);
  assert.equal(C.creditsShort(40, 0), 40);
  assert.equal(C.creditsShort(5, 4.5), 1);
});
test("a balance not read yet, or nothing to pay, shows nothing", () => {
  assert.equal(C.creditsShort(40, null), 0);
  assert.equal(C.creditsShort(40, undefined), 0);
  assert.equal(C.creditsShort(40, NaN), 0);
  assert.equal(C.creditsShort(0, 0), 0);
  assert.equal(C.creditsShort(-3, 0), 0);
  assert.equal(C.creditsShort(NaN, 10), 0);
  assert.equal(C.creditsShortText(40, null, false), "");
  assert.equal(C.creditsShortText(10, 50, true), "");
});
test("the line in both languages, one credit without the s", () => {
  assert.equal(C.creditsShortText(40, 33, false), "You need 7 more credits");
  assert.equal(C.creditsShortText(40, 39, false), "You need 1 more credit");
  assert.equal(C.creditsShortText(40, 33, true), "7 credits और चाहिए");
  assert.equal(C.creditsShortText(40, 39, true), "1 credit और चाहिए");
});
