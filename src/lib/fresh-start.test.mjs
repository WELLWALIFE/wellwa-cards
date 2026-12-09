// Run: node --test src/lib/fresh-start.test.mjs
// Super Admin "Fresh start" (9 Dec 2026): nothing builds until the owner has walked the set-up after the stamp.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const f = await jiti.import("./fresh-start.ts");

test("no stamp: nothing pending", () => {
  assert.equal(f.freshPending({}), false);
  assert.equal(f.freshPending(null), false);
  assert.equal(f.freshPending({ site_fresh_at: null, site_review_at: null }), false);
});

test("stamped and not walked: pending", () => {
  assert.equal(f.freshPending({ site_fresh_at: "2026-12-09T10:00:00.000Z" }), true);
  assert.equal(f.freshPending({ site_fresh_at: "2026-12-09T10:00:00.000Z", site_review_at: null }), true);
});

test("a review from before the stamp does not count", () => {
  assert.equal(f.freshPending({ site_fresh_at: "2026-12-09T10:00:00.000Z", site_review_at: "2026-12-01T10:00:00.000Z" }), true);
});

test("walked after the stamp: done", () => {
  assert.equal(f.freshPending({ site_fresh_at: "2026-12-09T10:00:00.000Z", site_review_at: "2026-12-09T10:05:00.000Z" }), false);
});

test("the walk starts at About you and ends on the review screen", () => {
  assert.equal(f.freshWalkHref(), "/poster/onboard?step=you&next=%2Fposter%2Fcard%2Fbuild%3Fmake%3D1%26review%3D1");
});
