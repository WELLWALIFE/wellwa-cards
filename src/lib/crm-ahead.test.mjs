// Run: node --test src/lib/crm-ahead.test.mjs
// Forecast by month, speed to lead, and the by-source report in the chosen days (src/lib/crm-ahead.ts). Pure.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const m = await jiti.import("./crm-ahead.ts");

test("forecastByMonth: three months from today; a deal past its day stays in this month; the chance follows the stage", () => {
  const rows = [
    { status: "visit_done", value_paise: 100_000, close_on: "2026-12-30" },
    { status: "interested", budget_paise: 50_000, close_on: "2027-01-15" },
    { status: "follow_up", value_paise: 20_000, close_on: "2026-12-01" },   // late: still this month
    { status: "new", value_paise: 999_999, close_on: "2027-02-02" },        // 0 % chance, counted as a deal
    { status: "interested", value_paise: 10_000, close_on: null },         // no day: nowhere
  ];
  const f = m.forecastByMonth(rows, "2026-12-29");
  assert.deepEqual(f.map((x) => x.month), ["2026-12", "2027-01", "2027-02"]);
  assert.deepEqual(f[0], { month: "2026-12", paise: 120_000, likely_paise: 83_000, deals: 2 });
  assert.deepEqual(f[1], { month: "2027-01", paise: 50_000, likely_paise: 15_000, deals: 1 });
  assert.deepEqual(f[2], { month: "2027-02", paise: 999_999, likely_paise: 0, deals: 1 });
  assert.equal(m.monthWord("2027-01", false), "Jan 27");
});
test("speedCheck: an outbound message or a call answers a lead; the rest wait after N minutes; 0 minutes = nobody waits", () => {
  const NOW = Date.parse("2026-12-29T10:00:00Z"), min = (n) => new Date(NOW - n * 60_000).toISOString();
  const leads = [
    { id: "a", phone: "+919000000001", name: "A", created_at: min(30), assigned_to: null },
    { id: "b", phone: "+919000000002", name: "B", created_at: min(30), assigned_to: "u1", first_response_at: null },
    { id: "c", phone: "+919000000003", name: "C", created_at: min(5), assigned_to: null },
    { id: "d", phone: "+919000000004", name: "D", created_at: min(40), assigned_to: null, first_response_at: min(35) },
  ];
  const outs = [{ phone: "919000000002", at: min(20) }, { phone: "+919000000001", at: min(90) }];   // B answered; A's message is from before A came
  const calls = [{ lead_id: "d", at: min(35) }];
  const r = m.speedCheck(leads, outs, calls, 10, NOW);
  assert.deepEqual(r.answered, [{ id: "b", at: min(20) }]);
  assert.deepEqual(r.waiting.map((l) => l.id), ["a"]);
  assert.deepEqual(m.speedCheck(leads, outs, calls, 0, NOW).waiting, []);
  assert.equal(m.waitingWords(min(30), false, NOW), "30 min"); assert.equal(m.waitingWords(min(300), true, NOW), "5 घंटे");
});
test("bySourceReport: only the window, one name per door, a conversion share", () => {
  const rows = [
    { source: "indiamart", status: "new", created_at: "2026-12-20T00:00:00Z" },
    { source: "IndiaMART", status: "converted", value_paise: 5000, created_at: "2026-12-21T00:00:00Z" },
    { source: "form", src: "website-contact", status: "won", value_paise: 100, created_at: "2026-12-22T00:00:00Z" },
    { source: "Facebook lead form", status: "lost", created_at: "2026-12-22T00:00:00Z" },
    { source: "form", status: "new", created_at: "2026-11-01T00:00:00Z" },   // before the window
  ];
  const r = m.bySourceReport(rows, "2026-12-01T00:00:00Z");
  assert.deepEqual(r, [
    { source: "indiamart", leads: 2, won: 1, value: 5000, pct: 50 },
    { source: "website", leads: 1, won: 1, value: 100, pct: 100 },
    { source: "facebook", leads: 1, won: 0, value: 0, pct: 0 },
  ]);
  assert.equal(m.sourceName({ source: "form", tags: ["ad:diwali"] }), "ad");
});
