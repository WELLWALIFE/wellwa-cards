// Run: node --test src/lib/recurring.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const R = await jiti.import("./recurring.ts");
const P = (o = {}) => ({ id: "abc12345", name: "Ravi", phone: "9876543210", what: "Monthly fees", paise: 150000, day: 5, every: 1, ...o });

test("first bill day: this month if the day is still to come, else next month", () => {
  assert.equal(R.firstDue("2026-12-03", 5), "2026-12-05");
  assert.equal(R.firstDue("2026-12-05", 5), "2026-12-05");
  assert.equal(R.firstDue("2026-12-23", 5), "2027-01-05");
  assert.equal(R.firstDue("2026-11-30", 28), "2026-12-28");
});
test("next bill day: every N months from the month the bill was made, over a year end", () => {
  assert.equal(R.nextDue("2026-12-05", 5, 1), "2027-01-05");
  assert.equal(R.nextDue("2026-11-07", 5, 3), "2027-02-05");
  assert.equal(R.nextDue("2026-12-05", 5, 12), "2027-12-05");
  assert.equal(R.nextDue("2026-06-20", 1, 6), "2026-12-01");
});
test("a plan needs a name, what for, at least ₹1 and a 10-digit mobile", () => {
  assert.equal(R.cleanPlan(P({ name: "" }), "2026-12-23"), null);
  assert.equal(R.cleanPlan(P({ paise: 50 }), "2026-12-23"), null);
  assert.equal(R.cleanPlan(P({ phone: "12345" }), "2026-12-23"), null);
  const p = R.cleanPlan(P({ phone: "+91 98765-43210", day: 31, every: 5 }), "2026-12-23");
  assert.equal(p.phone, "9876543210"); assert.equal(p.day, 28); assert.equal(p.every, 1); assert.equal(p.next, "2026-12-28"); assert.equal(p.on, true);
});
test("due today: only plans that are on and whose day has come; a missed day still counts", () => {
  const plans = R.cleanPlans([P({ next: "2026-12-23" }), P({ id: "bbb12345", next: "2026-12-24" }), P({ id: "ccc12345", next: "2026-12-01" }), P({ id: "ddd12345", next: "2026-12-01", on: false })], "2026-12-23");
  assert.deepEqual(R.duePlans(plans, "2026-12-23").map((p) => p.id), ["abc12345", "ccc12345"]);
});
test("the list drops plans with no id and a repeated id", () => {
  assert.equal(R.cleanPlans([P(), P(), P({ id: "" })], "2026-12-23").length, 1);
});

test("a repeat bill with a last day: no bill is made after it", () => {
  const p = R.cleanPlan(P({ until: "2027-01-31" }), "2026-12-24");
  assert.equal(p.until, "2027-01-31"); assert.equal(R.cleanPlan(P({ until: "soon" }), "2026-12-24").until, "");
  assert.equal(R.duePlans([{ ...p, next: "2027-01-05" }], "2027-01-05").length, 1);
  assert.equal(R.duePlans([{ ...p, next: "2027-02-05" }], "2027-02-05").length, 0);
  assert.equal(R.duePlans([{ ...p, until: "", next: "2027-02-05" }], "2027-02-05").length, 1);
});
