// Home for an account that has made nothing yet (launch list of 26 Dec 2026, F1: "one card and the steps; not 17 tiles and 7 cards").
// The rule only: nothing here reads or writes. No 'use client', no 'server-only'. Test: home-mode.test.mjs.

export type HomeFacts = {
  /** What the account pays for: "loading" while it is still being read. */
  plan: "loading" | "free" | "standard" | "premium";
  /** The website order (GET /api/site/order): null = it could not be read. */
  order: { hasCard: boolean; stage: string } | null;
  /** A poster made for this account today: null = still being asked. */
  poster: boolean | null;
};
/** full = Home as it has always been; empty = the one card and the steps; wait = not known yet (a spinner, never the wrong screen). */
export type HomeMode = "full" | "empty" | "wait";

/** An account is "empty" only when every sign says so: no card or website, no website ordered or in preview, no plan and no poster.
 *  Anything made, anything paid, or anything that could not be read = the full Home (nothing is hidden on a guess). */
export function homeMode(f: HomeFacts): HomeMode {
  if (!f.order) return "full";
  if (f.order.hasCard || f.order.stage !== "none") return "full";
  if (f.plan === "standard" || f.plan === "premium") return "full";
  if (f.poster === true) return "full";
  if (f.plan === "loading" || f.poster === null) return "wait";
  return "empty";
}
