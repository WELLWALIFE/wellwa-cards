// Run: node --test bridge/media-wake.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { lookGate, wakeFile, wakeMedia, wakeWatcher } from "./media-wake.mjs";

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

test("the app's touch reaches the worker once, also when the file was not there before", async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "wake-")); process.env.MEDIA_WAKE_FILE = path.join(dir, "w");
  try {
    assert.equal(wakeFile(), path.join(dir, "w"));
    const woken = wakeWatcher();
    assert.equal(woken(), false);
    wakeMedia(); await pause(40);
    assert.equal(woken(), true);
    assert.equal(woken(), false);
    wakeMedia(); await pause(40);
    assert.equal(woken(), true);
    const second = wakeWatcher();            // a worker that starts later does not take an old touch for a new one
    assert.equal(second(), false);
  } finally { delete process.env.MEDIA_WAKE_FILE; rmSync(dir, { recursive: true, force: true }); }
});

test("a folder that cannot be written harms nobody", async () => {
  process.env.MEDIA_WAKE_FILE = path.join(os.tmpdir(), "no-such-folder-here", "w");
  try { const woken = wakeWatcher(); wakeMedia(); await pause(20); assert.equal(woken(), false); } finally { delete process.env.MEDIA_WAKE_FILE; }
});

test("an idle worker asks once a minute; a touch or a finished video makes it ask at once", () => {
  let t = 0, touched = false, asked = 0;
  const g = lookGate({ every: 60_000, now: () => t, woken: () => { const x = touched; touched = false; return x; } });
  for (let i = 0; i < 1800; i += 1) { if (g.due()) asked += 1; t += 2000; }        // an hour, looked at every 2 seconds
  assert.equal(asked, 60);
  t += 2000; assert.equal(g.due(), true);
  t += 2000; assert.equal(g.due(), false);
  touched = true; assert.equal(g.due(), true); assert.equal(g.due(), false);
  g.again(); assert.equal(g.due(), true); assert.equal(g.due(), false);
});
