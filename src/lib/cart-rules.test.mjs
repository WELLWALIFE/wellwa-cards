// Run: node --test src/lib/cart-rules.test.mjs
// Coupons and delivery of a website's cart (src/lib/cart-rules.ts): only sound rules are kept; a code works when known, in date and above
// its minimum; delivery is free from the free line, counted after the discount; the lines for the order text.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const R = await jiti.import("./cart-rules.ts");

const rules = R.cleanRules({
  coupons: [
    { code: "save10", kind: "pct", value: 10, min: 500, until: "2027-01-31", cap: 200 },
    { code: "FLAT50", kind: "flat", value: "50", min: 0, until: "" },
    { code: "x", kind: "pct", value: 10 }, { code: "SAVE10", kind: "pct", value: 20 }, { code: "BAD", kind: "pct", value: 150 }, { code: "ZERO", kind: "flat", value: 0 },
  ],
  delivery: { charge: 40, free: 499, pincodes: ["302001", "302 002", "abc", "302001"], note: "  Delivered in 2 days " },
});

test("only sound rules are kept: codes in capitals, no doubles, percent within 100, something off", () => {
  assert.deepEqual(rules.coupons.map((c) => c.code), ["SAVE10", "FLAT50"]);
  assert.deepEqual(rules.coupons[1], { code: "FLAT50", kind: "flat", value: 50, min: 0, until: "", cap: 0 });
  assert.deepEqual(rules.delivery, { charge: 40, free: 499, pincodes: ["302001", "302002"], note: "Delivered in 2 days" });
  assert.equal(R.cleanRules(null), null);
  assert.equal(R.cleanRules({ coupons: [], delivery: { charge: 0, free: 0, pincodes: [], note: "" } }), null, "nothing useful = no rules");
  assert.ok(R.cleanRules({ delivery: { charge: 30 } }));
  assert.equal(R.cleanCode(" save-10 "), "SAVE10");
});

test("a coupon: known, in date, above the minimum; percent capped; flat never more than the cart", () => {
  const ok = R.applyRules(rules, 1000, "save10", "2026-12-29");
  assert.equal(ok.coupon.code, "SAVE10"); assert.equal(ok.discount, 100); assert.equal(ok.why, "");
  assert.equal(R.applyRules(rules, 5000, "SAVE10", "2026-12-29").discount, 200, "capped");
  assert.equal(R.applyRules(rules, 400, "SAVE10", "2026-12-29").why, "min");
  assert.equal(R.applyRules(rules, 1000, "SAVE10", "2027-02-01").why, "expired");
  assert.equal(R.applyRules(rules, 1000, "NOPE", "2026-12-29").why, "unknown");
  assert.equal(R.applyRules(rules, 0, "FLAT50", "2026-12-29").why, "nothing");
  assert.equal(R.applyRules(rules, 30, "FLAT50", "2026-12-29").discount, 30, "never below zero");
  assert.equal(R.applyRules(null, 1000, "SAVE10", "2026-12-29").why, "unknown");
  assert.equal(R.applyRules(rules, 1000, "", "2026-12-29").coupon, null);
});

test("delivery: charged below the free line, counted after the discount, open when nothing is priced, outside a pincode list", () => {
  assert.equal(R.applyRules(rules, 300, "", "2026-12-29").delivery, 40);
  assert.equal(R.applyRules(rules, 600, "", "2026-12-29").delivery, 0);
  const a = R.applyRules(rules, 520, "FLAT50", "2026-12-29");   // 520 − 50 = 470 < 499 → charged
  assert.equal(a.delivery, 40); assert.equal(a.payable, 510);
  const z = R.applyRules(rules, 0, "", "2026-12-29");
  assert.equal(z.deliveryOpen, true); assert.equal(z.delivery, 0); assert.equal(z.payable, 0);
  assert.equal(R.applyRules(rules, 300, "", "2026-12-29", "302001").outside, false);
  assert.equal(R.applyRules(rules, 300, "", "2026-12-29", "110001").outside, true);
  assert.equal(R.applyRules(rules, 300, "", "2026-12-29", "").outside, false, "no pincode typed = not refused");
  assert.equal(R.applyRules(R.cleanRules({ delivery: { charge: 30, free: 0 } }), 5000, "", "2026-12-29").delivery, 30, "never free when no free line");
});

test("the lines for the order text and the words of the cart", () => {
  const a = R.applyRules(rules, 520, "FLAT50", "2026-12-29");
  assert.deepEqual(R.rulesLines(a, false), ["Coupon FLAT50: −₹50", "Delivery: ₹40", "To pay: ₹510"]);
  assert.deepEqual(R.rulesLines(a, true)[2], "देना है: ₹510");
  assert.deepEqual(R.rulesLines(R.applyRules(rules, 600, "", "2026-12-29"), false), [], "free delivery, no coupon: nothing to add");
  assert.equal(R.couponSay("min", rules.coupons[0], false), "This coupon works on orders above ₹500.");
  assert.equal(R.couponSay("", null, true), "");
  assert.equal(R.deliverySay(rules.delivery, false), "Free delivery above ₹499, ₹40 below it · 2 pincodes served · Delivered in 2 days");
  assert.equal(R.deliverySay(R.cleanRules({ delivery: { charge: 0, note: "Pick-up only" } }).delivery, true), "Delivery free · Pick-up only");
});

test("the owner's text form: one coupon a line, both ways", () => {
  const cs = R.couponsFromText("SAVE10 10% min 500 till 2027-01-31 max 200\nflat50 ₹50\nbad line\nX 5%");
  assert.deepEqual(cs, [{ code: "SAVE10", kind: "pct", value: 10, min: 500, until: "2027-01-31", cap: 200 }, { code: "FLAT50", kind: "flat", value: 50, min: 0, until: "", cap: 0 }]);
  assert.equal(R.couponsToText(cs), "SAVE10 10% min 500 till 2027-01-31 max 200\nFLAT50 ₹50");
  assert.deepEqual(R.couponsFromText(R.couponsToText(cs)), cs);
  assert.deepEqual(R.couponsFromText(""), []);
});
