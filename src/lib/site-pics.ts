// The photos a design BORROWS from the website: the small pictures of a banner, the second and third About picture, the one behind the
// closing band. They have no field of their own on the card, so a tap on one could not change it (28 Dec 2026: "every photo is changed by
// touching it, in every design"). The owner's pick for such a place is kept here (card.site.pics) under the place's slot name and drawn
// there instead of the borrowed photo, in every design that has the place. Unset = borrowed, exactly as before. Pure module.
import type { Card } from "./types";

export type SitePics = Record<string, string>;

/** The places a pick may fill (site-slots.ts names). Everything else on the page has a field of its own. */
const PLACE = /^(?:hero(?:\.[2-4])?\.inset|about\.[2-4]\.photo|(?:cta|process)\.photo|occasion\.[1-9]\.photo)$/;
export const isPicPlace = (slot: unknown): boolean => typeof slot === "string" && PLACE.test(slot);

const photoUrl = (u: unknown): string => (typeof u === "string" && /^https:\/\/\S{4,392}$/.test(u.trim()) ? u.trim() : "");

/** Anything → the listed places with a real https photo only; null when nothing is set. */
export function cleanPics(raw: unknown): SitePics | null {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const out: SitePics = {};
  for (const [k, v] of Object.entries(o)) { const u = photoUrl(v); if (u && isPicPlace(k)) out[k] = u; }
  return Object.keys(out).length ? out : null;
}
export function picsOf(card: Pick<Card, "site">): SitePics | null {
  const p = (card.site as { pics?: unknown } | undefined)?.pics;
  return p ? cleanPics(p) : null;
}
/** One place changed: the whole setting again, or undefined when nothing is left ("" takes the pick away). */
export function withPic(all: SitePics | null | undefined, slot: string, url: string): SitePics | undefined {
  const out: SitePics = { ...(all ?? {}) };
  if (url && isPicPlace(slot)) out[slot] = url; else delete out[slot];
  return Object.keys(out).length ? out : undefined;
}
