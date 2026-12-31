// node --test src/lib/day-close.test.mjs — the cash drawer of a day, worked out by hand.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const D = await jiti.import("./day-close.ts");

test("should be in the drawer = morning + in - expenses - suppliers - bank; short and over", () => {
  // ₹2,000 in the morning, ₹9,500 came, ₹300 tea and petrol, ₹4,000 to a supplier, ₹5,000 to the bank: ₹2,200.
  const c = D.dayCash({ opening: 200000, cashIn: 950000, expenses: 30000, suppliers: 400000, bank: 500000 });
  assert.equal(c.expected, 220000); assert.equal(c.counted, null); assert.equal(c.diff, null);
  assert.equal(D.dayCash({ ...c, counted: 220000 }).diff, 0);
  assert.equal(D.dayCash({ ...c, counted: 210000 }).diff, -10000);     // ₹100 short
  assert.equal(D.dayCash({ ...c, counted: 225000 }).diff, 5000);       // ₹50 over
  assert.equal(D.dayCash({ ...c, counted: 0 }).diff, -220000);         // an empty drawer is a count, not "not counted"
});

test("a day starts with what was counted at the last close before it", () => {
  const rows = [{ day: "2026-12-30", counted_paise: 220000 }, { day: "2026-12-28", counted_paise: 90000 }, { day: "2026-12-29", counted_paise: null }, { day: "2026-12-31", counted_paise: 500 }];
  assert.equal(D.openingFor("2026-12-31", rows), 220000);
  assert.equal(D.openingFor("2026-12-30", rows), 90000);                // the 29th was never counted: the 28th stands
  assert.equal(D.openingFor("2026-12-28", rows), 0); assert.equal(D.openingFor("2027-01-05", []), 0);
});

test("cash to suppliers: only cash, only that day, never a cancelled purchase; old rows have nothing", () => {
  const rows = [
    { status: "received", pays: [{ day: "2026-12-31", paise: 400000, mode: "cash" }, { day: "2026-12-31", paise: 100000, mode: "upi" }, { day: "2026-12-30", paise: 5000, mode: "cash" }] },
    { status: "received", pays: [{ day: "2026-12-31", paise: 2500 }] },                                   // no mode noted: cash
    { status: "cancelled", pays: [{ day: "2026-12-31", paise: 999900, mode: "cash" }] },
    { status: "received" }, { status: "received", pays: "x" }, { status: "received", pays: [{ day: "31-12-2026", paise: 5 }, { day: "2026-12-31", paise: -5, mode: "cash" }] },
  ];
  assert.equal(D.supplierCash(rows, "2026-12-31"), 402500); assert.equal(D.supplierCash(rows, "2026-12-30"), 5000); assert.equal(D.supplierCash(rows, "2026-12-29"), 0);
  assert.equal(D.payMode("bank"), "bank"); assert.equal(D.payMode("gold"), "cash");
});

test("what is typed at the close: an empty count is not a count of zero", () => {
  assert.deepEqual(D.cleanClose({ opening_paise: 200000.4, bank_paise: "", counted_paise: "", note: "  short  by tea " }), { opening: 200000, bank: 0, counted: null, note: "short by tea" });
  assert.equal(D.cleanClose({ counted_paise: 0 }).counted, 0); assert.equal(D.cleanClose({ counted_paise: -5 }).counted, null); assert.equal(D.cleanClose({ opening_paise: -9 }).opening, 0);
});
