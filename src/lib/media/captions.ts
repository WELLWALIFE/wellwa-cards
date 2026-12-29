// Captions for a status video or reel (29 Dec 2026, "Reel और video": Canva/CapCut's best, auto-captions). The voice line the owner
// approved (posters.voice_text) is cut into short cues and timed across the video by the words, so the same words that are spoken stand
// on the picture — in Hindi, Hinglish or English, as the script is. Pure: this file writes SRT / WebVTT and the ffmpeg filter that burns
// them in; the drawing itself is the media worker's (bridge/poster-video.mjs, another session's file), which may take `ffmpegSubtitles`
// when it is ready. Also here: three hook lines to try for one reel, and what is safe to play as music. Tested in captions.test.mjs.
// Isomorphic: no 'use client', no 'server-only'.

export type Cue = { /** seconds */ from: number; to: number; text: string };

const DEVANAGARI = /[\u0900-\u097F]/;
/** How many characters stand well on one line of a phone-wide video: Devanagari letters are wider. */
const LINE = { deva: 26, latin: 32 };
/** A speaking pace for timing: words a second, Hindi TTS a little slower than English. */
const PACE = { deva: 2.2, latin: 2.6 };
/** The status video is 10–15 s: the voice and two seconds of air (bridge/poster-video.mjs renderStatusVideo). */
export const VIDEO_MIN_S = 10, VIDEO_MAX_S = 15;

const words = (s: string) => s.split(/\s+/).filter(Boolean);
export const isDevanagari = (s: string) => DEVANAGARI.test(s);

/** How long the voice takes to say it, roughly: the words at the pace of the script, never under a second for a word or two. */
export function speechSeconds(script: string): number {
  const n = words(script).length; if (!n) return 0;
  return Math.max(1, n / (isDevanagari(script) ? PACE.deva : PACE.latin) + (script.match(/[।.!?,]/g)?.length ?? 0) * 0.25);
}
/** The video's length for this script, as the worker chooses it: the voice plus two seconds, between 10 and 15. */
export const videoSeconds = (script: string) => Math.min(VIDEO_MAX_S, Math.max(VIDEO_MIN_S, Math.ceil(speechSeconds(script) + 2)));

/** The script in pieces that each fit one line: sentences first, then at commas, then by words. Nothing is dropped or reordered. */
export function splitLines(script: string): string[] {
  const clean = script.replace(/\s+/g, " ").trim(); if (!clean) return [];
  const max = isDevanagari(clean) ? LINE.deva : LINE.latin;
  const out: string[] = [];
  const sentences = clean.split(/(?<=[।.!?])\s+/).filter(Boolean);
  for (const s of sentences) {
    const parts = s.length > max ? s.split(/(?<=,)\s+/) : [s];
    for (const p of parts) {
      if (p.length <= max) { out.push(p); continue; }
      let line = "";
      for (const w of words(p)) {
        if (line && `${line} ${w}`.length > max) { out.push(line); line = w; } else line = line ? `${line} ${w}` : w;
      }
      if (line) out.push(line);
    }
  }
  // A lone short tail ("जी।", "today.") goes with the line before it instead of flashing for half a second.
  for (let i = out.length - 1; i > 0; i--) if (words(out[i]).length <= 1 && `${out[i - 1]} ${out[i]}`.length <= max + 6) { out[i - 1] = `${out[i - 1]} ${out[i]}`; out.splice(i, 1); }
  return out;
}

/**
 * The cues: each line gets its share of the speaking time by its words (a comma or a full stop buys a short pause), starting a little
 * after the video does, ending before it does. A cue is never shorter than 0.8 s; neighbours do not overlap.
 */
export function cuesFromScript(script: string, seconds = videoSeconds(script), lead = 0.4, tail = 0.6): Cue[] {
  const lines = splitLines(script); if (!lines.length) return [];
  const room = Math.max(1, seconds - lead - tail), weight = (l: string) => words(l).length + (l.match(/[।.!?]/g)?.length ?? 0) * 0.6 + (l.match(/,/g)?.length ?? 0) * 0.3;
  const total = lines.reduce((n, l) => n + weight(l), 0);
  const cues: Cue[] = []; let at = lead;
  for (const l of lines) {
    const d = Math.max(0.8, (weight(l) / total) * room), to = Math.min(seconds - tail, at + d);
    cues.push({ from: r2(at), to: r2(Math.max(at + 0.3, to)), text: l });
    at = to + 0.06;
  }
  // The last cue runs to the end of the speaking room, so the picture is never silent with no words while the voice still speaks.
  if (cues.length) cues[cues.length - 1].to = r2(Math.max(cues[cues.length - 1].to, seconds - tail));
  return cues;
}
const r2 = (n: number) => Math.round(n * 100) / 100;

