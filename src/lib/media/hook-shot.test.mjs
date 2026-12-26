// Run: node --test src/lib/media/hook-shot.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../../", import.meta.url).pathname } });
const { hookShotIn, asksHookShot } = await jiti.import("./hook-shot.ts");

const frame = "https://abc.supabase.co/storage/v1/object/public/media/poster/u1/first.jpg";
const prompt = "Clear water starts to flow from the hose into the glass.";
const yes = { template: true, hook: true, own: true };

test("kept for the owner's own account on a product video with the opening on", () => {
  assert.deepEqual(hookShotIn({ frame, prompt }, yes), { frame, prompt });
});

test("dropped for everybody else", () => {
  assert.equal(hookShotIn({ frame, prompt }, { ...yes, own: false }), undefined);
});

test("dropped on another kind of video, or with the opening off", () => {
  assert.equal(hookShotIn({ frame, prompt }, { ...yes, template: false }), undefined);
  assert.equal(hookShotIn({ frame, prompt }, { ...yes, hook: false }), undefined);
});

test("only a picture from our own storage", () => {
  for (const bad of ["https://evil.example/a.jpg", "http://abc.supabase.co/storage/v1/object/public/media/a.jpg", "https://abc.supabase.co/storage/v1/object/public/other/a.jpg", "https://abc.supabase.co/storage/v1/object/public/media/a b.jpg", "", 5, null])
    assert.equal(hookShotIn({ frame: bad, prompt }, yes), undefined, String(bad));
  assert.equal(hookShotIn({ frame: frame + "?" + "x".repeat(400), prompt }, yes), undefined);
});

test("a real instruction is needed, tidied and cut to 1500 letters", () => {
  assert.equal(hookShotIn({ frame, prompt: "water" }, yes), undefined);
  assert.equal(hookShotIn({ frame }, yes), undefined);
  const got = hookShotIn({ frame, prompt: `  Water   flows\n into the glass.  ${"x".repeat(3000)}` }, yes);
  assert.ok(got.prompt.startsWith("Water flows into the glass. x"));
  assert.equal(got.prompt.length, 1500);
});

test("not an object → nothing", () => {
  for (const bad of [null, undefined, "yes", 1, true, [frame, prompt]]) {
    assert.equal(hookShotIn(bad, yes), undefined);
    assert.equal(asksHookShot(bad), false);
  }
  assert.equal(asksHookShot({}), true);
});
