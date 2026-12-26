import test from "node:test";
import assert from "node:assert/strict";
import { hookShotOf, SHOT_MODEL, SHOT_SEC, SHOT_RES } from "./hook-shot.mjs";

const frame = "https://x.supabase.co/storage/v1/object/public/media/poster/u/first.jpg";
const prompt = "Clear water starts to flow from the hose into the glass.";

test("a job without a filmed opening gets none", () => {
  assert.equal(hookShotOf({}), null);
  assert.equal(hookShotOf(null), null);
  assert.equal(hookShotOf({ hook: true }), null);
  assert.equal(hookShotOf({ hookShot: "yes" }), null);
  assert.equal(hookShotOf({ hookShot: [frame, prompt] }), null);
});

test("picture and action are both needed", () => {
  assert.equal(hookShotOf({ hookShot: { frame } }), null);
  assert.equal(hookShotOf({ hookShot: { prompt } }), null);
  assert.equal(hookShotOf({ hookShot: { frame, prompt: "water" } }), null);
  assert.deepEqual(hookShotOf({ hookShot: { frame, prompt } }), { frame, prompt });
});

test("only a full web address, no spaces, not endless", () => {
  assert.equal(hookShotOf({ hookShot: { frame: "ftp://x/a.jpg", prompt } }), null);
  assert.equal(hookShotOf({ hookShot: { frame: "/local/a.jpg", prompt } }), null);
  assert.equal(hookShotOf({ hookShot: { frame: 7, prompt } }), null);
  assert.equal(hookShotOf({ hookShot: { frame: "https://x/a b.jpg", prompt } }), null);
  assert.equal(hookShotOf({ hookShot: { frame: "https://x/" + "a".repeat(400), prompt } }), null);
});

test("only the tall video is filmed", () => {
  const inp = { hookShot: { frame, prompt } };
  assert.ok(hookShotOf(inp, "reel"));
  assert.equal(hookShotOf(inp, "square"), null);
  assert.equal(hookShotOf(inp, "wide"), null);
});

test("the action is tidied and cut to 1500 letters", () => {
  const got = hookShotOf({ hookShot: { frame: `  ${frame} `, prompt: `  Water   flows\n into the   glass, slowly.  ${"x".repeat(3000)}` } });
  assert.equal(got.frame, frame);
  assert.ok(got.prompt.startsWith("Water flows into the glass, slowly. x"));
  assert.equal(got.prompt.length, 1500);
});

test("three seconds at 720p on the current model", () => {
  assert.equal(SHOT_SEC, 3);
  assert.equal(SHOT_RES, "720p");
  assert.equal(SHOT_MODEL, "gemini-omni-1.2-flash");
});
