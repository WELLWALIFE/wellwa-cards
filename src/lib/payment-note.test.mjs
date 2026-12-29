// Run: node --test src/lib/payment-note.test.mjs
// The one door for every payment the app learns of (src/lib/payment-note.ts): the same payment is written once however often it is told,
// the owner's phones hear of it once, the shop's switch stops the push, and a database without migration 0152 writes nothing and breaks
// nothing. The database and the push service are stand-ins: nothing leaves this computer.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
import webpush from "web-push";
const keys = webpush.generateVAPIDKeys();
Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: "https://db.test", SUPABASE_SERVICE_ROLE_KEY: "test", NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon", NEXT_PUBLIC_SITE_URL: "https://site.test", VAPID_PUBLIC_KEY: keys.publicKey, VAPID_PRIVATE_KEY: keys.privateKey });
const at = (p) => new URL(p, import.meta.url).pathname;
const jiti = createJiti(import.meta.url, { alias: { "@": at("../"), "server-only": at("../../node_modules/next/dist/compiled/server-only/empty.js") } });

const OWNER = "11111111-1111-4111-8111-111111111111";
let db, asked, noTable, crm;
const answer = (b, status = 200) => new Response(b === null ? null : JSON.stringify(b), { status });
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url)), method = init.method ?? "GET", body = typeof init.body === "string" ? JSON.parse(init.body) : null, prefer = new Headers(init.headers).get("prefer") ?? "";
  if (u.host !== "db.test") return answer({}, 503);
  const t = u.pathname.replace("/rest/v1/", "");
  asked.push(`${method} ${t}`);
  if (t === "payment_events") {
    if (noTable) return answer({ code: "PGRST205", message: "Could not find the table 'public.payment_events' in the schema cache" }, 404);
    if (method === "POST") {
      const twin = db.payment_events.find((r) => r.owner_id === body.owner_id && r.ref === body.ref);
      if (twin) return prefer.includes("ignore-duplicates") ? answer([], 201) : answer({ code: "23505", message: "duplicate key value violates unique constraint" }, 409);
      const row = { id: `e${db.payment_events.length + 1}`, created_at: new Date().toISOString(), ...body }; db.payment_events.push(row); return answer([{ id: row.id }], 201);
    }
    const from = u.searchParams.get("at")?.replace("gte.", "");
    return answer(db.payment_events.filter((r) => r.owner_id === u.searchParams.get("owner_id").slice(3) && (!from || r.at >= from)));
  }
  if (t === "owner_prefs") return answer([{ crm }]);
  if (t === "notification_settings") return answer([]);
  if (t === "notification_log") return method === "POST" ? answer(null, 201) : answer([]);
  if (t === "push_subscriptions") return answer([]);         // no phone subscribed: the push was asked for all the same
  return answer([]);
};
const N = await jiti.import("./payment-note.ts");
test.beforeEach(() => { db = { payment_events: [] }; asked = []; noTable = false; crm = {}; });
const pushes = () => asked.filter((a) => a === "GET push_subscriptions").length;
const BILL = { ownerId: OWNER, source: "bill_counter", paise: 50000, payer: "Ram", ref: "bill:b1:k1", mode: "upi", href: "/poster/mobile/bill/b1" };

test("a payment is written once and the owner's phones hear of it once, however often the same event is told", async () => {
  assert.equal(await N.notePayment(BILL), "new");
  assert.equal(db.payment_events.length, 1);
  assert.equal(db.payment_events[0].amount_paise, 50000); assert.equal(db.payment_events[0].payer, "Ram"); assert.equal(db.payment_events[0].source, "bill_counter");
  assert.equal(pushes(), 1);
  assert.equal(await N.notePayment(BILL), "known");
  assert.equal(await N.notePayment({ ...BILL, paise: 99900 }), "known");   // the same ref: the first word stands
  assert.equal(db.payment_events.length, 1);
  assert.equal(pushes(), 1);
});

test("another ref is another payment; the shop's switch stops the push but not the writing; a caller may tell the owner itself", async () => {
  assert.equal(await N.notePayment({ ...BILL, ref: "bill:b1:k2" }), "new");
  assert.equal(pushes(), 1);
  crm = { paySound: { push: false } };
  assert.equal(await N.notePayment({ ...BILL, ref: "bill:b2:k1" }), "new");
  assert.equal(db.payment_events.length, 2); assert.equal(pushes(), 1);
  crm = {};
  assert.equal(await N.notePayment({ ...BILL, ref: "shop-order:o1", source: "shop_order", push: false }), "new");
  assert.equal(db.payment_events.length, 3); assert.equal(pushes(), 1);
});

test("without migration 0152 nothing is written and nothing breaks; the push still goes", async () => {
  noTable = true;
  assert.equal(await N.notePayment(BILL), "off");
  assert.equal(pushes(), 1);
  assert.equal(await N.todayIn(OWNER, "2026-12-29"), null);
  assert.equal(await N.eventsOf(OWNER, {}), null);
});

test("nothing is written for no money, no ref or a bad owner", async () => {
  assert.equal(await N.notePayment({ ...BILL, paise: 0 }), "failed");
  assert.equal(await N.notePayment({ ...BILL, ref: "  " }), "failed");
  assert.equal(await N.notePayment({ ...BILL, ownerId: "x" }), "failed");
  assert.equal(db.payment_events.length, 0); assert.equal(pushes(), 0);
});

test("today's sum for the Home line counts the IST day and leaves test money out", async () => {
  await N.notePayment({ ...BILL, ref: "a", at: "2026-12-29T04:00:00Z" });
  await N.notePayment({ ...BILL, ref: "b", at: "2026-12-29T12:00:00Z", paise: 20000 });
  await N.notePayment({ ...BILL, ref: "c", at: "2026-12-29T12:30:00Z", paise: 70000, test: true });
  await N.notePayment({ ...BILL, ref: "d", at: "2026-12-28T12:00:00Z", paise: 10000 });
  assert.deepEqual(await N.todayIn(OWNER, "2026-12-29"), { paise: 70000, count: 2 });
  const rows = await N.eventsOf(OWNER, {});
  assert.equal(rows.length, 4);
});
