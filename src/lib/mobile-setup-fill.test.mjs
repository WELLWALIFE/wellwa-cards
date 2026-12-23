import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const M = await jiti.import("./mobile.ts");

test("shop settings: empty boxes take what the account has, a typed box is never touched, GST is not switched on", () => {
  const acc = { phone: "9876543210", address: "12 MG Road, Indore", gstin: "23abcde1234f1z5", upi: "shop@okaxis" };
  const a = M.fillSetup(M.DEFAULT_MS_SETUP, acc);
  assert.deepEqual(a.filled, ["phone", "address", "gstin", "upi"]);
  assert.equal(a.setup.gstin, "23ABCDE1234F1Z5"); assert.equal(a.setup.gstOn, false); assert.equal(a.setup.upi, "shop@okaxis");
  const mine = { ...M.DEFAULT_MS_SETUP, phone: "0731-222333", upi: "mine@ybl" };
  const b = M.fillSetup(mine, acc);
  assert.equal(b.setup.phone, "0731-222333"); assert.equal(b.setup.upi, "mine@ybl"); assert.deepEqual(b.filled, ["address", "gstin"]);
  assert.deepEqual(M.fillSetup(mine, null).filled, []); assert.deepEqual(M.fillSetup(mine, { gstin: "bad" }).filled, []);
  assert.equal(M.DEFAULT_MS_SETUP.phone, "");   // the default itself is not changed
});
test("the logo on a bill: only a safe https picture, never stored with the settings, on unless the owner turns it off", () => {
  assert.equal(M.billLogo("https://cdn.example.com/a/logo.png"), "https://cdn.example.com/a/logo.png");
  for (const bad of ["http://x.com/a.png", "javascript:alert(1)", 'https://x.com/a.png" onerror="x', "", null, "https://shubhora.com/art/brand/shubhora-logo.png"]) assert.equal(M.billLogo(bad), "", String(bad));
  const c = M.cleanMsSetup({ logo: "https://evil.example/x.png", shopName: "A" });
  assert.equal(c.logo, ""); assert.equal(c.showLogo, true); assert.equal(M.cleanMsSetup({ showLogo: false }).showLogo, false);
});
test("a card with a photo but no logo: the bill gets no picture", () => {
  assert.equal(M.cardLogo({ avatarUrl: "https://cdn.example.com/face.jpg" }), "");
  assert.equal(M.cardLogo({ avatarUrl: "https://cdn.example.com/face.jpg", site: {} }), "");
  assert.equal(M.cardLogo({ avatarUrl: "https://cdn.example.com/face.jpg", site: { logoUrl: "https://cdn.example.com/logo.png" } }), "https://cdn.example.com/logo.png");
  assert.equal(M.cardLogo({ site: { logoUrl: "https://shubhora.com/art/brand/shubhora-mark.png" } }), ""); assert.equal(M.cardLogo(null), "");
});
test("udhaar by age: up to 30 days, 31 to 60, and older; paid bills do not count", () => {
  const now = Date.parse("2026-12-23T12:00:00Z"); const ago = (d) => new Date(now - d * 86400000).toISOString();
  assert.deepEqual(M.dueAgeing([{ balance_paise: 1000, created_at: ago(2) }, { balance_paise: 500, created_at: ago(30) }, { balance_paise: 700, created_at: ago(45) }, { balance_paise: 900, created_at: ago(200) }, { balance_paise: 0, created_at: ago(300) }, { balance_paise: -50, created_at: ago(300) }], now), { d30: 1500, d60: 700, older: 900 });
});
test("at the counter: a bill kept aside and taken back, the udhaar limit, and the lists as files", () => {
  let held = M.holdBill([], { cart: [1] }, "  Asha  ", 1000);
  held = M.holdBill(held, { cart: [2] }, "", 2000);
  assert.deepEqual(held.map((h) => h.label), ["—", "Asha"]); assert.equal(held[0].data.cart[0], 2);
  for (let i = 0; i < 15; i++) held = M.holdBill(held, { i }, "x", 3000 + i);
  assert.equal(held.length, 10);
  assert.equal(M.readHeld(JSON.stringify(held)).length, 10); assert.deepEqual(M.readHeld("not json"), []); assert.deepEqual(M.readHeld('[{"id":1}]'), []);
  assert.equal(M.overLimit(0, 999999), false); assert.equal(M.overLimit(500000, 400000, 100000), false); assert.equal(M.overLimit(500000, 400000, 100001), true);
  assert.equal(M.cleanMsSetup({ creditLimit: 500000 }).creditLimit, 500000); assert.equal(M.cleanMsSetup({ creditLimit: -5 }).creditLimit, 0);
  const rows = M.billsCsvRows([{ code: "MB-1", created_at: "2026-12-23T20:00:00Z", kind: "sale", status: "open", customer_name: "Asha", customer_phone: "+919876543210", total_paise: 150000, balance_paise: 50000 }]);
  assert.deepEqual(rows[1], ["2026-12-24", "MB-1", "sale", "Asha", "9876543210", 1500, 1000, 500, "open"]);
  assert.deepEqual(M.expensesCsvRows([{ id: "e", owner_id: "o", day: "2026-12-01", category: "rent", amount_paise: 800000, mode: "upi", note: "Dec", store: "", created_by: null, created_by_name: "Owner", created_at: "" }])[1], ["2026-12-01", "Rent", 8000, "upi", "Dec", "Owner"]);
});
test("stock: low items become an order, and what did not sell is listed", () => {
  const it = (id, stock, low_qty, more = {}) => ({ id, name: id, active: true, kind: "accessory", low_qty, stock, cost_paise: 1000, ...more });
  const items = [it("a", 2, 5), it("b", 9, 5), it("c", 0, 0), it("d", 0, 0, { kind: "service" }), it("e", 0, 3, { active: false }), it("f", -2, 4)];
  assert.deepEqual(M.lowToOrder(items).map((x) => `${x.item.id}:${x.qty}`), ["a:8", "c:1", "f:8"]);
  assert.deepEqual(M.slowStock([it("a", 2, 0), it("b", 50, 0), it("c", 0, 0), it("g", 5, 0)], (i) => `${i.name} X`, ["B x", "g"]).map((i) => i.id), ["a"]);
});
test("items from a CSV file: columns in any order, quotes, repeats and empty rows", () => {
  const got = M.itemsFromCsv('\ufeffBarcode,Item name,Selling price,Stock,GST %\r\n8901,"Cover, blue ""soft""",₹1,250.50,12,18\n,Charger,299,,\n\n,charger,1,1,\n,,5,5,\n');
  assert.equal(got.error, "");
  assert.deepEqual(got.items.map((i) => [i.name, i.price_paise, i.qty, i.barcode, i.gst_bp]), [['Cover, blue "soft"', 100, 251, "8901", 1200], ["Charger", 29900, 0, "", undefined]]);
  assert.ok(M.itemsFromCsv("Price\n5").error.includes("Name")); assert.ok(M.itemsFromCsv("Name").error); assert.ok(M.itemsFromCsv("Name\n \n").error);
});
