// Phase 7 round 2 (docs/kit-grows.md, "Join the kit"): an APPROVED recipe is part of the kit, and this module says which approved
// recipes FIT one shop, and how a card carries them (`site.drafts`). Pure — no fetch, no React — so `node --test` reads it and the
// owner's API (src/app/api/site/kit-sections), the build's auto-add (src/lib/kit-approved-server.ts) and any editor agree.
//
// A recipe fits a card when it would really add something to that website:
// * it DRAWS there (`drawRecipe` on the card's own content — a list the card lacks draws nothing);
// * it is not THIN (at least two parts drawn, and at least half of what the recipe asks for);
// * it does not DUPLICATE a section the page already has. Kept simple on purpose: a recipe duplicates when the page already has the
//   kit section of its `kin` AND every source the recipe reads is what that section already shows (a list of the products beside
//   the products section says nothing new), or when the card already carries a draft with the same id, or the same kin and sources.
import { RECIPE_LIMITS, drawRecipe, safeRecipe, type Action, type DraftRecipe, type Kin, type RecipeContent, type SiteDraft } from "./kit-recipe";
import type { Card } from "./types";

/** An approved recipe as the kit holds it: the kit_drafts row it is, its trade group, the recipe (validated). */
export type KitEntry = { draft: string; group: string; recipe: DraftRecipe };

/** How many drafted sections one website carries at most (the renderer draws no more). */
export const SITE_DRAFTS_MAX = RECIPE_LIMITS.perPage;
/** How many fitting recipes are offered to one shop at a time. */
export const FIT_MAX = 2;

/** What the kit's own section of each kin already shows, in a recipe's source names (a list's `from`, a photo's `from`, "facts"). */
export const KIN_SHOWS: Record<Kin, readonly string[]> = {
  trust: ["facts"], about: ["point", "about.photo"], services: ["item"], gallery: ["gallery", "gallery.photo"], proof: ["review"],
  process: ["step"], faq: ["faq"], visit: ["hours"], cta: [],
};

/** The shop's data a recipe reads, as source names, sorted and once each: `["about.photo", "point"]`. */
export function recipeSources(r: DraftRecipe): string[] {
  const out = new Set<string>();
  for (const p of r.parts) {
    if (p.p === "list" || p.p === "photo") out.add(p.from);
    else if (p.p === "facts") out.add("facts");
  }
  return [...out].sort();
}
const signature = (r: DraftRecipe) => `${r.kin}|${recipeSources(r).join(",")}`;

/** The kit sections a website with this content has (the rule of site-adv/content.ts `sectionHasContent`, on what a recipe reads). */
export function presentKins(c: RecipeContent, hasContact: boolean): Set<Kin> {
  const out = new Set<Kin>();
  if (c.facts.length >= 2) out.add("trust");
  if (c.about) out.add("about");
  if (c.offerings?.items.length) out.add("services");
  if (c.gallery.length >= 1) out.add("gallery");
  if (c.reviews.items.some((r) => !r.sample)) out.add("proof");
  if (c.steps.length >= 2) out.add("process");
  if (c.faq.length >= 2) out.add("faq");
  if (c.visit) out.add("visit");
  if (hasContact) out.add("cta");
  return out;
}

/** The recipes of what a card carries (`site.drafts`), each validated again; anything else in the list is ignored. */
export function recipesOn(drafts: unknown): DraftRecipe[] {
  if (!Array.isArray(drafts)) return [];
  return drafts.map((d) => safeRecipe(d && typeof d === "object" && "recipe" in d ? (d as { recipe: unknown }).recipe : d)).filter((r): r is DraftRecipe => !!r);
}

export type FitOpts = {
  /** Which buttons the card can back (a WhatsApp number, a phone, a map link). */
  can: Partial<Record<Action, boolean>>;
  /** The kit sections the page already has (presentKins). */
  present: ReadonlySet<string>;
  /** What the card carries now (`site.drafts`, as stored). */
  on?: unknown;
  hi?: boolean;
};
export type FitVerdict = { fits: true } | { fits: false; why: "on-card" | "nothing" | "thin" | "duplicate" };

