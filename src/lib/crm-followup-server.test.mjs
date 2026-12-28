// Run: node --test src/lib/crm-followup-server.test.mjs
// The sender of the CRM's automatic follow-ups (src/lib/crm-followup-server.ts), as the cron calls it. "The database gives no answer" is
// never "there is nobody" and never "nobody wrote": until 28 Dec 2026 a customer list that could not be read ended every running follow-up
// of the shop for good ("lead_gone"), and messages that could not be read let a step go out to somebody who had written STOP.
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

const HOWS = [503, 402, 429, "page", "throw"]; let db, sent, quiet, owner, lead, n = 0;
const answer = (b, status = 200) => new Response(b === null ? null : JSON.stringify(b), { status }), refuse = (how) => { if (how === "throw") throw new TypeError("fetch failed"); return how === "page" ? new Response("<html>Bad gateway</html>", { status: 502 }) : answer({ message: "busy" }, how); };
const fits = (r, k, v) => { const x = r[k]; if (v.startsWith("eq.")) return String(x) === v.slice(3); if (v === "is.null") return x === null || x === undefined; if (v.startsWith("in.(")) return v.slice(4, -1).split(",").map((s) => s.replaceAll('"', "")).includes(String(x)); if (v.startsWith("lte.")) return Date.parse(x) <= Date.parse(v.slice(4)); if (v.startsWith("gte.")) return Date.parse(x) >= Date.parse(v.slice(4)); return true; };
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url)), method = init.method ?? "GET", body = typeof init.body === "string" ? JSON.parse(init.body) : null;
  if (u.host === "graph.facebook.com") { sent.push(body); return answer({ messages: [{ id: `wamid.OUT${sent.length}` }] }); }
  if (u.host !== "db.test") return answer({}, 503);
  const t = u.pathname.replace("/rest/v1/", ""), how = quiet(method, t, u.search); if (how) return refuse(how);
  if (!db[t]) return answer([]); const hit = db[t].filter((r) => [...u.searchParams].every(([k, v]) => ["select", "order", "limit", "or", "on_conflict"].includes(k) || k.includes("->") || fits(r, k, v)));
  if (method === "PATCH") { for (const r of hit) Object.assign(r, structuredClone(body)); return answer(String(init.headers?.Prefer ?? "").includes("representation") ? structuredClone(hit) : null, String(init.headers?.Prefer ?? "").includes("representation") ? 200 : 204); }
  if (method === "POST") { db[t].push(...[body].flat()); return answer([body].flat(), 201); }
  return answer(structuredClone(u.searchParams.get("order") === "sent_at.desc" ? [...hit].sort((a, b) => Date.parse(b.sent_at) - Date.parse(a.sent_at)) : hit));
};
/** A shop with the official number and follow-ups on; one customer who wrote 20 hours ago and whose first step is due now. */
const shop = () => {
  sent = []; quiet = () => null; const no = String(++n).padStart(12, "0"); owner = `00000000-0000-4000-8000-${no}`; lead = `44444444-4444-4444-8444-${no}`; mock.timers.setTime(NOON);
  db = {
    owner_prefs: [{ owner_id: owner, crm: { followup: { on: true } } }], wa_cloud_accounts: [{ owner_id: owner, phone_number_id: `PN${n}`, waba_id: "", access_token: "test", app_secret: "", verify_token: "", display_phone: "+91 90000 00009", enabled: true, ai_enabled: true, last_error: "" }],
    cards: [{ id: `22222222-2222-4222-8222-${no}`, owner_id: owner, username: "test-asha", active: true, data: { name: "TEST Asha", company: "TEST Asha Sweets" } }], profiles: [{ id: owner, plan: "pro", plan_expires_at: "2099-01-01T00:00:00Z", saas_expires_at: null }],
    leads: [{ id: lead, owner_id: owner, phone: "+919000000005", name: "TEST Ravi", tags: [], status: "contacted", opted_out: false, assigned_to: null, lang: "en" }], wa_messages: [{ owner_id: owner, phone: "+919000000005", direction: "in", text: "What does it cost?", sent_at: iso(NOON - 20 * HOUR), channel: "cloud" }],
    crm_followups: [{ lead_id: lead, owner_id: owner, step: 0, next_at: iso(NOON - 60_000), started_at: iso(NOON - 20 * HOUR), started_by: "inbound", stopped_at: null, stop_reason: "", last_error: "", sends: 0, fails: 0, last_sent_at: null }], lead_events: [], crm_tasks: [], crm_calls: [], sales_teams: [],
  };
};
const { runFollowupCron, restartFollowup } = await jiti.import("./crm-followup-server.ts"), row = () => db.crm_followups[0], later = (ms) => mock.timers.setTime(Date.now() + ms);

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
