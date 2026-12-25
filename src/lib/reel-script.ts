// The words of a reel: how many scenes, how long they take to say, and the owner's own text cut into scenes
// (owner, 25 Dec 2026: "hame kya bulwana hai wo hum likh ke de … 15-20 second me 4-5 images"). Pure — used by the
// screen and by /api/media/reel-maker, so the price the owner sees is the price charged. Tests: reel-script.test.mjs.

export const REEL_MAX_SCENES = 6;
const LENGTHS = [10, 15, 20, 30] as const;
/** Pictures in a reel of this length. */
export const scenesFor = (sec: number): number => (sec <= 10 ? 3 : sec <= 15 ? 4 : sec <= 20 ? 5 : REEL_MAX_SCENES);

/** Words the AI may write for one scene, so the reel keeps the length (and the price) that was asked. */
export const wordsPerScene = (sec: number): number => (sec <= 10 ? 5 : sec <= 15 ? 7 : sec <= 20 ? 8 : 9);

const clean = (s: unknown) => String(s ?? "").replace(/\s+/g, " ").trim();
export const countWords = (s: unknown): number => clean(s).split(" ").filter(Boolean).length;
/** An Indian ad voice says about 2.2 words a second (measured on our ElevenLabs voices, 25 Dec 2026). */
const WPS = 2.2;
const END_CARD = 3.5;
/** Seconds one scene stays on screen — the same rule as the engine (voice + a short breath, at least 2.6 s). */
export const sceneSeconds = (text: string): number => Math.max(2.6, countWords(text) / WPS + 0.5);
export function reelSeconds(lines: string[], cta = ""): number {
  const body = lines.filter((l) => clean(l)).reduce((a, l) => a + sceneSeconds(l), 0);
  return body + (clean(cta) ? Math.max(END_CARD, countWords(cta) / WPS + 0.8) : END_CARD);
}
/** The most words one reel can hold (30 seconds and a little over). */
export const REEL_MAX_WORDS = 70;
export const SCENE_MAX_WORDS = 22;

/** The length the words need. Never below what was chosen; a line or two over does not cost more (25% room). */
export function lengthFor(lines: string[], cta = "", chosen = 0): number {
  const need = reelSeconds(lines, cta) / 1.25;
  return LENGTHS.find((l) => l >= need && l >= chosen) ?? 30;
}

/** One long sentence → parts of at most `max` words, broken at a comma when there is one near the middle. */
function cut(sentence: string, max: number): string[] {
  const w = sentence.split(" ");
  if (w.length <= max) return [sentence];
  const mid = Math.floor(w.length / 2);
  let at = mid, best = Infinity;
  for (let i = 2; i < w.length - 2; i++) if (/[,;:،–—-]$/.test(w[i]) && Math.abs(i + 1 - mid) < best && Math.abs(i + 1 - mid) <= w.length / 4) { best = Math.abs(i + 1 - mid); at = i + 1; }
  return [...cut(w.slice(0, at).join(" "), max), ...cut(w.slice(at).join(" "), max)];
}

/** The owner's own words → scenes. Not one word is changed, dropped or moved: joined again they are the same text. */
export function splitScript(text: string): string[] {
  const whole = clean(text);
  if (!whole) return [];
  // A full stop inside a number or a web address (₹2.5, wellwa.com) does not end a sentence.
  const sentences = whole.split(/(?<=[.!?।…])\s+/).filter(Boolean);
  const target = Math.min(REEL_MAX_SCENES, Math.max(1, Math.round(countWords(whole) / 9)));
  let parts = sentences.flatMap((s) => cut(s, 14));
  // Too few pictures: the longest part is shared by two.
  while (parts.length < target) {
    const i = parts.reduce((b, p, k) => (countWords(p) > countWords(parts[b]) ? k : b), 0);
    const n = countWords(parts[i]);
    if (n < 9) break;
    parts.splice(i, 1, ...cut(parts[i], n - 1));
  }
  // Too many: the two neighbours that are shortest together become one.
  while (parts.length > REEL_MAX_SCENES) {
    let at = 0, small = Infinity;
    for (let i = 0; i < parts.length - 1; i++) { const n = countWords(parts[i]) + countWords(parts[i + 1]); if (n < small) { small = n; at = i; } }
    parts = [...parts.slice(0, at), `${parts[at]} ${parts[at + 1]}`, ...parts.slice(at + 2)];
  }
  return parts;
}

/** What is wrong with the words, or "" — said on the screen before anything is charged, and again by the server. */
export function scriptProblem(lines: string[], cta = ""): "" | "empty" | "long" | "line" {
  if (!lines.some((l) => clean(l))) return "empty";
  if (lines.some((l) => countWords(l) > SCENE_MAX_WORDS)) return "line";
  if (countWords(lines.join(" ")) + countWords(cta) > REEL_MAX_WORDS + 6) return "long";
  return "";
}

/** A picture our AI made for this owner's reels (stored by the "picture" step). */
export const isReelPicture = (url: unknown, uid: string): boolean =>
  typeof url === "string" && url.includes(`/storage/v1/object/public/media/poster/${uid}/reel-pic-`);

const digits = (s: string): string[] => (s.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966)).replace(/(\d),(?=\d)/g, "$1").match(/\d+(?:\.\d+)?/g) ?? []);
/** May the AI's cleaned-up words be used in place of the owner's? "" = yes. Every number the owner wrote is still there, none is new,
 *  and there are not many more words than before (the screen shows the price of the new ones). Words too long for a reel may be shortened, so there a number may go. */
export function polishProblem(original: string, lines: string[]): "" | "words" | "length" | "number" {
  if (lines.length > REEL_MAX_SCENES || lines.some((l) => !clean(l)) || scriptProblem(lines)) return "words";
  const long = !!scriptProblem(splitScript(original)), n0 = countWords(original), n1 = countWords(lines.join(" "));
  const a = digits(original), b = digits(lines.join(" "));
  if (b.some((x) => !a.includes(x)) || (!long && a.some((x) => !b.includes(x)))) return "number";
  return !long && (n1 < n0 * 0.5 || n1 > n0 * 1.25 + 4) ? "length" : "";
}
