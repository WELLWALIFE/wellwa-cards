// Run: node --test src/lib/slot-ai.test.mjs
// On-page editor round 3: AI for one slot — the prompt carries the slot's limit, and the versions are made safe (lib/slot-ai.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const ai = await jiti.import("./slot-ai.ts");

test("the prompt names the slot, its limit, the language and the no-invention rule", () => {
  const p = ai.slotAiPrompt({ slot: "hero.title", words: "Your family doctor", ask: "Shorter", lang: "hi", company: "TEST Clinic", trade: "Doctor", city: "Rewari" });
  assert.equal(p.max, 70);
  assert.match(p.system, /at most 70 characters/);
  assert.match(p.system, /never add a number/);
  assert.match(p.user, /Hindi/);
  assert.match(p.user, /TEST Clinic/);
});

test("versions: cut to the limit at a word, quotes off, no repeats, not the original, at most three", () => {
  const out = ai.cleanSlotOptions({ options: ['"Care close to home"', "Care close to home", "Your family doctor", "A".repeat(10) + " " + "b".repeat(80), "Fourth one", "Fifth"] }, { max: 40, source: "Your family doctor", original: "Your family doctor" });
  assert.equal(out[0], "Care close to home");
  assert.equal(out.length, 3);
  assert.ok(out.every((s) => Array.from(s).length <= 40));
  assert.ok(!out.includes("Your family doctor"), "the original is not offered back");
});

test("a made-up number is dropped; numbers the owner wrote are kept", () => {
  const out = ai.cleanSlotOptions(["Open since 2015 in Rewari", "Trusted by 5000+ families", "Open 10am to 8pm"], { max: 80, source: "Since 2015. Mon–Sat 10am–8pm. TEST Clinic, Rewari" });
  assert.deepEqual(out, ["Open since 2015 in Rewari", "Open 10am to 8pm"]);
});

test("odd answers give no versions instead of breaking", () => {
  assert.deepEqual(ai.cleanSlotOptions(null, { max: 40, source: "" }), []);
  assert.deepEqual(ai.cleanSlotOptions({ options: [1, {}, ""] }, { max: 40, source: "" }), []);
});
