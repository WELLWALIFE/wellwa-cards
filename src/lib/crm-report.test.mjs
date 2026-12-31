// node --test src/lib/crm-report.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const R = await jiti.import("./crm-report.ts");

test("each person of the team: new customers given and bills made, the busiest first", () => {
  const team = [{ agent_user_id: "a", name: "Ravi" }, { agent_user_id: "b", name: "", phone: "+9198" }, { agent_user_id: null, name: "Not joined" }, { agent_user_id: "a", name: "Ravi again" }];
  const lines = R.staffLines(team, [{ assigned_to: "b" }, { assigned_to: "b" }, { assigned_to: null }, { assigned_to: "x" }], [{ created_by: "a" }, { created_by: "b" }, { created_by: "owner" }]);
  assert.deepEqual(lines, [{ name: "+9198", leads: 2, bills: 1 }, { name: "Ravi", leads: 0, bills: 1 }]);
  assert.deepEqual(R.staffLines([], [{ assigned_to: "a" }], []), []);
});

test("the team line of the WhatsApp report", () => {
  assert.equal(R.staffText([{ name: "Ravi", leads: 5, bills: 3 }, { name: "Sita", leads: 2, bills: 0 }], false), "Ravi: 5 leads, 3 bills · Sita: 2 leads, 0 bills");
  assert.equal(R.staffText([{ name: "Ravi", leads: 5, bills: 3 }], true), "Ravi: 5 leads, 3 बिल");
  assert.equal(R.staffText(undefined, true), "");
});
