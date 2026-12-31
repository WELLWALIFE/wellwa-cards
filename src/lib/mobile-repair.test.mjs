// Run: node --test src/lib/mobile-repair.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const m = await jiti.import("./mobile-repair.ts");

const job = { code: "MJ/2026-27/1", customer_name: "Ravi", device: "Redmi 13", status: "ready", est_paise: 150000, problems: ["display", "other"], problem_note: "line on screen",
  parts: [{ itemId: "a", name: "Display Redmi 13", qty: 1, price: 120000, cost: 80000 }], labour_paise: 30000, payments: [{ mode: "cash", paise: 50000, ref: "", at: "2026-11-23T10:00:00Z" }] };

test("job money: parts + labour, less the advance", () => {
  const t = m.jobTotals(job);
  assert.equal(t.total, 150000); assert.equal(t.paid, 50000); assert.equal(t.due, 100000); assert.equal(t.cost, 80000);
});
test("bill lines: one per part and one repair line; a job with nothing still gets a repair line", () => {
  const l = m.jobBillLines(job);
  assert.equal(l.length, 2); assert.equal(l[0].itemId, "a"); assert.equal(l[1].price, 30000); assert.match(l[1].name, /Repair: Redmi 13/);
  assert.equal(m.jobBillLines({ ...job, parts: [], labour_paise: 0 }).length, 1);
  assert.equal(m.jobBillLines({ ...job, labour_paise: 0 }).length, 1);
});
test("the customer's copy hides the lock code, notes and cost", () => {
  const p = m.publicJob({ ...job, lock_code: "1234", notes: "x", events: [{ at: "", by: "Amit", text: "t" }] });
  assert.equal(p.lock_code, ""); assert.equal(p.notes, ""); assert.equal(p.parts[0].cost, 0); assert.equal(p.events[0].by, "");
});
test("clean fields keep only known problems and a clean IMEI", () => {
  const f = m.cleanJobFields({ problems: ["display", "hack"], condition: ["sim", 5], imei: "35-6938 0356", est_paise: -5, due_date: "bad" });
  assert.deepEqual(f.problems, ["display"]); assert.deepEqual(f.condition, ["sim"]); assert.equal(f.imei, "3569380356"); assert.equal(f.est_paise, 0); assert.equal(f.due_date, null);
});
test("messages and late", () => {
  assert.match(m.jobMessage(job, "SSM", "L", "ready", false), /To pay: ₹1,000/);
  assert.match(m.jobMessage({ ...job, payments: [] }, "SSM", "L", "received", true), /अंदाज़न ख़र्च: ₹1,500/);
  assert.equal(m.jobLate({ status: "repairing", due_date: "2026-11-20" }, "2026-11-23"), true);
  assert.equal(m.jobLate({ status: "ready", due_date: "2026-11-20" }, "2026-11-23"), false);
});

test("the customer's answer to the estimate: counts only for the estimate it was given for", () => {
  const ev = (text) => ({ at: "2026-12-24T10:00:00Z", by: "Customer", text });
  assert.equal(m.estimateAnswer({ est_paise: 150000, events: [] }), "");
  assert.equal(m.estimateAnswer({ est_paise: 150000, events: [ev(m.estimateAnswerText(false, 150000)), ev("Repairing"), ev(m.estimateAnswerText(true, 150000))] }), "yes");
  assert.equal(m.estimateAnswer({ est_paise: 150000, events: [ev(m.estimateAnswerText(true, 150000)), ev(m.estimateAnswerText(false, 150000))] }), "no");
  assert.equal(m.estimateAnswer({ est_paise: 200000, events: [ev(m.estimateAnswerText(true, 150000))] }), "");   // the shop raised it: ask again
  assert.equal(m.estimateAnswer({ est_paise: 0, events: [ev(m.estimateAnswerText(true, 0))] }), "");
  assert.ok(m.estimateAnswerText(true, 150000).includes("₹1,500"));
  assert.equal(m.canAnswerEstimate({ status: "repairing", est_paise: 100 }), true); assert.equal(m.canAnswerEstimate({ status: "ready", est_paise: 100 }), false); assert.equal(m.canAnswerEstimate({ status: "received", est_paise: 0 }), false);
});

test("urgent jobs on top while in the shop; promised for today", async () => {
  const R = await jiti.import("./mobile-repair.ts");
  const jobs = [
    { id: "a", status: "received" }, { id: "b", status: "repairing", urgent: true }, { id: "c", status: "delivered", urgent: true }, { id: "d", status: "ready", urgent: true },
  ];
  assert.deepEqual(R.urgentJobsFirst(jobs).map((j) => j.id), ["b", "d", "a", "c"]);
  assert.deepEqual(R.urgentJobsFirst([{ id: "x", status: "received" }, { id: "y", status: "ready" }]).map((j) => j.id), ["x", "y"]);   // no mark: nothing moves
  assert.ok(R.jobUrgent({ status: "waiting", urgent: true })); assert.ok(!R.jobUrgent({ status: "cancelled", urgent: true })); assert.ok(!R.jobUrgent({ status: "waiting" }));
  assert.ok(R.jobDueToday({ status: "repairing", due_date: "2026-12-31" }, "2026-12-31"));
  assert.ok(!R.jobDueToday({ status: "ready", due_date: "2026-12-31" }, "2026-12-31"));
  assert.ok(!R.jobDueToday({ status: "repairing", due_date: "2027-01-01" }, "2026-12-31"));
  assert.ok(R.JOB_COLS_MORE.endsWith(",urgent") && R.JOB_COLS_MORE.startsWith(R.JOB_COLS));
});
