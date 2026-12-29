// Run: node --test src/lib/biz-sla.test.mjs
// The clock on a complaint (src/lib/biz-sla.ts): the promise from the typed day or the urgency, the states around it, and when it
// escalates to whom.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const S = await jiti.import("./biz-sla.ts");

const H = 3600_000, made = Date.parse("2026-12-28T04:30:00Z");   // 10:00 IST, 28 Dec
const rec = (x = {}) => ({ status: "open", day: null, created_at: new Date(made).toISOString(), data: {}, ...x });

test("the promise: the typed day ends at 23:59 IST; without it 72 hours, urgent 12", () => {
  assert.equal(S.dueAt(rec({ day: "2026-12-30" })), Date.parse("2026-12-30T23:59:00+05:30"));
  assert.equal(S.dueAt(rec()), made + 72 * H);
  assert.equal(S.dueAt(rec({ data: { priority: "urgent" } })), made + 12 * H);
});

test("fresh, due today, late — and a solved one has no clock", () => {
  const fresh = S.slaOf(rec(), made + 1 * H);
  assert.equal(fresh.state, "ok"); assert.equal(fresh.hours, 71); assert.equal(fresh.escalate, ""); assert.equal(fresh.en, "2 days left"); assert.equal(fresh.hi, "2 दिन बचे");
  const today = S.slaOf(rec(), made + 70 * H);   // 31 Dec 08:00 IST, due 31 Dec 10:00 IST
  assert.equal(today.state, "today"); assert.equal(today.en, "Due today — 2 hours left");
  const late = S.slaOf(rec({ data: { staff: "Ramesh" } }), made + 100 * H);
  assert.equal(late.state, "late"); assert.equal(late.escalate, "owner"); assert.equal(late.en, "Late by 1 day — tell the owner (on it: Ramesh)"); assert.ok(late.hi.startsWith("1 दिन देर"));
  assert.ok(late.hours < 0);
  const done = S.slaOf(rec({ status: "done" }), made + 100 * H);
  assert.equal(done.state, "done"); assert.equal(done.escalate, "");
});

test("urgent and nobody on it after four hours escalates to the staff; with a name it waits for the promise", () => {
  const u = S.slaOf(rec({ data: { priority: "urgent" } }), made + 5 * H);
  assert.equal(u.escalate, "staff"); assert.equal(u.state, "today"); assert.equal(u.en, "Urgent, nobody on it for 5 hours — give it to someone");
  const given = S.slaOf(rec({ data: { priority: "urgent", staff: "Sita" } }), made + 5 * H);
  assert.equal(given.escalate, ""); assert.equal(given.en, "Due today — 7 hours left");
  const early = S.slaOf(rec({ data: { priority: "urgent" } }), made + 1 * H);
  assert.equal(early.escalate, ""); assert.equal(early.en, "Due today — 11 hours left");
  const lateUrgent = S.slaOf(rec({ data: { priority: "urgent" } }), made + 13 * H);
  assert.equal(lateUrgent.state, "late"); assert.equal(lateUrgent.en, "Late by 1 hour — tell the owner");
});

test("the counts for the top of the list", () => {
  const rows = [rec(), rec({ data: { priority: "urgent" } }), rec({ day: "2026-12-20" }), rec({ status: "done", day: "2026-12-20" })];
  assert.deepEqual(S.slaCounts(rows, made + 5 * H), { late: 1, today: 1 });
});
