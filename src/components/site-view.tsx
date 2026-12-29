"use client";
// Website mode: the Card document rendered as a real multi-page website.
// One page at a time (nav switches, #slug deep-links), a desktop layout per
// block kind, consecutive same-kind blocks merged into one section, and the
// same visitor-language switch, lightbox, appointment dialog and chat as the
// phone card. Served by /c/<username> on desktop when card.site.enabled.
//
// The home page is COMPOSED (src/lib/site-home.ts): the owner's own home blocks, then previews of the products,
// photos, reviews, FAQ and the map that live on the other pages, each linking to its page. The design — palette,
// fonts, hero layout, corners — comes from card.site.style (src/lib/site-style.ts), with the card's colour and
// look as the fallback, so a website that never chose a style still wears its brand colour.
import { CatalogueStrip } from "@/components/jewellery/catalogue";
import { TodayRate } from "@/components/jewellery/today-rate";
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { firstSentence } from "@/lib/first-sentence";
import { X, Download, Check, FileText, Copy, Play, UserPlus, CalendarClock, Megaphone, Newspaper, LoaderCircle } from "lucide-react";
import type { Card, CardBlock, CardLink, CardPage, ProductItem, SiteLayouts, TestimonialItem } from "@/lib/types";
import { galleryVideos } from "@/lib/youtube";
import { ContactForm, AppointmentBlock, ImageLightbox, PlayMark, TranslateCtx, WelcomePopup, useCardLang, useT, embed, parsePrice, splitGlyph, glyphText, safeMapUrl, pageMeta, type CardBrand } from "@/components/card-view";
import { LinkIcon, linkHref } from "@/components/link-icon";
import { JoinNudge } from "@/components/join-nudge";
import { ShubhoraBar } from "@/components/shubhora-bar";
import { NoticeBar, NoticePopup } from "@/components/notice-view";
import { activeNotice } from "@/lib/notice";
import { FormBlock } from "@/components/form-block";
import { trackView, trackClick } from "@/lib/track";
import { lookOf } from "@/lib/looks";
import { siteDesign } from "@/lib/site-style";
import { tradeMood } from "@/lib/trade-moods";
import { heroModel, stripEmoji, tradeLabel, type HeroModel } from "@/lib/site-hero";
import { Icon, iconFor } from "@/components/site-icons";
import { cardProducts, isProductSlug } from "@/lib/product-page";
import { homeSections, isEmptyBlock, sinceYear, trustFacts, type HomeSection } from "@/lib/site-home";
import { BottomSheet, CountUp, CtaPair, Display, HERO_CSS, HeroPhoto, heroSizes, Kicker, Marquee, OpenNowChip, SMART_CSS, Sub, TrustRow, Wordmark } from "@/components/site-smart";
import { BentoHero, bentoFacts, BENTO_CSS } from "@/components/site-bento";
import { CinematicHero, ParallaxBand, QuoteRotator, CINEMATIC_CSS } from "@/components/site-cinematic";
import { PosterHero, POSTER_CSS } from "@/components/site-poster";
import { WordmarkHero, WORDMARK_CSS } from "@/components/site-wordmark";
import { ShopHero, SHOP_CSS } from "@/components/site-shop";
import { CollageHero, COLLAGE_CSS } from "@/components/site-collage";
import { NoPhotoReel, NOPHOTO_CSS } from "@/components/site-nophoto";
import { BODY_CSS } from "@/components/site-bodies";
import { MID_CSS } from "@/components/site-sections";
import { CAT_TABS_CSS, CategoryTabs, echoes, productCats } from "@/components/site-scenes";
import { BentoAbout, BentoGallery, BentoReviews, BentoServices, ColourBlocks, ColourReviews, LabelWall, BannerAbout, IconTiles, ReviewRow, TileRow, EditorialAbout, MenuServices, NumberedFaq, PullQuote, SceneAbout, SceneRows, SceneStrip, SplitFaq, StaggerGallery, SCENES_CSS } from "@/components/site-scenes";
import type { BlueprintKey } from "@/lib/site-blueprints";
import { aboutLayout, faqLayout, galleryLayout, productsLayout, reviewsLayout, servicesLayout, preferredLayouts, type ProductsLayout } from "@/lib/site-layout";
import { catalogLabel, ctaLabel as recipeCta, recipeFor } from "@/lib/site-recipes";
import { SiteHeader, HEAD_CSS } from "@/components/site-head";
import { flatMenu, headerOf, homePartLive, menuTargets, resolveMenu } from "@/lib/site-header";
import { openLink, scrollToPart } from "@/lib/menu-target";
import { rupeeCommas } from "@/lib/cart";
import { BackToTop, ClosingFacts, FaqAsk, HoursList, PROOF_CSS, ReviewBy, SOCIAL_TYPES, VisitPanel, tidyBlurb } from "@/components/site-proof";
import { AdvancedSite } from "@/components/site-adv";
import { BasicDrafts } from "@/components/site-adv/draft-host";
import { INSTALL_APP_CSS, InstallSiteApp } from "@/components/site-adv/install-app";
import { CardChat } from "@/components/card-chat";
import { premiumOn } from "@/lib/site-premium";
import { activeAdvanced, advancedItems } from "@/lib/site-advanced";

/** The designer's section layouts (card.site.style.layouts), read by the section components below. */

const LayoutCtx = createContext<SiteLayouts | undefined>(undefined);
/** The page's blueprint (docs/website-looks-v2.md): sections draw themselves a little differently on each. */
const BlueprintCtx = createContext<BlueprintKey | undefined>(undefined);
/** True when the page speaks Hindi: the card is written in it, or the visitor switched to it. The section components print their own
 *  UI words ("Details", "% off", "Order"), and only the card's text is translated by the switch (api/translate), so they pick by this. */
const UiHiCtx = createContext(false);

/* ---- slot names (src/lib/site-slots.ts): every word and photo the website draws carries one, for the on-page editor ----
 * `no`: a list entry's number. A product or a service by its place among ALL the site's items (advancedItems order: the card's
 *   pages → product blocks → items, then the services), so it carries the same number on Home, its page and the products page;
 *   a review, a question and a gallery photo by its place among all the card's reviews / questions / gallery photos.
 * `part`: on Home, the first section of each part ("about", "services", "gallery", "proof", "faq", "visit") names its heading by the
 *   part ("about.title"); every other block is named as it is, by its place on its page ("block.3.title").
 * Words the design writes itself ("See all", "Back to top", a count, the QR) carry `data-ui` instead. */
type SlotNames = { no: Map<unknown, number>; part: Map<unknown, string>; block: Map<CardBlock, number> };
const SlotCtx = createContext<SlotNames>({ no: new Map(), part: new Map(), block: new Map() });
/** Words the design writes itself: `data-ui`, not a slot. */
const UI = "ui";
/** A slot name → `data-slot`; UI → `data-ui`; nothing → nothing. */
const S = (name?: string | null): { "data-slot"?: string; "data-ui"?: string } => (name === UI ? { "data-ui": "" } : name ? { "data-slot": name } : {});
/** The home part a block stands for, and the part a pulled preview stands for. */
const KIND_PART: Partial<Record<CardBlock["kind"], string>> = { about: "about", services: "services", product: "services", gallery: "gallery", testimonials: "proof", faq: "faq", location: "visit", hours: "visit" };
const PULLED_PART: Record<string, string> = { featured: "services", gallery: "gallery", reviews: "proof", faq: "faq", visit: "visit" };
function slotNumbers(card: Card): Omit<SlotNames, "part"> {
  const no = new Map<unknown, number>(), block = new Map<CardBlock, number>();
  const svc = new Map<string, number>();
  advancedItems(card).forEach((a, i) => {
    if (a.kind === "service") { svc.set(`${a.page}\n${a.item.name}`, i + 1); return; }
    no.set(a.item, i + 1);
    // A product's own page may hold a copy of the item: its name finds the number too.
    const k = `item:${(a.item.name ?? "").trim().toLowerCase()}`;
    if (!no.has(k)) no.set(k, i + 1);
  });
  let r = 0, f = 0, g = 0;
  for (const pg of card.pages) {
    pg.blocks.forEach((b, i) => {
      block.set(b, i + 1);
      if (pg.hidden) return;
      if (b.kind === "services") for (const s of b.items) { const n = svc.get(`${pg.slug}\n${(s.name ?? "").trim()}`); if (n) no.set(s, n); }
      else if (b.kind === "testimonials") for (const x of b.items) no.set(x, ++r);
      else if (b.kind === "faq") for (const x of b.items) no.set(x, ++f);
      else if (b.kind === "gallery") for (const x of b.images) { no.set(x, ++g); if (x.url && !no.has(`gallery:${x.url}`)) no.set(`gallery:${x.url}`, g); }
    });
  }
  return { no, block };
}
/** A product's number (its own object, else its name). */
const itemNo = (s: SlotNames, p: ProductItem): number | undefined => s.no.get(p) ?? s.no.get(`item:${(p.name ?? "").trim().toLowerCase()}`);
/** A block's own slot names: by its home part ("about.title") when it stands for one, else by its place ("block.3.title"). */
const headOf = (s: SlotNames, block?: CardBlock) => {
  const part = block ? s.part.get(block) : undefined;
  const b = block ? s.block.get(block) : undefined;
  return (f: string): string | undefined => (part ? `${part}.${f}` : b ? `block.${b}.${f}` : undefined);
};
import { localLine, mapPin, pageHref } from "@/lib/seo";

import { Pic as Img, PicAlt, decodePic, picUrl } from "@/components/pic";
import { isPlanArt } from "@/lib/site-quality";
import { SiteLegalLinks } from "@/components/site-legal-links";
import { GalleryBrowser } from "@/components/gallery-browser";
import { asPrograms, galleryInput } from "@/lib/gallery-programs";

/* ---- product photo normaliser ----
 * Cut-out product photos come with wildly different transparent margins (one
 * file is 4:5 with the machine edge-to-edge, the next is square with 20% air),
 * so in equal boxes the machines look different sizes. Trim the transparent
 * margin client-side (alpha only — JPEGs/opaque files are left untouched) so
 * every product fills its box the same way. Cached per URL. */
const trimCache = new Map<string, string>();
function useTrimmed(src?: string) {
  const [out, setOut] = useState<string | undefined>(() => (src && trimCache.get(src)) || src);
  useEffect(() => {
    if (!src) return;
    const hit = trimCache.get(src); if (hit) { setOut(hit); return; }
    let alive = true;
    const img = new Image(); img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const w = img.naturalWidth, h = img.naturalHeight; if (!w || !h) return;
        const sc = Math.min(1, 480 / Math.max(w, h));
        const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w * sc)); c.height = Math.max(1, Math.round(h * sc));
        const ctx = c.getContext("2d", { willReadFrequently: true }); if (!ctx) return;
        ctx.drawImage(img, 0, 0, c.width, c.height);
        const d = ctx.getImageData(0, 0, c.width, c.height).data;
        let minX = c.width, minY = c.height, maxX = -1, maxY = -1;
        for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) { if (d[(y * c.width + x) * 4 + 3] > 24) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; } }
        if (maxX < 0) { trimCache.set(src, src); return; }
        const bw = maxX - minX + 1, bh = maxY - minY + 1;
        if ((bw * bh) / (c.width * c.height) > 0.9) { trimCache.set(src, src); return; } // no real margin — keep the original
        const px = Math.round(bw * 0.04), py = Math.round(bh * 0.04);
        const x0 = Math.max(0, minX - px) / sc, y0 = Math.max(0, minY - py) / sc, x1 = Math.min(c.width, maxX + px + 1) / sc, y1 = Math.min(c.height, maxY + py + 1) / sc;
        const o = document.createElement("canvas"); o.width = Math.round(x1 - x0); o.height = Math.round(y1 - y0);
        o.getContext("2d")?.drawImage(img, x0, y0, x1 - x0, y1 - y0, 0, 0, o.width, o.height);
        const url = o.toDataURL("image/png"); trimCache.set(src, url); if (alive) setOut(url);
      } catch { trimCache.set(src, src); }
    };
    // The margins are measured on a 640px copy from our own optimiser (same origin, ~10x smaller than the upload).
    img.src = picUrl(src, 640);
    return () => { alive = false; };
  }, [src]);
  return out ?? src;
}
/** Product photo that fills its box consistently (see useTrimmed). */
function FitImg({ src, alt, className, eager, sizes, w, slot }: { src: string; alt: string; className?: string; eager?: boolean; sizes?: string; w?: number; slot?: string }) {
  const s = useTrimmed(src);
  return <Img src={s ?? src} alt={alt} className={className} eager={eager} sizes={sizes} w={w} slot={slot} />;
}

const paras = (s?: string | null) => (s ?? "").split(/\n+/).map((x) => x.trim()).filter(Boolean);
const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]";
const CARD_HOVER = "transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 motion-reduce:transform-none motion-reduce:transition-none";
const GROUPED = new Set(["services", "about", "highlights", "cta"]);
/** The three control shapes (docs/premium-look.md §4.4, globals.css `.site`): filled primary, ghost, plain link. */
const BTN = "btn-primary";
const GHOST = "btn-ghost";
const LINK = "btn-link";
/** Class strings the sections share (§4.3): a card is `.s-card` — a line OR a shadow per blueprint, never both. */
const cls = {
  card: "s-card",
  /** The small accent square an icon sits in (address, hours, a step). */
  iconBox: "icon-box",
  /** The small line above a section title. */
  kicker: "kicker",
} as const;

const isEmpty = isEmptyBlock;

/** The "good to know" facilities (§4.1): the first highlights block of the first page, when it has 2–6 short
 *  items — "UPI accepted", "Home delivery", "GST billing" — each stripped of its emoji. */
function goodToKnow(card: Card): string[] {
  const hl = card.pages[0]?.blocks.find((b): b is Extract<CardBlock, { kind: "highlights" }> => b.kind === "highlights" && !b.items.some((x) => (x ?? "").startsWith("✅")));
  const items = (hl?.items ?? []).map((s) => (s ?? "").trim()).filter(Boolean);
  if (items.length < 2 || items.length > 6) return [];
  return items.every((s) => Array.from(splitGlyph(s).text).length <= 28) ? items : [];
}

/** One photo per product, in card order (for the hero mosaic). */
function productPhotos(card: Card): string[] {
  const out: string[] = [];
  // Never from a hidden page (the Shubhora page): its plan pictures are not this business's products.
  for (const pg of card.pages) { if (pg.hidden) continue; for (const b of pg.blocks) if (b.kind === "product") for (const it of b.items) { const u = it.images?.[0] ?? it.imageUrl; if (u && !out.includes(u)) out.push(u); } }
  return out;
}

/** Sections fade up as they scroll into view. Only once JS runs (`js` on the root), so the page is never blank;
 *  whatever is already on screen is marked shown before the first paint, so nothing blinks on load. */
const useIsoLayout = typeof window !== "undefined" ? useLayoutEffect : useEffect;
function useReveal(root: React.RefObject<HTMLDivElement | null>, deps: unknown[]) {
  useIsoLayout(() => {
    const el = root.current; if (!el) return;
    const nodes = Array.from(el.querySelectorAll<HTMLElement>("[data-reveal]:not(.in)"));
    const vh = window.innerHeight || 800;
    for (const n of nodes) if (n.getBoundingClientRect().top < vh * 0.92) n.classList.add("in");
    el.classList.add("js");
    if (!("IntersectionObserver" in window)) { nodes.forEach((n) => n.classList.add("in")); return; }
    const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { (e.target as HTMLElement).classList.add("in"); io.unobserve(e.target); } }, { rootMargin: "0px 0px -8% 0px", threshold: 0.05 });
    nodes.filter((n) => !n.classList.contains("in")).forEach((n) => io.observe(n));
    // Safety nets: whatever has not scrolled into view after a few seconds, or when printing, is shown anyway.
    const all = () => { nodes.forEach((n) => n.classList.add("in")); io.disconnect(); };
    const timer = window.setTimeout(all, 4000);
    window.addEventListener("beforeprint", all);
    return () => { io.disconnect(); window.clearTimeout(timer); window.removeEventListener("beforeprint", all); };
  }, deps);
}

/** One of the owner's recent daily posters, shown on the website's Updates page and the "Latest" strip on Home. */
export type SiteUpdate = { date: string; url: string; title: string; caption?: string | null };
const UPDATES = "updates";

/** Every photo on the website is described by the business in its own words when its section gave none (pic.tsx PicAlt). */
export function SiteView(props: Parameters<typeof SiteViewInner>[0]) {
  const c = props.card;
  const words = [(c.company || c.name || "").trim(), (c.jobTitle ?? "").trim()].filter(Boolean).join(" — ");
  return <PicAlt.Provider value={words}><SiteViewInner {...props} /></PicAlt.Provider>;
}

