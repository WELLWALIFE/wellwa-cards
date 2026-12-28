// Run: node --test src/app/api/cron/cron-safety.test.mjs
// Nothing lost, nothing twice, and somebody is told — three cron routes against a stand-in database, WhatsApp manager and IndiaMART
// (one fetch that answers from memory; nothing leaves this machine):
//   booking-reminders  a reminder is stamped only when it went; one that did not go is tried again; more than 500 bookings are read
//   lead-pull          an IndiaMART enquiry is marked as seen only after it is in the CRM; a failed save is kept and saved later
//   watchman           silent when all is well; tells the platform owners once in 6 hours about a job that has stopped
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
process.env.WA_BRIDGE_URL = "http://manager.test";
process.env.CRON_KEY = "k";
process.env.WATCH_DB_AGAIN_MS = "1";
const OWNER = "11111111-1111-4111-8111-111111111111", FAR = "2099-01-01T00:00:00.000Z", H = 3600_000;
const CUST = "919000000009", OWNER_PHONE = "919111111111";

let S;   // the stand-in world
function reset() {
  S = { bookings: [], custAnswer: { status: 200 }, ownerAnswer: { status: 200 }, sends: [], patches: [], logged: [],
    integrations: [], im: { CODE: 204 }, saveOk: () => true, saved: [], seenWrites: [],
    jobRows: [], book: true, manager: { ok: true, activeWorkers: 3, waiting: 0, lateFailed1h: 0, lastLate: [] }, told: [], marks: [] };
}
const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { "content-type": "application/json" } });
globalThis.fetch = async (input, init = {}) => {
  const url = String(input), method = init.method ?? "GET", body = init.body ? JSON.parse(init.body) : null;
  if (S.db && url.startsWith("http://db.test/")) {   // the database refuses (a status) or is not there
    const a = S.db(url);
    if (a === "gone") throw new TypeError("fetch failed");
    if (a) return json({ message: "Service for this project is restricted: exceed_egress_quota" }, a);
  }
  if (url === "http://manager.test/send") {
    S.sends.push(body.to);
    const a = body.to === CUST ? S.custAnswer : S.ownerAnswer;
    if (a instanceof Error) throw a;
    return json(a.body ?? { ok: true }, a.status);
  }
  if (url === "http://manager.test/manager-status") { if (!S.manager) throw new Error("fetch failed"); return json(S.manager); }
  if (url.includes("/notify-lead")) return json({ ok: true });
  if (url === "http://app.test/api/notify/owner") { S.told.push(body); return json({ ok: true }); }
  if (url.startsWith("https://mapi.indiamart.com/")) return json(S.im);
  if (url.includes("/auth/v1/admin/users/")) return json({ phone: "9111111111" });
  const q = url.split("/rest/v1/")[1] ?? "";
  if (q.startsWith("rpc/job_run_mark")) { S.marks.push(`${body.p_job}:${body.p_what}`); return json(null); }
  if (q.startsWith("job_runs")) return S.book ? json(S.jobRows) : json({ code: "42P01" }, 404);
  if (q.startsWith("rpc/crm_inbound_lead")) { if (!S.saveOk(body)) return json({ message: "database is busy" }, 500); S.saved.push(body); return json("lead-id"); }
  if (q.startsWith("crm_integrations")) {
    if (method === "PATCH") { S.seenWrites.push(body); S.integrations[0].indiamart_seen = body.indiamart_seen; return new Response(null, { status: 204 }); }
    return json(S.integrations);
  }
  if (q.startsWith("bookings")) {
    if (method === "PATCH") { const id = q.match(/id=eq\.([^&]+)/)[1]; S.patches.push({ id, ...body }); Object.assign(S.bookings.find((b) => b.id === id), body); return new Response(null, { status: 204 }); }
    const off = Number(q.match(/offset=(\d+)/)?.[1] ?? 0), lim = Number(q.match(/limit=(\d+)/)?.[1] ?? 1000);
    return json(S.bookings.slice(off, off + lim));
  }
  if (q.startsWith("profiles")) return json([{ id: OWNER, plan: "pro", plan_expires_at: FAR, saas_expires_at: FAR, saas_tier: "growth", full_name: "Owner" }]);
  if (q.startsWith("cards")) return json([{ id: "c1", owner_id: OWNER, company: "Asha Salon", name: "Asha", data: { language: "en" } }]);
  if (q.startsWith("notification_log")) { if (method === "POST") { S.logged.push(body); return new Response(null, { status: 201 }); } return json([]); }
  return json([]);
};

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../../../", import.meta.url).pathname, "server-only": new URL("../../../../node_modules/next/dist/compiled/server-only/empty.js", import.meta.url).pathname } });
const booking = await jiti.import("./booking-reminders/route.ts");
const leadPull = await jiti.import("./lead-pull/route.ts");
const watchman = await jiti.import("./watchman/route.ts");
const run = async (mod, name) => { const r = await mod.GET(new Request(`http://app.test/api/cron/${name}`, { headers: { "x-cron-key": "k" } })); return { status: r.status, data: await r.json() }; };
const book = (id, hoursAhead, over = {}) => ({ id, owner_id: OWNER, card_id: "c1", lead_id: null, name: "Meena", phone: "9000000009", service: "Haircut", starts_at: new Date(Date.now() + hoursAhead * H).toISOString(),
  duration_min: 30, note: "", status: "booked", source: "card", reminded_customer_24h: null, reminded_customer_2h: null, reminded_owner_at: null, created_at: "", updated_at: "", ...over });

