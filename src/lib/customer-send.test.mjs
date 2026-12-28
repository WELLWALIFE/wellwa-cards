// Run: node --test src/lib/customer-send.test.mjs
// Never twice: how one send through the WhatsApp manager ends (sendVia), and what a festival wish to every customer (blast) does
// with its claim. The manager and the database are a stand-in fetch; nothing leaves this machine.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
process.env.WA_BRIDGE_URL = "http://manager.test";
const ME = "11111111-1111-4111-8111-111111111111", FAR = "2099-01-01T00:00:00.000Z";
let answer, sends, line = { state: "connected" }, asked = 0;
const refused = () => Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNREFUSED" } });
globalThis.fetch = async (url, init = {}) => {
  url = String(url);
  if (url.startsWith("http://manager.test/send")) {
    const body = JSON.parse(init.body); sends.push(body.to);
    const a = typeof answer === "function" ? answer(body) : answer;
    if (a instanceof Error) throw a;
    return new Response(JSON.stringify(a.body ?? {}), { status: a.status });
  }
  if (url === "http://manager.test/status") { asked++; const l = typeof line === "function" ? line(asked) : line; if (l instanceof Error) throw l; return new Response(JSON.stringify(l), { status: l.http ?? 200 }); }
  if (url.includes("/rest/v1/profiles")) return new Response(JSON.stringify([{ plan: "pro", plan_expires_at: FAR, saas_expires_at: FAR, saas_tier: "growth" }]));
  if (url.includes("/rest/v1/leads")) return new Response(JSON.stringify([{ phone: "9000000001", name: "Asha Devi" }, { phone: "9000000002", name: "Ravi" }, { phone: "9000000003", name: "" }]));
  return new Response("[]");
};
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname, "server-only": new URL("../../node_modules/next/dist/compiled/server-only/empty.js", import.meta.url).pathname } });
const C = await jiti.import("./customer-send.ts");

