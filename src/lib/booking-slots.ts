// Booking a time from the website (round 2 of docs/website-framework.md, owner 29 Nov 2026 — the EV makers' sites take a test ride
// with a date and a time slot; every booking trade should). Pure: the days offered, the free hourly slots of a day, and checking a
// slot a visitor sends. The same hours as the WhatsApp desk (bridge/shop-desk.mjs freeSlots): one booking an hour, 9 am to 8 pm
// India time, the next days only, and today's slots only from the next whole hour.
// 1 Dec 2026: the owner may set their own days / hours / slot length / days ahead / closed dates (card.site.booking, lib/site-booking.ts).
// Every function takes those `rules` last; left out (or no setting on the card) they are exactly the hours above. A slot is a number of
// hours — 16 = 4 pm, 16.5 = 4:30 pm on a 30-minute calendar — so the page and the API keep the one `hour` field they always had.
import { bookingRules, weekDay, type BookingRules } from "@/lib/site-booking";

export const SLOT_FIRST = 9;
export const SLOT_LAST = 20;   // the last slot starts at 20:00 (8 pm)
export const BOOK_DAYS = 7;

const istNow = (now: number) => new Date(now + 5.5 * 3600_000);
/** YYYY-MM-DD of `now` + `add` days, India time. */
export function istDay(now: number, add = 0): string {
  return istNow(now + add * 86400_000).toISOString().slice(0, 10);
}

