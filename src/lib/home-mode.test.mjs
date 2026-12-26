// Run: node --test src/lib/home-mode.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const { homeMode } = await jiti.import("./home-mode.ts");

const none = { hasCard: false, stage: "none" };

test("nothing made, nothing paid: the one card", () => {
  assert.equal(homeMode({ plan: "free", order: none, poster: false }), "empty");
});

test("anything made or paid: Home as it was", () => {
  assert.equal(homeMode({ plan: "free", order: { hasCard: true, stage: "none" }, poster: false }), "full");
  assert.equal(homeMode({ plan: "free", order: { hasCard: true, stage: "live" }, poster: false }), "full");
  for (const stage of ["pay", "preview", "queued", "building", "waiting", "live"]) assert.equal(homeMode({ plan: "free", order: { hasCard: false, stage }, poster: false }), "full", stage);
  assert.equal(homeMode({ plan: "standard", order: none, poster: false }), "full");
  assert.equal(homeMode({ plan: "premium", order: none, poster: null }), "full");
  assert.equal(homeMode({ plan: "free", order: none, poster: true }), "full");
});

test("an account with things never waits and never sees the empty Home while the rest is read", () => {
  assert.equal(homeMode({ plan: "loading", order: { hasCard: true, stage: "none" }, poster: null }), "full");
  assert.equal(homeMode({ plan: "standard", order: none, poster: null }), "full");
  assert.equal(homeMode({ plan: "loading", order: none, poster: true }), "full");
});

test("not known yet: wait, never a guess", () => {
  assert.equal(homeMode({ plan: "loading", order: none, poster: false }), "wait");
  assert.equal(homeMode({ plan: "free", order: none, poster: null }), "wait");
});

test("the order could not be read: Home as it was", () => {
  assert.equal(homeMode({ plan: "free", order: null, poster: false }), "full");
  assert.equal(homeMode({ plan: "loading", order: null, poster: null }), "full");
});