test("how a send ends", async () => {
  const end = async (a) => { answer = a; sends = []; return C.sendVia(ME, FAR, { to: "919000000001", text: "hi" }); };
  assert.equal(await end({ status: 200, body: { ok: true } }), "sent");
  assert.equal(await end({ status: 202, body: { ok: true, pending: true } }), "unsure");       // the manager: "still sending"
  assert.equal(await end({ status: 409, body: { error: "not connected" } }), "refused");
  assert.equal(await end({ status: 402, body: { error: "plan_expired" } }), "refused");
  assert.equal(await end({ status: 503, body: { error: "busy" } }), "offline");
  assert.equal(await end(refused()), "offline");                                                // the manager is not running: nothing was sent
  assert.equal(await end(Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" })), "unsure");
  assert.equal(await end(new TypeError("fetch failed")), "unsure");                            // cut half way: it may have gone
});

test("blast: a send without an answer keeps its claim and is not counted as sent; a refusal gives the claim back", async () => {
  const claimed = [], released = [];
  sends = [];
  answer = (b) => (b.to.endsWith("1") ? { status: 202, body: { pending: true } } : b.to.endsWith("2") ? { status: 409, body: { error: "not connected" } } : { status: 200, body: { ok: true } });
  const r = await C.blast(ME, "Happy Diwali {name}", { gapMs: 0, claim: async (to) => { claimed.push(to); return true; }, release: async (to) => { released.push(to); } });
  assert.equal(r.total, 3); assert.equal(r.sent, 1); assert.equal(r.unsure, 1); assert.equal(r.complete, true); assert.equal(r.reached, 3);
  assert.equal(claimed.length, 3);
  assert.equal(released.length, 1); assert.ok(released[0].endsWith("2"), "only the certain refusal is given back");
  assert.equal(sends.length, 3, "each number asked once, none twice");
});

test("blast: the manager gone stops the list, gives that claim back, and says the list is not complete", async () => {
  const released = [];
  sends = []; answer = { status: 503, body: { error: "bridge_offline" } };
  const r = await C.blast(ME, "hello", { gapMs: 0, claim: async () => true, release: async (to) => { released.push(to); } });
  assert.equal(r.sent, 0); assert.equal(r.complete, false);
  assert.equal(sends.length, 1); assert.equal(released.length, 1);
});

test("blast: a number somebody else has claimed is not written to", async () => {
  sends = []; answer = { status: 200, body: { ok: true } };
  const r = await C.blast(ME, "hello", { gapMs: 0, claim: async (to) => !to.endsWith("2") });
  assert.equal(r.sent, 2); assert.equal(sends.some((t) => t.endsWith("2")), false);
});

test("is the number linked? never linked and logged out = off; reconnecting or no answer = down", async () => {
  const at = async (l) => { line = l; return C.lineNow(ME, FAR); };
  assert.equal(await at({ state: "connected" }), "on");
  assert.equal(await at({ state: "disconnected", me: null, linked: false }), "off");   // the manager's answer for a number never linked
  assert.equal(await at({ state: "awaiting_qr" }), "off");                              // logged out on the phone: a new scan is needed
  assert.equal(await at({ state: "disconnected", me: null }), "down");
  assert.equal(await at({ http: 503, error: "busy" }), "down");
  assert.equal(await at(new Error("timeout")), "down");
  line = { state: "connected" };
});

test("blast: WhatsApp not linked = nobody is tried, and it is not called sent", async () => {
  sends = []; answer = { status: 200, body: { ok: true } }; line = { state: "disconnected", linked: false };
  const r = await C.blast(ME, "hello", { gapMs: 0 });
  assert.deepEqual([r.sent, r.linked, r.plan, r.complete, r.reached, sends.length], [0, false, true, true, 0, 0]);
  // Reconnecting: it waits for the line, then goes.
  asked = 0; line = (n) => ({ state: n < 3 ? "disconnected" : "connected" });
  const ok = await C.blast(ME, "hello", { gapMs: 0 });
  assert.deepEqual([ok.sent, ok.linked, ok.complete, ok.reached], [3, true, true, 3]);
  // It never comes back: come again later.
  sends = []; line = { state: "disconnected" };
  const later = await C.blast(ME, "hello", { gapMs: 0 });
  assert.deepEqual([later.sent, later.linked, later.complete, sends.length], [0, true, false, 0]);
  line = { state: "connected" };
});

test("blast: logged out on the way = it stops there and says how far it came", async () => {
  sends = []; let off = false; const released = [];
  line = () => (off ? { state: "awaiting_qr" } : { state: "connected" });
  answer = () => { if (sends.length < 2) return { status: 200, body: { ok: true } }; off = true; return { status: 409, body: { error: "not connected" } }; };
  const r = await C.blast(ME, "hello", { gapMs: 0, claim: async () => true, release: async (to) => { released.push(to); } });
  assert.deepEqual([r.sent, r.reached, r.complete, r.linked], [1, 1, false, false]);
  assert.equal(released.length, 1, "the one that was refused may be tried again");
  // The same words again start with that one (from = 1).
  sends = []; off = false; answer = { status: 200, body: { ok: true } };
  const on = await C.blast(ME, "hello", { gapMs: 0, from: r.reached });
  assert.equal(on.sent, 2); assert.deepEqual([...sends], [released[0], sends[1]]);
  line = { state: "connected" };
});

test("a new customer stands at the end of the list: nobody's place moves", async () => {
  // The database gives the newest first; the list goes from the oldest.
  assert.deepEqual((await C.customersOf(ME)).map((c) => c.phone), ["9000000003", "9000000002", "9000000001"]);
});

test("sendCustomer: 'still sending' counts as gone (no second way is tried); a refusal does not", async () => {
  sends = []; answer = { status: 202, body: { pending: true } };
  assert.equal(await C.sendCustomer(ME, "9000000001", "hi"), true);
  answer = { status: 409, body: { error: "not connected" } };
  assert.equal(await C.sendCustomer(ME, "9000000001", "hi"), false);
});
