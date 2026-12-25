// The business's catalogue: every product of the website on one page, to send on WhatsApp or print (/c/<user>/catalogue, or /catalogue
// on the owner's own domain). Nothing new is stored: it is read from the website's own products, with the website's own rules (a sample
// item put in by the build is not a product; "show prices: off" hides every price). Isomorphic: no 'use client', no 'server-only'.
import type { Card } from "@/lib/types";
import { cardProducts } from "@/lib/product-page";
import { shownCard } from "@/lib/site-catalog";

export type CatItem = { name: string; slug: string; photo: string; price: string; mrp: string; desc: string; badge: string };
export type Catalogue = { groups: { name: string; items: CatItem[] }[]; count: number };

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
/** A price as the owner typed it; bare digits get the rupee sign. */
export const priceSay = (v: string) => (/^[\d,]+(\.\d+)?$/.test(v) ? `₹${v}` : v);

/** The products in the website's own order. From six products up, with two or more kinds named, they stand under their kind (the ones
 *  without a kind come last); else as one list. */
export function catalogueOf(card: Card): Catalogue {
  const items = cardProducts(shownCard(card)).filter((p) => !(p.item as { sample?: boolean }).sample && clean(p.item.name, 120))
    .map((p) => ({ cat: clean(p.item.category, 40), it: { name: clean(p.item.name, 120), slug: p.slug, photo: clean(p.item.images?.[0] ?? p.item.imageUrl, 600), price: priceSay(clean(p.item.price, 40)), mrp: priceSay(clean(p.item.mrp, 40)),
      desc: clean(p.item.desc, 160) || (p.item.features ?? []).map((f) => clean(f, 60)).filter(Boolean).slice(0, 2).join(" · "), badge: clean(p.item.badge, 24) } as CatItem }));
  for (const x of items) { if (!/^https?:\/\//i.test(x.it.photo)) x.it.photo = ""; if (x.it.mrp === x.it.price) x.it.mrp = ""; }
  const kinds = [...new Set(items.map((x) => x.cat).filter(Boolean))];
  if (items.length < 6 || kinds.length < 2) return { groups: items.length ? [{ name: "", items: items.map((x) => x.it) }] : [], count: items.length };
  const groups = kinds.map((k) => ({ name: k, items: items.filter((x) => x.cat === k).map((x) => x.it) }));
  const rest = items.filter((x) => !x.cat).map((x) => x.it);
  return { groups: rest.length ? [...groups, { name: "", items: rest }] : groups, count: items.length };
}
/** The enquiry a customer sends about one product. */
export function askText(name: string, business: string, hi: boolean): string {
  return hi ? `नमस्ते${business ? ` ${business}` : ""}, मुझे "${name}" के बारे में जानना है (आपके catalogue से)।` : `Hello${business ? ` ${business}` : ""}, I would like to know about "${name}" (from your catalogue).`;
}
