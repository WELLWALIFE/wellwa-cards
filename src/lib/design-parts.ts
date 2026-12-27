// The looks of each whole-page design (docs/website-engine-roadmap.md, Phase 6): a design that draws its whole page itself has a few
// PARTS (its header, its banner, its main list), each with two or three LOOKS of the same words and photos. The owner picks one in
// the editor's "Section designs" or with ◀ 🎨 Look ▶ on the page; it is saved as `site.advanced.parts[<part>] = <look id>`.
//
// One registry, keyed by the design's seed mark ("|fix:<group>-<design>"). Rules:
//   • the FIRST id of a part is the look the design had before it got looks — a card that names none wears it, so nothing changes
//     for a website that is already live;
//   • a part's key is the name the on-page bar finds it by: "header", "hero" (data-sec="hero") or the section's own key in the
//     design's list (data-wsec — "menu", "care-treat" …; the Showroom's "models" is older than that rule and stays as saved);
//   • keys and ids are SAVED on real cards: add, never rename.
// No imports: lib/site-advanced.ts reads this file (cleanParts, SHOWROOM_PARTS), so it must not read that one back.

export const DESIGN_PARTS = {
  showroom: { header: ["float", "bar", "center"], hero: ["stage", "cover", "split"], models: ["feature", "grid", "rail"] },
  kitchen: { hero: ["cover", "split", "type"], menu: ["card", "board", "tiles"] },
  care: { hero: ["arch", "cover", "type"], "care-treat": ["rows", "cards", "rail"] },
  campus: { hero: ["frame", "cover", "type"], "campus-courses": ["cards", "rows", "rail"] },
  desk: { hero: ["side", "cover", "light"], "desk-services": ["sheet", "cards", "rail"] },
  estate: { hero: ["cover", "split", "type"], "estate-listings": ["feature", "rows", "rail"] },
  profile: { hero: ["plate", "cover", "type"], "profile-work": ["record", "lines", "rail"] },
} as const;
export type DesignKey = keyof typeof DESIGN_PARTS;

/** The COLOURS of the two designs that draw in fixed ones (27 Dec 2026, the eight full templates): saved beside the looks as
 *  `site.advanced.parts.tone`. The first id is the colour the design had before it got a choice (the Practice: a light page in the
 *  palette's hue; the Profile: blue for a person, saffron for an organisation) — a card that names none keeps exactly that. */
export const DESIGN_TONES: Partial<Record<DesignKey, readonly string[]>> = {
  care: ["auto", "night"],
  profile: ["auto", "blue", "saffron", "green", "maroon", "teal"],
};
/** The colour a design wears, or undefined for its own first one (no attribute, no change). */
export function partTone(design: DesignKey, parts: unknown): string | undefined {
  const list = DESIGN_TONES[design] ?? [];
  const v = parts && typeof parts === "object" ? (parts as Record<string, unknown>).tone : undefined;
  return typeof v === "string" && list.includes(v) && v !== list[0] ? v : undefined;
}
export const DESIGN_KEYS = Object.keys(DESIGN_PARTS) as DesignKey[];
type PartMap = Record<string, readonly string[]>;
const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

/** Which whole-page design with looks a seed draws ("…|fix:sweets-kitchen" → "kitchen"), or null (a library design, the bridal store). */
export function designKey(seed: unknown): DesignKey | null {
  const m = typeof seed === "string" ? /\|fix:[a-z]+-([a-z]+)\b/.exec(seed) : null;
  return m && own(DESIGN_PARTS, m[1]) ? (m[1] as DesignKey) : null;
}
/** What the button in a whole-page design's own header does before the owner chooses another (editor → Header → Buttons): it books a time
 *  (the Practice, the bridal lookbook), it calls (the Desk); "" = WhatsApp, else Call, as in every other design. */
