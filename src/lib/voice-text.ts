// The AI Manager's answer, said aloud (owner, 27 Dec 2026: "text likha ho aur saath mein voice ki awaaz bhi aaye"). The words only: what
// is said of a written answer, in which language, in which pieces, and by which of the phone's voices. The speaking itself is
// components/poster/use-voice-out.ts. No 'use client', no 'server-only'. Test: voice-text.test.mjs.

/** Hindi letters in it? Then it is said by a Hindi voice, whatever the screen's language is. */
export const inHindi = (t: string): boolean => /[\u0900-\u097F]/.test(t);

/** A phone number is said digit by digit, an amount as one number, and marks nobody would read aloud are left out. */
export function forVoice(text: string): string {
  const hi = inHindi(text);
  return text
    .replace(/https?:\/\/\S+|\bwww\.\S+/gi, " ")
    .replace(/(★+)☆*/g, (_, s: string) => `${s.length} ${hi ? "स्टार" : "star"} `)
    .replace(/[*_~`#]/g, "")
    .replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\uFE0F\u200D]/gu, " ")
    .replace(/(\d),(?=\d)/g, "$1")                                                  // 1,25,000 → 125000
    .replace(/₹\s*(-?\d+(?:\.\d+)?)(?:\/-)?/g, hi ? "$1 रुपये" : "$1 rupees").replace(/₹/g, " ")
    .replace(/(\d)\s*%/g, hi ? "$1 प्रतिशत" : "$1 percent")
    // (No look-behind anywhere here: an older iPhone cannot read one, and the whole screen would stay blank.)
    .replace(/(?:\+91[\s-]?)?\d+(?:[\s-]\d+)?/g, (m) => { const d = m.replace(/^\+91/, "").replace(/\D/g, ""); return /^[6-9]\d{9}$/.test(d) ? `${d.slice(0, 5).split("").join(" ")}, ${d.slice(5).split("").join(" ")}` : m; })
    .replace(/[•→←↗|·]+/g, ", ")
    .replace(/[“”"‘’()[\]{}<>]/g, " ")
    .replace(/\s*\n+\s*/g, "\n").trim()
    .replace(/([^।.!?,:;])\n/g, "$1. ").replace(/\n/g, " ")
    .replace(/\s+([,.!?।])/g, "$1").replace(/,(?:\s*,)+/g, ",").replace(/([.!?।])\s*,/g, "$1").replace(/^[\s,.]+/, "")
    .replace(/\s+/g, " ").trim();
}

/** More than this is not read to the end: the rest is on the screen, and it says so. */
const LONG = 700;
/** One long text stops half-way in some browsers, so it is said in pieces that end where a sentence or a comma does. */
export function voiceParts(text: string, max = 170): string[] {
  const said = forVoice(text);
  if (!said) return [];
  const bits = said.replace(/([।!?]|\.(?=\s|$))\s*/g, "$1\n").split("\n").map((x) => x.trim()).filter((x) => /[\p{L}\p{N}]/u.test(x));
  const out: string[] = [];
  let total = 0, cut = false;
  const put = (x: string) => { const last = out[out.length - 1]; if (last && last.length + x.length + 1 <= max) out[out.length - 1] = `${last} ${x}`; else out.push(x); };
  for (const b of bits) {
    if (total && total + b.length > LONG) { cut = true; break; }
    total += b.length;
    let rest = b;
    while (rest.length > max) {
      const head = rest.slice(0, max), at = Math.max(head.lastIndexOf(","), head.lastIndexOf(" "));
      out.push(rest.slice(0, at > 40 ? at + 1 : max).trim()); rest = rest.slice(at > 40 ? at + 1 : max).trim();
    }
    if (rest) put(rest);
  }
  if (cut) out.push(inHindi(said) ? "बाकी स्क्रीन पर लिखा है।" : "The rest is on the screen.");
  return out;
}

type VoiceLike = { lang: string; name: string };
/** Which of the phone's voices sounds like a woman or a man, by the names the makers give them (Google, Microsoft, Apple, Samsung).
 *  Unknown names count as neither. */
const WOMEN = /female|woman|swara|lekha|kalpana|heera|neerja|aditi|kajal|priya|ananya|aarohi|veena|sangeeta|hi-in-x-hi[ae]|हिन्दी|hindi female/i;
const MEN = /\bmale\b|\bman\b|madhur|hemant|rishi|prabhat|arjun|ravi|hi-in-x-hi[cd]/i;
export const voiceSex = (v: VoiceLike): "she" | "he" | "" => (WOMEN.test(v.name) ? "she" : MEN.test(v.name) ? "he" : "");
/** The best voice for the language: the one the owner picked by name first, then the one of the wanted sex, then the exact country,
 *  then a natural or Google voice before a plain one. null = there is none for the language. */
export function bestVoice<V extends VoiceLike>(voices: readonly V[], hindi: boolean, pref: { sex?: "she" | "he"; name?: string } = {}): V | null {
  const code = (v: V) => v.lang.replace("_", "-").toLowerCase(), want = hindi ? "hi-in" : "en-in", base = want.slice(0, 2);
  const mine = voices.filter((v) => code(v).slice(0, 2) === base);
  const picked = pref.name ? mine.find((v) => v.name === pref.name) : undefined;
  if (picked) return picked;
  const worth = (v: V) => (pref.sex && voiceSex(v) === pref.sex ? 20 : 0) + (pref.sex && voiceSex(v) && voiceSex(v) !== pref.sex ? -20 : 0) + (code(v) === want ? 10 : 0) + (/natural|neural|online/i.test(v.name) ? 4 : 0) + (/google/i.test(v.name) ? 3 : 0);
  return mine.sort((a, b) => worth(b) - worth(a))[0] ?? null;
}

/** The manager's Hindi, as a woman would say it of herself: "कर सकता हूँ" → "कर सकती हूँ", "दूँगा" → "दूँगी", "देख नहीं पाया" → "देख नहीं पाई".
 *  Only the forms in which the manager speaks of ITSELF change; "हो सकता है", "पोस्टर नहीं बन पाया" (a thing, not the speaker) and the
 *  owner's own words stay. Applied to what the manager says when its voice is set to "she" (gm-calc.ts). */
export function sheSays(text: string): string {
  if (!text || !/[\u0900-\u097F]/.test(text)) return text;
  return text
    .replace(/सकता हूँ/g, "सकती हूँ").replace(/सकता हूं/g, "सकती हूं")
    // "मैं … कर सकता।" (the speaker); "हो सकता है" keeps its ता.
    .replace(/(मैं[^।\n]*?)सकता(?=\s*[।.!,]|\s*$)/g, "$1सकती")
    .replace(/(दूँ|दूं|करूँ|करूं|लूँ|लूं|रखूँ|रखूं|बनाऊँ|बनाऊं|लिखूँ|लिखूं|भेजूँ|भेजूं|देखूँ|देखूं|बताऊँ|बताऊं|पूछूँ|पूछूं)गा(?![\u0900-\u0963\u0966-\u097F])/g, "$1गी")
    .replace(/(दे|कर|रख|लिख|बना|देख|बता|पूछ|भेज|सोच|जा|आ|ले|समझ|रह|चाह|भर|खोल|दिखा|सुन|पढ़)ता हूँ/g, "$1ती हूँ").replace(/(दे|कर|रख|लिख|बना|देख|बता|पूछ|भेज|सोच|जा|आ|ले|समझ|रह|चाह|भर|खोल|दिखा|सुन|पढ़)ता हूं/g, "$1ती हूं")
    .replace(/रहा हूँ/g, "रही हूँ").replace(/रहा हूं/g, "रही हूं").replace(/गया हूँ/g, "गई हूँ").replace(/गया था/g, "गई थी")
    // "देख / लिख / कर / समझ / पढ़ / भेज / खोज नहीं पाया" is the speaker; "बन / हो / मिल / खुल / जा नहीं पाया" is a thing and stays.
    .replace(/((?:देख|लिख|कर|समझ|पढ़|भेज|खोज|ढूँढ|पहुँच|बना|सुन|निकाल|दे|ले|बदल|जोड़|रख)\s+(?:नहीं\s+)?)पाया(?![\u0900-\u0963\u0966-\u097F])/g, "$1पाई")
    .replace(/(मैं[^।\n]*?)(समझा|पहुँचा|बैठा|आया|गया)(?=\s*[।.!,]|\s+(?:हूँ|था))/g, (m, a: string, v: string) => a + v.replace(/ा$/, "ी"))
    .replace(/समझा नहीं/g, "समझी नहीं");
}
/** The manager's words for the owner, in the sex of its voice. */
export const asVoice = (text: string, voice: "he" | "she" | undefined): string => (voice === "she" ? sheSays(text) : text);

const plain = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ").replace(/हां/g, "हाँ").replace(/\s+/g, " ").trim();
const YES = new Set(["हाँ", "हाँ जी", "जी हाँ", "जी", "हाँ कर दो", "हाँ कर दीजिए", "कर दो", "कर दीजिए", "ठीक है", "ठीक है कर दो", "yes", "yes do it", "do it", "ok", "okay", "haan", "haan kar do", "kar do", "theek hai"]);
const NO = new Set(["नहीं", "नही", "जी नहीं", "ना", "मत करो", "नहीं मत करो", "रहने दो", "रहने दीजिए", "छोड़ दो", "no", "no leave it", "leave it", "cancel", "nahi", "nahin", "mat karo", "rehne do"]);
/** A bare yes or no, said while a card waits: "" when it is anything else. */
export function yesNo(text: string): "yes" | "no" | "" { const t = plain(text); return YES.has(t) ? "yes" : NO.has(t) ? "no" : ""; }

/** What is said of an answer that came back as cards: what could not be done first, then each card, then how to say yes. */
export function cardsAloud(cards: { title: string; lines?: string[] }[], notes: string[], hi: boolean): string {
  const each = cards.slice(0, 3).map((c) => [c.title, ...(c.lines ?? []).slice(0, 3)].join(". "));
  const ask = !cards.length ? "" : cards.length > 1 ? (hi ? "हर एक के लिए ‘हाँ, कर दो’ दबाइए।" : "Press “Yes, do it” on each one.") : hi ? "ठीक है तो ‘हाँ, कर दो’ दबाइए।" : "If it is right, press “Yes, do it”.";
  return [...notes, ...each, ask].filter(Boolean).join("\n");
}
