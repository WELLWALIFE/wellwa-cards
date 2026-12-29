"use client";
// The ADVANCED website (src/lib/site-advanced.ts): a premium, multi-page site whose layout is the business's own. Home draws the
// sections of `spec.order`, each in the variant the spec names (registry.ts), hides any section the card has nothing for
// (content.ts); the other pages (products or services with a page for every item, about, gallery, contact, updates and the card's own
// pages) are drawn by pages.tsx from the same variants and a few page templates. All of it sits in one shell (nav.tsx): the announcement
// and offer strips, a header that condenses on scroll, a full-screen menu on phones, a progress hairline, the phone's action bar,
// the footer variant, and the chat / popups / Shubhora strip.
//
// Rendered by SiteView (site-view.tsx) in place of the blueprint, on EVERY page of a card whose `site.advanced` spec is valid.
// SiteView has already counted the visit, saved the introducer and owns which page is open (`page`) and how a page is opened
// (`goto`, which also pushes the address), so none of that is repeated here.
import { CatalogueStrip } from "@/components/jewellery/catalogue";
import { TodayRate } from "@/components/jewellery/today-rate";
import { Fragment, createElement, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentType } from "react";
import { firstSentence } from "@/lib/first-sentence";
import { HeroSlides } from "@/components/site-adv/hero-slides";
import { bannerAttrs, bannerCan, bannerOf, slideAttrs, slideMs } from "@/lib/site-banner";
import { Megaphone, X } from "lucide-react";
import type { Card } from "@/lib/types";
import { galleryVideos } from "@/lib/youtube";
import { GallerySmall, framesOf } from "@/components/site-adv/proof";
import { ImageLightbox, LanguagePicker, TranslateCtx, WelcomePopup, useCardLang, type CardBrand } from "@/components/card-view";
import { CardChat } from "@/components/card-chat";
import { premiumOn } from "@/lib/site-premium";
import { JoinNudge } from "@/components/join-nudge";
import { ShubhoraBar } from "@/components/shubhora-bar";
import { INSTALL_APP_CSS, InstallSiteApp } from "@/components/site-adv/install-app";
import { NoticeBar, NoticePopup } from "@/components/notice-view";
import { activeNotice } from "@/lib/notice";
import { Pic } from "@/components/pic";
import { HERO_CSS, SMART_CSS, Wordmark } from "@/components/site-smart";
import { trackClick } from "@/lib/track";
import { catalogLabel, listWord, recipeFor } from "@/lib/site-recipes";
import { SECTION_KEYS, advancedPalette, advancedVars, drawnAs, homeSlugOf, pageItems, validateSpec, variantOf, type AdvancedSpec, type SectionKey } from "@/lib/site-advanced";
import { FlowSections, drawnBlockIds } from "@/components/site-adv/flow";
import { HOME_LIST_CSS, HOME_PARTS_CSS, HomeOrderProvider, HomeParts } from "@/components/site-adv/home-parts";
import { filledKey, homeKeys, homeList, keyNow, ownDrawn } from "@/lib/home-parts";
import type { SiteUpdate } from "@/components/site-view";
import { buildContent, sectionHasContent } from "@/components/site-adv/content";
import { ADV_BASE_CSS, HeadsCtx, HeadsHomeCtx, OwnHeadCtx, type SiteContent, type VariantProps, isShowcase } from "@/components/site-adv/shared";
import { headsOf, type SiteHeads } from "@/lib/site-heads";
import { catalogOf, homeItems, shownCard } from "@/lib/site-catalog";
import { VARIANT_CSS, variantComponent } from "@/components/site-adv/registry";
import { tradeHeroCss } from "@/components/site-adv/heroes-trade";
import { openLink, scrollToPart } from "@/lib/menu-target";
import { AdvHeader, MobileBar, NAV_CSS, buildPages, chromeOf, useScrolled, type AdvCtxPlus } from "@/components/site-adv/nav";
import { AdvPageBody, PAGES_CSS, catalogueOf, itemsOf, routeOf } from "@/components/site-adv/pages";
import { SeeMore } from "@/components/site-adv/page-parts";
import { shotsOf } from "@/components/site-adv/page-more";
import { STORE1_CSS, Store1, isStore1, isStore2 } from "@/components/site-adv/store1";
import { SHOWROOM_CSS, Showroom, isShowroom } from "@/components/site-adv/showroom";
import { KITCHEN_CSS, KitchenSite, isKitchen } from "@/components/site-adv/food";
import { PROFILE_CSS, ProfileSite, isProfile, profileAccent } from "@/components/site-adv/profile";
import { CARE_CSS, CareSite, isCare } from "@/components/site-adv/care";
import { ESTATE_CSS, EstateSite, isEstate } from "@/components/site-adv/estate";

import { CAMPUS_CSS, CampusSite, isCampus } from "@/components/site-adv/campus";
import { DESK_CSS, DeskSite, isDesk } from "@/components/site-adv/desk";
import { BOOK_CSS } from "@/components/site-adv/book-time";
import { DRAFTS_PER_PAGE, DRAFT_CSS, DraftSection } from "@/components/site-adv/draft";
import { draftSpots, draftsOnPage } from "@/lib/kit-recipe";
import { paintAccent, paintCss } from "@/lib/design-paint";
import { DRAFT_WHOLE_CSS, DraftsProvider, WholeDrafts } from "@/components/site-adv/draft-host";
import { CartBar } from "@/components/site-adv/cart";
import { ModuleSections, modulesCss } from "@/components/site-adv/modules";

