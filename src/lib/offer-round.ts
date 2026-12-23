// "Offer to everyone" for a list longer than one send (150): the place reached is kept PER MESSAGE, so sending the same words again
// goes on to the next people and stops at the end of the list, and new words start from the first customer. Until 23 Dec 2026 (a
// few hours) the place was one number for every message and the list wrapped round: with 200 customers the second send reached 50
// new people and 100 for the second time, and said "50 left" for ever (found by the "Shubhora web site" session, code read only).
// Pure — tested in offer-round.test.mjs.
export const OFFER_BATCH = 150;
/** What the last send left behind (owner_prefs.crm.offerRound): the message's key, how many of the list it has reached, and until
 *  when that send is still going out. */
export type OfferRound = { key: string; next: number; busyUntil: number };
export type OfferPlan =
  | { ok: true; from: number; planned: number; left: number; round: OfferRound }
  | { ok: false; why: "busy" | "done"; waitMin: number };

/** The same words, however they were spaced or cased. */
export function offerKey(text: string): string {
  const s = String(text ?? "").replace(/\s+/g, " ").trim().toLowerCase();
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return `${s.length}:${h.toString(36)}`;
}
export function readOfferRound(v: unknown): OfferRound | null {
  const o = (v && typeof v === "object" ? v : null) as Record<string, unknown> | null;
  if (!o || typeof o.key !== "string") return null;
  return { key: o.key, next: Math.max(0, Math.round(Number(o.next) || 0)), busyUntil: Math.max(0, Number(o.busyUntil) || 0) };
}
/** Which customers this send goes to. `total` = customers with a number now; `msPerSend` = the longest one message takes. */
export function planOffer(prev: OfferRound | null, text: string, total: number, now: number, msPerSend = 4500): OfferPlan {
  if (prev && prev.busyUntil > now) return { ok: false, why: "busy", waitMin: Math.max(1, Math.ceil((prev.busyUntil - now) / 60_000)) };
  const key = offerKey(text);
  const from = prev && prev.key === key ? prev.next : 0;
  if (from >= total) return { ok: false, why: "done", waitMin: 0 };
  const planned = Math.min(OFFER_BATCH, total - from);
  return { ok: true, from, planned, left: total - from - planned, round: { key, next: from + planned, busyUntil: now + planned * msPerSend } };
}
