// Run: node --test src/lib/staff-board.test.mjs
// The staff leaderboard's sums (src/lib/staff-board.ts): per person per day / week / month, in India time, from calls, won leads and bills.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: "https://db.test", SUPABASE_SERVICE_ROLE_KEY: "test", NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon" });
const at = (p) => new URL(p, import.meta.url).pathname;
const jiti = createJiti(import.meta.url, { alias: { "@": at("../"), "server-only": at("../../node_modules/next/dist/compiled/server-only/empty.js") } });
const B = await jiti.import("./staff-board.ts");

const OWNER = "11111111-1111-4111-8111-111111111111", RAM = "22222222-2222-4222-8222-222222222222", SITA = "33333333-3333-4333-8333-333333333333";

test("periods are India's: 20:00 UTC on the 28th is the 29th; the week starts on Monday; the month is YYYY-MM", () => {
  assert.equal(B.istDay("2026-12-28T20:00:00Z"), "2026-12-29");
  assert.equal(B.periodOf("2026-12-28T20:00:00Z", "day"), "2026-12-29");
  assert.equal(B.periodOf("2026-12-28T20:00:00Z", "week"), "2026-12-28");   // Tue 29 Dec → Monday 28 Dec
  assert.equal(B.periodOf("2026-12-27T10:00:00Z", "week"), "2026-12-21");   // Sunday belongs to the week before
  assert.equal(B.periodOf("2026-12-31T19:00:00Z", "month"), "2027-01");     // 00:30 IST on 1 Jan
});

test("sums per person: calls, connected, minutes only of connected calls, won leads, bills without the cancelled; no id = the owner", () => {
  const b = B.aggregateBoard(OWNER, "day", {
    calls: [
      { agent_id: RAM, outcome: "connected", seconds: 120, started_at: "2026-12-29T05:00:00Z" },
      { agent_id: RAM, outcome: "no_answer", seconds: 30, started_at: "2026-12-29T06:00:00Z" },
      { agent_id: null, outcome: "connected", seconds: 60, started_at: "2026-12-29T06:00:00Z" },
      { agent_id: SITA, outcome: "connected", seconds: 600, started_at: "2026-12-28T06:00:00Z" },
      { agent_id: SITA, outcome: "connected", seconds: 600, started_at: "2026-12-28T06:00:00Z", status: "ringing" },
    ],
    leads: [{ assigned_to: RAM, status: "converted", updated_at: "2026-12-29T07:00:00Z" }, { assigned_to: RAM, status: "interested", updated_at: "2026-12-29T07:00:00Z" }, { assigned_to: null, status: "won", updated_at: "2026-12-29T07:00:00Z" }],
    bills: [{ created_by: SITA, total_paise: 150000, created_at: "2026-12-29T08:00:00Z" }, { created_by: SITA, total_paise: 99900, created_at: "2026-12-29T08:30:00Z", status: "cancelled" }, { created_by: SITA, total_paise: 500, created_at: "2026-12-29T08:30:00Z", kind: "estimate" }],
  });
  assert.deepEqual(b.periods, ["2026-12-29", "2026-12-28"]);
  const cell = (who, period) => b.cells.find((c) => c.who === who && c.period === period);
  assert.deepEqual(cell(RAM, "2026-12-29"), { who: RAM, period: "2026-12-29", calls: 2, connected: 1, seconds: 120, converted: 1, bills: 0, billed_paise: 0 });
  assert.deepEqual(cell(OWNER, "2026-12-29"), { who: OWNER, period: "2026-12-29", calls: 1, connected: 1, seconds: 60, converted: 1, bills: 0, billed_paise: 0 });
  assert.deepEqual(cell(SITA, "2026-12-29"), { who: SITA, period: "2026-12-29", calls: 0, connected: 0, seconds: 0, converted: 0, bills: 1, billed_paise: 150000 });
  assert.deepEqual(cell(SITA, "2026-12-28"), { who: SITA, period: "2026-12-28", calls: 1, connected: 1, seconds: 600, converted: 0, bills: 0, billed_paise: 0 });
  assert.deepEqual(b.totals[SITA], { calls: 1, connected: 1, seconds: 600, converted: 0, bills: 1, billed_paise: 150000 });
  assert.deepEqual(b.totals[RAM], { calls: 2, connected: 1, seconds: 120, converted: 1, bills: 0, billed_paise: 0 });
});

test("by week and by month the same rows fold together; the newest period comes first and the biggest biller first inside it", () => {
  const rows = { calls: [{ agent_id: RAM, outcome: "connected", seconds: 10, started_at: "2026-12-01T06:00:00Z" }, { agent_id: RAM, outcome: "connected", seconds: 20, started_at: "2026-12-03T06:00:00Z" }], leads: [], bills: [{ created_by: SITA, total_paise: 100, created_at: "2026-12-02T06:00:00Z" }] };
  const w = B.aggregateBoard(OWNER, "week", rows);
  assert.deepEqual(w.periods, ["2026-11-30"]);
  assert.equal(w.cells.length, 2); assert.equal(w.cells[0].who, SITA, "the biller stands first"); assert.equal(w.cells[1].seconds, 30);
  const m = B.aggregateBoard(OWNER, "month", { ...rows, calls: [...rows.calls, { agent_id: RAM, outcome: "connected", seconds: 5, started_at: "2026-11-20T06:00:00Z" }] });
  assert.deepEqual(m.periods, ["2026-12", "2026-11"]);
  assert.equal(m.totals[RAM].seconds, 35);
});

test("an empty shop: no periods, no cells, no totals — and nothing thrown", () => {
  assert.deepEqual(B.aggregateBoard(OWNER, "day", { calls: [], leads: [], bills: [] }), { by: "day", periods: [], cells: [], totals: {} });
});
