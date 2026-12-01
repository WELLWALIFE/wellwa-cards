// Phase 5 of docs/website-engine-roadmap.md — the designer's choices made from the kit, never the same twice side by side:
// * the first three designs offered are clearly different (light / dark, serif / sans, airy / compact), so the owner really chooses;
// * a new website does not take the look another business of the same trade in the same city already wears.
// Pure module (the designs server, the advanced route and the tests use it).
import { ADV_FONTS, type AdvancedSpec } from "./site-advanced";
import { MIN_EVENTS, lookScore, usageOrder, type LookScore, type UsageScores } from "./kit-usage";
import { TASTE_STYLES, styleFit, type TasteTraits } from "./site-taste";

type Spec = Pick<AdvancedSpec, "seed" | "archetype" | "palette" | "fonts" | "density"> & Partial<AdvancedSpec>;

/** What makes two websites look alike at a glance: the composition, the colour and the heading face. */
export function lookSig(spec: Partial<Spec> | null | undefined): string {
  if (!spec) return "";
  const p = spec.palette ?? ({} as Spec["palette"]);
  return [spec.archetype ?? "", p?.key ?? "", (p?.color ?? "").toLowerCase(), p?.tone ?? "", spec.fonts?.heading ?? ""].join("|");
}

const isFixed = (s: Partial<Spec> | undefined) => typeof s?.seed === "string" && s.seed.includes("|fix:");
const traits = (s: Partial<Spec>) => [s.palette?.tone ?? "light", ADV_FONTS[s.fonts?.heading ?? ""]?.kind ?? "sans", s.density ?? "airy", s.palette?.key === "brand" ? (s.palette?.color ?? "") : (s.palette?.key ?? "")];
const differ = (a: Partial<Spec>, b: Partial<Spec>) => { const x = traits(a), y = traits(b); return x.reduce((n, v, i) => n + (v !== y[i] ? 1 : 0), 0); };

/**
 * The designs in the order offered: a trade's finished designs first as they are, then the library designs with the first three as
 * different from each other (and from what precedes them) as the list allows — each next one the one differing most from those already
 * placed; the rest keep their order.
 */
export function distinctTrio<T extends { spec?: unknown }>(items: T[], late?: (t: T) => boolean): T[] {
  const fixed = items.filter((x) => isFixed(x.spec as Spec | undefined));
  const rest = items.filter((x) => !isFixed(x.spec as Spec | undefined));
  const placed: T[] = [...fixed];
  // `late` (Phase 7, usagePick below): designs owners take back are not among the three while another is left; they follow at the end.
  const low = late ? rest.filter(late) : [];
  const pool = low.length ? rest.filter((x) => !low.includes(x)) : [...rest];
  if (low.length) pool.push(...low.splice(0, Math.max(0, 3 - pool.length)));
  for (let n = 0; n < 3 && pool.length; n++) {
    let best = 0, score = -1;
    pool.forEach((c, i) => {
      const cs = c.spec as Spec;
      const s = placed.length ? Math.min(...placed.map((p) => differ(cs, p.spec as Spec))) : 0;
      if (s > score) { score = s; best = i; }
    });
    placed.push(pool.splice(best, 1)[0]);
  }
  return [...placed, ...pool, ...low];
}

/* ---- Phase 7 (docs/kit-grows.md): usage teaches the kit. Only used when the server switch KIT_USAGE_ORDER=1 is on. ---- */

/** Under this a design is one owners take back: it is offered after the others and is not one of the first three. */
export const WEAK_DESIGN = 0.475;

/**
 * What owners think of one design, 0…1: the mean of what they think of the looks it is made of (its top and each section's variant,
 * lib/kit-usage.ts lookScore — the trade's own taste blended with everyone's). A look nobody has an opinion on counts 0.5, so one
 * liked or disliked section moves a design a little and never decides it alone. 0.5 for a design with no looks to read.
 */
export function designUsageScore(spec: unknown, scores: UsageScores, group?: string): number {
  const s = (spec ?? {}) as Partial<Spec>;
  const looks: [string, string][] = [];
  if (typeof s.hero === "string" && s.hero) looks.push(["hero", s.hero]);
  for (const [k, v] of Object.entries((s.sections ?? {}) as Record<string, unknown>)) if (typeof v === "string" && v) looks.push([k, v]);
  if (!looks.length) return 0.5;
  return looks.reduce((n, [k, v]) => n + lookScore(scores, k, v, group), 0) / looks.length;
}

/**
 * The designs in the order usage says (lib/kit-usage.ts usageOrder): among the LIBRARY designs the ones owners keep come first and
 * the ones they undo go last; designs nobody has an opinion on, and designs closer than a tie, keep the order they came in. A trade's
 * finished designs ("|fix:") never move. Nothing is dropped. With no scores the list comes back exactly as it was.
 */