/* ---------------- booking reminders ---------------- */
test("booking: sent from the owner's WhatsApp → stamped, the owner is not asked to forward it", async () => {
  reset(); S.bookings = [book("b1", 24)];
  const r = await run(booking, "booking-reminders");
  assert.equal(r.data.customer, 1); assert.equal(r.data.notSent, 0);
  assert.deepEqual(S.sends, [CUST]);
  assert.ok(S.bookings[0].reminded_customer_24h);
  assert.deepEqual(S.marks, ["booking-reminders:try", "booking-reminders:ok"]);
});

test("booking: 'still sending' (202) counts as gone — stamped, and not also handed to the owner (it could reach the customer twice)", async () => {
  reset(); S.bookings = [book("b1", 24)]; S.custAnswer = { status: 202, body: { ok: true, pending: true } };
  const r = await run(booking, "booking-reminders");
  assert.equal(r.data.customer, 1); assert.deepEqual(S.sends, [CUST]); assert.ok(S.bookings[0].reminded_customer_24h);
});

test("booking: WhatsApp not linked → handed to the owner → stamped", async () => {
  reset(); S.bookings = [book("b1", 24)]; S.custAnswer = { status: 409, body: { error: "not connected" } };
  const r = await run(booking, "booking-reminders");
  assert.equal(r.data.handed, 1); assert.deepEqual(S.sends, [CUST, OWNER_PHONE]); assert.ok(S.bookings[0].reminded_customer_24h);
});

test("booking: BOTH ways failed → not stamped, tried again by the next run, stamped when it goes", async () => {
  reset(); S.bookings = [book("b1", 24)];
  S.custAnswer = { status: 503, body: { error: "bridge_offline" } }; S.ownerAnswer = { status: 503, body: { error: "bridge_offline" } };
  const r = await run(booking, "booking-reminders");
  assert.equal(r.data.notSent, 1); assert.equal(r.data.customer + r.data.handed, 0);
  assert.equal(S.bookings[0].reminded_customer_24h, null, "the reminder is not marked as done");
  assert.equal(S.patches.length, 0);
  S.custAnswer = { status: 200 }; S.sends = [];
  const again = await run(booking, "booking-reminders");
  assert.equal(again.data.customer, 1); assert.deepEqual(S.sends, [CUST]); assert.ok(S.bookings[0].reminded_customer_24h);
  S.sends = [];
  const third = await run(booking, "booking-reminders");
  assert.equal(third.data.customer, 0); assert.deepEqual(S.sends, [], "once it went, never again");
});