function SiteViewInner({ card: cardIn, qr, brand, shareUrl, free = false, initialPage, linkBase, joinHandle, nudge = false, shubhora = null, updates = [], unlisted = [], initialLang }: { card: Card; qr: string; brand?: CardBrand | null; shareUrl?: string; free?: boolean; initialPage?: string; linkBase?: string; joinHandle?: string | null; nudge?: boolean; /** The Shubhora strip at the foot (free sites, and paid "Both" sites). */ shubhora?: { joinHref: string; moreHref: string; free?: boolean } | null; updates?: SiteUpdate[];
  /** Pages that are reachable at their own address but are not in the menu — a product's own page. */
  unlisted?: string[];
  /** The visitor language the page opens in (the preview's `?lang=`); unset = the visitor's saved choice. */
  initialLang?: string }) {
  // The website's own banner (site.bannerUrl) stands in for the card's cover everywhere on the website — the hero, the Premium design,
  // the sliding banners — so the two can differ (owner, 13 Nov 2026). No own banner: the card's cover, as before.
  const card = useMemo<Card>(() => (cardIn.site?.bannerUrl ? { ...cardIn, coverUrl: cardIn.site.bannerUrl } : cardIn), [cardIn]);
  // The website wears its own design: palette (or the card's colour), fonts (or the card look's), corners.
  const look = lookOf(card.template);
  const mood = tradeMood(card.seo?.categoryKey);
  const design = siteDesign(card, look, { luxe: mood.luxe, bright: card.site?.hero?.bright });
  const pal = design.palette;
  const theme = pal.mid;                            // fills, accents, --tc
  const ink = design.on;                            // readable ink on a solid `theme` fill
  const hidden = new Set(card.site?.hidden ?? []);
  const hiLang = card.language === "hi";
  // The Updates page is not on the card: it is the owner's recent daily posters, added here when there are any.
  const showUpdates = updates.length > 0 && !hidden.has(UPDATES);
  const pages: CardPage[] = [
    ...card.pages.filter((p) => !hidden.has(p.slug) && (p.slug === "home" || p.blocks.some((b) => !isEmpty(b)))),
    ...(showUpdates ? [{ id: "__updates", slug: UPDATES, label: hiLang ? "अपडेट" : "Updates", blocks: [] as CardBlock[] }] : []),
  ];
  // The home page is the page named "home" wherever it sits (the owner may order the pages as they like), else the first one.
  const first = card.pages.find((p) => p.slug === "home")?.slug ?? card.pages[0]?.slug ?? "home";
  const [active, setActive] = useState(initialPage && pages.some((p) => p.slug === initialPage) ? initialPage : pages.some((p) => p.slug === first) ? first : pages[0]?.slug ?? "home");
  // Every page has its own address (search engines index each one); "#slug" in the editor preview.
  const pageAddr = (slug: string) => (linkBase === undefined ? `#${slug}` : pageHref(linkBase, encodeURIComponent(slug), slug === first));
  // The menu's lines that are no pages (editor → Header): a link, or a part of the home page.
  const menuLines = menuTargets(headerOf(card), (sec) => homePartLive(card, sec));
  const hrefFor = (slug: string) => { const l = menuLines.find((x) => x.id === slug); return l ? l.url ?? pageAddr(first) : pageAddr(slug); };
  const page = pages.find((p) => p.slug === active) ?? pages[0];
  const hero = card.site?.hero;
  // Where the banner's subject is (set at build time, src/lib/media/photo-focus.ts): the crop keeps it in view and
  // the words take the side it leaves empty.
  const heroFocus = hero?.focus && /^\d{1,3}% \d{1,3}%$/.test(hero.focus) ? hero.focus : undefined;
  const links = card.links.filter((l) => l.value.trim());
  const wa = links.find((l) => l.type === "whatsapp");
  const phone = links.find((l) => l.type === "phone");
  // The hero picture is `card.coverUrl` and nothing else (docs/premium-look.md §6 step 0): never hero.imageUrl, a
  // product shot or the logo — a card without a banner gets the type-led hero.
  const heroImg = card.coverUrl || undefined;
  const isHome = page?.slug === "home";
  const MAX_NAV = 6;
  // A product's own page is reached from a product card or from search, never from the menu.
  const unlistedSet = new Set(unlisted);
  // A hidden page (the owner's Shubhora page on a "both" card) opens by its own address only — never from the menu.
  const navPages0 = pages.filter((p) => !unlistedSet.has(p.slug) && !p.hidden);
  // The owner's menu (editor → Header, lib/site-header.ts): its order, its names, the lines left out. This basic header has no
  // dropdowns of its own beyond "More", so a dropdown's pages stand in its place, in order. Nothing stored: the pages as they were.
  const hdr = headerOf(card);
  const navPages = hdr?.menu?.length
    ? [...navPages0.filter((p) => p.slug === first),
       ...flatMenu(resolveMenu([...navPages0.map((p) => ({ id: p.id === "__updates" ? "updates" : p.id, home: p.slug === first, p })), ...menuLines.map((l) => ({ id: l.id, home: false, p: { id: l.id, slug: l.id, label: l.label, blocks: [] } as CardPage }))], hdr)).map(({ entry, label }) => (label ? { ...entry.p, label } : entry.p))]
    : navPages0;
  const navMain = navPages.slice(0, MAX_NAV), navMore = navPages.slice(MAX_NAV);
  const L = useCardLang(card.username, card);
  const t = L.t;
  const hiNow = L.lang === "hi";
  // The hero, as one model (site-hero.ts): kicker, claim, one line, trust row, the two buttons, the picture — in
  // the VISITOR's language, so the language switch re-speaks it.
  // The standard website's sliding banners too (owner, 24 Oct 2026: "standard me bhi 3 banner ka option"): with 2–3 banners
  // (site.hero.slides) the top shows each one's picture and words in turn, every few seconds; never for a visitor who asks for less motion.
  const savedSlides = card.site?.hero?.slides;
  const slides = useMemo(() => (savedSlides ?? []).filter((x) => x && x.headline).slice(0, 3), [savedSlides]);
  const slideBlueprint = card.site?.style?.blueprint;
  const slideMotion = card.site?.style?.motion;
  const [slideAt, setSlideAt] = useState(0);
  useEffect(() => {
    if (slides.length < 2 || slideMotion === "none" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const sizes = heroSizes(slideBlueprint && slideBlueprint !== "cinematic" ? "tile" : "cover");
    let index = 0;
    let busy = false;
    let active = true;
    const timer = window.setInterval(async () => {
      if (busy || document.hidden) return;
      busy = true;
      index = (index + 1) % slides.length;
      try {
        const source = slides[index].imageUrl;
        if (source) await decodePic(source, sizes);
        if (active) setSlideAt(index);
      } catch {
        // Keep the current banner if the next image cannot load.
      } finally {
        busy = false;
      }
    }, 5500);
    return () => { active = false; window.clearInterval(timer); };
  }, [slides, slideBlueprint, slideMotion]);
  const slide = slides.length >= 2 ? slides[slideAt % slides.length] : null;
  const heroCard: Card = slide && card.site ? (() => {
    const h = card.site.hero ?? { headline: "", sub: "" };
    const img = slide.imageUrl || h.imageUrl || card.coverUrl;
    const same = img === (h.imageUrl || card.coverUrl);
    return { ...card, coverUrl: img, site: { ...card.site, hero: { ...h, headline: slide.headline, sub: slide.sub ?? h.sub, ...(img ? { imageUrl: img } : {}), ...(same ? {} : { focus: slide.focus, textSide: undefined, lqip: undefined }) } } };
  })() : card;
  const hm = heroModel(heroCard, L.lang);
  // The inner page header's picture: the page's own first photo (no plan/price artwork), else the first banner.
  const pageHeadPic = ((): string | undefined => {
    if (!page || page.slug === "home") return undefined;
    const skip = (u?: string) => !u || /\/(shubhora-)?plan-[\w-]+\.(jpe?g|png|webp)/i.test(u);
    // Photos only: an "image" block is usually an infographic or a poster, cut badly by a 4:3 frame and repeated just below.
    for (const b of page.blocks.filter((x) => ["about", "story", "services", "showcase", "gallery", "carousel", "product"].includes(x.kind))) {
      const o = b as { imageUrl?: string; posterUrl?: string; images?: { url?: string }[]; items?: { imageUrl?: string; image?: string }[] };
      const found = [o.imageUrl, o.posterUrl, ...(o.images ?? []).map((g) => g.url), ...(o.items ?? []).map((it) => it.imageUrl ?? it.image)].find((u) => !skip(u));
      if (found) return found;
    }
    return slides[0]?.imageUrl || (slides.length ? undefined : heroImg);
  })();
  const pageHeadHint = page && page.slug !== "home" && page.slug !== "contact" ? pageMeta(page, card.language).hint : "";
  const trade = tradeLabel(card, hiNow);
  // The owner's logo in the nav; without one the name stands as a wordmark (the monogram never reaches the website).
  const logo = hm.logo;
  const facts = trustFacts(card, L.lang);
  // A fact the trust row / strip already states ("Since 2015", "4.7★ · 3 reviews") is not repeated below it.
  const factText = facts.map((f) => `${f.value} ${f.label}`.toLowerCase()).join(" ");
  const pills = goodToKnow(card).filter((p) => {
    const txt = splitGlyph(p).text.toLowerCase();
    const year = /\b(?:19|20)\d{2}\b/.exec(txt)?.[0];
    if (year && (factText.includes(year) || hm.trust.since)) return false;
    if (/review|रिव्यू|★/.test(txt) && (factText.includes("★") || hm.trust.rating)) return false;
    return true;
  });
  const mosaic = productPhotos(card).slice(0, 4);
  // The marquee's strip: product photos and the gallery, up to ten, no repeats.
  const strip = [...new Set([...productPhotos(card), ...card.pages.filter((p) => !p.hidden).flatMap((p) => p.blocks).flatMap((b) => (b.kind === "gallery" ? b.images.map((i) => i.url ?? "") : b.kind === "image" || b.kind === "carousel" ? b.images.map((i) => i.url) : [])).filter(Boolean)])].slice(0, 10);
  const motion = card.site?.style?.motion ?? "calm";
  const portrait = card.avatarUrl && card.avatarShape !== "square" ? card.avatarUrl : undefined;
  // The classic hero's shape (HERO_LAYOUTS, §3.6): photo / editorial = the cover; split = words on paper beside the
  // picture; grid / person / stage / minimal / marquee keep their layouts with tokens. A shape the card cannot fill
  // falls to the next: no banner → "ink" (a type-led dark field), never a logo or product shot stretched to fit.
  const layout: ClassicLayout = (() => {
    const l = card.site?.style?.hero;
    const cover = !!hm.photo;
    if (l === "grid" && mosaic.length < 3) return cover ? "photo" : "ink";
    if (l === "person" && !portrait) return cover ? "photo" : "ink";
    if (l === "editorial" && !cover) return "stage";
    if (l === "marquee" && strip.length < 4) return mosaic.length >= 3 ? "grid" : cover ? "photo" : "ink";
    if (l === "photo" || l === "split") return cover ? l : "ink";
    if (l) return l;
    return cover ? "photo" : "ink";
  })();
  const rootRef = useRef<HTMLDivElement>(null);
  // The phone's sticky bar appears only once the hero has left the viewport (§4.9): a sentinel after the hero.
  const heroEnd = useRef<HTMLDivElement>(null);
  const [pastHero, setPastHero] = useState(false);
  useEffect(() => {
    const el = heroEnd.current;
    if (!isHome || !el || !("IntersectionObserver" in window)) { setPastHero(true); return; }
    const io = new IntersectionObserver((es) => { for (const e of es) setPastHero(!e.isIntersecting && e.boundingClientRect.top < 0); }, { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, [isHome, active]);
  // The preview's forced language (`?lang=`): spoken once, after useCardLang read the saved one.
  const setLang = L.setLang;
  useEffect(() => { if (initialLang) setLang(initialLang); }, [initialLang, setLang]);
  // A product tapped on a phone opens in a sheet over the page (site-smart.tsx); on a computer it opens its own page.
  const [sheet, setSheet] = useState<ProductItem | null>(null);
  const openProduct = (p: ProductItem) => setSheet(p);
  const hoursRows = card.pages.filter((p) => !p.hidden).flatMap((p) => p.blocks).find((b): b is Extract<CardBlock, { kind: "hours" }> => b.kind === "hours" && b.rows.length > 0)?.rows;
  // The blueprint (site-blueprints.ts): bento draws a tile board for its hero and a glass nav once scrolled.
  const bp = card.site?.style?.blueprint;
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 24);
    on(); window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  const bento = bp ? bentoFacts(card) : null;
  // One cinematic interlude, using a photo the cover or home sections have yet to show.
  const bandPhoto = isHome && bp === "cinematic" ? (() => {
    const visible = card.pages.filter((p) => !p.hidden);
    const shown = new Set([heroCard.coverUrl]);
    const markShown = (u?: string) => { if (u) shown.add(u); };
    for (const sec of homeSections(card, visible)) {
      if (sec.kind === "featured") sec.items.forEach((it) => markShown(it.images?.[0] ?? it.imageUrl));
      else if (sec.kind === "gallery") sec.images.forEach((i) => markShown(i.url));
      else if (sec.kind === "block") {
        const b = sec.block;
        if (b.kind === "gallery" || b.kind === "image" || b.kind === "carousel") b.images.forEach((i) => markShown(i.url));
        else if (b.kind === "about") markShown(b.imageUrl);
        else if (b.kind === "product") b.items.forEach((it) => markShown(it.images?.[0] ?? it.imageUrl));
      }
    }
    const gallery = visible.flatMap((p) => p.blocks).flatMap((b) => (b.kind === "gallery" || b.kind === "image" || b.kind === "carousel" ? b.images.map((i) => i.url ?? "") : [])).filter(Boolean);
    // A photo, never an explainer graphic or a price card: a blurred "109 crore" chart filled the band (21 Nov 2026).
    return [...strip, ...gallery].find((u) => !shown.has(u) && !isPlanArt(u) && !/\/demo\//.test(u));
  })() : undefined;
  const sinceOf = bp ? sinceYear([...card.pages.flatMap((p) => p.blocks).flatMap((b) => (b.kind === "highlights" ? b.items : [])), card.about ?? "", card.tagline ?? ""]) : null;
  // Announcement bar: shown until its date (IST day), closable for the visit.
  const bar = card.site?.bar;
  const [barClosed, setBarClosed] = useState(false);
  const [barExpired, setBarExpired] = useState(false);
  useEffect(() => {
    if (!bar?.text) return;
    setBarExpired(!!bar.until && bar.until < new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10));
    try { if (sessionStorage.getItem(`site-bar:${card.username}:${bar.text}`)) setBarClosed(true); } catch { /* ignore */ }
  }, [bar?.text, bar?.until, card.username]);
  // The old site.bar is kept for cards that still carry one, but the notice (News, one place) wins when both exist.
  const barLive = !!bar?.text && !barExpired && !activeNotice(card);
  const closeBar = () => { setBarClosed(true); try { sessionStorage.setItem(`site-bar:${card.username}:${bar?.text}`, "1"); } catch { /* ignore */ } };
  const mapLink = links.find((l) => l.type === "location");

  // The owner's own preview ("__preview") is never counted as a visit.
  useEffect(() => { if (!(card.username ?? "").startsWith("__")) trackView(card.username, "site"); }, [card.username]);
  // (A card used to remember its owner as the sponsor of whoever signed up later on this browser. Not any more: a sponsor comes only from a join link
  // that carries it — owner, 17 Oct 2026.)
  useEffect(() => {
    const apply = () => { const s = window.location.hash.slice(1); if (s && pages.some((p) => p.slug === s)) setActive(s); };
    const back = (e: PopStateEvent) => { const s = (e.state as { slug?: string } | null)?.slug; setActive(s && pages.some((p) => p.slug === s) ? s : initialPage ?? pages[0]?.slug ?? "home"); };
    apply(); window.addEventListener("hashchange", apply); if (linkBase !== undefined) window.addEventListener("popstate", back);
    return () => { window.removeEventListener("hashchange", apply); window.removeEventListener("popstate", back); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useReveal(rootRef, [active, card]);
  function go(slug: string) {
    const line = menuLines.find((l) => l.id === slug);
    if (line?.url) { openLink(line.url); return; }
    if (line?.sec) { const away = active !== first; if (away) go(first); scrollToPart(line.sec, away); return; }
    setActive(slug);
    if (typeof history !== "undefined") {
      if (linkBase !== undefined) history.pushState({ slug }, "", hrefFor(slug) + window.location.search);
      else history.replaceState(null, "", slug === "home" ? window.location.pathname + window.location.search : `#${slug}`);
    }
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  }
  // Every WhatsApp button opens with a line that names the business and says the visitor came from the
  // website — the owner knows the lead's source, and the visitor need not think of an opening.
  const waOpen = card.language === "hi" ? `नमस्ते ${hm.name}, मैंने आपकी website देखी — ` : `Hi ${hm.name}, I saw your website — `;
  const offerNow = liveOffer(card);
  const annRef = useRef<HTMLDivElement>(null);
  // The strip's height, for the Full photo look whose header floats over the hero: it sits just under the strip.
  useLayoutEffect(() => {
    const el = annRef.current; const root = el?.parentElement; if (!el || !root) { return; }
    const set = () => root.style.setProperty("--ann-h", `${el.offsetHeight}px`);
    // The strip re-wraps when the web font arrives (two lines become three): watch its size, not only the window's, or the
    // header floating under it ends up over its text (optical "Full photo", 15 Oct 2026 sweep).
    set(); window.addEventListener("resize", set);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(set) : null;
    ro?.observe(el);
    return () => { window.removeEventListener("resize", set); ro?.disconnect(); };
  }, [offerNow?.text]);
  const waHref = (text?: string) => wa ? `https://wa.me/${wa.value.replace(/\D/g, "")}?text=${encodeURIComponent(text ?? waOpen)}` : "#";
  const pageBlocks = (page?.blocks ?? []).filter((b) => !isEmpty(b));
  const lastKind = pageBlocks.at(-1)?.kind;
  const hasAppointment = page?.blocks.some((b) => b.kind === "appointment");

  // Home: the composed section list (own blocks + pulled previews); other pages: their blocks in runs.
  // The hero already shows the trust chips as pills: printing the same five again as a "Why choose us" section
  // read as a mistake next to the real why-us points below it (seen live, 1 Oct 2026).
  const strip0 = goodToKnow(card);
  const pilled = strip0.length ? new Set(strip0.map((x) => x.trim())) : null;
  // The home page pulls previews (products, gallery, reviews, FAQ, visit) from the visible pages only.
  const sections0: HomeSection[] = (isHome ? homeSections(card, pages.filter((p) => !p.hidden)) : pageBlocks.map((b) => ({ key: b.id, kind: "block", block: b } as HomeSection)))
    .filter((s) => !(isHome && pilled && s.kind === "block" && s.block.kind === "highlights"
      && s.block.items.length === pilled.size && s.block.items.every((x) => pilled.has((x ?? "").trim()))));
  // A page that shows products as cards does not show the same product photos again as a photo strip (the build's home "catalog"
  // carousel): those photos are left out of it, and a strip with too few left is not drawn (engine test bench, 30 Nov 2026: a product
  // photo in the banner collage, its card and a carousel on one home page).
  const cardPics = new Set(sections0.flatMap((s) => (s.kind === "featured" ? s.items : s.kind === "block" && s.block.kind === "product" ? s.block.items : [])
    .flatMap((it) => [...(it.images ?? []), ...(it.imageUrl ? [it.imageUrl] : [])])));
  const sections: HomeSection[] = !cardPics.size ? sections0 : sections0.flatMap((s): HomeSection[] => {
    if (s.kind !== "block" || (s.block.kind !== "carousel" && s.block.kind !== "image")) return [s];
    const images = s.block.images.filter((im) => !cardPics.has(im.url));
    if (images.length === s.block.images.length) return [s];
    return images.length >= (s.block.kind === "carousel" ? 2 : 1) ? [{ ...s, block: { ...s.block, images } as CardBlock }] : [];
  });
  const groups: (Exclude<HomeSection, { kind: "block" }> | CardBlock[])[] = [];
  for (const s of sections) {
    if (s.kind !== "block") { groups.push(s); continue; }
    const last = groups[groups.length - 1];
    // The timings and the address next to each other are one "visit" panel (16 Oct 2026), not two stacked sections.
    const visitPair = Array.isArray(last) && last.length === 1 && ((last[0].kind === "hours" && s.block.kind === "location") || (last[0].kind === "location" && s.block.kind === "hours"));
    if (Array.isArray(last) && ((last[0].kind === s.block.kind && GROUPED.has(s.block.kind)) || visitPair)) last.push(s.block); else groups.push([s.block]);
  }
  // The slot names (SlotCtx): the numbers from the card; on Home, the first section of each part is named by that part.
  const slotBase = useMemo(() => slotNumbers(card), [card]);
  const slotParts = new Map<unknown, string>();
  if (isHome) for (const s of sections) {
    const part = s.kind === "block" ? KIND_PART[s.block.kind] : PULLED_PART[s.kind];
    if (part && ![...slotParts.values()].includes(part)) slotParts.set(s.kind === "block" ? s.block : s, part);
  }
  const slots: SlotNames = { ...slotBase, part: slotParts };
  // A hero photo that is a product's or a gallery photo carries that photo's name.
  const photoSlot = (u: string): string | undefined => {
    const it = cardProducts(card).find((x) => (x.item.images?.[0] ?? x.item.imageUrl) === u)?.item;
    const n = it ? itemNo(slots, it) : undefined;
    if (n) return `item.${n}.photo`;
    const g = slots.no.get(`gallery:${u}`);
    return g ? `gallery.${g}.photo` : undefined;
  };
  const runProps = { card, theme, ink, waHref, go, links, hrefFor, openProduct };
  // "More on this website" lists only the pages the home page has NOT already previewed (a products, gallery,
  // reviews or FAQ preview carries its own "see all"; a services block on the home links to its page).
  const previewed = new Set(sections.filter((s) => s.kind !== "block").map((s) => (s as { page: string }).page));
  const homeKinds = new Set((pages.find((p) => p.slug === "home")?.blocks ?? []).map((b) => b.kind));
  const explorePages = navPages.filter((p) => p.slug !== first && !menuLines.some((l) => l.id === p.slug) && p.slug !== "contact" && !previewed.has(p.slug) && !(p.slug === "services" && homeKinds.has("services")));
  // The footer prints each way of reaching the business once: the same number as WhatsApp AND Call was two
  // identical lines, which read as a mistake.
  const digitsOf = (v: string) => (v ?? "").replace(/\D/g, "").slice(-10);
  const sameNumber = !!wa && !!phone && digitsOf(wa.value) === digitsOf(phone.value);
  const footLinks = sameNumber ? links.filter((l) => l.type !== "phone") : links;
  const linkSlot = (l: CardLink) => (["whatsapp", "phone", "email", "website"].includes(l.type) ? `contact.${l.type}` : `contact.${card.links.indexOf(l) + 1}.link`);
  // The footer's "Visit us": the address and the timings the card already states (a real footer carries both — 15 Oct 2026 review).
  const footBlocks = card.pages.filter((p) => !p.hidden).flatMap((p) => p.blocks);
  const footAddress = (footBlocks.find((b): b is Extract<CardBlock, { kind: "location" }> => b.kind === "location" && !!(b.address ?? "").trim())?.address ?? "").trim();
  // A row with the hours inside its day ("Mon–Sat 10am–8pm", nothing in `time`) counts too: the templates and many owners write it so.
  const hoursOk = (r: { day: string; time: string }) => !!(r.day ?? "").trim() && (!!(r.time ?? "").trim() || /\d/.test(r.day));
  const footHours = footBlocks.find((b): b is Extract<CardBlock, { kind: "hours" }> => b.kind === "hours" && b.rows.some(hoursOk))?.rows.filter(hoursOk).slice(0, 7) ?? [];
  // Cut at a sentence or a word, never mid-word (the about text was sliced at 180 characters: "…takes responsib").
  const footBlurb = tidyBlurb((card.tagline ?? "").trim() || (card.about ?? "").trim(), 170);
  const footDir = mapLink ? linkHref(mapLink.type, mapLink.value) : footAddress ? `https://maps.google.com/?q=${encodeURIComponent(footAddress)}` : "";
  const reviewCount = card.pages.filter((p) => !p.hidden).flatMap((p) => p.blocks).flatMap((b) => (b.kind === "testimonials" ? b.items : [])).filter((x) => (x.text ?? "").trim() && !x.sample).length;
  const fontHref = design.fonts.href;
  // The blueprints' small line above the name: the hero model's kicker ("Jeweller · Rewari"), never the slug.
  const eyebrowRole = hm.kicker;
  // The closing band's line: "Talk to us today", whatever the trade or designation (owner, 14 Oct 2026: "yaha koi designation
  // mat rakho"; it had read "Talk to the Founder today"). It was once the designation
  // when the card has a short one (Owner, Founder, Dr., Advocate…); a trade label like "Sweets / bakery" is not a
  // person, so then it is simply "us".
  const ctaTalk = "Talk to us today";

  // The ADVANCED website (Rs 5,999, src/lib/site-advanced.ts): a valid card.site.advanced spec draws the whole website (home, catalogue,
  // an item's own page, about, gallery, contact, updates and the card's other pages) in place of the blueprint, on every page.
  // `active` is the page on screen and `go` opens another (address pushed); AdvancedSite stays mounted between pages, so the language
  // and the header keep their state. Memoised: a new spec object each render would restart the advanced page's reveal observers.
  const adv = useMemo(() => activeAdvanced(card.site, card.username), [card.site, card.username]);
  // The hidden Shubhora page ("Know more" on the Shubhora strip → /shubhora) is not one of the advanced website's pages: the advanced
  // renderer knows only the live pages and drew the HOME page for that address (owner, 1 Dec 2026: "know more se same website open ho
  // rahi hai"). That one address is drawn by the basic page below, as it is on a basic website.
  const shubhoraHidden = active === "shubhora" && card.pages.some((p) => p.slug === "shubhora" && p.hidden);
  if (adv && !shubhoraHidden) return <AdvancedSite card={card} spec={adv} qr={qr} brand={brand} shareUrl={shareUrl} free={free} linkBase={linkBase} joinHandle={joinHandle} nudge={nudge} shubhora={shubhora} initialLang={initialLang} page={active} updates={showUpdates ? updates : []} goto={(slug) => { go(slug); window.scrollTo({ top: 0, behavior: "instant" }); }} hrefFor={hrefFor} />;

  return (
    <TranslateCtx.Provider value={t}><UiHiCtx.Provider value={hiLang || hiNow}><LayoutCtx.Provider value={card.site?.style?.layouts}><BlueprintCtx.Provider value={bp}><SlotCtx.Provider value={slots}>
    {fontHref && <><link rel="preconnect" href="https://fonts.googleapis.com" /><link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" /><link rel="stylesheet" href={fontHref} /></>}
    <style dangerouslySetInnerHTML={{ __html: `@keyframes site-marquee{from{transform:translateX(0)}to{transform:translateX(-50%)}} .site-marquee{animation:site-marquee 48s linear infinite} .site[data-motion="lively"] .site-marquee{animation-duration:28s} .site[data-motion="none"] *,.site[data-motion="none"] *::before,.site[data-motion="none"] *::after{animation:none!important;transition:none!important} .site[data-motion="none"] [data-reveal]{opacity:1!important;transform:none!important} .site-marquee:hover{animation-play-state:paused} .site[data-look]{${design.vars};font-family:var(--font-text,var(--look-body));color:var(--ink)} .site[data-look] h1,.site[data-look] h2,.site[data-look] h3{font-family:var(--font-display,var(--look-head))} .site[data-look] h1,.site[data-look] h2{font-weight:var(--display-w,var(--head-w))} .site[data-look] .rounded-2xl{border-radius:var(--r-card)} .site[data-look] .rounded-xl{border-radius:var(--r-ctl)} .site[data-look] .rounded-3xl{border-radius:var(--r-tile)}${VIEW_CSS}${MID_CSS}${SMART_CSS}${HERO_CSS}${HEAD_CSS}${bp === "bento" ? BENTO_CSS : bp === "cinematic" ? CINEMATIC_CSS : bp === "story" ? POSTER_CSS : bp === "wordmark" ? WORDMARK_CSS : bp === "shop" ? SHOP_CSS : bp === "collage" ? COLLAGE_CSS : ""}${bp ? BODY_CSS[bp] ?? "" : card.site?.style?.hero === "split" ? BODY_CSS.split : ""}${bp === "cinematic" || bp === "wordmark" || bp === "shop" || bp === "collage" || bp === "story" || bp === "bento" ? SCENES_CSS : ""}${CAT_TABS_CSS}${PROOF_CSS}${NOPHOTO_CSS}` }} />
    <div ref={rootRef} lang={L.lang} className="site min-h-screen flex flex-col" data-look={look.key} data-motion={motion} data-home={isHome ? "" : undefined} data-bp={bp ?? (card.site?.style?.hero === "split" ? "split" : undefined)} data-body={card.site?.style?.body} style={{ background: "var(--surface)" }}>

      {/* ---- announcement bar ---- */}
      {barLive && !barClosed && (
        <div className="relative z-30 text-center text-sm font-medium" style={{ background: "var(--accent)", color: "var(--on-accent)" }}>
          <div className="mx-auto flex max-w-6xl items-center justify-center gap-2 px-10 py-2">
            <Megaphone className="h-4 w-4 shrink-0" />
            {bar!.link
              ? <a href={bar!.link} onClick={(e) => { if (bar!.link!.startsWith("#")) { e.preventDefault(); go(bar!.link!.slice(1)); } }} target={bar!.link!.startsWith("#") ? undefined : "_blank"} rel="noreferrer" className="underline-offset-2 hover:underline">{t(bar!.text)}</a>
              : <span>{t(bar!.text)}</span>}
          </div>
          <button type="button" onClick={closeBar} aria-label="Close" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 opacity-80 hover:opacity-100"><X className="h-4 w-4" /></button>
        </div>
      )}

      {offerNow && (
        <div ref={annRef} className="site-ann" role="note">
          {/* One short line (owner, 31 Oct 2026: a strip that ran to five lines on a phone): the title and the first sentence; the whole
              offer is in the Offer section below, and the link opens it on WhatsApp. */}
          <span className="site-ann-full">{t(offerNow.title ? `${offerNow.title}: ${offerNow.text}` : offerNow.text)}</span>
          <span className="site-ann-short">{t(offerNow.title ? `${offerNow.title}: ${firstSentence(offerNow.text)}` : firstSentence(offerNow.text))}</span>
          {wa && <a href={waHref(offerNow.title || offerNow.text)} target="_blank" rel="noreferrer" onClick={() => trackClick(card.username, "site-offer-strip")} data-slot="contact.whatsapp">{hiLang ? "यह ऑफ़र WhatsApp पर पाएँ" : t("Get this offer on WhatsApp")}</a>}
        </div>
      )}

      {/* ---- header (site-head.tsx): wordmark (or the owner's logo) · pages · language · WhatsApp once the hero has scrolled; a full-height menu on phones ---- */}
      <SiteHeader username={card.username} name={hm.name} tradeWord={trade} logo={logo} lang={L.lang} setLang={L.setLang} translating={L.translating} langChoices={L.choices} theme={theme}
        isHome={isHome} scrolled={scrolled} active={active} navMain={navMain} navMore={navMore} allPages={navPages} hrefFor={hrefFor} go={go}
        waHref={wa ? waHref() : undefined} phoneHref={phone ? linkHref(phone.type, phone.value) : undefined} t={t}
        startHref={card.site?.signupNav ? (joinHandle ? `/signup?by=${encodeURIComponent(joinHandle)}` : "/signup") : undefined} />
      {/* The owner's notice — news, an offer, a closure — under the header (src/lib/notice.ts). */}
      <NoticeBar card={card} hi={hiNow} />

      <main className="relative flex-1">
        {isHome && bp === "wordmark" ? (
          <WordmarkHero card={heroCard} hi={L.lang === "hi"} t={t} onBook={go} />
        ) : isHome && bp === "shop" ? (
          <ShopHero card={heroCard} hi={L.lang === "hi"} t={t} onBook={go} facts={bento && offerNow ? { ...bento, offer: undefined } : bento}
            onProduct={(p) => { if (isPhone()) openProduct(p); else { const slug = cardProducts(card).find((x) => x.item === p)?.slug; if (slug) go(slug); } }} />
        ) : isHome && bp === "collage" ? (
          <CollageHero card={heroCard} hi={L.lang === "hi"} t={t} onBook={go} facts={bento} />
        ) : isHome && bp === "story" ? (
          <PosterHero card={heroCard} hi={L.lang === "hi"} t={t} onBook={go} />
        ) : isHome && bp === "cinematic" ? (
          <CinematicHero card={heroCard} hi={hiNow} t={t} clip={card.site?.hero?.video !== false ? bento?.clip : undefined} textSide={hero?.textSide} onBook={go} />
        ) : isHome && bento ? (
          <div className="relative">
            <BentoHero card={heroCard} hi={L.lang === "hi"} t={t} photo={heroCard.coverUrl || heroImg} clip={card.site?.hero?.video !== false ? bento.clip : undefined} focus={heroFocus}
              phone={phone?.value} wa={wa?.value} waHref={waHref} hours={hoursRows} rating={bento.rating} map={bento.map} offer={bento.offer} product={bento.product} onProduct={(p) => { if (isPhone()) openProduct(p); else { const slug = cardProducts(card).find((x) => x.item === p)?.slug; if (slug) go(slug); else openProduct(p); } }}
              since={sinceOf ?? undefined} booking={bento.booking} go={go} eyebrow={eyebrowRole} logo={logo} pills={[]} darkPage={false} />
          </div>
        ) : isHome ? (
          <ClassicHero hm={hm} layout={layout} lang={L.lang} hi={hiNow} t={t} username={card.username} onBook={go} mosaic={mosaic} portrait={portrait} strip={strip} motion={motion} textSide={hero?.textSide} photoSlot={photoSlot} />
        ) : (
          /* ---- page header: the page's name, the business as its kicker, one button ---- */
          <section style={{ background: "var(--paper-2)" }}>
            {/* An inner page opens on its name, a way back home, one button and a picture of what the page holds (plan
                Phase 1): a lone giant word over an empty band read as unfinished. The picture is the page's own first
                image, else the site's first banner. */}
            <div className={`mx-auto max-w-6xl px-5 md:px-6 pt-10 pb-10 md:pt-14 md:pb-12 grid gap-8 items-center ${pageHeadPic ? "md:grid-cols-[minmax(0,1fr)_minmax(0,420px)]" : ""}`}>
              <div className="min-w-0">
                <nav aria-label={hiNow ? "आप यहाँ हैं" : "Breadcrumb"} className="pg-crumb" data-ui="">
                  <a href={hrefFor(first)} onClick={(e) => { e.preventDefault(); go(first); }}>{hiLang ? "होम" : t("Home")}</a>
                  <span aria-hidden>/</span>
                  <span aria-current="page">{t(page?.label ?? "")}</span>
                </nav>
                <Display as="h1" className="mt-3" lang={L.lang} slot="page.title">{t(page?.label ?? "")}</Display>
                {pageHeadHint && <p className="lede mt-3" data-ui="">{t(hm.name)} · {pageHeadHint}</p>}
                {wa && <a href={waHref()} target="_blank" rel="noreferrer" onClick={() => trackClick(card.username, "site-page-whatsapp")} data-slot="contact.whatsapp" className={`${BTN} ${FOCUS} mt-6`}><Icon name="whatsapp" /> {t(hero?.ctaLabel || "WhatsApp")}</a>}
              </div>
              {pageHeadPic && <div className="pg-pic hidden md:block"><Img src={pageHeadPic} alt="" eager className="h-full w-full object-cover" sizes="420px" slot="page.photo" /></div>}
            </div>
          </section>
        )}
        {/* The sticky bar's sentinel: once this line has scrolled above the viewport, the bar comes in. */}
        <div ref={heroEnd} aria-hidden="true" style={{ height: 1, marginTop: -1 }} />

        {isHome && (
          <>
            {/* ---- today's gold / silver rate of a Shubhora Jewellery shop (card.jewelRate, this request only) ---- */}
            {card.jewelRate && <div className="mx-auto max-w-6xl px-5 md:px-6 pt-6"><TodayRate rate={card.jewelRate} accent={card.themeColor} hi={hiNow} /></div>}
            {card.jewelCatalog && <div className="mx-auto max-w-6xl px-5 md:px-6 pt-6"><CatalogueStrip card={card} hi={hiNow} /></div>}
            {/* ---- "good to know" (§4.1): the facilities in one quiet line, hairlines above and below ---- */}
            {pills.length >= 2 && (
              <section className="mx-auto max-w-6xl px-5 md:px-6 pt-6">
                <ul className="gtk" aria-label={hiNow ? "जानने योग्य" : "Good to know"}>
                  {pills.map((s, i) => { const text = stripEmoji(glyphText(s, t).text); const ic = iconFor(s); return <li key={i} {...S(strip0.includes(s) ? `about.${strip0.indexOf(s) + 1}.point` : undefined)}>{ic && <Icon name={ic} />}{text}</li>; })}
                </ul>
              </section>
            )}
            {/* ---- numbers the card itself carries (§4.6): the final number in the HTML, counted up once seen ---- */}
            {facts.length >= 2 && (
              <section className="mx-auto max-w-6xl px-5 md:px-6">
                <div className={`py-8 md:py-10 grid gap-6 ${facts.length === 4 ? "grid-cols-2 md:grid-cols-4" : facts.length === 2 ? "grid-cols-2" : "grid-cols-3"}`}>
                  {facts.map((f, i) => (
                    <div key={i} className={`flex flex-col ${i ? "md:border-l md:border-border md:pl-6" : ""}`} data-slot={`trust.${i + 1}.item`} data-reveal style={{ ["--i" as string]: i } as React.CSSProperties}>
                      <CountUp value={t(f.value)} className="stat" />
                      <span className="mt-1.5 text-[12px] text-muted">{t(f.label)}</span>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}

        {groups.map((g, i) => {
          const next = groups[i + 1];
          const nextIsLink = Array.isArray(next) && next.length === 1 && next[0].kind === "cta" && !next[0].body;
          return (
            <div key={Array.isArray(g) ? g[0].id : g.key} className="contents" data-hk={isHome ? (Array.isArray(g) ? g[0].id : g.key) : undefined}>
              {Array.isArray(g) ? <SiteRun run={g} index={i} {...runProps} /> : <Pulled section={g} index={i} {...runProps} />}
              {bandPhoto && i === 1 && next && !nextIsLink && <ParallaxBand src={bandPhoto} />}
            </div>
          );
        })}

        {/* Bulk and custom orders — a banner for the trades that take them (the leading shop sites carry one). */}
        {isHome && wa && BULK_TRADES.has(card.seo?.categoryKey ?? "") && (
          <section className="mx-auto max-w-6xl px-5 md:px-6 py-10 md:py-14" data-reveal>
            <div className="bulk-banner">
              <div>
                <p className={cls.kicker} data-ui="">{hiLang ? bigWords(card.seo?.categoryKey ?? "").hi : t(bigWords(card.seo?.categoryKey ?? "").en)}</p>
                <h2 className="sec-h2 mt-3" data-ui="">{hiLang ? "कुछ बड़ा सोच रहे हैं?" : t("Planning something bigger?")}</h2>
                <p className="lede" data-ui="">{hiLang ? "बताइए क्या चाहिए और कब तक। हम WhatsApp पर भाव बता देंगे।" : t("Tell us what you need and by when. We reply on WhatsApp with a quote.")}</p>
              </div>
              <a href={waHref(hiLang ? bigWords(card.seo?.categoryKey ?? "").askHi : bigWords(card.seo?.categoryKey ?? "").ask)} target="_blank" rel="noreferrer" className={`btn-primary hero-cta ${FOCUS}`} onClick={() => trackClick(card.username, "site-bulk-quote")} data-slot="contact.whatsapp">
                <Icon name="whatsapp" /><span>{hiLang ? "भाव पूछिए" : t("Request a quote")}</span>
              </a>
            </div>
          </section>
        )}

        {/* Updates — the owner's recent daily posters: the whole page, or the latest three on Home. */}
        {showUpdates && (page?.slug === UPDATES || (isHome && !(card.site?.home?.hidden ?? []).includes(UPDATES))) && (
          <Section wide index={groups.length} theme={theme} eyebrow={hiLang ? "अपडेट" : t("Updates")} title={page?.slug === UPDATES ? (hiLang ? "हमारी ताज़ा अपडेट" : t("Our latest updates")) : (hiLang ? "ताज़ा" : t("Latest from us"))} titleSlot={UI}
            aside={page?.slug !== UPDATES && updates.length > 3 ? <SeeAll href={hrefFor(UPDATES)} go={go} slug={UPDATES}>{hiLang ? "सभी अपडेट" : t("All updates")}</SeeAll> : undefined}>
            <UpdatesGrid items={page?.slug === UPDATES ? updates : updates.slice(0, 3)} waHref={waHref} hasWa={!!wa} username={card.username} hi={hiLang} />
          </Section>
        )}

        {/* Explore — the other pages as tiles at the end of the home page; visitors rarely open the menu on their own. */}
        {/* One lone tile under a heading read as unfinished (QA pass, 16 Oct 2026): the menu and the section's own "see all" already reach it. */}
        {page?.slug === first && explorePages.length > 1 && (
          <section className="mx-auto max-w-6xl px-5 md:px-6 py-14" data-reveal data-ui="">
            <p className={cls.kicker}>{hiLang ? "और देखें" : t("Explore")}</p>
            <h2 className="sec-h2 mt-3 mb-6" data-ui="">{hiLang ? "पूरी वेबसाइट" : t("More on this website")}</h2>
            <div className="fitg" data-n={explorePages.length}>
              {explorePages.map((p) => { const { Icon: PageIcon, hint } = pageMeta(p, card.language); return (
                <a key={p.id} href={hrefFor(p.slug)} onClick={(e) => { e.preventDefault(); go(p.slug); }} className={`group flex items-center gap-4 ${cls.card} p-5 ${CARD_HOVER} ${FOCUS}`}>
                  <span className={cls.iconBox}><PageIcon className="h-5 w-5" /></span>
                  <span className="min-w-0 flex-1"><span className="block text-[16px] font-semibold">{t(p.label)}</span>{hint && <span className="block text-sm text-muted">{hint}</span>}</span>
                  <Icon name="arrow-right" className="text-muted transition-transform group-hover:translate-x-1" />
                </a>
              ); })}
            </div>
          </section>
        )}

        {/* Drafted sections from the kit (Phase 7, docs/kit-grows.md): only on a card that carries them (site.drafts) — nothing otherwise. */}
        {isHome && <BasicDrafts card={card} lang={L.lang} t={t} wa={wa} phone={phone} mapLink={mapLink} waHref={waHref} />}

        {/* A new business has no reviews to show, and no way to collect the first ones: its visitors are asked. */}
        {page?.slug === first && reviewCount < 3 && !(card.site?.home?.hidden ?? []).includes("ask-review") && (
          <section className="mx-auto max-w-6xl px-5 md:px-6 pb-4 pt-10" data-reveal>
            <ReviewInvite username={card.username} business={hm.name} hi={hiLang} />
          </section>
        )}

        {/* closing band (§4.8): an ink field, the wordmark, one primary — skipped when the page already ends on a contact/appointment block */}
        {page?.slug !== "contact" && wa && lastKind !== "contact" && lastKind !== "appointment" && (
          // A floating card, not a full-width stripe (owner, 16 Oct 2026: "footer aur upar wala part touch hai, gap nahi hai"): the page colour shows above, below and
          // at the sides, so the closing band and the footer under it never run into each other.
          <div className="px-4 py-10 md:px-6 md:py-16">
          <section className="hero-dark close-band mx-auto max-w-6xl overflow-hidden rounded-[28px] md:rounded-[40px]" data-reveal style={{ background: "var(--p-foot)", ["--hero-ink" as string]: "var(--p-foot)", ["--hero-text" as string]: "var(--p-foot-ink)", ["--hero-muted" as string]: "color-mix(in srgb, var(--p-foot-ink) 72%, transparent)", color: "var(--p-foot-ink)" } as React.CSSProperties}>
            <div className="mx-auto max-w-6xl px-5 md:px-6 py-16 md:py-24 grid md:grid-cols-[1fr_auto] gap-10 items-end">
              <div className="max-w-xl">
                <Wordmark name={t(hm.name)} lang={L.lang} />
                <h2 className="sec-h2 mt-6" style={{ textWrap: "balance" }} data-ui="">{hiNow ? (hasAppointment ? "खुद आकर देखिए" : "आज हमसे बात कीजिए") : t(hasAppointment ? "Ready to see it for yourself?" : ctaTalk)}</h2>
                <p className="lede" {...S(card.tagline ? "cta.lede" : UI)}>{card.tagline ? t(card.tagline) : hiNow ? "WhatsApp पर आमतौर पर कुछ घंटों में जवाब मिल जाता है।" : t("Usually replies within a few hours on WhatsApp.")}</p>
                <ClosingFacts rows={footHours.length ? footHours : undefined} address={footAddress} dir={footDir} phone={phone?.value} phoneHref={phone ? linkHref(phone.type, phone.value) : undefined} hi={hiNow} />
              </div>
              <div className="hero-ctas">
                <a href={waHref()} target="_blank" rel="noreferrer" onClick={() => trackClick(card.username, "site-cta-whatsapp")} className={`${BTN} ${FOCUS}`} data-kind="whatsapp" data-slot="contact.whatsapp"><Icon name="whatsapp" /> {t(hero?.ctaLabel || "Chat on WhatsApp")}</a>
                {phone && <a href={linkHref(phone.type, phone.value)} onClick={() => trackClick(card.username, "site-cta-phone")} data-slot="contact.phone" className={`${LINK} ${FOCUS}`}>{hiNow ? "कॉल करें" : t("Call")} <Icon name="arrow-right" /></a>}
              </div>
            </div>
          </section>
          </div>
        )}
      </main>

      {/* ---- footer (§4.8): the ink field, the wordmark, the pages and the ways to reach the business ---- */}
      {/* The same ink as the closing band above it (owner, 14 Oct 2026: "footer ka colour contact wali patti me mix ho raha hai"):
          two near-blacks side by side read as a stain, so the footer takes the band's field and a hairline divides them. */}
      <footer className="hero-dark" style={{ background: "var(--p-foot)", borderTop: "1px solid color-mix(in srgb, var(--p-foot-ink) 14%, transparent)", ["--hero-ink" as string]: "var(--p-foot)", ["--hero-text" as string]: "var(--p-foot-ink)", ["--hero-muted" as string]: "color-mix(in srgb, var(--p-foot-ink) 72%, transparent)", color: "var(--p-foot-ink)" } as React.CSSProperties}>
        <div className={`foot-cols mx-auto max-w-6xl px-5 md:px-6 pt-14 pb-10 text-sm ${footAddress || footHours.length > 0 ? "has-visit" : ""}`}>
          <div>
            {logo ? <Img src={logo} alt="" className="h-10 w-auto max-w-[180px] object-contain mb-4 rounded-lg bg-white/90 p-1" w={180} slot="header.logo" /> : <Wordmark name={t(hm.name)} trade={t(trade)} lang={L.lang} className="text-[19px]" />}
            {footBlurb && <p className="mt-4 max-w-md leading-relaxed" style={{ color: "var(--hero-muted)" }} data-slot="footer.lede">{t(footBlurb)}</p>}
            {card.gstin?.trim() && <p className="mt-2 text-xs mono" style={{ color: "var(--hero-muted)" }}>GSTIN {card.gstin.trim()}</p>}
            {/* Social accounts and the website are round icon buttons, not raw URLs in a list. */}
            {footLinks.some((l) => SOCIAL_TYPES.has(l.type) && l.value.trim()) && (
              <div className="foot-social">
                {footLinks.filter((l) => SOCIAL_TYPES.has(l.type) && l.value.trim()).map((l) => (
                  <a key={l.id} href={linkHref(l.type, l.value)} target="_blank" rel="noreferrer" aria-label={`${l.label || l.type}`} title={l.label || l.type} onClick={() => trackClick(card.username, l.type)} className={FOCUS} data-slot={linkSlot(l)}><LinkIcon type={l.type} className="h-[18px] w-[18px]" /></a>
                ))}
              </div>
            )}
            {/* One link, one QR — the same address the phone card carries. */}
            <div className="mt-6 flex items-center gap-4" data-ui="">
              {qr && <Img src={qr} alt="QR code" className="h-20 w-20 rounded-xl bg-white p-1.5" />}
              <div className="space-y-2">
                {qr && <p className="text-xs" style={{ color: "var(--hero-muted)" }}>{hiNow ? "फ़ोन पर खोलने के लिए स्कैन करें" : t("Scan to open this site on your phone")}</p>}
                {shareUrl && <p className="text-xs mono break-all" style={{ color: "var(--hero-muted)" }}>{shareUrl.replace(/^https?:\/\//, "")}</p>}
                <div className="flex flex-wrap gap-2">
                  <a href={`/c/${card.username}/vcf`} onClick={() => trackClick(card.username, "vcard")} className={`${GHOST} btn-xs ${FOCUS}`}><Download className="h-3.5 w-3.5" /> {hiNow ? "कॉन्टैक्ट सेव करें" : t("Save contact")}</a>
                  <a href="?view=card" className={`${GHOST} btn-xs ${FOCUS}`}>{hiNow ? "डिजिटल कार्ड" : t("Digital card")}</a>
                </div>
              </div>
            </div>
          </div>
          <div>
            <p className="kicker" data-ui="">{hiNow ? "पेज" : t("Pages")}</p>
            <ul className="foot-pages mt-4 space-y-2.5">
              {navPages.map((p, i) => <li key={p.id}><a href={hrefFor(p.slug)} onClick={(e) => { e.preventDefault(); go(p.slug); }} data-slot={`footer.${i + 1}.link`} className={`opacity-85 hover:opacity-100 rounded ${FOCUS}`}>{t(p.label)}</a></li>)}
            </ul>
          </div>
          <div>
            <p className="kicker" data-ui="">{hiNow ? "संपर्क" : t("Contact")}</p>
            <ul className="mt-4 space-y-2.5">
              {footLinks.filter((l) => !SOCIAL_TYPES.has(l.type)).map((l) => (
                l.type === "upi"
                  // upi:// does nothing in a desktop browser: the ID is shown to copy, and the link stays for phones.
                  ? <li key={l.id} data-slot={linkSlot(l)}><UpiLine value={l.value} username={card.username} /></li>
                  : <li key={l.id}><a href={linkHref(l.type, l.value, l.type === "whatsapp" ? waOpen : undefined)} target="_blank" rel="noreferrer" onClick={() => trackClick(card.username, l.type)} data-slot={linkSlot(l)} className={`inline-flex items-center gap-2 opacity-85 hover:opacity-100 rounded max-w-full ${FOCUS}`}><LinkIcon type={l.type} className="h-4 w-4 shrink-0" /><span className="truncate max-w-[260px]">{l.value || l.label}</span>{sameNumber && l.type === "whatsapp" && <span className="shrink-0 text-xs opacity-60" data-ui="">· {hiNow ? "WhatsApp और कॉल" : t("WhatsApp & call")}</span>}</a></li>
              ))}
            </ul>
            {localLine(card, hiNow, trade) && <p className="mt-5 text-xs leading-relaxed" style={{ color: "var(--hero-muted)" }} data-ui="">{localLine(card, hiNow, trade)}</p>}
          </div>
          {(footAddress || footHours.length > 0) && (
            <div>
              <p className="kicker" data-ui="">{hiNow ? "हमसे मिलें" : t("Visit us")}</p>
              {footAddress && <p className="mt-4 leading-relaxed opacity-90" data-slot="visit.address">{t(footAddress)}</p>}
              {footDir && footAddress && <a href={footDir} target="_blank" rel="noreferrer" onClick={() => trackClick(card.username, "site-foot-directions")} data-slot="visit.map" className={`mt-2 inline-flex items-center gap-1.5 min-h-8 opacity-85 hover:opacity-100 underline-offset-4 hover:underline ${FOCUS}`}><Icon name="directions" size={15} /> {hiNow ? "रास्ता देखें" : t("Get directions")}</a>}
              {footHours.length > 0 && (
                <div className="mt-4" data-slot="visit.hours">
                  <OpenNowChip rows={footHours} hi={hiNow} tone="dark" className="!text-xs !px-2.5 !py-1" />
                  <div className="foot-hrs"><HoursList rows={footHours} hi={hiNow} dark /></div>
                </div>
              )}
            </div>
          )}
        </div>
        <div style={{ borderTop: "1px solid var(--hero-line)" }}>
          {/* The room under the last line is for the sticky action bar on phones; it sat under <main> before, which left a
              strip of page colour between a dark closing band and the same-coloured footer (15 Oct 2026 sweep). */}
          <div className="mx-auto max-w-6xl px-5 md:px-6 pt-4 pb-[4.5rem] md:pb-4 flex flex-wrap items-center justify-between gap-2 text-xs" style={{ color: "var(--hero-muted)" }} data-ui="">
            <span>© {new Date().getFullYear()} {t(hm.name)}. {hiNow ? "सर्वाधिकार सुरक्षित।" : "All rights reserved."}</span>
            <SiteLegalLinks card={card} href={hrefFor} ui={(en, h) => (hiNow ? h : t(en))} />
            <span className="flex flex-wrap items-center gap-x-5 gap-y-1"><BackToTop hi={hiNow} /><span className="mono">{brand ? (brand.hideBranding ? "" : `Powered by ${brand.name}`) : "Powered by Shubhora"}</span></span>
          </div>
        </div>
      </footer>
      {/* A Premium website in a Standard look keeps its Premium features (owner, 15 Nov 2026: the package decides them, not the design):
          "Get our app" under the footer on the live site, and the "Ask …" AI chat. */}
      {linkBase !== undefined && !free && premiumOn(card) && (
        <><style dangerouslySetInnerHTML={{ __html: INSTALL_APP_CSS }} /><InstallSiteApp name={t(hm.name)} hi={hiNow} accent={theme} onTrack={(k) => trackClick(card.username, k)} /></>
      )}
      {!free && premiumOn(card) && <CardChat username={card.username} name={card.name} theme={theme} />}
      {/* The sticky action bar on phones (§4.9): in only once the hero has scrolled away; the floating bubble is gone. */}
      {/* WhatsApp first and widest, Call second, the map third (16 Oct 2026: one filled action, not three equals). The green is darkened so the white label
          passes contrast (#1faa5c under white was 3.1:1). */}
      {(wa || phone) && (
        <div className="site-bar fixed inset-x-0 bottom-0 z-40 grid gap-px border-t border-border bg-border md:hidden" data-shown={pastHero ? "" : undefined} style={{ gridTemplateColumns: [wa && "1.6fr", phone && "1fr", mapLink && "1fr"].filter(Boolean).join(" "), paddingBottom: "env(safe-area-inset-bottom)" }}>
          {wa && <a href={waHref()} target="_blank" rel="noreferrer" onClick={() => trackClick(card.username, "site-bar-whatsapp")} data-slot="contact.whatsapp" className="flex items-center justify-center gap-2 py-3.5 text-[15px] font-semibold text-white" style={{ background: "color-mix(in srgb, var(--wa) 76%, #000)" }}><Icon name="whatsapp" /> WhatsApp</a>}
          {phone && <a href={linkHref(phone.type, phone.value)} onClick={() => trackClick(card.username, "site-bar-phone")} data-slot="contact.phone" className="flex items-center justify-center gap-2 bg-surface py-3.5 text-sm font-semibold"><Icon name="phone" /> {hiNow ? "कॉल करें" : t("Call")}</a>}
          {mapLink && <a href={linkHref(mapLink.type, mapLink.value)} target="_blank" rel="noreferrer" onClick={() => trackClick(card.username, "site-bar-map")} data-slot="visit.map" aria-label={hiLang ? "रास्ता" : t("Directions")} className="flex items-center justify-center gap-2 bg-surface py-3.5 text-sm font-semibold"><Icon name="directions" /> <span className="max-[400px]:sr-only">{hiLang ? "रास्ता" : t("Directions")}</span></a>}
        </div>
      )}
      <BottomSheet open={!!sheet} onClose={() => setSheet(null)} title={sheet ? t(sheet.name) : undefined}>
        {sheet && <ProductSheetBody p={sheet} card={card} theme={theme} ink={ink} waHref={waHref} hasWa={!!wa} hrefFor={hrefFor} go={(slug) => { setSheet(null); go(slug); }} />}
      </BottomSheet>
      {card.popup?.enabled && linkBase !== undefined && <WelcomePopup card={card} theme={theme} active={active} />}
      {linkBase !== undefined && <NoticePopup card={card} theme={theme} active={active} hi={hiNow} />}
      {/* The "Ask …" AI chat: Premium websites only (above), whichever design they wear. */}
      {nudge && joinHandle && !brand && <JoinNudge username={card.username} href={`/signup?by=${encodeURIComponent(joinHandle)}`} lang={L.lang} page={active} />}
      {shubhora && !brand && active !== "shubhora" && <ShubhoraBar username={card.username} joinHref={shubhora.joinHref} moreHref={shubhora.moreHref} free={shubhora.free !== false} lang={L.lang} aboveBar={!!(phone || wa || mapLink)} />}
    </div>
    </SlotCtx.Provider></BlueprintCtx.Provider></LayoutCtx.Provider></UiHiCtx.Provider></TranslateCtx.Provider>
  );
}

/* ---------- the classic hero (§3.6): one model, eight shapes, tokens only ---------- */
type ClassicLayout = NonNullable<Card["site"]>["style"] extends infer S ? (S extends { hero?: infer H } ? NonNullable<H> : never) | "ink" : never;

/** The hero of a site without a blueprint. `photo` / `editorial` = the cover (the photo full-bleed, the words low
 *  over a bottom scrim); `split` = words on paper beside the picture (4:5, no scrim); `grid` = the product mosaic;
 *  `person` = the portrait; `stage` = centred words, the picture wide under them; `marquee` = centred words over a
 *  slow strip; `minimal` = words only; `ink` = words only on the ink field (no banner). No wash, dots or glow. */
function ClassicHero({ hm, layout, lang, hi, t, username, onBook, mosaic, portrait, strip, motion, textSide, photoSlot }: {
  hm: HeroModel; layout: ClassicLayout; lang: string; hi: boolean; t: (s: string) => string; username: string; onBook: (slug: string) => void;
  mosaic: string[]; portrait?: string; strip: string[]; motion: string; textSide?: "left" | "right" | "center";
  /** The slot name of a product's / gallery photo shown in the mosaic or the strip. */ photoSlot?: (u: string) => string | undefined;
}) {
  const dark = layout === "photo" || layout === "editorial" || layout === "ink";
  const center = layout === "stage" || layout === "marquee" || (dark && textSide === "center");
  const right = dark && textSide === "right";
  const words = (
    <div className="hero-col hero-stagger" data-center={center ? "" : undefined}>
      <Kicker lang={lang}>{t(hm.kicker)}</Kicker>
      <Display lang={lang}>{t(hm.headline)}</Display>
      <Sub lang={lang}>{t(hm.sub)}</Sub>
      <TrustRow trust={hm.trust} hours={hm.hours} hi={hi} />
      {!hm.noCta && <CtaPair primary={hm.primary} secondary={hm.secondary} username={username} secondaryStyle={dark ? "link" : "ghost"} onBook={onBook} />}
    </div>
  );
  if (dark) {
    return (
      <section className={`hero-dark relative overflow-hidden flex items-end ${layout === "editorial" ? "min-h-[86svh]" : layout === "ink" ? "min-h-[64svh]" : "min-h-[78svh]"}`} aria-label={hm.name}>
        {hm.photo && <div className="absolute inset-0"><HeroPhoto photo={hm.photo} clip={hm.clip} clipOn="desktop" crop="cover" priority scrim side={right ? "right" : center ? "center" : "left"} grain kenBurns={motion !== "none"} className="h-full w-full" /></div>}
        {!hm.photo && <i aria-hidden="true" className="hero-grain" />}
        <div className={`relative mx-auto w-full max-w-6xl px-5 md:px-6 pt-32 pb-12 md:pb-20 flex ${right ? "justify-end" : center ? "justify-center" : ""}`}>{words}</div>
      </section>
    );
  }
  const aside = layout === "grid" && mosaic.length >= 3 ? (
    <div className="grid grid-cols-2 gap-3 w-full max-w-[460px] justify-self-center md:justify-self-end hero-ph-in">
      {mosaic.map((u, i) => (
        <div key={u} className={`overflow-hidden rounded-2xl ${i === 0 && mosaic.length === 3 ? "col-span-2 aspect-[2/1]" : "aspect-square"}`} style={{ background: "var(--paper-2)" }}>
          <Img src={u} alt="" className="h-full w-full object-cover" eager priority={i === 0} sizes={i === 0 && mosaic.length === 3 ? "(min-width: 768px) 460px, 100vw" : "(min-width: 768px) 230px, 50vw"} slot={photoSlot?.(u)} />
        </div>
      ))}
    </div>
  ) : layout === "person" && portrait ? (
    <div className="relative h-[300px] w-[300px] md:h-[380px] md:w-[380px] overflow-hidden rounded-3xl justify-self-center md:justify-self-end hero-ph-in" style={{ background: "var(--paper-2)" }}>
      <Img src={portrait} alt={hm.name} className="h-full w-full object-cover" priority sizes="(min-width: 768px) 380px, 300px" slot="owner.photo" />
    </div>
  ) : layout === "split" && hm.photo ? (
    <div className="relative w-full max-h-[56svh] md:max-h-none aspect-[4/5] overflow-hidden rounded-3xl justify-self-center md:justify-self-end"><HeroPhoto photo={hm.photo} crop="split" priority className="h-full w-full" /></div>
  ) : null;
  const wide = (layout === "stage" || layout === "minimal") && hm.photo ? (
    <div className="relative mt-12 aspect-[16/9] overflow-hidden rounded-3xl"><HeroPhoto photo={hm.photo} crop="cover" priority lazy={false} className="h-full w-full" /></div>
  ) : null;
  return (
    <section className="relative overflow-hidden" aria-label={hm.name} style={{ background: "var(--paper)" }}>
      <div className={`relative mx-auto w-full max-w-6xl px-5 md:px-6 ${center ? "pt-16 pb-10 md:pt-24 md:pb-12 text-center" : `py-16 md:py-24 grid gap-10 items-center ${aside ? (layout === "split" ? "md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]" : "md:grid-cols-[1.15fr_1fr]") : ""}`}`}>
        {layout === "split" && aside && <div className="md:hidden">{aside}</div>}
        <div className={center ? "mx-auto flex justify-center" : ""}>{words}</div>
        {aside && <div className={layout === "split" ? "max-md:hidden" : ""}>{aside}</div>}
        {wide}
      </div>
      {layout === "marquee" && strip.length >= 4 && (
        <div className="relative mt-4 pb-16 overflow-hidden" style={{ maskImage: "linear-gradient(90deg, transparent, black 8%, black 92%, transparent)", WebkitMaskImage: "linear-gradient(90deg, transparent, black 8%, black 92%, transparent)" }}>
          <div className="site-marquee flex w-max gap-4 px-2">
            {[...strip, ...strip].map((u, i) => (
              <div key={`${u}-${i}`} className={`h-[200px] md:h-[260px] shrink-0 overflow-hidden rounded-2xl ${i % 3 === 1 ? "w-[300px] md:w-[380px]" : "w-[200px] md:w-[240px]"}`} style={{ background: "var(--paper-2)" }}>
                <Img src={u} alt="" className="h-full w-full object-cover" eager={i < 4} sizes="380px" slot={photoSlot?.(u)} />
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

/* ---------- section shell (§4.2): kicker + H2 + lede, alternating paper, the band an ink field ---------- */
function Section({ title, eyebrow, lead, aside, wide = false, narrow = false, index = 0, tone = "auto", tight = false, children, className = "", titleSlot, eyebrowSlot = UI, leadSlot = UI }: {
  title?: string; eyebrow?: string; lead?: string; aside?: React.ReactNode; wide?: boolean; narrow?: boolean; index?: number;
  /** The heading's slot names (lib/site-slots.ts). The small line above and the line under are the design's own words (data-ui)
   *  unless the owner wrote them. */
  titleSlot?: string; eyebrowSlot?: string; leadSlot?: string;
  /** "band": the ink field with light text — one dark stretch breaks a long paper page. "auto": paper / paper-2. */
  tone?: "auto" | "band";
  /** A section of short lines (why-us ticks, steps) does not need a full-height stretch around it. */
  tight?: boolean;
  children: React.ReactNode; theme?: string; className?: string;
}) {
  const band = tone === "band";
  return (
    <section className={`${band ? "hero-dark relative overflow-hidden" : ""} ${className}`} data-reveal data-m2={index % 2} data-m3={index % 3} style={band ? undefined : index % 2 ? { background: "var(--paper-2)" } : { background: "var(--paper)" }}>
      {band && <i aria-hidden="true" className="hero-grain" />}
      <div className={`site-section-inner relative mx-auto px-5 md:px-6 ${tight ? "py-12 md:py-16" : "sec-pad"} ${narrow ? "max-w-2xl" : wide ? "max-w-6xl" : "max-w-3xl"}`}>
        {(title || eyebrow || lead) && (
          <div className={`site-section-head ${tight ? "mb-8" : "mb-10 md:mb-12"} flex flex-wrap items-end justify-between gap-6`}>
            <div className="max-w-2xl">
              {eyebrow && <p className={cls.kicker} {...S(eyebrowSlot)}>{eyebrow}</p>}
              {title && <h2 className={`sec-h2 ${eyebrow ? "mt-3" : ""}`} {...S(titleSlot)}>{title}</h2>}
              {lead && <p className="lede" {...S(leadSlot)}>{lead}</p>}
            </div>
            {aside}
          </div>
        )}
        <div className="site-section-content">{children}</div>
      </div>
    </section>
  );
}

/** The sections' own rules (§4), inlined with the tokens: the "good to know" line, section type, cards, products,
 *  reviews, the sticky bar's entrance. Everything else is the shared `.site` block in globals.css. */
const VIEW_CSS = `
.site .site-section-content{display:contents}
.site .gtk{display:flex;flex-wrap:wrap;gap:var(--s2) var(--s5);padding:var(--s3) 0;margin:0;list-style:none;border-top:1px solid var(--line);border-bottom:1px solid var(--line);font-size:var(--t-meta);font-weight:500;color:var(--muted)}
.site .gtk li{display:inline-flex;align-items:center;gap:.45em}.site .gtk svg{color:var(--accent);flex:none}
.site .stat{font-family:var(--font-display,var(--look-head));font-size:clamp(20px,5.6vw,var(--t-stat));white-space:nowrap;line-height:1;letter-spacing:-.01em;font-weight:var(--display-w,var(--head-w,600));font-variant-numeric:lining-nums tabular-nums;color:var(--ink)}
.site .sec-pad{padding-block:var(--section-pad)}
.site .pg-crumb{display:flex;flex-wrap:wrap;align-items:center;gap:.5rem;font-size:13px;font-weight:600;color:var(--muted)}
.site .pg-crumb a{color:var(--accent);text-decoration:none}.site .pg-crumb a:hover{text-decoration:underline}
@media (max-width:640px){.site .pg-crumb a{display:inline-flex;align-items:center;min-height:40px}}
.site .pg-pic{aspect-ratio:4/3;overflow:hidden;border-radius:24px;box-shadow:0 24px 60px -24px rgba(15,23,42,.35)}
/* Card grids that never leave one card alone on a row (plan Phase 1): 3 across on desktop, a 2-card tail shares
   the row, a single tail card sits in the middle, 4 cards make a 2x2. data-n carries the count. */
.site .showcase-grid>*{min-width:0;overflow-wrap:anywhere}
@media (min-width:320px) and (max-width:639.98px){
 .site .fitg.showcase-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:.75rem}
 .site .showcase-grid>:last-child:nth-child(odd){grid-column:1/-1}
 .site .showcase-grid>:last-child:nth-child(odd) img{max-height:12rem}
}
.site .fitg{display:grid;gap:var(--fg,1.25rem);grid-template-columns:minmax(0,1fr)}
@media (min-width:640px) and (max-width:1023.98px){.site .fitg{grid-template-columns:repeat(2,minmax(0,1fr))}.site .fitg>:last-child:nth-child(odd){grid-column:1/-1;justify-self:center;width:calc((100% - var(--fg,1.25rem))/2)}}
@media (min-width:1024px){.site .fitg{grid-template-columns:repeat(6,minmax(0,1fr))}.site .fitg>*{grid-column:span 2}
 .site .fitg>:last-child:nth-child(3n+1){grid-column:3/span 2}
 .site .fitg>:nth-last-child(2):nth-child(3n+1),.site .fitg>:last-child:nth-child(3n+2){grid-column:span 3}
 .site .fitg[data-n="4"]>:nth-child(n){grid-column:span 3}
 .site .fitg[data-n="1"]>:nth-child(n){grid-column:2/span 4}}
/* Story sections, one composition per style */
.site .sst-tag{display:inline-block;align-self:flex-start;margin-bottom:.55rem;padding:.25rem .65rem;border-radius:999px;background:color-mix(in srgb,var(--accent) 18%,var(--paper));color:var(--ink);font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase}
.site .sst-pic{width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:14px;margin-bottom:var(--s3,1rem)}
.site .sst-stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--s4,1.5rem);margin:0;padding:0;list-style:none}
@media (min-width:768px){.site .sst-stats{grid-template-columns:repeat(4,minmax(0,1fr))}}
.site .sst-stats li{display:flex;flex-direction:column;gap:.4rem;padding-top:var(--s3,1rem);border-top:1px solid var(--hero-line,rgba(255,255,255,.2))}
.site .sst-stats b{font-family:var(--font-display,var(--look-head,inherit));font-size:clamp(1.9rem,4vw,3rem);line-height:1;font-weight:700;color:var(--hero-text,#fff)}
.site .sst-stats span{font-size:var(--t-meta,14px);color:var(--hero-muted,rgba(255,255,255,.75))}
.site .sst-split{display:grid;gap:var(--s4,1.5rem);align-items:stretch}
@media (min-width:1024px){.site .sst-split{grid-template-columns:1fr auto 1.2fr}}
.site .sst-before,.site .sst-after>div{display:flex;flex-direction:column;padding:clamp(1.25rem,2.4vw,2rem);border-radius:20px;border:1px solid var(--line)}
.site .sst-before{background:var(--paper)}.site .sst-before b{color:var(--muted)}
.site .sst-after{display:grid;gap:var(--s3,1rem)}
/* Tinted from the page colour, so a dark look gets a dark tint: on Full Photo the light card held light words (21 Nov 2026). */
.site .sst-after>div{background:color-mix(in srgb,var(--accent) 16%,var(--paper));border-color:transparent}
.site .sst-split b{font-family:var(--font-display,var(--look-head,inherit));font-size:1.35rem;line-height:1.2;font-weight:700}
.site .sst-split ul{margin:.7rem 0 0;padding-left:1.1rem;list-style:disc;color:var(--muted);font-size:15px;line-height:1.75}
.site .sst-arrow{display:none}
@media (min-width:1024px){.site .sst-arrow{display:grid;place-items:center;font-size:2rem;color:var(--accent)}}
.site .sst-flow{position:relative;display:grid;gap:var(--s4,1.5rem);margin:0;padding:0;list-style:none}
@media (min-width:1024px){.site .sst-flow{grid-template-columns:repeat(var(--n,4),minmax(0,1fr))}.site .sst-flow::before{content:"";position:absolute;left:22px;right:calc((100% - (var(--n,4) - 1) * var(--s4,1.5rem)) / var(--n,4) - 22px);top:22px;height:2px;background:linear-gradient(90deg,var(--accent),var(--accent-soft))}}
.site .sst-flow li{position:relative;display:flex;flex-direction:column;gap:.45rem}
@media (max-width:1023.98px){.site .sst-flow::before{content:"";position:absolute;left:21px;top:22px;bottom:22px;width:2px;background:linear-gradient(180deg,var(--accent),var(--accent-soft))}.site .sst-flow li{padding-left:62px;min-height:44px;justify-content:center}.site .sst-flow .sst-num{position:absolute;left:0;top:0}}
.site .sst-num{position:relative;z-index:1;display:grid;place-items:center;width:44px;height:44px;border-radius:50%;color:#fff;font-weight:700;box-shadow:0 0 0 6px var(--paper)}
.site section[data-m2="1"] .sst-num{box-shadow:0 0 0 6px var(--paper-2)}
.site .sst-flow .sst-pic{margin:.4rem 0 0}
.site .sst-flow b{font-family:var(--font-display,var(--look-head,inherit));font-size:1.12rem;line-height:1.25;font-weight:700}
.site .sst-flow p{margin:0;color:var(--muted);font-size:15px;line-height:1.55;max-width:34ch}
.site .sst-bento{display:grid;gap:var(--s4,1.25rem);margin:0;padding:0;list-style:none}
@media (min-width:1024px){.site .sst-bento{grid-template-columns:repeat(6,minmax(0,1fr));grid-auto-rows:minmax(150px,auto)}
 .site .sst-bento>li{grid-column:span 3;grid-row:span 2}
 .site .sst-bento>li:nth-child(4n+1),.site .sst-bento>li:nth-child(4n+4){grid-column:span 4}
 .site .sst-bento>li:nth-child(4n+2),.site .sst-bento>li:nth-child(4n+3){grid-column:span 2}
 .site .sst-bento>li:last-child:nth-child(4n+1),.site .sst-bento>li:last-child:nth-child(4n+3){grid-column:1/-1}
 .site .sst-bento>li:last-child:nth-child(4n+2){grid-column:span 2}
 .site .sst-bento>li:nth-last-child(2):nth-child(4n+1){grid-column:span 4}}
.site .sst-bento>li{position:relative;display:flex;flex-direction:column;justify-content:flex-end;min-height:250px;overflow:hidden;border:1px solid var(--line);border-radius:20px;background:var(--paper-2);transition:transform .2s ease,box-shadow .2s ease}
.site .sst-bento>li:hover{transform:translateY(-3px);box-shadow:0 18px 40px rgba(15,23,42,.12)}
.site .sst-bento .sst-bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transition:transform .7s ease}
.site .sst-bento>li:hover .sst-bg{transform:scale(1.04)}
.site .sst-bento>li.has-pic::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,0) 35%,rgba(0,0,0,.74) 100%)}
.site .sst-copy{position:relative;z-index:1;padding:clamp(1.25rem,2.4vw,1.75rem)}
.site .sst-bento>li.has-pic b,.site .sst-bento>li.has-pic p{color:#fff}
.site .sst-bento>li.has-pic .sst-tag{background:rgba(255,255,255,.18);color:#fff}
.site .sst-bento b{display:block;font-family:var(--font-display,var(--look-head,inherit));font-size:1.35rem;line-height:1.15;font-weight:700}
.site .sst-bento p{margin:.4rem 0 0;color:var(--muted);font-size:15px;line-height:1.5;max-width:46ch}
@media (prefers-reduced-motion:reduce){.site .sst-bento>li,.site .sst-bento .sst-bg{transition:none}}
/* The header is a near-solid bar: at 70% the headings scrolling under it showed through and overlapped the menu (owner, 14 Oct 2026). */
.site header.site-head.glass{background:color-mix(in srgb,var(--paper) 99%,transparent)}
.site .site-ann{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:4px 14px;padding:9px 16px;background:var(--accent);color:var(--on-accent);font-size:13px;line-height:1.35;text-align:center}
.site .site-ann a{color:inherit;font-weight:700;text-decoration:underline;text-underline-offset:3px;white-space:nowrap}
.site .site-ann .site-ann-short{display:none}
@media (max-width:640px){.site .site-ann{padding:8px 14px;font-size:12.5px}.site .site-ann .site-ann-full{display:none}.site .site-ann .site-ann-short{display:inline}}
.site .bulk-banner{display:grid;gap:var(--s5);align-items:center;padding:var(--s6) var(--s5);border-radius:var(--r-tile);background:var(--p-soft);border:1px solid var(--line)}
.site .bulk-banner .lede{margin-top:var(--s3);max-width:46ch}
@media (min-width:768px){.site .bulk-banner{grid-template-columns:1fr auto;padding:var(--s7)}}
.site .sec-h2{font-family:var(--font-display,var(--look-head));font-size:var(--t-h2);line-height:1.05;letter-spacing:-.015em;font-weight:var(--display-w,var(--head-w,600));margin:0;text-wrap:balance}
.site .lede{margin:var(--s4) 0 0;font-size:var(--t-sub);line-height:1.45;color:var(--muted);max-width:52ch;text-wrap:pretty}
.site .hero-dark .lede{color:var(--hero-muted)}
.site .hero-dark .hero-wordmark small{color:var(--hero-muted)}
.site .hero-col{display:flex;flex-direction:column;align-items:flex-start;gap:var(--s4);max-width:var(--hero-col)}
.site .hero-col[data-center]{align-items:center;text-align:center}
.site .hero-col .display{margin-top:var(--s1)}.site .hero-col .hero-ctas{margin-top:var(--s3)}
.site .hero-col .hero-sub{color:var(--muted)}.site .hero-dark .hero-col .hero-sub{color:var(--hero-text)}
.site .icon-box{display:grid;place-items:center;width:40px;height:40px;flex:none;border-radius:var(--r-ctl);background:var(--accent-soft);color:var(--accent)}
.site .hero-dark .icon-box{background:rgba(255,255,255,.1);color:var(--hero-text)}
.site .btn-sm{min-height:40px;padding:0 var(--s4);font-size:14px}.site .btn-xs{min-height:32px;padding:0 var(--s3);font-size:12px;gap:.35rem}
.site .hero-dark .btn-xs{border-color:var(--hero-line);color:var(--hero-text)}
.site .num{font-variant-numeric:tabular-nums lining-nums}
.site .p-img{position:relative;aspect-ratio:4/5;background:var(--paper-2);overflow:hidden}
.site .p-ph{position:absolute;inset:0;display:grid;place-items:center;font-family:var(--font-display,var(--look-head));font-size:72px;color:var(--ink);opacity:.2}
.site .p-name{font-size:15px;font-weight:500;line-height:1.35}.site .p-price{font-size:15px;font-weight:600;font-variant-numeric:tabular-nums lining-nums}
.site .p-wa{display:inline-flex;align-items:center;gap:.4em;font-size:13px;font-weight:600;color:var(--ink);text-decoration:none}.site .p-wa svg{color:var(--wa)}.site .p-wa:hover{text-decoration:underline;text-underline-offset:.2em}
.site .rev-q{margin:0;font-family:var(--font-display,var(--look-head));font-style:italic;font-weight:400;font-size:26px;line-height:1.3;letter-spacing:0;text-wrap:pretty}
.site .rev-rule{display:block;width:40px;height:1px;background:var(--accent)}
.site .rev-name{font-size:13px;font-weight:500;color:var(--muted)}
.site .stars{display:inline-flex;gap:2px;color:var(--star)}.site .stars [data-off]{color:var(--line)}
.site .faq{border-top:1px solid var(--line)}.site .faq details{border-bottom:1px solid var(--line)}
.site .faq summary{display:flex;align-items:center;justify-content:space-between;gap:var(--s4);cursor:pointer;list-style:none;padding:var(--s4) 0;font-size:16px;font-weight:600}
.site .faq summary::-webkit-details-marker{display:none}.site .faq details[open] summary svg{transform:rotate(180deg)}.site .faq summary svg{flex:none;color:var(--muted);transition:transform .2s}
.site .faq p{margin:0;padding:0 0 var(--s5);font-size:var(--t-body);line-height:var(--body-lh);color:var(--muted);max-width:65ch}
.site .site-bar{transform:translateY(110%)}.site .site-bar[data-shown]{transform:none}
`;

/** "See all 12 products →" — the link from a home preview to its page. */
function SeeAll({ href, go, slug, children }: { href: string; go: (s: string) => void; slug: string; children: React.ReactNode }) {
  return <a href={href} onClick={(e) => { e.preventDefault(); go(slug); }} className={`${LINK} ${FOCUS}`} data-ui="">{children} <Icon name="arrow-right" /></a>;
}

/** Recent daily posters as cards: picture, date, the caption's first lines, share on WhatsApp. */
function UpdatesGrid({ items, waHref, hasWa, username, hi }: { items: SiteUpdate[]; waHref: (t?: string) => string; hasWa: boolean; username: string; hi: boolean }) {
  const t = useT();
  const [zoom, setZoom] = useState<Zoom>(null);
  const clean = (c?: string | null) => (c ?? "").replace(/#[\w\u0900-\u097F]+/g, "").replace(/https?:\/\/\S+/g, "").replace(/\s+/g, " ").trim();
  return (
    <>
      <div className="fitg" data-n={items.length}>
        {items.map((u, i) => {
          const text = clean(u.caption);
          const d = new Date(`${u.date}T00:00:00+05:30`);
          return (
            <article key={u.url} className={`overflow-hidden ${cls.card} ${CARD_HOVER}`}>
              <button type="button" onClick={() => setZoom({ images: items.map((x) => x.url), i, alt: u.title })} className={`block w-full cursor-zoom-in ${FOCUS}`}><Img src={u.url} alt={u.title} className="aspect-[4/5] w-full object-cover" eager={i < 3} sizes="(min-width: 1024px) 360px, (min-width: 640px) 50vw, 100vw" slot={`update.${i + 1}.photo`} /></button>
              <div className="p-5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted" data-ui=""><Newspaper className="mr-1 inline h-3.5 w-3.5" />{d.toLocaleDateString(hi ? "hi-IN" : "en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" })}</p>
                <h3 className="mt-1 text-[16px] font-semibold" data-slot={`update.${i + 1}.title`}>{t(u.title)}</h3>
                {text && <p className="mt-1.5 text-sm leading-relaxed text-muted line-clamp-3" data-slot={`update.${i + 1}.text`}>{t(text.slice(0, 220))}</p>}
                {hasWa && <a href={waHref(`Hi, I saw your update "${u.title}"`)} target="_blank" rel="noreferrer" onClick={() => trackClick(username, "site-update-whatsapp")} data-slot="contact.whatsapp" className={`p-wa mt-3 ${FOCUS}`}><Icon name="whatsapp" /> {hi ? "पूछें" : t("Ask about this")}</a>}
              </div>
            </article>
          );
        })}
      </div>
      {zoom && <ImageLightbox images={zoom.images} index={zoom.i} onIndex={(i) => setZoom({ ...zoom, i })} onClose={() => setZoom(null)} alt={zoom.alt} />}
    </>
  );
}

/** What the trade calls its things — "Menu", "Treatments", "Packages", "Courses" — so a clinic's packages are not
 *  captioned PRODUCTS (review, 13 Oct 2026). From the trade's recipe (site-recipes.ts); "Products" for a shop. */
function catalogWord(card: Pick<Card, "seo">, hi: boolean): string {
  return catalogLabel(recipeFor(card.seo?.categoryKey ?? "").catalog, hi ? "hi" : "en", card.seo?.categoryKey);
}
/** "All 8 services" / "सभी 8 सेवाएँ". The "work" word is a sentence ("What I do"), which read "All 8 what i do". */
function seeAllCatalog(card: Pick<Card, "seo">, total: number, hi: boolean, title = ""): string {
  // "What I do" and "Our work" are phrases, not nouns: "All 8 our work" read as a mistake over a builder's packages (15 Oct 2026 sweep).
  // The section's own one-word name stands in ("Our Properties" → "All 8 properties"); else "items".
  const word = recipeFor(card.seo?.categoryKey ?? "").catalog;
  if (word === "work" || word === "projects") {
    const noun = title.trim().replace(/^our\s+/i, "");
    return hi ? `सभी ${total} काम` : `All ${total} ${/^[A-Za-z]+$/.test(noun) ? noun.toLowerCase() : "items"}`;
  }
  return hi ? `सभी ${total} ${catalogWord(card, true)}` : `All ${total} ${catalogWord(card, false).toLowerCase()}`;
}
/** The small caption above a section title, per block kind (skipped when it would repeat the title). */
/** The offer the owner set (an "offer" block with text, not past its date), for the strip above the header: the leading
 *  shop sites carry theirs there ("Flat ₹100 off · free delivery"), not only in a band half way down the page. */
function liveOffer(card: Card): { title: string; text: string } | null {
  for (const pg of card.pages) {
    if (pg.hidden) continue;
    for (const b of pg.blocks) {
      if (b.kind !== "offer" || !(b.text ?? "").trim()) continue;
      if (b.expires && !Number.isNaN(Date.parse(b.expires)) && Date.parse(b.expires) + 86_400_000 < Date.now()) continue;
      return { title: (b.title ?? "").trim(), text: b.text.trim() };
    }
  }
  return null;
}
/** Trades that take big or custom orders: they get the "Planning something bigger?" banner (Haldiram's "Planning bulk gifting?"). */
/** The caption and the WhatsApp opening of the "Planning something bigger?" banner: a builder or an event planner takes bigger
 *  projects, not "bulk orders" (15 Oct 2026 sweep: builder sites carried "Bulk & custom orders"). */
const PROJECT_TRADES = new Set(["builder", "interior", "photography", "event", "wedding"]);
function bigWords(cat: string): { en: string; hi: string; ask: string; askHi: string } {
  return PROJECT_TRADES.has(cat)
    ? { en: "Bigger projects", hi: "बड़े प्रोजेक्ट", ask: "Hello, I would like a quote for a bigger project.", askHi: "नमस्ते, मुझे एक बड़े प्रोजेक्ट का भाव चाहिए।" }
    : { en: "Bulk & custom orders", hi: "बड़े और ख़ास ऑर्डर", ask: "Hello, I would like a quote for a bulk / custom order.", askHi: "नमस्ते, मुझे बड़े / ख़ास ऑर्डर का भाव चाहिए।" };
}
const BULK_TRADES = new Set(["sweets", "catering", "garments", "textile", "furniture", "interior", "printing", "gift", "event", "wedding", "florist", "tailor", "builder", "manufacturer", "wholesale", "cleanprod", "hardware", "tiffin", "cafe", "restaurant", "photography", "jewellery"]);

/** One quiet line under a section's heading, the way the leading sites set one under "Ready made hampers" (review, 14
 *  Oct 2026): it says what the visitor can do or expect, in plain words, so a heading is never left alone. */
const LEDES: Partial<Record<CardBlock["kind"], [string, string]>> = {
  product: ["Tap any one to ask about it or order on WhatsApp.", "किसी पर भी टैप करके पूछिए या WhatsApp पर ऑर्डर कीजिए।"],
  services: ["What we do for you, in plain words.", "हम आपके लिए क्या करते हैं, सीधे शब्दों में।"],
  gallery: ["A closer look. Tap a photo to see it bigger.", "क़रीब से देखिए। बड़ा देखने के लिए फ़ोटो पर टैप कीजिए।"],
  testimonials: ["In our customers' own words.", "हमारे ग्राहकों के अपने शब्दों में।"],
  faq: ["Quick answers before you ask.", "पूछने से पहले ही जवाब।"],
  highlights: ["What you can count on.", "जिन बातों पर आप भरोसा कर सकते हैं।"],
};
/** The catalogue's line says what the button does for THIS trade: a school's "classes" are asked about, a clinic's are booked, not "ordered". */
const PRODUCT_LEDE: Partial<Record<string, [string, string]>> = {
  enquire: ["Tap any one to ask about it on WhatsApp.", "किसी पर भी टैप करके WhatsApp पर पूछिए।"],
  book: ["Tap any one to ask or book it on WhatsApp.", "किसी पर भी टैप करके WhatsApp पर पूछिए या बुक कीजिए।"],
  join: ["Tap any one to ask about it on WhatsApp.", "किसी पर भी टैप करके WhatsApp पर पूछिए।"],
  visit: ["Tap any one to ask about it on WhatsApp.", "किसी पर भी टैप करके WhatsApp पर पूछिए।"],
};
const ledeFor = (kind: CardBlock["kind"], hi: boolean, cta?: string): string | undefined => (kind === "product" && cta ? PRODUCT_LEDE[cta] : undefined)?.[hi ? 1 : 0] ?? LEDES[kind]?.[hi ? 1 : 0];

function eyebrowFor(kind: CardBlock["kind"], title: string, hi: boolean, catalog?: string): string | undefined {
  const map: Partial<Record<CardBlock["kind"], [string, string]>> = {
    product: [catalog ?? "Products", catalog ?? "प्रोडक्ट"], services: ["Services", "सेवाएँ"], highlights: ["Why us", "क्यों चुनें"], testimonials: ["Reviews", "रिव्यू"], faq: ["FAQ", "सवाल-जवाब"],
    gallery: ["Gallery", "गैलरी"], image: ["Pictures", "चित्र"], carousel: ["Pictures", "चित्र"], video: ["Watch", "देखिए"], location: ["Find us", "पता"], hours: ["Timings", "समय"], contact: ["Contact", "संपर्क"],
    showcase: ["Showcase", "शोकेस"], compare: ["Compare", "तुलना"], pdf: ["Download", "डाउनलोड"],
  };
  const e = map[kind]?.[hi ? 1 : 0];
  if (!e) return undefined;
  // "WHY US" belongs over a "why" heading only; over "What residents get" it is a second, wrong heading.
  if (kind === "highlights" && !/^(why|क्यों|हमें क्यों)/i.test(title.trim())) return undefined;
  const a = title.trim().toLowerCase(), b = e.toLowerCase();
  return a === b || a.startsWith(b) || (a.length < 22 && b.includes(a)) ? undefined : e;
}

/** "Been here? Tell others" — the first reviews of a new business. What a visitor writes is saved for the
 *  owner to approve; nothing appears on the card until they do. */
function ReviewInvite({ username, business, hi }: { username: string; business: string; hi: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [rating, setRating] = useState(5);
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [text, setText] = useState("");
  const [trap, setTrap] = useState("");
  const L = (en: string, h: string) => (hi ? h : t(en));

  async function send() {
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/card/review", { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ username, name, city, text, rating, website: trap }) });
      const j = await r.json().catch(() => ({ ok: false }));
      if (!j.ok) { setErr(j.error || L("Could not send just now.", "अभी भेज नहीं पाए।")); return; }
      setSent(true);
    } catch { setErr(L("Could not send just now.", "अभी भेज नहीं पाए।")); }
    finally { setBusy(false); }
  }

  const field = "w-full rounded-xl border border-border bg-surface px-4 py-3 text-[15px] outline-none focus:border-[var(--accent)]";
  return (
    <div className={`${cls.card} p-7 md:p-9`} data-ui="">
      {sent ? (
        <div className="flex items-start gap-3">
          <span className={cls.iconBox}><Icon name="check" /></span>
          <div>
            <h2 className="text-xl tracking-tight">{L("Thank you!", "धन्यवाद!")}</h2>
            <p className="mt-1 text-[15px] text-muted">{L(`${business} will see your words and put them on this page.`, `${business} आपकी बात देखकर इसी page पर लगाएँगे।`)}</p>
          </div>
        </div>
      ) : !open ? (
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div>
            <p className={cls.kicker}>{L("Your words", "आपकी राय")}</p>
            <h2 className="mt-3 text-[24px] md:text-[28px] tracking-tight">{L("Been here? Tell others.", "यहाँ आ चुके हैं? दूसरों को बताइए।")}</h2>
            <p className="mt-2 text-[15px] text-muted max-w-xl">{L("A line from you helps the next customer decide. It goes up once the owner has seen it.", "आपकी दो लाइनें अगले ग्राहक का फ़ैसला आसान कर देंगी। मालिक के देखने के बाद यहाँ लग जाएँगी।")}</p>
          </div>
          <button type="button" onClick={() => setOpen(true)} className={`${GHOST} ${FOCUS}`}>
            <Icon name="star" /> {L("Write a review", "Review लिखें")}
          </button>
        </div>
      ) : (
        <div className="grid gap-4 md:max-w-2xl">
          <h2 className="text-[24px] tracking-tight">{L(`How was ${business}?`, `${business} कैसा लगा?`)}</h2>
          <span className="inline-flex gap-1">
            {[1, 2, 3, 4, 5].map((i) => (
              <button key={i} type="button" onClick={() => setRating(i)} aria-label={`${i}`} className={`rounded ${FOCUS}`}>
                <Icon name="star" size={30} fill={i <= rating} style={{ color: i <= rating ? "var(--star)" : "var(--line)" }} />
              </button>
            ))}
          </span>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={300} placeholder={L("What was good? (2-3 lines)", "क्या अच्छा लगा? (2–3 लाइन)")} className={field} />
          <div className="grid gap-4 sm:grid-cols-2">
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder={L("Your name", "आपका नाम")} className={field} />
            <input value={city} onChange={(e) => setCity(e.target.value)} maxLength={40} placeholder={L("Your city (optional)", "आपका शहर (optional)")} className={field} />
          </div>
          <input value={trap} onChange={(e) => setTrap(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
          {err && <p role="alert" className="text-sm text-danger">{err}</p>}
          {!err && !busy && (!name.trim() || text.trim().length < 10) && (
            <p className="text-sm text-muted">{!name.trim() && text.trim().length < 10 ? L("To send: write at least 10 letters and add your name.", "भेजने के लिए: कम से कम 10 अक्षर लिखें और अपना नाम डालें।") : text.trim().length < 10 ? L("Write at least 10 letters about your visit to send.", "भेजने के लिए अपने अनुभव के बारे में कम से कम 10 अक्षर लिखें।") : L("Add your name to send.", "भेजने के लिए अपना नाम डालें।")}</p>
          )}
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={send} disabled={busy || !name.trim() || text.trim().length < 10} className={`${BTN} disabled:opacity-60 ${FOCUS}`}>
              {busy && <LoaderCircle className="h-4 w-4 animate-spin" />}{L("Send", "भेजें")}
            </button>
            <button type="button" onClick={() => setOpen(false)} className={`${GHOST} ${FOCUS}`}>{L("Cancel", "रहने दें")}</button>
          </div>
          <p className="text-xs text-muted">{L("Your review is sent to the owner and appears here once they approve it.", "आपकी समीक्षा मालिक के पास जाएगी और उनके मंज़ूर करने पर यहाँ दिखेगी।")}</p>
        </div>
      )}
    </div>
  );
}

/** A UPI ID that can actually be used from a computer: tap on a phone, copy on a desktop. */
function UpiLine({ value, username }: { value: string; username: string }) {
  const uiHi = useContext(UiHiCtx);
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard?.writeText(value).then(() => { setCopied(true); trackClick(username, "upi-copy"); setTimeout(() => setCopied(false), 1600); }).catch(() => undefined);
  };
  return (
    <span className="inline-flex items-center gap-2 max-w-full">
      <a href={linkHref("upi", value)} onClick={() => trackClick(username, "upi")} className={`inline-flex items-center gap-2 opacity-85 hover:opacity-100 rounded max-w-full ${FOCUS}`}>
        <LinkIcon type="upi" className="h-4 w-4 shrink-0" /><span className="truncate max-w-[200px] mono">{value}</span>
      </a>
      <button type="button" onClick={copy} className={`${GHOST} btn-xs shrink-0 ${FOCUS}`}>
        {copied ? (uiHi ? "कॉपी हो गया" : "Copied") : uiHi ? "कॉपी करें" : "Copy"}
      </button>
    </span>
  );
}

/** Five line stars (site-icons), the accent for the ones that count — never #f5b301. */
function Stars({ n, size = 14 }: { n: number; size?: number }) {
  return <span className="stars" aria-label={`${n} out of 5`}>{[1, 2, 3, 4, 5].map((i) => <Icon key={i} name="star" size={size} fill={i <= n} data-off={i <= n ? undefined : ""} />)}</span>;
}

type RunProps = { run: CardBlock[]; index: number; card: Card; theme: string; ink: string; waHref: (t?: string) => string; go: (slug: string) => void; links: Card["links"]; hrefFor: (slug: string) => string;
  /** Opens a product in the bottom sheet (phones) instead of its own page. */ openProduct?: (p: ProductItem) => void };

/** A run of consecutive same-kind blocks (or a single block) → one section. */
function SiteRun(p: RunProps) {
  const { run, index, theme } = p;
  const t = useT();
  const sn = useContext(SlotCtx);
  const hi = p.card.language === "hi";
  const first = run[0];
  if (run.length === 1) return <SiteBlock {...p} block={first} />;
  switch (first.kind) {
    case "services": {
      const list = run as Extract<CardBlock, { kind: "services" }>[];
      return (
        <Section wide index={index} theme={theme} eyebrow={eyebrowFor("services", list[0].title, hi)} title={t(list[0].title)} titleSlot={headOf(sn, list[0])("title")}>
          {list.map((b, bi) => (
            <div key={b.id} className={bi ? "mt-14" : ""}>
              {bi > 0 && <h3 className="text-xl font-semibold tracking-tight mb-6" {...S(headOf(sn, b)("title"))}>{t(b.title)}</h3>}
              <ServicesGrid items={b.items} />
            </div>
          ))}
        </Section>
      );
    }
    case "about": {
      const list = run as Extract<CardBlock, { kind: "about" }>[];
      const withImg = list.filter((b) => b.imageUrl);
      return (
        <Section wide index={index} theme={theme}>
          {withImg.length > 0 && <div className="mb-12"><AboutBody block={withImg[0]} hi={hi} index={index} /></div>}
          <div className={`grid gap-8 ${list.filter((b) => !b.imageUrl || b !== withImg[0]).length > 1 ? "md:grid-cols-2" : ""}`}>
            {list.filter((b) => b !== withImg[0]).map((b) => (
              <div key={b.id} className={`${cls.card} p-8`}>
                <h2 className="text-[22px] tracking-tight" {...S(headOf(sn, b)("title"))}>{t(b.title)}</h2>
                <div className="mt-4 space-y-4 text-[15px] leading-relaxed text-muted" {...S(headOf(sn, b)("text"))}>{paras(b.body).map((x, i) => <p key={i}>{t(x)}</p>)}</div>
              </div>
            ))}
          </div>
        </Section>
      );
    }
    case "hours":
    case "location": {
      const loc = run.find((b): b is Extract<CardBlock, { kind: "location" }> => b.kind === "location");
      const hrs = run.find((b): b is Extract<CardBlock, { kind: "hours" }> => b.kind === "hours");
      return <VisitBlock loc={loc} hrs={hrs} index={index} theme={theme} card={p.card} links={p.links} waHref={p.waHref} />;
    }
    case "highlights": {
      const list = run as Extract<CardBlock, { kind: "highlights" }>[];
      return (
        <Section wide index={index} theme={theme} tight eyebrow={eyebrowFor("highlights", list[0].title, hi)} title={t(list[0].title)} titleSlot={headOf(sn, list[0])("title")}>
          {list.map((b, bi) => (
            <div key={b.id} className={bi ? "mt-12" : ""}>
              {bi > 0 && <h3 className="text-xl font-semibold tracking-tight mb-6" {...S(headOf(sn, b)("title"))}>{t(b.title)}</h3>}
              <HighlightsGrid items={b.items} theme={theme} slotOf={(k) => headOf(sn, b)(`${k}.item`)} />
            </div>
          ))}
        </Section>
      );
    }
    case "cta": {
      const list = run as Extract<CardBlock, { kind: "cta" }>[];
      return (
        <Section wide index={index} theme={theme}>
          <div className={`grid gap-5 ${list.length >= 3 ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
            {list.map((b) => <CtaCard key={b.id} block={b} card={p.card} theme={theme} ink={p.ink} go={p.go} />)}
          </div>
        </Section>
      );
    }
    default:
      return <>{run.map((b) => <SiteBlock key={b.id} {...p} block={b} />)}</>;
  }
}

function ServicesGrid({ items, askHref }: { items: { name: string; desc: string }[]; askHref?: string }) {
  const prefs = useContext(LayoutCtx);
  const uiHi = useContext(UiHiCtx);
  const t = useT();
  const sn = useContext(SlotCtx);
  const list = items.filter((s) => s.name.trim());
  const bp = useContext(BlueprintCtx);
  const layout = preferredLayouts(prefs, { services: list.length }).services ?? servicesLayout(list);
  const name = (s: { name: string }) => t(s.name.replace(/^\d+[.)]\s*/, ""));
  // A service is numbered by its place among all the site's items (SlotCtx).
  const iS = (s: object, f: string) => { const n = sn.no.get(s); return n ? `item.${n}.${f}` : undefined; };
  if (bp === "cinematic" && list.length <= 8) return <SceneRows items={list} t={t} />;
  if (bp === "wordmark") return <MenuServices items={list} t={t} />;
  if ((bp === "shop" || bp === "collage") && list.length >= 3 && list.length <= 12) return <IconTiles items={list} t={t} />;
  if (bp === "story" && list.length >= 3 && list.length <= 12) return <ColourBlocks items={list} t={t} />;
  if (bp === "bento" && list.length >= 3 && list.length <= 12) return <BentoServices items={list} t={t} ask={askHref ? { href: askHref, title: uiHi ? "कुछ और चाहिए?" : t("Need something else?"), line: uiHi ? "WhatsApp पर पूछें" : t("Ask us on WhatsApp") } : undefined} />;
  // One or two services: a full-width row each, with room for the whole description.
  if (layout === "rows") {
    return (
      <div className="divide-y divide-border border-t border-border">
        {list.map((s, i) => (
          <div key={i} className="grid gap-4 py-9 md:grid-cols-[96px_1fr] md:gap-8 items-start">
            <span className="stat text-[40px] md:text-[52px]" style={{ color: "var(--accent)" }} data-ui="">{String(i + 1).padStart(2, "0")}</span>
            <div>
              <h3 className="text-[22px] md:text-[26px] font-semibold tracking-tight leading-tight" {...S(iS(s, "name"))}>{name(s)}</h3>
              {s.desc && <p className="mt-3 text-[17px] text-muted leading-relaxed max-w-[62ch]" {...S(iS(s, "line"))}>{t(s.desc)}</p>}
            </div>
          </div>
        ))}
      </div>
    );
  }
  // A long list (a clinic's seven treatments): two tidy columns, a tick each, not a wall of cards.
  if (layout === "list") {
    return (
      <div className="grid md:grid-cols-2 gap-x-12 md:border-t md:border-border">
        {list.map((s, i) => (
          <div key={i} className="flex items-start gap-4 border-b border-border py-5">
            <span className="mt-0.5 shrink-0" style={{ color: "var(--accent)" }}><Icon name="check" size={18} /></span>
            <div>
              <h3 className="text-[16px] font-semibold leading-snug" {...S(iS(s, "name"))}>{name(s)}</h3>
              {s.desc && <p className="mt-1 text-[14px] text-muted leading-relaxed" {...S(iS(s, "line"))}>{t(s.desc)}</p>}
            </div>
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="fitg" data-n={list.length}>
      {list.map((s, i) => (
        <div key={i} className={`${cls.card} p-7 ${CARD_HOVER}`}>
          <span className="num text-[12px] font-semibold tracking-[.12em]" style={{ color: "var(--accent)" }} data-ui="">{String(i + 1).padStart(2, "0")}</span>
          <h3 className="mt-4 text-[17px] font-semibold" {...S(iS(s, "name"))}>{name(s)}</h3>
          {s.desc && <p className="mt-2 text-[15px] text-muted leading-relaxed" {...S(iS(s, "line"))}>{t(s.desc)}</p>}
        </div>
      ))}
    </div>
  );
}

/** "How it works": numbered circles joined by a line, the step under each — a path a visitor follows. */
function StepsRow({ items }: { items: { name: string; desc: string }[] }) {
  const t = useT();
  const list = items.filter((s) => s.name.trim()).slice(0, 5);
  const cols = list.length >= 4 ? "md:grid-cols-4" : list.length === 3 ? "md:grid-cols-3" : "md:grid-cols-2";
  return (
    <ol className={`relative grid gap-8 ${cols}`}>
      <span aria-hidden="true" className="absolute left-0 right-0 top-6 hidden h-px md:block" style={{ background: "var(--line)" }} />
      {list.map((s, i) => (
        <li key={i} className="relative">
          <span className="relative z-10 grid h-12 w-12 place-items-center rounded-full text-base font-semibold num" style={{ background: "var(--accent)", color: "var(--on-accent)" }} data-ui="">{i + 1}</span>
          <h3 className="mt-5 text-[17px] font-semibold" data-slot={`step.${items.indexOf(s) + 1}.name`}>{t(s.name.replace(/^\d+[.)]\s*/, ""))}</h3>
          {s.desc && <p className="mt-2 text-[15px] text-muted leading-relaxed" data-slot={`step.${items.indexOf(s) + 1}.text`}>{t(s.desc)}</p>}
        </li>
      ))}
    </ol>
  );
}

function HighlightsGrid({ items, theme, band = false, slotOf }: { items: string[]; theme: string; band?: boolean;
  /** The slot name of the k-th point (k from 1, its place in the block's own list). */ slotOf?: (k: number) => string | undefined }) {
  const t = useT();
  void theme;
  const list = items.map((s) => s.trim()).filter(Boolean);
  const nos = items.flatMap((s, k) => ((s ?? "").trim() ? [k + 1] : []));
  // Same split as the phone card; the item is translated whole, then its emoji comes off.
  const short = list.length > 0 && list.every((s) => splitGlyph(s).text.length <= 24);
  // "Why choose us" (every point ticked): a grid of cards with a check, on its own — a row of small pills read
  // as an afterthought and left the section looking empty.
  const ticked = list.length >= 3 && list.every((s) => s.startsWith("✅"));
  if (ticked) {
    return (
      <div className={`grid grid-cols-2 ${list.length === 5 ? "lg:grid-cols-5" : list.length % 3 === 0 || list.length >= 5 ? "lg:grid-cols-3" : "lg:grid-cols-2"} gap-3 md:gap-4 hl-grid`}>
        {list.map((it, i) => { const { text } = glyphText(it, t); return (
          <div key={i} className={`flex items-start gap-2 md:gap-3 px-3 py-3 md:px-5 md:py-4 ${band ? "rounded-2xl" : `${cls.card} ${CARD_HOVER}`}`}
            style={band ? { border: "1px solid var(--hero-line)" } : undefined} {...S(slotOf?.(nos[i]))}>
            <span className="mt-0.5 shrink-0" style={{ color: band ? "var(--hero-text)" : "var(--accent)" }}><Icon name="check" size={18} /></span>
            <span className="text-[15px] font-medium leading-snug">{text}</span>
          </div>
        ); })}
      </div>
    );
  }
  if (short) {
    return (
      <ul className="gtk">
        {list.map((it, i) => { const { text } = glyphText(it, t); const ic = iconFor(it); return <li key={i} {...S(slotOf?.(nos[i]))}>{ic ? <Icon name={ic} /> : <Icon name="check" />}{stripEmoji(text)}</li>; })}
      </ul>
    );
  }
  const cols = list.length <= 2 ? "lg:grid-cols-2" : list.length % 3 === 0 || list.length === 5 ? "lg:grid-cols-3" : "lg:grid-cols-4";
  return (
    <div className={`grid sm:grid-cols-2 ${cols} gap-5`}>
      {list.map((it, i) => { const { text } = glyphText(it, t); return (
        <div key={i} className={`${cls.card} p-6 ${CARD_HOVER}`} {...S(slotOf?.(nos[i]))}>
          <span className={cls.iconBox}><Icon name={iconFor(it) ?? "check"} size={18} /></span>
          <p className="mt-4 font-semibold text-[15px] leading-snug">{stripEmoji(text)}</p>
        </div>
      ); })}
    </div>
  );
}

function AboutBody({ block, hi, index = 0, ask }: { block: Extract<CardBlock, { kind: "about" }>; hi: boolean; index?: number; /** The WhatsApp link: the story ends on one action, not on a paragraph. */ ask?: string }) {
  const prefs = useContext(LayoutCtx);
  const uiHi = useContext(UiHiCtx);
  const t = useT();
  const h = headOf(useContext(SlotCtx), block);
  const chat = ask ? <a href={ask} target="_blank" rel="noreferrer" data-slot="contact.whatsapp" className={`${GHOST} about-ask ${FOCUS}`}><Icon name="whatsapp" /> {uiHi ? "WhatsApp पर बात करें" : t("Chat with us on WhatsApp")}</a> : null;
  const layout = preferredLayouts(prefs, { aboutImage: !!block.imageUrl }).about ?? aboutLayout(block, index);
  // "ABOUT" over "About us" says the same word twice: the caption is left out when the title already starts with it.
  const eyebrow = echoes(hi ? "परिचय" : t("About"), t(block.title)) ? null : <p className={cls.kicker} data-ui="">{hi ? "परिचय" : t("About")}</p>;
  // A short text with no photo: one centred statement, large — not a thin paragraph lost in a wide box.
  if (layout === "statement") {
    return (
      <div className="mx-auto max-w-3xl text-center">
        {eyebrow}
        <h2 className="sec-h2 mt-3" {...S(h("title"))}>{t(block.title)}</h2>
        <span className="rev-rule mx-auto mt-6" />
        <div className="mt-7 space-y-4 text-[21px] md:text-[24px] leading-snug" style={{ fontFamily: "var(--font-display, var(--look-head))" }} {...S(h("text"))}>{paras(block.body).map((x, i) => <p key={i}>{t(x)}</p>)}</div>
        {chat && <div className="mt-8 flex justify-center">{chat}</div>}
      </div>
    );
  }
  // A long text with no photo: the heading holds the left column, the story runs down the right.
  if (layout === "columns") {
    return (
      <div className="grid gap-8 md:grid-cols-[0.8fr_1.4fr] md:gap-16 items-start">
        <div className="md:sticky md:top-24">{eyebrow}<h2 className="sec-h2 mt-3" {...S(h("title"))}>{t(block.title)}</h2>{chat && <div className="mt-6 hidden md:block">{chat}</div>}</div>
        <div className="space-y-5 text-[17px] leading-relaxed text-muted md:border-l md:border-border md:pl-10" {...S(h("text"))}>{paras(block.body).map((x, i) => <p key={i} className={i === 0 ? "text-[19px] text-ink" : ""}>{t(x)}</p>)}{chat && <div className="md:hidden pt-1">{chat}</div>}</div>
      </div>
    );
  }
  const right = layout === "photo-right";
  return (
    <div className={`grid gap-12 items-center ${right ? "md:grid-cols-[1.1fr_0.9fr]" : "md:grid-cols-[0.9fr_1.1fr]"}`}>
      <div className={`relative ${right ? "md:order-2" : ""}`}>
        <Img src={block.imageUrl!} alt="" className="relative w-full h-auto max-h-[520px] object-cover rounded-3xl" sizes="(min-width: 768px) 45vw, 100vw" slot={h("photo")} />
      </div>
      <div>
        {eyebrow}
        <h2 className="sec-h2 mt-3" {...S(h("title"))}>{t(block.title)}</h2>
        <div className="mt-6 space-y-4 text-[17px] leading-relaxed text-muted" {...S(h("text"))}>{paras(block.body).map((x, i) => <p key={i}>{t(x)}</p>)}</div>
        {chat && <div className="mt-7">{chat}</div>}
      </div>
    </div>
  );
}

function CtaCard({ block, card, theme, ink, go }: { block: Extract<CardBlock, { kind: "cta" }>; card: Card; theme: string; ink: string; go: (s: string) => void }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const sep = block.joinUrl.includes("?") ? "&" : "?";
  const link = block.referralCode ? `${block.joinUrl}${sep}ref=${encodeURIComponent(block.referralCode)}` : block.joinUrl;
  const internal = link.startsWith("#");
  const btn = `${BTN} ${FOCUS}`;
  const h = headOf(useContext(SlotCtx), block);
  void theme; void ink;
  return (
    <div className={`${cls.card} p-8 flex flex-col`}>
      {block.title && <h3 className="text-[22px] font-semibold tracking-tight" {...S(h("title"))}>{t(block.title)}</h3>}
      {block.body && <p className={`${block.title ? "mt-2 text-[15px] text-muted" : "text-[20px] font-semibold tracking-tight"} leading-relaxed`} {...S(h("text"))}>{t(block.body)}</p>}
      <div className="mt-auto pt-6 space-y-3">
        {link && (internal
          ? <button type="button" onClick={() => { trackClick(card.username, "cta-join"); go(link.slice(1)); }} className={btn} {...S(h("action"))}>{t(block.joinLabel || "Learn more")}</button>
          : <a href={link} target="_blank" rel="noopener noreferrer" onClick={() => trackClick(card.username, "cta-join")} className={btn} {...S(h("action"))}><UserPlus className="h-4 w-4" /> {t(block.joinLabel || "Join Now")}</a>)}
        {link && block.referralCode && (
          <button type="button" onClick={() => { try { navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* ignore */ } }} data-ui="" className={`w-full flex items-center justify-between gap-2 rounded-xl border border-border px-3 py-2 text-xs text-muted ${FOCUS}`}>
            <span className="truncate">{link}</span><span className="inline-flex items-center gap-1 shrink-0"><Copy className="h-3.5 w-3.5" /> {copied ? "Copied" : "Copy referral link"}</span>
          </button>
        )}
      </div>
    </div>
  );
}

function OfferCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button type="button" onClick={() => { try { navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* ignore */ } }} className={`inline-flex items-center gap-3 rounded-xl border px-5 py-3 text-lg font-semibold mono num ${FOCUS}`} style={{ borderColor: "var(--hero-line)" }}>
      {code}<span className="inline-flex items-center gap-1 text-xs font-semibold"><Copy className="h-4 w-4" /> {copied ? "Copied" : "Copy"}</span>
    </button>
  );
}

/* ---------- product cards (the products page and the home preview) ---------- */
type Zoom = { images: string[]; i: number; alt: string } | null;
const galleryOf = (p: ProductItem) => [...(p.images ?? []), ...(p.imageUrl ? [p.imageUrl] : [])].filter((u, j, a) => u && a.indexOf(u) === j).slice(0, 6);

/** One product on a page of its own: the picture big on the left, everything about it on the right. The grid
 *  card is a teaser; this is the page a visitor lands on from a shared link or from search. */
/** A product line that ends in the price repeats what is printed right beside it. The builder strips this now,
 *  so this is for the cards that were built before it did. */
const descOf = (p: ProductItem) => (p.desc ?? "").replace(/[\s.·—–-]*(?:₹|rs\.?|inr)\s*[\d,]+(?:\.\d{1,2})?(?:\s*\/\s*\w+)?\s*$/i, "").trim();

const isPhone = () => typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches;

/** The product inside the bottom sheet: its detail, with a link to its own page for sharing. */
function ProductSheetBody({ p, card, theme, ink, waHref, hasWa, hrefFor, go }: { p: ProductItem; card: Card; theme: string; ink: string; waHref: (t?: string) => string; hasWa: boolean; hrefFor: (s: string) => string; go: (s: string) => void }) {
  const t = useT();
  const [zoom, setZoom] = useState<Zoom>(null);
  const slug = cardProducts(card).find((x) => x.item === p)?.slug;
  return (
    <div className="pt-2">
      <ProductDetail p={p} card={card} theme={theme} ink={ink} waHref={waHref} hasWa={hasWa} onZoom={setZoom} sheet />
      {slug && <a href={hrefFor(slug)} onClick={(e) => { e.preventDefault(); go(slug); }} className={`${LINK} mt-6 text-sm ${FOCUS}`} data-ui="">{t("Open its page")} <Icon name="arrow-right" /></a>}
      {zoom && <ImageLightbox images={zoom.images} index={zoom.i} onIndex={(i) => setZoom({ ...zoom, i })} onClose={() => setZoom(null)} alt={zoom.alt} />}
    </div>
  );
}

function ProductDetail({ p, card, theme, ink, waHref, hasWa, onZoom, named = false, flip = false, sheet = false }: { p: ProductItem; card: Card; theme: string; ink: string; waHref: (t?: string) => string; hasWa: boolean; onZoom: (z: Zoom) => void; named?: boolean; flip?: boolean; /** In the bottom sheet: a shorter picture, so the price and the button are on the first screen. */ sheet?: boolean }) {
  const t = useT();
  void theme; void ink;
  const gallery = galleryOf(p);
  const mrp = parsePrice(p.mrp), price = parsePrice(p.price);
  const saved = mrp && price && mrp > price ? mrp - price : null;
  const discount = saved && mrp ? Math.round((saved / mrp) * 100) : null;
  const features = (p.features ?? []).filter(Boolean);
  const specs = (p.specs ?? []).filter((x) => x.label || x.value);
  const waText = `Hi ${card.name.split(" ")[0]}, I'm interested in "${p.name}". Please share details.`;
  const uiHi = useContext(UiHiCtx);
  const no = itemNo(useContext(SlotCtx), p);
  const iS = (f: string) => (no ? `item.${no}.${f}` : undefined);
  const phone = card.links.find((l) => l.type === "phone" && l.value.trim());
  // No photo: the details take the page on their own — an empty 4:5 frame with the product's initial in it read as a broken image.
  return (
    <div className={`grid gap-10 items-start ${gallery[0] ? "md:grid-cols-2 md:gap-14" : "max-w-2xl"}`}>
      {gallery[0] && <div className={`grid gap-3 ${flip ? "md:order-2" : ""}`}>
        <div className="p-img rounded-3xl" style={sheet ? { aspectRatio: "4/3" } : undefined}>
          <button type="button" onClick={() => onZoom({ images: gallery, i: 0, alt: p.name })} className={`absolute inset-0 p-8 cursor-zoom-in ${FOCUS}`}><FitImg src={gallery[0]} alt={p.name} className="h-full w-full object-contain" eager sizes="(min-width: 768px) 50vw, 100vw" slot={iS("photo")} /></button>
        </div>
        {gallery.length > 1 && (
          <div className="grid grid-cols-4 gap-3">
            {gallery.slice(1, 5).map((u, j) => (
              <button key={j} type="button" onClick={() => onZoom({ images: gallery, i: j + 1, alt: p.name })} className={`aspect-square overflow-hidden rounded-2xl p-2 ${FOCUS}`} style={{ background: "var(--paper-2)" }}>
                <FitImg src={u} alt="" className="h-full w-full object-contain" w={128} slot={iS("photo")} />
              </button>
            ))}
          </div>
        )}
      </div>}
      <div>
        {/* On a product's own page the heading already carries the name and the price leads; in a showcase the name comes first. */}
        {p.badge && <p className={cls.kicker} {...S(iS("badge"))}>{t(p.badge)}</p>}
        {named && <h3 className={`text-[26px] md:text-[32px] tracking-tight leading-tight ${p.badge ? "mt-3" : ""}`} {...S(iS("name"))}>{t(p.name)}</h3>}
        {(p.price || p.mrp) && (
          <div className={`${named || p.badge ? "mt-4" : ""}`}>
            <p className="num flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[26px] md:text-[30px] font-semibold tracking-tight" {...S(iS("price"))}>
              {p.price || p.mrp}
              {saved && <s className="text-lg text-muted font-normal" aria-label={uiHi ? `पहले ${p.mrp}` : `was ${p.mrp}`}>{p.mrp}</s>}
              {discount && <span className="p-off num self-center" data-ui="">{uiHi ? `${discount}% छूट` : `${discount}% off`}</span>}
            </p>
            {saved && <p className="mt-1.5 text-sm font-medium" style={{ color: "var(--accent)" }} data-ui="">{uiHi ? `आप ₹${saved.toLocaleString("en-IN")} बचाते हैं` : `You save ₹${saved.toLocaleString("en-IN")}`}</p>}
          </div>
        )}
        {descOf(p) && <p className="mt-5 text-[17px] text-muted leading-relaxed" {...S(iS("line"))}>{t(descOf(p))}</p>}
        {features.length > 0 && <ul className="mt-6 space-y-2 text-[16px]">{features.slice(0, 8).map((f, j) => <li key={j} className="flex items-start gap-2.5" {...S(iS(`${(p.features ?? []).indexOf(f) + 1}.feature`))}><Icon name="check" className="mt-1 shrink-0" style={{ color: "var(--accent)" }} />{t(f)}</li>)}</ul>}
        {specs.length > 0 && (
          <dl className="mt-7 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-[15px] border-t border-border pt-5">
            {specs.map((x, j) => <div key={j} className="contents"><dt className="text-muted" {...S(iS(`${(p.specs ?? []).indexOf(x) + 1}.spec`))}>{t(x.label)}</dt><dd className="font-medium" {...S(iS(`${(p.specs ?? []).indexOf(x) + 1}.spec`))}>{t(x.value)}</dd></div>)}
          </dl>
        )}
        {(hasWa || phone) && (
          <div className="mt-8 flex flex-wrap gap-3">
            {hasWa && <a href={waHref(waText)} target="_blank" rel="noreferrer" onClick={() => trackClick(card.username, "site-product-whatsapp")} data-kind="whatsapp" data-slot="contact.whatsapp" className={`${BTN} hero-cta ${FOCUS}`}><Icon name="whatsapp" /> {p.ctaLabel ? t(p.ctaLabel) : uiHi ? recipeCta(recipeFor(card.seo?.categoryKey ?? "").cta, "hi") : t(recipeCta(recipeFor(card.seo?.categoryKey ?? "").cta, "en"))}</a>}
            {phone && <a href={linkHref(phone.type, phone.value)} onClick={() => trackClick(card.username, "site-product-call")} data-slot="contact.phone" className={`${GHOST} ${FOCUS}`}><Icon name="phone" /> {uiHi ? "कॉल करें" : t("Call")}</a>}
          </div>
        )}
      </div>
    </div>
  );
}

function ProductGrid({ items, card, theme, ink, waHref, hasWa, onZoom, cols = 3, hrefFor, go, layout, openProduct }: { openProduct?: (p: ProductItem) => void; items: ProductItem[]; card: Card; theme: string; ink: string; waHref: (t?: string) => string; hasWa: boolean; onZoom: (z: Zoom) => void; cols?: 3 | 4; hrefFor?: (slug: string) => string; go?: (slug: string) => void; layout?: ProductsLayout }) {
  const t = useT();
  void theme; void ink;
  const prefs = useContext(LayoutCtx);
  const bp = useContext(BlueprintCtx);
  const uiHi = useContext(UiHiCtx);
  const sn = useContext(SlotCtx);
  // A product is named by its place among all the site's items (SlotCtx): "item.3.price".
  const iS = (p: ProductItem, f: string) => { const n = itemNo(sn, p); return n ? `item.${n}.${f}` : undefined; };
  const shape = layout ?? preferredLayouts(prefs, { products: items.length }).products ?? productsLayout(items.length);
  // One or two products: each gets the full showcase — big photo, price, every feature — the photo side alternating.
  // A showcase is a picture-led row; with no photo in the block it is a wall of empty frames (jeweller sample, 16 Oct 2026), so it becomes the card grid.
  if (shape === "showcase" && items.some((p) => galleryOf(p).length > 0)) {
    return (
      <div className="space-y-16 md:space-y-24">
        {items.map((p, i) => <ProductDetail key={i} p={p} card={card} theme={theme} ink={ink} waHref={waHref} hasWa={hasWa} onZoom={onZoom} named flip={i % 2 === 1} />)}
      </div>
    );
  }
  const columns = cols === 4 || shape === "dense" ? 4 : 3;
  // Each product has an address of its own (/p-kaju-katli): a link the owner can send by itself, and a page
  // search can index. On the product's own page there is nothing to link to.
  const addressOf = new Map(cardProducts(card).map((x) => [x.item, x.slug]));
  // The Wordmark page lists its catalogue as a LEDGER — thumbnail, name, one line, a dotted leader, the price — the
  // menu-board of the bakery and café sites of the Oct 2026 review (docs/website-looks-v3.md §1), not a card grid.
  if (bp === "wordmark" && items.length >= 3) {
    return (
      <ul className={`ledger${items.some((p) => galleryOf(p).length > 0) ? "" : " ledger-nopic"}`}>
        {items.map((p, i) => {
          const gallery = galleryOf(p);
          const mrp = parsePrice(p.mrp), price = parsePrice(p.price);
          const slug = addressOf.get(p);
          const open = (e: React.MouseEvent) => { e.preventDefault(); if (openProduct && isPhone()) openProduct(p); else if (slug && go) go(slug); };
          const waText = `Hi ${card.name.split(" ")[0]}, I'm interested in "${p.name}". Please share details.`;
          return (
            <li key={i}>
              <div className="ledger-th">{gallery[0] && <button type="button" onClick={() => onZoom({ images: gallery, i: 0, alt: p.name })} className={`block h-full w-full ${FOCUS}`}><Img src={gallery[0]} alt={p.name} className="h-full w-full object-cover" sizes="72px" eager={i < 6} slot={iS(p, "photo")} /></button>}</div>
              <div className="ledger-body">
                <div className="ledger-row">
                  {slug && hrefFor && go ? <a href={hrefFor(slug)} onClick={open} className={`ledger-name ${FOCUS}`} {...S(iS(p, "name"))}>{t(p.name)}</a> : <span className="ledger-name" {...S(iS(p, "name"))}>{t(p.name)}</span>}
                  <i aria-hidden="true" className="ledger-dots" />
                  {(p.price || p.mrp) && <span className="ledger-price num" {...S(iS(p, "price"))}>{p.price || p.mrp}{mrp && price && mrp > price && <s>{p.mrp}</s>}</span>}
                </div>
                <div className="ledger-sub">
                  {descOf(p) && <span className="ledger-desc" {...S(iS(p, "line"))}>{t(descOf(p))}</span>}
                  {p.badge && <span className="ledger-badge" {...S(iS(p, "badge"))}>{t(p.badge)}</span>}
                  {hasWa && <a href={waHref(waText)} target="_blank" rel="noreferrer" onClick={() => trackClick(card.username, "site-product-whatsapp")} data-slot="contact.whatsapp" className={`ledger-wa ${FOCUS}`}><Icon name="whatsapp" size={13} /> {t(p.ctaLabel || "Order")}</a>}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    );
  }
  const single = items.length === 1;
  // No photo anywhere in the block: compact cards without an empty picture area.
  const compact = !items.some((p) => galleryOf(p).length > 0);
  // Four across when the count would otherwise leave one card alone on the last row (4 → 3+1, 7 → 3+3+1, 8 → 3+3+2), or when the owner asked for it.
  const wide4 = columns === 4 || items.length === 4 || items.length === 7 || items.length === 8;
  // One cell of the catalogue may carry no price while its neighbours do: it says so, so the row does not look unfinished.
  const anyPrice = items.some((p) => p.price || p.mrp);
  const ctaDefault = recipeCta(recipeFor(card.seo?.categoryKey ?? "").cta, uiHi ? "hi" : "en");
  return (
    <div className={`p-grid ${bp === "cinematic" && items.length >= 3 && items.length <= 6 ? `site-rail${items.length === 4 ? " site-rail-4" : ""}` : `grid sm:grid-cols-2 ${wide4 ? "lg:grid-cols-4 gap-4" : "lg:grid-cols-3 gap-6"}`}`} data-two={items.length >= 3 ? "" : undefined}>
      {items.map((p, i) => {
        const gallery = galleryOf(p);
        const mrp = parsePrice(p.mrp), price = parsePrice(p.price);
        const saved = mrp && price && mrp > price ? mrp - price : null;
        const discount = saved && mrp ? Math.round((saved / mrp) * 100) : null;
        // A badge that already says "20% OFF" is not followed by a second chip saying the same.
        const badgeSaysOff = !!p.badge && /\d\s*%|\boff\b|छूट/i.test(p.badge);
        const specs = (p.specs ?? []).filter((x) => x.label || x.value);
        // What it is, in a few words: the pack / weight / size spec first, then the short selling points (Haldiram's contents chips).
        const unit = specs.find((x) => /weight|size|pack|qty|quantity|unit|volume|वज़न|मात्रा|साइज़/i.test(x.label) && (x.value ?? "").trim().length <= 16)?.value;
        const chips = [...(unit ? [unit] : []), ...(p.features ?? []).map((f) => stripEmoji((f ?? "").trim())).filter((f) => f && Array.from(f).length <= 24)].slice(0, 3);
        // A chip is the pack / size spec (the first, when there is one) or one of the product's points.
        const chipSlot = (c: string, j: number) => {
          if (unit && j === 0) return iS(p, `${(p.specs ?? []).findIndex((x) => x.value === unit) + 1}.spec`);
          const k = (p.features ?? []).findIndex((f) => stripEmoji((f ?? "").trim()) === c);
          return k >= 0 ? iS(p, `${k + 1}.feature`) : undefined;
        };
        const waText = `Hi ${card.name.split(" ")[0]}, I'm interested in "${p.name}". Please share details.`;
        const initial = Array.from((p.name ?? "").trim())[0]?.toUpperCase() ?? "";
        const slug = addressOf.get(p);
        // A phone opens the product in a sheet over the page; a computer opens its own page.
        const open = (e: React.MouseEvent) => { e.preventDefault(); if (openProduct && isPhone()) openProduct(p); else if (slug) go!(slug); };
        const linkable = !single && ((slug && hrefFor && go) || openProduct);
        const title = <h3 className="p-name" {...S(iS(p, "name"))}>{t(p.name)}</h3>;
        return (
          <article key={i} className={`group p-card ${cls.card} overflow-hidden flex flex-col ${CARD_HOVER}`}>
            {/* The picture 4:5 on paper-2, the whole product in the frame (§4.5); no photo → the initial, faint. */}
            {!compact && (
              <div className="p-img">
                {gallery[0]
                  ? <button type="button" onClick={() => onZoom({ images: gallery, i: 0, alt: p.name })} className={`absolute inset-0 p-6 cursor-zoom-in ${FOCUS}`}><FitImg src={gallery[0]} alt={p.name} className="h-full w-full object-contain transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transform-none" eager={i < 3} sizes={wide4 ? "(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 50vw" : "(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 50vw"} slot={iS(p, "photo")} /></button>
                  : <span aria-hidden="true" className="p-ph" data-ui="">{initial}</span>}
                {p.badge && <div className="absolute left-4 right-4 top-4 pointer-events-none text-[12px] font-semibold"><span className="kicker block truncate" style={{ fontSize: 11 }} title={t(p.badge)} {...S(iS(p, "badge"))}>{t(p.badge)}</span></div>}
              </div>
            )}
            {gallery.length > 1 && !linkable && (
              <div className="flex gap-2 px-5 pt-4">
                {gallery.map((u, j) => <button key={j} type="button" onClick={() => onZoom({ images: gallery, i: j, alt: p.name })} className={`h-12 w-12 rounded-lg overflow-hidden ${FOCUS}`} style={{ background: "var(--paper-2)" }}><Img src={u} alt="" className="h-full w-full object-contain p-1" w={56} slot={iS(p, "photo")} /></button>)}
              </div>
            )}
            <div className="p-body">
              {(compact && p.badge) || p.category ? <p className="kicker" style={{ fontSize: 11 }} {...S(iS(p, compact && p.badge ? "badge" : "category"))}>{t(compact && p.badge ? p.badge : p.category!)}</p> : null}
              {linkable
                ? (slug && hrefFor && go
                  ? <a href={hrefFor(slug)} onClick={open} className={`p-stretch rounded ${FOCUS}`}>{title}</a>
                  : <button type="button" onClick={open} className={`p-stretch text-left rounded ${FOCUS}`}>{title}</button>)
                : title}
              {descOf(p) && <p className="p-desc" {...S(iS(p, "line"))}>{t(descOf(p))}</p>}
              {chips.length > 0 && <ul className="p-chips" aria-label={uiHi ? "खासियत" : "Highlights"}>{chips.map((c, j) => <li key={j} {...S(chipSlot(c, j))}>{t(c)}</li>)}</ul>}
              {(p.price || p.mrp) ? (
                <p className="p-priceRow" {...S(iS(p, "price"))}>
                  <span className="p-price">{p.price || p.mrp}</span>
                  {saved && <s className="p-mrp" aria-label={uiHi ? `पहले ${p.mrp}` : `was ${p.mrp}`}>{p.mrp}</s>}
                  {discount && !badgeSaysOff && <span className="p-off num" data-ui="">{uiHi ? `${discount}% छूट` : `${discount}% off`}</span>}
                </p>
              ) : anyPrice ? <p className="p-ask" data-ui="">{uiHi ? "दाम के लिए पूछें" : t("Ask for the price")}</p> : null}
              {specs.length > 0 && (
                <details className="p-specs group/specs">
                  <summary className={`cursor-pointer list-none [&::-webkit-details-marker]:hidden text-[13px] font-medium inline-flex items-center gap-1 rounded text-muted ${FOCUS}`} data-ui="">{uiHi ? "विवरण" : t("Details")} <Icon name="chevron-down" className="transition-transform group-open/specs:rotate-180" /></summary>
                  <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">{specs.map((sp, j) => <div key={j} className="contents"><dt className="text-muted" {...S(iS(p, `${(p.specs ?? []).indexOf(sp) + 1}.spec`))}>{t(sp.label)}</dt><dd className="font-medium" {...S(iS(p, `${(p.specs ?? []).indexOf(sp) + 1}.spec`))}>{t(sp.value)}</dd></div>)}</dl>
                </details>
              )}
              {(hasWa || (slug && hrefFor && go && !single)) && (
                <div className="p-actions">
                  {hasWa
                    ? <a href={waHref(waText)} target="_blank" rel="noreferrer" onClick={() => trackClick(card.username, "site-product-whatsapp")} data-slot="contact.whatsapp" className={`p-wa p-buy ${FOCUS}`}><Icon name="whatsapp" /> {p.ctaLabel ? t(p.ctaLabel) : uiHi ? ctaDefault : t(ctaDefault)}</a>
                    : slug && hrefFor && go && !single ? <a href={hrefFor(slug)} onClick={open} data-ui="" className={`p-wa p-buy ${FOCUS}`}>{uiHi ? "देखें" : t("View")} <Icon name="arrow-right" /></a> : null}
                </div>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}

/** Reviews (§4.7): the words set large in the display italic, a 1 px accent rule, the name small. One is a centred
 *  statement; two sit side by side; three to five are a grid; six or more drift by as a strip (site-smart Marquee). */
function ReviewCards({ items: all, theme }: { items: TestimonialItem[]; theme: string }) {
  // A review with no words is never drawn (the new looks set a quote big, and an empty one would be a bare mark).
  const items = all.filter((x) => (x.text ?? "").trim());
  const prefs = useContext(LayoutCtx);
  const bp = useContext(BlueprintCtx);
  const t = useT();
  const sn = useContext(SlotCtx);
  void theme;
  if (!items.length) return null;
  if (bp === "cinematic") return <QuoteRotator items={items} t={t} />;
  if (bp === "wordmark" && items.length && items.length < 6) return <PullQuote items={items} t={t} />;
  if ((bp === "shop" || bp === "collage") && items.length >= 2) return <ReviewRow items={items} t={t} />;
  if (bp === "story" && items.length >= 2 && items.length < 6) return <ColourReviews items={items} t={t} />;
  if (bp === "bento" && items.length >= 2 && items.length < 6) return <BentoReviews items={items} t={t} />;
  const one = (x: TestimonialItem, i: number, big = false) => (
    <figure key={i} className={`rv-fig ${big ? "rv-big items-center text-center" : ""}`}>
      <Stars n={Math.round(Number(x.rating) || 5)} />
      <blockquote className={`rev-q mt-4 ${big ? "md:text-[32px]" : ""} ${items.length >= 3 && !big ? "line-clamp-6" : ""}`} {...S(sn.no.get(x) ? `review.${sn.no.get(x)}.text` : undefined)}>“{t(x.text)}”</blockquote>
      <span className="rev-rule mt-5" />
      <figcaption className="rev-name"><ReviewBy name={x.name} slot={sn.no.get(x) ? `review.${sn.no.get(x)}.name` : undefined} /></figcaption>
    </figure>
  );
  if (items.length >= 6) {
    return (
      <Marquee speed={Math.max(40, items.length * 10)} className="-mx-5 md:-mx-6" gap="gap-10">
        {items.map((r, i) => <div key={i} className="w-[300px] shrink-0 md:w-[380px]">{one(r, i)}</div>)}
      </Marquee>
    );
  }
  const layout = preferredLayouts(prefs, { reviews: items.length }).reviews ?? reviewsLayout(items.length);
  if (layout === "quote" || items.length === 1) return <div className="mx-auto max-w-3xl">{one(items[0], 0, true)}</div>;
  if (layout === "pair" || items.length === 2) return <div className="grid md:grid-cols-2 gap-10 md:gap-16">{items.map((x, i) => one(x, i))}</div>;
  return <div className="rv-wall grid sm:grid-cols-2 lg:grid-cols-3 gap-10 md:gap-x-12 md:gap-y-14">{items.map((x, i) => one(x, i))}</div>;
}

/* ---------- the home page's pulled previews ---------- */
function Pulled({ section: s, index, card, theme, ink, waHref, go, links, hrefFor, openProduct }: { section: Exclude<HomeSection, { kind: "block" }>; index: number } & Omit<RunProps, "run" | "index">) {
  const t = useT();
  const hi = card.language === "hi";
  const [zoom, setZoom] = useState<Zoom>(null);
  const lightbox = zoom && <ImageLightbox videos={galleryVideos(card)} images={zoom.images} index={zoom.i} onIndex={(i) => setZoom({ ...zoom, i })} onClose={() => setZoom(null)} alt={zoom.alt} />;
  const hasWa = links.some((l) => l.type === "whatsapp");
  const bp = useContext(BlueprintCtx);
  const uiHi = useContext(UiHiCtx);
  const sn = useContext(SlotCtx);
  // The preview stands for its part ("gallery.title") when it is the first of that part on Home.
  const pt = sn.part.has(s) ? `${sn.part.get(s)}.title` : undefined;
  const gS = (g: object, f: string) => { const n = sn.no.get(g); return n ? `gallery.${n}.${f}` : undefined; };
  const ledeT = (k: CardBlock["kind"]) => { const l = ledeFor(k, uiHi, recipeFor(card.seo?.categoryKey ?? "").cta); return l ? t(l) : undefined; };
  const phoneLink = links.find((l) => l.type === "phone" && l.value.trim());
  switch (s.kind) {
    case "featured":
      return (
        <Section wide index={index} theme={theme} eyebrow={t(catalogWord(card, hi))} title={t(s.title)} titleSlot={pt} lead={ledeT("product")}
          aside={s.total > s.items.length ? <SeeAll href={hrefFor(s.page)} go={go} slug={s.page}>{hi ? seeAllCatalog(card, s.total, true) : t(seeAllCatalog(card, s.total, false, s.title))}</SeeAll> : undefined}>
          <ProductGrid items={s.items} card={card} theme={theme} ink={ink} waHref={waHref} hasWa={hasWa} onZoom={setZoom} cols={s.items.length === 4 ? 4 : 3} hrefFor={hrefFor} go={go} layout={s.items.length <= 2 ? "showcase" : "grid"} openProduct={openProduct} />
          {lightbox}
        </Section>
      );
    case "gallery": {
      // No photo at all: the gallery's place is a typographic board of the services (site-nophoto.tsx), whatever the look.
      if (s.reel?.length) return <Section wide index={index} theme={theme} eyebrow={hi ? "हमारा हुनर" : t("Our craft")} title={t(s.title)} titleSlot={UI}><NoPhotoReel items={s.reel} categoryKey={card.seo?.categoryKey} t={t} /></Section>;
      const imgs = s.images;
      const all = <SeeAll href={hrefFor(s.page)} go={go} slug={s.page}>{hi ? `सभी ${s.total} फ़ोटो` : t(`All ${s.total} photos`)}</SeeAll>;
      const openAt = (i: number) => setZoom({ images: imgs.map((x) => x.url!), i, alt: imgs[i].label });
      // The headings of the gallery (when the photos have them): chips that open the Photos page, where they can be picked and searched.
      const heads = [...new Set(card.pages.filter((p) => !p.hidden).flatMap((p) => p.blocks).flatMap((b) => (b.kind === "gallery" ? b.images.map((g) => (g.group ?? "").trim()) : [])).filter(Boolean))].slice(0, 6);
      const headChips = heads.length > 0 ? <div className="mb-5 flex flex-wrap gap-2" data-ui="">{heads.map((h) => <a key={h} href={hrefFor(s.page)} onClick={(e) => { e.preventDefault(); go(s.page); }} className={`rounded-full border px-3 py-1 text-xs font-semibold ${FOCUS}`} style={{ borderColor: "var(--line)" }}>{t(h)}</a>)}</div> : null;
      if (bp === "cinematic") return <Section wide index={index} theme={theme} eyebrow={hi ? "गैलरी" : t("Gallery")} title={t(s.title)} titleSlot={pt} aside={all} lead={ledeT("gallery")}>{headChips}<SceneStrip imgs={imgs} onOpen={openAt} t={t} />{lightbox}</Section>;
      if (bp === "story" && imgs.length >= 3) return <Section wide index={index} theme={theme} eyebrow={hi ? "गैलरी" : t("Gallery")} title={t(s.title)} titleSlot={pt} aside={all} lead={ledeT("gallery")}>{headChips}<LabelWall imgs={imgs} onOpen={openAt} t={t} />{lightbox}</Section>;
      if (bp === "bento" && imgs.length >= 4) return <Section wide index={index} theme={theme} eyebrow={hi ? "गैलरी" : t("Gallery")} title={t(s.title)} titleSlot={pt} aside={all} lead={ledeT("gallery")}>{headChips}<BentoGallery imgs={imgs} onOpen={openAt} t={t} />{lightbox}</Section>;
      if (bp === "shop") return <Section wide index={index} theme={theme} eyebrow={hi ? "गैलरी" : t("Gallery")} title={t(s.title)} titleSlot={pt} aside={all} lead={ledeT("gallery")}>{headChips}<TileRow imgs={imgs} onOpen={openAt} t={t} />{lightbox}</Section>;
      if (bp === "wordmark") return <Section wide index={index} theme={theme} eyebrow={hi ? "गैलरी" : t("Gallery")} title={t(s.title)} titleSlot={pt} aside={all} lead={ledeT("gallery")}>{headChips}<StaggerGallery imgs={imgs.slice(0, 6)} onOpen={openAt} t={t} />{lightbox}</Section>;
      return (
        <Section wide index={index} theme={theme} eyebrow={hi ? "गैलरी" : t("Gallery")} title={t(s.title)} titleSlot={pt} lead={ledeT("gallery")}
          aside={<SeeAll href={hrefFor(s.page)} go={go} slug={s.page}>{hi ? `सभी ${s.total} फ़ोटो` : t(`All ${s.total} photos`)}</SeeAll>}>
          {headChips}
          <div className={bp === "collage" ? "collage-gallery" : "grid grid-cols-2 md:grid-cols-4 md:grid-rows-2 gap-3 md:h-[520px]"} data-count={imgs.length}>
            {imgs.map((g, i) => (
              <button key={i} type="button" onClick={() => setZoom({ images: imgs.map((x) => x.url!), i, alt: g.label })} className={`group relative overflow-hidden rounded-2xl border border-border cursor-zoom-in ${i === 0 ? "col-span-2 row-span-2 aspect-square md:aspect-auto" : "aspect-square md:aspect-auto"} ${FOCUS}`}>
                <Img src={g.url!} alt={g.label} className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transform-none" eager={i < 3} sizes={i === 0 ? "(min-width: 768px) 50vw, 100vw" : "(min-width: 768px) 25vw, 50vw"} slot={gS(g, "photo")} />
                {g.video && <PlayMark />}
                {g.label && <span className="absolute inset-x-0 bottom-0 px-3 py-2 text-left text-xs text-white bg-gradient-to-t from-black/60 to-transparent" {...S(gS(g, "caption"))}>{rupeeCommas(t(g.label))}</span>}
              </button>
            ))}
          </div>
          {lightbox}
        </Section>
      );
    }
    case "reviews":
      return (
        <Section wide index={index} theme={theme} eyebrow={hi ? "रिव्यू" : t("Reviews")} title={t(s.title)} titleSlot={pt} lead={ledeT("testimonials")}
          aside={<div className="flex items-center gap-4" data-ui=""><span className="stat">{(Math.round(s.avg * 10) / 10).toFixed(1)}</span><span className="text-sm text-muted"><Stars n={Math.round(s.avg)} /><span className="block mt-0.5">{hi ? `${s.total} ग्राहक` : t(`${s.total} customer reviews`)}</span></span>{s.total > s.items.length && <SeeAll href={hrefFor(s.page)} go={go} slug={s.page}>{hi ? "सभी पढ़ें" : t("Read all")}</SeeAll>}</div>}>
          <ReviewCards items={s.items} theme={theme} />
        </Section>
      );
    case "faq": {
      // After the questions, the one that is not there: a tap into WhatsApp (or the phone) — 16 Oct 2026, proof pass.
      const ask = hasWa ? <FaqAsk href={waHref()} hi={hi} username={card.username} /> : phoneLink ? <FaqAsk href={linkHref(phoneLink.type, phoneLink.value)} hi={hi} username={card.username} kind="phone" /> : null;
      if (bp === "cinematic") return <Section wide index={index} theme={theme}><SplitFaq eyebrow="FAQ" title={s.title} items={s.items} t={t} aside={s.total > s.items.length ? <SeeAll href={hrefFor(s.page)} go={go} slug={s.page}>{hi ? "सभी सवाल" : t("All questions")}</SeeAll> : undefined} />{ask}</Section>;
      if (bp === "wordmark") return <Section wide index={index} theme={theme} eyebrow="FAQ" title={t(s.title)} titleSlot={pt} lead={ledeT("faq")} aside={s.total > s.items.length ? <SeeAll href={hrefFor(s.page)} go={go} slug={s.page}>{hi ? "सभी सवाल" : t("All questions")}</SeeAll> : undefined}><NumberedFaq items={s.items} t={t} />{ask}</Section>;
      return (
        <Section wide index={index} theme={theme} eyebrow="FAQ" title={t(s.title)} titleSlot={pt} aside={s.total > s.items.length ? <SeeAll href={hrefFor(s.page)} go={go} slug={s.page}>{hi ? "सभी सवाल" : t("All questions")}</SeeAll> : undefined}>
          <div className="faq grid md:grid-cols-2 gap-x-10">
            {s.items.map((f, i) => (
              <details key={i} name="home-faq">
                <summary className={FOCUS} {...S(sn.no.get(f) ? `faq.${sn.no.get(f)}.q` : undefined)}>{t(f.q)}<Icon name="chevron-down" size={18} /></summary>
                <p {...S(sn.no.get(f) ? `faq.${sn.no.get(f)}.a` : undefined)}>{t(f.a)}</p>
              </details>
            ))}
          </div>
          {ask}
        </Section>
      );
    }
    case "visit": {
      const loc = s.location;
      const address = (loc?.address ?? "").trim();
      const pinUrl = safeMapUrl(loc?.mapUrl);
      const pin = mapPin(pinUrl);
      // A template preview (username "preview-…") has a sample address: no map for it, the address card stands alone.
      const mapQ = card.username.startsWith("preview-") ? "" : pin ? `${pin.lat},${pin.lng}` : address;
      const dir = pinUrl || (address ? `https://maps.google.com/?q=${encodeURIComponent(address)}` : "");
      return (
        <Section wide index={index} theme={theme} eyebrow={hi ? "पता और समय" : t("Find us")} title={t(s.title)} titleSlot={UI} aside={<SeeAll href={hrefFor(s.page)} go={go} slug={s.page}>{hi ? "संपर्क पेज" : t("Contact page")}</SeeAll>}>
          {/* One panel (site-proof.tsx): address with its three buttons, the hours with today marked and the open-now chip, the map framed beside. */}
          <VisitPanel username={card.username} address={address} dir={dir} mapQ={mapQ} hours={s.hours?.rows} hoursTitle={s.hours?.title} hi={hi}
            phoneHref={phoneLink ? linkHref(phoneLink.type, phoneLink.value) : undefined} waHref={hasWa ? waHref() : undefined} />
        </Section>
      );
    }
    default:
      return null;
  }
}

/** The contact page's address and timings (either or both): the address with its map and the three buttons, the hours with today marked. */
function VisitBlock({ loc, hrs, index, theme, card, links, waHref, eyebrow }: { loc?: Extract<CardBlock, { kind: "location" }>; hrs?: Extract<CardBlock, { kind: "hours" }>; index: number; theme: string; card: Card; links: CardLink[]; waHref: (t?: string) => string; eyebrow?: string }) {
  const t = useT();
  const hi = card.language === "hi";
  // The owner's exact pin wins: the link opens it and the map shows it. A template preview has a sample address: no map for it.
  const address = (loc?.address ?? "").trim();
  const pinUrl = safeMapUrl(loc?.mapUrl);
  const pin = mapPin(pinUrl);
  const mapQ = card.username.startsWith("preview-") ? "" : pin ? `${pin.lat},${pin.lng}` : address;
  const dir = pinUrl || (address ? `https://maps.google.com/?q=${encodeURIComponent(address)}` : "");
  const phoneLink = links.find((l) => l.type === "phone" && l.value.trim());
  const hasWa = links.some((l) => l.type === "whatsapp");
  const title = loc?.title || hrs?.title || "Find us";
  // The section's heading: the visit part on Home (whichever of the two blocks stands for it), else the block's own name.
  const sn = useContext(SlotCtx);
  const titleSlot = !(loc?.title || hrs?.title) ? UI : (loc && sn.part.has(loc)) || (hrs && sn.part.has(hrs)) ? "visit.title" : headOf(sn, loc?.title ? loc : hrs)("title");
  return (
    <Section wide index={index} theme={theme} eyebrow={echoes(eyebrow ?? "", title) ? undefined : (eyebrow ?? (hi ? "पता और समय" : t("Find us")))} title={t(title)} titleSlot={titleSlot}>
      <VisitPanel username={card.username} address={address} dir={dir} mapQ={mapQ} hours={hrs?.rows.filter((r) => (r.day ?? "").trim())} hoursTitle={hrs?.title} hi={hi}
        phoneHref={phoneLink ? linkHref(phoneLink.type, phoneLink.value) : undefined} waHref={hasWa ? waHref() : undefined} />
    </Section>
  );
}

function SiteBlock({ block, index, card, theme, ink, waHref, go, links, hrefFor, openProduct }: RunProps & { block: CardBlock }) {
  const t = useT();
  const hi = card.language === "hi";
  const [zoom, setZoom] = useState<Zoom>(null);
  const [showAll, setShowAll] = useState(false);
  const [cat, setCat] = useState("");
  const hasWa = links.some((l) => l.type === "whatsapp");
  const bp = useContext(BlueprintCtx);
  const uiHi = useContext(UiHiCtx);
  const ledeT = (k: CardBlock["kind"]) => { const l = ledeFor(k, uiHi, recipeFor(card.seo?.categoryKey ?? "").cta); return l ? t(l) : undefined; };
  const lightbox = zoom && <ImageLightbox videos={galleryVideos(card)} images={zoom.images} index={zoom.i} onIndex={(i) => setZoom({ ...zoom, i })} onClose={() => setZoom(null)} alt={zoom.alt} />;
  const eyebrow = "title" in block ? eyebrowFor(block.kind, block.title ?? "", hi, block.kind === "product" ? catalogWord(card, hi) : undefined) : undefined;
  // The block's own slot names (SlotCtx): its home part ("about.title") or its place on the page ("block.3.title"). The heading of a
  // product page's "More from this shop" is the design's own.
  const sn = useContext(SlotCtx);
  const h = headOf(sn, block);
  const hTitle = block.id.startsWith("prodmore-") ? UI : h("title");
  const gS = (g: object, f: string) => { const n = sn.no.get(g); return n ? `gallery.${n}.${f}` : undefined; };
  // An image / carousel / story / showcase entry: "block.3.2.photo", by its place in the block's own list.
  const kS = (list: readonly unknown[], it: unknown, f: string) => h(`${list.indexOf(it) + 1}.${f}`);

  switch (block.kind) {
    case "about": {
      const aboutBp = bp;
      if (aboutBp === "cinematic" && block.imageUrl) return <SceneAbout title={block.title} body={block.body} image={block.imageUrl} eyebrow={hi ? "परिचय" : t("About")} t={t} />;
      if (aboutBp === "wordmark" && paras(block.body).length) return <Section wide index={index} theme={theme}><EditorialAbout title={block.title} body={block.body} image={block.imageUrl} eyebrow={hi ? "परिचय" : t("About")} t={t} /></Section>;
      if ((aboutBp === "shop" || aboutBp === "collage") && block.imageUrl && paras(block.body).length) return <Section wide index={index} theme={theme}><BannerAbout title={block.title} body={block.body} image={block.imageUrl} eyebrow={hi ? "परिचय" : t("About")} flip={aboutBp === "collage"} t={t} /></Section>;
      if (aboutBp === "bento" && paras(block.body).length) return <Section wide index={index} theme={theme}><BentoAbout title={block.title} body={block.body} image={block.imageUrl} eyebrow={hi ? "परिचय" : t("About")} t={t} /></Section>;
      return <Section wide index={index} theme={theme}><AboutBody block={block} hi={hi} index={index} ask={links.some((l) => l.type === "whatsapp") ? waHref() : undefined} /></Section>;
    }
    case "highlights": {
      // "Why choose us" — every point ticked — is the one stretch of the page that is not white: a long page of
      // pale sections was the main reason a finished card still read as empty.
      const band = block.items.length >= 3 && block.items.every((x) => (x ?? "").startsWith("✅"));
      return <Section wide index={index} theme={theme} tone={band ? "band" : "auto"} tight eyebrow={eyebrow} title={t(block.title)} titleSlot={hTitle} lead={ledeT("highlights")}><HighlightsGrid items={block.items} theme={theme} band={band} slotOf={(k) => h(`${k}.item`)} /></Section>;
    }
    case "services": {
      // "How it works" (numbered names) reads as a path, not a grid of cards.
      const isSteps = /^\d+[.)]\s/.test(block.items[0]?.name ?? "");
      return <Section wide index={index} theme={theme} tight={isSteps} eyebrow={isSteps ? (hi ? "प्रक्रिया" : t("Process")) : eyebrow} title={t(block.title)} titleSlot={hTitle} lead={isSteps ? undefined : ledeT("services")}>{isSteps ? <StepsRow items={block.items} /> : <ServicesGrid items={block.items} askHref={hasWa ? waHref(hi ? "नमस्ते, मुझे कुछ और चाहिए।" : "Hello, I am looking for something else.") : undefined} />}</Section>;
    }
    case "product":
      // A product page carries one product: it gets the detail layout, and no heading that repeats its name.
      if (block.items.length === 1 && isProductSlug(block.id.replace(/^prodb-/, ""))) {
        return (
          <Section wide index={index} theme={theme}>
            <ProductDetail p={block.items[0]} card={card} theme={theme} ink={ink} waHref={waHref} hasWa={hasWa} onZoom={setZoom} />
            {lightbox}
          </Section>
        );
      }
      return (
        <Section wide index={index} theme={theme} eyebrow={eyebrow} title={t(block.title)} titleSlot={hTitle} lead={ledeT("product")}>
          {productCats(block.items).length >= 2 && <CategoryTabs cats={productCats(block.items)} value={cat} onChange={setCat} all={hi ? "सभी" : t("All")} t={t} />}
          <ProductGrid items={cat ? block.items.filter((x) => (x.category ?? "").trim() === cat) : block.items} card={card} theme={theme} ink={ink} waHref={waHref} hasWa={hasWa} onZoom={setZoom} hrefFor={hrefFor} go={go} layout={cat || block.id.startsWith("prodmore-") ? "grid" : undefined} openProduct={openProduct} />
          {lightbox}
        </Section>
      );
    case "testimonials": {
      if (!block.items.length) return null;
      // The average and the count sit by the heading once there are three words to average (the home preview already does).
      const said = block.items.filter((x) => (x.text ?? "").trim());
      const avg = said.length >= 3 ? said.reduce((n, x) => n + (Number(x.rating) || 0), 0) / said.length : 0;
      return (
        <Section wide index={index} theme={theme} eyebrow={eyebrow} title={t(block.title)} titleSlot={hTitle} lead={ledeT("testimonials")}
          aside={avg ? <div className="flex items-center gap-4" data-ui=""><span className="stat">{(Math.round(avg * 10) / 10).toFixed(1)}</span><span className="text-sm text-muted"><Stars n={Math.round(avg)} /><span className="block mt-0.5">{uiHi ? `${said.length} ग्राहक` : t(`${said.length} customer reviews`)}</span></span></div> : undefined}>
          <ReviewCards items={block.items} theme={theme} />
        </Section>
      );
    }
    case "faq": {
      const qs = block.items.filter((f) => f.q);
      // Plain <details> between hairlines (§4.8), no cards; two or three questions start open — nothing to click for so little.
      const openAll = (preferredLayouts(card.site?.style?.layouts, { faq: qs.length }).faq ?? faqLayout(qs.length)) === "open";
      const phoneL = links.find((l) => l.type === "phone" && l.value.trim());
      const ask = hasWa ? <FaqAsk href={waHref()} hi={hi} username={card.username} /> : phoneL ? <FaqAsk href={linkHref(phoneL.type, phoneL.value)} hi={hi} username={card.username} kind="phone" /> : null;
      if (bp === "cinematic") return <Section wide index={index} theme={theme}><SplitFaq eyebrow={eyebrow ?? "FAQ"} title={block.title} items={qs} t={t} />{ask}</Section>;
      if (bp === "wordmark") return <Section wide index={index} theme={theme} eyebrow={eyebrow} title={t(block.title)} titleSlot={hTitle} lead={ledeT("faq")}><NumberedFaq items={qs} t={t} />{ask}</Section>;
      return (
        <Section narrow index={index} theme={theme} eyebrow={eyebrow} title={t(block.title)} titleSlot={hTitle} lead={ledeT("faq")}>
          <div className="faq">
            {qs.map((f, i) => (
              <details key={i} name={openAll ? undefined : "faq"} open={openAll || undefined}>
                <summary className={FOCUS} {...S(sn.no.get(f) ? `faq.${sn.no.get(f)}.q` : undefined)}>{t(f.q)}<Icon name="chevron-down" size={18} /></summary>
                <p {...S(sn.no.get(f) ? `faq.${sn.no.get(f)}.a` : undefined)}>{t(f.a)}</p>
              </details>
            ))}
          </div>
          {ask}
        </Section>
      );
    }
    case "gallery": {
      const allImgs = block.images.filter((g) => g.url);
      // Albums or videos: THE gallery (components/gallery-browser.tsx) — search, state / year chips, a card per album, its photos and
      // videos. Every design draws the same one, so none can leave the search or the videos out (owner, 21 Dec 2026).
      if (asPrograms(allImgs)) {
        const gi = galleryInput([block]);
        return <Section wide index={index} theme={theme} eyebrow={eyebrow} title={t(block.title)} titleSlot={hTitle} lead={ledeT("gallery")}><GalleryBrowser items={gi.items} albums={gi.albums} oldFirst={block.order === "old"} hi={hi} t={t} onOpen={(u, i, alt) => setZoom({ images: u, i, alt })} slotOf={(u) => { const g = allImgs.find((x) => x.url === u); return g ? gS(g, "photo") : undefined; }} />{lightbox}</Section>;
      }
      // A few loose photos: the design's own picture wall.
      const imgs = allImgs;
      const bar = null;
      const shown = showAll ? imgs : imgs.slice(0, 12);
      const gl = preferredLayouts(card.site?.style?.layouts, { gallery: imgs.length }).gallery ?? galleryLayout(imgs.length);
      const open = (i: number) => setZoom({ images: imgs.map((x) => x.url!), i, alt: imgs[i].label });
      // A YouTube video in the gallery wears a play mark over its still; the viewer plays it (lib/youtube.ts).
      const cap = (g: { label: string; video?: string }, always = false) => <>{g.video && <PlayMark />}{g.label && <span className={`absolute inset-x-0 bottom-0 px-3 py-2 text-left text-xs text-white bg-gradient-to-t from-black/60 to-transparent ${always ? "" : "opacity-0 group-hover:opacity-100 transition-opacity"}`} {...S(gS(g, "caption"))}>{rupeeCommas(t(g.label))}</span>}</>;
      const sceneVisible = bp === "bento" ? 4 : bp === "story" ? imgs.length - (imgs.length % 3) : bp === "shop" ? imgs.length - (imgs.length % 4) : bp === "collage" ? imgs.length - (imgs.length % 5) : bp === "wordmark" ? (imgs.length >= 6 ? Math.min(12, Math.floor(imgs.length / 3) * 3) : 3) : imgs.length;
      // A design's own arrangement takes whole rows (3, 4 or 5 across); the photos left over used to sit behind a "See all" button, so a
      // photo the owner had just added was nowhere on the page (12 Nov 2026). They are shown now, as plain tiles under the arrangement.
      const allBtn = sceneVisible > 0 && sceneVisible < imgs.length ? (
        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          {imgs.slice(sceneVisible).map((g, k) => (
            <button key={g.url} type="button" onClick={() => open(sceneVisible + k)} aria-label={g.label || `${hi ? "फ़ोटो" : "Photo"} ${sceneVisible + k + 1}`} className={`group relative block aspect-[4/3] overflow-hidden rounded-2xl cursor-zoom-in ${FOCUS}`} style={{ background: "var(--paper-2)" }}>
              <Img src={g.url!} alt={g.label} className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transform-none" sizes="(min-width: 768px) 25vw, 50vw" slot={gS(g, "photo")} />
              {cap(g, true)}
            </button>
          ))}
        </div>
      ) : null;
      if (bp === "cinematic" && imgs.length >= 3) return <Section wide index={index} theme={theme} eyebrow={eyebrow} title={t(block.title)} titleSlot={hTitle} lead={ledeT("gallery")}>{bar}<SceneStrip imgs={shown} onOpen={open} t={t} />{allBtn}{lightbox}</Section>;
      if (bp === "story" && imgs.length >= 3) return <Section wide index={index} theme={theme} eyebrow={eyebrow} title={t(block.title)} titleSlot={hTitle} lead={ledeT("gallery")}>{bar}<LabelWall imgs={shown} onOpen={open} t={t} />{allBtn}{lightbox}</Section>;
      if (bp === "bento" && imgs.length >= 4) return <Section wide index={index} theme={theme} eyebrow={eyebrow} title={t(block.title)} titleSlot={hTitle} lead={ledeT("gallery")}>{bar}<BentoGallery imgs={shown} onOpen={open} t={t} />{allBtn}{lightbox}</Section>;
      if ((bp === "shop" || bp === "collage") && imgs.length >= 3) return <Section wide index={index} theme={theme} eyebrow={eyebrow} title={t(block.title)} titleSlot={hTitle} lead={ledeT("gallery")}>{bar}<TileRow imgs={shown} onOpen={open} t={t} across={bp === "collage" ? 5 : 4} />{allBtn}{lightbox}</Section>;
      if (bp === "wordmark" && imgs.length >= 3) return <Section wide index={index} theme={theme} eyebrow={eyebrow} title={t(block.title)} titleSlot={hTitle} lead={ledeT("gallery")}>{bar}<StaggerGallery imgs={shown} onOpen={open} t={t} />{allBtn}{lightbox}</Section>;
      // One photo: shown whole, as wide as the page. Two: side by side. Three to five: a mosaic, the first one big.
      if (gl !== "masonry") {
        const tile = (g: { url?: string; label: string; video?: string }, i: number, cls: string, sizes: string) => (
          <button key={i} type="button" onClick={() => open(i)} className={`group relative block overflow-hidden rounded-2xl cursor-zoom-in ${cls} ${FOCUS}`}>
            <Img src={g.url!} alt={g.label} className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transform-none" eager sizes={sizes} slot={gS(g, "photo")} />
            {cap(g, true)}
          </button>
        );
        const n = imgs.length;
        const mosaicCls = (i: number) =>
          i === 0 ? "col-span-2 md:row-span-2 aspect-[4/3] md:aspect-auto"
          : n === 4 && i === 1 ? "col-span-2 aspect-[2/1] md:aspect-auto"
          : "aspect-square md:aspect-auto";
        return (
          <Section wide index={index} theme={theme} eyebrow={eyebrow} title={t(block.title)} titleSlot={hTitle} lead={ledeT("gallery")}>{bar}
            {gl === "single" && (
              <button type="button" onClick={() => open(0)} className={`group relative mx-auto block w-full max-w-5xl overflow-hidden rounded-3xl cursor-zoom-in ${FOCUS}`} style={{ background: "var(--paper-2)" }}>
                <Img src={imgs[0].url!} alt={imgs[0].label} className="mx-auto w-auto max-w-full h-auto max-h-[640px] object-contain" eager sizes="(min-width: 1024px) 1024px, 100vw" slot={gS(imgs[0], "photo")} />
                {cap(imgs[0], true)}
              </button>
            )}
            {gl === "pair" && <div className="grid gap-4 md:grid-cols-2">{imgs.map((g, i) => tile(g, i, "aspect-[4/3]", "(min-width: 768px) 50vw, 100vw"))}</div>}
            {gl === "mosaic" && (
              <div className={`grid grid-cols-2 gap-3 md:grid-rows-2 md:h-[520px] ${n === 3 ? "md:grid-cols-3" : "md:grid-cols-4"}`}>
                {imgs.map((g, i) => tile(g, i, mosaicCls(i), i === 0 ? "(min-width: 768px) 50vw, 100vw" : "(min-width: 768px) 25vw, 50vw"))}
              </div>
            )}
            {lightbox}
          </Section>
        );
      }
      return (
        <Section wide index={index} theme={theme} eyebrow={eyebrow} title={t(block.title)} titleSlot={hTitle} lead={ledeT("gallery")}>{bar}
          <div className="columns-2 md:columns-3 lg:columns-4 gap-4 [&>*]:mb-4">
            {shown.map((g, i) => (
              <button key={i} type="button" onClick={() => setZoom({ images: imgs.map((x) => x.url!), i, alt: g.label })} className={`group relative block w-full break-inside-avoid cursor-zoom-in rounded-2xl overflow-hidden ${FOCUS}`}>
                <Img src={g.url!} alt={g.label} className="w-full h-auto transition-transform duration-500 group-hover:scale-105 motion-reduce:transform-none" eager={i < 8} sizes="(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw" slot={gS(g, "photo")} />
                {g.video && <PlayMark />}
                {g.label && <span className="absolute inset-x-0 bottom-0 px-3 py-2 text-left text-xs text-white bg-gradient-to-t from-black/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" {...S(gS(g, "caption"))}>{rupeeCommas(t(g.label))}</span>}
              </button>
            ))}
          </div>
          {imgs.length > shown.length && <div className="mt-8 flex justify-center"><button type="button" onClick={() => setShowAll(true)} className={`${GHOST} ${FOCUS}`} data-ui="">{t(`Show all ${imgs.length} photos`)}</button></div>}
          {lightbox}
        </Section>
      );
    }
    case "image": {
      const imgs = block.images.filter((g) => g.url);
      const many = imgs.length > 1;
      return (
        <Section wide index={index} theme={theme} eyebrow={eyebrow} title={t(block.title)} titleSlot={hTitle}>
          <div className={many ? "grid md:grid-cols-2 gap-6" : "mx-auto max-w-5xl space-y-10"}>
            {imgs.map((g, i) => (
              <figure key={i}>
                <button type="button" onClick={() => setZoom({ images: imgs.map((x) => x.url), i, alt: g.caption ?? block.title })} className={`block w-full cursor-zoom-in rounded-3xl overflow-hidden ${FOCUS}`} style={{ background: "var(--paper-2)" }}>
                  <Img src={g.url} alt={g.caption ?? ""} className={many ? "w-full aspect-[4/3] object-contain p-4" : "w-full h-auto object-contain"} sizes={many ? "(min-width: 768px) 50vw, 100vw" : "(min-width: 1024px) 1024px, 100vw"} slot={kS(block.images, g, "photo")} />
                </button>
                {g.caption && <figcaption className="mt-3 text-[15px] text-muted text-center leading-relaxed" {...S(kS(block.images, g, "caption"))}>{rupeeCommas(t(g.caption))}</figcaption>}
              </figure>
            ))}
          </div>
          {lightbox}
        </Section>
      );
    }
    case "carousel": {
      const imgs = block.images.filter((g) => g.url);
      return (
        <Section wide index={index} theme={theme} eyebrow={eyebrow} title={t(block.title)} titleSlot={hTitle}>
          <div className="fitg" data-n={imgs.length} style={{ ["--fg" as string]: "1.5rem" } as React.CSSProperties}>
            {imgs.map((g, i) => (
              <figure key={i} className={`${cls.card} overflow-hidden ${CARD_HOVER}`}>
                <div className="p-img"><button type="button" onClick={() => setZoom({ images: imgs.map((x) => x.url), i, alt: g.caption ?? block.title })} className={`absolute inset-0 p-4 cursor-zoom-in ${FOCUS}`}><FitImg src={g.url} alt={g.caption ?? ""} className="h-full w-full object-contain" eager={i < 3} sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" slot={kS(block.images, g, "photo")} /></button></div>
                {g.caption && <figcaption className="p-4 text-center font-medium" {...S(kS(block.images, g, "caption"))}>{rupeeCommas(t(g.caption))}</figcaption>}
              </figure>
            ))}
          </div>
          {lightbox}
        </Section>
      );
    }
    case "offer":
      return (
        <Section wide index={index} theme={theme}>
          <div className="hero-dark relative overflow-hidden rounded-3xl p-8 md:p-12 grid md:grid-cols-[1fr_auto] gap-6 items-center">
            <i aria-hidden="true" className="hero-grain" />
            <div className="relative">
              {/* The offer's name can run to two lines: the kicker's line-height of 1 packed them into the sentence below. */}
              <p className={cls.kicker} style={{ lineHeight: 1.4 }} {...S(h("title"))}>{t(block.title)}</p>
              <p className="sec-h2 mt-3" {...S(h("text"))}>{t(block.text)}</p>
              {block.expires && <p className="mt-3 text-sm" style={{ color: "var(--hero-muted)" }} data-ui="">{t("Valid till")} {block.expires}</p>}
            </div>
            <div className="relative flex flex-col items-start gap-3">
              {block.code && <OfferCode code={block.code} />}
              {hasWa && <a href={waHref(`Hi, I would like this offer: ${block.text}${block.code ? ` (code ${block.code})` : ""}`)} target="_blank" rel="noreferrer" onClick={() => trackClick(card.username, "site-offer-whatsapp")} data-slot="contact.whatsapp" className={`${BTN} ${FOCUS}`}><Icon name="whatsapp" /> {hi ? "WhatsApp पर पाइए" : t("Get this offer on WhatsApp")}</a>}
            </div>
          </div>
        </Section>
      );
    case "location":
    case "hours":
      return <VisitBlock loc={block.kind === "location" ? block : undefined} hrs={block.kind === "hours" ? block : undefined} index={index} theme={theme} card={card} links={links} waHref={waHref} eyebrow={eyebrow} />;
    case "contact":
      return (
        <Section wide index={index} theme={theme} eyebrow={eyebrow} title={t(block.title)} titleSlot={hTitle}>
          <div className="grid md:grid-cols-[0.9fr_1.1fr] gap-10 [&>*]:min-w-0">
            <div className="space-y-5">
              {block.note && <p className="text-[17px] text-muted leading-relaxed" {...S(h("text"))}>{t(block.note)}</p>}
              <ul className="space-y-3">
                {links.map((l) => (
                  <li key={l.id}><a href={linkHref(l.type, l.value)} target="_blank" rel="noreferrer" onClick={() => trackClick(card.username, l.type)} data-slot={["whatsapp", "phone", "email", "website"].includes(l.type) ? `contact.${l.type}` : `contact.${card.links.indexOf(l) + 1}.link`} className={`flex items-center gap-3 ${cls.card} px-4 py-3.5 ${CARD_HOVER} ${FOCUS}`}><span className={cls.iconBox}><LinkIcon type={l.type} className="h-5 w-5" /></span><span className="min-w-0"><span className="block text-xs text-muted">{t(l.label)}</span><span className="block font-medium truncate">{l.value}</span></span></a></li>
                ))}
              </ul>
            </div>
            <div className={`${cls.card} p-6 md:p-8 flex flex-col`}><ContactForm username={card.username} theme={theme} fill /></div>
          </div>
        </Section>
      );
    case "cta":
      if (!block.title) {
        // Untitled CTA = a slim band, not a full section.
        const sep = block.joinUrl.includes("?") ? "&" : "?";
        const link = block.referralCode ? `${block.joinUrl}${sep}ref=${encodeURIComponent(block.referralCode)}` : block.joinUrl;
        const internal = link.startsWith("#");
        // A link into the site ("See all products") is navigation, a ghost; an outside link (join, order) is the primary.
        const btn = `${internal ? GHOST : BTN} shrink-0 ${FOCUS}`;
        const action = link && (internal
          ? <button type="button" onClick={() => { trackClick(card.username, "cta-join"); go(link.slice(1)); }} className={btn} {...S(h("action"))}>{t(block.joinLabel || "Learn more")}</button>
          : <a href={link} target="_blank" rel="noopener noreferrer" onClick={() => trackClick(card.username, "cta-join")} className={btn} {...S(h("action"))}>{t(block.joinLabel || "Join Now")}</a>);
        // With nothing to say beside it ("See all products"), the button belongs under the section it follows —
        // a tinted box around one lonely pill made the page look padded out.
        // A bare "See all …" link follows its section on the same ground (it took the page's own background before, so it
        // sat half in one band and half in the next: owner, 14 Oct 2026, "view all services sahi nahi likha hai").
        if (!block.body) return <section className="flex justify-center px-6 pb-12 pt-0" data-reveal data-m2={(index + 1) % 2} data-m3={(index + 2) % 3} style={{ background: (index - 1) % 2 ? "var(--paper-2)" : "var(--paper)", marginTop: "calc(var(--section-pad) * -.25)", position: "relative" }}><div className="mx-auto max-w-6xl">{action}</div></section>;
        return (
          <section className="mx-auto max-w-6xl px-6 py-6" data-reveal>
            <div className="rounded-2xl px-8 py-6 flex flex-wrap items-center justify-between gap-6" style={{ background: "var(--paper-2)" }}>
              <p className="text-[18px] font-semibold tracking-tight" {...S(h("text"))}>{t(block.body)}</p>
              {action}
            </div>
          </section>
        );
      }
      return <Section wide index={index} theme={theme}><div className="max-w-2xl"><CtaCard block={block} card={card} theme={theme} ink={ink} go={go} /></div></Section>;
    case "video": {
      const e = embed(block.url);
      const shorts = !!e?.vertical;
      return (
        <Section wide index={index} theme={theme} eyebrow={eyebrow} title={t(block.title)} titleSlot={hTitle}>
          <div className={shorts ? "mx-auto max-w-sm" : "mx-auto max-w-4xl"}>
            <div className={`rounded-3xl overflow-hidden bg-black ${shorts ? "aspect-[9/16]" : "aspect-video"}`} {...S(h("video"))}>
              {e?.type === "iframe" ? <iframe src={e.src} title={block.title} loading="lazy" referrerPolicy="strict-origin-when-cross-origin" className="h-full w-full" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen />
                : e?.type === "video" ? <video src={e.src} poster={block.posterUrl ? picUrl(block.posterUrl, 1080) : undefined} preload="metadata" controls playsInline className="h-full w-full" />
                : <a href={block.url} target="_blank" rel="noreferrer" className="relative block h-full w-full" style={{ background: "var(--hero-ink)" }}>{block.posterUrl && <Img src={block.posterUrl} alt="" className="absolute inset-0 h-full w-full object-cover" sizes="(min-width: 1024px) 1024px, 100vw" />}<span className="absolute inset-0 grid place-items-center"><span className="h-16 w-16 rounded-full grid place-items-center" style={{ background: "var(--paper)", color: "var(--hero-ink)" }}><Play className="h-7 w-7 translate-x-0.5" fill="currentColor" /></span></span></a>}
            </div>
            {block.caption && <p className="mt-4 text-[15px] text-muted leading-relaxed" {...S(h("caption"))}>{t(block.caption)}</p>}
          </div>
        </Section>
      );
    }
    case "appointment":
      return (
        <Section wide index={index} theme={theme}>
          <div className={`${cls.card} p-8 md:p-12 grid md:grid-cols-[1.2fr_1fr] gap-10 items-center`}>
            <div>
              {/* `.kicker` is display:block and beats the utility classes, so the icon stacked above the words: flex by style. */}
              <p className={cls.kicker} style={{ display: "flex", alignItems: "center", gap: 6 }} data-ui=""><CalendarClock className="h-4 w-4" /> {hi ? "समय चुनें" : t("Book a time")}</p>
              <h2 className="sec-h2 mt-3" {...S(h("title"))}>{t(block.title)}</h2>
              {block.note && <p className="mt-3 text-[17px] text-muted leading-relaxed max-w-lg" {...S(h("text"))}>{t(block.note)}</p>}
            </div>
            <div className="max-w-sm w-full md:justify-self-end"><AppointmentBlock block={block} username={card.username} theme={theme} hi={hi} /></div>
          </div>
        </Section>
      );
    case "pdf": {
      const Cmp = block.fileUrl ? "a" : "div";
      return (
        <Section wide index={index} theme={theme} eyebrow={eyebrow} title={t(block.title)} titleSlot={hTitle}>
          <Cmp {...(block.fileUrl ? { href: block.fileUrl, download: block.fileLabel } : {})} className={`max-w-3xl flex flex-col sm:flex-row items-stretch gap-6 ${cls.card} p-5 ${block.fileUrl ? `${CARD_HOVER} ${FOCUS}` : "opacity-70"}`}>
            {block.posterUrl && <Img src={block.posterUrl} alt={block.fileLabel} className="sm:w-56 w-full aspect-[4/3] sm:aspect-auto object-cover rounded-2xl" sizes="(min-width: 640px) 224px, 100vw" slot={h("photo")} />}
            <div className="flex-1 flex items-center gap-4 min-w-0">
              <span className={cls.iconBox}><FileText className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold truncate" {...S(h("caption"))}>{block.fileLabel}</span>
                <span className="block text-sm text-muted mt-0.5" {...S(block.fileUrl && block.hint ? h("text") : UI)}>{block.fileUrl ? t(block.hint || "Download PDF") : "File coming soon"}</span>
              </span>
              {block.fileUrl && <Download className="h-5 w-5 text-muted shrink-0" />}
            </div>
          </Cmp>
        </Section>
      );
    }
    case "story": {
      const items = block.items.filter((it) => (it.title ?? "").trim());
      if (!items.length) return null;
      const lines = (x?: string) => (x ?? "").split(/\n+/).map((l) => l.trim()).filter(Boolean);
      const ui = (en: string, hiW: string) => (uiHi ? hiW : t(en));
      // Each story style has its own composition (plan Phase 1): a dark strip of figures, a before/after split,
      // a connected timeline, an asymmetric bento. A row of identical cards is what made a page read as a template.
      if (block.style === "stats") return (
        <Section wide index={index} theme={theme} tone="band" tight eyebrow={eyebrow} title={t(block.title)} titleSlot={hTitle}>
          <ul className="sst-stats">{items.map((it, i) => <li key={i}><b {...S(kS(block.items, it, it.tag ? "tag" : "item"))}>{t(it.tag || it.title)}</b><span {...S(kS(block.items, it, it.tag ? "item" : "text"))}>{it.tag ? t(it.title) : t(it.text ?? "")}</span></li>)}</ul>
        </Section>
      );
      if (block.style === "split" && items.length >= 2) {
        const [before, ...after] = items;
        return (
          <Section wide index={index} theme={theme} eyebrow={eyebrow} title={t(block.title)} titleSlot={hTitle} lead={block.lede ? t(block.lede) : undefined} leadSlot={h("lede")}>
            <div className="sst-split">
              <div className="sst-before">{before.imageUrl && <Img src={before.imageUrl} alt="" className="sst-pic" sizes="(min-width: 1024px) 40vw, 100vw" slot={kS(block.items, before, "photo")} />}<span className="sst-tag" {...S(before.tag ? kS(block.items, before, "tag") : UI)}>{(before.tag ? t(before.tag) : "") || ui("Today", "आज")}</span><b {...S(kS(block.items, before, "item"))}>{t(before.title)}</b>{lines(before.text).length > 0 && <ul {...S(kS(block.items, before, "text"))}>{lines(before.text).map((l, j) => <li key={j}>{t(l)}</li>)}</ul>}</div>
              <div className="sst-arrow" aria-hidden>→</div>
              <div className="sst-after">{after.map((it, k) => <div key={k}>{it.imageUrl && <Img src={it.imageUrl} alt="" className="sst-pic" sizes="(min-width: 1024px) 45vw, 100vw" slot={kS(block.items, it, "photo")} />}<span className="sst-tag" {...S(it.tag ? kS(block.items, it, "tag") : UI)}>{(it.tag ? t(it.tag) : "") || ui("With us", "हमारे साथ")}</span><b {...S(kS(block.items, it, "item"))}>{t(it.title)}</b>{lines(it.text).length > 0 && <ul {...S(kS(block.items, it, "text"))}>{lines(it.text).map((l, j) => <li key={j}>{t(l)}</li>)}</ul>}</div>)}</div>
            </div>
          </Section>
        );
      }
      if (block.style === "flow") return (
        <Section wide index={index} theme={theme} eyebrow={eyebrow} title={t(block.title)} titleSlot={hTitle} lead={block.lede ? t(block.lede) : undefined} leadSlot={h("lede")}>
          <ol className="sst-flow" style={{ ["--n" as string]: Math.min(items.length, 5) } as React.CSSProperties}>{items.map((it, i) => (
            <li key={i}><span className="sst-num" style={{ background: theme }} data-ui="">{i + 1}</span>{it.imageUrl && <Img src={it.imageUrl} alt="" className="sst-pic" sizes="(min-width: 1024px) 20vw, 100vw" slot={kS(block.items, it, "photo")} />}<b {...S(kS(block.items, it, "item"))}>{t(it.title)}</b>{it.text && <p {...S(kS(block.items, it, "text"))}>{t(it.text)}</p>}</li>
          ))}</ol>
        </Section>
      );
      return (
        <Section wide index={index} theme={theme} eyebrow={eyebrow} title={t(block.title)} titleSlot={hTitle} lead={block.lede ? t(block.lede) : undefined} leadSlot={h("lede")}>
          <ul className="sst-bento" data-n={items.length}>{items.map((it, i) => (
            <li key={i} className={it.imageUrl ? "has-pic" : ""}>
              {it.imageUrl && <Img src={it.imageUrl} alt="" className="sst-bg" sizes="(min-width: 1024px) 60vw, 100vw" slot={kS(block.items, it, "photo")} />}
              <div className="sst-copy">{it.tag && <span className="sst-tag" {...S(kS(block.items, it, "tag"))}>{t(it.tag)}</span>}<b {...S(kS(block.items, it, "item"))}>{t(it.title)}</b>{it.text && <p {...S(kS(block.items, it, "text"))}>{t(it.text)}</p>}</div>
            </li>
          ))}</ul>
        </Section>
      );
    }
    case "showcase":
      return (
        <Section wide index={index} theme={theme} eyebrow={eyebrow} title={t(block.title)} titleSlot={hTitle}>
          <div className="fitg showcase-grid" data-n={block.items.filter((it) => it.imageUrl || it.label).length}>
            {block.items.filter((it) => it.imageUrl || it.label).map((it, i) => {
              const inner = (
                <>
                  {it.imageUrl && (
                    <div className="aspect-[16/8] w-full overflow-hidden bg-surface2">
                      <Img src={it.imageUrl} alt={it.label} className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 motion-reduce:transform-none" sizes="(min-width: 1024px) 33vw, (min-width: 320px) 50vw, 100vw" slot={kS(block.items, it, "photo")} />
                    </div>
                  )}
                  <div className="p-3">
                    <p className="font-semibold leading-tight" {...S(kS(block.items, it, "item"))}>{t(it.label)}</p>
                    {it.sub && <p className="mt-0.5 text-sm text-muted" {...S(kS(block.items, it, "caption"))}>{t(it.sub)}</p>}
                  </div>
                </>
              );
              const tile = `group block overflow-hidden ${cls.card} ${CARD_HOVER}`;
              return it.url
                ? <a key={i} href={it.url} target="_blank" rel="noreferrer" className={tile}>{inner}</a>
                : <div key={i} className={tile}>{inner}</div>;
            })}
          </div>
        </Section>
      );
    case "table": {
      const hl = block.highlight ?? 1;
      const rows = block.rows.filter((r) => r.some(Boolean));
      return (
        <Section wide index={index} theme={theme} eyebrow={eyebrow} title={t(block.title)} titleSlot={hTitle}>
          <div className={`overflow-x-auto ${cls.card}`}>
            <table className="w-full text-[15px] num">
              <thead><tr>{block.columns.map((c, i) => <th key={i} className={`p-4 text-left font-semibold ${i === hl ? "" : "text-muted"}`} style={i === hl ? { background: "var(--accent-soft)", color: "var(--accent)" } : { background: "var(--paper-2)" }}>{t(c)}</th>)}</tr></thead>
              <tbody>{rows.map((r, i) => <tr key={i} className="border-t border-border">{block.columns.map((_, j) => <td key={j} className={`p-4 align-top ${j === 0 ? "font-semibold" : ""} ${j === hl ? "font-semibold" : j > 0 ? "text-muted" : ""}`} style={j === hl ? { color: "var(--accent)" } : undefined}>{t(r[j] ?? "")}</td>)}</tr>)}</tbody>
            </table>
          </div>
          {block.note && <p className="mt-3 text-xs text-muted" {...S(h("caption"))}>{t(block.note)}</p>}
        </Section>
      );
    }
    case "form":
      return (
        <Section index={index} theme={theme} eyebrow={eyebrow} title={t(block.title)} titleSlot={hTitle}>
          <div className={`${cls.card} p-6 md:p-8`}><FormBlock block={block} username={card.username} theme={theme} t={t} /></div>
        </Section>
      );
    case "compare":
      return (
        <Section wide index={index} theme={theme} eyebrow={eyebrow} title={t(block.title)} titleSlot={hTitle}>
          <div className={`overflow-x-auto ${cls.card}`}>
            <table className="w-full text-[15px]">
              <thead>
                <tr>
                  <th className="text-left p-4 text-muted font-medium w-1/4" style={{ background: "var(--paper-2)" }} data-ui="">{t("Feature")}</th>
                  <th className="p-4 text-left font-semibold" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>{t(block.leftLabel)}</th>
                  <th className="p-4 text-left font-semibold bg-surface2 text-muted">{t(block.rightLabel)}</th>
                </tr>
              </thead>
              <tbody>
                {block.rows.filter((r) => r.feature).map((r, i) => {
                  const lOk = r.leftOk !== false, rOk = r.rightOk === true;
                  return (
                    <tr key={i} className="border-t border-border">
                      <td className="p-4 text-[12px] font-semibold uppercase tracking-wide text-muted align-top">{t(r.feature)}</td>
                      <td className="p-4 align-top"><span className="flex items-start gap-2">{lOk ? <Icon name="check" className="shrink-0 mt-0.5" style={{ color: "var(--accent)" }} /> : <X className="h-4 w-4 shrink-0 mt-0.5 text-danger" />}<span className="font-medium">{t(r.left)}</span></span></td>
                      <td className="p-4 align-top text-muted"><span className="flex items-start gap-2">{rOk ? <Check className="h-4 w-4 shrink-0 mt-0.5" /> : <X className="h-4 w-4 shrink-0 mt-0.5 text-danger" />}<span>{t(r.right)}</span></span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Section>
      );
    default:
      return null;
  }
}

export type { CardPage };
