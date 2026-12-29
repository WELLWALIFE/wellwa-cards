// Run: node --test src/lib/phone-ai.test.mjs
// The shop's own phone AI (src/lib/phone-ai.ts): what Twilio is told to say and hear (TwiML), whose call-back is believed (signatures),
// one step of the conversation with a stand-in AI, the OFF-by-default and hours rules, and what happens before migration 0157 has run.
// The database, Twilio, Exotel and the AI are stand-ins: no call is placed, nothing leaves this computer.
import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { createJiti } from "jiti";
Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: "https://db.test", SUPABASE_SERVICE_ROLE_KEY: "test-service-key", NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon", GEMINI_API_KEY: "test", NEXT_PUBLIC_SITE_URL: "https://shubhora.test" });
const at = (p) => new URL(p, import.meta.url).pathname;
const jiti = createJiti(import.meta.url, { alias: { "@": at("../"), "server-only": at("../../node_modules/next/dist/compiled/server-only/empty.js") } });

const OWNER = "11111111-1111-4111-8111-111111111111";
let db, calls, how;   // tables; every request made; which table gives no answer (404 = not there yet)
const answer = (b, status = 200) => new Response(b === null ? null : JSON.stringify(b), { status, headers: { "content-type": "application/json" } });
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url)), method = init.method ?? "GET", body = typeof init.body === "string" && init.body.startsWith("{") ? JSON.parse(init.body) : null;
  calls.push({ host: u.host, path: u.pathname, method });
  if (u.host !== "db.test") throw new Error(`nothing real may be called: ${u.host}`);
  const t = u.pathname.replace("/rest/v1/", "");
  if (how[t] === 404) return new Response(JSON.stringify({ code: "PGRST205", message: `Could not find the table 'public.${t}' in the schema cache` }), { status: 404 });
  if (!db[t]) db[t] = [];
  if (method === "POST") { const row = { id: `00000000-0000-4000-8000-${String(db[t].length + 1).padStart(12, "0")}`, ...body }; db[t].push(row); return answer([row], 201); }
  if (method === "PATCH") { for (const r of db[t]) Object.assign(r, body); return answer(null, 204); }
  const hit = db[t].filter((r) => [...u.searchParams].every(([k, v]) => !v.startsWith("eq.") || !(k in r) || String(r[k]) === v.slice(3)));
  return answer(hit);
};
const P = await jiti.import("./phone-ai.ts");
test.beforeEach(() => { db = {}; calls = []; how = {}; });

const settings = (o = {}) => ({ owner_id: OWNER, provider: "twilio", enabled: true, record_calls: false, own_number: "919876500000", account_sid: "ACtest", api_key: "tok", api_token: "", exotel_subdomain: "api.exotel.com", exotel_app_id: "", webhook_token: "wh-secret", hours_from: 9, hours_to: 21, language: "hi", greeting: "", handover_number: "919999900000", max_attempts: 3, updated_at: "", ...o });
/** A moment at this IST hour today. */
const istAt = (hour, minute = 0) => new Date(Date.UTC(2026, 11, 29, 0, 0) + (hour * 60 + minute - 330) * 60_000);

/* ---------------- TwiML ---------------- */
test("TwiML: the AI speaks with Polly.Aditi in hi-IN, listens for speech, and silence comes back marked", () => {
  const x = P.twiml(P.gather("नमस्ते <Rahul & Co>", "https://s.test/api/phone/ai/twilio?o=1&step=voice", "hi"));
  assert.ok(x.startsWith('<?xml version="1.0" encoding="UTF-8"?><Response>'));
  assert.match(x, /<Gather input="speech" language="hi-IN" speechTimeout="auto"[^>]*action="https:\/\/s\.test\/api\/phone\/ai\/twilio\?o=1&amp;step=voice" method="POST">/);
  assert.match(x, /<Say voice="Polly\.Aditi" language="hi-IN">नमस्ते &lt;Rahul &amp; Co&gt;<\/Say>/);
  assert.match(x, /<Redirect method="POST">[^<]*silent=1<\/Redirect>/);
  const en = P.gather("Hello", "https://s.test/x", "en");
  assert.match(en, /language="en-IN"/);
});
test("TwiML: hand-over rings the person's number in E.164 and records only when asked; the end hangs up", () => {
  const d = P.dial("98765 43210", "ज़रूर", "hi", true);
  assert.match(d, /<Dial timeout="25" answerOnBridge="true" record="record-from-answer-dual">\+919876543210<\/Dial>/);
  assert.doesNotMatch(P.dial("+919876543210", "x", "hi", false), /record=/);
  assert.match(d, /<Hangup\/>$/);
  assert.equal(P.hangup("", "hi"), "<Hangup/>");
  assert.match(P.hangup("Bye", "en"), /<Say[^>]*>Bye<\/Say><Hangup\/>/);
});

