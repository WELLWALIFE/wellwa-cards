// Phase 7 of docs/website-engine-roadmap.md — "the kit grows by itself" (docs/kit-grows.md). When a shop needs a section the kit
// lacks, the AI drafts one. It never writes code that runs on a customer's website: a drafted section is DATA — a RECIPE made only of
// six safe primitives (heading, lede, list, photo, facts, buttons), each reading a NAMED source of the shop's own card and carrying a
// few layout / style tokens. ONE generic renderer (src/components/site-adv/draft.tsx) draws every recipe, so slots, the phone layout
// and "nothing made up" are guaranteed by the renderer, not hoped for from the model.
//
// This module is the whole contract, and it is pure (no React, no fetch): the schema, validateRecipe() (any input → a safe recipe or
// a refusal), drawRecipe() (a recipe + a shop's content → what is actually drawn, or null when too thin), the prompt that asks the AI
// for a recipe and the cleaner for what the AI answers. The renderer, the Super Admin inbox, the API and the tests import it.
//
// What a recipe can NOT do, by construction: carry a number, price, phone, address, link, colour, font, CSS, HTML or script; name a
// source outside the lists below; draw a list entry, photo or fact the card does not have.
import { slotDef } from "./site-slots";

export const RECIPE_V = 1;

/* ================= the vocabulary ================= */

export const PRIMITIVES = ["heading", "lede", "list", "photo", "facts", "buttons"] as const;
export type Primitive = (typeof PRIMITIVES)[number];

/** The kit sections a drafted section can stand beside (never the banner or the footer). */
export const KIN = ["trust", "about", "services", "gallery", "proof", "process", "faq", "visit", "cta"] as const;
export type Kin = (typeof KIN)[number];

/** Where on the website a drafted section stands (round 3): the home page — the default, and what every recipe stored before this
 *  field means — or the inner page of that ROLE (site-advanced.ts pageRole). A website with no page of that role shows it on home. */
export const PLACES = ["home", "about", "catalogue", "gallery", "contact", "faq"] as const;
export type Place = (typeof PLACES)[number];

/** Words of the card a heading or a lede may show in place of its own words (the slot the words are drawn in). */
export const TEXT_SOURCES = ["header.name", "hero.title", "hero.sub", "about.title", "about.text", "services.title"] as const;
export type TextSource = (typeof TEXT_SOURCES)[number];

/** The card's lists a `list` may draw, with the fields of one entry (the first field is the default one). */
export const LIST_SOURCES = {
  item: ["name", "line", "price", "photo"],      // products / services: item.<n>.name / .text / .price / .photo
  faq: ["q", "a"],                               // faq.<n>.q / .a
  review: ["text", "name"],                      // review.<n>.text / .name (a real customer's words only)
  step: ["name", "text"],                        // step.<n>.name / .text
  point: ["point"],                              // the owner's "good to know" list: about.<n>.point
  gallery: ["photo", "caption"],                 // gallery.<n>.photo / .caption
  hours: ["day", "time"],                        // visit.hours
} as const;
export type ListSource = keyof typeof LIST_SOURCES;

export const PHOTO_SOURCES = ["about.photo", "hero.photo", "gallery.photo"] as const;
export type PhotoSource = (typeof PHOTO_SOURCES)[number];

/** What a button does. Its words are the design's own in both languages — the AI writes none. */
export const ACTIONS = ["whatsapp", "call", "map"] as const;
export type Action = (typeof ACTIONS)[number];

/* ---- style tokens: a recipe picks from these, the renderer's CSS knows no others ---- */
export const TONES = ["paper", "alt", "ink"] as const;
export const LAYOUTS = ["stack", "split", "split-reverse"] as const;
export const ALIGNS = ["start", "center"] as const;
export const LIST_SHOWS = ["rows", "cards", "chips", "numbered"] as const;
export const RATIOS = ["1/1", "4/3", "4/5", "16/9"] as const;
export const SIZES = ["m", "l"] as const;

export type Words = { en: string; hi?: string };
export type RecipePart =
  | { p: "heading"; words?: Words; from?: TextSource; size: (typeof SIZES)[number] }
  | { p: "lede"; words?: Words; from?: TextSource }
  | { p: "list"; from: ListSource; fields: string[]; show: (typeof LIST_SHOWS)[number]; cols: 1 | 2 | 3; max: number }
  | { p: "photo"; from: PhotoSource; pick: number; ratio: (typeof RATIOS)[number] }
  | { p: "facts"; max: number }
  | { p: "buttons"; actions: Action[] };

