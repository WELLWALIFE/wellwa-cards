// The owner's own booking hours (1 Dec 2026). Until now the website's booking sheet offered everyone the same hours: 9 am – 8 pm,
// seven days a week, one booking an hour, seven days ahead. The owner now sets them in the website editor (Settings → Booking hours,
// components/poster/booking-hours.tsx); they are stored as `card.site.booking` through the whitelisted save (api/site/status →
// patchSite → cleanBooking) and read by the booking API (api/book/[username]) through lib/booking-slots.ts.
// No setting at all = exactly the old hours (BOOK_DEFAULTS). Times are India time, as everywhere in the booking code. Pure module.
import type { SiteBooking } from "@/lib/types";

/** What a website with no setting offers — the hours the booking sheet always had. `to` is the hour the LAST booking starts. */
export const BOOK_DEFAULTS = { from: 9, to: 20, every: 60, ahead: 7 } as const;
export const BOOK_CLOSED_MAX = 30;
export const BOOK_AHEAD_MAX = 30;

/** The setting with every blank filled in: what the slots are worked out from. */
export type BookingRules = {
  on: boolean;
  /** Week days bookings are taken, 0 = Sunday … 6 = Saturday. */
  days: number[];
  from: number;
  /** The hour the last booking of the day starts (a 30-minute calendar ends at `to`:00 too). */
  to: number;
  every: 30 | 60;
  ahead: number;
  closed: string[];
};

const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
const DAY_WORDS: [RegExp, number][] = [[/^(sun|रवि|इतवार|संडे)/i, 0], [/^(mon|सोम|मंडे)/i, 1], [/^(tue|मंगल)/i, 2], [/^(wed|बुध)/i, 3], [/^(thu|गुरु|वीर|बृह)/i, 4], [/^(fri|शुक्र)/i, 5], [/^(sat|शनि)/i, 6]];
const dayOf = (w: string) => DAY_WORDS.find(([re]) => re.test(w.trim()))?.[1];
/** The shop's opening hours as booking hours, so they are not typed twice (27 Dec 2026). null when the lines are not plain enough to be
 *  sure: a lunch break, two different timings, words instead of times. Half hours go inwards (9:30 → 10); the last booking starts an
 *  hour before closing. */
export function bookingFromHours(rows: { day?: string; time?: string }[] | undefined): { days: number[]; from: number; to: number } | null {
  const days = new Set<number>(); let span: { from: number; to: number } | null = null;
  for (const r of rows ?? []) {
    const line = `${r.day ?? ""} ${r.time ?? ""}`.trim();
    if (!line) continue;
    const at = line.search(/\d/), word = (at < 0 ? line : line.slice(0, at)).replace(/closed|बंद/gi, "").trim();
    const shut = /closed|बंद/i.test(line);
    if (shut && at < 0) continue;
    const times = [...line.matchAll(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)/gi)].map((m) => ({ h: (Number(m[1]) % 12) + (/pm/i.test(m[3]) ? 12 : 0), half: Number(m[2] ?? 0) > 0 }));
    if (shut || times.length !== 2) return null;
    const from = times[0].h + (times[0].half ? 1 : 0), to = times[1].h - 1;
    if (from >= to || (span && (span.from !== from || span.to !== to))) return null;
    span = { from, to };
    if (!word || /every|all|daily|रोज|हर दिन|सभी/i.test(word)) { ALL_DAYS.forEach((d) => days.add(d)); continue; }
    for (const part of word.split(/,|&|और|\band\b/i).map((x) => x.trim()).filter(Boolean)) {
      const [a, b] = part.split(/–|—|-|\bto\b|से/i).map((x) => x.trim()).filter(Boolean), s = dayOf(a ?? ""), e = b ? dayOf(b) : s;
      if (s === undefined || e === undefined) return null;
      for (let d = s; ; d = (d + 1) % 7) { days.add(d); if (d === e) break; }
    }
  }
  return span && days.size ? { days: [...days].sort((a, b) => a - b), ...span } : null;
}
const hourOf = (v: unknown): number | undefined => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 23 ? v : undefined);
/** A real calendar date written YYYY-MM-DD ("2026-02-30" is not one). */
const isDate = (v: unknown): v is string => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};
/** Today's date in India. */
const istToday = (now: number) => new Date(now + 5.5 * 3600_000).toISOString().slice(0, 10);

/**
 * Whatever a browser sends (or an old row holds) → what a card may store, or null when nothing of it is a setting. Never throws.
 * Only the listed keys; a value that is unknown or out of range is dropped (that part then follows the default): hours must be whole,
 * 0–23 and `from` before `to` (else both go); days 0–6, each once (none left = dropped, the switch is what turns bookings off);
 * `every` 30 or 60; `ahead` 1–30; closed dates real, not in the past (India time, `now`), each once, the first 30.
 */
export function cleanBooking(input: unknown, now: number = Date.now()): SiteBooking | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const o = input as Record<string, unknown>;
  const out: SiteBooking = {};
  if (typeof o.on === "boolean") out.on = o.on;
  if (Array.isArray(o.days)) {
    const days = ALL_DAYS.filter((d) => (o.days as unknown[]).includes(d));
    if (days.length) out.days = days;
  }
  const from = hourOf(o.from), to = hourOf(o.to);
  if ((from ?? BOOK_DEFAULTS.from) < (to ?? BOOK_DEFAULTS.to)) {
    if (from !== undefined) out.from = from;
    if (to !== undefined) out.to = to;
  }
  if (o.every === 30 || o.every === 60) out.every = o.every;
  if (typeof o.ahead === "number" && Number.isInteger(o.ahead) && o.ahead >= 1 && o.ahead <= BOOK_AHEAD_MAX) out.ahead = o.ahead;
  if (Array.isArray(o.closed)) {
    const today = istToday(now);
    const closed = [...new Set(o.closed.filter(isDate))].filter((d) => d >= today).sort().slice(0, BOOK_CLOSED_MAX);
    if (closed.length) out.closed = closed;
  }
  return Object.keys(out).length ? out : null;
}

/** The setting as the slots need it: cleaned again (a stored row is not trusted either) and every blank filled from BOOK_DEFAULTS.
 *  Closed dates are NOT cut at today here — a date gone is simply never offered. */
export function bookingRules(setting?: unknown): BookingRules {
  const b = cleanBooking(setting, 0) ?? {};
  return {
    on: b.on !== false,
    days: b.days ?? ALL_DAYS,
    from: b.from ?? BOOK_DEFAULTS.from,
    to: b.to ?? BOOK_DEFAULTS.to,
    every: b.every ?? BOOK_DEFAULTS.every,
    ahead: b.ahead ?? BOOK_DEFAULTS.ahead,
    closed: b.closed ?? [],
  };
}

/** What the card stores for these rules (the editor's sheet writes this): nothing at all when they are the default hours, so going
 *  back to the start is not a change. */
export function bookingSetting(r: BookingRules): SiteBooking | undefined {
  const plain = r.on && r.days.length === 7 && r.from === BOOK_DEFAULTS.from && r.to === BOOK_DEFAULTS.to && r.every === BOOK_DEFAULTS.every && r.ahead === BOOK_DEFAULTS.ahead && !r.closed.length;
  if (plain) return undefined;
  return { on: r.on, days: [...r.days].sort((a, b) => a - b), from: r.from, to: r.to, every: r.every, ahead: r.ahead, ...(r.closed.length ? { closed: [...r.closed].sort() } : {}) };
}

/** The week day (0 = Sunday) of a YYYY-MM-DD date. */
export const weekDay = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay();
