// Run: node --test src/lib/site-heads.test.mjs
// The sections' own heading words (lib/site-heads.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const { cleanHeads, headsOf, withHead, HEAD_LIMITS } = await jiti.import("./site-heads.ts");

test("nothing stored, or rubbish: no setting at all (the design's own words)", () => {
  for (const v of [undefined, null, "", 3, [], {}, { gallery: {} }, { gallery: { title: "   " } }, { hero: { title: "x" } }, { faq: "x" }]) assert.equal(cleanHeads(v), null);
  assert.equal(headsOf({}), null);
  assert.equal(headsOf({ site: { enabled: true } }), null);
});
test("only the listed sections and fields; words trimmed, spaces joined, capped", () => {
  assert.deepEqual(cleanHeads({ gallery: { kicker: " Our  work ", title: "See it", line: "", evil: 1 }, services: { title: "x" }, faq: { line: "Ask  us" } }),
    { gallery: { kicker: "Our work", title: "See it" }, faq: { line: "Ask us" } });
  const c = cleanHeads({ proof: { kicker: "k".repeat(99), title: "t".repeat(99), line: "l".repeat(999) } }).proof;
  assert.deepEqual([c.kicker.length, c.title.length, c.line.length], [HEAD_LIMITS.kicker, HEAD_LIMITS.title, HEAD_LIMITS.line]);
});
test("one section changed in the editor: the others stay; an emptied section leaves; nothing left = null", () => {
  const a = withHead(null, "faq", { title: "Questions" });
  assert.deepEqual(a, { faq: { title: "Questions" } });
  const b = withHead(a, "gallery", { kicker: "Photos " });
  assert.deepEqual(b, { faq: { title: "Questions" }, gallery: { kicker: "Photos " } });   // typing keeps its space
  assert.deepEqual(withHead(b, "gallery", { kicker: "" }), { faq: { title: "Questions" } });
  assert.equal(withHead(a, "faq", { title: "" }), null);
  assert.deepEqual(headsOf({ site: { enabled: true, heads: b } }), { faq: { title: "Questions" }, gallery: { kicker: "Photos" } });
});

const { galleryMax } = await jiti.import("./site-heads.ts");
const { textSlotTarget } = await jiti.import("./slot-target.ts");
test("typing on the footer line: the owner's own line when one is set, else the tagline as before", () => {
  const a = { tagline: "Old tag", pages: [], site: { enabled: true } };
  assert.equal(textSlotTarget(a, "footer.lede").write(a, "New tag").tagline, "New tag");
  const b = { tagline: "Old tag", pages: [], site: { enabled: true, heads: { footer: { line: "Since 1990" } } } };
  const t = textSlotTarget(b, "footer.lede"); assert.equal(t.value, "Since 1990");
  const n = t.write(b, "Since  1991 "); assert.equal(n.site.heads.footer.line, "Since 1991"); assert.equal(n.tagline, "Old tag");
});
test("the closing strip, the footer's one line, and each section's own switch", () => {
  assert.deepEqual(cleanHeads({ cta: { kicker: "Hello", title: "Call us", line: "Any time" }, footer: { kicker: "x", title: "y", line: " Since 1990 " } }),
    { cta: { kicker: "Hello", title: "Call us", line: "Any time" }, footer: { line: "Since 1990" } });
  assert.deepEqual(cleanHeads({ gallery: { count: 6 }, proof: { avg: "off" }, faq: { ask: "off" } }), { gallery: { count: 6 }, proof: { avg: "off" }, faq: { ask: "off" } });
  // a switch on the wrong section, or a value not listed, is dropped
  assert.equal(cleanHeads({ gallery: { count: 5, avg: "off" }, proof: { ask: "off", count: 6 }, faq: { avg: "off" }, visit: { ask: "off" } }), null);
  assert.deepEqual(withHead({ faq: { ask: "off" } }, "faq", { ask: undefined }), null);
});
test("gallery: the owner's count only lowers the design's own limit", () => {
  assert.equal(galleryMax({}, 18), 18);
  assert.equal(galleryMax({ site: { enabled: true, heads: { gallery: { count: 6 } } } }, 18), 6);
  assert.equal(galleryMax({ site: { enabled: true, heads: { gallery: { count: 12 } } } }, 9), 9);
});
