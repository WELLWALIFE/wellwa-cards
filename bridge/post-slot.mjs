// When each daily posting run may start (owner, 23 Dec 2026). PM2 starts EVERY job once when it restarts itself (the server's own
// nightly update did it at 10:04 AM on 23 Dec), so the 1 PM and 7 PM runs also ran at 10:04: an owner who picked 7 PM would have been
// posted in the morning. A run that starts before its own time now does nothing; its cron starts it again at the right time.
// A LATE start still posts (last_auto_post keeps it to one post a day), so a run missed during a restart is not lost.
export const SLOT_START = { early: 4 * 60, morning: 9 * 60, afternoon: 13 * 60, evening: 19 * 60 };   // minutes after midnight, India
const EARLY_OK = 5;   // a cron that fires a moment before its minute is still on time

/** Minutes after midnight in India (UTC+5:30, no summer time), whatever the server's own clock zone is. */
export function istMinutes(now = new Date()) { return (now.getUTCHours() * 60 + now.getUTCMinutes() + 330) % 1440; }

/** True when this run has started before its own time and must not post yet. */
export function tooEarly(slot, now = new Date()) {
  const start = SLOT_START[slot];
  return start !== undefined && istMinutes(now) < start - EARLY_OK;
}
