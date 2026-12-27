// What the advanced page has to say, read once from the card: every variant draws from this one object, so a section
// is hidden when its slice is empty and no variant has to know how the card stores things. Pure (no React).
//
// Reads the same material the basic site shows (isEmptyBlock / trustFacts / heroModel), only all of it: the basic home
// previews four products, an advanced one-page site shows the catalogue.
import type { Card, CardBlock, FaqItem, HoursRow, TestimonialItem } from "@/lib/types";
import { heroModel, tradeLabel, type HeroModel } from "@/lib/site-hero";
import { isEmptyBlock, trustFacts, type TrustFact } from "@/lib/site-home";
import { cardProducts } from "@/lib/product-page";
import { catalogOf } from "@/lib/site-catalog";
import { advancedItems, type AdvItem } from "@/lib/site-advanced";
import { splitGlyph } from "@/lib/glyph";
import { priceText } from "@/lib/cart";
import { cleanPoints, pagePointsOnce } from "@/lib/site-points";
import { portfolioPhotos } from "@/lib/module-portfolio";
import { ownDrawn } from "@/lib/home-parts";
import { picsOf, type SitePics } from "@/lib/site-pics";

export type Offering = {
  name: string; desc?: string; price?: string; mrp?: string; badge?: string;
  /** All photos of the item, first is the cover. */
  images: string[];
  /** The product's own page (a products page address), when it has one. */
  slug?: string;
  /** Its slot number (site-slots.ts NUMBERS): 1 + its place among ALL the website's items (advancedItems order), the same
   *  number the catalogue and its own page give it — not its place in this list. */
  no: number;
  /** The product's own button words (ProductItem.ctaLabel), when it has some; unset = the website's own ("Ask"). */
  cta?: string;
  /** The owner's category for the product (ProductItem.category): the shop's filter chips use it first. */
  category?: string;
};
export type SiteContent = {
  /** The hero as one model (kicker, claim, line, trust, the two buttons, the photo) in the visitor's language. */
  hm: HeroModel;
  name: string;
  trade: string;
  city: string;
  facts: TrustFact[];
  /** "UPI accepted", "Home delivery"... the owner's short facilities, emoji stripped. */
  highlights: string[];
  about?: { title: string; paras: string[]; image?: string };
  offerings?: { kind: "products" | "services"; title: string; items: Offering[]; total: number; /** The owner's own small label and line for the section (site.catalog, lib/site-catalog.ts); unset = the website's own label, no line. */ kicker?: string; lede?: string; /** How many of `items` the home section draws (site.catalog.count, lib/site-catalog.ts homeItems); unset = all of them. */ home?: number };
  steps: { name: string; desc: string }[];
  gallery: { url: string; label: string }[];
  reviews: { items: TestimonialItem[]; avg: number; total: number };
  faq: FaqItem[];
  visit?: { address: string; mapUrl: string; hours: HoursRow[] };
  /** The offer the owner is running right now (the strip under the header). */
  offer?: { title: string; text: string };
  /** Distinct photos the page owns (cover, products, gallery, about) for variants that want a picture. */
  photos: string[];
  /** The owner's own pick for a photo a section borrows from the page (a banner's small picture, the one behind the closing band), by the
   *  place's slot name (lib/site-pics.ts); unset = borrowed, as ever. */
  pics?: SitePics;
};

const paras = (s?: string | null) => (s ?? "").split(/\n+/).map((x) => x.trim()).filter(Boolean);
/** "3. Pick up" -> "Pick up". */
const unstep = (s: string) => s.replace(/^\s*\d+[.)]\s*/, "").trim();
const mapOk = (u?: string) => !!u && /^https?:\/\//i.test(u.trim());

const NONE: ReadonlySet<string> = new Set();

