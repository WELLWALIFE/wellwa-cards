// Run: node --test src/lib/float-dock.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const { floatEntries, floatShows } = await jiti.import("./float-dock.ts");

const owner = { signedIn: true, staff: false, path: "/poster", managerReady: true, setupLeft: false, setupHidden: false };

test("the owner: AI Manager, Help, Share my screen", () => {
  assert.deepEqual(floatEntries(owner), ["manager", "help", "share"]);
});

test("nobody signed in, or a staff login: no button", () => {
  assert.deepEqual(floatEntries({ ...owner, signedIn: false }), []);
  assert.deepEqual(floatEntries({ ...owner, staff: true }), []);
  assert.equal(floatShows({ ...owner, staff: true }, false), false);
});

test("AI Manager: not before its database step, not on its own screen", () => {
  assert.deepEqual(floatEntries({ ...owner, managerReady: false }), ["help", "share"]);
  assert.deepEqual(floatEntries({ ...owner, path: "/poster/manager" }), ["help", "share"]);
  assert.deepEqual(floatEntries({ ...owner, path: "/poster/manager/desk" }), ["manager", "help", "share"]);
});

test("Finish set-up: only while a step is left, not when closed, not on the set-up's own screens", () => {
  assert.deepEqual(floatEntries({ ...owner, setupLeft: true }), ["manager", "help", "share", "setup"]);
  assert.deepEqual(floatEntries({ ...owner, setupLeft: true, setupHidden: true }), ["manager", "help", "share"]);
  for (const path of ["/poster/setup", "/poster/onboard", "/poster/welcome", "/poster/card/build", "/poster/start"]) assert.deepEqual(floatEntries({ ...owner, setupLeft: true, path }), ["manager", "help", "share"], path);
  assert.deepEqual(floatEntries({ ...owner, setupLeft: true, path: "/poster/card/edit" }), ["manager", "help", "share", "setup"]);
});

test("Hide this button puts the button away, whatever it holds", () => {
  assert.equal(floatShows(owner, false), true);
  assert.equal(floatShows(owner, true), false);
});