export type DraftRecipe = {
  v: typeof RECIPE_V;
  /** A stable id in the kit ("brands-we-stock"): small letters, digits and "-". */
  id: string;
  /** What the editor and Super Admin call it. */
  name: Words;
  /** The kit section it is nearest to (where it would be offered once it joins the kit). */
  kin: Kin;
  /** The page it belongs on. Absent = "home" (the key is only stored for an inner page, so recipes from before round 3 are unchanged). */
  place?: Exclude<Place, "home">;
  tone: (typeof TONES)[number];
  /** stack: one column. split: the first photo beside the rest on a wide screen (always one column on a phone). */
  layout: (typeof LAYOUTS)[number];
  align: (typeof ALIGNS)[number];
  parts: RecipePart[];
};

/** A drafted section as a card carries it (`card.site.drafts`): the recipe, and the kit_drafts row it came from. */
export type SiteDraft = { recipe: DraftRecipe; draft?: string; /** The page it was added on and the section it follows (see cleanAt). */ at?: DraftAt };

/* ---- limits ---- */
export const RECIPE_LIMITS = { parts: [2, 6], json: 3000, name: 40, title: 60, lede: 160, list: [2, 8], facts: [2, 4], perPage: 3 } as const;
/** How many of each primitive one recipe may hold. */
const PER_RECIPE: Record<Primitive, number> = { heading: 1, lede: 1, list: 2, photo: 2, facts: 1, buttons: 1 };
/** The slots a recipe's own words are drawn in (`draft.<n>.title`, n = the section's place in site.drafts). */
export const WORD_SLOTS = { heading: "draft.title", lede: "draft.lede" } as const;

/* ================= validateRecipe: any input → a safe recipe, or a refusal ================= */

export type RecipeResult = { ok: true; recipe: DraftRecipe; notes: string[] } | { ok: false; errors: string[] };

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const oneOf = <T extends string>(list: readonly T[], v: unknown): T | null => (typeof v === "string" && (list as readonly string[]).includes(v) ? (v as T) : null);
const len = (s: string) => Array.from(s).length;

/** Why a line the AI wrote may not go on a customer's website, or "" when it may. Words only: no figure in any script, no price,
 *  no address of any kind, no markup, no claim nobody checked. */
