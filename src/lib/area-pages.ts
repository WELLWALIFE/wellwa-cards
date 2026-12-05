// Area landing pages (docs/website-framework.md, round 6 — Google): "electric scooter in Rewari", "… in Gurgaon".
// One real page per place the OWNER said they serve (card.seo.areas, at most 10, plus the city) at /c/<user>/in/<area> — and /in/<area>
// on a connected own domain (proxy.ts). Pure: used by the page, its metadata and the sitemap.
//
// No doorway pages: only the owner's own places, nothing invented (the business's real address, its real offers, its real phone), and a
// card with too little to say (see `areaEnough`) gets noindex and stays out of the sitemap — the page still opens for a shared link.
// Behind AREA_PAGES=1 (off by default): new addresses on live websites.
import type { Card } from "@/lib/types";
import { cardPin, cut, offerings, seoFacts } from "@/lib/seo";

const clean = (s: unknown) => String(s ?? "").replace(/\s+/g, " ").trim();
const MAX_AREAS = 10;
/** Words that say how far a business reaches, not a place (seen live 5 Dec 2026: "IT in Online", "Sarees in All India" got pages). A page
 *  per such word is a doorway, not an area: they are never an area page, and a city that is one of them does not count either. */
const NOT_A_PLACE = /^(all[\s-]*india|pan[\s-]*india|india|bharat|online|worldwide|world[\s-]*wide|global|everywhere|anywhere|international|nationwide|all[\s-]*over[\s-]*india|across[\s-]*india|सारा भारत|पूरा भारत|पूरे भारत|भारत|ऑनलाइन|पूरी दुनिया)$/i;
export const isRealPlace = (name: string): boolean => { const n = clean(name).replace(/[.,]+$/, ""); return !!n && !NOT_A_PLACE.test(n); };

/** "Sector 14, Gurgaon" → "sector-14-gurgaon"; a Hindi name keeps its letters ("सोहना रोड" → "सोहना-रोड"). Never empty for a real name. */
export function areaSlug(name: string): string {
  const s = clean(name).toLowerCase();
  const ascii = s.normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");
  // Mostly Latin letters: the plain slug. Otherwise (Devanagari) keep the letters and marks, spaces → "-".
  if (ascii && ascii.replace(/-/g, "").length >= s.replace(/[^\p{L}\p{N}]/gu, "").length * 0.6) return ascii;
  return s.replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");
}

export type AreaEntry = { name: string; slug: string; city: boolean };

/** The places that get a page: the city first, then the owner's areas (max 10), each once. None at all unless the owner listed an
 *  area beyond the city — the city alone is what the home page already says. */
export function areaList(card: Pick<Card, "seo" | "pages" | "links" | "company" | "name" | "jobTitle">): AreaEntry[] {
  const f = seoFacts(card as Card);
  const out: AreaEntry[] = [];
  const seen = new Set<string>();
  const add = (name: string, city: boolean) => {
    const n = clean(name).slice(0, 60);
    const slug = n ? areaSlug(n) : "";
    if (!slug || seen.has(slug)) return;
    seen.add(slug); out.push({ name: n, slug, city });
  };
  const city = f.city && isRealPlace(f.city) ? f.city : "";
  const cityKey = city ? areaSlug(city) : "";
  const areas = f.areas.filter((a) => isRealPlace(a) && areaSlug(a) && areaSlug(a) !== cityKey).slice(0, MAX_AREAS);
  if (!areas.length) return [];
  if (city) add(city, true);
  for (const a of areas) add(a, false);
  return out;
}

export const findArea = (card: Parameters<typeof areaList>[0], slug: string | null | undefined): AreaEntry | null => {
  if (!slug) return null;
  let s = slug;
  try { s = decodeURIComponent(slug); } catch { /* keep as is */ }
  const key = s.normalize("NFC").toLowerCase();
  return areaList(card).find((a) => a.slug.normalize("NFC") === key) ?? null;
};

/** The real offers a page can name: services and products, not the build's sample products. */
export function realOffers(card: Card): string[] {
  const samples = new Set(card.pages.filter((p) => !p.hidden).flatMap((p) => p.blocks).flatMap((b) => (b.kind === "product" ? b.items.filter((i) => i.sample).map((i) => clean(i.name).toLowerCase()) : [])));
  return offerings(card).filter((n) => !samples.has(n.toLowerCase()));
}

