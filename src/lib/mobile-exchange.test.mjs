// A bill with an old phone taken in exchange is cancelled (lib/mobile-exchange.ts), against a database in memory: the phone leaves the
// stock and its purchase is cancelled, the books keep nothing of it, and nothing is half done when a step fails.
// Run: node --test src/lib/mobile-exchange.test.mjs
import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { createJiti } from "jiti";
import { standIn } from "./books-db.mjs";
import { makeShop, shopRows, uid } from "./books-sample.mjs";

const TODAY = "2026-12-28", NOW = Date.parse(`${TODAY}T06:00:00Z`); mock.timers.enable({ apis: ["Date"], now: NOW });
process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test"; process.env.SUPABASE_SERVICE_ROLE_KEY = "test"; process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
const here = (p) => new URL(p, import.meta.url).pathname, jiti = createJiti(import.meta.url, { alias: { "@": here("../"), "server-only": here("../../node_modules/next/dist/compiled/server-only/empty.js") } });
const [M, G, B, SV, BILL] = await Promise.all([jiti.import("./mobile.ts"), jiti.import("./gst.ts"), jiti.import("./books.ts"), jiti.import("./books-server.ts"), jiti.import("../app/api/mobile/bills/[id]/route.ts")]);
const OWNER = uid(1, 9), MS = { ...M.DEFAULT_MS_SETUP, shopName: "TEST Mobile House", gstOn: true, stateCode: "07" }, made = shopRows(makeShop({ M, G }, 7, { to: "2026-12-20" }), OWNER, MS);

function open() {
  const x = standIn(); globalThis.fetch = x.fetch; for (const [t, r] of Object.entries(made.rows)) x.put(t, r);
  const cancel = async (id) => { const a = await BILL.PATCH(new Request("http://app.test/api", { method: "PATCH", headers: { Authorization: `Bearer ${x.token(OWNER)}`, "Content-Type": "application/json" }, body: JSON.stringify({ action: "cancel", reason: "TEST wrong price" }) }), { params: Promise.resolve({ id }) }); return { status: a.status, d: await a.json() }; };
  // A bill of the made-up shop with an old phone; here it still lies in stock.
  const live = (b) => b.kind === "sale" && b.status !== "cancelled" && !x.db.ms_bills.some((r) => r.ref_bill_id === b.id) && !x.db.ms_jobs.some((j) => j.bill_id === b.id);
  const all = x.db.ms_purchases.filter((p) => p.notes.startsWith("Old phone taken in exchange")).map((p) => ({ p, bill: x.db.ms_bills.find((b) => b.code === p.bill_no && live(b)), unit: x.db.ms_units.find((u) => u.purchase_id === p.id) })).filter((c) => c.bill && c.unit && c.bill.created_at > "2026-06");
  assert.ok(all.length, "the made-up shop has such a bill"); const c = all[0]; Object.assign(c.unit, { imei1: "490154203237518", status: "in_stock", bill_id: null });
  const now = () => ({ bill: x.db.ms_bills.find((b) => b.id === c.bill.id).status, bought: x.db.ms_purchases.find((p) => p.id === c.p.id), unit: x.db.ms_units.find((u) => u.id === c.unit.id) ?? null });
  return { ...x, ...c, cancel, now, books: async () => (await SV.loadBooks(OWNER, MS, TODAY)).b };
}

test("cancelled: the old phone is out of stock, its purchase is cancelled, and the books keep nothing of it", async () => {
  const x = open(), was = await x.books(), mine = (b) => b.entries.filter((e) => e.id.startsWith(`purchase:${x.p.id}`) || e.id.startsWith(`bill:${x.bill.id}`)); assert.ok(mine(was).length >= 3);
  const r = await x.cancel(x.bill.id); assert.equal(r.status, 200, JSON.stringify(r.d)); assert.equal(r.d.bill.status, "cancelled");
  assert.match(r.d.note.en, /IMEI 490154203237518.*out of your stock.*give it back/); assert.match(r.d.note.hi, /490154203237518.*stock से हट गया/);
  const n = x.now(); assert.equal(n.unit, null, "its IMEI is free for the bill made again"); assert.equal(n.bought.status, "cancelled"); assert.match(n.bought.notes, /^Old phone taken in exchange on bill .* · Bill cancelled, the old phone went back to the customer/);
  const b = await x.books(), who = was.entries.find((e) => e.id === `purchase:${x.p.id}`).lines.find((l) => l.acc === "suppliers").party, owed = (k) => k.entries.reduce((a, e) => a + e.lines.reduce((s, l) => s + (l.acc === "suppliers" && l.party === who ? l.p : 0), 0), 0);
  assert.deepEqual(mine(b), []); assert.equal(B.balOf(B.balancesOn(b, TODAY), "exchange"), 0); assert.equal(owed(b), owed(was), "nothing is owed to the customer for a phone they took back");
  for (const e of b.entries) assert.equal(e.lines.reduce((a, l) => a + l.p, 0), 0, e.id);
  assert.equal((await x.cancel(x.bill.id)).status, 400, "already cancelled");
});

