// Bills without internet (lib/mobile-offline.ts, api/mobile/bills): the queue on the phone, the retry, the count, and — on the server — a
// bill sent twice with the same client id is saved once with one number, so no sync can make two bills. Run: node --test src/lib/mobile-offline.test.mjs
import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { createJiti } from "jiti";
import { standIn } from "./books-db.mjs";
import { makeShop, shopRows, uid } from "./books-sample.mjs";

const NOW = Date.parse("2026-12-29T06:00:00Z"); mock.timers.enable({ apis: ["Date"], now: NOW });
process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test"; process.env.SUPABASE_SERVICE_ROLE_KEY = "test"; process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
// A phone's storage for the queue.
const store = new Map(); globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k), clear: () => store.clear(), key: () => null, get length() { return store.size; } };
globalThis.window = globalThis;
const here = (p) => new URL(p, import.meta.url).pathname, jiti = createJiti(import.meta.url, { alias: { "@": here("../"), "server-only": here("../../node_modules/next/dist/compiled/server-only/empty.js") } });
const [M, G, BILLS] = await Promise.all([jiti.import("./mobile.ts"), jiti.import("./gst.ts"), jiti.import("../app/api/mobile/bills/route.ts")]);
const OWNER = uid(1, 9), MS = { ...M.DEFAULT_MS_SETUP, shopName: "TEST Mobile House" }, made = shopRows(makeShop({ M, G }, 7, { to: "2026-12-20" }), OWNER, MS);

function open() {
  const x = standIn(); globalThis.fetch = x.fetch; for (const [t, r] of Object.entries(made.rows)) x.put(t, r);
  const good = x.db.ms_items.find((i) => !i.serial && i.kind !== "service" && i.qty >= 5);
  const body = (cid) => ({ kind: "sale", client_id: cid, lines: [{ itemId: good.id, name: good.name, qty: 1, price: good.price_paise }], payments: [{ mode: "cash", paise: good.price_paise }], customer_name: "Asha", customer_phone: "9876543210" });
  const post = async (b) => { const r = await BILLS.POST(new Request("http://app.test/api/mobile/bills", { method: "POST", headers: { Authorization: `Bearer ${x.token(OWNER)}`, "Content-Type": "application/json" }, body: JSON.stringify(b) })); return { status: r.status, d: await r.json() }; };
  return { ...x, good, body, post, qty: () => x.db.ms_items.find((i) => i.id === good.id).qty };
}

test("server: the same offline bill sent twice (a retry, two taps) is one bill with one number, and the stock goes out once", async () => {
  const x = open(), q0 = x.qty(), cid = "c-1767000000000-abcdefgh";
  const a = await x.post(x.body(cid)); assert.equal(a.status, 200, JSON.stringify(a.d)); assert.ok(a.d.bill.number > 0);
  const b = await x.post(x.body(cid)); assert.equal(b.status, 200); assert.equal(b.d.bill.id, a.d.bill.id); assert.equal(b.d.bill.number, a.d.bill.number); assert.equal(b.d.sent, null);
  assert.equal(x.db.ms_bills.filter((r) => r.client_id === cid).length, 1); assert.equal(x.qty(), q0 - 1);
  // Another bill from the same phone gets the next number; the queue's order is the numbers' order.
  const c = await x.post(x.body("c-1767000000001-abcdefgh")); assert.equal(c.d.bill.number, a.d.bill.number + 1);
  // The same two at the same instant: one wins, the other gets the twin.
  const cid2 = "c-1767000000002-abcdefgh", [p, q] = await Promise.all([x.post(x.body(cid2)), x.post(x.body(cid2))]);
  assert.equal(p.status, 200); assert.equal(q.status, 200); assert.equal(p.d.bill.id, q.d.bill.id); assert.equal(x.db.ms_bills.filter((r) => r.client_id === cid2).length, 1);
});

test("phone: a bill made offline waits in the queue with its count; the sync sends oldest first, stops when the server is down, keeps what it refused", async () => {
  const x = open(); store.clear();
  const O = await jiti.import("./mobile-offline.ts");
  assert.deepEqual(O.queued(), []);
  assert.equal(O.enqueue({ client_id: "c-offline-1", at: "2026-12-29T05:00:00Z", body: x.body("c-offline-1"), total: 100, name: "Asha" }), true);
  assert.equal(O.enqueue({ client_id: "c-offline-2", at: "2026-12-29T05:01:00Z", body: { ...x.body("c-offline-2"), lines: [] }, total: 100, name: "Bablu" }), true);
  assert.equal(O.enqueue({ client_id: "c-offline-3", at: "2026-12-29T05:02:00Z", body: x.body("c-offline-3"), total: 100, name: "Chetan" }), true);
  assert.equal(O.queued().length, 3, "the strip's count");
  // The app's own fetch helper goes to /api/mobile/bills on this origin: answer it with the route.
  const real = globalThis.fetch; let down = false;
  globalThis.fetch = async (url, init = {}) => { const u = String(url); if (u.includes("/api/mobile/bills")) { if (down) return new Response("{}", { status: 503 }); return BILLS.POST(new Request("http://app.test/api/mobile/bills", { method: "POST", headers: { Authorization: `Bearer ${x.token(OWNER)}`, "Content-Type": "application/json" }, body: init.body })); } return real(url, init); };
  let r = await O.syncQueue(null); assert.deepEqual(r, { sent: 2, left: 1 }, "c-1 and c-3 went; c-2 (no item) stays");
  const left = O.queued(); assert.equal(left[0].client_id, "c-offline-2"); assert.match(left[0].error, /Add at least one item/);
  assert.deepEqual(x.db.ms_bills.filter((b) => /^c-offline-[13]$/.test(b.client_id ?? "")).map((b) => b.client_id), ["c-offline-1", "c-offline-3"]);
  // "Send now" asks again; the server is down: nothing is lost, the bill waits.
  O.askAgain(null); down = true; r = await O.syncQueue(null); assert.deepEqual(r, { sent: 0, left: 1 }); assert.equal(O.queued()[0].error, undefined);
  down = false; O.dropQueued("c-offline-2"); assert.deepEqual(O.queued(), []);
  globalThis.fetch = real;
});
