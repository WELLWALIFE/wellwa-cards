/* The home banner's own settings (owner, 15 Dec 2026: "banner ko perfect banana hai… user sab khud kar paye").
 *
 * ONE stored object, `card.site.banner`, beside `site.hero` (the words, the photo and the sliding banners stay where they are).
 * Rules, the same four as the header (lib/site-header.ts):
 *  1. Nothing stored = the banner is drawn exactly as before this file existed.
 *  2. Every reader (website, preview, editor panel) goes through `bannerOf` / `bannerButtons` / `bannerCan` here.
 *  3. Each rule has a test (site-banner.test.mjs).
 *  4. A setting a design cannot draw is not offered for it (`bannerCan`), so the panel never shows a control that does nothing. */
import type { Card, CardBlock } from "./types";
import { isEmptyBlock } from "./site-home";

export const BANNER_SIDES = ["left", "center", "right"] as const;
export const BANNER_PLACES = ["top", "middle", "bottom"] as const;
export const BANNER_SIZES = ["s", "l"] as const;          // unset = the design's own size
export const BANNER_HEIGHTS = ["s", "m", "l"] as const;   // small · medium · the whole screen; unset = the design's own
export const BANNER_SHADES = ["light", "deep"] as const;  // unset = the design's own veil over the photo
export const BANNER_BTN_KINDS = ["whatsapp", "call", "page", "map", "link", "none"] as const;
export type BannerSide = (typeof BANNER_SIDES)[number];
export type BannerPlace = (typeof BANNER_PLACES)[number];
export type BannerBtnKind = (typeof BANNER_BTN_KINDS)[number];

/** One of the banner's two buttons. No `kind` = the button the website picks by itself, with the owner's own words on it. */
export type BannerBtn = { kind?: BannerBtnKind; label?: string; /** CardPage.id, for kind "page". */ page?: string; /** https link, for kind "link". */ url?: string };

export type SiteBanner = {
  /** Where the words sit across the banner. */ side?: BannerSide;
  /** Where the words sit from top to bottom (a photo banner). */ place?: BannerPlace;
  /** The big line smaller or bigger. */ size?: (typeof BANNER_SIZES)[number];
  height?: (typeof BANNER_HEIGHTS)[number];
  /** Dark words over a light photo. */ ink?: "dark";
  shade?: (typeof BANNER_SHADES)[number];
  /** The small line over the big line, as the owner wrote it (replaces "Trade · City"). */ kicker?: string;
  btn1?: BannerBtn; btn2?: BannerBtn;
  /** A small offer tag over the words ("20% off this week"). */ badge?: string;
  /** Sliding banners: seconds on each one (3–12); 0 = they change only when tapped. */ speed?: number;
  /** A separate photo for phones (upright), https. */ phone?: string;
};

export const BANNER_LIMITS = { kicker: 60, label: 30, badge: 40, url: 300, speedMin: 3, speedMax: 12 };