/** Enough to be a page worth a search result ("too little" = noindex): a real address or map pin to visit or be served from, a phone /
 *  WhatsApp to reach, and at least 2 real offers. Each missing one is named, so the editor can say what to fill. */
export function areaEnough(card: Card): { ok: boolean; missing: ("address" | "phone" | "offers")[] } {
  const f = seoFacts(card);
  const missing: ("address" | "phone" | "offers")[] = [];
  if (!f.address && !cardPin(card)) missing.push("address");
  if (!f.phone) missing.push("phone");
  if (realOffers(card).length < 2) missing.push("offers");
  return { ok: !missing.length, missing };
}

const isHi = (card: Pick<Card, "language">) => card.language === "hi";

/** The trade in a few words: the first of the business type ("Electric scooter dealer / showroom" → "Electric scooter dealer"), else the
 *  words under the name, else the first offer. */
export function tradeWords(card: Card): string {
  const f = seoFacts(card);
  const first = f.category.split(/\s*[\/,&|]\s*/)[0]?.trim() ?? "";
  const t = first || clean(card.jobTitle).split(/\s*[\/,&|]\s*/)[0]?.trim() || realOffers(card)[0] || "";
  return t.toLowerCase() === f.business.toLowerCase() ? "" : t;
}

/** "<trade> in <Area> — <Business>" (Hindi: "<Area> में <trade> — <Business>"), 70 characters at most, the business kept. */
export function areaTitle(card: Card, area: AreaEntry): string {
  const f = seoFacts(card);
  const t = tradeWords(card);
  const head = isHi(card) ? (t ? `${area.name} में ${t}` : `${area.name} में`) : (t ? `${t} in ${area.name}` : `In ${area.name}`);
  const full = `${head} — ${f.business}`;
  return full.length <= 70 ? full : cut(head, 70);
}

/** The page's heading: the same words as the title (one page, one subject). */
export const areaHeading = areaTitle;

/** The line that says this business serves the place — from where, in its own address's words. */
export function areaServesLine(card: Card, area: AreaEntry): string {
  const f = seoFacts(card);
  if (isHi(card)) {
    if (area.city) return f.address ? `${f.business} — ${area.name} में, पता: ${f.address}` : `${f.business} — ${area.name} में`;
    return `${f.business} ${area.name} में सेवा देता है${f.city ? ` (${f.city} से)` : ""}.`;
  }
  if (area.city) return f.address ? `${f.business} is in ${area.name}: ${f.address}.` : `${f.business} is in ${area.name}.`;
  return `${f.business} serves customers in ${area.name}${f.city ? ` from ${f.city}` : ""}.`;
}

/** 160 characters: who serves the place, the first offers, how to reach them. */
export function areaDescription(card: Card, area: AreaEntry): string {
  const f = seoFacts(card);
  const offers = realOffers(card).slice(0, 3).join(", ");
  const hi = isHi(card);
  const reach = f.phone ? (hi ? ` कॉल / WhatsApp: ${f.phone}.` : ` Call or WhatsApp ${f.phone}.`) : "";
  const lead = areaServesLine(card, area).replace(/\.$/, "") + ".";
  const mid = offers ? (hi ? ` ${offers}.` : ` ${offers}.`) : "";
  const full = `${lead}${mid}${reach}`;
  if (full.length <= 160) return full;
  const noMid = `${lead}${reach}`;
  return noMid.length <= 160 ? noMid : cut(lead, 160);
}

/** Directions to the business: its exact pin when the card has one, else its address. "" when it has neither. */
export function directionsHref(card: Card): string {
  const pin = cardPin(card);
  if (pin) return `https://www.google.com/maps/dir/?api=1&destination=${pin.lat},${pin.lng}`;
  const a = seoFacts(card).address;
  return a ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(a)}` : "";
}

/** The address of an area's page under a home ("https://x.in" or "https://shubhora.com/c/x"). */
export const areaUrl = (home: string, area: AreaEntry) => `${home}/in/${encodeURIComponent(area.slug)}`;

/** The sitemap's area pages: none unless the card has enough (areaEnough). */
export function areaUrls(home: string, card: Card): string[] {
  if (!areaEnough(card).ok) return [];
  return areaList(card).map((a) => areaUrl(home, a));
}

/** The switch: area pages answer (and enter the sitemap) only when the server says so. */
export const areaPagesOn = () => process.env.AREA_PAGES === "1";
