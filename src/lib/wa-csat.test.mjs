// Run: node --test src/lib/wa-csat.test.mjs
// The one-tap rating after a human closes a chat on the official number (src/lib/wa-csat.ts). Off per shop; nothing to a customer outside
// Meta's 24-hour window or asked this week. The database and WhatsApp are stand-ins: no message leaves this computer.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: "https://db.test", SUPABASE_SERVICE_ROLE_KEY: "test", NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon", WA_BRIDGE_URL: "http://bridge.test" });
const at = (p) => new URL(p, import.meta.url).pathname;
const jiti = createJiti(import.meta.url, { alias: { "@": at("../"), "server-only": at("../../node_modules/next/dist/compiled/server-only/empty.js") } });
const m = await jiti.import("./wa-csat.ts");

const NOW = Date.parse("2026-12-29T08:00:00Z"), HOUR = 3600_000, iso = (t) => new Date(t).toISOString();
const OWNER = "00000000-0000-4000-8000-000000000001", LEAD = "44444444-4444-4444-8444-000000000001", PHONE = "+919000000005";
let db, sent, noTable;
const answer = (b, status = 200) => new Response(b === null ? null : JSON.stringify(b), { status });
const fits = (r, k, v) => { const x = r[k]; if (v.startsWith("eq.")) return String(x) === decodeURIComponent(v.slice(3)); if (v === "is.null") return x == null; if (v.startsWith("gte.")) return Date.parse(x) >= Date.parse(v.slice(4)); return true; };
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url)), method = init.method ?? "GET", body = typeof init.body === "string" ? JSON.parse(init.body) : null;
  if (u.host === "graph.facebook.com") { sent.push(body); return answer({ messages: [{ id: `wamid.OUT${sent.length}` }] }); }
  if (u.host !== "db.test") return answer({}, 503);
  const t = u.pathname.replace("/rest/v1/", "");
  if (t === "wa_csat" && noTable) return answer({ message: 'relation "public.wa_csat" does not exist' }, 404);
  if (t === "rpc/wa_log_message") { db.wa_messages.push({ owner_id: body.p_owner, phone: body.p_phone, direction: body.p_direction, text: body.p_text, sent_at: body.p_sent_at }); return answer(LEAD); }
  if (!db[t]) return answer([]);
  const hit = db[t].filter((r) => [...u.searchParams].every(([k, v]) => ["select", "order", "limit"].includes(k) || fits(r, k, v)));
  if (method === "PATCH") { for (const r of hit) Object.assign(r, body); return answer(null, 204); }
  if (method === "DELETE") { db[t] = db[t].filter((r) => !hit.includes(r)); return answer(null, 204); }
  if (method === "POST") { const rows = [body].flat().map((b, i) => ({ id: `row-${db[t].length + i + 1}`, ...b })); db[t].push(...rows); return answer(rows, 201); }
  return answer(u.searchParams.get("order") === "sent_at.desc" ? [...hit].sort((a, b) => Date.parse(b.sent_at) - Date.parse(a.sent_at)) : hit);
};
const shop = (crm = { csat: true }, lastIn = NOW - 2 * HOUR) => {
  sent = []; noTable = false;
  db = {
    owner_prefs: [{ owner_id: OWNER, crm }],
    wa_cloud_accounts: [{ owner_id: OWNER, phone_number_id: "PN1", waba_id: "", access_token: "test", app_secret: "", verify_token: "", display_phone: "+91 90000 00009", enabled: true, ai_enabled: true, last_error: "" }],
    wa_messages: [{ owner_id: OWNER, phone: PHONE, direction: "in", text: "price?", sent_at: iso(lastIn) }],
    wa_csat: [],
  };
};

test("csatScore reads the three buttons, typed words and emojis", () => {
  assert.equal(m.csatScore("😊 अच्छा"), 3); assert.equal(m.csatScore("ठीक-ठाक"), 2); assert.equal(m.csatScore("😞 खराब"), 1);
  assert.equal(m.csatScore("good"), 3); assert.equal(m.csatScore("👎"), 1); assert.equal(m.csatScore("kya rate hai?"), null); assert.equal(m.csatScore(""), null);
});
test("csatSummary and csatWords", () => {
  const s = m.csatSummary([{ score: 3 }, { score: 3 }, { score: 1 }, { score: null }]);
  assert.deepEqual(s, { asked: 4, answered: 3, good: 2, ok: 0, bad: 1, avg: 2.3, pct: 67 });
  assert.equal(m.csatWords(s, false), '2 of 3 said "good" (67%), 1 said "bad".');
  assert.equal(m.csatWords(m.csatSummary([]), true), "अभी किसी से पूछा नहीं गया।");
});
test("off by default: a shop without the switch sends nothing", async () => {
  shop({});
  assert.equal(await m.askCsat(OWNER, { id: LEAD, phone: PHONE }, null, NOW), "off");
  assert.deepEqual(sent, []);
  assert.equal(db.wa_csat.length, 0);
});
test("on: three buttons go to the customer, the row waits for the answer, the chat shows the question", async () => {
  shop();
  assert.equal(await m.askCsat(OWNER, { id: LEAD, phone: PHONE }, OWNER, NOW), "sent");
  assert.equal(sent.length, 1);
  assert.equal(sent[0].type, "interactive");
  assert.deepEqual(sent[0].interactive.action.buttons.map((b) => b.reply.title), ["😊 अच्छा", "😐 ठीक-ठाक", "😞 खराब"]);
  assert.equal(db.wa_csat.length, 1); assert.equal(db.wa_csat[0].score, undefined);
  assert.ok(db.wa_messages.some((r) => r.direction === "out" && r.text === m.CSAT_ASK));
});
test("outside the 24-hour window, or asked this week, nothing goes", async () => {
  shop({ csat: true }, NOW - 30 * HOUR);
  assert.equal(await m.askCsat(OWNER, { id: LEAD, phone: PHONE }, null, NOW), "window");
  shop(); db.wa_csat.push({ id: "old", owner_id: OWNER, phone: PHONE, asked_at: iso(NOW - 2 * 86400_000), score: 3 });
  assert.equal(await m.askCsat(OWNER, { id: LEAD, phone: PHONE }, null, NOW), "asked-recently");
  assert.deepEqual(sent, []);
});
test("without the table (migration 0154 not run) nothing is sent", async () => {
  shop(); noTable = true;
  assert.equal(await m.askCsat(OWNER, { id: LEAD, phone: PHONE }, null, NOW), "no-table");
  assert.deepEqual(sent, []);
});
test("the customer's tap is kept against the pending row; a stray word with nothing pending is not a rating", async () => {
  shop();
  assert.equal(await m.takeCsat(OWNER, PHONE, "good", NOW), false);
  await m.askCsat(OWNER, { id: LEAD, phone: PHONE }, null, NOW);
  assert.equal(await m.takeCsat(OWNER, PHONE, "kya rate hai?", NOW + 60_000), false);
  assert.equal(await m.takeCsat(OWNER, PHONE, "😐 ठीक-ठाक", NOW + 60_000), true);
  assert.equal(db.wa_csat[0].score, 2);
  assert.equal(await m.takeCsat(OWNER, PHONE, "good", NOW + 120_000), false, "answered once");
});
