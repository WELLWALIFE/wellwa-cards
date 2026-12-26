// Run: node --test src/lib/credit-ledger.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const L = await createJiti(import.meta.url).import("./credit-ledger.ts");
const row = (delta, reason, at) => ({ delta, reason, at });

test("a reason in plain words, in both languages; what came back is said", () => {
  assert.deepEqual(L.ledgerLine("reel"), { emoji: "🎬", en: "Reel", hi: "Reel", back: false });
  assert.equal(L.ledgerLine("photoshoot-refund").back, true); assert.equal(L.ledgerLine("photoshoot-refund").en, "Product photoshoot");
  assert.equal(L.ledgerLine("purchase").en, "Credits bought"); assert.equal(L.ledgerLine("ad-video:abc-123").en, "Product video / ad");
  assert.equal(L.ledgerLine("some_new-thing").en, "some new thing"); assert.equal(L.ledgerLine("").en, "credits");
});

test("months follow India's clock, newest first as given", () => {
  assert.equal(L.monthKey("2026-11-30T19:00:00Z"), "2026-12"); assert.equal(L.monthKey("x"), "");
  const g = L.byMonth([row(-5, "reel", "2026-12-26T10:00:00Z"), row(-5, "reel", "2026-12-02T10:00:00Z"), row(50, "purchase", "2026-11-20T10:00:00Z")]);
  assert.deepEqual(g.map((x) => [x.key, x.rows.length]), [["2026-12", 2], ["2026-11", 1]]);
});

test("this month: a video that failed counts nothing; bought and given count as added; a list cut short claims nothing", () => {
  const now = Date.parse("2026-12-27T06:00:00Z");
  const rows = [row(-32, "reel", "2026-12-26T10:00:00Z"), row(20, "ad-refund", "2026-12-25T14:00:00Z"), row(-20, "ad-video", "2026-12-25T13:00:00Z"), row(100, "purchase", "2026-12-20T13:00:00Z"), row(-9, "reel", "2026-11-20T13:00:00Z")];
  assert.deepEqual(L.thisMonth(rows, now), { used: 32, added: 100 });
  assert.deepEqual(L.thisMonth([], now), { used: 0, added: 0 });
  assert.equal(L.thisMonth(rows.slice(0, 4), now, 4), null);
});