test("booking: the two-hour reminder — customer and owner each stamped only when theirs went", async () => {
  reset(); S.bookings = [book("b1", 2)]; S.ownerAnswer = { status: 503 };
  const r = await run(booking, "booking-reminders");
  assert.equal(r.data.customer, 1); assert.equal(r.data.owner, 0); assert.equal(r.data.notSent, 1);
  assert.ok(S.bookings[0].reminded_customer_2h); assert.equal(S.bookings[0].reminded_owner_at, null);
  S.ownerAnswer = { status: 200 }; S.sends = [];
  const again = await run(booking, "booking-reminders");
  assert.equal(again.data.owner, 1); assert.deepEqual(S.sends, [OWNER_PHONE], "the customer is not written to a second time");
  assert.ok(S.bookings[0].reminded_owner_at);
});

test("booking: never a loop — outside its time window nothing is tried (and a past booking is not even read)", async () => {
  reset(); S.bookings = [book("b1", 20), book("b2", 0.5)];
  S.custAnswer = { status: 503 }; S.ownerAnswer = { status: 503 };
  const r = await run(booking, "booking-reminders");
  assert.equal(r.data.notSent, 0); assert.deepEqual(S.sends, []);
});

test("booking: more than 500 bookings in the next 26 hours are all read", async () => {
  reset();
  S.bookings = [...Array.from({ length: 620 }, (_, i) => book(`x${i}`, 10, { reminded_customer_24h: "done" })), book("last", 24)];
  const r = await run(booking, "booking-reminders");
  assert.equal(r.data.checked, 621); assert.equal(r.data.customer, 1); assert.ok(S.bookings.at(-1).reminded_customer_24h);
});

/* ---------------- IndiaMART enquiries ---------------- */
const enquiry = (id, mobile, name) => ({ UNIQUE_QUERY_ID: id, SENDER_MOBILE: mobile, SENDER_NAME: name, QUERY_TYPE: "W", QUERY_PRODUCT_NAME: "Steel pipe", QUERY_MESSAGE: "Need 50 pieces", SENDER_CITY: "Jaipur" });
test("lead-pull: an enquiry whose save failed is NOT marked as seen; it is kept and saved by the next run, once", async () => {
  reset();
  S.integrations = [{ owner_id: OWNER, inbound_token: "tok", indiamart_key: "key", indiamart_seen: ["old1"] }];
  S.im = { CODE: 200, RESPONSE: [enquiry("Q1", "+91-9000000001", "Ravi"), enquiry("Q2", "+91-9000000002", "Sita")] };
  S.saveOk = (b) => !b.p_phone.endsWith("2");                       // the database refuses the second one
  const r = await run(leadPull, "lead-pull");
  assert.equal(r.data.leads, 1); assert.equal(r.data.waiting, 1);
  let seen = S.integrations[0].indiamart_seen;
  assert.ok(seen.includes("old1") && seen.includes("Q1"));
  assert.equal(seen.includes("Q2"), false, "not marked as seen before it is in the CRM");
  const kept = seen.filter((x) => x.startsWith("wait:"));
  assert.equal(kept.length, 1); assert.equal(JSON.parse(kept[0].slice(5)).id, "Q2");
  assert.match(S.seenWrites.at(-1).indiamart_note, /1 new.*1 could not be saved yet/);

  // Next run: IndiaMART has nothing new (it gives an enquiry only once) — the kept one is saved from our own list.
  S.im = { CODE: 204 }; S.saveOk = () => true; S.saved = [];
  const r2 = await run(leadPull, "lead-pull");
  assert.equal(r2.data.leads, 1); assert.equal(r2.data.waiting, 0);
  assert.equal(S.saved.length, 1); assert.equal(S.saved[0].p_name, "Sita"); assert.match(S.saved[0].p_message, /Steel pipe/); assert.equal(S.saved[0].p_city, "Jaipur");
  seen = S.integrations[0].indiamart_seen;
  assert.ok(seen.includes("Q2")); assert.equal(seen.some((x) => x.startsWith("wait:")), false);

  // And when IndiaMART does give both again: nothing is saved twice.
  S.im = { CODE: 200, RESPONSE: [enquiry("Q1", "+91-9000000001", "Ravi"), enquiry("Q2", "+91-9000000002", "Sita")] }; S.saved = [];
  const r3 = await run(leadPull, "lead-pull");
  assert.equal(r3.data.leads, 0); assert.equal(S.saved.length, 0);
});

