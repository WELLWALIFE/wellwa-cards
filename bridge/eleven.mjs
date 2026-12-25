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
export async function elevenPcm(text, voice, lang, { fetchFn = fetch, apiKey = elevenKey(), model = process.env.ELEVEN_REEL_MODEL || "eleven_v4", wait = 2500 } = {}) {
  if (!apiKey) throw new Error("no ElevenLabs key");
  for (let t = 0; ; t++) {
    const r = await fetchFn(`https://api.elevenlabs.io/v1/text-to-speech/${EL_VOICES[voice].id}?output_format=pcm_24000`, {
      method: "POST", headers: { "xi-api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({ text, model_id: model, ...(LANG[lang] ? { language_code: LANG[lang] } : {}), voice_settings: { stability: 0.5, similarity_boost: 0.8 } }),
      signal: AbortSignal.timeout(60_000),
    });
    if (r.ok) {
      const pcm = Buffer.from(await r.arrayBuffer());
      if (pcm.length < 12000) throw new Error("ElevenLabs returned no audio");
      return pcm;
    }
    const why = `ElevenLabs ${r.status}: ${(await r.text().catch(() => "")).slice(0, 160)}`;
    if (t >= 1 || !(r.status === 429 || r.status >= 500)) throw new Error(why);
    await new Promise((res) => setTimeout(res, wait));
  }
}
