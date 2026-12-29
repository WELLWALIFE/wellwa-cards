// Run: node --test src/lib/staff-limits.test.mjs
// Per-staff limits (src/lib/staff-limits.ts): discount up to X, see purchase cost. Pure.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const m = await jiti.import("./staff-limits.ts");

test("cleanLimits keeps a percent as basis points and the cost switch; nothing → null", () => {
  assert.deepEqual(m.cleanLimits({ discount_pct: "7.5", see_cost: true }), { discount_bp: 750, see_cost: true });
  assert.deepEqual(m.cleanLimits({ discount_bp: 20000 }), { discount_bp: 10000 });
  assert.equal(m.cleanLimits({ discount_pct: "", see_cost: "yes" }), null);
  assert.equal(m.cleanLimits(null), null);
});
test("discountBpFor: the person's own, else the shop's; rightsWithLimits adds cost once", () => {
  assert.equal(m.discountBpFor({ discount_bp: 0 }, 500), 0);
  assert.equal(m.discountBpFor(null, 500), 500);
  assert.deepEqual(m.rightsWithLimits(["bill"], { see_cost: true }), ["bill", "cost"]);
  assert.deepEqual(m.rightsWithLimits(["bill", "cost"], { see_cost: true }), ["bill", "cost"]);
  assert.deepEqual(m.rightsWithLimits(["bill"], null), ["bill"]);
  assert.equal(m.limitsWords({ discount_bp: 750, see_cost: true }, false), "discount up to 7.5% · sees purchase cost");
});
