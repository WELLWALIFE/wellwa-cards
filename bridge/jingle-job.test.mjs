// Run: node --test bridge/jingle-job.test.mjs   (ffmpeg and both voices are mocked; nothing is paid, nothing leaves this machine)
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { jingleArgs, musicPath, findFfmpeg, _resetFfmpeg, renderJingle, speak, geminiPcm, runJingleJob, wavHeader, MAX_SEC, MIN_SEC } from "./jingle-job.mjs";

test("the ffmpeg command: voice first, music looped and ducked under it, one output, capped at 20 s and never under 10", () => {
  const { args, total } = jingleArgs({ voiceWav: "/t/voice.wav", voiceSec: 7.5, musicFile: "/m/calm-ambient.mp3", out: "/t/out.mp3" });
  assert.equal(total, 9.7 < MIN_SEC ? MIN_SEC : 9.7); // 7.5 + lead 0.6 + tail 1.6 = 9.7 → lifted to 10
  assert.deepEqual(args.slice(0, 5), ["-y", "-loglevel", "error", "-i", "/t/voice.wav"]);
  assert.ok(args.includes("-stream_loop") && args[args.indexOf("-stream_loop") + 2] === "-i" && args.includes("/m/calm-ambient.mp3"));
  const fc = args[args.indexOf("-filter_complex") + 1];
  assert.match(fc, /\[0:a\].*adelay=600\|600/); assert.match(fc, /\[1:a\].*atrim=0:10\.00.*volume=0\.32/); assert.match(fc, /sidechaincompress/); assert.match(fc, /amix=inputs=2:duration=first/); assert.match(fc, /loudnorm=I=-14/); assert.match(fc, /\[aout\]$/);
  assert.equal(args[args.indexOf("-map") + 1], "[aout]"); assert.equal(args[args.indexOf("-t") + 1], "10.00"); assert.equal(args[args.length - 1], "/t/out.mp3"); assert.ok(args.includes("libmp3lame"));
  const solo = jingleArgs({ voiceWav: "v.wav", voiceSec: 30, out: "o.mp3" });
  assert.equal(solo.total, MAX_SEC); assert.ok(!solo.args.includes("-stream_loop")); assert.doesNotMatch(solo.args[solo.args.indexOf("-filter_complex") + 1], /sidechain|\[1:a\]/);
  assert.equal(solo.args.filter((a) => a === "-i").length, 1);
});

test("a music key is a file in the music folder or nothing; a path is never built from a bad key", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jm-")); fs.writeFileSync(path.join(dir, "calm.mp3"), "x");
  assert.equal(musicPath("calm", dir), path.join(dir, "calm.mp3")); assert.equal(musicPath("festive", dir), null); assert.equal(musicPath("", dir), null); assert.equal(musicPath("../etc", dir), null); assert.equal(musicPath("jingle", dir), null);
});

test("ffmpeg is looked for in the known places, then the PATH; none → ''", async () => {
  _resetFfmpeg();
  assert.equal(await findFfmpeg({ env: { WA_FFMPEG: "/my/ffmpeg" }, exists: (f) => f === "/my/ffmpeg", probe: async (f) => { if (f !== "/my/ffmpeg") throw new Error("no"); } }), "/my/ffmpeg");
  _resetFfmpeg();
  assert.equal(await findFfmpeg({ env: {}, exists: () => false, probe: async () => { throw new Error("no"); } }), "");
  _resetFfmpeg();
  assert.equal(await findFfmpeg({ env: {}, exists: () => false, probe: async (f) => { if (f !== "ffmpeg") throw new Error("no"); } }), "ffmpeg");
  _resetFfmpeg();
});

const pcm = (sec) => Buffer.alloc(Math.round(sec * 24000 * 2), 1);
test("the voice: ElevenLabs for an el- voice, Gemini when ElevenLabs fails or for a Google voice", async () => {
  const el = async () => pcm(5), gem = async (t, v) => { gem.voice = v; return pcm(3); };
  assert.equal((await speak("x", "el-anika", "hi", { eleven: el, gemini: gem, elevenOn: true })).by, "eleven");
  assert.equal((await speak("x", "el-anika", "hi", { eleven: el, gemini: gem, elevenOn: false })).by, "gemini"); assert.equal(gem.voice, "warmf", "the spare Gemini voice of Anika");
  assert.equal((await speak("x", "el-raju", "hi", { eleven: async () => { throw new Error("429"); }, gemini: gem, elevenOn: true })).by, "gemini"); assert.equal(gem.voice, "warm");
  assert.equal((await speak("x", "lively", "hi", { eleven: el, gemini: gem, elevenOn: true })).by, "gemini"); assert.equal(gem.voice, "lively");
  const sent = []; const fetchFn = async (u, o) => { sent.push([u, JSON.parse(o.body)]); return { json: async () => ({ candidates: [{ content: { parts: [{ inlineData: { data: Buffer.from("abcd").toString("base64") } }] } }] }) }; };
  assert.equal((await geminiPcm("नमस्ते", "lively", "hi", { apiKey: "k", fetchFn })).toString(), "abcd");
  assert.equal(sent[0][1].generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, "Laomedeia"); assert.match(sent[0][1].contents[0].parts[0].text, /jingle.*Hindi.*नमस्ते/s);
  await assert.rejects(geminiPcm("x", "warm", "hi", { apiKey: "k", fetchFn: async () => ({ json: async () => ({ error: { message: "quota" } }) }) }), /Gemini TTS: .*quota/);
  await assert.rejects(geminiPcm("x", "warm", "hi", { apiKey: "" }), /no Gemini key/);
});