/** The whole-page designs, first match wins: test on the spec's seed mark, the renderer, its CSS, the install-app accent. */
/** What every whole-page design is handed (the Profile also draws the owner's latest updates). */
type WholeProps = Parameters<typeof Showroom>[0] & Pick<Parameters<typeof ProfileSite>[0], "updates">;
const WHOLE_DESIGNS: { is: (spec: AdvancedSpec) => boolean; Site: (p: WholeProps) => React.ReactNode; css: string; accent: string | ((card: Card) => string) }[] = [
  { is: isProfile, Site: ProfileSite, css: PROFILE_CSS, accent: profileAccent },
  { is: isCare, Site: CareSite, css: CARE_CSS, accent: "#0f6f74" },
  { is: isEstate, Site: EstateSite, css: ESTATE_CSS, accent: "#1f4a3c" },
  { is: isCampus, Site: CampusSite, css: CAMPUS_CSS, accent: "#23268f" },
  { is: isDesk, Site: DeskSite, css: DESK_CSS, accent: "#11161d" },
  { is: isKitchen, Site: KitchenSite, css: KITCHEN_CSS, accent: "#b23a17" },
  { is: isShowroom, Site: Showroom, css: SHOWROOM_CSS, accent: "#161616" },
];

/** Products on Home in the layouts of large cards, on a website that came filled from its template and whose owner chose no number:
 *  nine of them made Home 3,000px longer. The rest are one tap away on the full list page. */
const BIG_CARDS: Record<string, number> = { "feature-cards": 5, grid: 6 };
/** The layout of words a photo-led products layout gives way to when the list it draws has no photo (slotWith below). */
const NO_PHOTO_LAYOUT: Record<string, string> = { "edit-tiles": "index-rows", lookbook: "price-list", magazine: "index-rows", scroller: "price-list", "feature-cards": "price-list", "shop-grid": "price-list" };

/** The spec with every section (stored or the default) and the hero named by the design it is DRAWN as (video-first keeps its look
 *  only when there is a clip). Stored ids are never changed: this copy is only for drawing. */
function drawnSpec(s: AdvancedSpec, hasClip: boolean): AdvancedSpec {
  const sections: Record<string, string> = {};
  for (const k of SECTION_KEYS) if (k !== "hero") sections[k] = drawnAs(k, variantOf(s, k), hasClip);
  return { ...s, hero: drawnAs("hero", s.hero, hasClip) as AdvancedSpec["hero"], sections: sections as AdvancedSpec["sections"] };
}

export type AdvancedSiteProps = {
  card: Card;
  spec: AdvancedSpec;
  qr: string;
  brand?: CardBrand | null;
  shareUrl?: string;
  free?: boolean;
  /** Set on the public site (own addresses, popups on); undefined in the editor preview. */
  linkBase?: string;
  joinHandle?: string | null;
  nudge?: boolean;
  shubhora?: { joinHref: string; moreHref: string; free?: boolean } | null;
  /** The visitor language the page opens in (the preview's `?lang=`). */
  initialLang?: string;
  /** The page on screen: a page of the card (`home`, `products`, `visit`...), `updates`, or an item's address (`p-kaju-katli`). */
  page?: string;
  /** The owner's recent daily posters (the Updates page exists when there are any). */
  updates?: SiteUpdate[];
  /** Open another page of the website; SiteView pushes its address and scrolls to the top. */
  goto?: (slug: string) => void;
  hrefFor?: (slug: string) => string;
};

/** The announcement and offer strips: rules the sections do not need (the header and its menu are in nav.tsx). */
const CHROME_CSS = `
.site[data-adv]{overflow-x:clip}
.adv-ann{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:4px 14px;padding:9px 16px;background:var(--accent);color:var(--on-accent);font-size:13px;line-height:1.35;text-align:center}
.adv-ann .adv-ann-short{display:none}
@media (max-width:640px){.adv-ann{padding:8px 14px;font-size:12.5px}.adv-ann .adv-ann-full{display:none}.adv-ann .adv-ann-short{display:inline}}
.adv-ann a{display:inline-flex;align-items:center;min-height:32px;color:inherit;font-weight:700;text-decoration:underline;text-underline-offset:3px;white-space:nowrap;padding:12px 0;margin:-12px 0}
.adv-ann button{min-width:44px;min-height:44px;display:grid;place-items:center}
.adv-ann button{position:absolute;right:2px;top:50%;transform:translateY(-50%);background:none;border:0;color:inherit;padding:6px;cursor:pointer;opacity:.85}
/* the words never run under the close button */
.adv-ann.has-x{padding-inline:48px}
/* two strips in a row (announcement + offer): a hairline between them */
.adv-ann+.adv-ann{box-shadow:inset 0 1px 0 color-mix(in srgb,var(--on-accent) 24%,transparent)}
`;

/** Sections fade up as they scroll into view (the basic site's rule): only once JS runs, whatever is on screen is shown before
 *  the first paint, and a few seconds later (or when printing) everything is shown anyway. Re-run per page. */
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
    const all = () => { nodes.forEach((n) => n.classList.add("in")); io.disconnect(); };
    const timer = window.setTimeout(all, 4000);
    window.addEventListener("beforeprint", all);
    return () => { io.disconnect(); window.clearTimeout(timer); window.removeEventListener("beforeprint", all); };
  }, deps);
}

const setDocTitle = (title: string) => { document.title = title; };

