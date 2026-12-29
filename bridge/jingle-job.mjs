// The brand jingle's sound (29 Dec 2026): two spoken lines (ElevenLabs reel voice, Gemini TTS as the spare) over one of the
// music beds in bridge/music, the music ducked under the voice, loudness levelled, 10–20 s, mp3.
//
// Two ways in:
//   * renderJingle()  — the app's route runs it directly where ffmpeg is on the machine (60 s cap);
//   * runJingleJob()  — a media_jobs row of kind "jingle" (status queued) for the media worker, when the route found no ffmpeg.
//     bridge/media-worker.mjs is another session's file: it must add the kind to its queue query and one dispatch line
//     (see the HANDOFF note). Until then such a row waits with stage "waiting for the worker".
// No sharp, no Baileys: node, ffmpeg and two HTTPS calls. Tested in jingle-job.test.mjs (ffmpeg and the voice are mocked).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { elevenPcm, elevenReady, isEleven, spareVoice } from "./eleven.mjs";

const run = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const MUSIC_DIR = path.join(__dirname, "music");
export const MAX_SEC = 20, MIN_SEC = 10;
const LEAD_SEC = 0.6, TAIL_SEC = 1.6, MUSIC_VOL = 0.32;

/* ---------------- ffmpeg ---------------- */
/** The ffmpeg on this machine: WA_FFMPEG, the server's own build, or one on the PATH; "" when there is none. Asked once. */
let found;
export async function findFfmpeg({ env = process.env, exists = fs.existsSync, probe = (f) => run(f, ["-version"], { timeout: 5000 }) } = {}) {
  if (found !== undefined) return found;
  for (const f of [env.WA_FFMPEG, "/opt/neuraledge/bin/ffmpeg", "/usr/bin/ffmpeg", "/usr/local/bin/ffmpeg", "ffmpeg"].filter(Boolean)) {
    if (f !== "ffmpeg" && !exists(f)) continue;
    try { await probe(f); found = f; return f; } catch { /* not here */ }
  }
  found = ""; return "";
}
export const _resetFfmpeg = () => { found = undefined; };

/** The ffmpeg argv: the voice first, the music looped under it and ducked (sidechain) when there is one, a fade at the end, the
 *  whole thing levelled to -14 LUFS and capped at MAX_SEC. Returns { args, total } — total is the jingle's length in seconds. */
export function jingleArgs({ voiceWav, voiceSec, musicFile = null, out }) {
  const total = Math.min(MAX_SEC, Math.max(MIN_SEC, voiceSec + LEAD_SEC + TAIL_SEC));
  const ms = Math.round(LEAD_SEC * 1000);
  const voice = `[0:a]aresample=44100,adelay=${ms}|${ms},apad=whole_dur=${total.toFixed(2)}`;
  const fc = musicFile
    ? `${voice},asplit=2[vo1][vo2];[1:a]aresample=44100,atrim=0:${total.toFixed(2)},volume=${MUSIC_VOL},afade=t=in:d=0.6,afade=t=out:st=${(total - 1.8).toFixed(2)}:d=1.8[bg];[bg][vo1]sidechaincompress=threshold=0.04:ratio=8:attack=25:release=450[bgd];[bgd][vo2]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11[aout]`
    : `${voice},afade=t=out:st=${(total - 0.8).toFixed(2)}:d=0.8,loudnorm=I=-14:TP=-1.5:LRA=11[aout]`;
  const args = ["-y", "-loglevel", "error", "-i", voiceWav];
  if (musicFile) args.push("-stream_loop", "-1", "-i", musicFile);
  args.push("-filter_complex", fc, "-map", "[aout]", "-t", total.toFixed(2), "-ar", "44100", "-ac", "2", "-c:a", "libmp3lame", "-b:a", "160k", "-id3v2_version", "3", out);
  return { args, total };
}

