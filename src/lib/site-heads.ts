// The owner's own heading words for the sections of a Premium website made of sections (card.site.heads), set in Website edit →
// a tap on that section. One cleaner for the editor, the save route and the website (site-adv/shared.tsx Head reads them).
// Nothing stored for a section = the design's own words, exactly as before.
import type { Card } from "./types";

/** The sections whose heading is drawn by the shared Head (its `part`): photos, reviews, how it works, questions, visit. */
export const HEAD_PARTS = ["gallery", "proof", "process", "faq", "visit"] as const;
export type HeadPart = (typeof HEAD_PARTS)[number];
export type HeadWords = { /** the small label over the heading */ kicker?: string; /** the heading */ title?: string; /** one line under it */ line?: string };
export type SiteHeads = Partial<Record<HeadPart, HeadWords>>;
export const HEAD_LIMITS = { kicker: 40, title: 60, line: 160 } as const;

const words = (v: unknown, max: number): string => (typeof v === "string" ? Array.from(v.replace(/\s+/g, " ").trim()).slice(0, max).join("") : "");
export const isHeadPart = (k: unknown): k is HeadPart => (HEAD_PARTS as readonly unknown[]).includes(k);

/** Anything → the listed sections and fields only, trimmed and capped; null when nothing is set. */
export function cleanHeads(raw: unknown): SiteHeads | null {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const out: SiteHeads = {};
  for (const p of HEAD_PARTS) {
    const h = o[p] && typeof o[p] === "object" && !Array.isArray(o[p]) ? (o[p] as Record<string, unknown>) : null;
    if (!h) continue;
    const kicker = words(h.kicker, HEAD_LIMITS.kicker), title = words(h.title, HEAD_LIMITS.title), line = words(h.line, HEAD_LIMITS.line);
    if (kicker || title || line) out[p] = { ...(kicker ? { kicker } : {}), ...(title ? { title } : {}), ...(line ? { line } : {}) };
  }
  return Object.keys(out).length ? out : null;
}
export function headsOf(card: Pick<Card, "site">): SiteHeads | null {
  const h = (card.site as { heads?: unknown } | undefined)?.heads;
  return h ? cleanHeads(h) : null;
}
/** One section's words changed in the editor: the whole setting again, or null when nothing is left (typing keeps its spaces; Save cleans). */
export function withHead(all: SiteHeads | null | undefined, part: HeadPart, patch: HeadWords): SiteHeads | null {
  const next: HeadWords = { ...(all?.[part] ?? {}), ...patch };
  (Object.keys(next) as (keyof HeadWords)[]).forEach((k) => { if (!next[k]) delete next[k]; });
  const out: SiteHeads = { ...(all ?? {}) };
  if (Object.keys(next).length) out[part] = next; else delete out[part];
  return Object.keys(out).length ? out : null;
}
