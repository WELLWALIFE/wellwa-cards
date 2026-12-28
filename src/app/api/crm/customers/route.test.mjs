// Run: node --test src/app/api/crm/customers/route.test.mjs
// "Send an offer to everyone" and the festival wishes through the real routes, against a stand-in database and WhatsApp manager (one
// fetch that answers from memory; nothing leaves this machine). The rule: never "sent" when it was not, never twice, and the owner reads why.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test"; process.env.SUPABASE_SERVICE_ROLE_KEY = "test"; process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
process.env.WA_BRIDGE_URL = "http://manager.test"; process.env.CRON_KEY = "k";
const FAR = "2099-01-01T00:00:00.000Z", OWNER_PHONE = "919111111111";
const real = globalThis.setTimeout; globalThis.setTimeout = (f, ms, ...a) => real(f, Math.min(ms ?? 0, 1), ...a);   // the pauses between two messages
let me = 0, S;
/** A new account each time: the switch "stop all", the day's count and the login are remembered per account. */
function world(over = {}) {
  me++;
  S = { id: `aaaaaaaa-aaaa-4aaa-8aaa-${String(me).padStart(12, "0")}`, plan: true, line: { state: "connected" }, answer: () => 200, crm: {}, wishes: true, sends: [], notices: [], claims: [], log: [],
    leads: [3, 2, 1].map((n) => ({ name: `C${n}`, phone: `900000000${n}`, opted_out: false, tags: [] })), ...over };
}
const json = (x, status = 200) => new Response(x === null ? null : JSON.stringify(x), { status, headers: { "content-type": "application/json" } });
globalThis.fetch = async (input, init = {}) => {
  const url = String(input), method = init.method ?? "GET", body = init.body ? JSON.parse(init.body) : null;
  if (url === "http://manager.test/status") return json(S.line);
  if (url === "http://manager.test/send") {
    if (body.to === OWNER_PHONE) { S.notices.push(body.text); return json({ ok: true }); }
    const s = S.answer(body, S.sends.length); if (s === 200) S.sends.push(body.to); return json(s === 200 ? { ok: true } : { error: "not connected" }, s);
  }
  if (url.includes("/auth/v1/admin/users/")) return json({ phone: "9111111111" });
  if (url.includes("/auth/v1/user")) return json({ id: S.id });
  const q = url.split("/rest/v1/")[1] ?? "";
  if (q.startsWith("profiles")) return json([{ id: S.id, plan: S.plan ? "pro" : "free", plan_expires_at: S.plan ? FAR : null, saas_expires_at: null }]);
  // The owner's notice goes to their phone (push); here by WhatsApp too, so that its words can be read.
  if (q.startsWith("notification_settings")) return json([{ enabled: true, push: true, whatsapp: true, types: { festival_wishes: { push: true, whatsapp: true } } }]);
  if (q.startsWith("cards")) return json([{ id: "c1", owner_id: S.id, username: "asha", company: "Asha Salon", name: "Asha", data: { language: "en" } }]);
  if (q.startsWith("leads")) return json(S.leads);
  if (q.startsWith("owner_prefs")) {
    if (method === "POST") { S.crm = body.crm; return json(null, 201); }
    return json([{ owner_id: S.id, crm: S.crm, festival_wishes: S.wishes, review_ask: true }]);
  }
  if (q.startsWith("festival_sends")) {
    if (method === "POST") { if (S.claims.includes(body.phone)) return json([], 201); S.claims.push(body.phone); return json([body], 201); }
    if (method === "DELETE") { S.claims = S.claims.filter((p) => !q.includes(p)); return json(null, 204); }
    return json(S.claims.map((phone) => ({ phone })));
  }
  if (q.startsWith("notification_log")) { if (method === "POST") { S.log.push(body); return json(null, 201); } return json(S.log.filter((l) => l.ok && l.type === "festival_wishes" && q.includes("festival_wishes")).map(() => ({ id: "1" }))); }
  return json([]);
};
const at = (p) => new URL(p, import.meta.url).pathname;
const J = createJiti(import.meta.url, { alias: { "@": at("../../../../"), "server-only": at("../../../../../node_modules/next/dist/compiled/server-only/empty.js") } });
const R = await J.import("./route.ts"), F = await J.import("../../cron/festival-wishes/route.ts");
const call = async (method, body) => { const r = await R[method](new Request("http://app.test/api/crm/customers", { method, headers: { authorization: `Bearer t-${S.id}`, "content-type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) })); return { status: r.status, ...(await r.json()) }; };
const settle = async (until) => { for (let i = 0; i < 400 && !until(); i++) await new Promise((r) => real(r, 5)); await new Promise((r) => real(r, 20)); };
const OFFER = { text: "Namaste {name}, 20% off this week" };

test("the box knows the difference between no plan, no WhatsApp, and ready", async () => {
  world({ plan: false }); let r = await call("GET"); assert.deepEqual([r.customers, r.plan, r.linked], [3, false, false]);
  world({ line: { state: "disconnected", linked: false } }); r = await call("GET"); assert.deepEqual([r.plan, r.linked], [true, false]);
  world(); r = await call("GET"); assert.deepEqual([r.plan, r.linked], [true, true]);
});

test("what would stop the sending is said before anything starts; nothing is kept and the day's three tries stay", async () => {
  const no = async (over, code) => { world(over); for (let i = 0; i < 4; i++) { const r = await call("POST", OFFER); assert.equal(r.code, code); assert.ok(r.status >= 400); } assert.deepEqual([S.sends.length, S.crm.offerRound], [0, undefined], code); };
  await no({ plan: false }, "plan_needed");
  await no({ line: { state: "disconnected", linked: false } }, "not_linked");
  await no({ line: { state: "awaiting_qr" } }, "not_linked");
  await no({ line: { state: "disconnected", me: null } }, "line_down");
  await no({ crm: { stopAll: true } }, "stopped");
  await no({ leads: [] }, "empty");
  // The last account links its number: the message goes at the first press.
  world(); const ok = await call("POST", OFFER); assert.deepEqual([ok.status, ok.planned, ok.left], [200, 3, 0]);
  await settle(() => S.sends.length === 3); assert.deepEqual(S.sends, ["919000000001", "919000000002", "919000000003"], "the oldest customer first");
  assert.equal((await call("POST", OFFER)).code, "busy");
});

test("WhatsApp logged out on the way: it stops there, and the same words go on with the rest, nobody twice", async () => {
  world(); S.answer = (_b, n) => { if (n < 1) return 200; S.line = { state: "awaiting_qr" }; return 409; };
  assert.equal((await call("POST", OFFER)).planned, 3);
  S.crm = { ...S.crm, stage: "changed meanwhile" };
  await settle(() => S.crm.offerRound?.busyUntil === 0);
  assert.deepEqual([S.sends.length, S.crm.offerRound.next, S.crm.stage], [1, 1, "changed meanwhile"]);
  assert.equal((await call("POST", OFFER)).code, "not_linked");
  S.line = { state: "connected" }; S.answer = () => 200;
  const on = await call("POST", OFFER); assert.deepEqual([on.status, on.planned, on.left], [200, 2, 0]);
  await settle(() => S.sends.length === 3); assert.equal(new Set(S.sends).size, 3);
  // A new customer comes: the same words reach only that one.
  S.crm.offerRound.busyUntil = 0; S.leads = [{ name: "New", phone: "9000000009", opted_out: false, tags: [] }, ...S.leads];
  assert.equal((await call("POST", OFFER)).planned, 1); await settle(() => S.sends.length === 4); assert.equal(S.sends[3], "919000000009");
});

test("festival wishes: 'sent' only when they went; else the owner reads why", async () => {
  const day = async () => (await F.GET(new Request("http://app.test/api/cron/festival-wishes?date=2027-01-01", { headers: { "x-cron-key": "k" } }))).json();
  world({ line: { state: "disconnected", linked: false } }); let r = await day();
  assert.deepEqual([r.messages, r.more, S.sends.length, S.claims.length], [0, false, 0, 0]);
  assert.equal(S.notices.length, 1); assert.match(S.notices[0], /were not sent/); assert.match(S.notices[0], /WhatsApp is not linked/);
  world({ plan: false }); await day(); assert.match(S.notices[0], /were not sent/); assert.match(S.notices[0], /Growth Plan/);
  world({ leads: [] }); await day(); assert.equal(S.notices.length, 0, "no customers: nothing to tell");
  world(); r = await day(); assert.deepEqual([r.messages, r.more], [3, false]); assert.match(S.notices[0], /wishes sent/); assert.match(S.notices[0], /3 customers/);
  await day(); assert.equal(S.sends.length, 3, "a second run the same day wishes nobody twice"); assert.equal(S.notices.length, 1);
  // Reconnecting the whole morning: nobody is told anything wrong, the next run tries again.
  world({ line: { state: "disconnected", me: null } }); r = await day(); assert.deepEqual([r.more, S.notices.length], [true, 0]);
  S.line = { state: "connected" }; r = await day(); assert.deepEqual([r.messages, r.more], [3, false]);
});
