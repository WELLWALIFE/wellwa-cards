import "server-only";
// The free preview, made from a template by code (owner, 27 Dec 2026: no AI before the payment). The owner's set-up, products and approved
// reviews are read, placed on a card by lib/card-compose.ts without a single AI word, and that card's facts go into the complete
// template of their work (lib/template-fill.ts). It takes a second, costs nothing, and gives the same website for the same answers.
import { composeCard } from "@/lib/card-compose";
import { loadCardInputs } from "@/lib/card-inputs";
import { logoColor } from "@/lib/media/logo-color";
import { ALL_TEMPLATES } from "@/lib/template-catalog";
import { NO_COPY, designsFor, dressTemplate } from "@/lib/template-fill";
import type { TemplateCard } from "@/lib/templates";

export type TemplatePreview = { card: TemplateCard; /** Which design of the trade this is, and how many there are ("See another design"). */ template: { key: string; n: number; of: number } };

/** The preview of this account in its trade's n-th design (0 = the first; it goes round). Null = the set-up is not filled. */
export async function templatePreview(me: { id: string; token: string; email?: string }, n = 0): Promise<TemplatePreview | null> {
  const inputs = await loadCardInputs(me);
  const { setup, facts } = inputs;
  if (!setup.business && !setup.person) return null;
  const list = designsFor(ALL_TEMPLATES, setup.category);
  if (!list.length) return null;
  const i = ((n % list.length) + list.length) % list.length;
  const colour = setup.logo ? await Promise.race([logoColor(setup.logo), new Promise<null>((r) => setTimeout(() => r(null), 4_000))]).catch(() => null) : null;
  // The products the owner took off the card stay off it.
  const hidden = new Set(facts.hidden);
  const { card: own } = composeCard({
    setup, facts, products: inputs.products.filter((p) => !hidden.has(p.name.trim().toLowerCase())).slice(0, 12), brandProducts: inputs.brandProducts,
    reviews: inputs.reviews, reviewStats: inputs.reviewStats, copy: structuredClone(NO_COPY), info: new Map(), siteUrl: null, logoColor: colour,
  });
  const d = list[i];
  return { card: dressTemplate(d.tpl, { setup, facts, own, logoColor: colour }), template: { key: d.key, n: i, of: list.length } };
}
