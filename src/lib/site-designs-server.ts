import "server-only";
// The designs a website can wear, as the screens and the routes read them (api/card/advanced, admin "all websites to the new designs"):
// first the twelve of its line of work with their fixed numbers (lib/card-designs.ts), then the ones that are its own — the design it
// wears when that is none of the twelve, designs made for it by AI or after a website the owner liked, and the ones it wore before.
// Nothing here runs an AI or costs anything.
import { advDesigns } from "@/lib/adv-designs";
import { cardDesigns, others } from "@/lib/card-designs";
import { designTraits } from "@/lib/design-pick";
import { isRefSeed, parseAdvanced, type AdvancedSpec } from "@/lib/site-advanced";
import { tradeTint } from "@/lib/site-advanced-archetypes";
import { styleFit, tasteOf } from "@/lib/site-taste";
import type { Card } from "@/lib/types";

type Obj = Record<string, unknown>;

/** The designs made for a card by AI (paid for) or after a reference: kept on disk (lib/adv-designs.ts), so a closed screen or a restart
 *  never loses one. */
export const seenItems = (uid: string, cardId: string) => advDesigns(uid, cardId);
export const seenSpecs = async (uid: string, cardId: string): Promise<AdvancedSpec[]> => (await seenItems(uid, cardId)).map((r) => r.spec as AdvancedSpec).filter(Boolean);

/** Made for this website, not drawn from a list: only these stay beside the twelve (the older library's fillers do not). */
const isMade = (r: Obj): boolean => { const s = (r.source ?? {}) as Obj; return s.review === "ai" || s.spec === "ai" || s.copy === "ai" || isRefSeed((r.spec as AdvancedSpec | undefined)?.seed); };

export type OfferedDesign = {
  spec: AdvancedSpec; /** "set" = one of the twelve. */ group: "set" | "own"; /** 1–12 in the set. */ n?: number; en: string; hi: string; live?: boolean;
  /** The colours the design came in, before the owner's own changes. */ palette?: AdvancedSpec["palette"];
  /** Among the three that suit the owner's answer to "how should it look?" best. */ fits?: boolean;
  copy: Obj; slides?: unknown; critique?: unknown; round?: number; source: Obj; ok: true; mode: "preview"; cardId: string; username?: string;
};

export async function offeredDesigns(uid: string, row: { id: string; username?: string; data: Card }): Promise<OfferedDesign[]> {
  const card = row.data;
  const base = { ok: true as const, mode: "preview" as const, cardId: row.id, username: row.username };
  const set = cardDesigns(card);
  const style = tasteOf(card.site).style;
  const best = style ? new Set(set.map((d) => ({ n: d.n, f: styleFit(designTraits(d.spec), style) })).sort((a, b) => b.f - a.f || a.n - b.n).slice(0, 3).map((x) => x.n)) : null;
  const twelve: OfferedDesign[] = set.map((d) => ({ ...base, group: "set", n: d.n, en: d.en, hi: d.hi, spec: d.spec, palette: d.palette, copy: {}, round: 0, source: { review: "signals", spec: "library", copy: "none" }, ...(d.live ? { live: true } : {}), ...(best?.has(d.n) ? { fits: true } : {}) }));
  const kept = (await seenItems(uid, row.id)).filter((r) => r.cardId === row.id && isMade(r)).flatMap((r) => { const spec = parseAdvanced(r.spec); return spec ? [{ r, spec: isRefSeed(spec.seed) ? spec : { ...spec, palette: tradeTint([{ palette: spec.palette, seed: spec.seed }], card)[0].palette } }] : []; });
  const own = others(card, set, kept.map((k) => k.spec)).map((o): OfferedDesign => {
    const from = kept.find((k) => k.spec.seed === o.spec.seed)?.r;
    // The words an AI design came with go on with it the first time only: coming back to it never undoes what the owner wrote since.
    const worn = o.live || (card.site as { worn?: { seed?: string }[] } | undefined)?.worn?.some((w) => w?.seed === o.spec.seed) || card.site?.advanced?.seed === o.spec.seed;
    const [en, hi] = o.live ? ["Your design now", "अभी वाला design"] : isRefSeed(o.spec.seed) ? ["Like the website you liked", "आपकी पसंद की website जैसा"] : o.made ? ["Made for you", "आपके लिए बना"] : ["Earlier design", "पहले वाला design"];
    return { ...base, group: "own", en, hi, spec: o.spec, copy: worn ? {} : ((from?.copy ?? {}) as Obj), critique: from?.critique, round: Number(from?.round) || 0, source: (from?.source ?? { review: "signals", spec: "library", copy: "none" }) as Obj, ...(from?.slides && !worn ? { slides: from.slides } : {}), ...(o.live ? { live: true } : {}) };
  });
  return [...twelve, ...own];
}
