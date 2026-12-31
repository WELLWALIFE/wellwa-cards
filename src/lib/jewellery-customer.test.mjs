// node --test src/lib/jewellery-customer.test.mjs — the customer found by mobile: name, last bill, money due.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const C = await jiti.import("./jewellery-customer.ts");
const J = await jiti.import("./jobs.ts");

test("the mobile: the same rule as the one bills are saved with", () => {
  for (const v of ["98765 43210", "+91 98765-43210", "919876543210", "09876543210", "9876543", "", "1234567890", "98765432100", null]) {
    assert.equal(C.lookupPhone(v), J.cleanPhone(v), String(v));
  }
  assert.equal(C.lookupPhone("98765 43210"), "+919876543210");
  assert.equal(C.lookupPhone("98765"), "");
});

const bill = (code, at, more = {}) => ({ kind: "sale", status: "paid", code, customer_name: "Sunita Devi", customer_pan: "", customer_gstin: "", customer_state: "", customer_address: "", total_paise: 5000000, balance_paise: 0, created_at: at, ...more });

test("never seen: null", () => {
  assert.equal(C.customerSeen("+919876543210", {}), null);
  assert.equal(C.customerSeen("+919876543210", { bills: [], orders: [], schemes: [], girvi: [] }), null);
});

test("name from the newest record, details from the newest bill that has them, dues only from open sale bills", () => {
  const c = C.customerSeen("+919876543210", {
    bills: [
      bill("J/1", "2026-10-01T06:00:00Z", { customer_pan: "ABCDE1234F", customer_address: "Old Colony", status: "open", balance_paise: 1200000 }),
      bill("J/2", "2026-11-01T06:00:00Z", { customer_name: "Sunita", customer_address: "New Colony" }),
      bill("J/3", "2026-12-01T19:00:00Z", { customer_name: "", status: "open", balance_paise: 300050 }),
      bill("J/4", "2026-12-05T06:00:00Z", { status: "cancelled", balance_paise: 900000 }),          // a cancelled bill owes nothing
      bill("E/1", "2026-12-06T06:00:00Z", { kind: "estimate", status: "open", balance_paise: 700000, customer_name: "Sunita ji" }),   // an estimate is not udhaar
    ],
    orders: [
      { kind: "order", status: "karigar", code: "ORD/1", customer_name: "S. Devi", created_at: "2026-12-07T06:00:00Z" },
      { kind: "repair", status: "delivered", code: "REP/1", customer_name: "S. Devi", created_at: "2026-09-07T06:00:00Z" },
    ],
    schemes: [{ status: "active", code: "GS/1", customer_name: "Sunita", created_at: "2026-08-01T06:00:00Z" }, { status: "closed", code: "GS/0", customer_name: "Sunita", created_at: "2025-08-01T06:00:00Z" }],
    girvi: [{ status: "open", code: "GV/1", customer_name: "Sunita", created_at: "2026-07-01T06:00:00Z" }],
  });
  assert.equal(c.name, "S. Devi");                     // the newest record with a name (the order of 7 Dec)
  assert.equal(c.pan, "ABCDE1234F");
  assert.equal(c.address, "New Colony");
  assert.equal(c.bills, 3);                            // J/1, J/2, J/3: not the cancelled one, not the estimate
  assert.deepEqual(c.lastBill, { code: "J/3", day: "2026-12-02", paise: 5000000 });   // 19:00 UTC is the next day in India
  assert.deepEqual(c.due, { count: 2, paise: 1500050, codes: ["J/3", "J/1"] });
  assert.equal(c.ordersOpen, 1); assert.deepEqual(c.orderCodes, ["ORD/1"]);
  assert.equal(c.schemesActive, 1); assert.equal(c.girviOpen, 1);
});

test("only a scheme member so far: the name and address still come", () => {
  const c = C.customerSeen("+919876543210", { schemes: [{ status: "active", code: "GS/1", customer_name: " Ramesh ", customer_address: "Main Bazaar", created_at: "2026-08-01T06:00:00Z" }] });
  assert.equal(c.name, "Ramesh"); assert.equal(c.address, "Main Bazaar"); assert.equal(c.bills, 0); assert.equal(c.lastBill, null);
  assert.deepEqual(c.due, { count: 0, paise: 0, codes: [] });
});