/** Does this recipe fit this shop — and if not, why not. */
export function fitOf(recipe: DraftRecipe, c: RecipeContent, o: FitOpts): FitVerdict {
  const on = recipesOn(o.on);
  if (on.some((r) => r.id === recipe.id)) return { fits: false, why: "on-card" };
  const d = drawRecipe(recipe, c, { n: 1, hi: !!o.hi, can: o.can });
  if (!d) return { fits: false, why: "nothing" };
  const drawn = d.parts.length + (d.side ? 1 : 0);
  if (drawn < 2 || drawn * 2 < recipe.parts.length) return { fits: false, why: "thin" };
  const sources = recipeSources(recipe);
  if (o.present.has(recipe.kin) && sources.every((s) => KIN_SHOWS[recipe.kin].includes(s))) return { fits: false, why: "duplicate" };
  if (on.some((r) => signature(r) === signature(recipe))) return { fits: false, why: "duplicate" };
  return { fits: true };
}

/** The approved recipes that fit this shop, in the order given (the caller puts the shop's own trade group first), at most `max`,
 *  no recipe twice and no two that are the same kin reading the same sources. */
export function fittingRecipes(entries: KitEntry[], c: RecipeContent, o: FitOpts, max = FIT_MAX): KitEntry[] {
  const out: KitEntry[] = [];
  const seen = new Set<string>();
  for (const e of entries) {
    if (out.length >= max) break;
    if (seen.has(e.recipe.id) || seen.has(signature(e.recipe))) continue;
    if (!fitOf(e.recipe, c, o).fits) continue;
    seen.add(e.recipe.id); seen.add(signature(e.recipe));
    out.push(e);
  }
  return out;
}

/** The one recipe a new website may be given by itself, or null. Never for a card that has ever carried drafts: `site.drafts`
 *  being a list at all (even an empty one, after the owner removed a section) means the owner has had their say. */
export function autoPick(entries: KitEntry[], c: RecipeContent, o: FitOpts): KitEntry | null {
  if (Array.isArray(o.on)) return null;
  return fittingRecipes(entries, c, o, 1)[0] ?? null;
}

/* ================= what a card carries: site.drafts ================= */

/** A stored `site.drafts` read back: only safe recipes, no recipe twice, at most SITE_DRAFTS_MAX. */
export function cleanSiteDrafts(v: unknown): SiteDraft[] {
  if (!Array.isArray(v)) return [];
  const out: SiteDraft[] = [];
  for (const d of v) {
    const wrapped = !!d && typeof d === "object" && "recipe" in d;
    const recipe = safeRecipe(wrapped ? (d as { recipe: unknown }).recipe : d);
    if (!recipe || out.some((x) => x.recipe.id === recipe.id)) continue;
    const row = wrapped ? (d as { draft?: unknown }).draft : undefined;
    out.push({ recipe, ...(typeof row === "string" && /^[0-9a-f-]{36}$/i.test(row) ? { draft: row } : {}) });
    if (out.length >= SITE_DRAFTS_MAX) break;
  }
  return out;
}

/** The list with one approved recipe added at the end — or why it cannot be. */
export function addSiteDraft(current: unknown, entry: KitEntry): { ok: true; drafts: SiteDraft[] } | { ok: false; why: "full" | "on-card" | "unsafe" } {
  const recipe = safeRecipe(entry.recipe);
  if (!recipe) return { ok: false, why: "unsafe" };
  const drafts = cleanSiteDrafts(current);
  if (drafts.some((d) => d.recipe.id === recipe.id)) return { ok: false, why: "on-card" };
  if (drafts.length >= SITE_DRAFTS_MAX) return { ok: false, why: "full" };
  return { ok: true, drafts: [...drafts, { recipe, draft: entry.draft }] };
}

/** The list without one section, named by its kit row (`draft`) or its recipe id. The list stays a list when it empties: an empty
 *  `site.drafts` is how a card says "the owner removed it — do not add one again". */
export function removeSiteDraft(current: unknown, key: string): { drafts: SiteDraft[]; removed: boolean } {
  const before = cleanSiteDrafts(current);
  const drafts = before.filter((d) => d.draft !== key && d.recipe.id !== key);
  return { drafts, removed: drafts.length < before.length };
}

/** The card as it is NOW with only `site.drafts` changed (the card is re-read just before the save, so nothing of the owner's is
 *  overwritten). A card with no website is left alone (null). */
export function withSiteDrafts(fresh: Card, drafts: SiteDraft[]): Card | null {
  if (!fresh.site) return null;
  return { ...fresh, site: { ...fresh.site, drafts } };
}
