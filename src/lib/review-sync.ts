// The reviews written in the app (Reviews screen, table poster_testimonials) on the website's own reviews section (owner, 22 Dec 2026,
// on astroauragurukul.com: "maine review likha, lekin site par kahin nazar nahi aa raha" — the screen said "Shown on your website",
// but a review reached the card only when the website was first built, so the section kept its placeholder).
// Pure: the card with the approved reviews in its reviews block. The app's reviews carry `rid` (the row's id), so an edit, an
// un-approve or a delete is followed; a review typed on the card itself or brought from Google (no rid) is never touched.
import type { Card, CardBlock, TestimonialItem } from "@/lib/types";

export type AppReview = { id: string; customer_name: string; text: string; rating: number; city?: string | null };
type RevBlock = Extract<CardBlock, { kind: "testimonials" }>;
const MAX = 12;
const key = (name: string, text: string) => `${name.trim().toLowerCase()}|${text.trim().toLowerCase().slice(0, 80)}`;

/** The same card when nothing changes (so the caller can skip the write). `stamp` makes a new block's id unique. */
export function withAppReviews(card: Card, reviews: AppReview[], stamp = Date.now()): Card {
  const mine: TestimonialItem[] = reviews.filter((r) => r && r.customer_name?.trim() && r.text?.trim()).slice(0, MAX).map((r) => {
    const n = Math.round(Number(r.rating));
    return { name: r.city?.trim() ? `${r.customer_name.trim()}, ${r.city.trim()}` : r.customer_name.trim(), text: r.text.trim(), rating: n >= 1 && n <= 5 ? n : 5, rid: r.id };
  });
  const pages = card.pages ?? [];
  const at = pages.flatMap((p) => p.blocks).find((b): b is RevBlock => b.kind === "testimonials");
  if (!at) {
    if (!mine.length) return card;
    const home = pages.find((p) => p.slug === "home") ?? pages[0];
    if (!home) return card;
    const hi = card.language === "hi";
    const block: RevBlock = { id: `app-reviews-${stamp}`, kind: "testimonials", title: hi ? "ग्राहकों की राय" : "What customers say", items: mine };
    const i = home.blocks.findIndex((b) => b.kind === "contact" || b.kind === "appointment");
    const blocks = [...home.blocks]; blocks.splice(i < 0 ? blocks.length : i, 0, block);
    return { ...card, pages: pages.map((p) => (p === home ? { ...p, blocks } : p)) };
  }
  const items = Array.isArray(at.items) ? at.items : [];
  // The owner's own lines stay; one that says the same as an app review is not shown twice (a review an earlier build copied in).
  const said = new Set(mine.map((m) => key(m.name, m.text)));
  const own = items.filter((i) => i && !i.rid && !i.sample && !said.has(key(i.name ?? "", i.text ?? "")));
  // The build's placeholders hold the place only while there is no real review at all.
  const next = mine.length || own.length ? [...mine, ...own] : items.filter((i) => i && !i.rid);
  if (JSON.stringify(next) === JSON.stringify(items)) return card;
  return { ...card, pages: pages.map((p) => (p.blocks.includes(at) ? { ...p, blocks: p.blocks.map((b) => (b === at ? { ...at, items: next } : b)) } : p)) };
}