/** Path to a chosen music bed, or null (an unknown key is silence, never an error: the jingle is still made). */
export function musicPath(key, dir = MUSIC_DIR) {
  const k = String(key ?? "").trim();
  if (!k || !/^[a-z0-9-]+$/i.test(k)) return null;
  const f = path.join(dir, `${k}.mp3`);
  return fs.existsSync(f) ? f : null;
}

/* ---------------- the voice ---------------- */
export function wavHeader(len, sr = 24000) {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + len, 4); h.write("WAVEfmt ", 8);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(sr, 24); h.writeUInt32LE(sr * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write("data", 36); h.writeUInt32LE(len, 40);
  return h;
}
/** Gemini's prebuilt voices for the keys the jingle screen offers (same names as VOICES in media-worker.mjs). */
const GEMINI_VOICES = { warm: "Charon", clear: "Puck", deep: "Orus", calm: "Kore", warmf: "Sulafat", mature: "Gacrux", lively: "Laomedeia" };
const LANG_NAME = { hi: "Hindi", hinglish: "Hindi", mr: "Marathi", gu: "Gujarati", pa: "Punjabi", bn: "Bengali", ta: "Tamil", te: "Telugu", kn: "Kannada", ml: "Malayalam", en: "Indian English" };
/** Two lines → 24 kHz 16-bit mono PCM from Gemini TTS, read like a jingle. */
export async function geminiPcm(text, voice, lang, { apiKey, fetchFn = fetch, model = process.env.TTS_MODEL || "gemini-2.5-flash-preview-tts" } = {}) {
  if (!apiKey) throw new Error("no Gemini key");
  const name = GEMINI_VOICES[voice] || GEMINI_VOICES[spareVoice(voice)] || "Charon";
  const style = `Sing-song, bright radio-jingle delivery in ${LANG_NAME[lang] || "Hindi"}, like a jingle singer: warm, rhythmic, a smile in the voice, a small lift on the last word. Do not add any words of your own: `;
  const r = await fetchFn(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST", headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
    body: JSON.stringify({ contents: [{ parts: [{ text: style + text }] }], generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: name } } } } }),
    signal: AbortSignal.timeout(60_000),
  });
  const d = await r.json().catch(() => ({}));
  const b64 = d?.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!b64) throw new Error(`Gemini TTS: ${d?.error ? JSON.stringify(d.error).slice(0, 140) : d?.candidates?.[0]?.finishReason || "no audio"}`);
  return Buffer.from(b64, "base64");
}
/** The two lines as PCM: ElevenLabs for an "el-" voice with a key, Gemini for the rest and whenever ElevenLabs cannot answer. */
export async function speak(text, voice, lang, { geminiKey, eleven = elevenPcm, gemini = geminiPcm, elevenOn = elevenReady() } = {}) {
  if (isEleven(voice) && elevenOn) {
    try { return { pcm: await eleven(text, voice, lang), by: "eleven" }; }
    catch (e) { console.error("[jingle] ElevenLabs failed, Gemini speaks:", e?.message ?? e); }
  }
  return { pcm: await gemini(text, isEleven(voice) ? spareVoice(voice) : voice, lang, { apiKey: geminiKey }), by: "gemini" };
}

/* ---------------- the whole jingle ---------------- */
/** Two lines + a voice + a music key → an mp3 file. deps: { ffmpeg (path), geminiKey, speak?, exec?, musicDir?, tmp? }.
 *  Returns { file, seconds, by }. Throws with a plain message when the voice or ffmpeg fails; the caller refunds. */
