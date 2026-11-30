// Phase 5 of docs/website-engine-roadmap.md — the designer's choices made from the kit, never the same twice side by side:
// * the first three designs offered are clearly different (light / dark, serif / sans, airy / compact), so the owner really chooses;
// * a new website does not take the look another business of the same trade in the same city already wears.
// Pure module (the designs server, the advanced route and the tests use it).
import { ADV_FONTS, type AdvancedSpec } from "./site-advanced";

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
export function distinctTrio<T extends { spec?: unknown }>(items: T[]): T[] {
  const fixed = items.filter((x) => isFixed(x.spec as Spec | undefined));
  const rest = items.filter((x) => !isFixed(x.spec as Spec | undefined));
  const placed: T[] = [...fixed];
  const pool = [...rest];
  for (let n = 0; n < 3 && pool.length; n++) {
    let best = 0, score = -1;
    pool.forEach((c, i) => {
      const cs = c.spec as Spec;
      const s = placed.length ? Math.min(...placed.map((p) => differ(cs, p.spec as Spec))) : 0;
      if (s > score) { score = s; best = i; }
    });
    placed.push(pool.splice(best, 1)[0]);
  }
  return [...placed, ...pool];
}

/** The first design whose look nobody nearby wears; the first one when all are taken (a new site never waits for a design). */
export function firstFree<T extends { spec?: unknown }>(items: T[], taken: Set<string>): T | undefined {
  return items.find((x) => !taken.has(lookSig(x.spec as Spec))) ?? items[0];
}
