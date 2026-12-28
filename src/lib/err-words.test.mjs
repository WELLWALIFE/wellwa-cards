// Run: node --test src/lib/err-words.test.mjs
// The page of a tool that did not get its data says why in the reader's language and shows the way on. The server's own sentences are read
// from its files: when somebody rewrites one of them, this test tells that the page no longer knows it (that is how the button was lost).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const { errWords } = await jiti.import("./err-words.ts");
const src = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("without a plan: every tool says so in both languages and leads to the plans", () => {
  const said = [["lib/mobile-server.ts", /error: "([^"]+)", code: "plan_needed"/], ["app/api/biz/route.ts", /error: "([^"]+)", code: "plan_needed"/], ["app/api/biz/paper/route.ts", /bad\("([^"]+)", 403, "plan_needed"\)/]]
    .map(([f, re]) => re.exec(src(f))?.[1]);
  for (const err of said) {
    assert.ok(err, "the server's sentence was not found");
    const en = errWords(err, false), hi = errWords(err, true);
    assert.deepEqual([en.to?.href, hi.to?.href], ["/poster/plan", "/poster/plan"], err);
    assert.match(en.text, /opens with the Growth Plan\.$/);
    assert.match(hi.text, /Growth Plan के साथ खुलता है।$/);
    assert.doesNotMatch(err + en.text, /More →/);
  }
  assert.equal(errWords(said[0], true).text, "बिल और हिसाब Growth Plan के साथ खुलता है।");
});

test("a module that Shubhora switches on: its name in the reader's language, and My Shop", () => {
  const line = /error: `([^`]+)`,\s*code: "addon_off"/.exec(src("lib/addons-server.ts").replace(/\r/g, ""))?.[1];
  assert.ok(line);
  const err = line.replace(/\$\{[^}]+\}/, "Jewellery shop (billing, rate, old gold)");
  const en = errWords(err, false), hi = errWords(err, true);
  assert.equal(en.text, "Jewellery shop (billing, rate, old gold) is switched on by Shubhora, shop by shop.");
  assert.equal(en.to.href, "/poster/dukaan");
  assert.equal(hi.text, "Jewellery shop (बिल, रेट, पुराना सोना): इसे हर दुकान के लिए Shubhora चालू करता है।");
});

test("no internet and a page that did not open: once more", () => {
  for (const e of ["No internet.", "No internet. Saved bills open when the network is back.", "Could not load.", "Could not load. Please try again.", "इंटरनेट नहीं है।"]) {
    assert.equal(errWords(e, true).again, true, e); assert.equal(errWords(e, false).again, true, e);
    assert.match(errWords(e, true).text, /[ऀ-ॿ]/); assert.equal(errWords(e, true).to, undefined);
  }
});

test("what is not allowed or not there, in Hindi too; any other sentence stays as it is", () => {
  assert.equal(errWords("You do not have the right to see reports. Ask the owner (Settings → Staff).", true).text, "आपके login को इसकी इजाज़त नहीं है। Owner से कहें (Settings → Staff)।");
  assert.equal(errWords("Bill not found.", true).text, "बिल नहीं मिला।");
  assert.equal(errWords("Not found.", true).text, "यह नहीं मिला।");
  assert.equal(errWords("Bill not found.", false).text, "Bill not found.");
  assert.deepEqual(errWords("GST is off in the settings.", true), { text: "GST is off in the settings." });
});
