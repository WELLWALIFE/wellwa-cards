// Run: node --test src/lib/wa-cloud.test.mjs
// The official WhatsApp number (src/lib/wa-cloud.ts): whose chat is it? The customer's marks (leads.tags: "ai-off" = the owner answers this
// chat, "not-interested", the shop's own) and the last messages say so. Until 28 Dec 2026 a read that the database refused counted as "no
// marks": the AI answered in a chat the owner had taken over, and an order wrote its own mark over all the others. These tests go through
// Meta's door (the webhook). The database, WhatsApp and the AI are stand-ins: no message leaves this computer.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createJiti } from "jiti";
Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: "https://db.test", SUPABASE_SERVICE_ROLE_KEY: "test", NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon", GEMINI_API_KEY: "test", WA_BRIDGE_URL: "http://bridge.test" });
for (const k of ["WA_ONBOARD_OWNER_ID", "NOTIFY_WA_USER", "NEXT_PUBLIC_SITE_URL"]) delete process.env[k];
const at = (p) => new URL(p, import.meta.url).pathname;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wa-cloud-")); process.chdir(dir); test.after(() => { process.chdir(os.tmpdir()); fs.rmSync(dir, { recursive: true, force: true }); });
// The moment between two looks is short here; a long clock must not keep the finished tests waiting.
const clock = globalThis.setTimeout; globalThis.setTimeout = (f, ms, ...rest) => { const t = clock(f, ms >= 1_000 && ms <= 5_000 ? 5 : ms, ...rest); if (ms > 5_000) t.unref(); return t; };
const jiti = createJiti(import.meta.url, { alias: { "@": at("../"), "server-only": at("../../node_modules/next/dist/compiled/server-only/empty.js") } });

const CARD = "22222222-2222-4222-8222-222222222222", LEAD = "44444444-4444-4444-8444-444444444444", FROM = "919000000005";
/** How a database does not answer: busy, a plan's limit, too many calls, a page of the gateway, no connection. */
const HOWS = [503, 402, 429, 500, "page", "throw"];
const MARKS = "leads:tags";   // the read of a customer's marks, as `quiet` is told

let db, sent, quiet, ai, asked, owner, n = 0;   // the tables; what went to the customer; which request gets no answer; the AI's answer; how often it was asked
const answer = (b, status = 200) => new Response(b === null ? null : JSON.stringify(b), { status });
const refuse = (how) => { if (how === "throw") throw new TypeError("fetch failed"); return how === "page" ? new Response("<html>Bad gateway</html>", { status: 502 }) : answer({ message: "busy" }, how); };
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url)), method = init.method ?? "GET", body = typeof init.body === "string" ? JSON.parse(init.body) : null;
  await new Promise((r) => setTimeout(r, 1));
  if (u.host === "graph.facebook.com") { if (body?.status !== "read") sent.push(body); return answer({ messages: [{ id: `wamid.OUT${sent.length}` }] }); }
  if (u.host === "generativelanguage.googleapis.com") { asked++; return answer({ candidates: [{ content: { parts: [{ text: typeof ai === "function" ? ai() : ai }] } }] }); }
  if (u.host !== "db.test") return answer({}, 503);
  const t = u.pathname.replace("/rest/v1/", ""), select = u.searchParams.get("select");
  const how = quiet(method, t === "leads" && select === "tags" ? MARKS : t, body); if (how) return refuse(how);
  if (t === "rpc/wa_log_message") {
    if (!db.wa_messages.some((r) => r.wa_id === body.p_wa_id)) db.wa_messages.push({ owner_id: body.p_owner, phone: body.p_phone, wa_id: body.p_wa_id, direction: body.p_direction, sender: body.p_sender, text: body.p_text, sent_at: body.p_sent_at });
    let l = db.leads.find((r) => r.phone === body.p_phone); if (!l) db.leads.push(l = { id: LEAD, owner_id: body.p_owner, phone: body.p_phone, name: body.p_name, tags: [], status: "new", opted_out: false });
    return answer(l.id);
  }
  if (!db[t]) return answer([]);
  const hit = db[t].filter((r) => [...u.searchParams].every(([k, v]) => !v.startsWith("eq.") || !(k in r) || String(r[k]) === v.slice(3)));
  if (method === "PATCH") { for (const r of hit) Object.assign(r, structuredClone(body)); return answer(null, 204); }
  if (method === "POST") { db[t].push(...[body].flat()); return answer(null, 201); }
  return answer(structuredClone(u.searchParams.get("order") === "sent_at.desc" ? [...hit].sort((a, b) => Date.parse(b.sent_at) - Date.parse(a.sent_at)) : hit));
};
const card = { id: CARD, username: "test-asha", name: "TEST Asha", company: "TEST Asha Sweets", links: [{ type: "phone", value: "9000000001" }], pages: [], botRules: { ask: ["name", "city"] }, themeColor: "#aa0033" };
/** A shop with the official number, the AI on; one customer who wrote before, with these marks. Another shop every time: the menu and the
 *  choice "who answers" are remembered for a while. */
