// The owner's own heading words for the sections of a Premium website made of sections (card.site.heads), set in Website edit →
// a tap on that section. One cleaner for the editor, the save route and the website (site-adv/shared.tsx Head reads them).
// Nothing stored for a section = the design's own words, exactly as before.
import type { Card } from "./types";

/** The sections whose heading is drawn by the shared Head (its `part`): photos, reviews, how it works, questions, visit. */
export const HEAD_PARTS = ["gallery", "proof", "process", "faq", "visit"] as const;
export type HeadPart = (typeof HEAD_PARTS)[number];
export type HeadWords = { /** the small label over the heading */ kicker?: string; /** the heading */ title?: string; /** one line under it */ line?: string };
/** Headings only some designs have (the Kitchen's "Order your way", the Desk's "Where we work", the bridal store's own rows …), the trust
 *  section's, and the small label over the About (its heading and words are the About's own). Since 28 Dec 2026 every heading is typed
 *  on the page, the same way in every design. */
export const MORE_PARTS = ["about", "trust", "quick", "order", "signature", "desk", "book", "quote", "areas", "news", "cats", "occasions", "budgets", "best"] as const;
/** The closing "talk to us" strip takes the same three lines; the footer its one line (unset = the card's tagline, as before). */
export const OWN_PARTS = [...HEAD_PARTS, "cta", "footer", ...MORE_PARTS] as const;
export type OwnPart = (typeof OWN_PARTS)[number];
/** What else the owner chose for a section: how many photos the gallery draws at most; the rating line off (reviews); the
 *  "still have a question?" button off (questions). Unset = as the design draws it. */
export type HeadSet = HeadWords & { count?: 4 | 6 | 8 | 12; avg?: "off"; ask?: "off" };
export const GALLERY_COUNTS = [4, 6, 8, 12] as const;
export type SiteHeads = Partial<Record<OwnPart, HeadSet>>;
export const HEAD_LIMITS = { kicker: 40, title: 60, line: 160 } as const;

const words = (v: unknown, max: number): string => (typeof v === "string" ? Array.from(v.replace(/\s+/g, " ").trim()).slice(0, max).join("") : "");
export const isHeadPart = (k: unknown): k is HeadPart => (HEAD_PARTS as readonly unknown[]).includes(k);
export const isOwnPart = (k: unknown): k is OwnPart => (OWN_PARTS as readonly unknown[]).includes(k);

/** Anything → the listed sections and fields only, trimmed and capped; null when nothing is set. */
export function cleanHeads(raw: unknown): SiteHeads | null {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const out: SiteHeads = {};
  for (const p of OWN_PARTS) {
    const h = o[p] && typeof o[p] === "object" && !Array.isArray(o[p]) ? (o[p] as Record<string, unknown>) : null;
    if (!h) continue;
    // the footer has one line only, the About one small label only; each switch belongs to one section
    const kicker = p === "footer" ? "" : words(h.kicker, HEAD_LIMITS.kicker), title = p === "footer" || p === "about" ? "" : words(h.title, HEAD_LIMITS.title), line = p === "about" ? "" : words(h.line, HEAD_LIMITS.line);
    const set: HeadSet = { ...(kicker ? { kicker } : {}), ...(title ? { title } : {}), ...(line ? { line } : {}),
      ...(p === "gallery" && (GALLERY_COUNTS as readonly unknown[]).includes(h.count) ? { count: h.count as HeadSet["count"] } : {}),
      ...(p === "proof" && h.avg === "off" ? { avg: "off" as const } : {}), ...(p === "faq" && h.ask === "off" ? { ask: "off" as const } : {}) };
    if (Object.keys(set).length) out[p] = set;
  }
  return Object.keys(out).length ? out : null;
}
export function headsOf(card: Pick<Card, "site">): SiteHeads | null {
  const h = (card.site as { heads?: unknown } | undefined)?.heads;
  return h ? cleanHeads(h) : null;
}
/** One section's words changed in the editor: the whole setting again, or null when nothing is left (typing keeps its spaces; Save cleans). */
export function withHead(all: SiteHeads | null | undefined, part: OwnPart, patch: HeadSet): SiteHeads | null {
  const next: HeadSet = { ...(all?.[part] ?? {}), ...patch };
  (Object.keys(next) as (keyof HeadSet)[]).forEach((k) => { if (!next[k]) delete next[k]; });
  const out: SiteHeads = { ...(all ?? {}) };
  if (Object.keys(next).length) out[part] = next; else delete out[part];
  return Object.keys(out).length ? out : null;
}
/** How many photos the gallery section draws at most: the owner's pick when it is lower than the design's own limit. */
export function galleryMax(card: Pick<Card, "site">, max: number): number {
  const n = headsOf(card)?.gallery?.count;
  return n ? Math.min(max, n) : max;
}
