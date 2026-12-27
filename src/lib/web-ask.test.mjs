// Run: node --test src/lib/web-ask.test.mjs
// Looking things up on the web: which links are opened, what goes out, and what is said when no page stands behind an answer.
// The model is a stand-in: how well the real one searches is seen only on the live app.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
process.env.GEMINI_API_KEY = "k"; process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db.test"; process.env.SUPABASE_SERVICE_ROLE_KEY = "x";
let sent = [], answers = [];
globalThis.fetch = async (url, init = {}) => {
  if (!String(url).includes("generativelanguage")) return new Response("[]", { status: 200 });
  sent.push(JSON.parse(init.body)); const a = answers.shift() ?? { status: 500, body: { error: { message: "down" } } };
  return new Response(JSON.stringify(a.body), { status: a.status });
};
console.log = () => {}; console.warn = () => {}; console.error = () => {};
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const W = await jiti.import("./web-ask.ts");
const G = await jiti.import("./gemini.ts");
const ME = "aaaaaaaa-aaaa-4aaa-8aaa-000000000001", biz = { name: "Sharma Water", trade: "Water ionizer", city: "Gurugram", prices: "5 plate ₹80000" };
const ok = (text, extra = {}) => ({ status: 200, body: { candidates: [{ content: { parts: [{ text }] }, ...extra }], usageMetadata: {} } });
const go = (list) => { sent = []; answers = list; };

test("only public links are opened", () => {
  assert.deepEqual(W.cleanLinks(["https://example.com/a).", "example.org/price", "http://localhost:3001", "http://10.0.0.1/x", "https://u:p@example.com", "ftp://example.com", 5, "http://[::1]/", "https://box.local/"]), ["https://example.com/a", "https://example.org/price"]);
  assert.equal(W.cleanLinks(["a.com", "b.com", "c.com", "d.com"]).length, 3);
  assert.deepEqual(W.cleanLinks("https://example.com"), []);
});
test("an answer that stands on pages: each site once, a page that did not open left out", async () => {
  go([ok("• *Asha*: ₹72,000 [1, 2]", { groundingMetadata: { groundingChunks: [{ web: { uri: "https://g.test/r/1", title: "asha.in" } }, { web: { uri: "https://g.test/r/2", title: "asha.in" } }, { web: { uri: "javascript:1", title: "bad" } }], webSearchQueries: ["water ionizer price"] }, urlContextMetadata: { urlMetadata: [{ retrievedUrl: "https://www.example.com/p", urlRetrievalStatus: "URL_RETRIEVAL_STATUS_SUCCESS" }, { retrievedUrl: "https://closed.com", urlRetrievalStatus: "URL_RETRIEVAL_STATUS_ERROR" }] } })]);
  const r = await W.askWeb(ME, "others' price?", { links: ["https://www.example.com/p"], biz, lang: "hi", talk: ["Owner: 5 plate"] });
  assert.equal(r.ok, true); assert.equal(r.text, "• *Asha*: ₹72,000");
  assert.deepEqual(r.sources, [{ title: "example.com", url: "https://www.example.com/p" }, { title: "asha.in", url: "https://g.test/r/1" }]);
  assert.deepEqual(r.searched, ["water ionizer price"]);
  assert.deepEqual(sent[0].tools, [{ url_context: {} }, { google_search: {} }]);
  const said = sent[0].contents[0].parts[0].text;
  assert.match(said, /OUR PRICES: 5 plate ₹80000/); assert.match(said, /OPEN THESE PAGES: https:\/\/www\.example\.com\/p/); assert.doesNotMatch(said, /Owner: 5 plate|TALK/);   // the talk before stays inside
  assert.equal(W.webWhatsApp(r, true), "• *Asha*: ₹72,000\n\nकहाँ से: example.com, asha.in");
});
test("the pair of tools refused: the search alone; no page behind it: it says so; nothing at all: a plain sorry", async () => {
  const seen = { groundingMetadata: { webSearchQueries: ["x price"] } }, page = { groundingMetadata: { groundingChunks: [{ web: { uri: "https://g.test/r/1", title: "asha.in" } }] } }, two = [{ url_context: {} }, { google_search: {} }];
  go([{ status: 400, body: { error: { message: "tool not supported" } } }, ok("₹500", seen)]);
  const r = await W.askWeb(ME, "x", { links: ["https://example.com"], biz, lang: "en" });
  assert.deepEqual(sent.map((s) => s.tools), [two, [{ google_search: {} }]]);
  assert.equal(r.ok, false); assert.match(r.text, /^₹500\n⚠️ No web page/);
  go([ok("₹500", seen), ok("₹600", page)]);   // no link: the search alone first; the answer that names its page is the one told
  const s = await W.askWeb(ME, "x", { biz, lang: "en" }); assert.deepEqual(sent.map((x) => x.tools), [[{ google_search: {} }], two]); assert.deepEqual([s.ok, s.text, s.sources.length], [true, "₹600", 1]);
  go([ok("₹500", seen), ok("₹700")]); assert.match((await W.askWeb(ME, "x", { biz, lang: "en" })).text, /^₹500\n⚠️/);
  go([ok("₹500"), ok("₹700")]); const m = await W.askWeb(ME, "x", { biz, lang: "en" }); assert.equal(m.ok, false); assert.doesNotMatch(m.text, /₹/);   // from memory: not told
  go([]);
  const n = await W.askWeb(ME, "x", { biz, lang: "hi" });
  assert.equal(n.ok, false); assert.match(n.text, /देख नहीं पाया/);
});
test("a call without `tools` answers exactly as before", async () => {
  go([ok("hello", { groundingMetadata: { groundingChunks: [{ web: { uri: "https://a.b", title: "a" } }] } })]);
  assert.deepEqual(await G.geminiComplete({ apiKey: "k", contents: [], webSearch: true }), { text: "hello", blocked: false });
});