/* ---------------- signatures ---------------- */
test("Twilio: the call-back is believed only with the right HMAC-SHA1 of the URL and the sorted fields", () => {
  const url = "https://shubhora.test/api/phone/ai/twilio?o=1&step=voice", params = { CallSid: "CA1", From: "+919000000001", SpeechResult: "namaste" };
  const good = createHmac("sha1", "tok").update(url + "CallSidCA1From+919000000001SpeechResultnamaste").digest("base64");
  assert.equal(P.twilioSignature("tok", url, params), good);
  assert.ok(P.verifyTwilio("tok", url, params, good));
  assert.ok(!P.verifyTwilio("tok", url, { ...params, SpeechResult: "changed" }, good));
  assert.ok(!P.verifyTwilio("other", url, params, good));
  assert.ok(!P.verifyTwilio("tok", url, params, null));
  assert.ok(!P.verifyTwilio("", url, params, good));
  // a proxy that writes the port into the address
  assert.ok(P.verifyTwilio("tok", "https://shubhora.test:443/api/phone/ai/twilio?o=1&step=voice", params, good));
});
test("Exotel: the shop's own webhook token, nothing else", () => {
  assert.ok(P.verifyExotel("wh-secret", "wh-secret"));
  assert.ok(!P.verifyExotel("wh-secret", "wh-secre"));
  assert.ok(!P.verifyExotel("wh-secret", null));
  assert.ok(!P.verifyExotel("", ""));
});

/* ---------------- the conversation step ---------------- */
const inp = (o = {}) => ({ turns: [{ role: "ai", text: "नमस्ते" }], heard: "", lang: "hi", handover: "919999900000", business: "Rahul Sweets", ...o });
test("a step: the caller's words go to the AI, its answer is made fit for a voice and both are kept", async () => {
  let got;
  const out = await P.conversationStep(inp({ heard: "  kaju katli ka   rate kya hai " }), async (turns) => { got = turns.map((t) => t.text); return "**Kaju katli** ₹900 kilo hai 😊 [[UNKNOWN: x]] link: https://x.test/a"; });
  assert.equal(out.action, "ask");
  assert.equal(got.at(-1), "kaju katli ka rate kya hai");
  assert.equal(out.text, "Kaju katli ₹900 kilo hai link: link");
  assert.deepEqual(out.turns.map((t) => t.role), ["ai", "caller", "ai"]);
  assert.equal(out.silences, 0);
});
test("'baat karao' hands over to the person's number; without one the AI says nobody is free and goes on", async () => {
  const asked = [];
  const h = await P.conversationStep(inp({ heard: "mujhe malik se baat karao" }), async () => { asked.push(1); return "x"; });
  assert.equal(h.action, "handover"); assert.equal(h.text, P.SPEECH.hi.handover); assert.equal(asked.length, 0, "the AI is not asked when the caller wants a person");
  const n = await P.conversationStep(inp({ heard: "किसी से बात कराओ", handover: "" }), async () => "x");
  assert.equal(n.action, "ask"); assert.equal(n.text, P.SPEECH.hi.noHandover);
  const ai = await P.conversationStep(inp({ heard: "owner hai?" }), async () => "[[HUMAN]]");
  assert.equal(ai.action, "handover");
});
test("silence: asked once more, then the call ends; 'bye' after a real exchange ends it; a very long call is closed politely", async () => {
  const s1 = await P.conversationStep(inp({ silent: true }), async () => "x");
  assert.equal(s1.action, "ask"); assert.equal(s1.text, P.SPEECH.hi.noHear); assert.equal(s1.silences, 1);
  const s2 = await P.conversationStep(inp({ silent: true, silences: 1 }), async () => "x");
  assert.equal(s2.action, "end"); assert.equal(s2.text, P.SPEECH.hi.noHearEnd);
  const first = await P.conversationStep(inp({ heard: "thank you" }), async () => "Aapka swagat hai");
  assert.equal(first.action, "ask", "'thank you' as the very first words is not goodbye");
  const bye = await P.conversationStep(inp({ turns: first.turns, heard: "theek hai, dhanyavaad, bye" }), async () => "x");
  assert.equal(bye.action, "end"); assert.equal(bye.text, P.SPEECH.hi.bye("Rahul Sweets"));
  const many = Array.from({ length: 26 }, (_, i) => ({ role: i % 2 ? "ai" : "caller", text: `t${i}` }));
  const long = await P.conversationStep(inp({ turns: many, heard: "aur ek baat" }), async () => "x");
  assert.equal(long.action, "end"); assert.equal(long.text, P.SPEECH.hi.longEnd);
});
test("an AI that says nothing or fails: the caller is asked again, never a crash", async () => {
  const e = await P.conversationStep(inp({ heard: "hello" }), async () => "");
  assert.equal(e.action, "ask"); assert.equal(e.text, P.SPEECH.hi.unclear);
  const f = await P.conversationStep(inp({ heard: "hello" }), async () => { throw new Error("down"); });
  assert.equal(f.action, "ask"); assert.equal(f.text, P.SPEECH.hi.unclear);
});
test("forSpeech: a long chat answer is cut at a sentence", () => {
  const t = P.forSpeech(`${"Yeh bahut lamba jawab hai. ".repeat(30)}`, "hi");
  assert.ok(t.length <= 421); assert.ok(t.endsWith("."));
});

