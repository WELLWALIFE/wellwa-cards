// The pure half of the CSAT rating (src/lib/wa-csat.ts): the three buttons, what a customer's words mean, the numbers and the sentence for the
// owner. No server import, so the Reports screen can draw it too.
/** The three buttons, in the customer's order on the screen, and the score each one means. */
export const CSAT_BUTTONS: { label: string; score: 1 | 2 | 3 }[] = [
  { label: "😊 अच्छा", score: 3 }, { label: "😐 ठीक-ठाक", score: 2 }, { label: "😞 खराब", score: 1 },
];
export const CSAT_ASK = "हमारी बातचीत कैसी रही? एक टैप में बताइए 🙏";
export const CSAT_THANKS = "धन्यवाद 🙏 आपकी राय से हम और अच्छा करेंगे।";

/** The score a customer's words mean, or null: a tap on one of the three buttons (its title comes back as text), or the same word typed. */
export function csatScore(text: string): 1 | 2 | 3 | null {
  const t = String(text ?? "").trim().toLowerCase();
  if (!t) return null;
  for (const b of CSAT_BUTTONS) if (t === b.label.toLowerCase() || t === b.label.replace(/^\S+\s/, "").toLowerCase()) return b.score;
  if (/^(good|achha|accha|acha|अच्छा|👍|😊|3)$/.test(t)) return 3;
  if (/^(ok|okay|theek|thik|ठीक|ठीक-ठाक|😐|2)$/.test(t)) return 2;
  if (/^(bad|kharab|खराब|👎|😞|1)$/.test(t)) return 1;
  return null;
}
export type CsatSummary = { asked: number; answered: number; good: number; ok: number; bad: number; avg: number | null; pct: number | null };
/** Numbers for the owner: of those asked, how many answered, and the share that said good (pct, 0–100). avg is 1–3. */
export function csatSummary(rows: { score: number | null }[]): CsatSummary {
  const ans = rows.filter((r) => r.score != null);
  const n = (s: number) => ans.filter((r) => r.score === s).length;
  const good = n(3), ok = n(2), bad = n(1);
  return { asked: rows.length, answered: ans.length, good, ok, bad, avg: ans.length ? Math.round((ans.reduce((a, r) => a + (r.score ?? 0), 0) / ans.length) * 10) / 10 : null, pct: ans.length ? Math.round((good / ans.length) * 100) : null };
}
/** The one-line verdict in plain words, for the Reports card. */
export function csatWords(s: CsatSummary, hi: boolean): string {
  if (!s.asked) return hi ? "अभी किसी से पूछा नहीं गया।" : "Nobody has been asked yet.";
  if (!s.answered) return hi ? `${s.asked} से पूछा, अभी किसी ने जवाब नहीं दिया।` : `${s.asked} asked, no answer yet.`;
  return hi ? `${s.answered} में से ${s.good} ने "अच्छा" कहा (${s.pct}%)${s.bad ? `, ${s.bad} ने "खराब"` : ""}।` : `${s.good} of ${s.answered} said "good" (${s.pct}%)${s.bad ? `, ${s.bad} said "bad"` : ""}.`;
}

