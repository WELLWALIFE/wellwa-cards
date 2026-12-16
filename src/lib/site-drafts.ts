// Phase 7 round 2 (docs/kit-grows.md): the drafted sections ONE card carries (`card.site.drafts`) — how the editor moves, removes, adds
// and retypes them, and how a save cleans them. Pure (no React, no fetch): the editor, the preview window, the server and the tests use it.
//
// A drafted section is a recipe (lib/kit-recipe.ts) — data, never code. Everything here goes through validateRecipe again, so whatever a
// browser sends, the card only ever stores recipes that pass, at most RECIPE_LIMITS.perPage of them, each id once.
import { RECIPE_LIMITS, WORD_SLOTS, atOf, cleanAt, drawRecipe, safeRecipe, validateRecipe, wordsProblem, type DraftAt, type DraftRecipe, type RecipeContent, type SiteDraft, type Words } from "./kit-recipe";
import type { Card, CardBlock } from "./types";
import { isEmptyBlock } from "./site-home";

const MAX = RECIPE_LIMITS.perPage;
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const ROW_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Whatever a browser (or an old row) holds as `site.drafts` → the list a card may store: each entry a recipe that passes validateRecipe
 * (a bare recipe or `{ recipe, draft?, at? }`), anything invalid dropped, one of each id, at most three. `draft` (the kit_drafts row it
 * came from) is kept only when it is a row id; `at` (the page it was added on, kit-recipe.ts cleanAt) only when it is a valid one.
 */
export function cleanDrafts(input: unknown): SiteDraft[] {
  if (!Array.isArray(input)) return [];
  const out: SiteDraft[] = [];
  const seen = new Set<string>();
  for (const raw of input.slice(0, 20)) {
    const r = validateRecipe(isObj(raw) && isObj(raw.recipe) ? raw.recipe : raw);
    if (!r.ok || seen.has(r.recipe.id)) continue;
    seen.add(r.recipe.id);
    const row = isObj(raw) && typeof raw.draft === "string" && ROW_ID.test(raw.draft) ? raw.draft : "";
    const at = atOf(raw);
    out.push({ recipe: r.recipe, ...(row ? { draft: row } : {}), ...(at ? { at } : {}) });
    if (out.length >= MAX) break;
  }
  return out;
}

/**
 * The drafts a SAVE stores. `allowNew` false (no switch is on): only sections the card already carries stay — the owner can still
 * remove, move and retype them, but a save cannot put a new drafted section on a live website.
 */
export function draftsForSave(input: unknown, prev: unknown, allowNew: boolean): SiteDraft[] {
  const next = cleanDrafts(input);
  if (allowNew) return next;
  const had = new Set(cleanDrafts(prev).map((d) => d.recipe.id));
  return next.filter((d) => had.has(d.recipe.id));
}

/** The drafts the page draws (the first three that pass), as the renderer numbers them: n from 1. */
const drawn = (drafts: unknown): unknown[] => (Array.isArray(drafts) ? drafts.slice(0, MAX) : []);
const recipeOf = (d: unknown): DraftRecipe | null => safeRecipe(isObj(d) && "recipe" in d ? d.recipe : d);

export type DraftBarRow = { id: string; label: string; up: boolean; down: boolean; hide: boolean; tag: string };
/** One row per drafted section for the on-page bar ("preview-bar"): `draft:<n>`, ↑ ↓ among the drafted sections, 👁, and the "New" tag.
 *  No `looks`: a drafted section has no other looks and no Premium sheet. `among` (draftNsOn): only the sections of the page on
 *  screen get a row, ↑ ↓ among them; absent = every section, as before. */
export function draftBarRows(drafts: unknown, hi = false, among?: readonly number[]): DraftBarRow[] {
  const list = drawn(drafts);
  const ns = among ?? list.map((_, i) => i + 1);
  return list.flatMap((d, i) => {
    const r = recipeOf(d);
    const k = ns.indexOf(i + 1);
    return r && k >= 0 ? [{ id: `draft:${i + 1}`, label: (hi && r.name.hi) || r.name.en, up: k > 0, down: k < ns.length - 1, hide: true, tag: hi ? "नया" : "New" }] : [];
  });
}

/**
 * The numbers (n, from 1) of the drafted sections the editor lists for the page on screen: one added on a page (`at`) on that page
 * while the card has it, else on home; one from before 16 Dec 2026 (no `at`) on home, as before. `slugs` = the card's page slugs.
 */
