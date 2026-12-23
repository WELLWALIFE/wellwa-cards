import test from "node:test";
import assert from "node:assert/strict";
const L = await import("./ledger.ts");

const pay = (paise, at, mode = "cash", ref = "") => ({ mode, paise, ref, at });
test("a customer's account: bills and payments oldest first with a running balance; cancelled bills, estimates and return bills are left out", () => {
  const l = L.ledgerOf([
    { kind: "sale", status: "open", code: "MB/2", total_paise: 50000, payments: [pay(20000, "2026-12-05T06:00:00.000Z", "upi")], created_at: "2026-12-03T06:00:00.000Z" },
    { kind: "sale", status: "paid", code: "MB/1", total_paise: 30000, payments: [pay(30000, "2026-12-01T06:00:00.000Z")], created_at: "2026-12-01T06:00:00.000Z" },
    { kind: "sale", status: "cancelled", code: "MB/3", total_paise: 99900, payments: [], created_at: "2026-12-04T06:00:00.000Z" },
    { kind: "return", status: "paid", code: "CN/1", total_paise: 10000, payments: [], created_at: "2026-12-04T06:00:00.000Z" },
    { kind: "estimate", status: "open", code: "EST/1", total_paise: 70000, payments: [], created_at: "2026-12-04T06:00:00.000Z" },
  ]);
  assert.deepEqual(l.rows.map((r) => [r.code, r.what, r.balance]), [["MB/1", "bill", 30000], ["MB/1", "paid", 0], ["MB/2", "bill", 50000], ["MB/2", "paid", 30000]]);
  assert.deepEqual([l.billed, l.paid, l.balance], [80000, 50000, 30000]);
  assert.equal(l.rows[3].note, "UPI");
});
test("the account as a file and as a WhatsApp text", () => {
  const l = L.ledgerOf([{ kind: "sale", status: "open", code: "MB/9", total_paise: 123400, payments: [pay(23400, "2026-12-02T20:00:00.000Z", "cash", "Return CN/2")], created_at: "2026-12-02T19:00:00.000Z" }]);
  assert.equal(l.rows[0].day, "2026-12-03");   // 00:30 in India
  const csv = L.ledgerCsv(l, "Ravi, Jaipur", "+919876543210");
  assert.match(csv, /"Ravi, Jaipur"/); assert.match(csv, /1234\.00/); assert.match(csv, /Total,,,,1234\.00,234\.00,1000\.00/);
  assert.match(L.ledgerText(l, "Ravi", "Shree Mobiles"), /बाक़ी: ₹1,000/);
  assert.match(L.ledgerText(L.ledgerOf([]), "Ravi", "Shree Mobiles", false), /Nothing to pay/);
});