const shop = (tags = [], more = {}) => {
  sent = []; asked = 0; quiet = () => null; ai = "TEST answer of the AI"; owner = `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
  db = {
    wa_cloud_accounts: [{ owner_id: owner, phone_number_id: `PN${n}`, waba_id: "", access_token: "test", app_secret: "", verify_token: "", display_phone: "+91 90000 00009", enabled: true, ai_enabled: true, last_error: "" }],
    cards: [{ id: CARD, owner_id: owner, username: "test-asha", active: true, data: card }],
    profiles: [{ id: owner, plan: "pro", plan_expires_at: "2099-01-01T00:00:00Z", saas_expires_at: null }],
    leads: [{ id: LEAD, owner_id: owner, phone: `+${FROM}`, name: "TEST Ravi", tags, status: "contacted", opted_out: false }],
    wa_messages: [], lead_events: [], ...Object.fromEntries(Object.entries(more).map(([t, rows]) => [t, rows.map((r) => ({ owner_id: owner, ...r }))])),
  };
};
const says = async (text, more = {}) => {
  const { POST } = await jiti.import("@/app/api/whatsapp/webhook/route");
  const value = { metadata: { phone_number_id: db.wa_cloud_accounts[0].phone_number_id }, contacts: [{ wa_id: FROM, profile: { name: "TEST Ravi" } }], messages: [{ id: `wamid.IN${++n}`, from: FROM, timestamp: String(Math.floor(Date.now() / 1000)), type: "text", text: { body: text }, ...more }] };
  const r = await POST(new Request("http://site.test/api/whatsapp/webhook", { method: "POST", body: JSON.stringify({ object: "whatsapp_business_account", entry: [{ id: "1", changes: [{ field: "messages", value }] }] }) }));
  assert.equal(r.status, 200);
  await new Promise((go) => clock(go, 25));   // what the message starts beside the answer (the follow-up) has ended
};
const words = () => sent.map((b) => b.text?.body ?? b.interactive?.body?.text ?? "");
const lead = () => db.leads[0];
/** This request gets no answer: always, only the first time, or from the n-th time on. */
const silent = (what, how, { first = 0, times = Infinity } = {}) => { let i = -1; quiet = (m, t) => (t === what && (m === "GET" || t.startsWith("rpc/")) && ++i >= first && i < first + times ? how : null); };

test("the chat the owner has taken over: with marks that cannot be read, the AI stays silent", async () => {
  for (const how of HOWS) {
    shop(["ai-off", "wholesale"]); silent(MARKS, how);
    await says("kya rate hai?");
    assert.deepEqual([words(), asked, lead().tags], [[], 0, ["ai-off", "wholesale"]], String(how));
    assert.equal(db.wa_messages.length, 1, "the customer's message is in the CRM all the same");
  }
});

test("a message that could not even be saved: nothing automatic goes back, and nothing is promised", async () => {
  for (const [text, more] of [["kya rate hai?"], ["STOP"], ["", { type: "contacts", contacts: [{ phones: [{ phone: "+919000000005", wa_id: FROM }] }] }]]) {
    shop(["ai-off"]); silent("rpc/wa_log_message", 503);
    await says(text, more);
    assert.deepEqual([words(), asked], [[], 0], text || "their number");
  }
  // Refused once only: it is saved at the second try, and answered.
  shop(); silent("rpc/wa_log_message", 503, { times: 1 }); await says("kya rate hai?");
  assert.deepEqual([words(), db.wa_messages[0].text], [["TEST answer of the AI"], "kya rate hai?"]);
});

test("the owner wrote two minutes ago, and the last messages cannot be read: the AI does not talk over the owner", async () => {
  for (const how of HOWS) {
    shop([], { wa_messages: [{ phone: `+${FROM}`, wa_id: "wamid.OWNER", direction: "out", sender: "owner", text: "main dekh raha hoon", sent_at: new Date(Date.now() - 120_000).toISOString() }] }); silent("wa_messages", how, { first: 1 });   // the first look is "already saved?"
    await says("aur kitni der?");
    assert.deepEqual([words(), asked], [[], 0], String(how));
  }
});

test("one refused look is not the end: the database is asked once more, and the customer gets the answer, or the owner's chat its quiet", async () => {
  for (const how of HOWS) for (const what of [MARKS, "wa_messages"]) {
    shop(); silent(what, how, { first: what === MARKS ? 0 : 1, times: 1 });
    await says("kya rate hai?");
    assert.deepEqual(words(), ["TEST answer of the AI"], `${what} ${how}`);
  }
  shop(["ai-off"]); silent(MARKS, 503, { times: 1 });
  await says("kya rate hai?");
  assert.deepEqual([words(), asked], [[], 0]);
});

test("a form filled in the chat, and the marks cannot be read then: the answers are kept, no mark is lost", async () => {
  shop(["wholesale", "star:5"], { wa_flows: [{ enabled: true, data: { greetNew: false, nodes: [{ id: "a", title: "Menu", text: "TEST menu", options: [{ label: "Enquiry", action: "form" }] }] } }] });
  for (const text of ["menu", "1", "Ravi Kumar"]) await says(text);
  silent(MARKS, 503, { first: 1 });   // the look before the answer succeeds, the one before the write does not
  await says("Rewari");
  assert.match(words().at(-1), /आपकी जानकारी मिल गई/);
  assert.deepEqual([lead().name, lead().address, lead().tags], ["Ravi Kumar", "Rewari", ["wholesale", "star:5"]]);
  // And when it answers, the form's mark stands beside the others.
  quiet = () => null;
  for (const text of ["menu", "1", "Ravi Kumar", "Rewari"]) await says(text);
  assert.deepEqual(lead().tags, ["wholesale", "star:5", "form"]);
});

const ORDER = 'Ji, order likh liya. [[ORDER: {"kind":"order","name":"Ravi Kumar","items":[{"name":"TEST Laddu","qty":2,"price":"₹300"}],"total":"₹600"}]]';
test("the owner takes the chat over while the AI writes down an order: the mark stays, and the AI is quiet from then on", async () => {
  shop(["wholesale"]);
  ai = () => { lead().tags = ["ai-off", "wholesale"]; return ORDER; };   // the owner's tap in the chat screen, in the middle
  await says("2 kilo laddu bhej do");
  assert.deepEqual([lead().tags, lead().value_paise, lead().ai_intent], [["ai-off", "wholesale", "order"], 60_000, "Order"]);
  const before = sent.length;
  await says("kab tak aayega?");
  assert.equal(sent.length, before, "the owner's chat");
});

test("the same, and the marks cannot be read just then: the order is kept, the owner's mark stays", async () => {
  for (const how of HOWS) {
    shop(["wholesale"]); ai = () => { lead().tags = ["ai-off", "wholesale"]; return ORDER; }; silent(MARKS, how, { first: 1 });
    await says("2 kilo laddu bhej do");
    assert.deepEqual([lead().tags, lead().value_paise, lead().name], [["ai-off", "wholesale"], 60_000, "Ravi Kumar"], String(how));
  }
});

const PEOPLE = { owner_prefs: [{ crm: { apiAnswer: "ai_then_me" } }] };
test("the AI hands a chat over to the people: one refused look does not lose the hand-over", async () => {
  for (const how of HOWS) {
    shop(["wholesale"], PEOPLE); ai = "Ji, main unhe batati hoon. [[HUMAN]]"; silent(MARKS, how, { first: 1, times: 1 });
    await says("malik se baat karni hai");
    assert.deepEqual(lead().tags, ["wholesale", "ai-off"], String(how));
    assert.ok(db.lead_events.some((e) => /stepped aside/.test(e.text)));
    const before = sent.length;
    await says("hello?");
    assert.equal(sent.length, before, "quiet from then on");
  }
});

test("a hand-over that could not be kept: no mark is lost, and no note says that the AI stepped aside", async () => {
  const cannot = [() => silent(MARKS, 503, { first: 1 }), () => { quiet = (m, t, b) => (m === "PATCH" && t === "leads" && b && "tags" in b ? 503 : null); }];
  for (const now of cannot) {
    shop(["wholesale"], PEOPLE); ai = "Ji, main unhe batati hoon. [[HUMAN]]"; now();
    await says("malik se baat karni hai");
    assert.deepEqual([lead().tags, db.lead_events.filter((e) => /stepped aside/.test(e.text)).length], [["wholesale"], 0]);
  }
});

test("STOP: tried twice, and confirmed only when it is kept", async () => {
  const refused = (times) => { let i = 0; quiet = (m, t, b) => (m === "PATCH" && t === "leads" && b && "opted_out" in b && i++ < times ? 503 : null); };
  shop(); refused(1); await says("STOP");
  assert.deepEqual([lead().opted_out, words().length], [true, 1]); assert.match(words()[0], /promotional message नहीं आएँगे/);
  shop(); refused(Infinity); await says("STOP");
  assert.deepEqual([lead().opted_out, words(), asked], [false, [], 0]);
});

test("with a database that answers: a free chat gets the AI's answer, a marked one none, an order adds its mark to the others", async () => {
  shop(["wholesale"]); await says("kya rate hai?");
  assert.deepEqual([words(), lead().tags], [["TEST answer of the AI"], ["wholesale"]]);
  for (const mark of ["ai-off", "not-interested"]) { shop([mark]); await says("kya rate hai?"); assert.deepEqual([words(), asked], [[], 0], mark); }
  shop(["wholesale"]); ai = ORDER; await says("2 kilo laddu bhej do");
  assert.deepEqual([words(), lead().tags], [["Ji, order likh liya."], ["wholesale", "order"]]);
  shop(["wholesale"], PEOPLE); ai = "Ji. [[HUMAN]]"; await says("malik se baat karni hai");
  assert.deepEqual([words(), lead().tags], [["Ji."], ["wholesale", "ai-off"]]);
});
