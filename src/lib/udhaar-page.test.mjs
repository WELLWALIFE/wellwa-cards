import { test } from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url);
const { UDHAAR, UDHAAR_TABS, udhaarTab, udhaarHref, oweLists, oweFind } = await jiti.import("./udhaar-page.ts");

const AS = "0a1b2c3d-1111-2222-3333-444455556666";

test("the tab of the page: today only when asked and no customer is in the address", () => {
  assert.equal(udhaarTab(null), "all");
  assert.equal(udhaarTab("today"), "today");
  assert.equal(udhaarTab("junk"), "all");
  assert.equal(udhaarTab("today", "9876543210"), "all");
  assert.equal(udhaarTab("today", "98"), "today");
  assert.deepEqual(UDHAAR_TABS.map((t) => t.key), ["today", "all"]);
  for (const t of UDHAAR_TABS) assert.ok(t.en && t.hi);
});

test("an old address lands on the one page and keeps the shop and the customer", () => {
  assert.equal(udhaarHref(), UDHAAR);
  assert.equal(udhaarHref({}, "today"), `${UDHAAR}?tab=today`);
  assert.equal(udhaarHref({ as: AS }, "today"), `${UDHAAR}?tab=today&as=${AS}`);
  assert.equal(udhaarHref({ phone: "+91 98765 43210", as: AS }), `${UDHAAR}?phone=9876543210&as=${AS}`);
  assert.equal(udhaarHref({ phone: "9876543210" }, "today"), `${UDHAAR}?phone=9876543210`);
});

test("nothing else of the old address is carried over", () => {
  assert.equal(udhaarHref({ as: "x' or 1=1", phone: "12", next: "https://evil.example", tab: "today" }), UDHAAR);
  assert.equal(udhaarHref({ as: [AS, AS], phone: ["9876543210"] }), UDHAAR);
});

test("unpaid bills: one line per customer with a number, name-only udhaar bill by bill", () => {
  const { owe, noPhone, total } = oweLists([
    { id: "1", code: "B-1", customer_phone: "+919876543210", customer_name: "", balance_paise: 5000 },
    { id: "2", code: "B-2", customer_phone: "9876543210", customer_name: "Ravi", balance_paise: 2500 },
    { id: "3", code: "B-3", customer_phone: "9000000001", customer_name: "Sita", balance_paise: 90000 },
    { id: "4", code: "B-4", customer_phone: "", customer_name: "Mohan", balance_paise: 1200 },
    { id: "5", code: "B-5", customer_phone: null, customer_name: "Anil", balance_paise: 700 },
    { id: "6", code: "B-6", customer_phone: "9000000002", customer_name: "Paid", balance_paise: 0 },
    { id: "7", code: null, customer_phone: "12345", customer_name: null, balance_paise: 300 },
  ]);
  assert.deepEqual(owe, [{ phone: "9000000001", name: "Sita", paise: 90000, bills: 1 }, { phone: "9876543210", name: "Ravi", paise: 7500, bills: 2 }]);
  assert.deepEqual(noPhone.map((x) => [x.name, x.code, x.paise]), [["", "", 300], ["Anil", "B-5", 700], ["Mohan", "B-4", 1200]]);
  assert.equal(total, 5000 + 2500 + 90000 + 1200 + 700 + 300);
  assert.equal(owe.reduce((a, x) => a + x.paise, 0) + noPhone.reduce((a, x) => a + x.paise, 0), total);
});

test("no bills, no lists", () => {
  assert.deepEqual(oweLists([]), { owe: [], noPhone: [], total: 0 });
});

test("the search finds by name or by digits of the number", () => {
  const owe = [{ phone: "9000000001", name: "Sita Devi", paise: 1, bills: 1 }, { phone: "9876543210", name: "Ravi", paise: 1, bills: 1 }];
  assert.deepEqual(oweFind(owe, "").length, 2);
  assert.deepEqual(oweFind(owe, " sita ").map((x) => x.phone), ["9000000001"]);
  assert.deepEqual(oweFind(owe, "98765").map((x) => x.name), ["Ravi"]);
  assert.deepEqual(oweFind(owe, "zzz"), []);
});