export function draftNsOn(drafts: unknown, slug: string, homeSlug: string, slugs: ReadonlySet<string>): number[] {
  return drawn(drafts).flatMap((d, i) => {
    if (!recipeOf(d)) return [];
    const at = atOf(d);
    return (at && slugs.has(at.page) ? at.page : homeSlug) === slug ? [i + 1] : [];
  });
}

/** A tap on a drafted section's bar → the new `site.drafts`, or null when nothing changes. "hide" takes it off the page (Undo brings it back).
 *  `among` (draftNsOn): ↑ ↓ swap it with the next section of the same page, never one on another page. */
export function draftAct(drafts: unknown, n: number, act: string, among?: readonly number[]): SiteDraft[] | null {
  const list = Array.isArray(drafts) ? [...(drafts as SiteDraft[])] : [];
  const i = n - 1;
  if (!Number.isInteger(i) || i < 0 || i >= Math.min(list.length, MAX)) return null;
  if (act === "hide") { list.splice(i, 1); return list; }
  const k = among ? among.indexOf(n) : -1;
  const near = (d: -1 | 1) => (!among ? i + d : k >= 0 && k + d >= 0 && k + d < among.length ? among[k + d] - 1 : -1);
  const j = act === "up" ? near(-1) : act === "down" ? near(1) : -1;
  if (j < 0 || j >= Math.min(list.length, MAX)) return null;
  [list[i], list[j]] = [list[j], list[i]];
  return list;
}

/** Why a recipe cannot be added to this card's drafts now, or "". */
export function addProblem(drafts: unknown, recipe: unknown): "" | "invalid" | "full" | "there" {
  const r = safeRecipe(recipe);
  if (!r) return "invalid";
  const now = cleanDrafts(drafts);
  if (now.some((d) => d.recipe.id === r.id)) return "there";
  return now.length >= MAX ? "full" : "";
}
/** `site.drafts` with one more section at the end, or null when it cannot be added (not a recipe, already there, three already).
 *  `at`: the page it was added on and the section it follows (dropped when not a valid one — it then stands as before, by recipe.place). */
export function addDraft(drafts: unknown, recipe: unknown, row?: string, at?: DraftAt): SiteDraft[] | null {
  if (addProblem(drafts, recipe)) return null;
  const where = cleanAt(at);
  return [...cleanDrafts(drafts), { recipe: safeRecipe(recipe)!, ...(row && ROW_ID.test(row) ? { draft: row } : {}), ...(where ? { at: where } : {}) }];
}
/** `site.drafts` without the section of that recipe id. */
export const dropDraft = (drafts: unknown, recipeId: string): SiteDraft[] => (Array.isArray(drafts) ? (drafts as SiteDraft[]).filter((d) => recipeOf(d)?.id !== recipeId) : []);

/** Does this recipe draw anything on this shop (lib/kit-recipe.ts drawRecipe)? A recipe that would be too thin is not offered. */
export function fitsContent(recipe: unknown, c: RecipeContent, can: { whatsapp?: boolean; call?: boolean; map?: boolean } = { whatsapp: true, call: true, map: true }): boolean {
  const r = safeRecipe(recipe);
  return !!r && !!drawRecipe(r, c, { n: 1, hi: false, can });
}

/** What the save sends for the drafted sections: nothing when they are as saved (a card with none sends nothing, as before round 2). */
export function draftsPatch(now: unknown, saved: unknown, force = false): { drafts?: SiteDraft[] } {
  const a = Array.isArray(now) ? (now as SiteDraft[]) : [], b = Array.isArray(saved) ? saved : [];
  return force || JSON.stringify(a) !== JSON.stringify(b) ? { drafts: a } : {};
}

/* ================= typing on a drafted section: draft.<n>.title / draft.<n>.lede ================= */

const WORD_PART = { title: "heading", lede: "lede" } as const;
const WORD_MAX = { title: RECIPE_LIMITS.title, lede: RECIPE_LIMITS.lede } as const;

/**
 * The recipe's own words behind `draft.<n>.title` / `draft.<n>.lede` (n = the section's place in site.drafts), in the language on show.
 * Null when the slot is not one of them, the section is not there, or the part's words come `from` a shop slot (those are drawn in the
 * shop's slot and edit the shop's field, as before). The write keeps the recipe's rules: cut at the limit, and words with a number, a
 * link, markup or a claim — or a recipe that no longer validates — leave the card exactly as it was.
 */
