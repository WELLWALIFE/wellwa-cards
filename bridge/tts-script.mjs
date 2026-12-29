// Gemini TTS is unreliable on Roman-script Indian text: a Latin-only Hinglish
// line ("Wellwa Elite Maxx lata hai pure alkaline drinking water.") can come
// back finishReason:"OTHER" with no audio on every retry, and Hindi words in
// Roman letters are pronounced badly ("karein"). Rewriting the line in the
// language's own script first fixes both — verified live: every failing line
// passed once in Devanagari, with or without the style preamble.
const SCRIPT = { hi: "Devanagari (Hindi)", hinglish: "Devanagari (Hindi)", mr: "Devanagari (Marathi)", gu: "Gujarati", pa: "Gurmukhi (Punjabi)", bn: "Bengali", ta: "Tamil", te: "Telugu", kn: "Kannada", ml: "Malayalam", or: "Odia" };
const cache = new Map();

/** Returns the line rewritten in the language's native script (English words and brand names phonetically), or the original when not applicable / on failure. */
export async function nativeScript(text, lang, key, glossary = null) {
  const script = SCRIPT[lang];
  const t = String(text ?? "").trim();
  if (!script || !key || !/[A-Za-z]/.test(t)) return t;
  const gl = glossary && Object.keys(glossary).length ? Object.entries(glossary).map(([k, v]) => `${k} → ${v}`).join(", ") : "";
  const ck = `${lang}|${gl}|${t}`;
  if (cache.has(ck)) return cache.get(ck);
  const prompt = `Rewrite this line in ${script} script for a text-to-speech engine. Keep the meaning and word order exactly, do not translate or add words. Write English words and brand/product names phonetically as they are pronounced in English (examples for Devanagari: "pure" → "प्योर", "home demo" → "होम डेमो", "Wellwa" → "वेलवा", "water" → "वॉटर"). ${gl ? `Use EXACTLY these spellings when these words appear: ${gl}. ` : ""}Keep digits (phone numbers, prices, %) as digits. Output only the rewritten line, nothing else.`;
  // Never fail silently: a line that stays in Roman letters is pronounced badly (owner report 2026-09-17 — the API was
  // returning 429 "prepayment credits are depleted" and the old code quietly spoke the Roman text).
  const latin = (x) => (x.match(/[A-Za-z]/g) || []).length;
  let lastErr = "", prompt2 = "";
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent", { method: "POST", headers: { "x-goog-api-key": key, "Content-Type": "application/json" }, body: JSON.stringify({ contents: [{ parts: [{ text: `${prompt}${prompt2}\n\nTHE LINE (rewrite only this; everything above is instruction and must never appear in your answer):\n${t}` }] }], generationConfig: { temperature: 0, maxOutputTokens: 1024 } }), signal: AbortSignal.timeout(20000) });
      const j = await r.json().catch(() => ({}));
      if (j.error) { lastErr = `${j.error.code} ${String(j.error.message).slice(0, 120)}`; if (/depleted|billing|API key/i.test(lastErr)) break; await new Promise((res) => setTimeout(res, 1500)); continue; }
      const out = String(j.candidates?.[0]?.content?.parts?.[0]?.text ?? "").replace(/^["“']+|["”']+$/g, "").replace(/\s+/g, " ").trim();
      // An answer that carries our own instructions back (29 Dec 2026: the voice read "your last answer still contained
      // Latin letters…" for 14 seconds) is far longer than the line and has many more words: refused.
      const wc = (x) => x.split(/\s+/).filter(Boolean).length;
      const leaked = wc(out) > wc(t) * 1.6 + 3 || /लैटिन|लेटर्स|देवनागरी|फ़ोनेटिकली|फोनेटिकली|आउटपुट/.test(out) && !/लैटिन|लेटर्स|देवनागरी|फ़ोनेटिकली|फोनेटिकली|आउटपुट/.test(t);
      if (out && leaked) { lastErr = `answer repeated the instructions: ${out.slice(0, 60)}`; continue; }
      if (out && latin(out) === 0 && out.length >= t.length * 0.4 && out.length <= t.length * 3) { cache.set(ck, out); return out; }
      if (out && latin(out) > 0) prompt2 = ` Your last answer still contained Latin letters (${(out.match(/[A-Za-z]+/g) || []).slice(0, 4).join(", ")}). Write EVERY word, including English words like these, phonetically in ${script} script — the output must contain NO Latin letters at all.`;
      lastErr = `unusable output: ${out.slice(0, 60)}`;
    } catch (e) { lastErr = String(e?.message ?? e).slice(0, 120); }
  }
  console.error(`[tts-script] NATIVE SCRIPT FAILED (${lang}) — the line will be spoken from Roman text and may be mispronounced: ${lastErr} | "${t.slice(0, 60)}"`);
  nativeScript.lastError = lastErr;
  return t;
}

/** For a line that is ALREADY in its own script with a few Roman words in it ("अभी विज़िट करें shubhora.com"): only the
 *  Roman runs are rewritten, so no word the owner wrote in Devanagari can be changed (29 Dec 2026: a whole-line rewrite
 *  turned "चाहे" into "चाहिए"). A line that is mostly Roman (Hinglish typed in English letters) is rewritten whole, as before. */
export async function nativeLatinRuns(text, lang, key, glossary = null) {
  const t = String(text ?? "").trim();
  if (!SCRIPT[lang] || !key || !/[A-Za-z]/.test(t)) return t;
  const letters = (t.match(/\p{L}/gu) || []).length;
  const roman = (t.match(/[A-Za-z]/g) || []).length;
  if (roman > letters * 0.5) return nativeScript(t, lang, key, glossary);
  const RUN = /[A-Za-z][A-Za-z0-9.'&+@\-]*(?:\s+[A-Za-z][A-Za-z0-9.'&+@\-]*)*/g;
  let out = "", last = 0;
  for (const m of t.matchAll(RUN)) {
    const tail = (m[0].match(/[.,]+$/) || [""])[0];            // sentence punctuation stays outside the rewrite
    const run = tail ? m[0].slice(0, -tail.length) : m[0];
    const said = await nativeScript(run, lang, key, glossary);
    out += t.slice(last, m.index) + (/[A-Za-z]/.test(said) ? run : said) + tail;
    last = m.index + m[0].length;
  }
  return (out + t.slice(last)).replace(/\s+/g, " ").trim();
}
