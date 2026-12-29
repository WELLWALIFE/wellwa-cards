// Run: node --test src/lib/langs.test.mjs
// The customer's languages (src/lib/langs.ts): which script is which language, the small dictionary is whole in every language,
// the prompt line, the shop's pin and what the public pages offer.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const L = await jiti.import("./langs.ts");

test("twelve languages, each with a code, a native name and a prompt name", () => {
  assert.equal(L.LANGS.length, 12);
  assert.deepEqual(L.LANG_CODES, ["hi", "en", "mr", "gu", "ta", "te", "kn", "ml", "bn", "pa", "or", "as"]);
  for (const l of L.LANGS) { assert.ok(l.native.length > 1, l.code); assert.ok(/script|English/.test(l.ai), l.code); assert.ok(l.english); }
  assert.equal(L.isLangCode("ta"), true); assert.equal(L.isLangCode("ur"), false); assert.equal(L.isLangCode(null), false);
  assert.equal(L.langParam("gu"), "gu"); assert.equal(L.langParam("xx"), null); assert.equal(L.langParam(["hi"]), null);
});

test("detectLang: every script finds its language", () => {
  assert.equal(L.detectLang("नमस्ते, प्राइस क्या है?"), "hi");
  assert.equal(L.detectLang("કિંમત શું છે?"), "gu");
  assert.equal(L.detectLang("விலை என்ன?"), "ta");
  assert.equal(L.detectLang("ధర ఎంత?"), "te");
  assert.equal(L.detectLang("ಬೆಲೆ ಎಷ್ಟು?"), "kn");
  assert.equal(L.detectLang("വില എത്ര?"), "ml");
  assert.equal(L.detectLang("দাম কত?"), "bn");
  assert.equal(L.detectLang("ਕੀਮਤ ਕੀ ਹੈ?"), "pa");
  assert.equal(L.detectLang("ଦାମ କେତେ?"), "or");
  // The danda । ends a Bengali / Odia / Punjabi sentence too; it must not make the message Hindi.
  assert.equal(L.detectLang("দাম কত।"), "bn"); assert.equal(L.detectLang("ଧନ୍ୟବାଦ।"), "or"); assert.equal(L.detectLang("ਧੰਨਵਾਦ।"), "pa");
  assert.equal(L.detectLang("।"), "en");
  // Assamese shares the Bengali block; its own letters ৰ and ৱ tell it apart.
  assert.equal(L.detectLang("দাম কিমান? ৰ"), "as");
  assert.equal(L.detectLang("আপোনাৰ দোকান"), "as");
  // Spoken Hindustani in Urdu letters (voice notes): our customers read Devanagari.
  assert.equal(L.detectLang("قیمت کیا ہے"), "hi");
});

test("detectLang: Latin letters are English unless the words are Hinglish", () => {
  assert.equal(L.detectLang("What is the price?"), "en");
  assert.equal(L.detectLang("Do I need to add a photo? Tell me about delivery"), "en");   // "to", "me" are not Hinglish
  assert.equal(L.detectLang("price kya hai bhai"), "hi");
  assert.equal(L.detectLang("aapka address batao"), "hi");
  assert.equal(L.detectLang(""), "en"); assert.equal(L.detectLang(null), "en"); assert.equal(L.detectLang("   "), "en");
  assert.equal(L.isHinglish("kya price hai"), true);
  assert.equal(L.isHinglish("नमस्ते kya"), false);   // not Roman letters
  assert.equal(L.isHinglish("hello there"), false);
});

test("langFromName: the older helpers' names come back as codes", () => {
  assert.equal(L.langFromName("Hindi (Devanagari script)"), "hi");
  assert.equal(L.langFromName("Hinglish — Hindi words written in Roman (English) letters"), "hi");
  assert.equal(L.langFromName("English"), "en");
  assert.equal(L.langFromName("Punjabi (Gurmukhi)"), "pa");
  assert.equal(L.langFromName("Gujarati"), "gu");
  assert.equal(L.langFromName("Bengali"), "bn"); assert.equal(L.langFromName("Bangla"), "bn");
  assert.equal(L.langFromName("Odia"), "or"); assert.equal(L.langFromName("Urdu"), null); assert.equal(L.langFromName(""), null);
});