export function wordsProblem(s: string): string {
  if (/[0-9०-९٠-٩]/.test(s)) return "has a number";
  if (/[<>{}`\\$=;]|\/\/|&#|&[a-z]+;/i.test(s)) return "has code or markup characters";
  if (/https?:|www\.|\.[a-z]{2,6}\/|@|₹|\bRs\b|%/i.test(s)) return "has a link, an address or a price";
  if (/\b(best|no\.?\s*one|number\s*one|guarantee[ds]?|award|certified|cheapest|lowest price|cure[sd]?|100)\b|सबसे\s*(अच्छा|सस्ता|बढ़िया)|गारंटी|नंबर\s*वन/i.test(s)) return "makes a claim nobody checked";
  return "";
}

function cleanWords(v: unknown, max: number, what: string, errors: string[]): Words | undefined {
  if (v === undefined || v === null) return undefined;
  const o = typeof v === "string" ? { en: v } : isObj(v) ? v : null;
  if (!o) { errors.push(`${what}: the words must be { en, hi }`); return undefined; }
  const out: Partial<Words> = {};
  for (const k of ["en", "hi"] as const) {
    if (o[k] === undefined || o[k] === null || o[k] === "") continue;
    if (typeof o[k] !== "string") { errors.push(`${what}.${k}: not text`); continue; }
    const s = (o[k] as string).replace(/\s+/g, " ").trim().replace(/^["'“”‘’«»]+|["'“”‘’«»]+$/g, "").trim();
    if (!s) continue;
    if (len(s) > max) { errors.push(`${what}.${k}: too long (${len(s)} letters, at most ${max})`); continue; }
    const bad = wordsProblem(s);
    if (bad) { errors.push(`${what}.${k}: ${bad}`); continue; }
    out[k] = s;
  }
  if (!out.en) { if (!errors.some((e) => e.startsWith(`${what}.en`))) errors.push(`${what}: English words are missing`); return undefined; }
  return out as Words;
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
const clampInt = (v: unknown, lo: number, hi: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : d);

/**
 * Any input (the AI's answer, a database row, a card's `site.drafts` entry) → a recipe that is safe to draw, or a refusal that says why.
 * REFUSED (structure and safety): not an object, an unknown primitive, an unknown source / field / action, words that are too long or
 * carry a number / link / markup / claim, too many or too few parts, no part that reads the shop's own data, too big.
 * REPAIRED with a note (style only): an unknown tone / layout / align / show / ratio / size falls back to the default, an unknown key
 * is dropped, a count is brought inside its range.
 */
export function validateRecipe(input: unknown): RecipeResult {
  const errors: string[] = [];
  const notes: string[] = [];
  if (!isObj(input)) return { ok: false, errors: ["not a recipe (an object is expected)"] };
  let size = 0;
  try { size = JSON.stringify(input).length; } catch { return { ok: false, errors: ["not plain data"] }; }
  if (size > RECIPE_LIMITS.json) return { ok: false, errors: [`too long (${size} characters, at most ${RECIPE_LIMITS.json})`] };
  if (input.v !== undefined && input.v !== RECIPE_V) return { ok: false, errors: [`unknown recipe version ${String(input.v)}`] };

  const known = new Set(["v", "id", "name", "kin", "place", "tone", "layout", "align", "parts"]);
  for (const k of Object.keys(input)) if (!known.has(k)) notes.push(`dropped "${k}"`);

  const name = cleanWords(input.name, RECIPE_LIMITS.name, "name", errors);
  const id = slug(typeof input.id === "string" && input.id.trim() ? input.id : name?.en ?? "");
  if (!/^[a-z][a-z0-9-]{2,39}$/.test(id)) errors.push("id: three or more small letters, digits or - , starting with a letter");
  const kin = oneOf(KIN, input.kin);
  if (!kin) errors.push(`kin: one of ${KIN.join(", ")}`);
  const style = <T extends string>(key: string, list: readonly T[]): T => {
    const v = oneOf(list, input[key]);
    if (!v && input[key] !== undefined) notes.push(`${key}: "${String(input[key]).slice(0, 20)}" is not a token — ${list[0]} used`);
    return v ?? list[0];
  };
  const tone = style("tone", TONES), layout = style("layout", LAYOUTS), align = style("align", ALIGNS);
  // Where it stands is not a safety matter: an unknown page is repaired to the home page, with a note.
  const place = style("place", PLACES);

  const rawParts = Array.isArray(input.parts) ? input.parts : null;
  if (!rawParts) return { ok: false, errors: [...errors, "parts: a list is expected"] };
  const [minParts, maxParts] = RECIPE_LIMITS.parts;
  if (rawParts.length < minParts || rawParts.length > maxParts) errors.push(`parts: ${minParts} to ${maxParts} (got ${rawParts.length})`);

  const parts: RecipePart[] = [];
  const seen: Partial<Record<Primitive, number>> = {};
  rawParts.slice(0, maxParts).forEach((raw, i) => {
    const at = `parts[${i}]`;
    if (!isObj(raw)) { errors.push(`${at}: not a part`); return; }
    const p = oneOf(PRIMITIVES, raw.p);
    if (!p) { errors.push(`${at}: unknown primitive "${String(raw.p).slice(0, 24)}"`); return; }
    seen[p] = (seen[p] ?? 0) + 1;
    if (seen[p]! > PER_RECIPE[p]) { errors.push(`${at}: more than ${PER_RECIPE[p]} ${p}`); return; }
    const tok = <T extends string>(key: string, list: readonly T[]): T => {
      const v = oneOf(list, raw[key]);
      if (!v && raw[key] !== undefined) notes.push(`${at}.${key}: not a token — ${list[0]} used`);
      return v ?? list[0];
    };
    if (p === "heading" || p === "lede") {
      const from = raw.from === undefined || raw.from === null ? undefined : oneOf(TEXT_SOURCES, raw.from);
      if (from === null) { errors.push(`${at}: unknown slot "${String(raw.from).slice(0, 30)}"`); return; }
      const words = from ? undefined : cleanWords(raw.words, p === "heading" ? RECIPE_LIMITS.title : RECIPE_LIMITS.lede, `${at}.words`, errors);
      if (from && raw.words !== undefined) notes.push(`${at}: "from" given — its own words dropped`);
      if (!from && !words) { if (raw.words === undefined || raw.words === null) errors.push(`${at}: needs words or a slot (from)`); return; }
      parts.push(p === "heading" ? { p, ...(from ? { from } : { words }), size: tok("size", SIZES) } : { p, ...(from ? { from } : { words }) });
    } else if (p === "list") {
      const from = typeof raw.from === "string" && Object.prototype.hasOwnProperty.call(LIST_SOURCES, raw.from) ? (raw.from as ListSource) : null;
      if (!from) { errors.push(`${at}: unknown slot "${String(raw.from).slice(0, 30)}"`); return; }
      const all = LIST_SOURCES[from] as readonly string[];
      let fields: string[] = [...all];
      if (raw.fields !== undefined) {
        if (!Array.isArray(raw.fields) || !raw.fields.length) { errors.push(`${at}.fields: a list of ${all.join(", ")}`); return; }
        const bad = raw.fields.find((f) => typeof f !== "string" || !all.includes(f));
        if (bad !== undefined) { errors.push(`${at}: unknown slot "${from}.${String(bad).slice(0, 24)}"`); return; }
        fields = all.filter((f) => (raw.fields as unknown[]).includes(f));
      }
      const [lo, hi] = RECIPE_LIMITS.list;
      const cols = clampInt(raw.cols, 1, 3, 1) as 1 | 2 | 3;
      parts.push({ p, from, fields, show: tok("show", LIST_SHOWS), cols, max: clampInt(raw.max, lo, hi, 6) });
    } else if (p === "photo") {
      const from = oneOf(PHOTO_SOURCES, raw.from);
      if (!from) { errors.push(`${at}: unknown slot "${String(raw.from).slice(0, 30)}"`); return; }
      parts.push({ p, from, pick: clampInt(raw.pick, 1, 9, 1), ratio: tok("ratio", RATIOS) });
    } else if (p === "facts") {
      const [lo, hi] = RECIPE_LIMITS.facts;
      parts.push({ p, max: clampInt(raw.max, lo, hi, hi) });
    } else {
      const list = Array.isArray(raw.actions) ? raw.actions : null;
      if (!list || !list.length) { errors.push(`${at}.actions: one or two of ${ACTIONS.join(", ")}`); return; }
      const bad = list.find((a) => !oneOf(ACTIONS, a));
      if (bad !== undefined) { errors.push(`${at}: unknown action "${String(bad).slice(0, 24)}"`); return; }
      parts.push({ p, actions: ACTIONS.filter((a) => list.includes(a)).slice(0, 2) });
    }
  });

  if (!errors.length && !parts.some((x) => x.p === "list" || x.p === "photo" || x.p === "facts")) errors.push("no slot: at least one list, photo or facts must read the shop's own data");
  if (errors.length || !name || !kin) return { ok: false, errors };
  return { ok: true, recipe: { v: RECIPE_V, id, name, kin, ...(place !== "home" ? { place } : {}), tone, layout, align, parts }, notes };
}

/* ================= where a drafted section stands ================= */

/** The page a stored draft (a recipe, or `{ recipe }`) asks for; anything unknown, and every draft from before round 3, is "home". */
export function placeOf(draft: unknown): Place {
  const r = isObj(draft) && isObj(draft.recipe) ? draft.recipe : draft;
  return (isObj(r) ? oneOf(PLACES, r.place) : null) ?? "home";
}

/** The page a section is really drawn on: its own place when this website has a page of that role, else the home page.
 *  `roles` null = a website that draws drafted sections on its home page only (the basic site, the bridal store). */
export function standsOn(place: Place, roles: ReadonlySet<string> | null): Place {
  return place !== "home" && !!roles?.has(place) ? place : "home";
}

/**
 * The drafts of `site.drafts` that one page draws, each with its number `n` — its place in the WHOLE list (from 1), whatever page it
 * is on, because `n` names its slots (`draft.<n>.title`) and its id (`adv-draft-<n>`), and the editor counts the same way.
 * `page` is "home" or the role of the page on screen; `roles` are the page roles the website has. A draft with an `at` (added on a
 * page) goes by `here` instead — the page with that slug, or home when the website has no such page; its recipe.place is not read.
 */
export function draftsOnPage<T>(drafts: readonly T[], page: string, roles: ReadonlySet<string> | null, here?: DraftHere): { d: T; n: number }[] {
  return drafts.map((d, i) => ({ d, n: i + 1 })).filter(({ d }) => {
    // Added from a page's own Add section (owner, 16 Dec 2026): it stands on THAT page while the website has it, else on home.
    const at = atOf(d);
    if (at && here) return here.slugs?.has(at.page) ? at.page === here.slug : page === "home";
    if (at) return page === "home";
    return standsOn(placeOf(d), roles) === page;
  });
}

/* ================= where a section was added: the page and the section it follows ================= */

/** The page (its slug) a drafted section was added on, and the id of the section it follows there ("after"; none = the page's end). */
export type DraftAt = { page: string; after?: string };
/** The page on screen (its slug) and the slugs of the website's live pages (null = a website that draws drafted sections on home only). */
export type DraftHere = { slug: string; slugs: ReadonlySet<string> | null };
// A page slug or a section id: letters (with their vowel signs, as in Hindi), digits, "-" and "_" — no space, no markup, short.
const AT_ID = /^[\p{L}\p{N}][\p{L}\p{M}\p{N}_-]{0,79}$/u;

/** A stored `at` cleaned: the page slug must be one, `after` is kept only when it is an id; anything else is null (no `at`). */
export function cleanAt(v: unknown): DraftAt | null {
  if (!isObj(v) || typeof v.page !== "string" || !AT_ID.test(v.page)) return null;
  return { page: v.page, ...(typeof v.after === "string" && AT_ID.test(v.after) ? { after: v.after } : {}) };
}

/** The `at` of a stored draft (`{ recipe, at }`), or null — a bare recipe, and every draft from before 16 Dec 2026, has none. */
export function atOf(draft: unknown): DraftAt | null {
  return isObj(draft) && isObj(draft.recipe) ? cleanAt(draft.at) : null;
}

/**
 * Where each of a page's drafted sections is drawn: right after the section it was added after, when that section is drawn on the
 * page (`drawn`: the ids of the page's sections on show) — else in the old place (`rest`: above the closing strip / the page's end).
 * Every section is in exactly one of the two, in its order in the whole list. `now`: a Home kept in one list (lib/home-parts.ts) says
 * which of its sections stands for the one named when another design was on.
 */
export function draftSpots<T>(onPage: readonly { d: T; n: number }[], drawn: ReadonlySet<string>, now?: (id: string) => string): { after: Map<string, { d: T; n: number }[]>; rest: { d: T; n: number }[] } {
  const after = new Map<string, { d: T; n: number }[]>();
  const rest: { d: T; n: number }[] = [];
  for (const o of onPage) {
    const said = atOf(o.d)?.after, id = said && now ? now(said) : said;
    if (id && drawn.has(id)) after.set(id, [...(after.get(id) ?? []), o]);
    else rest.push(o);
  }
  return { after, rest };
}

/** The safe recipe or null — for the renderer, which draws nothing rather than something unchecked. */
export function safeRecipe(input: unknown): DraftRecipe | null {
  const r = validateRecipe(input);
  return r.ok ? r.recipe : null;
}

/* ================= drawRecipe: a recipe + one shop's content → what is drawn ================= */

/** The part of the website's content (site-adv/content.ts SiteContent) a recipe can read. */
export type RecipeContent = {
  name: string;
  hm: { headline: string; sub: string; photo?: { src: string } };
  facts: { value: string; label: string }[];
  highlights: string[];
  about?: { title: string; paras: string[]; image?: string };
  offerings?: { title: string; items: { name: string; desc?: string; price?: string; images: string[]; no: number }[] };
  steps: { name: string; desc: string }[];
  gallery: { url: string; label: string }[];
  reviews: { items: { name?: string; text: string; sample?: boolean }[] };
  faq: { q: string; a: string }[];
  visit?: { address: string; mapUrl: string; hours: { day: string; time: string }[] };
};

/** One drawn piece of text: the words, the slot it sits in, and whether the words are the card's own (`own`: the page's translator
 *  runs on them) or the recipe's (already in the visitor's language). */
export type DrawnText = { text: string; slot: string; own: boolean };
export type DrawnRow = { n: number; title?: DrawnText; text?: DrawnText; meta?: DrawnText; photo?: { src: string; slot: string; alt: string } };
export type DrawnPart =
  | { p: "heading"; size: "m" | "l"; line: DrawnText }
  | { p: "lede"; line: DrawnText }
  | { p: "list"; from: ListSource; show: (typeof LIST_SHOWS)[number]; cols: 1 | 2 | 3; slot?: string; rows: DrawnRow[] }
  | { p: "photo"; src: string; slot: string; alt: string; ratio: (typeof RATIOS)[number] }
  | { p: "facts"; rows: { value: string; label: string; slot: string }[] }
  | { p: "buttons"; actions: Action[] };
export type DrawnRecipe = { id: string; tone: DraftRecipe["tone"]; layout: DraftRecipe["layout"]; align: DraftRecipe["align"]; side: Extract<DrawnPart, { p: "photo" }> | null; parts: DrawnPart[] };

const has = (s?: string | null): s is string => !!s && !!s.trim();
const cutAt = (s: string, max: number) => {
  if (len(s) <= max) return s;
  const cut = Array.from(s).slice(0, max - 1).join("");
  const at = cut.lastIndexOf(" ");
  return `${(at > max * 0.6 ? cut.slice(0, at) : cut).trimEnd()}…`;
};

function textFrom(src: TextSource, c: RecipeContent): string {
  switch (src) {
    case "header.name": return c.name;
    case "hero.title": return c.hm.headline;
    case "hero.sub": return c.hm.sub;
    case "about.title": return c.about?.title ?? "";
    case "about.text": return cutAt(c.about?.paras[0] ?? "", 300);
    case "services.title": return c.offerings?.title ?? "";
  }
}

function rowsOf(part: Extract<RecipePart, { p: "list" }>, c: RecipeContent, used: Set<string>): { rows: DrawnRow[]; slot?: string } {
  const f = new Set(part.fields);
  const own = (text: string | undefined, slot: string): DrawnText | undefined => (has(text) ? { text: text.trim(), slot, own: true } : undefined);
  let rows: DrawnRow[] = [];
  let slot: string | undefined;
  switch (part.from) {
    case "item":
      rows = (c.offerings?.items ?? []).filter((o) => has(o.name)).map((o) => {
        const src = f.has("photo") && has(o.images[0]) && !used.has(o.images[0]) ? o.images[0] : "";
        return {
          n: o.no, title: f.has("name") ? own(o.name, `item.${o.no}.name`) : undefined, text: f.has("line") ? own(o.desc, `item.${o.no}.text`) : undefined,
          meta: f.has("price") ? own(o.price, `item.${o.no}.price`) : undefined, photo: src ? { src, slot: `item.${o.no}.photo`, alt: o.name.trim() } : undefined,
        };
      });
      break;
    case "faq":
      rows = c.faq.map((q, i) => ({ n: i + 1, title: f.has("q") ? own(q.q, `faq.${i + 1}.q`) : undefined, text: f.has("a") ? own(q.a, `faq.${i + 1}.a`) : undefined }));
      break;
    case "review":
      // A placeholder review (the owner's preview only) is nobody's words: a drafted section never shows it.
      rows = c.reviews.items.map((r, i) => ({ r, i })).filter(({ r }) => !r.sample && has(r.text))
        .map(({ r, i }) => ({ n: i + 1, text: f.has("text") ? own(r.text, `review.${i + 1}.text`) : undefined, meta: f.has("name") ? own(r.name, `review.${i + 1}.name`) : undefined }));
      break;
    case "step":
      rows = c.steps.map((s, i) => ({ n: i + 1, title: f.has("name") ? own(s.name, `step.${i + 1}.name`) : undefined, text: f.has("text") ? own(s.desc, `step.${i + 1}.text`) : undefined }));
      break;
    case "point":
      rows = c.highlights.map((h, i) => ({ n: i + 1, title: own(h, `about.${i + 1}.point`) }));
      break;
    case "gallery":
      rows = c.gallery.map((g, i) => ({ g, i })).filter(({ g }) => has(g.url) && !used.has(g.url))
        .map(({ g, i }) => ({ n: i + 1, photo: f.has("photo") ? { src: g.url, slot: `gallery.${i + 1}.photo`, alt: g.label || c.name } : undefined, text: f.has("caption") ? own(g.label, `gallery.${i + 1}.caption`) : undefined }));
      break;
    case "hours":
      slot = "visit.hours";
      rows = (c.visit?.hours ?? []).map((h, i) => ({ n: i + 1, title: f.has("day") ? own(h.day, "") : undefined, meta: f.has("time") ? own(h.time, "") : undefined }));
      break;
  }
  rows = rows.filter((r) => r.title || r.text || r.meta || r.photo).slice(0, part.max);
  for (const r of rows) if (r.photo) used.add(r.photo.src);
  return { rows, slot };
}

/**
 * What a recipe draws for one shop, or null when it would be too thin. `n` is the section's place in `site.drafts` (from 1) and names
 * the slots of the recipe's own words (`draft.<n>.title`). `can` says which buttons the card can back (a WhatsApp number, a phone, a
 * map link). Rules the renderer relies on:
 * * a primitive with nothing to show is left out — a list under two entries, a photo the card does not have, a fact row under two facts,
 *   a button with nothing behind it, a heading whose slot is empty;
 * * one photo is drawn once in the section;
 * * the section is drawn only when a list or the facts are there, or a photo with words beside it — a heading alone is never a section.
 */
export function drawRecipe(recipe: DraftRecipe, c: RecipeContent, o: { n: number; hi: boolean; can: Partial<Record<Action, boolean>> }): DrawnRecipe | null {
  const used = new Set<string>();
  const say = (w: Words) => (o.hi ? w.hi || w.en : w.en);
  const parts: DrawnPart[] = [];
  for (const part of recipe.parts) {
    if (part.p === "heading" || part.p === "lede") {
      const text = part.from ? textFrom(part.from, c) : say(part.words!);
      if (!has(text)) continue;
      const line: DrawnText = { text: text.trim(), slot: part.from ?? `${WORD_SLOTS[part.p].replace(".", `.${o.n}.`)}`, own: !!part.from };
      parts.push(part.p === "heading" ? { p: "heading", size: part.size, line } : { p: "lede", line });
    } else if (part.p === "list") {
      const { rows, slot } = rowsOf(part, c, used);
      if (rows.length >= RECIPE_LIMITS.list[0]) parts.push({ p: "list", from: part.from, show: part.show, cols: part.cols, slot, rows });
    } else if (part.p === "photo") {
      const g = c.gallery[part.pick - 1];
      const [src, slot] = part.from === "about.photo" ? [c.about?.image, "about.photo"] : part.from === "hero.photo" ? [c.hm.photo?.src, "hero.photo"] : [g?.url, `gallery.${part.pick}.photo`];
      if (!has(src) || used.has(src)) continue;
      used.add(src);
      parts.push({ p: "photo", src, slot, alt: (part.from === "gallery.photo" && g?.label) || c.name, ratio: part.ratio });
    } else if (part.p === "facts") {
      const rows = c.facts.map((f, i) => ({ value: f.value, label: f.label, slot: `trust.${i + 1}.item` })).filter((f) => has(f.value)).slice(0, part.max);
      if (rows.length >= RECIPE_LIMITS.facts[0]) parts.push({ p: "facts", rows });
    } else {
      const actions = part.actions.filter((a) => o.can[a]);
      if (actions.length) parts.push({ p: "buttons", actions });
    }
  }
  const data = parts.some((x) => x.p === "list" || x.p === "facts");
  const words = parts.some((x) => x.p === "heading" || x.p === "lede");
  const photo = parts.find((x): x is Extract<DrawnPart, { p: "photo" }> => x.p === "photo");
  if (!data && !(photo && words)) return null;
  // split: the first photo stands beside the rest; with no photo (or nothing else) it is a plain stack.
  const side = recipe.layout !== "stack" && photo && parts.length > 1 ? photo : null;
  return { id: recipe.id, tone: recipe.tone, layout: side ? recipe.layout : "stack", align: recipe.align, side, parts: side ? parts.filter((x) => x !== side) : parts };
}

/** The slots a recipe's parts are drawn in are all in the vocabulary (site-slots.ts) — checked by the tests for every source. */
export const slotKnown = (name: string) => !name || !!slotDef(name);

/* ================= the AI: the ask and the answer ================= */

export type DraftAsk = {
  /** What the shop needs that the kit lacks, in plain words ("a strip of the brands we stock with a photo beside it"). */
  need: string;
  /** The trade group (site-advanced-archetypes.ts GROUPS key) and what its trades have in common. */
  group?: string;
  groupAbout?: string;
  trade?: string;
  /** What this shop's card actually has, so the recipe reads lists that exist ("item", "faq", "photo"…). */
  has?: string[];
  /** The page the section is wanted for; without it the model chooses (home unless it clearly belongs on an inner page). */
  place?: Place;
};

/** The prompt that asks for ONE recipe. The model is told the whole vocabulary; whatever it answers still goes through
 *  cleanDraftOutput → validateRecipe, so a rule it ignores is a refusal, never a broken page. */
export function draftPrompt(a: DraftAsk): { system: string; user: string } {
  const lists = Object.entries(LIST_SOURCES).map(([k, f]) => `${k} (fields: ${f.join(", ")})`).join("; ");
  const system = [
    "You design ONE section for the websites of small Indian businesses. You do not write code, HTML or CSS. You answer with a RECIPE: a small JSON object that a fixed renderer draws.",
    "A recipe is built only from these parts (\"p\"):",
    `- heading: { "p":"heading", "words":{"en":"…","hi":"…"}, "size":"m"|"l" } — or instead of words, "from": one of ${TEXT_SOURCES.join(", ")}`,
    `- lede: { "p":"lede", "words":{"en":"…","hi":"…"} } — or "from" as above`,
    `- list: { "p":"list", "from": <list>, "fields":[…], "show":"${LIST_SHOWS.join('"|"')}", "cols":1|2|3, "max":2-8 } — lists: ${lists}`,
    `- photo: { "p":"photo", "from":"${PHOTO_SOURCES.join('"|"')}", "pick":1-9, "ratio":"${RATIOS.join('"|"')}" } (pick = which gallery photo)`,
    `- facts: { "p":"facts", "max":2-4 } — the shop's own trust facts`,
    `- buttons: { "p":"buttons", "actions":["${ACTIONS.join('","')}"] } — one or two; the renderer writes their words`,
    `The whole recipe: { "v":${RECIPE_V}, "id":"kebab-case-name", "name":{"en":"…","hi":"…"}, "kin":"${KIN.join('"|"')}", "place":"${PLACES.join('"|"')}", "tone":"${TONES.join('"|"')}", "layout":"${LAYOUTS.join('"|"')}", "align":"${ALIGNS.join('"|"')}", "parts":[ 2 to 6 parts ] }`,
    "Rules:",
    "1. Every fact comes from the shop's card through a list, a photo or the facts. You never write a number, price, year, phone, address, link, discount, award or guarantee — a recipe with a digit in its words is thrown away.",
    `2. Your own words are only the name (max ${RECIPE_LIMITS.name} letters), one heading (max ${RECIPE_LIMITS.title}) and one lede (max ${RECIPE_LIMITS.lede}), each in English and in simple Hindi (Devanagari). They must be true for ANY shop of this trade: no "best", no claims.`,
    "3. At least one list, photo or facts. At most one heading, one lede, two lists, two photos, one facts, one buttons.",
    "4. Use only the names above. An unknown part, source, field or action throws the recipe away.",
    "5. Make it different from a plain grid: think about what this trade's customer wants to see first.",
    `6. "place" is the page the section stands on: "home" unless it clearly belongs on an inner page (${PLACES.filter((p) => p !== "home").join(", ")}). A shop without that page shows it on its home page.`,
    "Return the JSON object only.",
  ].join("\n");
  const user = [
    `Trade: ${a.trade || "-"}${a.group ? ` (group: ${a.group}${a.groupAbout ? ` — ${a.groupAbout}` : ""})` : ""}`,
    `The shop's card has: ${a.has?.length ? a.has.join(", ") : "not known — use lists most shops have (item, point, faq)"}`,
    `What this shop needs that the kit lacks: ${a.need.replace(/\s+/g, " ").trim().slice(0, 300)}`,
    ...(a.place && (PLACES as readonly string[]).includes(a.place) ? [`It will stand on the ${a.place} page: set "place" to "${a.place}".`] : []),
  ].join("\n");
  return { system, user };
}

/** What a card has, in the words the prompt uses — so the AI drafts for lists that exist. */
export function contentHas(c: RecipeContent): string[] {
  const n = (k: string, count: number, min = 2) => (count >= min ? [`${k} ×${count}`] : []);
  return [
    ...n("item", c.offerings?.items.length ?? 0), ...n("faq", c.faq.length), ...n("review", c.reviews.items.filter((r) => !r.sample).length), ...n("step", c.steps.length),
    ...n("point", c.highlights.length), ...n("gallery", c.gallery.length), ...n("hours", c.visit?.hours.length ?? 0), ...n("facts", c.facts.length),
    ...(c.about?.image ? ["about.photo"] : []), ...(c.hm.photo?.src ? ["hero.photo"] : []),
  ];
}

/** The model's answer → a safe recipe or a refusal: text or an object, with or without a code fence, bare or as { recipe }. */
export function cleanDraftOutput(raw: unknown): RecipeResult {
  let v: unknown = raw;
  if (typeof raw === "string") {
    const s = raw.replace(/^\s*```(?:json)?/i, "").replace(/```\s*$/, "").trim();
    const a = s.indexOf("{"), b = s.lastIndexOf("}");
    if (a < 0 || b <= a) return { ok: false, errors: ["no JSON in the answer"] };
    try { v = JSON.parse(s.slice(a, b + 1)); } catch { return { ok: false, errors: ["the answer is not valid JSON"] }; }
  }
  if (isObj(v) && isObj(v.recipe) && !Array.isArray(v.parts)) v = v.recipe;
  return validateRecipe(v);
}

/* ================= examples: the tests, the prompt's readers and the inbox's empty state use them ================= */

export const EXAMPLE_RECIPES: DraftRecipe[] = [
  {
    v: 1, id: "promise-beside-photo", name: { en: "Our promise, beside a photo", hi: "हमारा वादा, फ़ोटो के साथ" }, kin: "about", tone: "alt", layout: "split", align: "start",
    parts: [
      { p: "photo", from: "about.photo", pick: 1, ratio: "4/5" },
      { p: "heading", words: { en: "What you can count on", hi: "जिस पर आप भरोसा कर सकते हैं" }, size: "l" },
      { p: "list", from: "point", fields: ["point"], show: "numbered", cols: 1, max: 6 },
      { p: "buttons", actions: ["whatsapp", "call"] },
    ],
  },
  {
    v: 1, id: "quick-answers-band", name: { en: "Quick answers band", hi: "झटपट जवाब" }, kin: "faq", tone: "ink", layout: "stack", align: "center",
    parts: [
      { p: "heading", words: { en: "Before you visit", hi: "आने से पहले" }, size: "m" },
      { p: "facts", max: 4 },
      { p: "list", from: "faq", fields: ["q", "a"], show: "cards", cols: 2, max: 4 },
      { p: "buttons", actions: ["map"] },
    ],
  },
];
