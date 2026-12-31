// node --test src/lib/account-export.test.mjs — "Download my data": the rows of the files.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const X = await jiti.import("./account-export.ts");

test("customers: name and mobile always, other columns only when some row has them, never an object in a cell", () => {
  const rows = [{ name: "TEST Ramesh", phone: "+918708275430", city: "", notes: "wants  a filter", meta: { a: 1 }, created_at: "2026-12-30T20:00:00Z" }, { name: "TEST Sita", phone: "", source: "walk-in", created_at: "bad" }];
  const out = X.leadRows(rows);
  assert.deepEqual(out[0], ["Name", "Mobile", "Source", "Note", "Added on"]);
  assert.deepEqual(out[1], ["TEST Ramesh", "+918708275430", "", "wants a filter", "2026-12-31"]);   // 20:00 UTC is the next day in India
  assert.deepEqual(out[2], ["TEST Sita", "", "walk-in", "", ""]);
  assert.deepEqual(X.leadRows([]), [["Name", "Mobile", "Added on"]]);
});

test("items: rupees, the unit, and whether it is on sale; a safe file name", () => {
  const out = X.itemRows([{ name: "TEST Sugar loose", price_paise: 4500, cost_paise: 4000, qty: 9.25, unit: "KGS", gst_bp: 1800, active: false }]);
  assert.deepEqual(out[1], ["TEST Sugar loose", "", "", 45, 0, 40, 9.25, "KGS", "", 18, "", "no"]);
  assert.equal(X.exportName("bills"), "shubhora-bills.csv"); assert.equal(X.exportName("../x"), "shubhora-x.csv"); assert.equal(X.exportName(""), "shubhora-data.csv");
});
