// The first-time two questions (docs/on-page-editor.md round 6, roadmap Phase 5): how the website should LOOK and how its words
// should SOUND. Asked once before the first design is chosen (the build form, else the top of /poster/site/choose the first time) and
// reopened from the editor's Design tab ("Style & tone"). Both are skippable; a skipped question changes nothing.
//   • style → ORDERS the designs offered and the first pick (lib/design-pick.ts stylePick) by traits the kit already has: the page's
//     tone (light / dark), the heading face (serif / sans), density (airy / compact) and shape (sharp / soft / pill). It never changes
//     the design a website already wears.
//   • tone  → one line in the prompts where the AI writes words (the build's copy, the Premium copy, 🪄 for one line). Words already
//     on a website are not rewritten.
// Stored as `card.site.taste` through the whitelisted save (api/site/status → patchSite → cleanTaste). Pure module.

export const TASTE_STYLES = ["simple", "bold", "classic"] as const;
export const TASTE_TONES = ["friendly", "professional", "festive"] as const;
export type TasteStyle = (typeof TASTE_STYLES)[number];
export type TasteTone = (typeof TASTE_TONES)[number];

export type SiteTaste = {
  style?: TasteStyle;
  tone?: TasteTone;
  /** When the questions were last answered or skipped (ISO). Its presence means "asked": the owner is not asked again by itself. */
  at?: string;
};

/** The chips, in both languages. `hint` is the small second line. */
export const STYLE_CHOICES: { key: TasteStyle; en: string; hi: string; hintEn: string; hintHi: string }[] = [
  { key: "simple", en: "Simple & clean", hi: "सादा और साफ़", hintEn: "Light page, plain letters, lots of space", hintHi: "हल्का पेज, सीधे अक्षर, खुली जगह" },
  { key: "bold", en: "Bold & bright", hi: "गहरा और चटक", hintEn: "Dark page, strong letters, more on screen", hintHi: "गहरा पेज, मोटे अक्षर, भरा-भरा" },
  { key: "classic", en: "Classic & premium", hi: "क्लासिक और प्रीमियम", hintEn: "Elegant letters, calm and rich", hintHi: "सुंदर अक्षर, शांत और शानदार" },
];
export const TONE_CHOICES: { key: TasteTone; en: string; hi: string; hintEn: string; hintHi: string }[] = [
  { key: "friendly", en: "Friendly", hi: "अपनेपन वाला", hintEn: "Warm, like talking to a neighbour", hintHi: "गर्मजोशी से, जैसे पड़ोसी से बात" },
  { key: "professional", en: "Professional", hi: "पेशेवर", hintEn: "Clear, exact and respectful", hintHi: "साफ़, सटीक और सम्मान से" },
  { key: "festive", en: "Festive & local", hi: "त्योहारी और देसी", hintEn: "Lively, in the local way of speaking", hintHi: "रौनक वाला, अपनी बोली में" },
];

const one = <T extends string>(list: readonly T[], v: unknown): T | undefined => (typeof v === "string" && (list as readonly string[]).includes(v) ? (v as T) : undefined);

/**
 * Whatever a browser sends (or an old row holds) → what a card may store, or null when it is not an answer at all (not an object).
 * Only the listed keys; `at` is always the server's clock (`now`), never the browser's. An object with neither answer is a SKIP: it is
 * stored as `{ at }` so the owner is not asked again by itself. `prev`: an answer the owner gave before stays when this save does not
 * name that question (`undefined`); an explicit `null` or "" takes it back.
 */
export function cleanTaste(input: unknown, prev?: unknown, now: Date = new Date()): SiteTaste | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const o = input as Record<string, unknown>;
  const p = prev && typeof prev === "object" && !Array.isArray(prev) ? (prev as Record<string, unknown>) : {};
  const style = o.style === undefined ? one(TASTE_STYLES, p.style) : one(TASTE_STYLES, o.style);
  const tone = o.tone === undefined ? one(TASTE_TONES, p.tone) : one(TASTE_TONES, o.tone);
  return { ...(style ? { style } : {}), ...(tone ? { tone } : {}), at: now.toISOString() };
}

/** What is stored on a card, read safely (an old or hand-edited row never throws; unknown values are simply not there). */
export function tasteOf(site: unknown): SiteTaste {
  const t = (site as { taste?: unknown } | null | undefined)?.taste;
  if (!t || typeof t !== "object" || Array.isArray(t)) return {};
  const o = t as Record<string, unknown>;
  const style = one(TASTE_STYLES, o.style), tone = one(TASTE_TONES, o.tone);
  return { ...(style ? { style } : {}), ...(tone ? { tone } : {}), ...(typeof o.at === "string" && o.at ? { at: o.at.slice(0, 40) } : {}) };
}

/** Were the two questions already put to this owner (answered or skipped)? */
export const tasteAsked = (site: unknown): boolean => !!tasteOf(site).at;

/** The tone as ONE line for a prompt that writes words; "" when no tone was chosen (the prompt then stays exactly as it was). */
export function toneLine(tone: unknown): string {
  switch (one(TASTE_TONES, tone)) {
    case "friendly": return "Voice the owner chose: friendly and warm — simple everyday words, like a helpful neighbour; never stiff, never slang.";
    case "professional": return "Voice the owner chose: professional — clear, exact and respectful; no exclamation marks, no hype.";
    case "festive": return "Voice the owner chose: festive and local — lively and welcoming, in the way people of this city speak; still honest, no invented offers or festivals.";
    default: return "";
  }
}

/** The traits each style asks for (all four are fields of a design's spec: palette.tone, the heading face's kind, density, shape). */
export const STYLE_TRAITS: Record<TasteStyle, { tone: "light" | "dark"; face: "serif" | "sans"; density: "airy" | "compact"; shapes: string[] }> = {
  simple: { tone: "light", face: "sans", density: "airy", shapes: ["soft"] },
  bold: { tone: "dark", face: "sans", density: "compact", shapes: ["pill", "sharp"] },
  classic: { tone: "light", face: "serif", density: "airy", shapes: ["sharp", "soft"] },
};

export type TasteTraits = { tone?: string; face?: string; density?: string; shape?: string };

/**
 * How well a design's traits fit a style, 0…6: the page tone and the heading face count 2 each (they are what the eye sees first),
 * density and shape 1 each. 0 for no style.
 */
export function styleFit(t: TasteTraits, style: unknown): number {
  const s = one(TASTE_STYLES, style);
  if (!s) return 0;
  const want = STYLE_TRAITS[s];
  return ((t.tone ?? "light") === want.tone ? 2 : 0) + ((t.face ?? "sans") === want.face ? 2 : 0) + ((t.density ?? "airy") === want.density ? 1 : 0) + (want.shapes.includes(t.shape ?? "soft") ? 1 : 0);
}
