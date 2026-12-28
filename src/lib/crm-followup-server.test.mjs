// Run: node --test src/lib/crm-followup-server.test.mjs
// The sender of the CRM's automatic follow-ups (src/lib/crm-followup-server.ts), as the cron calls it. "The database gives no answer" is
// never "there is nobody" and never "nobody wrote": until 28 Dec 2026 a customer list that could not be read ended every running follow-up
// of the shop for good ("lead_gone"), and messages that could not be read let a step go out to somebody who had written STOP.
// The same holds for everything else that decides (the second half of this file): the WhatsApp service of the server, which starts again
// at every deploy, the plan, the official number, the card, the owner's own switch and personal numbers, and a STOP that could not be
// written. What is not known ends nothing and sends nothing.
// The database and WhatsApp are stand-ins: no message leaves this computer.
import test, { mock } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createJiti } from "jiti";
Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: "https://db.test", SUPABASE_SERVICE_ROLE_KEY: "test", NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon", WA_BRIDGE_URL: "http://bridge.test" });
const at = (p) => new URL(p, import.meta.url).pathname;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fu-")); process.chdir(dir); test.after(() => { process.chdir(os.tmpdir()); fs.rmSync(dir, { recursive: true, force: true }); });
const jiti = createJiti(import.meta.url, { alias: { "@": at("../"), "server-only": at("../../node_modules/next/dist/compiled/server-only/empty.js") } });
// 28 December 2026, 12:00 in India: inside the hours in which follow-ups go.
const NOON = Date.parse("2026-12-28T06:30:00Z"), HOUR = 3600_000, iso = (t) => new Date(t).toISOString(); mock.timers.enable({ apis: ["Date"], now: NOON });

const HOWS = [503, 402, 429, "page", "throw"]; let db, sent, quiet, owner, lead, wa, n = 0;
const answer = (b, status = 200) => new Response(b === null ? null : JSON.stringify(b), { status }), refuse = (how) => { if (how === "throw") throw new TypeError("fetch failed"); return how === "page" ? new Response("<html>Bad gateway</html>", { status: 502 }) : answer({ message: "busy" }, how); };
const fits = (r, k, v) => { const x = r[k]; if (v.startsWith("eq.")) return String(x) === v.slice(3); if (v === "is.null") return x === null || x === undefined; if (v.startsWith("in.(")) return v.slice(4, -1).split(",").map((s) => s.replaceAll('"', "")).includes(String(x)); if (v.startsWith("lte.")) return Date.parse(x) <= Date.parse(v.slice(4)); if (v.startsWith("gte.")) return Date.parse(x) >= Date.parse(v.slice(4)); return true; };
/** The WhatsApp service of the server (bridge/manager.mjs) as the app meets it. `line`: a number is linked by QR and connected; `follows`:
 *  that number's own AI follows up whoever writes in; `down`: how the service gives no answer (it starts again at every deploy, it is busy). */
