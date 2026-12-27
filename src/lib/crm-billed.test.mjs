import { test } from "node:test";
import assert from "node:assert/strict";
import { joinSales } from "./crm-billed.ts";
const sum = (r) => r.reduce((n, x) => n + x.paise, 0), n = (r) => r.reduce((k, x) => k + x.count, 0);
const crm = (amount, phone, agent = "a1", name = "Ravi") => ({ agent_id: agent, amount_paise: amount, lead: { name, phone } });
const bill = (total, phone, by = "own", more = {}) => ({ kind: "sale", total_paise: total, customer_phone: phone, customer_name: "Ravi", created_by: by, ...more });

test("a bill alone and a CRM sale alone are both in the total", () => {
  const r = joinSales([crm(1000, "+919876543210")], [bill(24190000, "9811111111")]);
  assert.equal(sum(r), 24191000); assert.equal(n(r), 2);
});
test("the same customer in both is one sale: the bill's amount, the CRM person's credit", () => {
  const r = joinSales([crm(1000, "+919876543210")], [bill(1180, "9876543210")]);
  assert.deepEqual(r, [{ agent_id: "a1", paise: 1180, count: 1, billed: true }]);
});
test("one bill stands for one CRM sale only, the one with its own amount", () => {
  const r = joinSales([crm(500, "9876543210", "a1"), crm(900, "9876543210", "a2")], [bill(900, "9876543210")]);
  assert.equal(sum(r), 1400); assert.equal(n(r), 2); assert.equal(r[0].agent_id, "a2");
});
test("a smaller bill does not take the place of the sale another bill fits", () => {
  const r = joinSales([crm(900, "9876543210")], [bill(100, "9876543210"), bill(900, "9876543210")]);
  assert.equal(sum(r), 1000); assert.equal(n(r), 2);
});
test("a bill without a number: same name and amount only", () => {
  assert.equal(sum(joinSales([crm(900, "9876543210")], [bill(900, "")])), 900);
  assert.equal(sum(joinSales([crm(900, "9876543210")], [bill(800, "")])), 1700);
});
test("a return comes off and is no sale; a bill by somebody outside the team is the owner's", () => {
  const r = joinSales([], [bill(1000, "", "shop"), { kind: "return", total_paise: 300, created_by: "a1" }], new Set(["a1"]));
  assert.equal(sum(r), 700); assert.equal(n(r), 1); assert.equal(r[0].agent_id, null); assert.equal(r[1].agent_id, "a1");
});