export function AdvancedSite({ card: card0, spec: rawSpec, qr, brand, shareUrl, free = false, linkBase, joinHandle, nudge = false, shubhora = null, initialLang, page, updates = [], goto, hrefFor }: AdvancedSiteProps) {
  // The spec comes from the AI or the database: it is repaired here too, so a hand-edited row can never crash the page.
  // "Show prices: off" (site.catalog, lib/site-catalog.ts): the prices are taken out of the card here, once, for every page drawn below.
  const card = useMemo(() => shownCard(card0), [card0]);
  const L = useCardLang(card.username, card);
  const setLang = L.setLang;
  useEffect(() => { if (initialLang) setLang(initialLang); }, [initialLang, setLang]);
  const hi = L.lang === "hi";
  const t = L.t;
  const c0 = useMemo(() => buildContent(card, L.lang), [card, L.lang]);
  // A retired design (lib/site-advanced.ts DRAWN_AS) is drawn as its stand-in: resolved here, once, so the banner rules, the chips,
  // the no-photo layouts and the registry all see the id that is really drawn.
  const hasClip = !!c0.hm.clip;
  const spec = useMemo(() => drawnSpec(validateSpec(rawSpec, card.username), hasClip), [rawSpec, card.username, hasClip]);
  const c = useMemo(() => {
    const few = BIG_CARDS[spec.sections.services ?? ""];
    return few && c0.offerings && (!c0.offerings.home || catalogOf(card)?.auto) && filledKey(card) ? { ...c0, offerings: { ...c0.offerings, home: Math.min(few, c0.offerings.home ?? few) } } : c0;
  }, [c0, spec, card]);
  // The owner's own heading words for the sections (site.heads), in the page's language; none stored = null = the designs' own words.
  const heads = useMemo(() => {
    // (the products section's label and line are kept with its other settings, lib/site-catalog.ts)
    const cat = catalogOf(card), services = cat?.kicker || cat?.line ? { services: { ...(cat.kicker ? { kicker: cat.kicker } : {}), ...(cat.line ? { line: cat.line } : {}) } } : null;
    const h = headsOf(card) || services ? { ...(headsOf(card) ?? {}), ...(services ?? {}) } : null;
    return h ? Object.fromEntries(Object.entries(h).map(([k, v]) => [k, Object.fromEntries(Object.entries(v ?? {}).map(([f, w]) => [f, f === "kicker" || f === "title" || f === "line" ? t(w as string) : w]))])) as SiteHeads : null;
  }, [card, t]);
  const theme = advancedPalette(card, spec).mid;
  const chrome = useMemo(() => chromeOf(spec), [spec]);
  const addr = hrefFor ?? ((slug: string) => `#${slug}`);

  const links = card.links.filter((l) => l.value.trim());
  const wa = links.find((l) => l.type === "whatsapp");
  const phone = links.find((l) => l.type === "phone");
  const mapLink = links.find((l) => l.type === "location");
  // Every WhatsApp button opens with a line that names the business and says the visitor came from the website.
  const waOpen = card.language === "hi" ? `नमस्ते ${c.name}, मैंने आपकी website देखी — ` : `Hi ${c.name}, I saw your website — `;
  const waHref = (text?: string) => (wa ? `https://wa.me/${wa.value.replace(/\D/g, "")}?text=${encodeURIComponent(text ?? waOpen)}` : "#");
  const track = (what: string) => trackClick(card.username, `adv-${what}`);

  /* ---- the pages and the one on screen ---- */
  const first = homeSlugOf(card);
  const slug = page ?? first;
  const items = useMemo(() => itemsOf(card), [card]);
  const pages0 = buildPages(card, { hrefFor: addr, hasUpdates: updates.length > 0 && !(card.site?.hidden ?? []).includes("updates"), active: slug, hi });
  const route = routeOf(slug, pages0, card, items);
  const isHome = route.kind === "home";
  // An item's own page keeps its catalogue marked in the menu.
  const pages = { ...pages0, active: route.kind === "item" ? catalogueOf(route, pages0)?.slug ?? pages0.active : route.kind === "home" ? pages0.home : pages0.active };

  const rootRef = useRef<HTMLDivElement>(null);
  const heroEnd = useRef<HTMLDivElement>(null);
  const [pastHero, setPastHero] = useState(false);
  const scrolled = useScrolled(24);
  const [zoom, setZoom] = useState<{ images: string[]; i: number; alt: string } | null>(null);
  // The phone's sticky bar and the header's button appear on the home page once the hero has left the viewport: a sentinel after the hero.
  useEffect(() => {
    const el = heroEnd.current;
    if (!isHome || !el || !("IntersectionObserver" in window)) { setPastHero(true); return; }
    setPastHero(false);
    const io = new IntersectionObserver((es) => { for (const e of es) setPastHero(!e.isIntersecting && e.boundingClientRect.top < 0); }, { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, [isHome, slug]);

  // Announcement bar: shown until its date (IST day), closable for the visit. The notice (News) wins when both exist.
  const bar = card.site?.bar;
  const [barClosed, setBarClosed] = useState(false);
  const [barExpired, setBarExpired] = useState(false);
  useEffect(() => {
    if (!bar?.text) return;
    setBarExpired(!!bar.until && bar.until < new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10));
    try { if (sessionStorage.getItem(`site-bar:${card.username}:${bar.text}`)) setBarClosed(true); } catch { /* ignore */ }
  }, [bar?.text, bar?.until, card.username]);
  const barLive = !!bar?.text && !barExpired && !activeNotice(card);
  // The strip's link is the owner's text: only a web, mail or phone address becomes a link (never javascript:).
  const barHref = /^(https?:\/\/|mailto:|tel:)/i.test((bar?.link ?? "").trim()) ? bar!.link!.trim() : "";
  const closeBar = () => { setBarClosed(true); try { sessionStorage.setItem(`site-bar:${card.username}:${bar?.text}`, "1"); } catch { /* ignore */ } };

  const reduce = () => !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  // A page opened from the site arrives under a curtain that lifts (nav.tsx); the first paint (the server's HTML) does not.
  const [moved, setMoved] = useState(false);
  const open = (to: string) => {
    // a menu line that is no page: a link opens in a new tab, a part of the home page is scrolled to (the home page first)
    const line = pages.extras.find((e) => e.slug === to)?.to;
    if (line?.url) { track("nav-link"); openLink(line.url); return; }
    if (!line?.sec) { setMoved(true); goto?.(to); return; }
    if (!isHome) { setMoved(true); goto?.(pages.home); }
    scrollToPart(line.sec, !isHome);
  };
  /** A footer or a hero asks for a section by its key: the page that holds it opens (smoothly scrolled to the top), else the
   *  section on this page is scrolled to. "top" always scrolls. */
  const jump = (key: string) => {
    if (key === "top") { window.scrollTo({ top: 0, behavior: reduce() ? "auto" : "smooth" }); return; }
    const here = document.getElementById(`adv-${key}`);
    const target = pages.forSection(key);
    if (target && target.slug !== slug) { open(target.slug); return; }
    here?.scrollIntoView({ behavior: reduce() ? "auto" : "smooth", block: "start" });
  };

  const alone = ownDrawn(card);   // the owner's own sections of Home, each drawn by itself
  const x: AdvCtxPlus = {
    ...(isHome && heads?.gallery?.count ? { galleryMax: heads.gallery.count } : {}),
    ...(alone.size ? { skip: alone } : {}),
    ...(filledKey(card) ? { listWord: listWord(card.seo?.categoryKey ?? "", hi) } : {}),
    card, lang: L.lang, hi, t, ui: (en, h) => (hi ? h : en), waHref, wa, phone, mapLink, track,
    zoom: (images, i, alt) => setZoom({ images, i, alt: alt || c.name }),
    jump, goto: open, hrefFor: addr, qr, shareUrl, brand,
    pages, sectionHref: (key) => pages.forSection(key)?.href ?? `#adv-${key}`,
  };

  // The sections that have something to say, in the spec's order; the footer is drawn after <main>.
  const hasContact = !!(wa || phone);
  const has = (k: SectionKey) => sectionHasContent(k, c, hasContact);
  const drawn = spec.order.filter((k) => k !== "footer" && has(k));
  useReveal(rootRef, [spec, card, L.lang, slug]);
  // A section in the variant the spec names (createElement: the registry's component is looked up per section, not created).
  // The hero with 2–3 sliding banners when the owner set them (site.hero.slides), else the one hero.
  const slides = (card.site?.hero?.slides ?? []).filter((sl) => sl && sl.headline).slice(0, 3);
  // A list with no photo at all (a services list beside a photographed catalogue) is never drawn as photo tiles: "Big photo tiles" over
  // four services showed four tiles with one letter each (review of a mobile shop, 24 Nov 2026). It takes the layout of words that is
  // nearest in spirit, so two designs still draw the same list differently.
  const wordsFor = (cc: SiteContent, id: string) => (cc.offerings && cc.offerings.items.length > 0 && cc.offerings.items.every((o) => !o.images[0]) ? NO_PHOTO_LAYOUT[id] ?? id : id);
  // The owner's banner settings (site.banner, lib/site-banner.ts): a wrapper with data-… that the banner's CSS reads. Nothing stored (or
  // nothing this design can draw) = no wrapper at all, the page exactly as before.
  const bn = bannerOf(card);
  const bnCan = bannerCan("adv", variantOf(spec, "hero"));
  const bnAttrs = bannerAttrs(bn, bnCan);
  const inBanner = (el: ReturnType<typeof createElement>) => (bnAttrs ? createElement("div", { className: "adv-bn", ...bnAttrs }, el) : el);
  const slotWith = (k: SectionKey, index: number, cc: SiteContent, own: AdvCtxPlus = x) => k === "hero" && slides.length >= 2
    // (sliding banners: each banner carries the settings itself, with its own place for the words — no wrapper around them all)
    ? createElement(HeroSlides, { c: cc, spec, x, index, slides, attrsFor: (s: (typeof slides)[number]) => slideAttrs(bn, s, bnCan), Hero: variantComponent(k, variantOf(spec, k)) as ComponentType<VariantProps>, ...(bn?.speed !== undefined ? { every: slideMs(bn, 5500) } : {}) })
    : k === "hero" ? inBanner(createElement(variantComponent(k, variantOf(spec, k)), { c: cc, spec, x, index }))
    : k === "gallery" && framesOf(cc, own).length < 3
      ? createElement(GallerySmall, { c: cc, spec, x: own, index })
      : createElement(variantComponent(k, k === "services" ? wordsFor(cc, variantOf(spec, k)) : variantOf(spec, k)), { c: cc, spec, x: own, index });
  const slot = (k: SectionKey, index: number) => slotWith(k, index, c);

  // Section links of other files (`#adv-about` in a footer) become the real address of the page, so they open in a new tab and
  // crawl; their click already goes through `jump`.
  useEffect(() => {
    const el = rootRef.current; if (!el) return;
    el.querySelectorAll<HTMLAnchorElement>('a[href^="#adv-"]').forEach((a) => {
      const key = (a.getAttribute("href") ?? "").slice(5);
      const target = pages.forSection(key);
      if (target) a.setAttribute("href", target.href);
    });
  });

  // A page change updates the tab's title (the server rendered the right one for the first load).
  const firstTitle = useRef<string | null>(null);
  useEffect(() => {
    if (linkBase === undefined) return;
    if (firstTitle.current === null) { firstTitle.current = document.title; return; }
    const city = c.city ? `, ${c.city}` : "";
    setDocTitle(route.kind === "home" ? (firstTitle.current ?? document.title)
      : route.kind === "item" ? `${t(route.item.item.name)} | ${c.name}${city}`
      : `${t(route.entry.label)} – ${c.name}${city}`);
  }, [slug]); // eslint-disable-line react-hooks/exhaustive-deps

  const item = route.kind === "item" ? route.item : null;
  const itemPrice = item ? (item.item.price ?? "").trim() : "";
  const word = catalogLabel(recipeFor(card.seo?.categoryKey ?? "").catalog, hi ? "hi" : "en");
  const catPage = pages.byRole("catalogue");
  const catCount = catPage ? pageItems(items, card, catPage.slug).length : 0;
  const galPage = pages.byRole("gallery");
  const shotCount = galPage ? shotsOf(card.pages.filter((p) => !p.hidden).flatMap((p) => p.blocks)).length : 0;
  // On the home page a band after the catalogue and the gallery leads into the page that holds all of it.
  const seeMore = (k: SectionKey) => {
    if (k === "services" && catPage && catCount > 0) return <SeeMore x={x} href={catPage.href} slug={catPage.slug} label={hi ? `सभी ${word} देखें` : `Browse all ${word.toLowerCase()}`} count={hi ? `${catCount} आइटम` : `${catCount} ${catCount === 1 ? "item" : "items"}`} />;
    if (k === "gallery" && galPage && shotCount > Math.min(c.gallery.length, x.galleryMax ?? c.gallery.length)) return <SeeMore x={x} href={galPage.href} slug={galPage.slug} label={x.ui("See the full gallery", "पूरी गैलरी देखें")} count={hi ? `${shotCount} फ़ोटो` : `${shotCount} photos`} />;
    return null;
  };

  // On a complete website's Home (lib/home-parts.ts): only when the list has more than Home shows, and only the hard-edged designs make
  // it a coloured band. The photos open full screen from their own last tile, and Gallery stands in the menu.
  const homeMore = c.offerings && c.offerings.total > homeItems(c.offerings).items.length && catPage && catCount > 0
    ? <SeeMore x={x} quiet={spec.shape !== "sharp"} href={catPage.href} slug={catPage.slug} label={hi ? `सभी ${catCount} देखें` : `See all ${catCount}`} count={t(catPage.label)} />
    : null;

  const lang = <LanguagePicker lang={L.lang} setLang={L.setLang} busy={L.translating} theme={theme} choices={L.choices} />;
  const logo = c.hm.logo ? <Pic src={c.hm.logo} alt="" eager w={170} /> : <Wordmark name={t(c.name)} lang={L.lang} />;
  const bodyProps = { c, spec, x, chrome, slot, has, items, updates, slotWith, lang: L.lang, hasContact };
  const homePage = card.pages.find((p) => p.slug === first);
  const drafts = Array.isArray(card.site?.drafts) ? card.site.drafts.slice(0, DRAFTS_PER_PAGE) : [];
  // A whole-page design draws them on its home page through <HomeDrafts /> (draft-host.tsx), in its own tokens.
  // Round 3: a section may stand on an inner page (recipe.place — kit-recipe.ts draftsOnPage): this page draws the ones placed on it,
  // each with its number in the whole list. The bridal store draws its own inner pages, so there every section stays on home.
  const inWhole = WHOLE_DESIGNS.some((w) => w.is(spec)) || isStore1(spec) || isStore2(spec);
  const draftPage = route.kind === "home" ? "home" : route.kind === "page" && pages0.byRole(route.entry.role)?.slug === route.entry.slug ? route.entry.role : "";
  // 16 Dec 2026 (owner: "jis page par Add dabaya, wahin, usi jagah"): a section added from a page's Add section carries `at` — that
  // page's slug and the section it follows. It stands on that page (home when the page is gone) and right after that section when the
  // page draws it (flow.tsx afterBlock); else in the old place above the closing strip. Never twice (kit-recipe.ts draftSpots).
  const stores = isStore1(spec) || isStore2(spec);
  const hereSlug = route.kind === "home" ? pages0.list.find((e) => e.role === "home")?.slug ?? first : route.kind === "page" ? route.entry.slug : "";
  const onPage = drafts.length ? draftsOnPage(drafts, draftPage, stores ? null : new Set<string>(pages0.list.map((e) => e.role)), { slug: hereSlug, slugs: stores ? null : new Set<string>(pages0.list.map((e) => e.slug)) }) : [];
  // The owner's page drawn section by section here: the home page of a design made of sections, any inner page with its own sections.
  const homeOwnList = isHome ? homeList(card) : null;
  const flowPage = route.kind === "home" ? (homeOwnList ? undefined : homePage) : route.kind === "page" && route.entry.role !== "updates" ? route.page : undefined;
  // (Home kept in one list, lib/home-parts.ts: the section it follows is one of that list, by its name in the design on show)
  const spots = homeOwnList ? draftSpots(onPage, new Set<string>(["hero", ...homeKeys(card)]), (k) => (k === "hero" ? k : keyNow(card, k)))
    : draftSpots(onPage, onPage.length && flowPage ? drawnBlockIds(card, flowPage, route.kind === "home") : new Set<string>());
  const drawDrafts = (list: typeof onPage) => (inWhole ? <WholeDrafts drafts={list.map((o) => o.d)} at={list.map((o) => o.n)} c={c} x={x} /> : <>{list.map(({ d, n }) => <DraftSection key={n} draft={d} n={n} c={c} x={x} />)}</>);
  const afterBlock = spots.after.size ? (id: string) => { const l = spots.after.get(id); return l ? drawDrafts(l) : null; } : undefined;
  const wholeDrafts = spots.rest.length && inWhole ? drawDrafts(spots.rest) : null;
  const innerDrafts = isHome || !spots.rest.length ? null : drawDrafts(spots.rest);
  const wholeDraftCss = drafts.length ? `${DRAFT_CSS}${DRAFT_WHOLE_CSS}` : "";
  // Home as ONE list in every design (lib/home-parts.ts): the design's sections and the ones the owner added, in the owner's order. A
  // section the owner added is drawn from its own block, the way a page made of sections draws it.
  const homeOrder = homeOwnList ? {
    keys: homeKeys(card), after: afterBlock,
    own: (id: string, i: number, name?: string) => {
      const b = homePage?.blocks.find((q) => q.id === id);
      if (!b || !homePage) return null;
      const only: AdvCtxPlus = { ...x, only: id, galleryMax: undefined };
      // (inside a whole-page design: on that design's own paper, never the library's second colour)
      return (
        <OwnHeadCtx.Provider value={{ title: "title" in b && typeof b.title === "string" ? t(b.title.trim()) : "" }}>
          <FlowSections card={card} page={{ ...homePage, blocks: [b] }} c={c} spec={spec} x={only} chrome={chrome} lang={L.lang} hasContact={hasContact} slotWith={(k, n, cc) => slotWith(k, n, cc, only)} items={items} home start={inWhole ? 2 : i + 1} wsec={name} />
        </OwnHeadCtx.Provider>
      );
    },
  } : null;

  // The whole-page designs (Phase 6 of docs/website-engine-roadmap.md): each draws its own header, home and footer; the other pages
  // keep the advanced page bodies inside its shell. One row each — the Showroom (showroom.tsx, motors), the Kitchen (food.tsx: sweets,
  // bakery, restaurant, dhaba, cafe), the Practice (care.tsx: clinic, dentist, ayurveda, lab, salon, spa), the Address (estate.tsx:
  // real estate, builders, hotels, lodges, homestays), the Campus (campus.tsx: coaching, school, play school, college, gym, yoga), the Desk (desk.tsx: home services, CA, IT, creative, travel), the Profile (profile.tsx: leader, temple, NGO, samaj).
  const wholeDesign = WHOLE_DESIGNS.find((w) => w.is(spec));
  if (wholeDesign) {
    const Whole = wholeDesign.Site;
    const wholeAccent = paintAccent(spec, advancedPalette(card, spec)) || (typeof wholeDesign.accent === "function" ? wholeDesign.accent(card) : wholeDesign.accent);
    // The owner's own words (site.heads) reach the whole-page designs too, the same way as a website made of sections.
    return (
      <HeadsCtx.Provider value={heads}><HeadsHomeCtx.Provider value={isHome}><TranslateCtx.Provider value={t}>
        <style dangerouslySetInnerHTML={{ __html: `${SMART_CSS}${HERO_CSS}.site[data-adv]{${advancedVars(card, spec)}}${ADV_BASE_CSS}${PAGES_CSS}${VARIANT_CSS}${INSTALL_APP_CSS}${wholeDesign.css}${paintCss(spec, advancedPalette(card, spec))}${HOME_PARTS_CSS}${HOME_LIST_CSS}${BOOK_CSS}${wholeDraftCss}${modulesCss(card)}` }} />
        <div ref={rootRef} lang={L.lang} className="site min-h-screen flex flex-col" data-hd-static={pages.header?.sticky === false ? "" : undefined} data-hd-logo={pages.header?.logo} data-adv="" data-motion={spec.motion} data-shape={spec.shape} data-density={spec.density} data-page={route.kind === "page" ? route.entry.role : route.kind}>
          <NoticeBar card={card} hi={hi} />
          <HomeOrderProvider value={homeOrder}><DraftsProvider value={isHome ? <ModuleSections c={c} x={x} whole>{wholeDrafts}</ModuleSections> : null}><Whole card={card} c={c} x={x} items={items} route={route} open={open} logo={logo} lang={lang} parts={spec.parts} updates={updates}
            fallback={route.kind === "home" ? null : <AdvPageBody route={route} {...bodyProps} drafts={innerDrafts} afterBlock={afterBlock} />} /></DraftsProvider></HomeOrderProvider>
          {linkBase !== undefined && !free && premiumOn(card) && <InstallSiteApp name={t(c.name)} hi={hi} accent={wholeAccent} onTrack={(k) => track(k)} />}
          <CartBar x={x} biz={t(c.name)} accent={wholeAccent} />
          {zoom && <ImageLightbox videos={galleryVideos(card)} images={zoom.images} index={zoom.i} onIndex={(i) => setZoom({ ...zoom, i })} onClose={() => setZoom(null)} alt={zoom.alt} />}
          {card.popup?.enabled && linkBase !== undefined && <WelcomePopup card={card} theme={theme} active={isHome ? "home" : slug} />}
          {linkBase !== undefined && <NoticePopup card={card} theme={theme} active={isHome ? "home" : slug} hi={hi} />}
          {!free && premiumOn(card) && <CardChat username={card.username} name={card.name} theme={theme} />}
          {nudge && joinHandle && !brand && <JoinNudge username={card.username} href={`/signup?by=${encodeURIComponent(joinHandle)}`} lang={L.lang} page={isHome ? "home" : slug} />}
          {shubhora && !brand && <ShubhoraBar username={card.username} joinHref={shubhora.joinHref} moreHref={shubhora.moreHref} free={shubhora.free !== false} lang={L.lang} aboveBar={false} />}
        </div>
      </TranslateCtx.Provider></HeadsHomeCtx.Provider></HeadsCtx.Provider>
    );
  }

  // Bridal Design 1 is a whole fashion store (store1.tsx): its own header, pages and footer; the pages it has no template for keep
  // the advanced page bodies inside its shell.
  if (isStore1(spec) || isStore2(spec)) {
    return (
      <HeadsCtx.Provider value={heads}><HeadsHomeCtx.Provider value={isHome}><TranslateCtx.Provider value={t}>
        <style dangerouslySetInnerHTML={{ __html: `${SMART_CSS}${HERO_CSS}.site[data-adv]{${advancedVars(card, spec)}}${ADV_BASE_CSS}${PAGES_CSS}${VARIANT_CSS}${INSTALL_APP_CSS}${STORE1_CSS}${HOME_PARTS_CSS}${HOME_LIST_CSS}${BOOK_CSS}${wholeDraftCss}${modulesCss(card)}` }} />
        <div ref={rootRef} lang={L.lang} className="site min-h-screen flex flex-col" data-hd-static={pages.header?.sticky === false ? "" : undefined} data-hd-logo={pages.header?.logo} data-adv="" data-motion={spec.motion} data-shape={spec.shape} data-density={spec.density} data-page={route.kind === "page" ? route.entry.role : route.kind}>
          <NoticeBar card={card} hi={hi} />
          <HomeOrderProvider value={homeOrder}><DraftsProvider value={isHome ? <ModuleSections c={c} x={x} whole>{wholeDrafts}</ModuleSections> : null}><Store1 card={card} c={c} x={x} items={items} route={route} open={open} logo={logo} lang={lang} look={isStore2(spec) ? "studio" : "store"} parts={spec.parts}
            tint={spec.palette.own ? { h: advancedPalette(card, spec).h, c: advancedPalette(card, spec).c } : null} corners={spec.palette.corners ? spec.shape : undefined}
            fallback={route.kind === "home" ? null : <AdvPageBody route={route} {...bodyProps} drafts={innerDrafts} afterBlock={afterBlock} />} /></DraftsProvider></HomeOrderProvider>
          {linkBase !== undefined && !free && premiumOn(card) && <InstallSiteApp name={t(c.name)} hi={hi} accent="#7a1f2e" onTrack={(k) => track(k)} />}
          <CartBar x={x} biz={t(c.name)} accent="#7a1f2e" />
          {zoom && <ImageLightbox videos={galleryVideos(card)} images={zoom.images} index={zoom.i} onIndex={(i) => setZoom({ ...zoom, i })} onClose={() => setZoom(null)} alt={zoom.alt} />}
          {card.popup?.enabled && linkBase !== undefined && <WelcomePopup card={card} theme={theme} active={isHome ? "home" : slug} />}
          {linkBase !== undefined && <NoticePopup card={card} theme={theme} active={isHome ? "home" : slug} hi={hi} />}
          {!free && premiumOn(card) && <CardChat username={card.username} name={card.name} theme={theme} />}
          {nudge && joinHandle && !brand && <JoinNudge username={card.username} href={`/signup?by=${encodeURIComponent(joinHandle)}`} lang={L.lang} page={isHome ? "home" : slug} />}
          {shubhora && !brand && <ShubhoraBar username={card.username} joinHref={shubhora.joinHref} moreHref={shubhora.moreHref} free={shubhora.free !== false} lang={L.lang} aboveBar={false} />}
        </div>
      </TranslateCtx.Provider></HeadsHomeCtx.Provider></HeadsCtx.Provider>
    );
  }

  return (
    <HeadsCtx.Provider value={heads}><HeadsHomeCtx.Provider value={isHome}><TranslateCtx.Provider value={t}>
      <style dangerouslySetInnerHTML={{ __html: `${SMART_CSS}${HERO_CSS}.site[data-adv]{${advancedVars(card, spec)}}${ADV_BASE_CSS}${CHROME_CSS}${NAV_CSS}${PAGES_CSS}${VARIANT_CSS}${tradeHeroCss(variantOf(spec, "hero"))}${INSTALL_APP_CSS}${homeOrder ? HOME_LIST_CSS : ""}${BOOK_CSS}${drafts.length ? DRAFT_CSS : ""}${modulesCss(card)}` }} />
      <div ref={rootRef} lang={L.lang} className="site min-h-screen flex flex-col" data-adv="" data-motion={spec.motion} data-shape={spec.shape} data-density={spec.density} data-page={route.kind === "page" ? route.entry.role : route.kind}>
        <a href="#adv-main" className="nv-skip" onClick={(e) => { e.preventDefault(); const m = document.getElementById("adv-main"); m?.focus({ preventScroll: true }); m?.scrollIntoView({ block: "start" }); }}>{hi ? "सीधे कंटेंट पर जाएँ" : "Skip to content"}</a>
        {barLive && !barClosed && (
          <div className="adv-ann has-x" style={{ position: "relative", zIndex: 31 }}>
            <Megaphone size={16} aria-hidden="true" />
            {barHref ? <a href={barHref} target="_blank" rel="noreferrer">{t(bar!.text)}</a> : <span>{t(bar!.text)}</span>}
            <button type="button" onClick={closeBar} aria-label={hi ? "बंद करें" : "Close"}><X size={16} /></button>
          </div>
        )}
        {c.offer && (
          <div className="adv-ann" role="note">
            <span className="adv-ann-full">{t(c.offer.title ? `${c.offer.title}: ${c.offer.text}` : c.offer.text)}</span>
            <span className="adv-ann-short">{t(c.offer.title ? `${c.offer.title}: ${firstSentence(c.offer.text)}` : firstSentence(c.offer.text))}</span>
            {wa && <a href={waHref(c.offer.title || c.offer.text)} target="_blank" rel="noreferrer" onClick={() => track("offer-strip")} aria-label={hi ? "यह ऑफ़र WhatsApp पर पाएँ" : t("Get this offer on WhatsApp")}>
              <span className="adv-ann-full">{hi ? "यह ऑफ़र WhatsApp पर पाएँ" : t("Get this offer on WhatsApp")}</span>
              {/* short on a phone */}
              <span className="adv-ann-short" aria-hidden="true">{hi ? "WhatsApp पर पाएँ" : "WhatsApp →"}</span>
            </a>}
          </div>
        )}

        <AdvHeader x={x} name={c.name} logo={logo} scrolled={scrolled} showCta={!isHome || pastHero} lang={lang} chrome={chrome} onHome={() => (isHome ? jump("top") : open(pages.home))}
          startHref={card.site?.signupNav ? (joinHandle ? `/signup?by=${encodeURIComponent(joinHandle)}` : "/signup") : undefined} />
        <NoticeBar card={card} hi={hi} />

        <main className={`relative flex-1 nv-page ${moved ? "nv-curtain" : ""}`} key={slug} id="adv-main" tabIndex={-1}>
          {route.kind === "home"
            // The home page is the hero, the business's facts, then the Home page's OWN sections in the owner's order (rasta 2,
            // 19 Nov 2026), and the WhatsApp / Call strip. Nothing of another page is drawn here.
            ? (
              <>
                {slot("hero", 0)}
                <div ref={heroEnd} aria-hidden="true" style={{ height: 1, marginTop: -1 }} />
                {card.jewelRate && <div className="mx-auto max-w-6xl px-5 pt-6 md:px-6"><TodayRate rate={card.jewelRate} accent={card.themeColor} hi={hi} /></div>}
                {card.jewelCatalog && <div className="mx-auto max-w-6xl px-5 pt-6 md:px-6"><CatalogueStrip card={card} hi={hi} /></div>}
                {/* A website that came complete from its template (lib/home-parts.ts): the products, the photos and the address of its other
                    pages stand on Home too, in this design's own order — the same as in the whole-page designs, and edited the same way. */}
                {homeOrder && homeOwnList && <HomeOrderProvider value={homeOrder}><HomeParts list={homeOwnList} parts={spec.parts}
                  draw={{
                    "home-facts": has("trust") && ((i) => slot("trust", i + 1)), about: has("about") && ((i) => slot("about", i + 1)),
                    "home-list": has("services") && ((i) => <>{slot("services", i + 1)}{homeMore}</>), "home-photos": has("gallery") && ((i) => slot("gallery", i + 1)),
                    "home-steps": has("process") && ((i) => slot("process", i + 1)), reviews: has("proof") && ((i) => slot("proof", i + 1)), faq: has("faq") && ((i) => slot("faq", i + 1)),
                    visit: has("visit") && ((i) => slot("visit", i + 1)), talk: has("cta") && slot("cta", 40),
                  }}
                  last={<>{spots.rest.map(({ d, n }) => <DraftSection key={n} draft={d} n={n} c={c} x={x} />)}<ModuleSections c={c} x={x} /></>} /></HomeOrderProvider>}
                {!homeOrder && <>
                {has("trust") && slot("trust", 1)}
                {homePage && <FlowSections card={card} page={homePage} c={c} spec={spec} x={x} chrome={chrome} lang={L.lang} hasContact={hasContact} slotWith={slotWith} items={items} home afterBlock={afterBlock} after={(k, cc) => (k === "services" && cc.offerings && cc.offerings.total > homeItems(cc.offerings).items.length ? seeMore(k) : null)} start={2} />}
                {/* Drafted sections (Phase 7, docs/kit-grows.md): only on a card that carries them (site.drafts) — data drawn by the one generic
                    renderer (draft.tsx), each checked again as it is drawn. No card carries any until round 2 writes them. */}
                {spots.rest.map(({ d, n }) => <DraftSection key={n} draft={d} n={n} c={c} x={x} />)}
                <ModuleSections c={c} x={x} />
                {has("cta") && slot("cta", 40)}
                </>}
              </>
            )
            : <AdvPageBody route={route} {...bodyProps} drafts={innerDrafts} afterBlock={afterBlock} />}
        </main>
        {slot("footer", drawn.length)}
        {/* The Premium website as the business's own app (owner, 31 Oct 2026): under the footer on the live site (not in previews), the
            browser's install box or the home-screen steps. The manifest comes with the page (app/c/[username]/render.tsx). */}
        {linkBase !== undefined && !free && premiumOn(card) && <InstallSiteApp name={t(c.name)} hi={hi} accent="var(--accent)" onTrack={(k) => track(k)} />}
        <CartBar x={x} biz={t(c.name)} accent="var(--accent)" />

        {/* The sticky action bar on phones: on the home page in only once the hero has scrolled away; an item's page leads with the item. */}
        <MobileBar x={x} shown={!isHome || pastHero} lead={item && !isShowcase(x) ? { title: t(item.item.name), price: itemPrice || undefined, waText: x.hi ? `नमस्ते ${c.name}, मुझे "${t(item.item.name)}"${itemPrice ? ` (${itemPrice})` : ""} के बारे में जानकारी चाहिए।` : `Hi ${c.name}, I saw your website — I'd like to know more about "${item.item.name}"${itemPrice ? ` (${itemPrice})` : ""}.` } : undefined} />
        {zoom && <ImageLightbox videos={galleryVideos(card)} images={zoom.images} index={zoom.i} onIndex={(i) => setZoom({ ...zoom, i })} onClose={() => setZoom(null)} alt={zoom.alt} />}
        {card.popup?.enabled && linkBase !== undefined && <WelcomePopup card={card} theme={theme} active={isHome ? "home" : slug} />}
        {linkBase !== undefined && <NoticePopup card={card} theme={theme} active={isHome ? "home" : slug} hi={hi} />}
        {!free && premiumOn(card) && <CardChat username={card.username} name={card.name} theme={theme} />}
        {nudge && joinHandle && !brand && <JoinNudge username={card.username} href={`/signup?by=${encodeURIComponent(joinHandle)}`} lang={L.lang} page={isHome ? "home" : slug} />}
        {shubhora && !brand && <ShubhoraBar username={card.username} joinHref={shubhora.joinHref} moreHref={shubhora.moreHref} free={shubhora.free !== false} lang={L.lang} aboveBar={!!(phone || wa || mapLink)} />}
      </div>
    </TranslateCtx.Provider></HeadsHomeCtx.Provider></HeadsCtx.Provider>
  );
}
