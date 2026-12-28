import "server-only";
// The free preview, made from a template by code (owner, 27 Dec 2026: no AI before the payment). The owner's set-up, products and approved
// reviews are read, placed on a card by lib/card-compose.ts without a single AI word, and that card's facts go into the complete
// template of their work (lib/template-fill.ts). It takes a second, costs nothing, and gives the same website for the same answers.
import { composeCard } from "@/lib/card-compose";
import { loadCardInputs } from "@/lib/card-inputs";
import { logoColor } from "@/lib/media/logo-color";
import { fullTemplate, previewDesigns } from "@/lib/card-designs";
import { wearDesign } from "@/lib/home-parts";
import { NO_COPY, dressTemplate } from "@/lib/template-fill";
import type { TemplateCard } from "@/lib/templates";
import type { Card } from "@/lib/types";

export type TemplatePreview = { card: TemplateCard; /** Which design of the trade this is, and how many there are ("See another design"). */ template: { key: string; n: number; of: number } };

/** The preview of this account in the n-th of the designs shown before the payment (0 = the first; it goes round): the first three of the
 *  twelve of its work (lib/card-designs.ts), so the number is the same one they find after the payment. Null = the set-up is not filled,
 *  or could not be read. */
export async function templatePreview(me: { id: string; token: string; email?: string }, n = 0): Promise<TemplatePreview | null> {
  const inputs = await loadCardInputs(me);
  if (!inputs) return null;
  const { setup, facts } = inputs;
  if (!setup.business && !setup.person) return null;
  const tpl = fullTemplate(setup.category);
  if (!tpl) return null;
  const colour = setup.logo ? await Promise.race([logoColor(setup.logo), new Promise<null>((r) => setTimeout(() => r(null), 4_000))]).catch(() => null) : null;
  // The products the owner took off the card stay off it.
  const hidden = new Set(facts.hidden);
  const { card: own } = composeCard({
    setup, facts, products: inputs.products.filter((p) => !hidden.has(p.name.trim().toLowerCase())).slice(0, 12), brandProducts: inputs.brandProducts,
    reviews: inputs.reviews, reviewStats: inputs.reviewStats, copy: structuredClone(NO_COPY), info: new Map(), siteUrl: null, logoColor: colour,
  });
  const card = dressTemplate(tpl, { setup, facts, own, logoColor: colour }), list = previewDesigns(card as unknown as Card);
  if (!list.length) return { card, template: { key: tpl.key, n: 0, of: 1 } };
  const i = ((n % list.length) + list.length) % list.length;
  const site = { ...card.site, advanced: wearDesign(card as unknown as Card, list[i].spec), advancedOn: true } as TemplateCard["site"];
  return { card: { ...card, site }, template: { key: tpl.key, n: i, of: list.length } };
}
