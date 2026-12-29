// Run: node --test bridge/audio-tags.test.mjs
// Audio tags for the ElevenLabs voices (owner, 29 Dec 2026) and the words-on-the-clock the voice engine returns.
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
import { stripTags, hasTags, keepTags, wordsFromAlignment, TAG_RE } from "./eleven.mjs";
import { headSilence } from "./explainer-beats.mjs";
const src = (f) => fs.readFileSync(new URL(f, import.meta.url), "utf8");

test("tags vanish from what subtitles and pictures see; words and punctuation stay", () => {
  assert.equal(stripTags('एक सच बताइए... <break time="0.7s" /> क्या आज [thoughtful] बिज़नेस चलाना आसान है?'), "एक सच बताइए... क्या आज बिज़नेस चलाना आसान है?");
  assert.equal(stripTags("नमस्ते [excited], दोस्तों"), "नमस्ते, दोस्तों");
  assert.equal(stripTags("[sighs] कोई tag नहीं [not a tag because 1]"), "कोई tag नहीं [not a tag because 1]");
  assert.ok(hasTags("x [serious] y")); assert.ok(!hasTags("plain words"));
});

test("the screen's palette and the engine's pattern agree", () => {
  const ts = src("../src/lib/reel-voices.ts");
  const tags = [...ts.matchAll(/tag: (?:'([^']+)'|"([^"]+)")/g)].map((m) => m[1] ?? m[2]);
  assert.ok(tags.length >= 8);
  for (const t of tags) { TAG_RE.lastIndex = 0; assert.ok(TAG_RE.test(t), t); assert.equal(stripTags(`a ${t} b`), "a b", t); }
  // src/lib/media/ad-pricing.ts carries the same pattern for the word count
  assert.ok(src("../src/lib/media/ad-pricing.ts").includes(String(TAG_RE).slice(1, -3)));
});

test("keepTags rewrites only the words between the tags and puts the tags back", async () => {
  const out = await keepTags("hello [thoughtful] world <break time=\"1.5s\" /> again", async (s) => s.toUpperCase());
  assert.equal(out, "HELLO [thoughtful] WORLD <break time=\"1.5s\" /> AGAIN");
  assert.equal(await keepTags("no tags here", async (s) => `<${s}>`), "<no tags here>");
  assert.equal(await keepTags("[excited] lead", async (s) => s + "!"), "[excited] lead!");
});

test("character alignment → words, tag pieces dropped, times kept", () => {
  const text = "एक सच [excited] <break time=\"0.7s\" /> है";
  const chars = [...text]; const s = chars.map((_, i) => i * 0.1), e = chars.map((_, i) => i * 0.1 + 0.1);
  const words = wordsFromAlignment({ characters: chars, character_start_times_seconds: s, character_end_times_seconds: e });
  assert.deepEqual(words.map((w) => w.text), ["एक", "सच", "है"]);
  assert.equal(words[0].start, 0); assert.ok(words[1].start > words[0].end - 0.001);
  assert.deepEqual(wordsFromAlignment(null), []);
});

test("headSilence measures the quiet head of a wav", () => {
  const rate = 24000, head = Math.round(rate * 0.5), body = rate;
  const pcm = Buffer.alloc((head + body) * 2);
  for (let i = head; i < head + body; i++) pcm.writeInt16LE(i % 2 ? 8000 : -8000, i * 2);
  const hdr = Buffer.alloc(44); hdr.write("RIFF", 0); hdr.write("WAVE", 8); hdr.write("fmt ", 12); hdr.write("data", 36); hdr.writeUInt32LE(pcm.length, 40);
  const f = new URL("./zz-head.tmp.wav", import.meta.url);
  fs.writeFileSync(f, Buffer.concat([hdr, pcm]));
  try { const t = headSilence(f.pathname.replace(/^\/([A-Za-z]):/, "$1:"), { rate }); assert.ok(Math.abs(t - 0.45) < 0.01, String(t)); }
  finally { fs.rmSync(f, { force: true }); }
});

// AUTO-TAG: the AI may only add tags. Run with the rest of this file.
import { acceptTagged, autoTag } from "./auto-tags.mjs";
test("auto-tag: same words + allowed tags is accepted; anything else is refused", () => {
  const o = "एक सच बताइए... आज आप अपना बिज़नेस चला रहे हैं? कभी वेबसाइट की टेंशन!";
  const good = "[thoughtful] एक सच बताइए... [short pause] आज आप अपना बिज़नेस चला रहे हैं? [sighs] कभी वेबसाइट की टेंशन!";
  assert.equal(acceptTagged(o, good), good);
  assert.equal(acceptTagged(o, good.replace("बिज़नेस", "व्यापार")), null);          // a word changed
  assert.equal(acceptTagged(o, good.replace("[sighs]", "[angry shouting]")), null);   // a tag we do not offer
  assert.equal(acceptTagged(o, o), null);                                              // no tag at all
  assert.equal(acceptTagged(o, good.replace("कभी", "[excited] कभी [warm] [happy] [serious]")), null);   // far too many
  assert.equal(acceptTagged(o, good + " (pause)"), null);
});
test("auto-tag: a bad answer or no key leaves the paragraph as typed", async () => {
  const o = "यह एक लंबा वाक्य है जो बीस अक्षरों से ज़्यादा है।";
  const reply = (text) => async () => ({ json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }) });
  assert.equal(await autoTag(o, { geminiKey: "" }), o);
  assert.equal(await autoTag(o, { geminiKey: "k", fetchFn: reply("[excited] कुछ और ही लिख दिया।") }), o);
  assert.equal(await autoTag(o, { geminiKey: "k", fetchFn: reply(`[warm] ${o}`) }), `[warm] ${o}`);
  assert.equal(await autoTag(o, { geminiKey: "k", fetchFn: async () => { throw new Error("down"); } }), o);
});