/* ---------------- OFF by default, hours ---------------- */
test("OFF by default: no settings, enabled:false, or keys missing — the AI neither answers nor calls", () => {
  assert.deepEqual(P.mayAnswer(null), { ok: false, why: "off" });
  assert.deepEqual(P.mayAnswer(settings({ enabled: false }), istAt(12)), { ok: false, why: "off" });
  assert.deepEqual(P.mayAnswer(settings({ api_key: "" }), istAt(12)), { ok: false, why: "off" });
  assert.deepEqual(P.mayAnswer(settings({ own_number: "" }), istAt(12)), { ok: false, why: "off" });
  assert.deepEqual(P.mayAnswer(settings({ provider: "exotel", api_token: "" }), istAt(12)), { ok: false, why: "off" });
  assert.deepEqual(P.mayAnswer(settings(), istAt(12)), { ok: true, why: "" });
  assert.equal(P.missingForOn(settings({ own_number: "" })), "number");
  assert.equal(P.missingForOn(settings({ account_sid: "" })), "keys");
});
test("hours: India time; 9–21 answers at 9:00 and 20:59, not at 8:59 or 21:00; 20–2 runs over midnight; equal = all day", () => {
  const s = settings();
  assert.ok(P.withinHours(s, istAt(9, 0)));
  assert.ok(P.withinHours(s, istAt(20, 59)));
  assert.ok(!P.withinHours(s, istAt(8, 59)));
  assert.ok(!P.withinHours(s, istAt(21, 0)));
  assert.deepEqual(P.mayAnswer(s, istAt(23)), { ok: false, why: "hours" });
  const night = settings({ hours_from: 20, hours_to: 2 });
  assert.ok(P.withinHours(night, istAt(23))); assert.ok(P.withinHours(night, istAt(1, 30))); assert.ok(!P.withinHours(night, istAt(3)));
  assert.ok(P.withinHours(settings({ hours_from: 0, hours_to: 24 }), istAt(23, 59)));
  assert.ok(P.withinHours(settings({ hours_from: 5, hours_to: 5 }), istAt(3)));
});
test("the greeting: the shop's own line or the standard one; the recording notice only when recording is on; an outgoing call says why", () => {
  assert.equal(P.greetingOf(settings(), "Rahul Sweets"), `${P.SPEECH.hi.greet("Rahul Sweets")} ${P.SPEECH.hi.ask}`);
  assert.equal(P.greetingOf(settings({ record_calls: true, greeting: "Namaste ji" }), "Rahul Sweets"), `Namaste ji ${P.SPEECH.hi.recorded} ${P.SPEECH.hi.ask}`);
  assert.doesNotMatch(P.greetingOf(settings({ record_calls: false }), "X"), /record/);
  const out = P.greetingOf(settings({ language: "en" }), "Rahul Sweets", { name: "Meena", text: "Your payment is due." });
  assert.equal(out, "Hello Meena, this is the AI assistant of Rahul Sweets. Your payment is due.");
});
test("cleanPatch: numbers get the country code, hours stay in bounds, an empty secret means keep", () => {
  const p = P.cleanPatch({ provider: "exotel", own_number: "98765 43210", handover_number: "0 98765 43211", hours_from: 25, hours_to: 24, language: "fr", greeting: "  hi   there  ", account_sid: "", api_key: "  k1 ", max_attempts: 9, enabled: true, exotel_subdomain: "https://api.in.exotel.com/v1" });
  assert.equal(p.own_number, "919876543210"); assert.equal(p.handover_number, "919876543211");
  assert.equal(p.hours_from, undefined); assert.equal(p.hours_to, 24); assert.equal(p.language, undefined);
  assert.equal(p.greeting, "hi there"); assert.equal(p.account_sid, undefined); assert.equal(p.api_key, "k1"); assert.equal(p.max_attempts, undefined);
  assert.equal(p.enabled, true); assert.equal(p.exotel_subdomain, "api.in.exotel.com");
});

