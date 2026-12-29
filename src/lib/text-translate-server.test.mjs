// Run: node --test src/lib/text-translate-server.test.mjs
// A shop's fixed texts in a customer's language, translated once (src/lib/text-translate-server.ts): a stored translation costs no AI
// call, a new or changed text costs exactly one and is stored, and without the table / the key / the AI the owner's words go out as
// they are. The database and the AI are stand-ins: nothing leaves this computer.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: "https://db.test", SUPABASE_SERVICE_ROLE_KEY: "test", NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon", GEMINI_API_KEY: "test" });
const at = (p) => new URL(p, import.meta.url).pathname;
const jiti = createJiti(import.meta.url, { alias: { "@": at("../"), "server-only": at("../../node_modules/next/dist/compiled/server-only/empty.js") } });
const T = await jiti.import("./text-translate-server.ts");

const OWNER = "11111111-1111-4111-8111-111111111111";
let rows, asked, stored, dbHow, aiText;
const answer = (b, status = 200) => new Response(typeof b === "string" ? b : JSON.stringify(b), { status });
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url)), method = init.method ?? "GET";
  if (u.host === "generativelanguage.googleapis.com") { asked.push(JSON.parse(init.body)); return answer({ candidates: [{ content: { parts: [{ text: typeof aiText === "function" ? aiText() : aiText }] } }] }); }
  if (u.host !== "db.test") return answer({}, 503);
  if (dbHow === "missing") return answer({ code: "PGRST205", message: "Could not find the table 'public.text_translations' in the schema cache" }, 404);
  if (dbHow === "busy") return answer({ message: "busy" }, 503);
  if (method === "POST") { stored.push(...JSON.parse(init.body)); return answer(null, 201); }
  const lang = u.searchParams.get("lang")?.slice(3);
  return answer(rows.filter((r) => r.lang === lang));
};
const fresh = () => { rows = []; asked = []; stored = []; dbHow = "ok"; aiText = ""; T._resetTranslateCache(); process.env.GEMINI_API_KEY = "test"; };

test("a translation the table holds, with the same source hash, costs no AI call", async () => {
  fresh();
  rows.push({ key: "bill.terms", lang: "ta", text: "7 நாட்களுக்குப் பிறகு திரும்ப இல்லை", hash: T.hashOf("No return after 7 days") });
  const got = await T.translateFixed(OWNER, "ta", { "bill.terms": "No return after 7 days" });
  assert.equal(got["bill.terms"], "7 நாட்களுக்குப் பிறகு திரும்ப இல்லை");
  assert.equal(asked.length, 0);
});

test("a new text: one AI call, stored with the hash, then served from memory and from the table", async () => {
  fresh();
  aiText = JSON.stringify({ "fu.shop.0": "નમસ્તે {name} જી, {business} નો આભાર", "card.tagline": "સારી સેવા" });
  const got = await T.translateFixed(OWNER, "gu", { "fu.shop.0": "Hi {name}, thanks from {business}", "card.tagline": "Good service" });
  assert.equal(got["fu.shop.0"], "નમસ્તે {name} જી, {business} નો આભાર");
  assert.equal(got["card.tagline"], "સારી સેવા");
  assert.equal(asked.length, 1, "one call for both texts");
  assert.match(asked[0].contents[0].parts[0].text, /Gujarati \(Gujarati script\)/);
  assert.match(asked[0].contents[0].parts[0].text, /placeholders like \{name\}/);
  assert.equal(stored.length, 2);
  assert.equal(stored[0].owner_id, OWNER); assert.equal(stored[0].lang, "gu"); assert.equal(stored[0].hash, T.hashOf("Hi {name}, thanks from {business}"));
  // The same again: memory, no AI, no database.
  const again = await T.translateFixed(OWNER, "gu", { "fu.shop.0": "Hi {name}, thanks from {business}" });
  assert.equal(again["fu.shop.0"], "નમસ્તે {name} જી, {business} નો આભાર"); assert.equal(asked.length, 1);
  // After a restart: the table has it.
  T._resetTranslateCache(); rows.push(...stored);
  const third = await T.translateFixed(OWNER, "gu", { "card.tagline": "Good service" });
  assert.equal(third["card.tagline"], "સારી સેવા"); assert.equal(asked.length, 1);
});

