// How many credits are missing for a paid action: the price minus the balance, never below zero. A balance that is not known
// yet (null / undefined) counts as "nothing missing", so no line is shown before the page has really read it.
// Tested in credits-short.test.mjs. Shown by components/poster/credits-short.tsx.
export function creditsShort(cost: number, have: number | null | undefined): number {
  if (typeof have !== "number" || !Number.isFinite(have) || !Number.isFinite(cost) || cost <= 0) return 0;
  return Math.max(0, Math.ceil(cost - have));
}
/** The one line: "You need 7 more credits". Empty when nothing is missing. */
export function creditsShortText(cost: number, have: number | null | undefined, hi: boolean): string {
  const n = creditsShort(cost, have);
  if (!n) return "";
  return hi ? `${n} credit${n === 1 ? "" : "s"} और चाहिए` : `You need ${n} more credit${n === 1 ? "" : "s"}`;
}
