// Run: node --test src/lib/my-plan.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const M = await jiti.import("./my-plan.ts");
const { planStatus } = await jiti.import("./plan-status.ts");

const NOW = Date.parse("2026-12-27T06:00:00Z"), iso = (days) => new Date(NOW + days * 864e5).toISOString();
const FREE = { tier: null, state: "none", expires_at: null, days_left: 0, credits: { monthly: 0, packs: 0, total: 0 }, trial: null, given: null, payments: [], card: null, autopay: null, premium: false };
const st = (row, o) => planStatus(row, NOW, o);

test("a free account: both websites, the Growth Plan, single services and custom work can be taken; plans stand before credits", () => {
  const s = st({ plan: "free" });
  assert.equal(M.monthlyPlan(FREE, s), null);
  assert.deepEqual(M.offers(FREE, s), { websites: true, upgrade: null, tiers: ["growth"], services: true, custom: true });
  assert.equal(M.paidNow(FREE, s), false);
});

test("Website Premium and a Growth Plan given by Shubhora: nothing that runs is sold again", () => {
  const r = { ...FREE, given: { plan: "pro", expires_at: iso(300) }, premium: true };
  const s = st({ plan: "pro", plan_expires_at: iso(300), package: "site_premium", package_until: iso(310) });
  const m = M.monthlyPlan(r, s);
  assert.equal(m.given, true); assert.equal(m.tier, "growth"); assert.equal(m.state, "active");
  assert.deepEqual(M.offers(r, s), { websites: false, upgrade: null, tiers: [], services: false, custom: true });
  assert.equal(M.paidNow(r, s), true);
  // An old paid subscription that ended does not hide the given plan.
  const old = M.monthlyPlan({ ...r, tier: "growth", state: "expired", expires_at: iso(-60) }, st({ plan: "pro", plan_expires_at: iso(300), saas_tier: "growth", saas_expires_at: iso(-60) }));
  assert.equal(old.given, true); assert.equal(old.state, "active");
});

test("a paid month: running, then its week of grace is not called a gift, then ended", () => {
  const row = (d) => ({ plan: "pro", plan_expires_at: iso(d + 7), saas_tier: "growth", saas_expires_at: iso(d) });
  const run = { ...FREE, tier: "growth", state: "active", expires_at: iso(20), days_left: 20, given: { plan: "pro", expires_at: iso(27) } };
  let s = st(row(20)), m = M.monthlyPlan(run, s);
  assert.equal(m.given, false); assert.equal(m.state, "active"); assert.equal(M.renewsHere(m), false);
  assert.deepEqual(M.offers(run, s), { websites: false, upgrade: "page", tiers: [], services: false, custom: true });
  const grace = { ...run, state: "grace", expires_at: iso(-2), days_left: 0, given: { plan: "pro", expires_at: iso(5) } };
  s = st(row(-2)); m = M.monthlyPlan(grace, s);
  assert.equal(m.given, false); assert.equal(m.state, "grace"); assert.equal(M.renewsHere(m), true);
  assert.deepEqual(M.offers(grace, s).tiers, []);   // the Renew button is on its own line
  const ended = { ...grace, state: "expired", expires_at: iso(-20), given: null };
  s = st({ ...row(-20), plan: "free" }); m = M.monthlyPlan(ended, s);
  assert.equal(m.state, "ended"); assert.equal(M.renewsHere(m), true); assert.equal(M.offers(ended, s).services, true); assert.equal(M.paidNow(ended, s), false);
  // Autopay renews by itself: no button.
  assert.equal(M.renewsHere(M.monthlyPlan({ ...grace, autopay: { id: "x", status: "active", charge_at: null, paid_count: 2 } }, st(row(-2), { autopay: true }))), false);
});

test("Website Standard: Premium for the difference by asking us, and the Growth Plan; the website is not sold twice", () => {
  const s = st({ plan: "free", package: "site_standard", package_until: iso(200) });
  assert.deepEqual(M.offers(FREE, s), { websites: false, upgrade: "ask", tiers: ["growth"], services: true, custom: true });
  assert.equal(M.paidNow(FREE, s), true);
});

test("the dates could not be read: the subscription itself still says what runs", () => {
  const r = { ...FREE, tier: "growth", state: "active", expires_at: iso(3), days_left: 3 };
  assert.equal(M.monthlyPlan(r, null).state, "soon");
  assert.equal(M.monthlyPlan({ ...FREE, given: { plan: "team", expires_at: null } }, null).tier, "team");
  assert.equal(M.monthlyPlan(FREE, null), null);
});

test("Pro and Starter, no longer sold, renew from their own card", () => {
  const r = { ...FREE, tier: "pro", state: "grace", expires_at: iso(-1) };
  const s = st({ plan: "pro", plan_expires_at: iso(6), saas_tier: "pro", saas_expires_at: iso(-1) });
  assert.equal(M.renewsHere(M.monthlyPlan(r, s)), false);
  assert.deepEqual(M.offers(r, s).tiers, ["growth", "pro"]); assert.equal(M.offers(r, s).custom, false);
  assert.deepEqual(M.offers({ ...r, tier: "starter", state: "active", days_left: 20 }, null).tiers, ["growth"]);
});