test("a changed source text is translated again; the unchanged one beside it is not", async () => {
  fresh();
  rows.push({ key: "a", lang: "bn", text: "পুরনো", hash: T.hashOf("old words") }, { key: "b", lang: "bn", text: "ঠিক", hash: T.hashOf("same") });
  aiText = JSON.stringify({ a: "নতুন" });
  const got = await T.translateFixed(OWNER, "bn", { a: "new words", b: "same" });
  assert.equal(got.a, "নতুন"); assert.equal(got.b, "ঠিক");
  assert.equal(asked.length, 1);
  assert.deepEqual(Object.keys(JSON.parse(asked[0].contents[0].parts[0].text.split("\n").at(-1))), ["a"]);
});

test("without the table (migration 0150 not run): translated all the same, nothing stored, no error", async () => {
  fresh(); dbHow = "missing";
  aiText = JSON.stringify({ t: "நன்றி" });
  const got = await T.translateFixed(OWNER, "ta", { t: "Thank you" });
  assert.equal(got.t, "நன்றி"); assert.equal(asked.length, 1); assert.equal(stored.length, 0);
});

test("the database busy: the AI is still asked, the answer is kept in memory", async () => {
  fresh(); dbHow = "busy";
  aiText = JSON.stringify({ t: "ਧੰਨਵਾਦ" });
  assert.equal((await T.translateFixed(OWNER, "pa", { t: "Thank you" })).t, "ਧੰਨਵਾਦ");
  assert.equal((await T.translateFixed(OWNER, "pa", { t: "Thank you" })).t, "ਧੰਨਵਾਦ");
  assert.equal(asked.length, 1);
});

test("the owner's words stay when: no AI key, the AI fails or answers nonsense, the text is already in that language, a bad key or language", async () => {
  fresh(); delete process.env.GEMINI_API_KEY;
  assert.deepEqual(await T.translateFixed(OWNER, "ta", { t: "Thank you" }), { t: "Thank you" }); assert.equal(asked.length, 0);
  fresh(); aiText = () => { throw new Error("down"); };
  assert.deepEqual(await T.translateFixed(OWNER, "ta", { t: "Thank you" }), { t: "Thank you" });
  fresh(); aiText = "not json at all";
  assert.deepEqual(await T.translateFixed(OWNER, "ta", { t: "Thank you" }), { t: "Thank you" });
  fresh(); aiText = JSON.stringify({ t: "" });
  assert.deepEqual(await T.translateFixed(OWNER, "ta", { t: "Thank you" }), { t: "Thank you" }); assert.equal(stored.length, 0);
  fresh();
  assert.deepEqual(await T.translateFixed(OWNER, "ta", { t: "நன்றி", e: "", "bad key!": "x" }), { t: "நன்றி", e: "", "bad key!": "x" }); assert.equal(asked.length, 0);
  assert.deepEqual(await T.translateFixed(OWNER, "ur", { t: "Thank you" }), { t: "Thank you" });
  assert.deepEqual(await T.translateFixed("not-an-owner", "ta", { t: "Thank you" }), { t: "Thank you" }); assert.equal(asked.length, 0);
  // Hindi words for a Marathi customer are asked (shared script, another language); Marathi for a Hindi customer too.
  aiText = JSON.stringify({ t: "धन्यवाद" });
  assert.equal((await T.translateFixed(OWNER, "mr", { t: "धन्यवाद जी" })).t, "धन्यवाद"); assert.equal(asked.length, 1);
  assert.equal(await T.translateOne(OWNER, "ta", "t", "நன்றி"), "நன்றி");
});