/** No setting on the card: the hours the booking sheet always had. */
const OLD_HOURS: BookingRules = bookingRules();
/** Minutes of the day, India time. */
const minuteOf = (t: number) => { const d = istNow(t); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
/** The first slot (minutes of the day) still bookable today: the next slot boundary — the next whole hour on an hourly calendar. */
const nextSlot = (now: number, every: number) => (Math.floor(minuteOf(now) / every) + 1) * every;

/** The days a visitor may pick: today (while a slot is left) and the next ones — `ahead` calendar days in all (seven with no setting),
 *  less the week days the owner does not take bookings and the dates they closed. None when bookings are switched off. */
export function bookDays(now = Date.now(), rules: BookingRules = OLD_HOURS): string[] {
  const out: string[] = [];
  if (!rules.on) return out;
  const todayOver = nextSlot(now, rules.every) > rules.to * 60;
  for (let i = 0, n = 0; n < rules.ahead && i < rules.ahead + 1; i++) {
    if (i === 0 && todayOver) continue;
    n++;
    const day = istDay(now, i);
    if (rules.days.includes(weekDay(day)) && !rules.closed.includes(day)) out.push(day);
  }
  return out;
}

/** The slots of `day` still free, as hours (9…20; 9, 9.5 … on a 30-minute calendar): not taken by a booking (`taken` = the starts_at
 *  of the day's bookings) and, today, only from the next slot on. A booking takes the slot its start falls in — so on an hourly
 *  calendar a booking made at 4:30 still blocks 4 pm, and an hourly booking at 4 pm blocks the 4:00 slot of a 30-minute one. */
export function freeSlots(day: string, taken: string[], now = Date.now(), rules: BookingRules = OLD_HOURS): number[] {
  if (!bookDays(now, rules).includes(day)) return [];
  const step = rules.every;
  const busy = new Set(taken.map((iso) => {
    const t = new Date(iso).getTime();
    if (Number.isNaN(t)) return -1;
    return istNow(t).toISOString().slice(0, 10) === day ? Math.floor(minuteOf(t) / step) * step : -1;
  }));
  const first = day === istDay(now) ? Math.max(rules.from * 60, nextSlot(now, step)) : rules.from * 60;
  const out: number[] = [];
  for (let m = first; m <= rules.to * 60; m += step) if (!busy.has(m)) out.push(m / 60);
  return out;
}

const two = (n: number) => String(n).padStart(2, "0");
/** "2026-12-03" + 16 → the instant (India time); 16.5 → 4:30 pm. */
export const slotInstant = (day: string, hour: number) => new Date(`${day}T${two(Math.floor(hour))}:${two(Math.round((hour % 1) * 60))}:00+05:30`);

/** "4 pm" / "शाम 4 बजे"; a half hour (16.5) → "4:30 pm" / "शाम 4:30 बजे". */
export function hourLabel(hour: number, hindi: boolean): string {
  const h = Math.floor(hour), min = Math.round((hour % 1) * 60);
  const h12 = `${h % 12 === 0 ? 12 : h % 12}${min ? `:${two(min)}` : ""}`;
  if (!hindi) return `${h12} ${h < 12 ? "am" : "pm"}`;
  const part = h < 12 ? "सुबह" : h < 16 ? "दोपहर" : h < 19 ? "शाम" : "रात";
  return `${part} ${h12} बजे`;
}

/** An Indian mobile number as digits ("9876543210"), or "" when it is not one. */
export function mobileOf(v: unknown): string {
  const d = String(v ?? "").replace(/\D/g, "").replace(/^(91|0)(?=[6-9]\d{9}$)/, "");
  return /^[6-9]\d{9}$/.test(d) ? d : "";
}

// ---- Can this business take a booking at all? (1 Dec 2026) ----
// The website's button must not open a sheet that cannot end in a booking. Two kinds of fact:
//   • what the owner said in AI Training: "the AI may not take bookings" (botRules.tasks.booking === false) and "shop closed / on
//     leave until …" (botFollow.away). Read only when the switch NEXT_PUBLIC_BOOK_OWNER_OFF=1 is set — without it nothing changes;
//   • what the server finds: the bookings table is not there, or no hour is left in the days offered (api/book/[username]).

export type BookOwnerFacts = { site?: { booking?: unknown } | null; botRules?: { tasks?: { booking?: boolean } } | null; botFollow?: { away?: { on?: boolean; text?: string; until?: string } | null } | null };

/** The owner's own words on bookings are read only with this switch (off by default: a live website must not change by itself). */
export const bookOwnerSwitch = () => process.env.NEXT_PUBLIC_BOOK_OWNER_OFF === "1";

/** The last day (YYYY-MM-DD) the shop is closed, "9999-12-31" when it is closed with no end, "" when it is open. */
export function awayUntil(facts: BookOwnerFacts | null | undefined, now = Date.now()): string {
  const a = facts?.botFollow?.away;
  if (!a || a.on !== true || !String(a.text ?? "").trim()) return "";
  const until = /^\d{4}-\d{2}-\d{2}$/.test(String(a.until ?? "")) ? String(a.until) : "";
  if (!until) return "9999-12-31";
  return until < istDay(now) ? "" : until;
}

/** The days offered once the owner's leave is taken out. */
export function openDays(days: string[], facts: BookOwnerFacts | null | undefined, now = Date.now()): string[] {
  const until = awayUntil(facts, now);
  return until ? days.filter((d) => d > until) : days;
}

/** What the card itself says, before any request: false = the owner does not take bookings now; undefined = not known from the card
 *  (the server decides on the tap). Never true: only the server knows the table and the free hours. */
export function bookKnown(facts: BookOwnerFacts | null | undefined, on = bookOwnerSwitch(), now = Date.now()): false | undefined {
  // The owner's own switch in the website editor (Settings → Booking hours → "Take bookings on the website") needs no env switch.
  const rules = bookingRules(facts?.site?.booking);
  if (!rules.on) return false;
  if (!on || !facts) return undefined;
  if (facts.botRules?.tasks?.booking === false) return false;
  return openDays(bookDays(now, rules), facts, now).length ? undefined : false;
}

/** The first of `days` with a free hour (`taken` = every booked starts_at in those days), or "" when all are full. */
export function firstFreeDay(days: string[], taken: string[], now = Date.now(), rules: BookingRules = OLD_HOURS): string {
  return days.find((d) => freeSlots(d, taken, now, rules).length > 0) ?? "";
}

/* ================= the owner's screen: one line that says the hours ================= */

const DAY_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAY_HI = ["रवि", "सोम", "मंगल", "बुध", "गुरु", "शुक्र", "शनि"];
/** The week as the owner's screen shows it: Monday first. */
export const WEEK_ORDER: readonly number[] = [1, 2, 3, 4, 5, 6, 0];
export const dayName = (d: number, hindi: boolean) => (hindi ? DAY_HI : DAY_EN)[d] ?? "";

/** "Mon–Sat" / "Mon, Wed, Fri" / "Every day". */
export function daysLabel(days: number[], hindi: boolean): string {
  const on = WEEK_ORDER.filter((d) => days.includes(d));
  if (on.length === 7) return hindi ? "हर दिन" : "Every day";
  const at = on.map((d) => WEEK_ORDER.indexOf(d));
  const run = on.length > 2 && at.every((p, i) => i === 0 || p === at[i - 1] + 1);
  return run ? `${dayName(on[0], hindi)}–${dayName(on[on.length - 1], hindi)}` : on.map((d) => dayName(d, hindi)).join(", ");
}

/** "Mon–Sat · 10 am – 7 pm · 1 hour each" — the line under the editor's "Booking hours" row. */
export function bookingSummary(setting: unknown, hindi: boolean): string {
  const r = bookingRules(setting);
  if (!r.on) return hindi ? "बंद — Book बटन WhatsApp / call खोलेगा" : "Off — the Book button opens WhatsApp / a call";
  const each = r.every === 30 ? (hindi ? "हर बुकिंग 30 मिनट" : "30 min each") : (hindi ? "हर बुकिंग 1 घंटा" : "1 hour each");
  return `${daysLabel(r.days, hindi)} · ${hourLabel(r.from, hindi)} – ${hourLabel(r.to, hindi)} · ${each}`;
}