const stamp = (s: number, sep: "," | ".") => { const ms = Math.round(s * 1000), h = Math.floor(ms / 3_600_000), m = Math.floor((ms % 3_600_000) / 60_000), sec = Math.floor((ms % 60_000) / 1000); return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}${sep}${String(ms % 1000).padStart(3, "0")}`; };
/** SubRip, the file every editor and WhatsApp-video tool reads. */
export const toSrt = (cues: Cue[]) => cues.map((c, i) => `${i + 1}\n${stamp(c.from, ",")} --> ${stamp(c.to, ",")}\n${c.text}\n`).join("\n");
/** WebVTT, for a <track> on the web page and for Instagram/YouTube uploads. */
export const toVtt = (cues: Cue[]) => `WEBVTT\n\n${cues.map((c) => `${stamp(c.from, ".")} --> ${stamp(c.to, ".")}\n${c.text}\n`).join("\n")}`;

/** The ffmpeg video filter that burns the SRT in: bold white words with a dark edge, low on a 9:16 frame, in a Devanagari-able font. The
 *  path goes in as ffmpeg wants it (':' and '\' escaped, quoted). */
export function ffmpegSubtitles(srtPath: string, script: string, height = 1920): string {
  const p = srtPath.replace(/\\/g, "/").replace(/:/g, "\\:").replace(/'/g, "\\'");
  const size = Math.round(height / 32), margin = Math.round(height * 0.14);
  const font = isDevanagari(script) ? "Noto Sans Devanagari" : "Inter";
  return `subtitles='${p}':force_style='FontName=${font},FontSize=${size},Bold=1,PrimaryColour=&H00FFFFFF,OutlineColour=&H66000000,Outline=3,Shadow=0,Alignment=2,MarginV=${margin}'`;
}

/* ---------------- three hooks to try ---------------- */

export type HookIn = { biz: string; /** what is sold or offered today, if anything */ offer?: string; product?: string; city?: string; lang?: "hi" | "en" | string };
/** Three openings for the same reel, each a different kind (a question, a number or benefit, a straight call), in the script's
 *  language. The owner picks one — or posts all three on three days and keeps the one that brought the most calls. No AI, no cost. */
export function hookVariants(x: HookIn): { kind: "question" | "benefit" | "call"; text: string }[] {
  const hi = x.lang !== "en", biz = x.biz.trim() || (hi ? "हमारी दुकान" : "our shop"), thing = (x.product || x.offer || "").trim(), city = (x.city || "").trim();
  const q = hi ? (thing ? `${thing} ढूँढ रहे हैं? ${city ? `${city} में ` : ""}सबसे अच्छा यहाँ है।` : `${city ? `${city} में ` : ""}भरोसे की दुकान ढूँढ रहे हैं? ${biz} पर आइए।`)
    : (thing ? `Looking for ${thing}? ${city ? `${city}'s ` : "The "}best is right here.` : `Looking for a shop you can trust${city ? ` in ${city}` : ""}? Come to ${biz}.`);
  const b = hi ? (x.offer ? `सिर्फ़ आज: ${x.offer.trim()} — ${biz} पर।` : `3 वजहें ${biz} चुनने की — 10 सेकंड में।`)
    : (x.offer ? `Today only: ${x.offer.trim()} — at ${biz}.` : `3 reasons to choose ${biz} — in 10 seconds.`);
  const c = hi ? `रुकिए! ${thing ? `${thing} ` : ""}लेने से पहले ये देख लीजिए — ${biz}।` : `Wait! Before you buy ${thing || "anything"}, see this — ${biz}.`;
  return ([{ kind: "question", text: q }, { kind: "benefit", text: b }, { kind: "call", text: c }] as { kind: "question" | "benefit" | "call"; text: string }[]).map((h) => ({ ...h, text: h.text.replace(/\s+/g, " ").trim().slice(0, 120) }));
}

/* ---------------- music that is safe to use ---------------- */

/** What the owner should know before putting music under a reel: the app's own tracks are licensed for every post; a trending sound
 *  is only safe inside the app that owns it. Plain words, shown beside the music picker. */
export function musicNotes(hi: boolean): string[] {
  return hi
    ? ["App के अपने tracks (Soft, Festive, Calm…) royalty-free हैं: Facebook, Instagram, WhatsApp, Google — हर जगह चलेंगे।", "Trending गाना Instagram/Facebook के अंदर उनकी music library से ही लगाएँ (Reel बनाते समय)। Download करके video में जोड़ा गया गाना business page पर mute हो सकता है या post हट सकती है।", "YouTube Audio Library और Pixabay Music के tracks भी free हैं — पर business पेज पर Meta वाले गाने नहीं।", "आवाज़ (voice) के साथ music अपने आप धीमा होता है; बिना आवाज़ Soft रखें।"]
    : ["The app's own tracks (Soft, Festive, Calm…) are royalty-free: they play on Facebook, Instagram, WhatsApp and Google alike.", "Add a trending song only inside Instagram/Facebook from their music library (while posting the Reel). A song downloaded and put into the video can be muted or the post taken down on a business page.", "YouTube Audio Library and Pixabay Music are free too — never Meta's licensed songs on a business page.", "With a voice the music gets softer by itself; without a voice keep it Soft."];
}