const text = (v: unknown, max: number): string => (typeof v === "string" ? Array.from(v.replace(/\s+/g, " ").trim()).slice(0, max).join("") : "");
const oneOf = <T extends string>(v: unknown, list: readonly T[]): T | undefined => (typeof v === "string" && (list as readonly string[]).includes(v) ? (v as T) : undefined);
const httpsUrl = (v: unknown, max: number): string => (typeof v === "string" && v.length <= max && /^https:\/\/[^\s"'<>]+$/.test(v.trim()) ? v.trim() : "");
const webUrl = (v: unknown, max: number): string => (typeof v === "string" && v.trim().length <= max && /^https?:\/\/[^\s"'<>]{3,}$/.test(v.trim()) ? v.trim() : "");

function cleanBtn(raw: unknown): BannerBtn | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const o = raw as Record<string, unknown>;
  const kind = oneOf(o.kind, BANNER_BTN_KINDS);
  if (kind === "none") return { kind };
  const label = text(o.label, BANNER_LIMITS.label);
  const page = typeof o.page === "string" && /^[\w-]{1,60}$/.test(o.page) ? o.page : "";
  const url = webUrl(o.url, BANNER_LIMITS.url);
  // A page button with no page, a link button with no link: no setting at all (never a button that opens nothing).
  if (kind === "page" && !page) return undefined;
  if (kind === "link" && !url) return undefined;
  const out: BannerBtn = { ...(kind ? { kind } : {}), ...(label ? { label } : {}), ...(kind === "page" ? { page } : {}), ...(kind === "link" ? { url } : {}) };
  return Object.keys(out).length ? out : undefined;
}

/** Anything → only what the banner understands; null when nothing valid is left (= nothing stored). */
export function cleanBanner(raw: unknown): SiteBanner | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const out: SiteBanner = {};
  const side = oneOf(o.side, BANNER_SIDES); if (side) out.side = side;
  const place = oneOf(o.place, BANNER_PLACES); if (place) out.place = place;
  const size = oneOf(o.size, BANNER_SIZES); if (size) out.size = size;
  const height = oneOf(o.height, BANNER_HEIGHTS); if (height) out.height = height;
  if (o.ink === "dark") out.ink = "dark";
  const shade = oneOf(o.shade, BANNER_SHADES); if (shade) out.shade = shade;
  const kicker = text(o.kicker, BANNER_LIMITS.kicker); if (kicker) out.kicker = kicker;
  const b1 = cleanBtn(o.btn1); if (b1) out.btn1 = b1;
  const b2 = cleanBtn(o.btn2); if (b2) out.btn2 = b2;
  const badge = text(o.badge, BANNER_LIMITS.badge); if (badge) out.badge = badge;
  if (typeof o.speed === "number" && Number.isFinite(o.speed)) {
    const s = Math.round(o.speed);
    if (s === 0) out.speed = 0; else if (s >= BANNER_LIMITS.speedMin && s <= BANNER_LIMITS.speedMax) out.speed = s;
  }
  const phone = httpsUrl(o.phone, 400); if (phone) out.phone = phone;
  return Object.keys(out).length ? out : null;
}

/** The card's banner settings, cleaned again on the way out (an old or hand-edited value never reaches a renderer). */
export function bannerOf(card: Pick<Card, "site">): SiteBanner | null {
  const b = (card.site as { banner?: unknown } | undefined)?.banner;
  return b ? cleanBanner(b) : null;
}

/** The card's Google Maps link: its own map link, else the address block's link, else a search for the address; "" = none.
 *  (The header's Directions button reads the same three places, components/site-adv/nav.tsx.) */
export function mapLinkOf(card: Pick<Card, "links" | "pages">): string {
  const own = (card.links ?? []).find((l) => l.type === "location")?.value?.trim() ?? "";
  if (/^https?:\/\//i.test(own)) return own;
  for (const p of card.pages ?? []) for (const b of p.blocks) if (b.kind === "location") {
    if (/^https?:\/\//i.test((b.mapUrl ?? "").trim())) return b.mapUrl!.trim();
    if ((b.address ?? "").trim()) return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(b.address.trim())}`;
  }
  return "";
}

/** Milliseconds each sliding banner stays; 0 = no automatic change. `fallback` is the design's own time. */
export const slideMs = (b: SiteBanner | null, fallback: number): number => (b?.speed === undefined ? fallback : b.speed * 1000);

/* ================= the two buttons ================= */

export type BannerCta = { label: string; href: string; kind: "whatsapp" | "call" | "book" | "map" | "link" };

/** What the card can link to; the caller (lib/site-hero.ts) works these out once. */
export type BannerBtnFacts = {
  hi: boolean;
  /** The WhatsApp button as the website writes it today, when the card has a WhatsApp number. */ whatsapp?: { label: string; href: string };
  /** "Call 98765 43210". */ call?: { label: string; href: string };
  /** Google Maps link, "" when the card has no map link and no address. */ map: string;
  /** Pages a visitor can open: id, slug, name. */ pages: { id: string; slug: string; label: string }[];
};

/** One stored button → the button drawn, or null when the card cannot back it (no number, page gone): the caller then keeps its own. */
export function resolveBtn(btn: BannerBtn | undefined, f: BannerBtnFacts, fallback: BannerCta | undefined): BannerCta | null | undefined {
  if (!btn) return fallback;
  if (btn.kind === "none") return null;
  const named = (c: BannerCta): BannerCta => (btn.label ? { ...c, label: btn.label } : c);
  switch (btn.kind) {
    case undefined: return fallback ? named(fallback) : fallback;
    case "whatsapp": return f.whatsapp ? named({ ...f.whatsapp, kind: "whatsapp" }) : fallback;
    case "call": return f.call ? named({ ...f.call, kind: "call" }) : fallback;
    case "map": return f.map ? named({ label: f.hi ? "रास्ता देखें" : "Get directions", href: f.map, kind: "map" }) : fallback;
    case "page": { const p = f.pages.find((x) => x.id === btn.page); return p ? named({ label: p.label, href: `#${p.slug}`, kind: "book" }) : fallback; }
    case "link": return btn.url ? named({ label: f.hi ? "देखें" : "Open", href: btn.url, kind: "link" }) : fallback;
  }
}

/** The banner's two buttons. `auto` = what the website draws with nothing stored (returned untouched when `b` has no button).
 *  A removed first button hands its place to the second; `none: true` = the owner removed both. */
export function bannerButtons(b: SiteBanner | null, f: BannerBtnFacts, auto: { primary: BannerCta; secondary?: BannerCta }): { primary: BannerCta; secondary?: BannerCta; none?: true } {
  if (!b || (!b.btn1 && !b.btn2)) return auto;
  const one = resolveBtn(b.btn1, f, auto.primary);
  let two = resolveBtn(b.btn2, f, auto.secondary);
  // Two buttons doing the same thing are one button.
  if (one && two && one.href === two.href) two = null;
  if (one) return { primary: one, ...(two ? { secondary: two } : {}) };
  if (two) return { primary: two };
  return { primary: auto.primary, none: true };
}

/** The owner's own banner buttons one by one, for a design that draws its two buttons itself (the whole-page designs): only the one the
 *  owner changed is replaced, the other stays the design's own ("See the menu"). `label` alone = the design's button with the owner's words. */
export type OwnBtn = { cta?: BannerCta; label?: string; none?: true };
export function ownButtons(b: SiteBanner | null, f: BannerBtnFacts): { one?: OwnBtn; two?: OwnBtn } | null {
  const read = (btn: BannerBtn | undefined): OwnBtn | undefined => {
    if (!btn) return undefined;
    if (btn.kind === "none") return { none: true };
    if (!btn.kind) return btn.label ? { label: btn.label } : undefined;
    const cta = resolveBtn(btn, f, undefined);
    return cta ? { cta } : undefined;   // (nothing on the card to back it: the design keeps its own button)
  };
  const one = read(b?.btn1), two = read(b?.btn2);
  return one || two ? { ...(one ? { one } : {}), ...(two ? { two } : {}) } : null;
}

/* ================= what each design can draw ================= */

export type BannerCan = {
  /** Sides the words can be moved to ([] = the design places them itself). */ side: BannerSide[];
  place: boolean; height: boolean; size: boolean; ink: boolean; shade: boolean;
  /** Where this design puts the words when nothing is set: the choice the editor shows as picked (no "as the design" button). */
  home: { side: BannerSide; place: BannerPlace };
  buttons: boolean; kicker: boolean; badge: boolean; speed: boolean; phone: boolean;
};

const NONE: BannerCan = { home: { side: "left", place: "bottom" }, side: [], place: false, height: false, size: false, ink: false, shade: false, buttons: false, kicker: false, badge: false, speed: false, phone: false };
/** Premium banners whose words lie over the photo: everything can be moved. */
const OVER = new Set(["full-bleed", "storefront"]);
/** Photo on one side, words on the other: the two swap. */
const SWAP = new Set(["split-frame"]);
const TALL = new Set(["full-bleed", "storefront", "diagonal"]);
/** Retired banner designs and the design each is drawn as now (design review, 16 Dec 2026). The stored id stays; every rule here
 *  reads the design actually drawn, so a rule meant for the old one never bends the new one (a collage site gets no tall banner on
 *  mosaic). Safe to apply twice: a target maps to itself. video-first is drawn as editorial-marquee only without a clip, and both
 *  get the same rules here. */
const HERO_DRAWN: Record<string, string> = { "kinetic-type": "editorial-marquee", "pinned-story": "full-bleed", "parallax-collage": "mosaic" };
export const heroDrawnAs = (hero: string): string => HERO_DRAWN[hero] ?? hero;

/** `kind`: "adv" = a Premium design made of sections (`hero` = its banner design id); "whole" = a whole-page design (campus,
 *  showroom…), which draws its own banner; "basic" = the simple website. */
export function bannerCan(kind: "adv" | "whole" | "basic", hero?: string): BannerCan {
  // A whole-page design places its words itself; everything else about its banner is the owner's (28 Dec 2026: the same editing in every design).
  if (kind === "whole") return { ...NONE, size: true, buttons: true, kicker: true, badge: true, speed: true, phone: true };
  if (kind === "basic") return { ...NONE, buttons: true, kicker: true };
  const h = heroDrawnAs(hero ?? "");
  const over = OVER.has(h);
  // The shop window draws the owner's two buttons too now (16 Dec 2026); with none set it keeps its own "View the collection".
  return {
    side: over ? [...BANNER_SIDES] : SWAP.has(h) ? ["left", "right"] : [],
    home: { side: h === "storefront" ? "center" : "left", place: "bottom" },
    place: over, height: TALL.has(h), size: true, ink: over, shade: over,
    buttons: true, kicker: true, badge: true, speed: true, phone: h !== "product-spotlight",
  };
}

/** The attributes the website puts on the banner's wrapper (lib → CSS); undefined values are not written. Only what the
 *  design can draw is passed on, so a setting kept from another design never bends this one. */
export function bannerAttrs(b: SiteBanner | null, can: BannerCan): Record<string, string> | null {
  if (!b) return null;
  const out: Record<string, string> = {};
  if (b.side && can.side.includes(b.side)) out["data-side"] = b.side;
  if (b.place && can.place) out["data-place"] = b.place;
  if (b.size && can.size) out["data-size"] = b.size;
  if (b.height && can.height) out["data-h"] = b.height;
  if (b.ink && can.ink) out["data-ink"] = b.ink;
  if (b.shade && can.shade) out["data-shade"] = b.shade;
  return Object.keys(out).length ? out : null;
}

/* ================= one sliding banner's own place for its words (site.hero.slides[n]) ================= */

/** Where the words sit on ONE sliding banner (owner, 15 Dec 2026: "kisi me left aur kisi me right text karna ho"). Unset = the
 *  place set for all banners (site.banner.side / place), else the design's own. */
export type SlideSpot = { side?: BannerSide; place?: BannerPlace };
/** Anything → the two listed values only ({} when neither is set). */
export function cleanSlideSpot(raw: unknown): SlideSpot {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const side = oneOf(o.side, BANNER_SIDES), place = oneOf(o.place, BANNER_PLACES);
  return { ...(side ? { side } : {}), ...(place ? { place } : {}) };
}
/** The attributes on one sliding banner: the banner's settings, with this banner's own side / place over them. null = none. */
export function slideAttrs(b: SiteBanner | null, slide: SlideSpot | null | undefined, can: BannerCan): Record<string, string> | null {
  const own = cleanSlideSpot(slide);
  if (!own.side && !own.place) return bannerAttrs(b, can);
  return bannerAttrs({ ...(b ?? {}), ...own }, can);
}

/** A WEBSITE banner (the top banner, each sliding banner) keeps its own shape between 16:9 and 21:9. On a computer the banner is
 *  about 21:9 — one screen tall under the menu — so a picture made to that shape fills it edge to edge, and a 16:9 one is no longer
 *  cut to fit (owner, 21 Dec 2026: "jab aapne edit size 16:9 likha hai to site par bhi 16:9 fit hona chahiye" — every banner was cut
 *  to 16:9 on upload and then cut or padded again on the page). Outside that range it is cut to the nearer end. The phone card's own
 *  banner keeps 16:9. `SITE_BANNER_SIZE` is the line written under each website banner in the editors. */
export const SITE_BANNER = { min: 16 / 9, max: 21 / 9 } as const;
export const SITE_BANNER_SIZE = "1600 × 686 px (wide, 21:9)";
export const siteBannerRatio = (w: number, h: number): number => (w > 0 && h > 0 ? Math.min(SITE_BANNER.max, Math.max(SITE_BANNER.min, w / h)) : SITE_BANNER.min);

/** Where a banner's words land when they are dropped at (x, y) inside a banner w × h — the editor's window, where the words are
 *  dragged with the mouse (owner, 21 Dec 2026: "drag and drop — jahan set karna ho mouse se kheench ke wahin chhod dein"). They snap
 *  to the nearest place the design can draw: the sides it has across (thirds, or halves when it only swaps), thirds down. A place on
 *  the page, not a pixel: the same banner is drawn for a phone and a wide screen. {} when the design places its words itself. */
export function bannerSpotAt(x: number, y: number, w: number, h: number, can: Pick<BannerCan, "side" | "place">): SlideSpot {
  const part = (v: number, of: number, n: number) => (of > 0 && Number.isFinite(v) ? Math.min(n - 1, Math.max(0, Math.floor((v / of) * n))) : Math.floor(n / 2));
  const out: SlideSpot = {};
  if (can.side.length) out.side = can.side[part(x, w, can.side.length)];
  if (can.place) out.place = BANNER_PLACES[part(y, h, BANNER_PLACES.length)];
  return out;
}

/* ================= the banner of the other pages (CardPage.head) ================= */

export const HEAD_KINDS = ["ink", "split", "type", "poster"] as const;
export type HeadKind = (typeof HEAD_KINDS)[number];
/** The top of a page other than Home. Nothing set = the page's own first photo (else the home banner) in the shape the design
 *  gives, exactly as before. `side` / `size` / `height` / `btn` came with the Banner panel (15 Dec 2026). */
export type PageHead = {
  photo?: string; noPhoto?: boolean; line?: string; kind?: HeadKind; focus?: string;
  /** Where the words sit. */ side?: BannerSide;
  /** The page's name smaller or bigger. */ size?: (typeof BANNER_SIZES)[number];
  height?: (typeof BANNER_HEIGHTS)[number];
  /** One button under the words. Nothing stored = as before (no button; the catalogue page's own "Enquire"). kind "none" = no button at all. */ btn?: BannerBtn;
};
export const HEAD_LIMITS = { line: 160, label: 40 };

/** Anything → only what a page's top understands; null when nothing is left (= the page carries no `head`). */
export function cleanPageHead(raw: unknown): PageHead | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const out: PageHead = {};
  if (typeof o.focus === "string" && /^\d{1,3}% \d{1,3}%$/.test(o.focus)) out.focus = o.focus;
  if (typeof o.photo === "string" && o.photo.length <= 600 && /^(https:\/\/|\/)[^\s"'<>]+$/.test(o.photo)) out.photo = o.photo;
  if (o.noPhoto === true) out.noPhoto = true;
  const line = typeof o.line === "string" ? o.line.trim().slice(0, HEAD_LIMITS.line) : ""; if (line) out.line = line;
  const kind = oneOf(o.kind, HEAD_KINDS); if (kind) out.kind = kind;
  const side = oneOf(o.side, BANNER_SIDES); if (side) out.side = side;
  const size = oneOf(o.size, BANNER_SIZES); if (size) out.size = size;
  const height = oneOf(o.height, BANNER_HEIGHTS); if (height) out.height = height;
  const btn = cleanBtn(o.btn);
  // A button with no kind is nothing here (there is no automatic button to rename); "none" is kept: it takes off the
  // catalogue page's own "Enquire" button.
  if (btn && btn.kind) out.btn = btn;
  return Object.keys(out).length ? out : null;
}

/** The shape a page's top is drawn in — one rule for the website (Masthead) and the editor panel. `mast` = the design's own shape.
 *  The owner's own photo is always seen (a letters-only design gives way to the photo band); a photo card with no picture is letters. */
export function headKindDrawn(h: PageHead | null | undefined, mast: HeadKind, hasImage: boolean, photoPage = false): HeadKind {
  // A page that is its photos (photoPage — the Gallery, a page that opens with its gallery) shows one at its top the same way
  // (owner, 21 Dec 2026: "galary me banner nahi show ho raha" — a letters-only design left the Gallery's top without a picture).
  const photo = (!!h?.photo || (photoPage && hasImage)) && !h?.noPhoto;
  const want = h?.kind ?? (photo && (mast === "type" || mast === "poster") ? "ink" : mast);
  return want === "split" && !hasImage ? "type" : want;
}

/** The page is its photos: its first section with anything in it is a gallery (lib/site-advanced.ts pageRole gives the role
 *  "gallery" only to a page of photos alone; a gallery followed by a story is still a photo page at its top). */
export function opensWithPhotos(blocks: CardBlock[]): boolean {
  return blocks.find((b) => !isEmptyBlock(b))?.kind === "gallery";
}

/** The attributes on a page's top (lib → CSS). Nothing set = no attribute, so no rule can match. */
export function pageHeadAttrs(h: PageHead | null | undefined, kind: HeadKind): Record<string, string> | null {
  if (!h) return null;
  const out: Record<string, string> = {};
  // A photo card beside the name: "right" swaps the two (data-swap); the words themselves stay as the design sets them.
  if (h.side && kind === "split") { if (h.side === "right") out["data-swap"] = "1"; }
  else if (h.side) out["data-side"] = h.side;
  if (h.size) out["data-size"] = h.size;
  if (h.height) out["data-h"] = h.height;
  return Object.keys(out).length ? out : null;
}

/** The page's one button, or null (none stored, or the card cannot back it: no number, the page is gone, it points at itself). */
export function pageHeadBtn(h: PageHead | null | undefined, f: BannerBtnFacts, selfSlug?: string): BannerCta | null {
  const b = h?.btn;
  if (!b || !b.kind || b.kind === "none") return null;
  const c = resolveBtn(b, f, undefined) ?? null;
  if (c && b.kind === "page" && selfSlug && c.href === `#${selfSlug}`) return null;
  return c;
}

/** The part of a page's top that is its look (shape, where the words sit, size, height) — not its words, photo or button. */
export const HEAD_LOOK = ["kind", "side", "size", "height"] as const;
/** "Use this look on all pages": every page but Home takes `from`'s look; each keeps its own words, photo and button. */
export function spreadHeadLook<P extends { slug: string; head?: PageHead }>(pages: P[], from: string, homeSlug: string): P[] {
  const src = pages.find((p) => p.slug === from)?.head ?? {};
  return pages.map((p) => {
    if (p.slug === from || p.slug === homeSlug) return p;
    const head: PageHead = { ...(p.head ?? {}) };
    for (const k of HEAD_LOOK) { if (src[k] === undefined) delete head[k]; else (head as Record<string, unknown>)[k] = src[k]; }
    const { head: _was, ...bare } = p; void _was;
    return (Object.keys(head).length ? { ...bare, head } : bare) as P;
  });
}
/** True when some other page's look differs from this page's (the "use on all pages" button has something to do). */
export function headLookDiffers(pages: { slug: string; head?: PageHead }[], from: string, homeSlug: string): boolean {
  const src = pages.find((p) => p.slug === from)?.head ?? {};
  return pages.some((p) => p.slug !== from && p.slug !== homeSlug && HEAD_LOOK.some((k) => (p.head?.[k] ?? undefined) !== (src[k] ?? undefined)));
}

/** Plain words for the panel: a line that will be drawn small, or cut. */
export function bannerWarnings(words: { headline?: string; sub?: string }): { headline?: "long"; sub?: "long" } {
  const n = (s?: string) => Array.from((s ?? "").trim()).length;
  return { ...(n(words.headline) > 48 ? { headline: "long" as const } : {}), ...(n(words.sub) > 140 ? { sub: "long" as const } : {}) };
}
