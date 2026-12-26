// Which visits Home counts beside "today". The website and the card are counted apart since the night of 26 Dec 2026, so for the first
// week their second number starts at midnight of 27 Dec India time (owner, 27 Dec 2026: "aaj hi to 27 Dec hai, to today aur 27 Dec me kya
// difference?": the same day was counted twice, and two visits of the night before had slipped in). Pure; tested in visit-window.test.mjs.
export type VisitSpan = "day" | "young" | "week";
const IST = 5.5 * 3600e3, DAY = 86400e3;
const SPLIT_FROM = Date.parse("2026-12-26T18:30:00Z");   // 27 Dec, 00:00 in India

/** today: since midnight in India · week: the last seven days · split: the same, never before the split · span: what the split number is
 *  called ("day" = it is today's own number, so it is not said twice). */
export function visitWindow(now: number): { today: string; week: string; split: string; span: VisitSpan } {
  const midnight = Math.floor((now + IST) / DAY) * DAY - IST, week = now - 7 * DAY;
  const split = Math.max(week, SPLIT_FROM), iso = (t: number) => new Date(t).toISOString();
  return { today: iso(midnight), week: iso(week), split: iso(split), span: split >= midnight ? "day" : split > week ? "young" : "week" };
}