// 29 Dec 2026: .test() on the global pattern left lastIndex behind and the next matchAll skipped the first tags.
import { hasTags as has2, keepTags as keep2 } from "./eleven.mjs";
test("the tag pattern carries no state from one call to the next", async () => {
  const p = "[sighs] कभी वेबसाइट की टेंशन! [thoughtful] आखिर एक अकेला बिज़नेसमैन कितना कुछ संभाले?";
  for (let k = 0; k < 3; k++) {
    assert.ok(has2(p));
    const seen = [];
    const out = await keep2(p, async (s) => { seen.push(s); return s; });
    assert.equal(out, p);
    assert.ok(seen.every((s) => !/[A-Za-z\[\]]/.test(s)), seen.join(" | "));   // no tag ever reaches the rewrite
    assert.deepEqual(wordsFromAlignment({ characters: [...p], character_start_times_seconds: [...p].map((_, i) => i), character_end_times_seconds: [...p].map((_, i) => i + 1) }).map((w) => w.text).filter((w) => /\[/.test(w)), []);
  }
});
import { nativeLatinRuns } from "./tts-script.mjs";
test("a Devanagari line with a Roman word: only the Roman run is rewritten", async () => {
  const real = globalThis.fetch; const asked = [];
  globalThis.fetch = async (_u, o) => { const t = JSON.parse(o.body).contents[0].parts[0].text; asked.push(t.split("\n").pop()); return { json: async () => ({ candidates: [{ content: { parts: [{ text: "शुभोरा डॉट कॉम" }] } }] }) }; };
  try {
    const out = await nativeLatinRuns("चाहे रिटेल शॉप हो। अभी विज़िट करें shubhora.com, और स्मार्ट बनाइए!", "hi", "k");
    assert.equal(out, "चाहे रिटेल शॉप हो। अभी विज़िट करें शुभोरा डॉट कॉम, और स्मार्ट बनाइए!");
    assert.deepEqual(asked, ["shubhora.com"]);
  } finally { globalThis.fetch = real; }
});

import { firstJson } from "./shotlist.mjs";
import { splitSentences as cut, allocatePictures as alloc } from "./explainer-beats.mjs";
test("the first JSON object is read even when the model writes more after it", () => {
  assert.deepEqual(firstJson('ok {"orders":[{"n":1,"why":"a } in \\"text\\""}]} {"orders":[]} thanks'), { orders: [{ n: 1, why: 'a } in "text"' }] });
  assert.throws(() => firstJson("no json"));
});
test("a list sentence is cut for its pictures; a long paragraph gets a picture every ten seconds", () => {
  const s = "कभी वेबसाइट और एसईओ की टेंशन, कभी रोज़ के पोस्टर-रील और सोशल मीडिया हैंडलिंग, कभी कॉल और व्हाट्सऐप का जवाब, तो कभी बिलिंग, स्टॉक, प्रोडक्शन, जीएसटी और स्टाफ की भागदौड़!";
  const parts = cut(s);
  assert.ok(parts.length >= 2, String(parts.length));
  assert.equal(parts.join(" ").replace(/\s+/g, " "), s);
  assert.ok(alloc([28, 8], 36, {}).perParagraph[0] >= 3);
});