export const headerButtonOf = (seed: unknown): "book" | "call" | "" => {
  const k = designKey(seed);
  return k === "care" || /\|fix:bridal-lookbook\b/.test(String(seed ?? "")) ? "book" : k === "desk" ? "call" : "";
};
/** That design's parts and their look ids, or null. */
export const designParts = (seed: unknown): PartMap | null => { const k = designKey(seed); return k ? DESIGN_PARTS[k] : null; };
/** The look ids of one part of one design ([] when the design has no such part). */
export const partLooks = (design: DesignKey, part: string): readonly string[] => (own(DESIGN_PARTS[design], part) ? (DESIGN_PARTS[design] as PartMap)[part] : []);

/** The look a part wears: the saved one when this design has it, else the design's first (the look it always had). */
export function partLook(design: DesignKey, parts: unknown, part: string): string {
  const list = partLooks(design, part);
  const v = parts && typeof parts === "object" ? (parts as Record<string, unknown>)[part] : undefined;
  return typeof v === "string" && list.includes(v) ? v : list[0] ?? "";
}
/** The same, but nothing for the first look: a design writes `data-look` only when the owner chose another one. */
export const partAttr = (design: DesignKey, parts: unknown, part: string): string | undefined => { const v = partLook(design, parts, part); return v && v !== partLooks(design, part)[0] ? v : undefined; };

/** Any saved `parts` → only the part looks that exist. With the card's seed: that design's own parts only (a part or an id of another
 *  design is dropped). Without one (the save route sees the looks, not the design): a part some design has, with an id that design has. */
export function cleanPartLooks(o: Record<string, unknown>, seed?: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  const design = designKey(seed);
  const maps: PartMap[] = typeof seed === "string" && seed ? (design ? [DESIGN_PARTS[design]] : []) : DESIGN_KEYS.map((k) => DESIGN_PARTS[k]);
  for (const map of maps) for (const k of Object.keys(map)) { const v = o[k]; if (typeof v === "string" && map[k].includes(v) && own(o, k)) out[k] = v; }
  const tones = typeof seed === "string" && seed ? (design ? DESIGN_TONES[design] ?? [] : []) : Object.values(DESIGN_TONES).flat();
  if (typeof o.tone === "string" && own(o, "tone") && tones.includes(o.tone)) out.tone = o.tone;
  return out;
}

/** A look's name in the look-event log (lib/look-events.ts): "<design>.<part>" — "showroom.hero", "kitchen.menu". */
export const partSection = (design: DesignKey, part: string) => `${design}.${part}`;
/** Is "<design>.<part>" + id a look the kit has? */
export function knownPartLook(section: string, variant: string): boolean {
  const at = section.indexOf(".");
  const d = at > 0 ? section.slice(0, at) : "";
  return own(DESIGN_PARTS, d) && partLooks(d as DesignKey, section.slice(at + 1)).includes(variant);
}

