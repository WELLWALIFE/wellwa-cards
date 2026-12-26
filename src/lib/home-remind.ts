// Home's one list of reminders (owner, 26 Dec 2026: "सब कुछ Home पर हो भी और भीड़ भी न लगे"): what was six separate cards — broken
// connections, dates, udhaar, low stock, notifications, logo and photos — is now short lines under Today's work.
// The rule only: nothing here reads or writes. No 'use client', no 'server-only'. Test: home-remind.test.mjs.

/** red = broken right now; amber = should be done; plain = good to know. */
export type RemindTone = "red" | "amber" | "plain";
const RANK: Record<RemindTone, number> = { red: 0, amber: 1, plain: 2 };
/** How many lines Home shows before "See all". */
export const REMIND_SHOWN = 3;

/** Broken things first, then what should be done, then the rest; the given order is kept inside each. */
export function orderReminders<T extends { tone: RemindTone }>(list: T[]): T[] {
  return list.map((x, i) => ({ x, i })).sort((a, b) => RANK[a.x.tone] - RANK[b.x.tone] || a.i - b.i).map((r) => r.x);
}

/** The lines on the screen and how many are behind "See all". A broken thing is never hidden, and one line alone is not hidden either
 *  (the button would take the same place). */
export function shownReminders<T extends { tone: RemindTone }>(list: T[], all: boolean): { rows: T[]; more: number } {
  const sorted = orderReminders(list);
  const n = Math.max(REMIND_SHOWN, sorted.filter((x) => x.tone === "red").length);
  if (all || sorted.length <= n + 1) return { rows: sorted, more: 0 };
  return { rows: sorted.slice(0, n), more: sorted.length - n };
}
