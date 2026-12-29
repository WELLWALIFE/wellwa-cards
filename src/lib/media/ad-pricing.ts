// Pricing/lengths for the Ad Builder — kept in its own zero-dependency file
// (no "sharp") because src/app/poster/video/page.tsx is a CLIENT component
// and importing anything from banner.ts (which pulls in sharp) breaks the
// browser bundle.

// Ad Builder price by duration (owner's rule 2026-09-14, 1 credit ≈ ₹10, 2 credits/sec):
// 10s → 20, 20s → 40, 30s → 60, 45s → 90, 60s → 120 credits.
export const AD_LENGTHS = [10, 20, 30, 45, 60] as const;
// Realistic tier stays capped at 30s — each 5-sec Kling clip costs ~₹45, so a
// 60-sec realistic ad (12 clips ≈ ₹540) would cost more than the 120 credits earn.
export const REALISTIC_MAX_LENGTH = 30;
export function adCredits(lengthSec: number): number {
  return Math.max(20, Math.ceil(lengthSec / 5) * 10);
}

/** Pro video (AI films every scene — Veo, ~₹75-80 a 6-second shot) — owner's price, 27 Oct 2026:
 *  10 s → 50, 20 s → 80, 30 s → 110 credits. */
export function proCredits(lengthSec: number): number {
  return lengthSec <= 10 ? 50 : lengthSec <= 20 ? 80 : 110;
}

/** Reel (stock clips + voice + music) — owner's rule, 12 Nov 2026: no free videos, 1 credit a second:
 *  10 s → 10, 15 s → 15, 20 s → 20, 30 s → 30 credits. An AI picture in a scene is 1 credit more, as before. */
export const REEL_LENGTHS = [10, 15, 20, 30] as const;
export const reelCredits = (lengthSec: number): number => (REEL_LENGTHS as readonly number[]).includes(lengthSec) ? lengthSec : 15;

/** Credit packs sold in-app (paise). Subscribers pay ₹10 a credit (less on big packs). */
export const CREDIT_PACKS = [{ credits: 50, paise: 50000 }, { credits: 100, paise: 95000 }, { credits: 300, paise: 270000 }] as const;
/** Pay-as-you-go (no subscription): same credit cost per action, but about ₹15 a credit, with a small starter pack. */
// Starter pack 30 credits (owner's call, 28 Sep 2026; was 20 for ₹299) — ₹449 keeps the same ~₹15 a credit.
export const PAYG_PACKS = [{ credits: 30, paise: 44900 }, { credits: 50, paise: 74900 }, { credits: 100, paise: 139900 }] as const;
export const packsFor = (subscribed: boolean) => (subscribed ? CREDIT_PACKS : PAYG_PACKS);

/* ---- Long explainer video (the owner's own text, slides + voice) ----
 * Real cost to us: the voice (a few paise a minute) plus CPU — there is no AI video and no stock footage here,
 * so it is priced as the cheapest thing in the Studio: 10 credits a minute, minimum 20. */
export const EXPLAINER_MAX_MIN = 10;
export const EXPLAINER_CREDITS_PER_MIN = 10;
/** Indian speech in these videos runs at about 150 words a minute; the text itself decides the length. */
/** Audio tags for the voice ("[thoughtful]", "<break time=\"0.7s\" />") are never spoken, so they are not words (keep in step with bridge/eleven.mjs TAG_RE). */
export const TAG_RE = /\[(?:[a-z][a-z \-]{1,28})\]|<break\s+time="[0-9.]+s"\s*\/>/gi;
export const stripTags = (text: string): string => String(text || "").replace(TAG_RE, " ").replace(/[ \t]{2,}/g, " ").trim();
export const explainerMinutes = (text: string): number => {
  const words = stripTags(text).split(/\s+/).filter(Boolean).length;
  return words ? Math.min(EXPLAINER_MAX_MIN, Math.max(0.5, words / 150)) : 0;
};
export const explainerCredits = (text: string): number => {
  const m = explainerMinutes(text);
  return m ? Math.max(20, Math.ceil(m) * EXPLAINER_CREDITS_PER_MIN) : 0;
};

/** A talking presenter in a reel (owner, 12 Dec 2026 — "HeyGen jaisa"): lip-sync costs us ≈ ₹5 a second for the one or two
 *  talking scenes (≈ ₹20-35), so 10 credits on top of the reel's own price; returned if no scene could be made to talk. */
export const PRESENTER_CREDITS = 10;
