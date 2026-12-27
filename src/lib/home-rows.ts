// The website editor's list of the Home page, for every design that keeps Home in one list (lib/home-parts.ts): one row per section, top
// to bottom, with the same buttons and the same names whichever of the twelve designs is on show (owner, 27 Dec 2026: "एडिट का ऑप्शन सभी का
// सिमिलर रहना चाहिए। डिजाइन कोई भी हो, एडिट कर पाए"). Pure: the list, the bar on the page, the menu's "a part of the home page" and the
// tests read this one file. A website whose Home draws its own blocks one by one has no such list (the editor's older rows).
import type { Card, CardBlock } from "./types";
import { SHOWROOM_SECTION_LABELS, homeSlugOf, isOwnKey, type HomeKey, type ShowroomParts, type ShowroomSection } from "./site-advanced";
import { formOf, homeKeys, isMainList } from "./home-parts";
import { isEmptyBlock } from "./site-home";

export type HomeKeyRow = {
  /** The section's own name in the list: "menu", "home-photos", "own-<block id>". */
  key: HomeKey;
  /** The same name as the bar on the page and the menu use: "sec:<key>". */
  id: string;
  name: string;
  /** What it is, for its icon: a block's kind, or what its form holds. */
  icon: string;
  /** Off the website for now; it keeps its place in the list. */
  hidden: boolean;
  /** The owner's own section: the block behind it. */
  blockId?: string;
};

/** What a section's form holds → the kind of block whose icon stands for it. */
const ICON: Record<string, string> = { products: "product", gallery: "gallery", photos: "image", about: "about", details: "highlights", reviews: "testimonials", where: "location", buttons: "cta", home: "trust", pages: "showcase" };

const design = (card: Pick<Card, "site">) => (card.site as { advanced?: { parts?: ShowroomParts } } | undefined)?.advanced;
/** A block's kind in plain words, when it has no heading of its own. */
const KIND: Partial<Record<CardBlock["kind"], [string, string]>> = {
  about: ["Text", "लिखाई"], highlights: ["Key points", "खास बातें"], services: ["Services", "सेवाएँ"], product: ["Products", "प्रोडक्ट"], gallery: ["Photos", "फ़ोटो"], image: ["Photos", "फ़ोटो"], carousel: ["Photos", "फ़ोटो"],
  video: ["Video", "वीडियो"], testimonials: ["Reviews", "ग्राहकों की राय"], faq: ["Questions", "सवाल-जवाब"], hours: ["Timings", "समय"], location: ["Address", "पता"], contact: ["Contact form", "संपर्क फ़ॉर्म"], form: ["Form", "फ़ॉर्म"],
  cta: ["Button", "बटन"], story: ["Story", "कहानी"], table: ["Price list", "दाम की सूची"], showcase: ["Showcase", "Showcase"], compare: ["Comparison", "तुलना"], offer: ["Offer", "ऑफ़र"], appointment: ["Booking", "बुकिंग"], pdf: ["PDF", "PDF"],
};
export function ownName(b: CardBlock, hi: boolean): string {
  const title = "title" in b && typeof b.title === "string" ? b.title.trim() : "";
  return title || (KIND[b.kind] ?? [b.kind, b.kind])[hi ? 1 : 0];
}

/** Every section of Home, the hidden ones too, in the order the website draws them. Empty when Home draws its blocks one by one. */
export function homeKeyRows(card: Card, hi: boolean): HomeKeyRow[] {
  const keys = homeKeys(card);
  if (!keys.length) return [];
  const offKeys = new Set<string>(design(card)?.parts?.hide ?? []), offBlocks = new Set(card.site?.home?.hidden ?? []);
  const blocks = card.pages.find((p) => p.slug === homeSlugOf(card))?.blocks ?? [];
  return keys.flatMap((key): HomeKeyRow[] => {
    if (isOwnKey(key)) {
      const b = blocks.find((q) => q.id === key.slice(4));
      return b && !isEmptyBlock(b) ? [{ key, id: `sec:${key}`, name: ownName(b, hi), icon: b.kind, hidden: offBlocks.has(b.id), blockId: b.id }] : [];
    }
    const label = SHOWROOM_SECTION_LABELS[key];
    const form = formOf(card, key).tab;
    return [{ key, id: `sec:${key}`, name: label ? label[hi ? 1 : 0] : key, icon: form === "text" ? (key === "faq" ? "faq" : "services") : ICON[form] ?? "showcase", hidden: offKeys.has(key) }];
  });
}

/** The section on show that holds what a form of the editor changes ("reviews" → the reviews): where the window goes when that form opens
 *  from the list. For the products it is the list itself, not the strip of categories above it. */
export function rowOfForm(card: Card, rows: readonly HomeKeyRow[], tab: string): HomeKeyRow | undefined {
  const fits = rows.filter((r) => !r.hidden && formOf(card, r.key).tab === tab);
  return (tab === "products" ? fits.find((r) => isMainList(r.key)) : undefined) ?? fits.find((r) => !r.blockId) ?? fits[0];
}

/** One section moved past its next visible neighbour: the whole list again (parts.order), or null when there is nowhere to go. */
export function movedKeys(rows: readonly HomeKeyRow[], key: string, dir: -1 | 1): HomeKey[] | null {
  const seen = rows.filter((r) => !r.hidden || r.key === key);
  const a = seen.findIndex((r) => r.key === key), other = seen[a + dir];
  if (a < 0 || !other) return null;
  const rest = rows.map((r) => r.key).filter((k) => k !== key);
  rest.splice(rest.indexOf(other.key) + (dir < 0 ? 0 : 1), 0, key as HomeKey);
  return rest;
}

/** A section taken off the website, or shown again: the design's own in `parts.hide`, the owner's own in `home.hidden`. */
export function hiddenAfter(card: Pick<Card, "site">, key: string, hide: boolean): { parts: ShowroomSection[] } | { home: string[] } {
  if (isOwnKey(key)) {
    const id = key.slice(4), now = (card.site?.home?.hidden ?? []).filter((x) => x !== id);
    return { home: hide ? [...now, id] : now };
  }
  const now = (design(card)?.parts?.hide ?? []).filter((x) => x !== key);
  return { parts: hide ? [...now, key as ShowroomSection] : now };
}