test("lead-pull: IndiaMART unreachable — the kept enquiry is still saved, and nothing already seen is forgotten", async () => {
  reset();
  const wait = "wait:" + JSON.stringify({ id: "Q9", t: Date.now() - H, a: { name: "Gita", as: "Gita", phone: "919000000003", message: "hello", city: "Kota" } });
  S.integrations = [{ owner_id: OWNER, inbound_token: "tok", indiamart_key: "key", indiamart_seen: ["a", "b", wait] }];
  S.im = { CODE: 429, MESSAGE: "It is advised to hit this API once in every 5 minutes" };
  const r = await run(leadPull, "lead-pull");
  assert.equal(r.data.leads, 1); assert.equal(S.saved[0].p_phone, "919000000003");
  assert.deepEqual(S.integrations[0].indiamart_seen, ["a", "b", "Q9"]);
});

test("lead-pull: an enquiry that could not be saved for 3 days is given up, and that is said", async () => {
  reset();
  const wait = "wait:" + JSON.stringify({ id: "Q9", t: Date.now() - 80 * H, a: { name: "Gita", as: "Gita", phone: "919000000003", message: "hello", city: "" } });
  S.integrations = [{ owner_id: OWNER, inbound_token: "tok", indiamart_key: "key", indiamart_seen: [wait] }];
  S.saveOk = () => false;
  const r = await run(leadPull, "lead-pull");
  assert.equal(r.data.waiting, 0); assert.ok(r.data.errors >= 1);
  assert.match(S.seenWrites.at(-1).indiamart_note, /given up/);
  assert.deepEqual(S.integrations[0].indiamart_seen, []);
});

/* ---------------- the watchman ---------------- */
const mine = (list) => list.filter((p) => /^(job:|wa-)/.test(p.key ?? p));   // this machine's own disk and memory are not the test's business
const ago = (min) => new Date(Date.now() - min * 60_000).toISOString();
test("watchman: all well — nobody is told", async () => {
  reset();
  S.jobRows = [{ job: "ai-manager", last_ok: ago(5), last_try: ago(5), last_error: null, runs: 9 }, { job: "festival-wishes", last_ok: ago(700), last_try: ago(701), last_error: null, runs: 2 }];
  const r = await run(watchman, "watchman");
  assert.equal(r.status, 200); assert.deepEqual(mine(r.data.problems), []);
  if (!r.data.problems.length) assert.equal(S.told.length, 0);
  assert.ok(S.marks.includes("watchman:ok"));
});

