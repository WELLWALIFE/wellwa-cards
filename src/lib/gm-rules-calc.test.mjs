// Run: node --test src/lib/gm-rules-calc.test.mjs
// The AI Manager's standing rules: what is kept of what was said, when a rule runs next, and how it reads.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const C = await jiti.import("./gm-rules-calc.ts");
const at = (s) => Date.parse(`${s}:00+05:30`);
const ist = (ms) => (ms === null ? null : new Date(ms + 5.5 * 3600_000).toISOString().slice(0, 16));

test("what is said becomes a rule: every Monday, some days, every month, no time said", () => {
  const mon = C.cleanRule({ title: "उधार की list", ask: "किससे पैसे लेने हैं?", repeat: "weekly", days: [1], times: ["9"] });
  assert.deepEqual(mon, { title: "उधार की list", ask: "किससे पैसे लेने हैं?", source: "records", repeat: "weekly", times: ["09:00"], days: [], on_day: 1, until_day: null });
  assert.deepEqual([C.cleanRule({ ask: "sales?", repeat: "daily", days: [5] })].map((r) => [r.repeat, r.on_day, r.times, r.title])[0], ["weekly", 5, ["09:00"], "sales?"]);
  assert.deepEqual([C.cleanRule({ ask: "sales?", repeat: "weekly", days: [1, 4] })].map((r) => [r.repeat, r.on_day, r.days])[0], ["daily", null, [1, 4]]);
  assert.deepEqual([C.cleanRule({ ask: "GST?", repeat: "monthly", on_day: 31 })].map((r) => [r.repeat, r.on_day])[0], ["monthly", 28]);
  assert.equal(C.cleanRule({ ask: "GST?", repeat: "monthly" }).on_day, 1);
  assert.equal(C.cleanRule({ ask: "x?", repeat: "weekly", on_day: 0 }).on_day, 0);
  assert.equal(C.cleanRule({ ask: "prices of others", source: "web", repeat: "weekly", days: [5], until: "2027-01-31" }).until_day, "2027-01-31");
  assert.equal(C.cleanRule({ ask: "", title: "Something" }), null);
  assert.equal(C.cleanRule({ ask: "x?", times: ["9", "10", "11", "12"] }).times.length, 3);
});
test("the next run, in India time", () => {
  const mon = C.cleanRule({ ask: "dues?", repeat: "weekly", days: [1], times: ["09:00"] });
  assert.equal(ist(C.nextRun(mon, at("2026-12-27T10:00"))), "2026-12-28T09:00");
  assert.equal(ist(C.nextRun(mon, at("2026-12-28T09:00"))), "2027-01-04T09:00");
  assert.equal(C.nextRun({ ...mon, paused: true }, at("2026-12-27T10:00")), null);
  assert.equal(C.nextRun({ ...mon, until_day: "2026-12-27" }, at("2026-12-27T10:00")), null);
  const month = C.cleanRule({ ask: "GST?", repeat: "monthly", on_day: 5, times: ["18:30"] });
  assert.equal(ist(C.nextRun(month, at("2026-12-27T10:00"))), "2027-01-05T18:30");
  const some = C.cleanRule({ ask: "x?", days: [2, 6], times: ["08:00", "20:00"] });
  assert.equal(ist(C.nextRun(some, at("2026-12-27T10:00"))), "2026-12-29T08:00");
  assert.equal(ist(C.nextRun(some, at("2026-12-29T08:00"))), "2026-12-29T20:00");
});
test("how it reads", () => {
  assert.equal(C.ruleWhen(C.cleanRule({ ask: "x?", days: [1], times: ["09:00"] }), true), "हर सोमवार, सुबह 9:00");
  assert.equal(C.ruleWhen(C.cleanRule({ ask: "x?", days: [1, 4], times: ["09:00"] }), false), "Every Monday, Thursday, 9:00 AM");
  assert.equal(C.ruleWhen(C.cleanRule({ ask: "x?" }), false), "Every day, 9:00 AM");
  assert.equal(C.ruleWhen(C.cleanRule({ ask: "x?", repeat: "monthly", on_day: 5, times: ["18:30"] }), true), "हर महीने 5 तारीख़, शाम 6:30");
});
test("room for one more", () => {
  assert.equal(C.ruleRoom([], "web", true), "");
  assert.match(C.ruleRoom(Array(10).fill({ source: "records" }), "records", false), /10 rules/);
  assert.match(C.ruleRoom(Array(3).fill({ source: "web" }), "web", false), /look at websites/);
  assert.equal(C.ruleRoom(Array(3).fill({ source: "web" }), "records", false), "");
});