export function byUsage<T extends { spec?: unknown }>(items: T[], scores: UsageScores | null | undefined, group?: string): T[] {
  if (!scores || !Object.keys(scores.all).length) return items;
  const ids = new Map(items.map((t, i) => [t, `d${i}`]));
  const all: Record<string, LookScore> = {};
  items.forEach((t, i) => { all[`design:d${i}`] = { section: "design", variant: `d${i}`, kept: 0, undone: 0, replaced: 0, n: MIN_EVENTS, score: designUsageScore(t.spec, scores, group) }; });
  return usageOrder(items, (t) => ids.get(t) ?? "", "design", { all, byGroup: {} }, { pinned: (t) => isFixed(t.spec as Spec | undefined) });
}

/**
 * Phase 5's order with usage in it: finished designs first as they are; then the first three clearly different from each other,
 * chosen from the library designs in usage order (so of two equally different ones the better-kept one is taken) and never a design
 * owners take back while another is left; then the rest, kept ones before undone ones. No scores → exactly distinctTrio(items).
 * (firstFree is untouched: a new website still never takes the look a neighbour wears.)
 */
export function usagePick<T extends { spec?: unknown }>(items: T[], scores: UsageScores | null | undefined, group?: string): T[] {
  if (!scores || !Object.keys(scores.all).length) return distinctTrio(items);
  return distinctTrio(byUsage(items, scores, group), (t) => designUsageScore(t.spec, scores, group) < WEAK_DESIGN);
}

/** The first design whose look nobody nearby wears; the first one when all are taken (a new site never waits for a design). */
export function firstFree<T extends { spec?: unknown }>(items: T[], taken: Set<string>): T | undefined {
  return items.find((x) => !taken.has(lookSig(x.spec as Spec))) ?? items[0];
}

/* ---- The first-time two questions (lib/site-taste.ts): the owner's STYLE orders the designs offered. ---- */

/** The four traits a style is matched on, read from a design's spec. */
export function designTraits(spec: unknown): TasteTraits {
  const s = (spec ?? {}) as Partial<Spec>;
  return { tone: s.palette?.tone ?? "light", face: ADV_FONTS[s.fonts?.heading ?? ""]?.kind ?? "sans", density: s.density ?? "airy", shape: s.shape ?? "soft" };
}

/**
 * The designs in the order offered to an owner who said how the website should look ("simple" / "bold" / "classic"):
 *   • a trade's finished designs ("|fix:") stay first, as they are;
 *   • the first library design is the one that fits the style best — so `firstFree` on this list gives a new website the best-fitting
 *     look no neighbour wears;
 *   • the next two are still the ones differing most from everything placed before them (the first three stay clearly different),
 *     and of two equally different ones the better-fitting one is taken;
 *   • the rest follow by fit; among equals the order they had — usage order when scores are given (byUsage), else as they came;
 *   • a design owners take back (usage, WEAK_DESIGN) is still not among the three while another is left, and comes last.
 * No style (the question was skipped) → exactly usagePick(items, scores, group), which without scores is distinctTrio(items).
 * Nothing is dropped, nothing is changed: only the order.
 */
export function stylePick<T extends { spec?: unknown }>(items: T[], style: unknown, scores?: UsageScores | null, group?: string): T[] {
  if (typeof style !== "string" || !(TASTE_STYLES as readonly string[]).includes(style)) return usagePick(items, scores, group);
  const sc = scores && Object.keys(scores.all).length ? scores : null;
  const ordered = sc ? byUsage(items, sc, group) : items;
  const weak = (t: T) => !!sc && designUsageScore(t.spec, sc, group) < WEAK_DESIGN;
  const byFit = (list: T[]) => list.map((t, i) => ({ t, i, f: styleFit(designTraits(t.spec), style) })).sort((a, b) => b.f - a.f || a.i - b.i).map((x) => x.t);
  const fixed = ordered.filter((x) => isFixed(x.spec as Spec | undefined));
  const rest = ordered.filter((x) => !isFixed(x.spec as Spec | undefined));
  const low = byFit(rest.filter(weak));
  const pool = byFit(rest.filter((t) => !weak(t)));
  if (pool.length < 3) pool.push(...low.splice(0, 3 - pool.length));
  const placed: T[] = [...fixed];
  if (pool.length) placed.push(pool.shift() as T);
  for (let n = 1; n < 3 && pool.length; n++) {
    let best = 0, score = -1;
    pool.forEach((c, i) => {
      const s = Math.min(...placed.map((p) => differ(c.spec as Spec, p.spec as Spec)));
      if (s > score) { score = s; best = i; }
    });
    placed.push(pool.splice(best, 1)[0]);
  }
  return [...placed, ...pool, ...low];
}
