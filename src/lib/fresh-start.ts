// "Fresh start" (owner, 9 Dec 2026: "clear karne ke baad bhi phir se wahi data, Make my website dabata hai to phir se wahi website —
// phir clear karne ka kya benefit?"). Super Admin → user → Fresh start removes the website AND its look, and stamps the account
// `site_fresh_at`. Until the owner has walked the set-up again (About you → … → the review on the Make screen, stamped
// `site_review_at`), nothing builds the website: the build page, the Home screen and a paid order all send them to the walk, every time,
// with every hand-filled answer (name, firm, mobile, address, work…) already filled in, to change or keep.
//
// Isomorphic: no 'use client', no 'server-only'.

type Md = Record<string, unknown> | null | undefined;
const str = (v: unknown) => (typeof v === "string" ? v : "");

/** A fresh start is waiting for the owner's review. */
export function freshPending(md: Md): boolean {
  const fresh = str(md?.site_fresh_at);
  const reviewed = str(md?.site_review_at);
  return !!fresh && !(reviewed && reviewed > fresh);
}

/** Where the walk ends: the Make screen in its review mode (stamps site_review_at). */
export const FRESH_REVIEW_END = "/poster/card/build?make=1&review=1";
/** The walk itself, from the screen given (or About you). */
export const freshWalkHref = (step = "you") => `/poster/onboard?step=${encodeURIComponent(step)}&next=${encodeURIComponent(FRESH_REVIEW_END)}`;