export async function renderJingle({ lines, voice = "el-anika", lang = "hi", music = "" }, deps) {
  const ffmpeg = deps.ffmpeg; if (!ffmpeg) throw new Error("no ffmpeg");
  const dir = fs.mkdtempSync(path.join(deps.tmp || os.tmpdir(), "jingle-"));
  const text = lines.join("\n");
  const { pcm, by } = await (deps.speak || speak)(text, voice, lang, { geminiKey: deps.geminiKey });
  const voiceSec = pcm.length / (24000 * 2);
  if (voiceSec < 1) throw new Error("the voice came back empty");
  const voiceWav = path.join(dir, "voice.wav"); fs.writeFileSync(voiceWav, Buffer.concat([wavHeader(pcm.length), pcm]));
  const out = path.join(dir, "jingle.mp3");
  const { args, total } = jingleArgs({ voiceWav, voiceSec, musicFile: musicPath(music, deps.musicDir), out });
  await (deps.exec || ((f, a) => run(f, a, { timeout: 60_000, maxBuffer: 1 << 20 })))(ffmpeg, args);
  if (!fs.existsSync(out) || fs.statSync(out).size < 2000) throw new Error("ffmpeg made no sound");
  return { file: out, seconds: Math.round(total), by, dir };
}

/* ---------------- as a worker job ---------------- */
/** One queued media_jobs row of kind "jingle" → rendered, uploaded to the media bucket, the row done (or failed + refunded).
 *  H = { SUPA_URL, SUPA_KEY, ffmpeg, geminiKey, fetchFn?, render? (tests) }. Wire in media-worker.mjs: `else if (j.kind === "jingle") await runJob(j, () => runJingleJob(j, { SUPA_URL, SUPA_KEY, ffmpeg: FFMPEG, geminiKey: GEMINI }));` */
export async function runJingleJob(job, H) {
  const fetchFn = H.fetchFn || fetch;
  const sb = (p, init = {}) => fetchFn(`${H.SUPA_URL}${p}`, { ...init, headers: { apikey: H.SUPA_KEY, Authorization: `Bearer ${H.SUPA_KEY}`, "Content-Type": "application/json", ...(init.headers || {}) }, signal: AbortSignal.timeout(30_000) });
  const inp = job.input ?? {};
  const patch = (body) => sb(`/rest/v1/media_jobs?id=eq.${job.id}&status=eq.running`, { method: "PATCH", body: JSON.stringify({ ...body, updated_at: new Date().toISOString() }) });
  try {
    await patch({ stage: "voice", progress: { text: "Voice is being recorded" } });
    const r = await (H.render || renderJingle)({ lines: Array.isArray(inp.lines) ? inp.lines : String(inp.text ?? "").split("\n"), voice: inp.voice, lang: inp.lang, music: inp.music }, { ffmpeg: H.ffmpeg, geminiKey: H.geminiKey });
    const key = `poster/${job.owner_id}/jingle-${job.id}.mp3`;
    const up = await sb(`/storage/v1/object/media/${key}`, { method: "POST", headers: { "Content-Type": "audio/mpeg", "x-upsert": "true", "Cache-Control": "max-age=31536000" }, body: fs.readFileSync(r.file) });
    if (!up.ok) throw new Error(`upload failed: ${up.status}`);
    try { fs.rmSync(r.dir, { recursive: true, force: true }); } catch { /* temp */ }
    const url = `${H.SUPA_URL}/storage/v1/object/public/media/${key}`;
    await patch({ status: "done", stage: "done", progress: { text: "Done" }, output_url: url, input: { ...inp, seconds: r.seconds, by: r.by } });
    return url;
  } catch (e) {
    const msg = (e instanceof Error ? e.message : String(e)).slice(0, 300);
    console.error(`[jingle] ${job.id} FAILED:`, msg);
    const p = await sb(`/rest/v1/media_jobs?id=eq.${job.id}&status=eq.running`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ status: "failed", error: msg, updated_at: new Date().toISOString() }) });
    // Refund only the row we moved to failed ourselves (a cancel from the app has already refunded it).
    const rows = p.ok ? await p.json().catch(() => []) : [];
    if (rows.length && job.cost > 0) await sb(`/rest/v1/rpc/grant_credits`, { method: "POST", body: JSON.stringify({ p_user: job.owner_id, p_amount: job.cost, p_reason: "jingle-refund", p_ref: job.id }) }).catch(() => null);
    throw e;
  }
}