const whatsapp = (p, method, body) => {
  if (wa.down) return refuse(wa.down);
  if (!wa.line) return p === "/status" && method === "GET" ? answer({ state: "disconnected", me: null, linked: false }) : answer({ error: "not connected" }, 409);
  if (p === "/status") return answer({ state: "connected", me: { id: "919000000009:1@s.whatsapp.net" }, enabled: true });
  if (p === "/followups") return answer({ enabled: wa.follows, sending: wa.follows, total: 0, active: 0, optedOut: 0, contacts: [] });
  if (p === "/send") { sent.push({ line: "qr", ...body }); return answer({ ok: true }); }
  return answer({}, 404);
};
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url)), method = init.method ?? "GET", body = typeof init.body === "string" ? JSON.parse(init.body) : null;
  if (u.host === "graph.facebook.com") { sent.push(body); return answer({ messages: [{ id: `wamid.OUT${sent.length}` }] }); }
  if (u.host === "127.0.0.1:8787") return whatsapp(u.pathname, method, body);
  if (u.pathname === "/auth/v1/user") return answer({ id: String(new Headers(init.headers).get("authorization")).slice(12), email: "test@example.test" });   // "Bearer test-<the account>"
  if (u.host !== "db.test") return answer({}, 503);
  const t = u.pathname.replace("/rest/v1/", ""), how = quiet(method, t, u.search); if (how) return refuse(how);
  if (!db[t]) return answer([]); const hit = db[t].filter((r) => [...u.searchParams].every(([k, v]) => ["select", "order", "limit", "or", "on_conflict"].includes(k) || k.includes("->") || fits(r, k, v)));
  if (method === "PATCH") { for (const r of hit) Object.assign(r, structuredClone(body)); return answer(String(init.headers?.Prefer ?? "").includes("representation") ? structuredClone(hit) : null, String(init.headers?.Prefer ?? "").includes("representation") ? 200 : 204); }
  if (method === "POST") {   // with on_conflict: a row that is there is left alone, or taken over ("merge-duplicates"); only what was written comes back
    const key = u.searchParams.get("on_conflict"), merge = String(init.headers?.Prefer ?? "").includes("merge-duplicates"), made = [];
    for (const b of [body].flat()) { const old = key ? db[t].find((r) => r[key] === b[key]) : null; if (!old) { db[t].push(b); made.push(b); } else if (merge) { Object.assign(old, b); made.push(old); } }
    return answer(made, 201);
  }
  return answer(structuredClone(u.searchParams.get("order") === "sent_at.desc" ? [...hit].sort((a, b) => Date.parse(b.sent_at) - Date.parse(a.sent_at)) : hit));
};
/** A shop with the official number and follow-ups on; one customer who wrote 20 hours ago and whose first step is due now. */
const shop = () => {
  sent = []; quiet = () => null; wa = { line: false, follows: false, down: null }; const no = String(++n).padStart(12, "0"); owner = `00000000-0000-4000-8000-${no}`; lead = `44444444-4444-4444-8444-${no}`; mock.timers.setTime(NOON);
  db = {
    owner_prefs: [{ owner_id: owner, crm: { followup: { on: true } } }], wa_cloud_accounts: [{ owner_id: owner, phone_number_id: `PN${n}`, waba_id: "", access_token: "test", app_secret: "", verify_token: "", display_phone: "+91 90000 00009", enabled: true, ai_enabled: true, last_error: "" }],
    cards: [{ id: `22222222-2222-4222-8222-${no}`, owner_id: owner, username: "test-asha", active: true, data: { name: "TEST Asha", company: "TEST Asha Sweets" } }], profiles: [{ id: owner, plan: "pro", plan_expires_at: "2099-01-01T00:00:00Z", saas_expires_at: null }],
    leads: [{ id: lead, owner_id: owner, phone: "+919000000005", name: "TEST Ravi", tags: [], status: "contacted", opted_out: false, assigned_to: null, lang: "en" }], wa_messages: [{ owner_id: owner, phone: "+919000000005", direction: "in", text: "What does it cost?", sent_at: iso(NOON - 20 * HOUR), channel: "cloud" }],
    crm_followups: [{ lead_id: lead, owner_id: owner, step: 0, next_at: iso(NOON - 60_000), started_at: iso(NOON - 20 * HOUR), started_by: "inbound", stopped_at: null, stop_reason: "", last_error: "", sends: 0, fails: 0, last_sent_at: null }], lead_events: [], crm_tasks: [], crm_calls: [], sales_teams: [],
  };
};
const { runFollowupCron, restartFollowup } = await jiti.import("./crm-followup-server.ts"), row = () => db.crm_followups[0], later = (ms) => mock.timers.setTime(Date.now() + ms);
/** The same shop with a number linked by QR in place of the official one. Its own AI follows nobody up, unless `follows`. */
const linked = (more = {}) => { shop(); db.wa_cloud_accounts = []; db.wa_messages[0].channel = "qr"; wa = { line: true, follows: false, down: null, ...more }; };
const words = () => sent.map((b) => b.text?.body ?? b.text), notes = (mark) => db.lead_events.filter((e) => e.text.startsWith(mark)).length;
/** The customer wrote this an hour ago, after the first step had gone out to them. */
const wrote = (text) => { row().sends = 1; row().last_sent_at = iso(NOON - 2 * HOUR); db.wa_messages.push({ owner_id: owner, phone: "+919000000005", direction: "in", text, sent_at: iso(NOON - HOUR), channel: db.wa_messages[0].channel }); };

