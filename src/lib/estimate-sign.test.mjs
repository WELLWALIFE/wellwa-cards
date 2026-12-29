// An estimate accepted on the customer's link is signed: name, time, IP (lib/estimate-sign.ts, api/mb/accept). Against the database in
// memory: the bill is made once, the estimate is closed with the signature, the signature's line stands on the bill, and without a name
// nothing happens. Run: node --test src/lib/estimate-sign.test.mjs
import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { createJiti } from "jiti";
import { standIn } from "./books-db.mjs";
import { makeShop, shopRows, uid } from "./books-sample.mjs";

const TODAY = "2026-12-29", NOW = Date.parse(`${TODAY}T10:35:00Z`); mock.timers.enable({ apis: ["Date"], now: NOW });
process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test"; process.env.SUPABASE_SERVICE_ROLE_KEY = "test"; process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
const here = (p) => new URL(p, import.meta.url).pathname, jiti = createJiti(import.meta.url, { alias: { "@": here("../"), "server-only": here("../../node_modules/next/dist/compiled/server-only/empty.js") } });
const [M, G, S, ACCEPT] = await Promise.all([jiti.import("./mobile.ts"), jiti.import("./gst.ts"), jiti.import("./estimate-sign.ts"), jiti.import("../app/api/mb/accept/route.ts")]);
const OWNER = uid(1, 9), MS = { ...M.DEFAULT_MS_SETUP, shopName: "TEST Mobile House" }, made = shopRows(makeShop({ M, G }, 7, { to: "2026-12-20" }), OWNER, MS);

let ipN = 0;
function open() {
  const ip = `203.0.113.${++ipN}`;   // each test is another visitor: the route lets one visitor accept 6 times in 10 minutes
  const x = standIn(); globalThis.fetch = x.fetch; for (const [t, r] of Object.entries(made.rows)) x.put(t, r);
  // One open estimate of plain (not serial) goods, so that the shop need not pick an IMEI.
  const goods = x.db.ms_items.filter((i) => !i.serial && i.kind !== "service").slice(0, 2);
  assert.ok(goods.length, "the made-up shop has plain goods");
  const est = { id: uid(777, 9), owner_id: OWNER, kind: "estimate", number: 901, fin_year: "2026-27", code: "ME/2026-27/901", status: "open", customer_name: "Rahul", customer_phone: "+919876543210", customer_gstin: "", customer_state: "",
    lines: goods.map((g) => M.cleanLine({ itemId: g.id, name: g.name, qty: 1, price: g.price_paise, gstBp: g.gst_bp })), payments: [], discount_paise: 0, total_paise: goods.reduce((a, g) => a + g.price_paise, 0), gst_paise: 0, balance_paise: 0, profit_paise: 0, gst_on: false, notes: "Delivery by Friday", token: "abcdef0123456789", created_at: "2026-12-28T06:00:00.000Z" };
  x.put("ms_bills", [est]);
  const accept = async (body, headers = {}) => { const r = await ACCEPT.POST(new Request("http://app.test/api/mb/accept", { method: "POST", headers: { "Content-Type": "application/json", "x-forwarded-for": `10.0.0.7, ${ip}`, "user-agent": "TestBrowser/1.0", ...headers }, body: JSON.stringify({ id: est.id, t: est.token, ...body }) })); return { status: r.status, d: await r.json() }; };
  return { ...x, ip, est, accept, row: () => x.db.ms_bills.find((b) => b.id === est.id), bill: () => x.db.ms_bills.find((b) => b.client_id === `est-${est.id}`) };
}

test("the pure part: a name must be a name; the line names who, when and from where", () => {
  assert.equal(S.signerName("  Rahul   Verma "), "Rahul Verma"); assert.equal(S.signerName("R"), ""); assert.equal(S.signerName("12345"), ""); assert.equal(S.signerName(null), "");
  assert.equal(S.signerName("राहुल"), "राहुल");
  const a = S.acceptedBy("Rahul", "203.0.113.9", "TestBrowser/1.0", new Date(NOW)); assert.deepEqual(a, { name: "Rahul", at: "2026-12-29T10:35:00.000Z", ip: "203.0.113.9", ua: "TestBrowser/1.0" });
  assert.match(S.acceptedLine(a), /^Accepted online by Rahul on 29 Dec 2026, 4:05 pm \(IP 203\.0\.113\.9\)$/);
  assert.match(S.acceptedLine(a, true), /^Rahul ने online स्वीकार किया, .*\(IP 203\.0\.113\.9\)$/);
});

test("accepted with a name: the bill is made once with the signature in its notes, and the estimate keeps the signature", async () => {
  const x = open();
  const r = await x.accept({ name: " Rahul Verma " }); assert.equal(r.status, 200, JSON.stringify(r.d)); assert.match(r.d.url, /\/mb\/.+\?t=/);
  const bill = x.bill(); assert.ok(bill, "a sale bill was made from the estimate"); assert.equal(bill.kind, "sale"); assert.ok(Math.abs(bill.total_paise - x.est.total_paise) < 100, "the same goods at the same prices");
  assert.match(bill.notes, /^Delivery by Friday · Accepted online by Rahul Verma on 29 Dec 2026, 4:05 pm \(IP 203\.0\.113\.\d+\)$/);
  assert.equal(bill.created_by_name, "Customer (accepted online: Rahul Verma)");
  const est = x.row(); assert.equal(est.status, "converted"); assert.deepEqual(est.accepted, { name: "Rahul Verma", at: "2026-12-29T10:35:00.000Z", ip: x.ip, ua: "TestBrowser/1.0" });
  // Tapped again (or the same link opened twice): the same bill, nothing new.
  const again = await x.accept({ name: "Somebody Else" }); assert.equal(again.status, 200); assert.equal(again.d.url, r.d.url); assert.equal(x.db.ms_bills.filter((b) => b.client_id === `est-${x.est.id}`).length, 1);
  assert.equal(x.row().accepted.name, "Rahul Verma", "the first signature stays");
});

test("no name, or one letter: nothing is made and the estimate stays open", async () => {
  const x = open();
  for (const name of [undefined, "", "R", "   "]) { const r = await x.accept({ name }); assert.equal(r.status, 400, JSON.stringify(r.d)); assert.equal(r.d.code, "name"); }
  assert.equal(x.bill(), undefined); assert.equal(x.row().status, "open"); assert.equal(x.row().accepted ?? null, null);
});

test("migration 0153 not run (no `accepted` column): the estimate is still closed and the signature stands in the bill's notes", async () => {
  const x = open(), real = x.fetch;
  globalThis.fetch = (url, init = {}) => (init.method === "PATCH" && String(url).includes("/ms_bills?") && String(init.body).includes('"accepted"') ? Promise.resolve(new Response(JSON.stringify({ code: "PGRST204", message: "Could not find the 'accepted' column of 'ms_bills' in the schema cache" }), { status: 400 })) : real(url, init));
  const r = await x.accept({ name: "Rahul" }); assert.equal(r.status, 200, JSON.stringify(r.d));
  assert.equal(x.row().status, "converted"); assert.equal(x.row().accepted ?? null, null); assert.match(x.bill().notes, /Accepted online by Rahul/);
});
