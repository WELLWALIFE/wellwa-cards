// Run: node --test src/lib/ai-usage.test.mjs
// The price table and the daily limit of one account, against a pretend database (fetch). No live service is called.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const U = await jiti.import("./ai-usage.ts");
console.log = () => {};

const A = "11111111-1111-4111-8111-111111111111", B = "22222222-2222-4222-8222-222222222222";
let migrated = false, down = false, rows = new Map(), calls = [];
globalThis.fetch = async (url, init = {}) => {
  url = String(url); calls.push(url);
  if (down) throw new Error("network");
  const res = (status, body) => ({ ok: status < 300, status, json: async () => body });
  if (!migrated) return res(404, { code: "PGRST205" });
  if (url.endsWith("/rpc/ai_spend_add")) {
    const b = JSON.parse(init.body), k = `${b.p_owner}:${b.p_day}`;
    rows.set(k, (rows.get(k) ?? 0) + b.p_micro);
    return res(200, rows.get(k));
  }
  const m = url.match(/ai_spend\?owner_id=eq\.([^&]+)&day=eq\.([^&]+)/);
  if (m) { const v = rows.get(`${m[1]}:${m[2]}`); return res(200, v == null ? [] : [{ micro: v }]); }
  return res(404, {});
};
const fresh = (m) => { migrated = m; down = false; rows = new Map(); calls = []; U._resetSpend(); };

test("prices: rupees per million tokens, 26 Dec 2026", () => {
  const d = U.USD_INR, dec = Date.UTC(2026, 11, 26), jan = Date.UTC(2027, 0, 1, 0, 0, 1);
  assert.deepEqual(U.rateOf("gemini-3.5-flash-lite", dec), { in: 0.3 * d, out: 2.5 * d });
  assert.deepEqual(U.rateOf("gemini-3.5-flash-lite", jan), { in: 0.3 * d, out: 2.5 * d });
  for (const m of ["gemini-3.5-flash", "gemini-3.6-flash", "gemini-3.8-flash"]) {
    assert.deepEqual(U.rateOf(m, dec), { in: 0.75 * d, out: 3.75 * d });
    assert.deepEqual(U.rateOf(m, jan), { in: 1.5 * d, out: 7.5 * d });      // doubles on 1 Jan 2027
  }
  assert.equal(U.rateOf("gemini-unknown"), null);
});

test("cost of a call: the thinking is charged as output; an unknown model costs 0", () => {
  const u = { promptTokenCount: 2_000_000, candidatesTokenCount: 400_000, thoughtsTokenCount: 600_000 };
  assert.equal(U.costRupees("gemini-3.5-flash-lite", u, Date.UTC(2026, 11, 26)), (2 * 0.3 + 1 * 2.5) * U.USD_INR);
  assert.equal(U.costRupees("gemini-3.5-flash", u, Date.UTC(2027, 1, 1)), (2 * 1.5 + 1 * 7.5) * U.USD_INR);
  assert.equal(U.costRupees("gemini-x", u), 0);
  assert.equal(U.logUsage("t", "gemini-x", u), 0);
  assert.equal(U.costRupees("gemini-3.5-flash", null), 0);
  assert.ok(U.logImages("t", "gemini-3.1-flash-lite-image", 2) > 0);
  assert.equal(U.logImages("t", "gemini-unknown", 1), U.IMAGE_RUPEES["gemini-3.1-flash-image"]);
});

test("before migration 0136: the spend is kept in the process, each account apart, and the table is not asked again and again", async () => {
  fresh(false);
  assert.equal(await U.spentToday(A), 0);
  assert.equal(await U.addSpend(A, 1_200_000), 1_200_000);
  assert.equal(await U.addSpend(A, 300_000.4), 1_500_000);
  assert.equal(await U.addSpend(B, 50), 50);
  assert.equal(await U.spentToday(A), 1_500_000);
  assert.equal(await U.spentToday(B), 50);
  assert.equal(calls.length, 1);                        // one 404, then quiet for ten minutes
  assert.equal(await U.addSpend(A, -5), 1_500_000);     // nothing is ever taken off
  assert.equal(await U.addSpend("not-an-id", 10), 10);
});

test("after the migration: the database holds the day's total and every process sees it", async () => {
  fresh(true);
  assert.equal(await U.addSpend(A, 1_000_000), 1_000_000);
  rows.set(`${A}:${U.spendDay()}`, 2_500_000);          // another server process added to it
  assert.equal(await U.spentToday(A), 2_500_000);
  assert.equal(await U.addSpend(A, 100_000), 2_600_000);
  assert.equal(await U.spentToday(B), 0);
  down = true;                                          // the database does not answer: what this process knows
  assert.equal(await U.spentToday(A), 2_600_000);
  assert.equal(await U.addSpend(A, 1), 2_600_001);
});

test("pickModel: deep thinks with the strong model under ₹3 a day; over it, and for light work, the light model. An answer always comes.", async () => {
  fresh(true);
  assert.equal(U.AI_DAY_LIMIT, 3_000_000);
  assert.deepEqual(await U.pickModel(A, "deep"), { model: "gemini-3.5-flash", think: "medium" });
  assert.deepEqual(await U.pickModel(A, "light"), { model: "gemini-3.5-flash-lite", think: "low" });
  await U.addSpend(A, 2_999_999);
  assert.deepEqual(await U.pickModel(A, "deep"), { model: "gemini-3.5-flash", think: "medium" });
  await U.addSpend(A, 1);
  assert.deepEqual(await U.pickModel(A, "deep"), { model: "gemini-3.5-flash-lite", think: "low" });
  assert.deepEqual(await U.pickModel(B, "deep"), { model: "gemini-3.5-flash", think: "medium" });      // another account is not held back
  down = true;
  assert.deepEqual(await U.pickModel(A, "deep"), { model: "gemini-3.5-flash-lite", think: "low" });
  fresh(false);                                         // no table at all: the process map still holds the limit
  await U.addSpend(A, 3_000_000);
  assert.deepEqual(await U.pickModel(A, "deep"), { model: "gemini-3.5-flash-lite", think: "low" });
});

test("the day is India's day", () => {
  assert.equal(U.spendDay(Date.UTC(2026, 11, 26, 18, 29)), "2026-12-26");
  assert.equal(U.spendDay(Date.UTC(2026, 11, 26, 18, 31)), "2026-12-27");
});
