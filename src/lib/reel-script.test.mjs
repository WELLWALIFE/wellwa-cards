// Run: node --test src/lib/reel-script.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const S = await createJiti(import.meta.url).import("./reel-script.ts");
const HI = "क्या आपके घर का पानी सच में साफ़ है? Wellwa Aura हर गिलास में देता है ताज़ा alkaline पानी। पूरे परिवार के लिए, हर दिन, एक बटन पर। घर पर मुफ़्त demo के लिए आज ही call करें।";

test("the owner's words are never changed", () => {
  for (const t of [HI, "एक ही लाइन", "Price ₹2.5 only. Visit wellwa.com today! ok", Array.from({ length: 65 }, (_, i) => `w${i}`).join(" "), "a. b. c. d. e. f. g. h. i. j."])
    assert.equal(S.splitScript(t).join(" "), t.replace(/\s+/g, " ").trim());
});
test("15-20 seconds of words make 4-5 scenes, never more than 6", () => {
  const p = S.splitScript(HI); assert.ok(p.length >= 4 && p.length <= 6, String(p.length));
  assert.equal(S.splitScript("a. b. c. d. e. f. g. h. i. j.").length, 6);
  // five full sentences are five scenes: none is broken in the middle
  assert.deepEqual(S.splitScript("क्या आपके घर का पानी सच में साफ़ है? Wellwa Aura हर गिलास में देता है ताज़ा alkaline पानी। एक बटन दबाइए, और पानी तैयार। पूरे परिवार के लिए, हर दिन। घर पर demo के लिए आज ही call कीजिए।").map((x) => /[।?]$/.test(x)), [true, true, true, true, true]);
  assert.deepEqual(S.splitScript("  "), []);
  assert.equal(S.splitScript("नमस्ते दोस्तों").length, 1);
});
test("text at the word limit gives lines that are all allowed", () => {
  const t = Array.from({ length: S.REEL_MAX_WORDS }, (_, i) => `शब्द${i}`).join(" ");
  assert.equal(S.scriptProblem(S.splitScript(t)), "");
  assert.equal(S.scriptProblem([t]), "line"); assert.equal(S.scriptProblem([" "]), "empty");
  assert.equal(S.scriptProblem(Array(6).fill("a ".repeat(15))), "long");
});
test("length follows the words, never below the chosen one", () => {
  assert.equal(S.lengthFor(["एक दो तीन"]), 10);
  assert.equal(S.lengthFor(["एक दो तीन"], "", 20), 20);
  assert.equal(S.lengthFor(Array(6).fill("a b c d e f g h i j k")), 30);
  assert.ok([15, 20].includes(S.lengthFor(S.splitScript(HI))));
});
test("an AI-written reel of the asked length keeps its price", () => {
  for (const sec of [10, 15, 20, 30])
    assert.equal(S.lengthFor(Array(S.scenesFor(sec)).fill(Array(S.wordsPerScene(sec)).fill("a").join(" ")), "a b c d e f", sec), sec);
});
test("only this owner's own AI pictures count as made", () => {
  const u = "https://x.supabase.co/storage/v1/object/public/media/poster/U1/reel-pic-1.jpg";
  assert.ok(S.isReelPicture(u, "U1")); assert.ok(!S.isReelPicture(u, "U2")); assert.ok(!S.isReelPicture(null, "U1"));
});
test("the AI's cleaned-up words: no number lost or invented, never a longer reel", () => {
  const raw = "hamara machine 5 plate ka hai aur 5,000 ghar me laga hai to aap bhi lagwa lo", ok = ["हमारी 5 plate वाली machine", "5000 घरों में लग चुकी है।", "अब आपकी बारी है।"];
  assert.equal(S.polishProblem(raw, ok), "");
  assert.equal(S.polishProblem("५ साल की warranty मिलेगी आपको", ["पूरे 5 साल की warranty।"]), "");
  assert.equal(S.polishProblem(raw, ["हमारी 5 plate वाली machine", "घरों में लग चुकी है, अब आपकी बारी है।"]), "number");
  assert.equal(S.polishProblem(raw, [...ok, "10 साल चले।"]), "number");
  assert.equal(S.polishProblem(raw, []), "words"); assert.equal(S.polishProblem(raw, ["", "a"]), "words");
  assert.equal(S.polishProblem(raw, ["5 5000"]), "length");
  assert.equal(S.polishProblem("एक दो तीन", Array(5).fill("एक दो तीन चार पाँच छह सात आठ")), "length");
  // too long for a reel: it may be shortened, and a number may go
  const long = Array.from({ length: 120 }, (_, i) => (i === 7 ? "25" : "शब्द")).join(" ");
  assert.equal(S.polishProblem(long, Array(6).fill("यह एक छोटी और साफ़ लाइन है।")), "");
});
