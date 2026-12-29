// Two posters in one ad (A/B) and the result in plain words (29 Dec 2026; Meta's own tools and every ad app show numbers, not a verdict).
// Pure: the server (ads-server.ts createAd, ads-sync.ts) and the screen (poster/ads) both read it.
//  · pickWinner: after the A/B days, the ad whose result costs less wins; the other is PAUSED (never deleted, never more money).
//  · resultWords: "₹500 खर्च, 12 chats, ₹42 प्रति chat — अच्छा" with the verdict from what a small shop pays in India.
export type AbSide = { spend: number; results: number };   // spend in rupees, results = chats or clicks
export const AB_DAYS = [3, 5, 7] as const;
export const AB_MIN_SPEND = 50;   // rupees each side must have spent before anyone is judged

/** "a" | "b" when one side is clearly better, null = too early (both under the minimum spend) or a tie. */
export function pickWinner(a: AbSide, b: AbSide): "a" | "b" | null {
  if (a.spend < AB_MIN_SPEND && b.spend < AB_MIN_SPEND) return null;
  if (a.results === 0 && b.results === 0) return null;
  if (a.results === 0) return "b";
  if (b.results === 0) return "a";
  const ca = a.spend / a.results, cb = b.spend / b.results;
  if (Math.abs(ca - cb) / Math.max(ca, cb) < 0.1) return null;   // within 10 %: no real difference yet
  return ca < cb ? "a" : "b";
}
/** The day the winner may be picked: the ad's first day + the A/B days. */
export function abDecideAt(startIso: string | null | undefined, abDays: number): number {
  return (startIso ? Date.parse(startIso) : NaN) + Math.max(1, abDays) * 86400_000;
}

/** What a result should cost, in rupees, for "good" and for "costly": a WhatsApp chat vs a click. */
const BENCH: Record<string, [number, number]> = { chats: [40, 90], clicks: [12, 30], leads: [80, 200] };
export type Verdict = "early" | "good" | "ok" | "costly" | "none";
export function verdictOf(spend: number, results: number, label: string): Verdict {
  if (spend < 30) return "early";
  if (!results) return spend >= 150 ? "none" : "early";
  const cp = spend / results, [good, costly] = BENCH[label] ?? BENCH.clicks;
  return cp <= good ? "good" : cp <= costly ? "ok" : "costly";
}
/** The sentence on the ad's card. */
export function resultWords(spend: number, results: number, label: string, hi: boolean): string {
  const v = verdictOf(spend, results, label), rs = `₹${Math.round(spend).toLocaleString("en-IN")}`;
  const unit = label === "chats" ? (hi ? "chat" : "chat") : label === "leads" ? (hi ? "lead" : "lead") : (hi ? "click" : "click");
  const units = results === 1 ? unit : `${unit}s`;
  if (v === "early") return hi ? "अभी शुरुआत है — 1-2 दिन में साफ़ दिखेगा।" : "Too early to tell — give it a day or two.";
  if (v === "none") return hi ? `${rs} खर्च, अभी कोई ${unit} नहीं — photo या शब्द बदलकर देखें।` : `${rs} spent, no ${unit} yet — try another picture or words.`;
  const cp = Math.round(spend / results);
  const tail = v === "good" ? (hi ? "अच्छा चल रही है 👍" : "doing well 👍") : v === "ok" ? (hi ? "ठीक है" : "fair") : (hi ? "महँगा पड़ रहा है — दूसरी photo आज़माएँ" : "costly — try another picture");
  return hi ? `${rs} खर्च, ${results} ${units}, ₹${cp} प्रति ${unit} — ${tail}` : `${rs} spent, ${results} ${units}, ₹${cp} per ${unit} — ${tail}`;
}
/** The A/B line on the card. */
export function abWords(o: { winner: string; a?: AbSide; b?: AbSide; decideAt: number }, hi: boolean, now = Date.now()): string {
  if (o.winner === "a" || o.winner === "b") {
    const w = o.winner === "a" ? o.a : o.b, l = o.winner === "a" ? o.b : o.a;
    const cp = (s?: AbSide) => (s && s.results ? `₹${Math.round(s.spend / s.results)}` : "—");
    return hi ? `Poster ${o.winner.toUpperCase()} जीता (${cp(w)} प्रति नतीजा, दूसरा ${cp(l)}) — हारने वाला रोक दिया गया।` : `Poster ${o.winner.toUpperCase()} won (${cp(w)} per result vs ${cp(l)}) — the other is paused.`;
  }
  const left = Math.ceil((o.decideAt - now) / 86400_000);
  return left > 0 ? (hi ? `दोनों poster चल रहे हैं — ${left} दिन में जो सस्ता पड़ेगा वो रहेगा।` : `Both posters are running — in ${left} day${left > 1 ? "s" : ""} the cheaper one stays.`) : (hi ? "दोनों बराबर चल रहे हैं — अभी फ़ैसला नहीं।" : "Both are level — no winner yet.");
}
