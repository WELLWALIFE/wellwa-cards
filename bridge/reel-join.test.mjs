// Run: node --test bridge/reel-join.test.mjs
import test from "node:test"; import assert from "node:assert/strict";
import { MAX_OPEN, joinGroups, clipStarts, xfadeGraph, joinClips } from "./reel-join.mjs";

test("groups: every clip once, in order, never more than the limit", () => {
  for (let n = 1; n <= 12; n++) { const g = joinGroups(n); assert.deepEqual(g.flat(), Array.from({ length: n }, (_, i) => i)); assert.ok(g.every((x) => x.length >= 1 && x.length <= MAX_OPEN)); }
  assert.deepEqual(joinGroups(7), [[0, 1, 2], [3, 4], [5, 6]]);
});
test("a clip begins a little before its line, the first at 0", () => {
  assert.deepEqual(clipStarts([4, 5, 3], 0.35).map((x) => +x.toFixed(2)), [0, 3.65, 8.65]);
  assert.deepEqual(clipStarts([4, 5, 3], 0), [0, 4, 9]);
});
test("graph", () => {
  assert.match(xfadeGraph([0, 3.65], { fps: 30, xf: 0.4, size: "1080:1920" }), /\[v0\]\[v1\]xfade=transition=fade:duration=0\.4:offset=3\.65\[j\];$/);
  assert.match(xfadeGraph([0], { fps: 30, xf: 0.4, size: "1080:1920", label: "z" }), /settb=AVTB\[z\];$/);
});
test("no ffmpeg run opens more than the limit, and the timing stays the same", async () => {
  for (let n = 1; n <= 7; n++) {
    const starts = clipStarts(Array(n).fill(5), 0.35), runs = [];
    const j = await joinClips(async (a) => { runs.push(a); }, Array.from({ length: n }, (_, i) => ["-i", `c${i}`]), starts, { fps: 30, xf: 0.4, size: "1080:1920", codec: [], file: (k) => `j${k}` });
    assert.ok(j.inputs.length <= MAX_OPEN); assert.equal(j.inputs.length, j.starts.length); assert.equal(j.starts[0], 0);
    for (const r of runs) assert.ok(r.filter((x) => x === "-i").length <= MAX_OPEN);
    if (n <= MAX_OPEN) assert.equal(runs.length, 0);
    if (n === 7) { assert.equal(runs.length, 3); assert.deepEqual(j.starts, [0, starts[3], starts[5]]); }
  }
});