test("renderJingle writes a real WAV for ffmpeg, runs the built command once, and refuses an empty voice or no ffmpeg", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "jr-")); const musicDir = fs.mkdtempSync(path.join(os.tmpdir(), "jmd-")); fs.writeFileSync(path.join(musicDir, "calm-ambient.mp3"), "m");
  const ran = []; const exec = async (f, a) => { ran.push([f, a]); fs.writeFileSync(a[a.length - 1], Buffer.alloc(3000)); };
  const r = await renderJingle({ lines: ["a", "b"], voice: "el-anika", lang: "hi", music: "calm-ambient" }, { ffmpeg: "/f/ffmpeg", speak: async () => ({ pcm: pcm(6), by: "eleven" }), exec, musicDir, tmp });
  assert.equal(ran.length, 1); assert.equal(ran[0][0], "/f/ffmpeg"); assert.equal(r.seconds, 10); assert.equal(r.by, "eleven"); assert.ok(fs.existsSync(r.file));
  const wav = fs.readFileSync(ran[0][1][4]); assert.equal(wav.subarray(0, 4).toString(), "RIFF"); assert.equal(wav.readUInt32LE(24), 24000); assert.equal(wav.length, 44 + pcm(6).length);
  assert.ok(ran[0][1].includes(path.join(musicDir, "calm-ambient.mp3")));
  await assert.rejects(renderJingle({ lines: ["a", "b"] }, { ffmpeg: "", speak: async () => ({ pcm: pcm(6) }) }), /no ffmpeg/);
  await assert.rejects(renderJingle({ lines: ["a", "b"] }, { ffmpeg: "/f", speak: async () => ({ pcm: Buffer.alloc(100), by: "x" }), exec, tmp }), /empty/);
  await assert.rejects(renderJingle({ lines: ["a", "b"] }, { ffmpeg: "/f", speak: async () => ({ pcm: pcm(4), by: "x" }), exec: async () => {}, tmp }), /no sound/);
  assert.equal(wavHeader(10).length, 44);
});

test("as a worker job: the row goes running→done with the uploaded address; a failure flips it to failed and refunds once", async () => {
  const calls = [];
  const fetchFn = async (u, o = {}) => { calls.push([u.replace(/^https:\/\/s/, ""), o.method, o.body ? (typeof o.body === "string" ? JSON.parse(o.body) : "bytes") : null]); return { ok: true, status: 200, json: async () => [{ id: "j1" }] }; };
  const job = { id: "j1", owner_id: "u1", cost: 10, input: { lines: ["a", "b"], voice: "el-anika", lang: "hi", music: "" } };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jw-")); const file = path.join(dir, "jingle.mp3"); fs.writeFileSync(file, Buffer.alloc(3000));
  const url = await runJingleJob(job, { SUPA_URL: "https://s", SUPA_KEY: "k", ffmpeg: "/f", geminiKey: "", fetchFn, render: async () => ({ file, seconds: 12, by: "eleven", dir }) });
  assert.equal(url, "https://s/storage/v1/object/public/media/poster/u1/jingle-j1.mp3");
  const up = calls.find((c) => /storage\/v1\/object\/media\/poster\/u1\/jingle-j1\.mp3/.test(c[0])); assert.ok(up && up[1] === "POST");
  const done = calls.find((c) => c[1] === "PATCH" && c[2].status === "done"); assert.equal(done[2].output_url, url); assert.equal(done[2].input.seconds, 12);
  assert.equal(calls.filter((c) => /grant_credits/.test(c[0])).length, 0, "nothing refunded on success");
  calls.length = 0;
  await assert.rejects(runJingleJob(job, { SUPA_URL: "https://s", SUPA_KEY: "k", ffmpeg: "", geminiKey: "", fetchFn }), /no ffmpeg/);
  const patches = calls.filter((c) => c[1] === "PATCH"); assert.ok(patches[0][2].stage === "voice"); const failed = patches.find((c) => c[2].status === "failed"); assert.ok(failed); assert.match(failed[2].error, /no ffmpeg/);
  const refunds = calls.filter((c) => /grant_credits/.test(c[0])); assert.equal(refunds.length, 1); assert.deepEqual(refunds[0][2], { p_user: "u1", p_amount: 10, p_reason: "jingle-refund", p_ref: "j1" });
  // the PATCH to failed matched no row (the app cancelled it first) → no refund
  const quiet = []; const fetchNone = async (u, o = {}) => { quiet.push([u, o.method]); return { ok: true, status: 200, json: async () => [] }; };
  await assert.rejects(runJingleJob(job, { SUPA_URL: "https://s", SUPA_KEY: "k", ffmpeg: "", fetchFn: fetchNone }));
  assert.equal(quiet.filter((c) => /grant_credits/.test(c[0])).length, 0);
});
