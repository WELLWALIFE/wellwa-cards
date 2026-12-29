// Run: node --test src/lib/ads-ab.test.mjs
// A/B posters and the plain-words result (src/lib/ads-ab.ts). Pure.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const m = await jiti.import("./ads-ab.ts");

test("pickWinner: too early, no results, a clear winner, a tie", () => {
  assert.equal(m.pickWinner({ spend: 20, results: 1 }, { spend: 30, results: 0 }), null);
  assert.equal(m.pickWinner({ spend: 200, results: 0 }, { spend: 200, results: 0 }), null);
  assert.equal(m.pickWinner({ spend: 200, results: 0 }, { spend: 200, results: 3 }), "b");
  assert.equal(m.pickWinner({ spend: 200, results: 10 }, { spend: 200, results: 4 }), "a");
  assert.equal(m.pickWinner({ spend: 200, results: 10 }, { spend: 190, results: 10 }), null, "within 10 % is a tie");
});
test("abDecideAt = start + days", () => {
  assert.equal(m.abDecideAt("2026-12-29T00:00:00Z", 3), Date.parse("2027-01-01T00:00:00Z"));
  assert.ok(Number.isNaN(m.abDecideAt(null, 3)));
});
test("resultWords: early, none, good, costly — in both languages", () => {
  assert.equal(m.resultWords(10, 0, "chats", false), "Too early to tell — give it a day or two.");
  assert.equal(m.resultWords(200, 0, "chats", true), "₹200 खर्च, अभी कोई chat नहीं — photo या शब्द बदलकर देखें।");
  assert.equal(m.resultWords(500, 15, "chats", true), "₹500 खर्च, 15 chats, ₹33 प्रति chat — अच्छा चल रही है 👍");
  assert.equal(m.resultWords(500, 12, "chats", true), "₹500 खर्च, 12 chats, ₹42 प्रति chat — ठीक है");
  assert.equal(m.resultWords(500, 4, "chats", false), "₹500 spent, 4 chats, ₹125 per chat — costly — try another picture");
  assert.equal(m.verdictOf(300, 20, "clicks"), "ok");
});
test("abWords: running, and the winner", () => {
  const now = Date.parse("2026-12-29T00:00:00Z");
  assert.equal(m.abWords({ winner: "", decideAt: now + 2 * 86400_000 }, false, now), "Both posters are running — in 2 days the cheaper one stays.");
  assert.equal(m.abWords({ winner: "b", a: { spend: 200, results: 2 }, b: { spend: 200, results: 8 }, decideAt: now }, false, now), "Poster B won (₹25 per result vs ₹100) — the other is paused.");
});