test("the step that is due goes out, and the next one is planned", async () => {
  shop(); const r = await runFollowupCron(); assert.equal(r.sent, 1, JSON.stringify(r)); assert.equal(sent.length, 1); assert.equal(row().step, 1); assert.equal(row().stopped_at, null);
});
test("the customers cannot be read: every follow-up stays, nothing goes out, and the next run sends", async () => {
  for (const how of HOWS) for (const part of ["id=in.", "id=eq."]) {
    shop(); quiet = (m, t, q) => m === "GET" && t === "leads" && decodeURIComponent(q).includes(part) ? how : null; await runFollowupCron(); assert.equal(row().stopped_at, null, `${how} ${part}: ${row().stop_reason}`); assert.equal(sent.length, 0);
    quiet = () => null; later(21 * 60_000); await runFollowupCron(); assert.equal(sent.length, 1, `${how} ${part}`); assert.equal(row().step, 1);
  }
});
test("their messages cannot be read: somebody who wrote STOP or answered gets nothing", async () => {
  for (const how of HOWS) for (const text of ["STOP", "Yes, please call me"]) for (const from of [1, 2]) {
    shop(); row().sends = 1; row().last_sent_at = iso(NOON - 21 * HOUR); db.wa_messages.push({ owner_id: owner, phone: "+919000000005", direction: "in", text, sent_at: iso(NOON - HOUR), channel: "cloud" }); let k = 0;
    quiet = (m, t, q) => m === "GET" && t === "wa_messages" && q.includes("direction=eq.in") && ++k >= from ? how : null; if (from === 2) { const all = db.wa_messages.pop(); const was = quiet; quiet = (m, t, q) => { const h = was(m, t, q); if (h && !db.wa_messages.includes(all)) db.wa_messages.push(all); return h; }; }
    await runFollowupCron(); assert.equal(sent.length, 0, `${how} ${text} ${from}`); assert.equal(row().stopped_at, null); quiet = () => null; later(21 * 60_000); await runFollowupCron(); assert.equal(sent.length, 0); assert.equal(row().stop_reason, text === "STOP" ? "opted_out" : "replied");
  }
});
test("a customer who really was deleted: the follow-up ends", async () => {
  shop(); db.leads = []; await runFollowupCron(); assert.equal(row().stop_reason, "lead_gone"); assert.equal(sent.length, 0);
});
test("started again by hand while their messages cannot be read: it says so and starts nothing", async () => {
  shop(); row().stopped_at = iso(NOON - HOUR); row().stop_reason = "manual"; quiet = (m, t) => (t === "wa_messages" ? 503 : null); const r = await restartFollowup(owner, lead); assert.equal(r.ok, false); assert.match(r.error, /could not be read/); assert.equal(row().stop_reason, "manual"); quiet = () => null; assert.equal((await restartFollowup(owner, lead)).ok, true);
});