test("the old phone is sold already: the bill is not cancelled, and nothing changes", async () => {
  const x = open(); x.unit.status = "sold"; x.unit.bill_id = x.db.ms_bills.find((b) => b.id !== x.bill.id).id; const before = JSON.stringify([x.db.ms_bills, x.db.ms_purchases, x.db.ms_units, x.db.ms_items]);
  const r = await x.cancel(x.bill.id); assert.equal(r.status, 409, JSON.stringify(r.d)); assert.match(r.d.error, /no longer in your stock.*Return items/); assert.match(r.d.hi, /सामान वापसी/);
  assert.equal(JSON.stringify([x.db.ms_bills, x.db.ms_purchases, x.db.ms_units, x.db.ms_items]), before);
});

test("a debit note stands on the purchase: the bill is cancelled and the purchase stays for the books", async () => {
  const x = open(); x.put("ms_papers", [{ id: uid(901, 9), owner_id: OWNER, kind: "debit", status: "done", number: 9901, fin_year: "2026-27", code: "DN/2026-27/9901", token: "tdn9901", party_name: x.p.supplier_name, purchase_id: x.p.id, lines: [], total_paise: x.p.total_paise, meta: {}, created_at: "2026-12-21T06:00:00.000Z" }]);
  const r = await x.cancel(x.bill.id); assert.equal(r.status, 200, JSON.stringify(r.d)); assert.equal(r.d.note, undefined); const n = x.now(); assert.deepEqual([n.bill, n.bought.status, n.unit.status], ["cancelled", "received", "in_stock"]);
});

test("the bill cannot be saved: the phone and its purchase are put back; the next tap finishes it", async () => {
  const x = open(), real = x.fetch, notes = x.p.notes; let fail = 1;
  globalThis.fetch = (url, init = {}) => (fail && init.method === "PATCH" && String(url).includes("/ms_bills?") ? (fail--, Promise.resolve(new Response("{}", { status: 503 }))) : real(url, init));
  const r = await x.cancel(x.bill.id); assert.equal(r.status, 500); let n = x.now(); assert.deepEqual([n.bill === "cancelled", n.bought.status, n.bought.notes, n.unit?.status, n.unit?.imei1, n.unit?.purchase_id], [false, "received", notes, "in_stock", "490154203237518", x.p.id]);
  assert.equal((await x.cancel(x.bill.id)).status, 200); n = x.now(); assert.deepEqual([n.bill, n.bought.status, n.unit], ["cancelled", "cancelled", null]);
});

test("the purchases cannot be read: nothing is cancelled half; and a half left by a broken try is finished", async () => {
  const x = open(), real = x.fetch; globalThis.fetch = (url, init = {}) => (String(url).includes("/ms_purchases?") ? Promise.resolve(new Response("{}", { status: 503 })) : real(url, init));
  const r = await x.cancel(x.bill.id); assert.equal(r.status, 502, JSON.stringify(r.d)); assert.deepEqual([x.now().bill === "cancelled", x.now().unit.status], [false, "in_stock"]); globalThis.fetch = real;
  // The unit went, the rest did not (two failures in a row): the next tap cancels the purchase and the bill.
  x.db.ms_units = x.db.ms_units.filter((u) => u.id !== x.unit.id); const ok = await x.cancel(x.bill.id); assert.equal(ok.status, 200); assert.match(ok.d.note.en, /purchase of the old phone.*cancelled with it/); assert.deepEqual([x.now().bill, x.now().bought.status], ["cancelled", "cancelled"]);
});

test("a bill without an exchange is cancelled as before, and asks nothing about purchases", async () => {
  const x = open(), plain = x.db.ms_bills.find((b) => b.kind === "sale" && b.status !== "cancelled" && !b.payments.some((p) => /^Exchange /.test(p.ref ?? "")) && !x.db.ms_bills.some((r) => r.ref_bill_id === b.id) && !x.db.ms_jobs.some((j) => j.bill_id === b.id));
  x.seen.length = 0; const r = await x.cancel(plain.id); assert.equal(r.status, 200, JSON.stringify(r.d)); assert.equal(r.d.note, undefined); assert.ok(!x.seen.some((s) => /ms_purchases|DELETE/.test(s)));
});
