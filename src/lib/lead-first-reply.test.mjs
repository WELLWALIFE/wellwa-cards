// Run: node --test src/lib/lead-first-reply.test.mjs
// The first reply to an outside lead on the official number (src/lib/lead-first-reply.ts): off by default, template only, once, never after
// STOP. The database and WhatsApp are stand-ins: no message leaves this computer.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: "https://db.test", SUPABASE_SERVICE_ROLE_KEY: "test", NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon", WA_BRIDGE_URL: "http://bridge.test" });
const at = (p) => new URL(p, import.meta.url).pathname;
const jiti = createJiti(import.meta.url, { alias: { "@": at("../"), "server-only": at("../../node_modules/next/dist/compiled/server-only/empty.js") } });
const m = await jiti.import("./lead-first-reply.ts");

const OWNER = "00000000-0000-4000-8000-000000000001", LEAD = "44444444-4444-4444-8444-000000000001", PHONE = "+919000000007";
let db, sent;
const answer = (b, status = 200) => new Response(b === null ? null : JSON.stringify(b), { status });
const fits = (r, k, v) => { const x = r[k]; v = decodeURIComponent(v); if (v.startsWith("eq.")) return String(x) === v.slice(3); if (v.startsWith("like.")) return String(x ?? "").endsWith(v.slice(6)); return true; };
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url)), method = init.method ?? "GET", body = typeof init.body === "string" ? JSON.parse(init.body) : null;
  if (u.host === "graph.facebook.com") { sent.push(body); return answer({ messages: [{ id: `wamid.OUT${sent.length}` }] }); }
  if (u.host !== "db.test") return answer({}, 503);
  const t = u.pathname.replace("/rest/v1/", "");
  if (t === "rpc/wa_log_message") { db.wa_messages.push({ owner_id: body.p_owner, phone: body.p_phone, direction: body.p_direction, text: body.p_text, sent_at: body.p_sent_at }); return answer(LEAD); }
  if (!db[t]) return answer([]);
  const hit = db[t].filter((r) => [...u.searchParams].every(([k, v]) => ["select", "order", "limit"].includes(k) || fits(r, k, v)));
  if (method === "PATCH") { for (const r of hit) Object.assign(r, body); return answer(null, 204); }
  if (method === "POST") { db[t].push(...[body].flat()); return answer(null, 201); }
  return answer(hit);
};
let OWN = OWNER;
const shop = (crm, owner = OWNER) => {
  sent = []; OWN = owner;
  db = {
    owner_prefs: [{ owner_id: owner, crm }],
    wa_cloud_accounts: [{ owner_id: owner, phone_number_id: "PN1", waba_id: "", access_token: "test", app_secret: "", verify_token: "", display_phone: "+91 90000 00009", enabled: true, ai_enabled: true, last_error: "" }],
    leads: [{ id: LEAD, owner_id: owner, phone: PHONE, name: "Ravi Kumar", opted_out: false, tags: [], created_at: "2026-12-29T08:00:00Z" }],
    wa_messages: [], lead_events: [],
  };
};
const ON = { first_reply: true, first_reply_template: "lead_welcome_hi|hi", first_reply_sources: "" };
const lead = { name: "Ravi Kumar", phone: PHONE, source: "indiamart" };

test("parseTemplate and sourceWanted", () => {
  assert.deepEqual(m.parseTemplate("lead_welcome_hi|hi"), { name: "lead_welcome_hi", lang: "hi" });
  assert.equal(m.parseTemplate("Bad Name"), null); assert.equal(m.parseTemplate(""), null);
  assert.equal(m.sourceWanted("", "IndiaMART"), true);
  assert.equal(m.sourceWanted("justdial, facebook", "indiamart"), false);
  assert.equal(m.sourceWanted("", "form"), false, "a lead added by hand is never an outside door");
  assert.equal(m.sourceWanted("", "whatsapp"), false);
});
test("off by default; on without a template sends nothing", async () => {
  shop({}); assert.equal(await m.firstReply(OWNER, lead), "off");
  shop({ first_reply: true }); assert.equal(await m.firstReply(OWNER, lead), "no-template");
  assert.deepEqual(sent, []);
});
test("on: the template goes once with the first name, the lead carries first_response_at, the chat shows it", async () => {
  shop(ON);
  assert.equal(await m.firstReply(OWNER, lead), "sent");
  assert.equal(sent.length, 1);
  assert.equal(sent[0].type, "template"); assert.equal(sent[0].template.name, "lead_welcome_hi"); assert.equal(sent[0].template.language.code, "hi");
  assert.equal(sent[0].template.components[0].parameters[0].text, "Ravi");
  assert.ok(db.leads[0].first_response_at);
  assert.ok(db.wa_messages.some((r) => r.direction === "out"));
  assert.equal(await m.firstReply(OWNER, lead), "twice");
  assert.equal(sent.length, 1);
});
test("STOP, the owner's stop-all switch, a door not named: nothing goes", async () => {
  shop(ON); db.leads[0].opted_out = true; assert.equal(await m.firstReply(OWNER, lead), "stop");
  const OWNER2 = "00000000-0000-4000-8000-000000000002";
  shop({ ...ON, stopAll: true }, OWNER2); assert.equal(await m.firstReply(OWNER2, lead), "stop");
  shop({ ...ON, first_reply_sources: "justdial" }); assert.equal(await m.firstReply(OWNER, lead), "source");
  shop(ON); assert.equal(await m.firstReply(OWNER, { ...lead, source: "form" }), "source");
  assert.deepEqual(sent, []);
});