/* ---------------- the WhatsApp service, the plan, the official number, the card, the owner's own word ---------------- */
test("the WhatsApp service gives no answer (a deploy, busy): no follow-up ends and none counts as failed; the step goes out when it answers again", async () => {
  for (const down of [503, "page", "throw"]) for (const by of ["inbound", "call"]) {
    linked({ down }); row().started_by = by;
    const r = await runFollowupCron(); later(16 * 60_000); await runFollowupCron();   // two runs meet the silence
    assert.deepEqual([row().stopped_at, row().step, row().fails, row().last_error, sent.length, r.held], [null, 0, 0, "", 0, 1], `${down} ${by}: ${row().stop_reason}`);
    wa.down = null; later(21 * 60_000); await runFollowupCron();
    assert.deepEqual([sent.length, sent[0]?.line, row().step, row().stopped_at], [1, "qr", 1, null], `${down} ${by}`);
  }
});
test("the linked number's own AI does follow up whoever writes in: the CRM's follow-up of such a customer ends, as before", async () => {
  linked({ follows: true }); await runFollowupCron(); assert.deepEqual([row().stop_reason, sent.length], ["bridge_ai", 0]);
  linked({ follows: true }); row().started_by = "call"; await runFollowupCron(); assert.deepEqual([row().stopped_at, sent.length], [null, 1]);
});
test("while the WhatsApp service gives no answer, a STOP is still written on the customer and ends the follow-up", async () => {
  linked({ down: 503 }); wrote("STOP"); await runFollowupCron();
  assert.deepEqual([row().stop_reason, db.leads[0].opted_out, notes("🛑"), sent.length], ["opted_out", true, 1, 0]);
});
test("the plan or the official number cannot be read: no follow-up ends, and the next run sends", async () => {
  for (const how of HOWS) for (const [what, make] of [["profiles", linked], ["wa_cloud_accounts", shop]]) {
    make(); quiet = (m, t) => (m === "GET" && t === what ? how : null); await runFollowupCron();
    assert.deepEqual([row().stopped_at, row().fails, row().last_error, sent.length], [null, 0, "", 0], `${how} ${what}: ${row().stop_reason}`);
    quiet = () => null; later(21 * 60_000); await runFollowupCron(); assert.deepEqual([sent.length, row().step], [1, 1], `${how} ${what}`);
  }
});
test("two lines, and the WhatsApp service gives no answer: nobody whom the linked number's AI follows gets a follow-up from the official number", async () => {
  for (const down of [503, "page", "throw"]) {
    shop(); wa = { line: true, follows: true, down }; db.crm_followups = []; db.wa_messages[0].channel = "qr";   // wrote in 20 hours ago; no follow-up of the CRM, the AI has them
    await runFollowupCron(); assert.deepEqual([db.crm_followups.length, sent.length, db.crm_tasks.length], [0, 0, 0], String(down));
    wa.down = null; later(16 * 60_000); await runFollowupCron(); assert.deepEqual([db.crm_followups.length, sent.length], [0, 0], String(down));
  }
});
test("the card cannot be read: no words in the wrong language go out; the next run sends the right ones", async () => {
  for (const how of HOWS) {
    shop(); db.cards[0].data.language = "en"; db.leads[0].lang = null; db.poster_profiles = [{ user_id: owner, name: "TEST Asha Sweets", tagline: null, phone: null, lang: "en", is_default: true }];
    quiet = (m, t, q) => (t === "cards" && q.includes("created_at.asc") ? how : null); await runFollowupCron();
    assert.deepEqual([words(), row().step, row().last_error], [[], 0, ""], String(how));
    quiet = () => null; later(21 * 60_000); await runFollowupCron(); assert.match(words()[0] ?? "", /^Hi /, String(how));
  }
});
test("the owner's switch \"Stop all automatic sending\" and the personal numbers cannot be read: nothing goes out; read again, they are obeyed", async () => {
  for (const how of HOWS) for (const [set, end] of [[{ stopAll: true }, ""], [{ blocked: ["9000000005"] }, "blocked"]]) {
    shop(); Object.assign(db.owner_prefs[0].crm, set); quiet = (m, t, q) => (m === "GET" && t === "owner_prefs" && q.includes("owner_id=eq.") ? how : null); await runFollowupCron();
    assert.deepEqual([sent.length, row().stopped_at], [0, null], `${how} ${Object.keys(set)}`);
    quiet = () => null; later(21 * 60_000); await runFollowupCron(); assert.deepEqual([sent.length, row().stop_reason], [0, end], `${how} ${Object.keys(set)}`);
  }
});
test("a STOP that could not be written on the customer: the follow-up does not end without it, nothing says \"off\", and the next run writes it", async () => {
  for (const how of HOWS) for (const make of [shop, linked]) {
    make(); wrote("STOP"); quiet = (m, t) => (m === "PATCH" && t === "leads" ? how : null); await runFollowupCron();
    assert.deepEqual([row().stopped_at, db.leads[0].opted_out, notes("🛑"), sent.length], [null, false, 0, 0], `${how} ${make.name}`);
    quiet = () => null; later(16 * 60_000); await runFollowupCron();
    assert.deepEqual([row().stop_reason, db.leads[0].opted_out, notes("🛑"), sent.length], ["opted_out", true, 1, 0], `${how} ${make.name}`);
  }
});
test("started by hand while the WhatsApp service gives no answer: it says so, not that the AI already follows them", async () => {
  linked({ down: 503 }); row().stopped_at = iso(NOON - HOUR); row().stop_reason = "manual";
  const r = await restartFollowup(owner, lead); assert.equal(r.ok, false); assert.match(r.error, /gave no answer/); assert.equal(row().stop_reason, "manual");
  wa.down = null; assert.equal((await restartFollowup(owner, lead)).ok, true); assert.deepEqual([row().stopped_at, row().started_by], [null, "manual"]);
});
test("the line on the lead page: a follow-up that could not be read is not \"not started\", and a tap that did nothing does not look like done", async () => {
  const { GET, POST } = await jiti.import("@/app/api/crm/followup/route");
  const page = (init = {}) => (init.method ? POST : GET)(new Request(`http://site.test/api/crm/followup?lead=${lead}`, { ...init, headers: { authorization: `Bearer test-${owner}` } }));
  const tap = async (action) => { const r = await page({ method: "POST", body: JSON.stringify({ lead_id: lead, action }) }); return [r.status, (await r.json()).error ?? "done"]; };
  for (const how of HOWS) {
    // It runs, two of four are sent. Its row cannot be read: no view comes, and the page keeps what it shows.
    shop(); row().step = 2; row().sends = 2; quiet = (m, t, q) => (m === "GET" && t === "crm_followups" && q.includes("lead_id=eq.") ? how : null);
    assert.equal((await page()).status, 503, String(how)); quiet = () => null; assert.equal((await (await page()).json()).row.step, 2);
    // "Stop" that could not be written.
    quiet = (m, t) => (m === "PATCH" && t === "crm_followups" ? how : null); assert.equal((await tap("stop"))[0], 503, String(how)); assert.equal(row().stopped_at, null);
    quiet = () => null; assert.deepEqual(await tap("stop"), [200, "done"]); assert.equal(row().stop_reason, "manual");
    // "Start again" while the settings, or the customer, cannot be read: not "switched off", not "Lead not found".
    quiet = (m, t, q) => (m === "GET" && t === "owner_prefs" && q.includes("owner_id=eq.") ? how : null); assert.match((await tap("restart"))[1], /try again/, String(how));
    quiet = (m, t) => (m === "GET" && t === "leads" ? how : null); assert.match((await tap("restart"))[1], /try again/, String(how)); assert.equal(row().stop_reason, "manual");
    quiet = () => null; assert.deepEqual(await tap("restart"), [200, "done"]); assert.deepEqual([row().stopped_at, row().step, row().started_by], [null, 0, "manual"]);
  }
});
test("the name, the phone or the card's link of the words cannot be read: a step of one such line neither goes out cut nor ends the follow-up", async () => {
  for (const how of HOWS) for (const table of ["poster_profiles", "google_accounts", "cards"]) {
    shop(); db.owner_prefs[0].crm.followup = { on: true, steps: [{ day: 1, text: "Card: {card}" }, { day: 5, text: "Again: {card}" }] };
    quiet = (m, t, q) => (t === table && (t !== "cards" || q.includes("created_at.desc")) ? how : null); await runFollowupCron();
    assert.deepEqual([sent.length, row().stopped_at, row().step], [0, null, 0], `${how} ${table}`);
    quiet = () => null; later(21 * 60_000); await runFollowupCron();     assert.equal(sent.length, 1, `${how} ${table}`);
  }
});
