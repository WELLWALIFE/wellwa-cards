/* The home banner's own settings (owner, 15 Dec 2026: "banner ko perfect banana hai… user sab khud kar paye").
 *
 * ONE stored object, `card.site.banner`, beside `site.hero` (the words, the photo and the sliding banners stay where they are).
 * Rules, the same four as the header (lib/site-header.ts):
 *  1. Nothing stored = the banner is drawn exactly as before this file existed.
 *  2. Every reader (website, preview, editor panel) goes through `bannerOf` / `bannerButtons` / `bannerCan` here.
 *  3. Each rule has a test (site-banner.test.mjs).
 *  4. A setting a design cannot draw is not offered for it (`bannerCan`), so the panel never shows a control that does nothing. */
import type { Card } from "./types";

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

/* ================= what each design can draw ================= */

export type BannerCan = {
  /** Sides the words can be moved to ([] = the design places them itself). */ side: BannerSide[];
  place: boolean; height: boolean; size: boolean; ink: boolean; shade: boolean;
  buttons: boolean; kicker: boolean; badge: boolean; speed: boolean; phone: boolean;
};

const NONE: BannerCan = { side: [], place: false, height: false, size: false, ink: false, shade: false, buttons: false, kicker: false, badge: false, speed: false, phone: false };
/** Premium banners whose words lie over the photo: everything can be moved. */
const OVER = new Set(["full-bleed", "storefront"]);
/** Photo on one side, words on the other: the two swap. */
const SWAP = new Set(["split-frame"]);
const TALL = new Set(["full-bleed", "storefront", "diagonal", "parallax-collage"]);
/** Banners that draw their own buttons (a shop's "View the collection"): the two buttons are not ours to change there. */
const OWN_BTNS = new Set(["storefront"]);

/** `kind`: "adv" = a Premium design made of sections (`hero` = its banner design id); "whole" = a whole-page design (campus,
 *  showroom…), which draws its own banner; "basic" = the simple website. */
export function bannerCan(kind: "adv" | "whole" | "basic", hero?: string): BannerCan {
  if (kind === "whole") return NONE;
  if (kind === "basic") return { ...NONE, buttons: true, kicker: true };
  const h = hero ?? "";
  const over = OVER.has(h);
  return {
    side: over ? [...BANNER_SIDES] : SWAP.has(h) ? ["left", "right"] : [],
    place: over, height: TALL.has(h), size: true, ink: over, shade: over,
    buttons: !OWN_BTNS.has(h), kicker: true, badge: true, speed: true, phone: h !== "kinetic-type" && h !== "product-spotlight",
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

/** Plain words for the panel: a line that will be drawn small, or cut. */
export function bannerWarnings(words: { headline?: string; sub?: string }): { headline?: "long"; sub?: "long" } {
  const n = (s?: string) => Array.from((s ?? "").trim()).length;
  return { ...(n(words.headline) > 48 ? { headline: "long" as const } : {}), ...(n(words.sub) > 140 ? { sub: "long" as const } : {}) };
}