type Words = [string, string];
/** Each colour's name [English, Hindi] and the two dots that show it. */
export const DESIGN_TONE_LABELS: Record<string, { name: Words; dots: [string, string] }> = {
  auto: { name: ["As now", "अभी जैसा"], dots: ["#e5e7eb", "#94a3b8"] },
  night: { name: ["Night and gold", "रात और सुनहरा"], dots: ["#141633", "#dcb25a"] },
  blue: { name: ["Blue", "नीला"], dots: ["#13295e", "#f0a81c"] },
  saffron: { name: ["Saffron", "केसरिया"], dots: ["#a8430c", "#f6b232"] },
  green: { name: ["Green", "हरा"], dots: ["#1c5a34", "#f2b632"] },
  maroon: { name: ["Maroon", "मरून"], dots: ["#6d1526", "#eab04a"] },
  teal: { name: ["Teal", "फ़िरोज़ी"], dots: ["#0c4a55", "#f3a83b"] },
};
type PartWords = { name: Words; opts: Record<string, Words> };
const RAIL: Words = ["Sliding row", "खिसकने वाली लाइन"];
const COVER: Words = ["Words on a full photo", "पूरी फ़ोटो पर लाइन"];
const BESIDE: Words = ["Words beside the photo", "लाइन के बगल में फ़ोटो"];
const TYPE: Words = ["Big words, small photo", "बड़े अक्षर, छोटी फ़ोटो"];
const BANNER: Words = ["Home banner", "होम बैनर"];
/** The editor's words for each part and each look: [English, Hindi]. */
export const DESIGN_PART_LABELS: Record<DesignKey, Record<string, PartWords>> = {
  showroom: {
    header: { name: ["Header (top bar)", "हेडर (ऊपर की पट्टी)"], opts: { float: ["Floating bar", "तैरती पट्टी"], bar: ["Full-width bar", "पूरी चौड़ी पट्टी"], center: ["Logo in the middle", "बीच में लोगो"] } },
    hero: { name: BANNER, opts: { stage: ["Headline above the photo", "ऊपर लाइन, नीचे फ़ोटो"], cover: COVER, split: ["Words left, photo right", "बाएँ लाइन, दाएँ फ़ोटो"] } },
    models: { name: ["Models / products", "मॉडल / प्रोडक्ट"], opts: { feature: ["One big, the rest in pairs", "एक बड़ा, बाकी जोड़ी में"], grid: ["Equal grid of three", "तीन-तीन की बराबर ग्रिड"], rail: RAIL } },
  },
  kitchen: {
    hero: { name: BANNER, opts: { cover: COVER, split: BESIDE, type: TYPE } },
    menu: { name: ["Menu and prices", "मेन्यू और दाम"], opts: { card: ["Printed menu card", "छपा हुआ मेन्यू कार्ड"], board: ["Dark board, two columns", "गहरा बोर्ड, दो कॉलम"], tiles: RAIL } },
  },
  care: {
    hero: { name: BANNER, opts: { arch: ["Words beside an arched photo", "लाइन के बगल में मेहराब वाली फ़ोटो"], cover: COVER, type: TYPE } },
    "care-treat": { name: ["Treatments / services", "इलाज / सेवाएँ"], opts: { rows: ["List with a Book button", "सूची, हर एक पर बुक बटन"], cards: ["Cards in a grid", "ग्रिड में कार्ड"], rail: RAIL } },
  },
  campus: {
    hero: { name: BANNER, opts: { frame: ["Words beside a framed photo", "लाइन के बगल में फ़्रेम वाली फ़ोटो"], cover: COVER, type: TYPE } },
    "campus-courses": { name: ["Courses / classes / plans", "कोर्स / कक्षाएँ / प्लान"], opts: { cards: ["Cards in a grid", "ग्रिड में कार्ड"], rows: ["Compact rows, small photo", "छोटी पंक्तियाँ, छोटी फ़ोटो"], rail: RAIL } },
  },
  desk: {
    hero: { name: BANNER, opts: { side: ["Dark, photo beside the words", "गहरा, लाइन के बगल में फ़ोटो"], cover: COVER, light: ["Light paper, big words", "हल्का काग़ज़, बड़े अक्षर"] } },
    "desk-services": { name: ["Services and rates", "सेवाएँ और रेट"], opts: { sheet: ["Rate sheet (numbered rows)", "रेट शीट (नंबर वाली पंक्तियाँ)"], cards: ["Cards in a grid", "ग्रिड में कार्ड"], rail: RAIL } },
  },
  estate: {
    hero: { name: BANNER, opts: { cover: COVER, split: BESIDE, type: TYPE } },
    "estate-listings": { name: ["Listings / rooms", "प्रॉपर्टी / कमरे"], opts: { feature: ["One wide, the rest in pairs", "एक चौड़ा, बाकी जोड़ी में"], rows: ["Compact rows, small photo", "छोटी पंक्तियाँ, छोटी फ़ोटो"], rail: RAIL } },
  },
  profile: {
    hero: { name: BANNER, opts: { plate: ["Name on a deep plate, photo beside", "गहरी पट्टी पर नाम, बगल में फ़ोटो"], cover: COVER, type: TYPE } },
    "profile-work": { name: ["The work / causes", "काम / सेवा के विषय"], opts: { record: ["Numbered boxes", "नंबर वाले डिब्बे"], lines: ["One long list with lines", "लाइनों वाली एक लंबी सूची"], rail: RAIL } },
  },
};