/** `of`: the whole card, when `card` is one section cut out of it (flow.tsx): its products keep the numbers they have on the website. */
export function buildContent(card: Card, lang: string, of?: Card): SiteContent {
  const hi = lang === "hi";
  const hiddenSlugs = new Set(card.site?.hidden ?? []);
  const pages = card.pages.filter((p) => !p.hidden && !hiddenSlugs.has(p.slug));
  // A section of Home that stands by itself (lib/home-parts.ts) is not in the design's lists as well; the offer keeps its strip on top.
  const alone = of ? NONE : ownDrawn(card);
  const blocks: CardBlock[] = pages.flatMap((p) => p.blocks).filter((b) => !isEmptyBlock(b) && (b.kind === "offer" || !alone.has(b.id)));
  const hm = heroModel(card, lang);
  const all = <K extends CardBlock["kind"]>(kind: K) => blocks.filter((b): b is Extract<CardBlock, { kind: K }> => b.kind === kind);

  /* ---- the offerings: products first (they have photos and prices), else the services ---- */
  const prodBlocks = all("product");
  const slugOf = new Map(cardProducts(card).map((p) => [p.item, p.slug]));
  // The home page and the products page carry the same items: each once (seen live 14 Nov 2026 — every product shown twice).
  const once = <T extends { name?: string }>(xs: T[]) => xs.filter((v, i, a) => a.findIndex((w) => (w.name ?? "").trim().toLowerCase() === (v.name ?? "").trim().toLowerCase()) === i);
  const products = once(prodBlocks.flatMap((b) => b.items).filter((p) => (p.name ?? "").trim()));
  // Each offering's slot number: its place among ALL the items (advancedItems), not in this list — the dedupe above drops the home
  // page's featured copies that advancedItems keeps, so the two lists differ once a product is on two pages.
  const allItems = advancedItems(of ?? card);
  const itemNo = (p: object, name: string, kind: AdvItem["kind"], i: number) => {
    const at = allItems.findIndex((a) => a.item === p);
    const k = at >= 0 ? at : allItems.findIndex((a) => a.kind === kind && a.item.name.trim().toLowerCase() === name.trim().toLowerCase());
    return k >= 0 ? k + 1 : i + 1;
  };
  const toOffering = (p: (typeof products)[number], i: number): Offering => ({
    name: p.name.trim(), desc: (p.desc ?? "").trim() || undefined, price: priceText(p.price) || undefined, mrp: priceText(p.mrp) || undefined,
    badge: (p.badge ?? "").trim() || undefined,
    images: [...(p.images ?? []), ...(p.imageUrl ? [p.imageUrl] : [])].filter((u, i, a) => u && a.indexOf(u) === i),
    slug: slugOf.get(p), no: itemNo(p, p.name, "product", i),
    ...((p.ctaLabel ?? "").trim() ? { cta: p.ctaLabel!.trim() } : {}),
    ...((p.category ?? "").trim() ? { category: p.category!.trim() } : {}),
  });
  // A services block whose first item starts "1. " is the owner's steps ("how it works"), not an offering.
  const isSteps = (b: Extract<CardBlock, { kind: "services" }>) => /^\s*1[.)]\s/.test(b.items[0]?.name ?? "");
  const serviceBlocks = all("services");
  const services = once(serviceBlocks.filter((b) => !isSteps(b)).flatMap((b) => b.items).filter((s) => (s.name ?? "").trim()));
  const steps = serviceBlocks.filter(isSteps).flatMap((b) => b.items).filter((s) => (s.name ?? "").trim()).slice(0, 6).map((s) => ({ name: unstep(s.name), desc: (s.desc ?? "").trim() }));
  const cat = catalogOf(card);
  const catHead = cat ? { ...(cat.kicker ? { kicker: cat.kicker } : {}), ...(cat.line ? { lede: cat.line } : {}), ...(cat.count ? { home: cat.count } : {}) } : {};
  const offerings: SiteContent["offerings"] = products.length
    ? { kind: "products", title: prodBlocks[0]?.title?.trim() || (hi ? "हमारे प्रोडक्ट" : "Our products"), items: products.slice(0, 9).map(toOffering), total: products.length, ...catHead }
    : services.length
      ? { kind: "services", title: serviceBlocks.find((b) => !isSteps(b))?.title?.trim() || (hi ? "हमारी सेवाएँ" : "What we do"), items: services.slice(0, 9).map((s, i) => ({ name: s.name.trim(), desc: (s.desc ?? "").trim() || undefined, images: s.imageUrl ? [s.imageUrl] : [], no: itemNo(s, s.name, "service", i) })), total: services.length, ...catHead }
      : undefined;

  /* ---- about ---- */
  const ab = all("about")[0];
  const aboutText = paras(ab?.body ?? card.about);
  // The About photo is not the banner's own when the shop has other photos (engine test bench, 30 Nov 2026: the build set the cover as
  // the About picture, so one photo stood in the banner, the About and the gallery).
  const bannerPic = [card.coverUrl, card.site?.hero?.imageUrl].filter(Boolean) as string[];
  // Modules C: the album photos the Portfolio draws are its own (lib/module-portfolio.ts): not the About's or the gallery section's again.
  const pfPics = portfolioPhotos(card);
  const others = all("gallery").flatMap((b) => b.images.map((i) => i.url)).filter((u) => u && !bannerPic.includes(u) && !pfPics.has(u));
  const aboutPic = ab?.imageUrl && !(bannerPic.includes(ab.imageUrl) && others.length) ? ab.imageUrl : others.length && ab?.imageUrl ? others[0] : ab?.imageUrl;
  const about: SiteContent["about"] = aboutText.length || aboutPic
    ? { title: ab?.title?.trim() || (hi ? "हमारे बारे में" : "Our story"), paras: aboutText, image: aboutPic || undefined }
    : undefined;

  /* ---- the rest ---- */
  // The products' own photos are drawn with the products: a carousel of product shots (the build's home "catalog") does not also fill
  // the gallery (engine test bench, 30 Nov 2026: one product photo in its card, the gallery and the About on the same page).
  const productPics = new Set((offerings?.items ?? []).flatMap((o) => o.images));
  const gallery = [
    ...all("gallery").flatMap((b) => b.images.map((i) => ({ url: i.url ?? "", label: (i.label ?? "").trim() }))),
    ...[...all("carousel"), ...all("image")].flatMap((b) => b.images.map((i) => ({ url: i.url, label: (i.caption ?? "").trim() }))).filter((g) => !productPics.has(g.url)),
  ].filter((g, i, a) => g.url && !pfPics.has(g.url) && a.findIndex((x) => x.url === g.url) === i).slice(0, 9);

  const revItems = all("testimonials").flatMap((b) => b.items).filter((x) => (x.text ?? "").trim());
  // Placeholders (TestimonialItem.sample: the owner's preview only) are drawn in the reviews' place but are never a rating or a count.
  const realRev = revItems.filter((x) => !x.sample);
  // The average and the count are over the rated reviews only: "5, 5 and one with no stars" is 5.0 from 2, not 3.3 from 3.
  const rated = realRev.filter((x) => (Number(x.rating) || 0) >= 1);
  const avg = rated.length ? rated.reduce((s, x) => s + Number(x.rating), 0) / rated.length : 0;
  const reviews = { items: [...(realRev.length ? realRev : revItems)].sort((a, b) => (b.rating - a.rating) || (b.text.length - a.text.length)).slice(0, 3), avg, total: rated.length };

  const faq = all("faq").flatMap((b) => b.items).filter((x) => (x.q ?? "").trim() && (x.a ?? "").trim()).slice(0, 8);

  const loc = all("location").find((b) => (b.address ?? "").trim() || mapOk(b.mapUrl));
  const hrs = all("hours").flatMap((b) => b.rows).filter((r) => (r.day ?? "").trim() && (r.time ?? "").trim()).slice(0, 7);
  const mapLink = card.links.find((l) => l.type === "location" && l.value.trim())?.value.trim() ?? "";
  const visit: SiteContent["visit"] = loc || hrs.length || mapLink
    ? { address: (loc?.address ?? "").trim(), mapUrl: mapOk(loc?.mapUrl) ? loc!.mapUrl!.trim() : mapOk(mapLink) ? mapLink : "", hours: hrs }
    : undefined;

  // The owner's "good to know" line: the first highlights block with 2-6 short items (the basic site's rule).
  const hl = pages.flatMap((p) => p.blocks).find((b): b is Extract<CardBlock, { kind: "highlights" }> => b.kind === "highlights" && !alone.has(b.id) && !b.items.some((x) => (x ?? "").startsWith("✅")));
  // A point the old builder cut at 40 letters mid-word ("…courier delivery acr") is left out, not shown broken.
  const hlItems = (hl?.items ?? []).map((s) => splitGlyph((s ?? "").trim()).text.trim()).filter((t) => t && !(t.length === 40 && /[a-z]$/i.test(t) && !/\s/.test(t.slice(-1))));
  // Filler ("Trusted by many customers") and near-repeats out (lib/site-points.ts); the promise list below repeats none of these.
  const hlClean = cleanPoints(hlItems);
  const highlights0 = hlClean.length >= 2 && hlClean.length <= 8 ? hlClean : [];

  let offer: SiteContent["offer"];
  for (const b of all("offer")) {
    if (!(b.text ?? "").trim()) continue;
    if (b.expires && !Number.isNaN(Date.parse(b.expires)) && Date.parse(b.expires) + 86_400_000 < Date.now()) continue;
    offer = { title: (b.title ?? "").trim(), text: b.text.trim() }; break;
  }

  const photos = [...new Set([
    // With banners of their own (site.hero.slides) the cover is not a site photo: a Shubhora partner's own picture kept showing up as the
    // inset and in the collage of every design (20 Nov 2026).
    ...(card.coverUrl && (card.site?.hero?.slides ?? []).length < 2 ? [card.coverUrl] : []),
    ...(about?.image ? [about.image] : []),
    // The shop's own photos before the products': a section's picture (banner inset, About, bands) then shows the place, and a product
    // photo is not drawn again beside its own card (engine test bench, 30 Nov 2026).
    ...gallery.map((g) => g.url),
    ...(offerings?.items ?? []).map((o) => o.images[0] ?? ""),
  // Shubhora's plan pictures carry their own words and prices ("Dynamic website ₹2,999 a year"): fine on a plan's own tile, but drawn
  // big behind a heading they read as a jumble (live check, 20 Nov 2026: the partner's website in "The Story Scroll").
  ].filter((u) => !!u && !/\/(shubhora-)?plan-[\w-]+\.(jpe?g|png|webp)/i.test(u)))];

  const content: SiteContent = {
    hm, name: hm.name, trade: card.site?.tradeWord?.trim() || tradeLabel(card, hi), city: (card.seo?.city ?? "").trim(),
    facts: trustFacts(card), highlights: highlights0, about, offerings, steps, gallery, reviews, faq, visit, offer, photos,
    ...(picsOf(card) ? { pics: picsOf(card)! } : {}),
  };
  // The about's ticks are the page's first list: the point lists drawn after it (page-more Block) do not say them again.
  pagePointsOnce(content, "about", highlights0);
  return content;
}

/** Which sections have something to say - the renderer draws only these (hero and footer always). */
export function sectionHasContent(key: string, c: SiteContent, hasContact: boolean): boolean {
  switch (key) {
    case "hero": case "footer": return true;
    case "trust": return c.facts.length >= 2;
    case "about": return !!c.about;
    case "services": return !!c.offerings;
    case "gallery": return c.gallery.length >= 1;   // one or two photos get the small gallery (index.tsx), three or more the design's own
    case "proof": return c.reviews.items.length >= 1;
    case "process": return c.steps.length >= 2;
    case "faq": return c.faq.length >= 2;
    case "visit": return !!c.visit;
    case "cta": return hasContact;
    default: return false;
  }
}
