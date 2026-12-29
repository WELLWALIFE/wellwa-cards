// ElevenLabs for the reel's voices (owner, 25 Dec 2026). A voice key "el-…" is read here; when ElevenLabs cannot answer,
// the caller falls back to the Gemini voice named in `spare`, so a reel never fails because of the voice.
// The key: ELEVENLABS_API_KEY from the process, .env.local or .env (the ElevenLabs CLI wrote .env).
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";

/** Keep the keys in step with src/lib/reel-voices.ts (bridge/eleven.test.mjs checks it). */
export const EL_VOICES = {
  "el-anika": { id: "RABOvaPec1ymXz02oDQi", spare: "warmf" },
  "el-raju": { id: "zT03pEAEi0VHKciJODfn", spare: "warm" },
  "el-riya": { id: "mActWQg9kibLro6Z2ouY", spare: "mature" },
  "el-viraj": { id: "iWNf11sz1GrUE4ppxTOL", spare: "clear" },
  "el-monika": { id: "1qEiC6qsybMkmnNdVMbK", spare: "calm" },
  "el-ranga": { id: "d0grukerEzs069eKIauC", spare: "deep" },
};
export const isEleven = (voice) => Object.hasOwn(EL_VOICES, String(voice));

/** AUDIO TAGS (owner, 29 Dec 2026: "कहाँ रुकना है, कहाँ thoughtful, कहाँ emotional"). The owner types them into the
 *  script; ElevenLabs reads them as direction, never aloud. Everything else (subtitles, pictures, word count) must
 *  see the text WITHOUT them — stripTags(). Gemini voices get the stripped text. Kept in step with
 *  src/lib/reel-voices.ts AUDIO_TAGS (bridge/eleven.test.mjs checks it). */
export const TAG_RE = /\[(?:[a-z][a-z \-]{1,28})\]|<break\s+time="[0-9.]+s"\s*\/>/gi;
// TAG_RE is global, so .test() leaves lastIndex behind and the next matchAll() starts in the middle of the text.
// That lost the first tags of a paragraph on 29 Dec 2026: "[thoughtful]" went into the Devanagari rewrite as an
// English word and the voice read the rewrite's own instructions aloud. Every use below takes a FRESH pattern.
export const tagRe = () => new RegExp(TAG_RE.source, "gi");
export const stripTags = (text) => String(text ?? "").replace(tagRe(), " ").replace(/[ \t]{2,}/g, " ").replace(/ +([,.!?।])/g, "$1").trim();
export const hasTags = (text) => new RegExp(TAG_RE.source, "i").test(String(text ?? ""));
/** Runs `fn` (an async text → text rewrite, e.g. into Devanagari) on the words BETWEEN the tags and puts the tags back
 *  where they were, so a rewrite never sees "[thoughtful]" and turns it into spoken syllables. */
export async function keepTags(text, fn) {
  const s = String(text ?? "");
  const out = []; let last = 0;
  for (const m of s.matchAll(tagRe())) {
    const plain = s.slice(last, m.index);
    if (plain.trim()) out.push(await fn(plain.trim())); else if (plain) out.push("");
    out.push(m[0]); last = m.index + m[0].length;
  }
  const tail = s.slice(last);
  if (tail.trim()) out.push(await fn(tail.trim()));
  return out.filter((x) => x !== "").join(" ").replace(/\s{2,}/g, " ").trim();
}

/** The alignment ElevenLabs returns (one entry per character) → words on the clock, tags and their pieces left out. */
export function wordsFromAlignment(al) {
  const chars = al?.characters, s0 = al?.character_start_times_seconds, e0 = al?.character_end_times_seconds;
  if (!Array.isArray(chars) || !Array.isArray(s0) || !Array.isArray(e0)) return [];
  // Characters inside a tag ("[thoughtful]", "<break time=…/>") are direction, not speech: marked and skipped.
  const text = chars.map((c) => String(c ?? "")).join("");
  const skip = new Uint8Array(chars.length);
  const pos = []; let p = 0; for (const c of chars) { pos.push(p); p += String(c ?? "").length; }
  for (const m of text.matchAll(tagRe())) for (let i = 0; i < chars.length; i++) if (pos[i] >= m.index && pos[i] < m.index + m[0].length) skip[i] = 1;
  const words = []; let cur = null;
  const flush = () => { if (cur && cur.text) words.push(cur); cur = null; };
  for (let i = 0; i < chars.length; i++) {
    const c = String(chars[i] ?? "");
    if (/\s/.test(c) || skip[i]) { flush(); continue; }
    if (!cur) cur = { text: "", start: Number(s0[i]), end: Number(e0[i]) };
    cur.text += c; cur.end = Number(e0[i]);
  }
  flush();
  return words.filter((w) => Number.isFinite(w.start) && Number.isFinite(w.end) && w.end >= w.start);
}
export const spareVoice = (voice) => EL_VOICES[voice]?.spare ?? "warm";

let key;
function elevenKey() {
  if (key !== undefined) return key;
  key = process.env.ELEVENLABS_API_KEY || "";
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
  for (const f of [".env.local", ".env"]) {
    if (key) break;
    try { key = fs.readFileSync(path.join(root, f), "utf8").match(/^\s*ELEVENLABS_API_KEY\s*=\s*"?([^"\r\n]+)/m)?.[1]?.trim() || ""; } catch { /* no such file */ }
  }
  return key;
}
export const elevenReady = () => !!elevenKey();

const LANG = { hi: "hi", hinglish: "hi", mr: "mr", gu: "gu", pa: "pa", bn: "bn", ta: "ta", te: "te", kn: "kn", ml: "ml", en: "en" };
/** One spoken line → 24 kHz 16-bit mono PCM (what Gemini gives). Tried again once when ElevenLabs is busy. */
/** withWords: true → { pcm, words } from the with-timestamps endpoint (every spoken word on the clock, free with the
 *  voice — the long video cuts its subtitles from it, so no second service has to listen to the recording). */
export async function elevenPcm(text, voice, lang, { fetchFn = fetch, apiKey = elevenKey(), model = process.env.ELEVEN_REEL_MODEL || "eleven_v4", wait = 2500, withWords = false, stability = 0.5 } = {}) {
  if (!apiKey) throw new Error("no ElevenLabs key");
  for (let t = 0; ; t++) {
    const r = await fetchFn(`https://api.elevenlabs.io/v1/text-to-speech/${EL_VOICES[voice].id}${withWords ? "/with-timestamps" : ""}?output_format=pcm_24000`, {
      method: "POST", headers: { "xi-api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({ text, model_id: model, ...(LANG[lang] ? { language_code: LANG[lang] } : {}), voice_settings: { stability, similarity_boost: 0.8 } }),
      signal: AbortSignal.timeout(60_000),
    });
    if (r.ok) {
      if (withWords) {
        const j = await r.json().catch(() => ({}));
        const pcm = Buffer.from(String(j.audio_base64 || ""), "base64");
        if (pcm.length < 12000) throw new Error("ElevenLabs returned no audio");
        return { pcm, words: wordsFromAlignment(j.alignment) };
      }
      const pcm = Buffer.from(await r.arrayBuffer());
      if (pcm.length < 12000) throw new Error("ElevenLabs returned no audio");
      return pcm;
    }
    const why = `ElevenLabs ${r.status}: ${(await r.text().catch(() => "")).slice(0, 160)}`;
    if (t >= 1 || !(r.status === 429 || r.status >= 500)) throw new Error(why);
    await new Promise((res) => setTimeout(res, wait));
  }
}