export function draftWordsTarget(card: Card, name: string, hi = false): { value: string; write: (card: Card, words: string) => Card } | null {
  const m = /^draft\.([1-9])\.(title|lede)$/.exec(name);
  if (!m) return null;
  const i = Number(m[1]) - 1, field = m[2] as "title" | "lede";
  if (i >= MAX || WORD_SLOTS[WORD_PART[field]] !== `draft.${field}`) return null;
  const find = (c: Card) => {
    const entry = c.site?.drafts?.[i];
    const recipe = recipeOf(entry);
    const at = recipe ? recipe.parts.findIndex((p) => p.p === WORD_PART[field] && !p.from && !!p.words) : -1;
    return recipe && at >= 0 ? { entry: entry as SiteDraft, recipe, at, words: (recipe.parts[at] as { words: Words }).words } : null;
  };
  const cur = find(card);
  if (!cur) return null;
  return {
    value: hi ? cur.words.hi || cur.words.en : cur.words.en,
    write: (c, typed) => {
      const hit = find(c);
      if (!hit) return c;
      const s = Array.from(typed.replace(/\s+/g, " ").trim()).slice(0, WORD_MAX[field]).join("").trim();
      // English is the recipe's base line and cannot be emptied; an emptied Hindi line falls back to the English one.
      if ((!s && !hi) || (s && wordsProblem(s))) return c;
      const words: Words = hi ? { en: hit.words.en, ...(s ? { hi: s } : {}) } : { ...hit.words, en: s };
      const v = validateRecipe({ ...hit.recipe, parts: hit.recipe.parts.map((p, k) => (k === hit.at ? { ...p, words } : p)) });
      if (!v.ok) return c;
      const row = isObj(hit.entry) && typeof (hit.entry as SiteDraft).draft === "string" ? (hit.entry as SiteDraft).draft : undefined;
      const at = atOf(hit.entry);
      const drafts = (c.site!.drafts ?? []).map((d, k) => (k === i ? { recipe: v.recipe, ...(row ? { draft: row } : {}), ...(at ? { at } : {}) } : d));
      return { ...c, site: { ...c.site!, drafts } };
    },
  };
}

/* ================= "Ask AI to make one": the card's facts for the ask, and what the box accepts ================= */

/** What the owner wrote in the box, cleaned; "" when it says too little to draft from. */
export function cleanNeed(v: unknown): string {
  const s = String(typeof v === "string" ? v : "").replace(/\s+/g, " ").trim().slice(0, 300);
  return Array.from(s).length >= 4 ? s : "";
}

/**
 * What this card has, in the words the draft prompt uses (kit-recipe.ts contentHas reads the built content; this reads the card itself,
 * so the server needs no renderer): only lists of two or more, so the AI drafts for lists that will draw. Counts only — no word, number
 * or name of the shop goes into the ask.
 */
export function cardHas(card: Card): string[] {
  const hidden = new Set(card.site?.hidden ?? []);
  const blocks: CardBlock[] = (card.pages ?? []).filter((p) => !p.hidden && !hidden.has(p.slug)).flatMap((p) => p.blocks ?? []).filter((b) => !isEmptyBlock(b));
  const has = (s?: string | null) => !!s && !!s.trim();
  const isSteps = (b: Extract<CardBlock, { kind: "services" }>) => /^\s*1[.)]\s/.test(b.items[0]?.name ?? "");
  let item = 0, faq = 0, review = 0, step = 0, point = 0, gallery = 0, hours = 0, aboutPhoto = false;
  for (const b of blocks) {
    if (b.kind === "product") item += b.items.filter((x) => has(x.name)).length;
    else if (b.kind === "services") { const n = b.items.filter((x) => has(x.name)).length; if (isSteps(b)) step += n; else item += n; }
    else if (b.kind === "faq") faq += b.items.filter((x) => has(x.q) && has(x.a)).length;
    else if (b.kind === "testimonials") review += b.items.filter((x) => has((x as { text?: string }).text)).length;
    else if (b.kind === "highlights") point += b.items.filter((x) => has(x)).length;
    else if (b.kind === "gallery") gallery += b.images.filter((x) => has(x.url)).length;
    else if (b.kind === "hours") hours += b.rows.filter((x) => has(x.day)).length;
    else if (b.kind === "about" && has(b.imageUrl)) aboutPhoto = true;
  }
  const n = (k: string, count: number) => (count >= 2 ? [`${k} ×${count}`] : []);
  return [
    ...n("item", item), ...n("faq", faq), ...n("review", review), ...n("step", step), ...n("point", point), ...n("gallery", gallery), ...n("hours", hours),
    ...(aboutPhoto ? ["about.photo"] : []), ...(has(card.site?.hero?.imageUrl) || has(card.site?.bannerUrl) || has(card.coverUrl) ? ["hero.photo"] : []),
  ];
}