/* ---------------- before migration 0157, and nothing real ---------------- */
test("before 0157: settings read as 'being switched on', a save says so too, and nothing is thrown", async () => {
  how.phone_ai_settings = 404;
  assert.deepEqual(await P.readSettings(OWNER), { ready: false, settings: null });
  const r = await P.saveSettings(OWNER, { enabled: true });
  assert.deepEqual(r, { ok: false, ready: false, error: "being switched on" });
});
test("saving: secrets are sealed in the row and come back unsealed; 'on' is refused until number and keys are there", async () => {
  const no = await P.saveSettings(OWNER, { enabled: true, own_number: "9876543210" });
  assert.deepEqual(no, { ok: false, ready: true, error: "keys" });
  const ok = await P.saveSettings(OWNER, { own_number: "9876543210", account_sid: "ACx", api_key: "secret-token", enabled: true, record_calls: true });
  assert.ok(ok.ok); assert.equal(ok.settings.enabled, true); assert.equal(ok.settings.api_key, "secret-token");
  const row = db.phone_ai_settings[0];
  assert.notEqual(row.api_key_sealed, "secret-token"); assert.ok(!("api_key" in row)); assert.equal(row.enabled, true);
  const back = await P.readSettings(OWNER);
  assert.equal(back.settings.api_key, "secret-token"); assert.equal(back.settings.own_number, "919876543210");
  const pub = P.publicView(back.settings);
  assert.ok(!("api_key" in pub) && !("account_sid" in pub)); assert.equal(pub.has_key, true); assert.equal(pub.has_token, false);
});
test("placeCall: a switched-off shop places nothing, a missing number places nothing — the provider is never reached", async () => {
  assert.deepEqual(await P.placeCall(settings({ enabled: false }), { to: "9876543210", answerUrl: "u", statusUrl: "s", recordingUrl: "r", record: false, callId: "c" }), { ok: false, error: "off" });
  assert.deepEqual(await P.placeCall(settings({ own_number: "" }), { to: "9876543210", answerUrl: "u", statusUrl: "s", recordingUrl: "r", record: false, callId: "c" }), { ok: false, error: "number" });
  assert.equal(calls.filter((c) => c.host !== "db.test").length, 0);
});
test("the call row: made with the words, read back by the provider's id; a caller becomes a lead once", async () => {
  const lead1 = await P.leadForCaller(OWNER, "+91 90000 00001", null);
  const lead2 = await P.leadForCaller(OWNER, "9000000001", null);
  assert.ok(lead1); assert.equal(db.leads.length, 1); assert.equal(lead2.phone ?? db.leads[0].phone, "+919000000001");
  assert.equal(db.leads[0].source, "phone");
  const row = await P.startCallRow({ ownerId: OWNER, sid: "CA9", direction: "in", leadId: db.leads[0].id ?? null, phone: "9000000001" });
  assert.equal(row.channel, "ai"); assert.equal(row.direction, "in"); assert.equal(row.status, "in_progress");
  await P.saveTurns(row.id, [{ role: "ai", text: "hi" }, { role: "caller", text: "rate?" }]);
  assert.equal(db.crm_calls[0].transcript.length, 2);
  assert.equal(P.e164("09876543210"), "+919876543210"); assert.equal(P.e164("+1 415 555 0100"), "+14155550100");
});
