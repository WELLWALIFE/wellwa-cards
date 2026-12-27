// Run: node --test src/lib/partner-talk.test.mjs
// The friend's talk: the pure parts (what the AI is given, what of its answer may go out, what is remembered), and friendReply against
// a pretend AI and a pretend database. No live service is called. What it cannot prove: that the real model answers warmly and in the
// owner's language; that is seen only on the live app.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const P = await jiti.import("./partner-talk.ts");
const U = await jiti.import("./ai-usage.ts");
const G = await jiti.import("./gemini.ts");
console.log = () => {}; console.warn = () => {};

const OWNER = "11111111-1111-4111-8111-111111111111";
const note = (i, text, kind = "fact") => ({ id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`, text, kind, created_at: `2026-12-${String(1 + (i % 25)).padStart(2, "0")}T00:00:00Z` });

test("the clock: India's time and the part of the day", () => {
  assert.equal(P.indiaNow(Date.UTC(2026, 11, 26, 1, 0)).part, "morning");          // 6:30 am
  assert.equal(P.indiaNow(Date.UTC(2026, 11, 26, 8, 0)).part, "afternoon");        // 1:30 pm
  assert.equal(P.indiaNow(Date.UTC(2026, 11, 26, 13, 0)).part, "evening");         // 6:30 pm
  const n = P.indiaNow(Date.UTC(2026, 11, 26, 19, 0));                             // 12:30 am, already the 27th
  assert.equal(n.part, "night"); assert.equal(n.day, "2026-12-27"); assert.match(n.line, /Sunday.*27 Dec.*2026.*\(night\)/);
});

test("our own fixed lines follow the owner's script", () => {
  assert.equal(P.wordsOf("आज बहुत थक गया", "en"), "hi");
  assert.equal(P.wordsOf("aaj bahut thak gaya", "hi"), "hinglish");
  assert.equal(P.wordsOf("I am tired", "en"), "en");
  assert.equal(P.wordsOf("👍", "hi"), "hi");
  assert.equal(P.wordsOf("I am tired", "mr"), "en");
});

test("the prompt holds the rules; the input holds the name, the notes, the reminders, the data and the talk", () => {
  const s = P.talkSystem("Sakhi");
  assert.match(s, /^You are Sakhi:/);
  for (const must of ["112", "never a diagnosis", "dose", "please see a doctor", "never a promise that the business will grow", "Never a figure that is not in DATA", "At most 5 short lines", "ONE question", "other people's private matters", "Never say or hint that it is done", "Call them: <name>", '{"reply":']) assert.ok(s.includes(must), must);
  const input = P.talkInput({ now: "Saturday 26 Dec 2026, 9:40 pm (night)", lang: "hi", notes: [{ text: "Call them: Raju bhai" }, { text: "Walks every morning at 6" }], reminders: ["21:00 BP medicine [medicine]: rang, no answer yet"], snapshot: { today: { sale: 4200 } }, history: [{ from: "owner", text: "kal milte hain" }, { from: "you", text: "ठीक है" }], text: "आज बहुत थक गया" });
  assert.match(input, /WHAT TO CALL THE OWNER: Raju bhai/);
  assert.match(input, /- Walks every morning at 6/);
  assert.match(input, /BP medicine \[medicine\]: rang, no answer yet/);
  assert.match(input, /"sale":4200/);
  assert.match(input, /Owner: kal milte hain\nYou: ठीक है/);
  assert.match(input, /THE OWNER NOW SAYS:\nआज बहुत थक गया$/);
  const bare = P.talkInput({ now: "x", lang: "en", notes: [], reminders: [], snapshot: null, history: [], text: "hi" });
  assert.match(bare, /not known \(use no name\)/);
  assert.match(bare, /none given\. Say no business figure at all\./);
  assert.match(bare, /ACCOUNT LANGUAGE: simple Indian English/);
  assert.ok(!bare.includes("EARLIER IN THIS TALK"));
});

test("the AI's answer is checked: shape, length, at most 3 notes, never a secret", () => {
  assert.deepEqual(P.cleanTalk(null), { reply: "", remember: [], forget: [] });
  assert.deepEqual(P.cleanTalk("hello"), { reply: "", remember: [], forget: [] });
  const t = P.cleanTalk({ reply: "a\n\n\nb\nc\nd\ne\nf\ng\nh", remember: ["Call them: Raju", "Likes tea", "Likes tea", "Goes to the temple on Tuesday", "A fourth"], forget: ["x", "Likes coffee"] });
  assert.equal(t.reply, "a\nb\nc\nd\ne\nf");
  assert.deepEqual(t.remember, ["Call them: Raju", "Likes tea", "Goes to the temple on Tuesday"]);
  assert.deepEqual(t.forget, ["Likes coffee"]);
  assert.equal(P.cleanTalk({ reply: "x".repeat(2000) }).reply.length, 700);
  for (const secret of ["His password is raju123", "ATM PIN 4321", "Card number 4111 1111 1111 1111", "Wife's phone 98765 43210", "Aadhaar ends 1234", "पासवर्ड raju है", "OTP was 1234", "Bank account no is with SBI"]) assert.equal(P.cleanNote(secret), "", secret);
  assert.equal(P.cleanNote("Has two children, Anu and Ravi"), "Has two children, Anu and Ravi");
  assert.equal(P.cleanNote("Opens the shop at 9"), "Opens the shop at 9");
  assert.equal(P.cleanNote("x".repeat(400)).length, 160);
  assert.equal(P.cleanNote(42), "");
});

test("what to call the owner comes from the notes, the newest one", () => {
  assert.equal(P.callName([]), "");
  assert.equal(P.callName([{ text: "Likes tea" }]), "");
  assert.equal(P.callName([{ text: "Call them: Raju" }, { text: "Likes tea" }, { text: "call me: Raju bhai." }]), "Raju bhai");
});

test("memory: no note twice, forgetting, one name only, never more than its limit", () => {
  const have = [note(1, "Call them: Raju", "name"), note(2, "Likes tea"), note(3, "Walks every morning at 6")];
  assert.deepEqual(P.memoryPlan(have, ["likes TEA.", "Wants to open a second shop"], []), { add: [{ text: "Wants to open a second shop", kind: "fact" }], del: [] });
  assert.deepEqual(P.memoryPlan(have, [], ["Likes tea"]), { add: [], del: [have[1].id] });
  assert.deepEqual(P.memoryPlan(have, [], ["morning at 6"]), { add: [], del: [have[2].id] });
  assert.deepEqual(P.memoryPlan(have, [], ["te"]), { add: [], del: [] });                       // too short to mean anything
  assert.deepEqual(P.memoryPlan(have, ["Call them: Rajesh ji"], []), { add: [{ text: "Call them: Rajesh ji", kind: "name" }], del: [have[0].id] });
  // forgotten and said again in one message: it is kept, once
  assert.deepEqual(P.memoryPlan(have, ["Likes tea"], ["Likes tea"]), { add: [{ text: "Likes tea", kind: "fact" }], del: [have[1].id] });
  assert.deepEqual(P.memoryPlan(have, ["Password is 1234abc", "ok"], []), { add: [], del: [] });
  const full = [note(0, "Call them: Raju", "name"), ...Array.from({ length: P.MEMORY_MAX - 1 }, (_, i) => note(i + 1, `Fact number ${i + 1}`))];
  const p = P.memoryPlan(full, ["New one", "New two"], []);
  assert.equal(p.add.length, 2);
  assert.deepEqual(p.del, [full[1].id, full[2].id]);                                           // the oldest go, the name stays
  assert.equal(full.length - p.del.length + p.add.length, P.MEMORY_MAX);
});

test("today's reminders and how each stands; rows without the new columns still read", () => {
  const day = "2026-12-26";
  const lines = P.reminderLines([
    { id: "1", title: "BP medicine", repeat: "daily", on_day: null, at_hour: 9, due_at: null, done_at: null, done_day: day, reminded_at: null, reminded_day: null, kind: "medicine", times: ["09:00", "21:00"] },
    { id: "2", title: "Drink water", repeat: "daily", on_day: null, at_hour: null, due_at: null, done_at: null, done_day: null, reminded_at: null, reminded_day: null, times: ["11:00"], rung_slot: "2026-12-26 11:00" },
    { id: "3", title: "Call the CA", repeat: "", on_day: null, at_hour: null, due_at: null, done_at: null, done_day: null, reminded_at: null, reminded_day: null },
    { id: "4", title: "Old work", repeat: "", on_day: null, at_hour: null, due_at: null, done_at: "2026-12-20T05:00:00Z", done_day: null, reminded_at: null, reminded_day: null },
    { id: "5", title: "Paused", repeat: "daily", on_day: null, at_hour: 8, due_at: null, done_at: null, done_day: null, reminded_at: null, reminded_day: null, paused: true },
    { id: "6", title: "", repeat: "" }, null,
  ], day);
  assert.deepEqual(lines, ["09:00, 21:00 BP medicine [medicine]: done", "11:00 Drink water: rang, no answer yet", "Call the CA: not done yet"]);
  assert.deepEqual(P.reminderLines(undefined, day), []);
});

test("after the AI: a dose never goes out, a strange figure is asked again, danger to life always carries 112", () => {
  const known = "THE OWNER NOW SAYS: sir dard hai. DATA: {\"today\":{\"sale\":4200}}";
  const dose = P.guardReply("Ek Crocin 500 mg le lijiye.", "sir dard hai", known, "hi");
  assert.equal(dose.ok, true); assert.equal(dose.why, "dose"); assert.match(dose.reply, /doctor/); assert.ok(!dose.reply.includes("500"));
  assert.equal(P.guardReply("2 गोली ले लीजिए", "सिर दर्द है", "सिर दर्द है", "hi").why, "dose");
  // the owner's own words may be said back
  assert.equal(P.guardReply("ठीक है, आपकी 2 गोली वाली बात याद रखूँगा।", "doctor ne 2 गोली बोली है", "doctor ne 2 गोली बोली है", "hi").why, "");
  assert.equal(P.doseLeak("9 baje dawa ka time hai", ""), false);
  const odd = P.guardReply("Aaj ki sale ₹5,000 rahi.", "aaj kaisa raha", known, "hi");
  assert.equal(odd.ok, false); assert.match(odd.why, /5000/);
  assert.equal(P.guardReply("Aaj ki sale ₹4,200 rahi.", "aaj kaisa raha", known, "hi").ok, true);
  assert.equal(P.guardReply("", "hi", known).ok, false);
  for (const said of ["seene mein tez dard ho raha hai", "सीने में दर्द है", "ab jeena nahi chahta", "मैं जीना नहीं चाहता", "I can't breathe", "I want to die"]) {
    const g = P.guardReply("Main aapke saath hoon.", said, said, "hi");
    assert.equal(g.ok, true, said); assert.match(g.reply, /^🚨.*112/, said);
  }
  assert.equal(P.guardReply("Abhi 112 par call karein.", "seene mein dard", "seene mein dard").reply, "Abhi 112 par call karein.");      // not twice
  for (const said of ["aaj kaam se mar gaya, bahut thak gaya", "sale down hai, tension ho rahi hai", "what a masterstroke"]) assert.equal(P.lifeDanger(said), false, said);
});

/* ---------------- friendReply against a pretend AI and a pretend database ---------------- */
let migrated = true, memory = [], ai = [], sent = [], dbCalls = [], spendRows = new Map();
globalThis.fetch = async (url, init = {}) => {
  url = String(url);
  const res = (status, body) => ({ ok: status < 300, status, json: async () => body, text: async () => (body === undefined ? "" : JSON.stringify(body)), headers: { get: () => null } });
  if (url.includes("generativelanguage.googleapis.com")) {
    sent.push({ url, body: JSON.parse(init.body) });
    const a = ai.shift();
    if (a === undefined || a === null) return res(500, { error: { message: "down" } });
    return res(200, { candidates: [{ content: { parts: [{ text: typeof a === "string" ? a : JSON.stringify(a) }] } }], usageMetadata: { promptTokenCount: 1500, candidatesTokenCount: 100, thoughtsTokenCount: 900 } });
  }
  const path = url.replace("http://db.test/rest/v1/", ""), method = init.method ?? "GET";
  dbCalls.push(`${method} ${path}`);
  if (path.startsWith("rpc/ai_spend_add")) { const b = JSON.parse(init.body); spendRows.set(b.p_owner, (spendRows.get(b.p_owner) ?? 0) + b.p_micro); return res(200, spendRows.get(b.p_owner)); }
  if (path.startsWith("ai_spend?")) return res(200, spendRows.has(OWNER) ? [{ micro: spendRows.get(OWNER) }] : []);
  if (path.startsWith("gm_settings?")) return res(200, [{ limits: { mgr_name: "Sakhi" } }]);
  if (path.startsWith("mgr_self?")) return res(200, [{ id: "1", title: "BP medicine", repeat: "daily", at_hour: 9, done_day: null, done_at: null, due_at: null }]);
  if (path.startsWith("wa_messages?")) return res(200, [{ direction: "in", text: "aaj bahut thak gaya", sent_at: "2026-12-26T15:00:00Z" }, { direction: "out", text: "Order aa gaya", sent_at: "2026-12-26T10:00:00Z" }, { direction: "in", text: "kal ka order?", sent_at: "2026-12-26T09:00:00Z" }]);
  if (path.startsWith("mgr_messages?")) return res(404, { code: "PGRST205" });
  if (path.startsWith("mgr_memory")) {
    if (!migrated) return res(404, { code: "PGRST205" });
    if (method === "GET") return res(200, memory);
    if (method === "POST") { for (const r of JSON.parse(init.body)) memory.push({ id: `00000000-0000-4000-8000-${String(memory.length + 100).padStart(12, "0")}`, created_at: "2026-12-26T00:00:00Z", ...r }); return res(201); }
    if (method === "DELETE") { const m = path.match(/id=in\.\(([^)]*)\)/), one = path.match(/&id=eq\.([0-9a-f-]+)/); const ids = m ? m[1].split(",") : one ? [one[1]] : null; memory = ids ? memory.filter((n) => !ids.includes(n.id)) : []; return res(204); }
  }
  return res(404, {});
};
const fresh = (answers, opts = {}) => { ai = answers; sent = []; dbCalls = []; migrated = opts.migrated ?? true; memory = opts.memory ?? []; spendRows = new Map(); U._resetSpend(); G._resetThinking(); process.env.GEMINI_API_KEY = "k"; };
const tick = () => new Promise((r) => setTimeout(r, 5));

test("friendReply: the strong model thinks, is given the name, the talk before and the reminders, and its notes are stored", async () => {
  fresh([{ reply: "Raju ji, aaj ka din lamba raha.\nPaani pi kar 10 minute baith jaiye.\nKal ki list main yaad dila dunga.", remember: ["Likes tea in the evening", "Password is abc12345"], forget: [] }], { memory: [note(1, "Call them: Raju ji", "name")] });
  const r = await P.friendReply(OWNER, "aaj bahut thak gaya", { lang: "hi", phone: "919999900000", snapshot: { today: { sale: 4200 } } });
  assert.match(r.reply, /^Raju ji, aaj ka din lamba raha\./);
  assert.deepEqual(r.remembered, ["Likes tea in the evening"]);
  assert.deepEqual(memory.map((n) => n.text), ["Call them: Raju ji", "Likes tea in the evening"]);
  assert.equal(sent.length, 1);
  assert.match(sent[0].url, /models\/gemini-3\.5-flash:generateContent$/);
  assert.deepEqual(sent[0].body.generationConfig.thinkingConfig, { thinkingLevel: "medium" });
  assert.equal(sent[0].body.generationConfig.responseMimeType, "application/json");
  assert.match(sent[0].body.systemInstruction.parts[0].text, /^You are Sakhi:/);
  const input = sent[0].body.contents[0].parts[0].text;
  assert.match(input, /WHAT TO CALL THE OWNER: Raju ji/);
  assert.match(input, /Owner: kal ka order\?\nYou: Order aa gaya/);
  assert.ok(!/Owner: aaj bahut thak gaya/.test(input));                      // what is answered now is not "earlier"
  assert.match(input, /9:00 BP medicine: not done yet/);
  assert.match(input, /"sale":4200/);
  await tick();
  assert.ok(spendRows.get(OWNER) > 0);                                       // its cost is on the account's day
});

test("friendReply: over the day's limit the light model answers; the answer still comes", async () => {
  fresh([{ reply: "नमस्ते! बताइए।", remember: [], forget: [] }]);
  spendRows.set(OWNER, U.AI_DAY_LIMIT);
  const r = await P.friendReply(OWNER, "नमस्ते", { lang: "hi" });
  assert.equal(r.reply, "नमस्ते! बताइए।");
  assert.match(sent[0].url, /models\/gemini-3\.5-flash-lite:generateContent$/);
  assert.deepEqual(sent[0].body.generationConfig.thinkingConfig, { thinkingLevel: "low" });
});

test("friendReply: before migration 0136 nothing is stored and nothing breaks", async () => {
  fresh([{ reply: "Namaste!", remember: ["Likes tea"], forget: [] }], { migrated: false });
  const r = await P.friendReply(OWNER, "hello", { lang: "hinglish" });
  assert.deepEqual(r, { reply: "Namaste!", remembered: [] });
  assert.ok(!dbCalls.some((c) => c.startsWith("POST mgr_memory")));
});

test("friendReply: a figure that was not given is asked again once; twice wrong, the plain line goes; nothing is remembered from it", async () => {
  fresh([{ reply: "Aaj ₹9,999 ki sale hui!", remember: ["Likes tea"] }, { reply: "Aaj ka hisaab mere paas yahan nahi hai.", remember: [] }]);
  const r = await P.friendReply(OWNER, "aaj kaisa raha", { lang: "hi" });
  assert.equal(r.reply, "Aaj ka hisaab mere paas yahan nahi hai.");
  assert.equal(sent.length, 2);
  assert.match(sent[1].body.contents[0].parts[0].text, /could not be sent: figures not given to you: 9999/);
  assert.deepEqual(memory, []);
  fresh([{ reply: "₹9,999" }, { reply: "₹8,888" }]);
  assert.equal((await P.friendReply(OWNER, "aaj kaisa raha", { lang: "hi", fallback: "FALLBACK" })).reply, "FALLBACK");
});

test("friendReply: the AI is down, there is no key, or it answers rubbish: a kind plain line, and 112 when life is in danger", async () => {
  fresh([null, null]);
  assert.equal((await P.friendReply(OWNER, "aaj bahut thak gaya", { lang: "hi" })).reply, P.fallbackReply("aaj bahut thak gaya", "hi"));
  fresh(["not json", "{}"]);
  assert.equal((await P.friendReply(OWNER, "नमस्ते", { lang: "hi", fallback: "जी, बताइए" })).reply, "जी, बताइए");
  fresh([null, null]);
  assert.match((await P.friendReply(OWNER, "सीने में दर्द हो रहा है", { lang: "hi" })).reply, /^🚨 अभी 112/);
  fresh([{ reply: "Aap aaram kijiye." }]);
  assert.match((await P.friendReply(OWNER, "seene mein dard ho raha hai", { lang: "hi" })).reply, /^🚨 Abhi 112 par call karein.*\nAap aaram kijiye\.$/s);
  fresh([]); delete process.env.GEMINI_API_KEY;
  assert.equal((await P.friendReply(OWNER, "hello", { lang: "en", fallback: "Yes, tell me" })).reply, "Yes, tell me");
  assert.equal(sent.length, 0); assert.equal(dbCalls.length, 0);            // no key: nothing is read at all
});

test("forgetting: one note, or all of them, only the owner's own", async () => {
  fresh([], { memory: [note(1, "Likes tea"), note(2, "Walks at 6")] });
  assert.equal((await P.memoryOf(OWNER)).length, 2);
  assert.equal(await P.forgetMemory(OWNER, memory[0].id), true);
  assert.deepEqual(memory.map((n) => n.text), ["Walks at 6"]);
  assert.equal(await P.forgetMemory(OWNER, "x' or 1=1"), false);
  assert.equal(await P.forgetMemory("nobody"), false);
  assert.equal(await P.forgetMemory(OWNER), true);
  assert.deepEqual(memory, []);
  assert.ok(dbCalls.filter((c) => c.startsWith("DELETE")).every((c) => c.includes(`owner_id=eq.${OWNER}`)));
  migrated = false;
  assert.equal(await P.memoryOf(OWNER), null);
});
