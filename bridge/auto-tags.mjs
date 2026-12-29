// AUTO-TAG (owner, 29 Dec 2026: "11 Labs में तो ये ऑटो है… मैनुअल कैसे लगाऊं, गलत हो जाएगा, ऑटो होना चाहिए").
// One paragraph of the script → the same paragraph with a few audio tags for the ElevenLabs voice ([thoughtful],
// [short pause], [excited] …), put where a good voice artist would change tone. The AI may ADD TAGS ONLY: the answer
// is used only when, with its tags taken out, it is the paragraph word for word. Anything else → the paragraph as typed.
import { stripTags, tagRe } from "./eleven.mjs";

export const AUTO_TAGS = ["thoughtful", "short pause", "long pause", "excited", "serious", "curious", "warm", "confident", "emotional", "sighs", "whispers", "happy"];
const squash = (s) => String(s ?? "").replace(/\s+/g, " ").trim();

/** The checked answer, or null: same words, only allowed tags, not too many of them. */
export function acceptTagged(original, tagged, { maxPerSentence = 1.2 } = {}) {
  const out = squash(String(tagged ?? "").replace(/^```[a-z]*|```$/g, "").replace(/^["“]+|["”]+$/g, ""));
  if (!out) return null;
  const tags = [...out.matchAll(tagRe())].map((m) => m[0]);
  if (!tags.length) return null;
  if (tags.some((t) => !AUTO_TAGS.includes(t.slice(1, -1).toLowerCase()))) return null;
  if (/[\[\]<>]/.test(out.replace(tagRe(), ""))) return null;                    // a bracket that is not one of ours
  const loose = (s) => squash(s).replace(/\s+([,.!?।…—])/g, "$1");
  if (loose(stripTags(out)) !== loose(original)) return null;                    // a word was changed, dropped or added
  const sentences = Math.max(1, (squash(original).match(/[.!?।]+/g) || []).length);
  if (tags.length > Math.ceil(sentences * maxPerSentence) + 1) return null;      // a tag on every other word is noise
  return out;
}

/** Returns the paragraph with audio tags, or the paragraph unchanged (never throws). */
export async function autoTag(text, { geminiKey = "", lang = "hinglish", position = "", fetchFn = fetch, log = () => {} } = {}) {
  const t = squash(text);
  if (!geminiKey || t.length < 20) return t;
  const prompt = `You direct a voice artist recording a ${lang === "en" ? "English" : "Hindi"} advertisement film. Below is ONE paragraph of the script${position ? ` (${position})` : ""}.
Add a FEW audio tags in square brackets that tell the voice how to say what follows. Allowed tags, exactly these and nothing else: ${AUTO_TAGS.map((x) => `[${x}]`).join(" ")}.

Rules:
- Copy the paragraph EXACTLY — every word, every punctuation mark, the same script, the same order. Do not translate, correct, add or remove a single character. You only insert tags.
- A tag goes BEFORE the words it colours. Use one at the start of the paragraph to set its tone, and one more only where the tone really turns (a question that makes the listener think, a problem said with a sigh, the moment the answer arrives, a call to act). At most about one tag per sentence; fewer is better.
- [short pause] after a question or before a reveal; [long pause] at most once.
- Match the feeling to the meaning: a worry is [thoughtful] or [sighs], a solution is [excited] or [confident], a promise is [warm], a warning is [serious].
- Answer with the tagged paragraph only. No quotes, no explanation.

PARAGRAPH:
${t}`;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await fetchFn("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent", {
        method: "POST", headers: { "x-goog-api-key": geminiKey, "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.3 } }),
        signal: AbortSignal.timeout(40_000),
      });
      const j = await r.json().catch(() => ({}));
      if (j.error) { log(`auto-tag: ${j.error.code} ${String(j.error.message).slice(0, 100)}`); continue; }
      const ok = acceptTagged(t, j.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "");
      if (ok) return ok;
      log(`auto-tag: answer ${attempt + 1} changed the words or used an unknown tag — not used`);
    } catch (e) { log(`auto-tag: ${String(e?.message ?? e).slice(0, 100)}`); }
  }
  return t;
}