test("watchman: a job that has stopped and a silent WhatsApp manager — told once, not again within 6 hours, again after", async () => {
  reset();
  S.jobRows = [{ job: "ai-manager", last_ok: ago(120), last_try: ago(3), last_error: "answered 503 service key missing", runs: 9 }];
  S.manager = null;
  const r = await run(watchman, "watchman");
  assert.deepEqual(mine(r.data.problems).map((p) => p.key).sort(), ["job:ai-manager", "wa-manager"]);
  assert.equal(S.told.length, 1);
  assert.match(S.told[0].text, /ai-manager: last ended well 2 h ago/); assert.match(S.told[0].text, /service key missing/); assert.match(S.told[0].text, /WhatsApp manager does not answer/);
  assert.ok(S.marks.includes("alert:job:ai-manager:ok") && S.marks.includes("alert:wa-manager:ok"));
  // the book now holds the marks (as the database would)
  S.jobRows.push({ job: "alert:job:ai-manager", last_ok: ago(0), last_try: null, last_error: null, runs: 0 }, { job: "alert:wa-manager", last_ok: ago(0), last_try: null, last_error: null, runs: 0 });
  const again = await run(watchman, "watchman");
  assert.equal(mine(again.data.problems).length, 2, "still seen");
  assert.deepEqual(mine(again.data.told), [], "not said again");
  assert.equal(S.told.filter((t) => /ai-manager/.test(t.text)).length, 1);
  const real = Date.now; Date.now = () => real() + 6.1 * H;
  try { const later = await run(watchman, "watchman"); assert.deepEqual(mine(later.data.told).sort(), ["job:ai-manager", "wa-manager"]); } finally { Date.now = real; }
});

test("watchman: the manager's own trouble (numbers waiting for memory, slow sends that failed) is passed on", async () => {
  reset();
  S.manager = { ok: true, activeWorkers: 22, waiting: 2, lateFailed1h: 1, lastLate: [{ id: "abcd1234", route: "/status", why: "500 Connection Closed" }] };
  const r = await run(watchman, "watchman");
  assert.deepEqual(mine(r.data.problems).map((p) => p.key).sort(), ["wa-late", "wa-waiting"]);
  assert.match(S.told.at(-1).text, /2 linked WhatsApp number/); assert.match(S.told.at(-1).text, /abcd1234 \/status/);
});

test("watchman: before migration 0133 (no book) it still watches the server and the manager, and says the book is missing", async () => {
  reset(); S.book = false;
  const r = await run(watchman, "watchman");
  assert.equal(r.status, 200); assert.match(r.data.book, /0133/); assert.deepEqual(mine(r.data.problems), []);
});

test("watchman: a database that refuses everybody or does not answer is told, with the reason; a hiccup rings nobody", async () => {
  const about = (list) => list.filter((p) => (p.key ?? p) === "database");
  reset(); S.db = () => 402;
  const r = await run(watchman, "watchman");
  assert.equal(about(r.data.problems).length, 1); assert.deepEqual(about(r.data.told), ["database"]);
  assert.match(S.told.at(-1).text, /limit of its plan is full/); assert.match(S.told.at(-1).text, /402, "Service for this project is restricted: exceed_egress_quota"/);
  const said = S.told.length; S.db = () => "gone";
  const again = await run(watchman, "watchman");
  assert.equal(about(again.data.problems).length, 1); assert.match(about(again.data.problems)[0].text, /does not answer.*no answer/);
  assert.deepEqual(about(again.data.told), [], "within 6 hours it is not said again, although the book cannot be written"); assert.ok(S.told.length <= said + 1);
  reset(); let n = 0; S.db = (u) => (/job_runs\?/.test(u) ? 500 : /platform_settings/.test(u) && (n += 1) < 3 ? "gone" : 0);
  assert.deepEqual(about((await run(watchman, "watchman")).data.problems), []); assert.equal(n, 3);
  reset(); S.db = (u) => { if (/platform_settings/.test(u)) n += 1; return 0; }; n = 0;
  await run(watchman, "watchman"); assert.equal(n, 0, "while the book can be read the database is not asked for this");
});

test("watchman: without the cron key — refused", async () => {
  reset();
  const r = await watchman.GET(new Request("http://app.test/api/cron/watchman"));
  assert.equal(r.status, 401); assert.deepEqual(S.marks, []);
});
