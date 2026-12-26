// Run: node --test src/lib/home-tools.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const { shortcutsOf, toggleShortcut, MAIN_TOOLS, MAX_SHORTCUTS } = await createJiti(import.meta.url).import("./home-tools.ts");
const all = () => true;
test("nothing kept: the main five, and Orders first where the shop takes orders", () => {
  assert.deepEqual(shortcutsOf(undefined, all), MAIN_TOOLS);
  assert.equal(shortcutsOf(null, all, true)[0], "/poster/orders");
});
test("the owner's list is kept in order, once each, without tools that are gone; empty stays empty", () => {
  assert.deepEqual(shortcutsOf(["/b", "/a", "/b", 5, "/gone"], (h) => h !== "/gone", true), ["/b", "/a"]);
  assert.deepEqual(shortcutsOf([], all), []);
});
test("on, off, and never more than the limit", () => {
  assert.deepEqual(toggleShortcut(["/a"], "/b"), ["/a", "/b"]);
  assert.deepEqual(toggleShortcut(["/a", "/b"], "/a"), ["/b"]);
  const full = Array.from({ length: MAX_SHORTCUTS }, (_, i) => `/${i}`);
  assert.equal(toggleShortcut(full, "/x").length, MAX_SHORTCUTS);
  assert.equal(toggleShortcut(full, "/0").length, MAX_SHORTCUTS - 1);
});