test("the dictionary has every key in every language, in that language's own script", () => {
  const keys = L.WORD_KEYS;
  assert.ok(keys.length >= 36, `${keys.length} keys`);
  for (const code of L.LANG_CODES) {
    const w = L.tOf(code);
    for (const k of keys) {
      assert.equal(typeof w[k], "string", `${code}.${k}`);
      if (k !== "ji") assert.ok(w[k].trim().length > 0, `${code}.${k} empty`);
    }
    // The words are written in the language's own script (English letters only for brand names, STOP, WhatsApp, ✅).
    const sample = [w.thankYou, w.bill, w.total, w.name, w.send].join(" ");
    if (code === "en") assert.match(sample, /^[A-Za-z ]+$/);
    // Marathi shares Devanagari with Hindi, Assamese the Bengali block with Bengali: a word alone cannot tell them apart.
    else assert.equal(L.detectLang(w.thankYou), code === "mr" ? "hi" : code === "as" ? "bn" : code, `${code}.thankYou script`);
    if (code === "as") assert.equal(L.detectLang(w.receipt), "as");   // ৰচিদ carries the Assamese letter
    // The sentence keys keep their placeholders.
    assert.match(w.thanksShopping, /\{shop\}/, code); assert.match(w.gotMessage, /\{shop\}/, code);
    assert.match(w.bookingGot, /\{shop\}[\s\S]*\{what\}[\s\S]*\{when\}/, code); assert.match(w.points, /\{n\}/, code);
    assert.match(w.stopLine, /STOP/, code);
  }
  // Two languages never share the same whole dictionary by mistake (a copy-paste), apart from the shared Devanagari words.
  const seen = new Map();
  for (const code of L.LANG_CODES) { const s = JSON.stringify(L.tOf(code)); assert.ok(!seen.has(s), `${code} is a copy of ${seen.get(s)}`); seen.set(s, code); }
  // An unknown language reads English.
  assert.equal(L.tOf("xx").bill, "Bill"); assert.equal(L.tOf(undefined).bill, "Bill");
});

test("fill and greeting", () => {
  assert.equal(L.fill(L.tOf("en").thanksShopping, { shop: "Raj Mobiles" }), "Thank you for shopping at Raj Mobiles.");
  assert.equal(L.fill("{shop} — {x}", { shop: "A" }), "A —");
  assert.equal(L.greeting("hi", "राम कुमार"), "नमस्ते राम जी 🙏");
  assert.equal(L.greeting("en", "Ram Kumar"), "Hello Ram 🙏");
  assert.equal(L.greeting("te", "Ravi"), "నమస్కారం Ravi గారు 🙏");
  assert.equal(L.greeting("ta", ""), "வணக்கம் 🙏");
  assert.equal(L.greeting("bn", null), "নমস্কার 🙏");
});

test("langInstruction: names the language and its script, keeps brands and numbers", () => {
  for (const code of L.LANG_CODES) {
    const s = L.langInstruction(code);
    if (code === "en") { assert.match(s, /Indian English/); continue; }
    assert.ok(s.includes(L.langInfo(code).ai), code);
    assert.match(s, /Brand names.*stay exactly/, code);
    assert.match(s, /Never answer in another language/, code);
  }
  assert.match(L.langInstruction("hi"), /Devanagari.*Hinglish.*Never Hindi in Roman/);
  assert.match(L.langInstruction("mr"), /Marathi \(Devanagari script\)/);
  assert.match(L.langInstruction("xx"), /Indian English/);   // unknown = English, never a broken prompt
});

test("the shop's setting: unset = auto (as before), a code pins every surface", () => {
  assert.equal(L.customerLangOf(null), "auto");
  assert.equal(L.customerLangOf({}), "auto");
  assert.equal(L.customerLangOf({ customerLang: "auto" }), "auto");
  assert.equal(L.customerLangOf({ customerLang: "nonsense" }), "auto");
  assert.equal(L.customerLangOf({ customerLang: "ta" }), "ta");
  assert.equal(L.pinnedLang({ customerLang: "ta" }), "ta"); assert.equal(L.pinnedLang({}), null);
  assert.equal(L.publicLangs({}).length, 12);
  assert.deepEqual(L.publicLangs({ customerLang: "gu" }), ["gu"]);
});

test("customerLang: the pin, else the customer's own, else the card's (Hindi unless English)", () => {
  assert.equal(L.customerLang({ card: { customerLang: "kn" }, leadLang: "ta", wrote: "விலை" }), "kn");
  assert.equal(L.customerLang({ card: {}, leadLang: "ta" }), "ta");
  assert.equal(L.customerLang({ card: {}, leadLang: "", wrote: "કિંમત?" }), "gu");
  assert.equal(L.customerLang({ card: {}, leadLang: "", wrote: "what is the price" }), "hi");   // Hindi for everyone, as the WhatsApp AI
  assert.equal(L.customerLang({ card: { language: "en" }, leadLang: "", wrote: "what is the price" }), "en");
  assert.equal(L.customerLang({ card: { language: "en" } }), "en");
  assert.equal(L.customerLang({ card: null }), "hi");
  assert.equal(L.customerLang({ card: { language: "hi" }, leadLang: "xx" }), "hi");
});
