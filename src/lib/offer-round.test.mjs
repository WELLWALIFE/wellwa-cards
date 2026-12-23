// Run: node --test src/lib/offer-round.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const m = await jiti.import("./offer-round.ts");

/** Send the same words until the plan says stop; returns every index reached, in order. */
function run(total, text = "Diwali offer: 10% off this week") {
  let prev = null, now = 1_000_000; const got = []; const lefts = [];
  for (let n = 0; n < 20; n++) {
    const p = m.planOffer(prev, text, total, now);
    if (!p.ok) { assert.equal(p.why, "done"); break; }
    for (let i = p.from; i < p.from + p.planned; i++) got.push(i);
    lefts.push(p.left); prev = p.round; now = p.round.busyUntil + 1;
  }
  return { got, lefts };
}

test("200 customers: two sends, everyone once, then it stops", () => {
  const { got, lefts } = run(200);
  assert.equal(got.length, 200); assert.equal(new Set(got).size, 200);
  assert.deepEqual(lefts, [50, 0]);
});
test("400 customers: three sends, everyone once", () => {
  const { got, lefts } = run(400);
  assert.equal(got.length, 400); assert.equal(new Set(got).size, 400);
  assert.deepEqual(lefts, [250, 100, 0]);
});
test("100 customers: one send, nothing left, a repeat is refused", () => {
  const { got, lefts } = run(100);
  assert.equal(got.length, 100); assert.deepEqual(lefts, [0]);
});
test("new words start from the first customer", () => {
  const a = m.planOffer(null, "Offer A for you", 400, 0);
  const b = m.planOffer(a.round, "Offer B for you", 400, a.round.busyUntil + 1);
  assert.equal(b.ok, true); assert.equal(b.from, 0); assert.equal(b.planned, 150);
});
test("the same words with other spacing or case are the same message", () => {
  assert.equal(m.offerKey("  Diwali   OFFER \n today "), m.offerKey("diwali offer today"));
  assert.notEqual(m.offerKey("diwali offer today"), m.offerKey("diwali offer tomorrow"));
});
test("a send while the last one is still going out is refused", () => {
  const a = m.planOffer(null, "Offer A for you", 400, 0);
  const b = m.planOffer(a.round, "Offer A for you", 400, 60_000);
  assert.equal(b.ok, false); assert.equal(b.why, "busy"); assert.ok(b.waitMin >= 1);
  assert.equal(m.planOffer(a.round, "Another message", 400, 60_000).ok, false);
});
test("customers added after a finished round are reached by the same words", () => {
  const a = m.planOffer(null, "Offer A for you", 100, 0);
  const b = m.planOffer(a.round, "Offer A for you", 120, a.round.busyUntil + 1);
  assert.equal(b.ok, true); assert.equal(b.from, 100); assert.equal(b.planned, 20); assert.equal(b.left, 0);
});
test("stored rounds: junk is ignored", () => {
  assert.equal(m.readOfferRound(null), null); assert.equal(m.readOfferRound({ next: 5 }), null);
  assert.deepEqual(m.readOfferRound({ key: "k", next: "7", busyUntil: "x" }), { key: "k", next: 7, busyUntil: 0 });
});
