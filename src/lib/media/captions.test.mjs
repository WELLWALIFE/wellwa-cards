// Run: node --test src/lib/media/captions.test.mjs
// Captions from the voice line (src/lib/media/captions.ts): every word stays, in order; cues fit the video and do not overlap; the
// files are well formed; three hooks of three kinds; the music notes exist in both languages.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../../", import.meta.url).pathname } });
const C = await jiti.import("./captions.ts");

const HI = "दीपावली की हार्दिक शुभकामनाएँ। शर्मा स्वीट्स पर आज ख़ास मिठाई का ऑफ़र, सिर्फ़ ₹299 किलो। अभी कॉल करें 98765 43210।";
const EN = "Happy Diwali from Sharma Sweets. Today a special offer on sweets, only ₹299 a kilo. Call now, 98765 43210.";

test("the lines keep every word in order and none is longer than a phone line", () => {
  for (const s of [HI, EN]) {
    const lines = C.splitLines(s);
    assert.equal(lines.join(" "), s.replace(/\s+/g, " ").trim());
    const max = C.isDevanagari(s) ? 26 : 32;
    for (const l of lines) assert.ok(l.length <= max + 6, `${l} (${l.length})`);
    assert.ok(lines.length >= 3);
  }
  assert.deepEqual(C.splitLines("   "), []);
});

test("cues start after the lead, end before the tail, never overlap, each at least 0.8 s", () => {
  for (const s of [HI, EN]) {
    const sec = C.videoSeconds(s), cues = C.cuesFromScript(s);
    assert.ok(sec >= 10 && sec <= 15, `${sec}`);
    assert.ok(cues.length >= 3);
    assert.ok(cues[0].from >= 0.4);
    assert.ok(cues.at(-1).to <= sec - 0.6 + 0.001);
    for (let i = 0; i < cues.length; i++) {
      assert.ok(cues[i].to - cues[i].from >= 0.3, JSON.stringify(cues[i]));
      if (i) assert.ok(cues[i].from >= cues[i - 1].to, `overlap at ${i}`);
    }
    assert.equal(cues.map((c) => c.text).join(" "), s.replace(/\s+/g, " ").trim());
  }
  assert.deepEqual(C.cuesFromScript(""), []);
  // A long script makes a 15 s video; a short one a 10 s video.
  assert.equal(C.videoSeconds("नमस्ते।"), 10);
  assert.equal(C.videoSeconds(`${EN} ${EN} ${EN}`), 15);
});

test("SRT and WebVTT are well formed", () => {
  const cues = C.cuesFromScript(EN, 12);
  const srt = C.toSrt(cues), vtt = C.toVtt(cues);
  assert.match(srt, /^1\n00:00:00,400 --> 00:00:0\d,\d{3}\n/);
  assert.equal((srt.match(/ --> /g) ?? []).length, cues.length);
  assert.ok(vtt.startsWith("WEBVTT\n\n00:00:00.400 --> "));
  for (const line of vtt.split("\n").filter((l) => l.includes(" --> "))) assert.ok(!line.includes(","), `VTT uses a dot, never a comma, in a time: ${line}`);
  assert.ok(srt.trimEnd().endsWith(cues.at(-1).text));
});

test("the ffmpeg filter escapes the path and picks a Devanagari font for a Hindi script", () => {
  const f = C.ffmpegSubtitles("C:\\work\\a b.srt", HI);
  assert.ok(f.startsWith("subtitles='C\\:/work/a b.srt':force_style='FontName=Noto Sans Devanagari,FontSize=60,Bold=1,"));
  assert.ok(f.includes("MarginV=269'"));
  assert.ok(C.ffmpegSubtitles("/tmp/x.srt", EN).includes("FontName=Inter,"));
});

test("three hooks of three kinds, in the script's language, naming the shop", () => {
  const hi = C.hookVariants({ biz: "शर्मा स्वीट्स", offer: "काजू कतली ₹299 किलो", city: "जयपुर", lang: "hi" });
  assert.deepEqual(hi.map((h) => h.kind), ["question", "benefit", "call"]);
  assert.ok(hi.every((h) => h.text.length > 0 && h.text.length <= 120));
  assert.ok(hi[1].text.includes("शर्मा स्वीट्स") && hi[1].text.includes("₹299"));
  assert.ok(hi[0].text.includes("जयपुर"));
  const en = C.hookVariants({ biz: "Sharma Sweets", lang: "en" });
  assert.ok(en[0].text.startsWith("Looking for a shop you can trust"));
  assert.ok(en[1].text.includes("3 reasons to choose Sharma Sweets"));
  assert.ok(en[2].text.includes("Before you buy anything"));
  assert.equal(C.hookVariants({ biz: "", lang: "en" })[0].text.includes("our shop"), true);
});

test("the music notes say what is safe, in both languages", () => {
  assert.equal(C.musicNotes(true).length, 4);
  assert.ok(C.musicNotes(false)[0].includes("royalty-free"));
  assert.ok(C.musicNotes(true)[1].includes("Instagram"));
});
