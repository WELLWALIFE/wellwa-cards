// A bill's online payment page (lib/merchant-pay.ts) against a fake Razorpay: the whole balance by default; with the shop's "a part may be
// paid" switch the page takes a part, and each part is written on the bill once, the rest stays due. Run: node --test src/lib/merchant-pay.test.mjs
import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { createJiti } from "jiti";
import { standIn } from "./books-db.mjs";
import { uid } from "./books-sample.mjs";

const NOW = Date.parse("2026-12-29T06:00:00Z"); mock.timers.enable({ apis: ["Date"], now: NOW });
process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test"; process.env.SUPABASE_SERVICE_ROLE_KEY = "test"; process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
const here = (p) => new URL(p, import.meta.url).pathname, jiti = createJiti(import.meta.url, { alias: { "@": here("../"), "server-only": here("../../node_modules/next/dist/compiled/server-only/empty.js") } });
const [M, MP] = await Promise.all([jiti.import("./mobile.ts"), jiti.import("./merchant-pay.ts")]);
let n = 0, OWNER = "", BILL = "";   // another owner for each test: the shop's settings are remembered for a minute

function open(setup = {}) {
  n += 1; OWNER = uid(n, 9); BILL = uid(500 + n, 9);
  const x = standIn(); const real = x.fetch; const rzp = { made: [], links: new Map() };
  globalThis.fetch = (url, init = {}) => {
    const u = String(url);
    if (!u.startsWith("https://api.razorpay.com/v1/payment_links")) return real(url, init);
    if (init.method === "POST") { const b = JSON.parse(init.body); const id = `plink_${String(rzp.made.length + 1).padStart(8, "0")}`; const link = { id, short_url: `https://rzp.io/${id}`, status: "created", amount: b.amount, amount_paid: 0, notes: b.notes, payments: [] }; rzp.made.push(b); rzp.links.set(id, link); return Promise.resolve(new Response(JSON.stringify(link), { status: 200 })); }
    const id = u.split("/").pop(); const l = rzp.links.get(id); return Promise.resolve(new Response(JSON.stringify(l ?? { error: { description: "not found" } }), { status: l ? 200 : 400 }));
  };
  x.put("profiles", [{ id: OWNER, full_name: "TEST Owner", plan: "pro", plan_expires_at: null, saas_expires_at: null }]);
  x.put("owner_prefs", [{ owner_id: OWNER, crm: { mobileSetup: { ...M.DEFAULT_MS_SETUP, shopName: "TEST Store", ...setup }, onlinePay: { keyId: "rzp_test_ABCDEFGH1234", sealed: MP.seal("secret-secret-1") } } }]);
  x.put("ms_bills", [{ id: BILL, owner_id: OWNER, kind: "sale", number: 7, fin_year: "2026-27", code: "MB/2026-27/7", status: "open", customer_name: "Asha", customer_phone: "+919876543210", lines: [M.cleanLine({ name: "Charger", qty: 1, price: 150000 })], payments: [], total_paise: 150000, balance_paise: 150000, gst_paise: 0, profit_paise: 0, gst_on: false, notes: "", token: "abcdef0123456789", created_at: "2026-12-28T06:00:00.000Z" }]);
  const bill = () => x.db.ms_bills[0];
  const pay = (id, paise, status) => { const l = rzp.links.get(id); l.amount_paid += paise; l.status = status; l.payments.push({ payment_id: `pay_${l.payments.length + 1}`, amount: paise, status: "captured" }); };
  return { ...x, rzp, bill, pay, make: () => MP.createBillLink(bill(), "TEST Store", "https://app.test/api/mb/paid"), settle: (id) => MP.settleBillLink(BILL, "abcdef0123456789", id) };
}

test("by default the page is for the whole balance, and a page paid in full settles the bill once", async () => {
  const x = open();
  const r = await x.make(); assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(x.rzp.made[0].accept_partial, false); assert.equal(x.rzp.made[0].amount, 150000); assert.equal(x.rzp.made[0].first_min_partial_amount, undefined);
  const id = [...x.rzp.links.keys()][0];
  assert.equal(await x.settle(id), false, "nothing paid yet"); assert.equal(x.bill().status, "open");
  x.pay(id, 150000, "paid"); assert.equal(await x.settle(id), true); assert.equal(x.bill().status, "paid"); assert.equal(x.bill().balance_paise, 0); assert.equal(x.bill().payments.length, 1); assert.equal(x.bill().payments[0].ref, `Razorpay ${id} pay_1`);
  assert.equal(await x.settle(id), true, "asked again: nothing written twice"); assert.equal(x.bill().payments.length, 1);
});

test("with the switch on, the page takes a part; each part is written once and the rest stays due", async () => {
  const x = open({ payPart: true });
  const r = await x.make(); assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(x.rzp.made[0].accept_partial, true); assert.equal(x.rzp.made[0].first_min_partial_amount, 100);
  const id = [...x.rzp.links.keys()][0];
  x.pay(id, 50000, "partially_paid"); assert.equal(await x.settle(id), true);
  assert.deepEqual([x.bill().status, x.bill().balance_paise, x.bill().payments.length, x.bill().payments[0].paise], ["open", 100000, 1, 50000]);
  assert.equal(await x.settle(id), true, "the same part again: not written twice"); assert.equal(x.bill().payments.length, 1);
  x.pay(id, 40000, "partially_paid"); assert.equal(await x.settle(id), true);
  assert.deepEqual([x.bill().status, x.bill().balance_paise, x.bill().payments.map((p) => p.paise)], ["open", 60000, [50000, 40000]]); assert.equal(x.bill().payments[1].ref, `Razorpay ${id} pay_2`);
  x.pay(id, 60000, "paid"); assert.equal(await x.settle(id), true); assert.deepEqual([x.bill().status, x.bill().balance_paise, x.bill().payments.length], ["paid", 0, 3]);
});

test("a page of another bill, or an unknown page, writes nothing", async () => {
  const x = open({ payPart: true });
  await x.make(); const id = [...x.rzp.links.keys()][0]; x.rzp.links.get(id).notes.bill_id = uid(501, 9); x.pay(id, 50000, "partially_paid");
  assert.equal(await x.settle(id), false); assert.equal(x.bill().payments.length, 0);
  assert.equal(await x.settle("plink_nothere1"), false); assert.equal(await x.settle("bad id"), false);
});
