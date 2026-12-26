// Run: node --test src/lib/gemini.test.mjs
// The Gemini wrapper against a pretend fetch: nothing here reaches Google. It proves what is SENT; whether Google accepts the thinking
// field under this name is seen only on a live call (the 400 fallback below is what keeps the answer coming if it does not).
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
process.env.NEXT_PUBLIC_SUPABASE_URL = "";            // no database: the spend stays in the process map
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const G = await jiti.import("./gemini.ts");
const U = await jiti.import("./ai-usage.ts");

const OWNER = "11111111-1111-4111-8111-111111111111";
let calls = [], answers = [];
const ok = (text = "hello", usage = { promptTokenCount: 1000, candidatesTokenCount: 100, thoughtsTokenCount: 300 }) => ({ status: 200, body: { candidates: [{ content: { parts: [{ text }] }, finishReason: "STOP" }], usageMetadata: usage } });
const err = (status, message) => ({ status, body: { error: { message } } });
globalThis.fetch = async (url, init) => {
  calls.push({ url: String(url), body: init.body, json: JSON.parse(init.body), headers: init.headers });
  const a = answers.shift() ?? ok();
  return { ok: a.status < 300, status: a.status, json: async () => a.body };
};
const fresh = (...a) => { calls = []; answers = a; G._resetThinking(); U._resetSpend(); };
const msg = [{ role: "user", parts: [{ text: "hi" }] }];
console.log = () => {}; console.warn = () => {};

test("a caller that passes neither option sends exactly what it sent before", async () => {
  fresh();
  const r = await G.geminiComplete({ apiKey: "k", system: "S", contents: msg, json: true, temperature: 0, tag: "t" });
  assert.deepEqual(r, { text: "hello", blocked: false });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent");
  // the body as the old code built it, byte for byte
  assert.equal(calls[0].body, JSON.stringify({ contents: msg, generationConfig: { maxOutputTokens: 4096, temperature: 0, responseMimeType: "application/json" }, systemInstruction: { parts: [{ text: "S" }] } }));
  fresh();
  await G.geminiComplete({ apiKey: "k", contents: msg, maxOutputTokens: 9000, webSearch: true });
  assert.equal(calls[0].body, JSON.stringify({ contents: msg, generationConfig: { maxOutputTokens: 9000 }, tools: [{ google_search: {} }] }));
  assert.equal(calls[0].headers["x-goog-api-key"], "k");
});

test("model and think: the other model's address, the thinking field, a higher floor", async () => {
  fresh();
  await G.geminiComplete({ apiKey: "k", contents: msg, model: "gemini-3.5-flash", think: "medium" });
  assert.equal(calls[0].url, "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent");
  assert.deepEqual(calls[0].json.generationConfig, { maxOutputTokens: 8192, thinkingConfig: { thinkingLevel: "medium" } });
  fresh();
  await G.geminiComplete({ apiKey: "k", contents: msg, think: "high" });
  assert.equal(calls[0].json.generationConfig.maxOutputTokens, 16384);
  fresh();
  await G.geminiComplete({ apiKey: "k", contents: msg, think: "low", maxOutputTokens: 20000 });
  assert.deepEqual(calls[0].json.generationConfig, { maxOutputTokens: 20000, thinkingConfig: { thinkingLevel: "low" } });
});

test("HTTP 400 about the thinking field: once more without it, and never sent again to that model in this process", async () => {
  fresh(err(400, 'Invalid JSON payload received. Unknown name "thinkingLevel" at \'generation_config.thinking_config\''), ok("second"));
  const r = await G.geminiComplete({ apiKey: "k", contents: msg, model: "gemini-3.5-flash", think: "medium" });
  assert.equal(r.text, "second");
  assert.equal(calls.length, 2);
  assert.ok(calls[0].json.generationConfig.thinkingConfig);
  assert.deepEqual(calls[1].json.generationConfig, { maxOutputTokens: 4096 });
  // the next call to that model: no thinking field, one request
  calls = []; answers = [];
  await G.geminiComplete({ apiKey: "k", contents: msg, model: "gemini-3.5-flash", think: "medium" });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].json.generationConfig.thinkingConfig, undefined);
  // another model is still asked with it
  calls = [];
  await G.geminiComplete({ apiKey: "k", contents: msg, think: "low" });
  assert.deepEqual(calls[0].json.generationConfig.thinkingConfig, { thinkingLevel: "low" });
});

test("another 400, or a 400 without the option, is an error as before (no second request)", async () => {
  fresh(err(400, "API key not valid"));
  await assert.rejects(G.geminiComplete({ apiKey: "k", contents: msg, think: "medium" }), /API key not valid/);
  assert.equal(calls.length, 1);
  fresh(err(400, "thinking is not supported"));
  await assert.rejects(G.geminiComplete({ apiKey: "k", contents: msg }), /thinking is not supported/);
  assert.equal(calls.length, 1);
  fresh(err(400, "thinking level not supported"), err(500, "down"));
  await assert.rejects(G.geminiComplete({ apiKey: "k", contents: msg, think: "medium" }), /down/);
  assert.equal(calls.length, 2);
});

test("owner: the cost of the call, thinking as output, is added to that account's day", async () => {
  fresh(ok("x", { promptTokenCount: 1_000_000, candidatesTokenCount: 100_000, thoughtsTokenCount: 900_000 }));
  await G.geminiComplete({ apiKey: "k", contents: msg, owner: OWNER });
  await new Promise((r) => setTimeout(r, 5));
  // light model: $0.30 in + $2.50 out for a million each
  assert.equal(await U.spentToday(OWNER), Math.round((0.3 + 2.5) * U.USD_INR * 1_000_000));
  assert.equal(calls.length, 1);                       // no database address set: nothing else was fetched
});

test("thought parts are never part of the answer", async () => {
  fresh({ status: 200, body: { candidates: [{ content: { parts: [{ text: "let me think", thought: true }, { text: "answer" }] } }] } });
  assert.equal((await G.geminiComplete({ apiKey: "k", contents: msg, think: "high" })).text, "answer");
});
