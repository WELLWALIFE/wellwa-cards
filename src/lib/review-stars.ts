// Review stars in the structured data (docs/website-framework.md, round 6 — Google). Pure: no server, no React.
//
// What may be marked up, and only that:
//  - the reviews the website itself SHOWS to visitors: testimonials on a visible page that are not a `sample` placeholder, with
//    words and a 1–5 rating (a review synced from the Google profile is one of these once it is on the card, source "google");
//  - the connected Google profile's own rating and review count, but only on a page that shows them to the visitor (`googleShown`):
//    Google's guidelines want every marked-up rating visible on the page.
// Never fewer than 2 reviews; never a number the card or Google did not give.
//
// Google's rule on self-serving reviews (2019, still in force): a LocalBusiness / Organization that puts reviews of ITSELF on its own
// site is not eligible for the star snippet. The markup is still correct and harmless (no penalty — just no stars for the business
// node); a Product's own reviews on its page are the case that can still earn stars. So this stays honest, small and behind a switch
// (REVIEW_STARS=1, off by default), and never claims more than is on the page.
import type { Card, TestimonialItem } from "@/lib/types";

const clean = (s: unknown) => String(s ?? "").replace(/\s+/g, " ").trim();

/** The real reviews visitors see: visible pages, not a sample, with words and a whole 1–5 rating; each once. */
export function realReviews(card: Pick<Card, "pages">): TestimonialItem[] {
  const out: TestimonialItem[] = [];
  const seen = new Set<string>();
  for (const p of card.pages ?? []) {
    if (p.hidden) continue;
    for (const b of p.blocks ?? []) {
      if (b.kind !== "testimonials" || !Array.isArray(b.items)) continue;
      for (const r of b.items) {
        if (!r || r.sample) continue;
        const text = clean(r.text), rating = Number(r.rating);
        if (!text || !Number.isInteger(rating) || rating < 1 || rating > 5) continue;
        const key = `${clean(r.name).toLowerCase()}|${text.toLowerCase().slice(0, 80)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ ...r, name: clean(r.name), text, rating });
      }
    }
  }
  return out;
}

export type GoogleRating = { rating: number | null; count: number };

/** A name a Review's author can carry: a person's, not "A Google user" or a bare initial. */
const realName = (n: string) => n.length >= 2 && !/^(a\s+)?google user$|^anonymous$|^customer$|ग्राहक/i.test(n);

/** The rating and up to 3 reviews for the business node, or null when there is nothing honest to say. */
export function reviewMarkup(card: Pick<Card, "pages">, opts: { google?: GoogleRating | null; googleShown?: boolean } = {}): Record<string, unknown> | null {
  const list = realReviews(card);
  const g = opts.google;
  const gOk = !!opts.googleShown && !!g && typeof g.rating === "number" && g.rating >= 1 && g.rating <= 5 && Number.isInteger(g.count) && g.count >= 2;
  let aggregate: Record<string, unknown> | null = null;
  if (gOk) {
    aggregate = { "@type": "AggregateRating", ratingValue: Math.round(g!.rating! * 10) / 10, reviewCount: g!.count, bestRating: 5, worstRating: 1 };
  } else if (list.length >= 2) {
    const avg = list.reduce((n, r) => n + r.rating, 0) / list.length;
    aggregate = { "@type": "AggregateRating", ratingValue: Math.round(avg * 10) / 10, reviewCount: list.length, bestRating: 5, worstRating: 1 };
  }
  if (!aggregate) return null;
  const review = list.filter((r) => realName(r.name)).slice(0, 3).map((r) => ({
    "@type": "Review",
    author: { "@type": "Person", name: r.name.slice(0, 60) },
    reviewRating: { "@type": "Rating", ratingValue: r.rating, bestRating: 5, worstRating: 1 },
    reviewBody: r.text.length <= 300 ? r.text : `${r.text.slice(0, 299).replace(/\s+\S*$/, "")}…`,
  }));
  return { aggregateRating: aggregate, ...(review.length ? { review } : {}) };
}

/** The switch: stars go into the live sites' structured data only when the server says so. */
export const reviewStarsOn = () => process.env.REVIEW_STARS === "1";
