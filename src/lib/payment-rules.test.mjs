// Run: node --test src/lib/payment-rules.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const R = await jiti.import("./payment-rules.ts");
const U = "11111111-2222-3333-4444-555555555555";

test("orderKind: each order our server makes is known by its own notes", () => {
  assert.deepEqual(R.orderKind({ flex: "ab12cd34", owner_id: U, kind: "plan" }), { kind: "flex", code: "ab12cd34", ownerId: U });
  assert.deepEqual(R.orderKind({ plan: "card", owner_id: U, card: "1" }), { kind: "billing", ownerId: U, plan: "card", tier: "", card: true });
  assert.deepEqual(R.orderKind({ plan: "saas:starter", owner_id: U, saas: "starter" }), { kind: "billing", ownerId: U, plan: "saas:starter", tier: "starter", card: false });
  assert.deepEqual(R.orderKind({ plan: "pro", owner_id: U }), { kind: "billing", ownerId: U, plan: "pro", tier: "", card: false });
  assert.deepEqual(R.orderKind({ user_id: U, credits: "50" }), { kind: "credits", ownerId: U, credits: "50" });
  assert.deepEqual(R.orderKind({ user_id: U, product: "advanced-site", growth: "1" }), { kind: "advanced", ownerId: U, growth: true });
  assert.deepEqual(R.orderKind({ user_id: U, plan: "business" }), { kind: "poster", ownerId: U, plan: "business" });
});

test("orderKind: what is not ours is nothing", () => {
  for (const n of [null, undefined, [], "x", {}, { owner_id: U, saas: "growth" }, { owner_id: U, saas: "growth", premium: "1" }, { bill_id: "b1" }, { user_id: "not-a-uuid", credits: "50" }, { plan: "card", owner_id: "x" }, { flex: "ab12cd34" }, { flex: "bad code!", owner_id: U }, { user_id: U }, { user_id: U, plan: "team" }]) {
    assert.equal(R.orderKind(n), null, JSON.stringify(n));
  }
});

test("orderKind: a card order's saas note is not a tier", () => {
  assert.equal(R.orderKind({ plan: "card", owner_id: U, saas: "pro" }).tier, "");
});

test("paymentProblem: only a payment of this order, for its amount, in a paid state", () => {
  const order = { id: "order_1", amount: 149900, currency: "INR" };
  const pay = { order_id: "order_1", amount: 149900, status: "captured" };
  assert.equal(R.paymentProblem(order, pay, "order_1"), "");
  assert.equal(R.paymentProblem(order, { ...pay, status: "authorized" }, "order_1"), "");
  assert.equal(R.paymentProblem({ ...order, amount: "149900" }, pay, "order_1"), "");
  assert.ok(R.paymentProblem(order, { ...pay, order_id: "order_2" }, "order_1"));
  assert.ok(R.paymentProblem(order, { ...pay, amount: 100 }, "order_1"));
  assert.ok(R.paymentProblem(order, { ...pay, status: "failed" }, "order_1"));
  assert.ok(R.paymentProblem(order, { ...pay, status: "created" }, "order_1"));
  assert.ok(R.paymentProblem(order, { ...pay, status: "refunded" }, "order_1"));
  assert.ok(R.paymentProblem({ ...order, currency: "USD" }, pay, "order_1"));
  assert.ok(R.paymentProblem({ ...order, id: "order_9" }, pay, "order_1"));
  assert.ok(R.paymentProblem({ ...order, amount: 0 }, { ...pay, amount: 0 }, "order_1"));
  assert.ok(R.paymentProblem(null, pay, "order_1"));
  assert.ok(R.paymentProblem(order, null, "order_1"));
  assert.ok(R.paymentProblem(order, { amount: 149900, status: "captured" }, "order_1"));
});

test("webhookClass: paid orders, mandates, refunds, disputes — everything else is ignored", () => {
  assert.equal(R.webhookClass("payment.captured"), "paid");
  assert.equal(R.webhookClass("order.paid"), "paid");
  assert.equal(R.webhookClass("subscription.charged"), "subscription");
  assert.equal(R.webhookClass("refund.processed"), "refund");
  assert.equal(R.webhookClass("payment.dispute.created"), "dispute");
  for (const e of ["", "payment.failed", "payment.authorized", "invoice.paid", "payment_link.paid", "anything"]) assert.equal(R.webhookClass(e), "ignore", e);
  // every event the owner is asked to tick is one the route understands
  for (const e of R.WEBHOOK_EVENTS) assert.notEqual(R.webhookClass(e), "ignore", e);
});

test("packageApplied: the payment id written by applyPackage", () => {
  assert.equal(R.packageApplied("Paid online · pay_ABC123", "pay_ABC123"), true);
  assert.equal(R.packageApplied("Paid online · pay_ABC123 · Premium + Customise: customising to be quoted as per the work", "pay_ABC123"), true);
  assert.equal(R.packageApplied("Paid online · pay_OTHER", "pay_ABC123"), false);
  assert.equal(R.packageApplied(null, "pay_ABC123"), false);
  assert.equal(R.packageApplied("Set by admin", ""), false);
});

test("withPaymentLock: one payment is worked on by one caller at a time, and a failure does not block the next", async () => {
  const seen = [];
  let given = 0;
  const once = async (name, ms) => R.withPaymentLock("pay_1", async () => {
    seen.push(`${name}:in`);
    const already = given;                       // "was it given?" — asked first …
    await new Promise((r) => setTimeout(r, ms));
    if (!already) given += 1;                    // … given after a wait: two callers inside together would both give
    seen.push(`${name}:out`);
    return name;
  });
  const [a, b, c] = await Promise.all([once("verify", 30), once("webhook", 5), once("retry", 1)]);
  assert.deepEqual([a, b, c], ["verify", "webhook", "retry"]);
  assert.deepEqual(seen, ["verify:in", "verify:out", "webhook:in", "webhook:out", "retry:in", "retry:out"]);
  assert.equal(given, 1);
  // another payment does not wait for this one
  const order = [];
  await Promise.all([R.withPaymentLock("pay_2", async () => { await new Promise((r) => setTimeout(r, 30)); order.push("slow"); }), R.withPaymentLock("pay_3", async () => { order.push("fast"); })]);
  assert.deepEqual(order, ["fast", "slow"]);
  // a caller that throws gives its error to itself only
  await assert.rejects(R.withPaymentLock("pay_4", async () => { throw new Error("boom"); }), /boom/);
  assert.equal(await R.withPaymentLock("pay_4", async () => "next"), "next");
});

test("alertLine: one greppable line", () => {
  const l = R.alertLine("PAID_NOT_GIVEN", { paymentId: "pay_1", ownerId: U, amountPaise: 299900, what: "plan:\n Standard", why: "apply_flex_plan answered 500" });
  assert.equal(l, `[payment] PAID_NOT_GIVEN payment=pay_1 account=${U} amount=2999.00 what=plan: Standard why=apply_flex_plan answered 500`);
  assert.ok(R.alertLine("REFUND", { paymentId: "", what: "", why: "" }).startsWith("[payment] REFUND payment=- account=- what=- why=-"));
  assert.ok(!R.alertLine("DISPUTE", { paymentId: "p", what: "w", why: "y".repeat(900) }).includes("y".repeat(301)));
});
