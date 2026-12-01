// Phase 7 round 3 (docs/kit-grows.md, "A draft used on one site as new"): after a new website is built, does this shop NEED a section
// the kit lacks? Pure — no fetch, no React — so `node --test` reads it; the server part is src/lib/kit-build-drafts-server.ts.
//
// The answer is conservative on purpose. A need exists only when ALL of this holds:
// * the website's home page draws only its own sections and we know which (a Premium LIBRARY design — kit-fit.ts sitePages; a
//   whole-page design composes its home from the whole card, and the basic site shows everything, so there is never a need there);
// * the card has never carried a drafted section (`site.drafts` is not a list — a list, even an empty one, is the owner's say);
// * the card clearly HAS the material: enough real entries of one list a recipe can read (products, reviews, questions, photos,
//   steps, good-to-know points);
// * the home page has NO section of the kind that shows that list.
// One need at most, the first of a fixed order (what a visitor misses most first). Nothing here reads a word of the shop: the ask
// that goes to the AI names the list and nothing else.
import type { DraftRecipe, Kin, ListSource, RecipeContent } from "./kit-recipe";
import { recipeSources, type SitePages } from "./kit-fit";

export type BuildNeed = { source: ListSource; kin: Kin; /** Entries the card has. */ count: number; /** The ask, in plain words, for draftPrompt. */ need: string };

/** The lists a build may ask a section for, most missed first: the kit section that shows each, how many entries make it "clearly
 *  there", and what to call it in the ask. Timings and the facts are left out: every design shows them somewhere on home. */
export const BUILD_NEEDS: readonly { source: ListSource; kin: Kin; min: number; what: string }[] = [
  { source: "item", kin: "services", min: 3, what: "products or services" },
  { source: "review", kin: "proof", min: 2, what: "customer reviews" },
  { source: "faq", kin: "faq", min: 3, what: "questions and answers" },
  { source: "gallery", kin: "gallery", min: 4, what: "photos" },
  { source: "step", kin: "process", min: 3, what: "steps of how it works" },
  { source: "point", kin: "about", min: 3, what: "good-to-know points" },
];

const has = (s?: string | null) => !!s && !!s.trim();
/** How many real entries of one list the card has (a placeholder review is nobody's words). */
export function countOf(c: RecipeContent, source: ListSource): number {
  switch (source) {
    case "item": return (c.offerings?.items ?? []).filter((o) => has(o.name)).length;
    case "review": return c.reviews.items.filter((r) => !r.sample && has(r.text)).length;
    case "faq": return c.faq.filter((q) => has(q.q) && has(q.a)).length;
    case "gallery": return c.gallery.filter((g) => has(g.url)).length;
    case "step": return c.steps.filter((s) => has(s.name)).length;
    case "point": return c.highlights.filter((h) => has(h)).length;
    case "hours": return (c.visit?.hours ?? []).length;
  }
}

/**
 * The one thing this new website's home page clearly lacks, or null. `c` is the website's content (buildContent), `pages` what
 * kit-fit.ts sitePages says about the card, `on` the card's `site.drafts` as stored.
 */
export function buildNeed(c: RecipeContent, pages: SitePages, on: unknown): BuildNeed | null {
  if (Array.isArray(on)) return null;
  const home = pages.homeOwn ? pages.at.home : undefined;
  if (!home) return null;
  for (const n of BUILD_NEEDS) {
    const count = countOf(c, n.source);
    if (count < n.min || home.has(n.kin)) continue;
    return {
      source: n.source, kin: n.kin, count,
      need: `The home page of this shop's website shows none of its ${n.what}, though its card has them. Make a section for the home page that shows a few of them (the "${n.source}" list) so a visitor notices them at once, with one more thing from the card beside it when that helps.`,
    };
  }
  return null;
}

/** Did the AI answer the ask? The recipe must read the list that was missing (for photos, the gallery list or a gallery photo). */
export function servesNeed(recipe: DraftRecipe, need: Pick<BuildNeed, "source">): boolean {
  const src = recipeSources(recipe);
  return src.includes(need.source) || (need.source === "gallery" && src.includes("gallery.photo"));
}

/** The recipe as a HOME section: a build's draft never goes to an inner page, whatever the model said. */
export function forHome(recipe: DraftRecipe): DraftRecipe {
  const { place: _p, ...rest } = recipe; void _p;
  return rest;
}

/* ================= the daily cap ================= */

/** `KIT_BUILD_DRAFTS_PER_DAY` (or any cap env) read safely: a whole number from 0 to `top`; anything else is the default. */
export function capFrom(env: string | undefined, dflt: number, top = 200): number {
  const s = (env ?? "").trim();
  if (!/^\d{1,4}$/.test(s)) return dflt;
  return Math.min(top, Number(s));
}

/** The day a cap counts in (UTC), and its first moment — what the database is asked for. */
export const dayKey = (now: number) => new Date(now).toISOString().slice(0, 10);
export const dayStart = (now: number) => `${dayKey(now)}T00:00:00.000Z`;

/** The server's own count of today's asks (the database is asked too; this one also counts asks whose answer was thrown away). */
export type DayCount = { day: string; used: number };
/** May one more be asked today? Returns the new count when yes, null when the cap is reached. A new day starts from zero. */
export function takeOne(count: DayCount | null | undefined, now: number, cap: number): DayCount | null {
  const day = dayKey(now);
  const used = count && count.day === day ? count.used : 0;
  return used < cap ? { day, used: used + 1 } : null;
}

/* ================= which cards carry a draft ================= */

export type Carriers = { count: number; /** A few of the websites, for the inbox. */ cards: string[]; ids: string[] };

/** From the cards that carry drafted sections (`{ id, username, drafts }` rows) → for every kit_drafts row id, who carries it. */
export function carriersOf(rows: readonly { id?: unknown; username?: unknown; drafts?: unknown }[]): Map<string, Carriers> {
  const out = new Map<string, Carriers>();
  for (const r of rows) {
    if (typeof r.id !== "string" || !Array.isArray(r.drafts)) continue;
    const seen = new Set<string>();
    for (const d of r.drafts) {
      const row = d && typeof d === "object" ? (d as { draft?: unknown }).draft : undefined;
      if (typeof row !== "string" || !/^[0-9a-f-]{36}$/i.test(row) || seen.has(row)) continue;
      seen.add(row);
      const e = out.get(row) ?? { count: 0, cards: [], ids: [] };
      e.count++; e.ids.push(r.id);
      if (e.cards.length < 3 && typeof r.username === "string" && r.username) e.cards.push(r.username);
      out.set(row, e);
    }
  }
  return out;
}
