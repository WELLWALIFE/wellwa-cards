// The brand jingle (the comparison row "WhatsApp sticker और jingle", 29 Dec 2026): two lines about the shop, spoken by a reel voice
// over one of the music beds, 10–20 seconds, an mp3 — the sound of the shop's reels and a ringtone / caller tune.
// This file is pure: the price, the shape of the words, the AI's brief and the fallback. The sound itself is made in
// bridge/jingle-job.mjs (ffmpeg); the money and the saving in lib/jingle-server.ts. Tested in jingle.test.mjs.

/** A paid step. One voice call (ElevenLabs, ~₹1.5 for two lines) and ffmpeg on our own machine: no AI picture, no AI video. The
 *  cheapest reel (basic, 15 s with voice and cards) is 25 credits; a jingle is sound only, so less than any reel — and the price
 *  is said before the owner taps. */
export const JINGLE_CREDITS = 10;
export const JINGLE_MAX_SEC = 20, JINGLE_MIN_SEC = 10;
export const LINE_MAX = 70, LINES = 2;
/** The voices offered: the reel's ElevenLabs voices (samples at /voices/<key>.mp3) and, as the spare that always works, Gemini's. */
export const JINGLE_VOICES: { key: string; hi: string; en: string }[] = [
  { key: "el-anika", hi: "अनिका · महिला · मीठी", en: "Anika · woman · warm" },
  { key: "el-viraj", hi: "विराज · पुरुष · जोशीला", en: "Viraj · man · lively" },
  { key: "el-riya", hi: "रिया · महिला · साफ़", en: "Riya · woman · clear" },
  { key: "el-raju", hi: "राजू · पुरुष · अपनापन", en: "Raju · man · friendly" },
  { key: "el-ranga", hi: "रंगा · पुरुष · भारी", en: "Ranga · man · deep" },
  { key: "lively", hi: "Google · महिला · जोशीली", en: "Google · woman · lively" },
  { key: "warm", hi: "Google · पुरुष · गर्मजोशी", en: "Google · man · warm" },
];
export const JINGLE_VOICE_KEYS = JINGLE_VOICES.map((v) => v.key);
/** The music key as the reel sends it (bridge/music/<key>.mp3); "" = voice alone. */
export const MUSIC_KEY = /^[a-z0-9-]{0,40}$/i;

/** The two lines as typed, cleaned: exactly two, each short enough to be sung in a breath; null when they are not usable. */
export function cleanJingleText(raw: unknown): string[] | null {
  const list = (Array.isArray(raw) ? raw : String(raw ?? "").split(/\r?\n/)).map((s) => String(s ?? "").replace(/\s+/g, " ").trim()).filter(Boolean);
  if (list.length < 1) return null;
  const lines = (list.length === 1 ? splitOne(list[0]) : list.slice(0, LINES)).map((s) => s.slice(0, LINE_MAX).trim()).filter(Boolean);
  if (lines.length !== LINES || lines.join(" ").length < 8) return null;
  return lines;
}
/** One typed sentence → two lines at the comma, the dash or the middle word. */
function splitOne(s: string): string[] {
  const at = s.search(/[,|—–-]|।/); if (at > 3 && at < s.length - 3) return [s.slice(0, at).trim(), s.slice(at + 1).trim()];
  const w = s.split(" "); if (w.length < 2) return [s];
  const mid = Math.ceil(w.length / 2); return [w.slice(0, mid).join(" "), w.slice(mid).join(" ")];
}

/** What the AI is asked for: a two-line jingle in the shop's language, with the shop's name in it. A JSON array of two strings. */
export function jinglePrompt(o: { name: string; category: string; city: string; lang: string; tagline?: string; usps?: string[] }): string {
  const lang = o.lang === "en" ? "English" : "simple Hindi (Devanagari; the English words shops use are fine)";
  return `Write a two-line radio jingle for "${o.name}" (${o.category || "a local business"}${o.city ? `, ${o.city}` : ""})${o.tagline ? `; their tagline: "${o.tagline}"` : ""}${o.usps?.length ? `; what they are known for: ${o.usps.slice(0, 3).join(", ")}` : ""}. Line 1 says what they do and the name; line 2 is a catchy, rhyming call to come or call. Language: ${lang}. Rules: at most ${LINE_MAX} characters a line, spoken in 10 seconds, warm and sing-song, no prices, no medical or income claims, no emoji. Answer with a JSON array of exactly 2 strings.`;
}
/** The AI's answer → two lines, or null. */
export function parseJingle(text: string): string[] | null {
  const m = text.match(/\[[\s\S]*\]/);
  if (!m) return null;
  try { return cleanJingleText(JSON.parse(m[0])); } catch { return null; }
}
/** Two lines when the AI is not asked or does not answer. */
export function fallbackJingle(o: { name: string; category: string; city: string; lang: string }): string[] {
  const name = o.name.trim() || (o.lang === "en" ? "Our shop" : "हमारी दुकान");
  const what = o.category.trim();
  return o.lang === "en"
    ? [`${name}${what ? ` — ${what} you can trust` : " — a name you can trust"}`, `${o.city ? `${o.city}'s own. ` : ""}Come today, or call us now!`]
    : [`${name}${what ? ` — ${what} में भरोसे का नाम` : " — भरोसे का नाम"}`, `${o.city ? `${o.city} की अपनी पहचान, ` : ""}आज ही आइए, या call कीजिए!`];
}

/** Where a finished jingle is kept in the media bucket (the library and the reel find it by this prefix). */
export const JINGLE_PREFIX = "jingle-";
export const jingleKey = (ownerId: string, id: string) => `poster/${ownerId}/${JINGLE_PREFIX}${id}.mp3`;
/** The reel's music key that means "my jingle" (lib/media/music.ts has no file of that name; the job carries the jingle's URL instead). */
export const JINGLE_MUSIC_KEY = "jingle";
