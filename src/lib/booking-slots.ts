// Booking a time from the website (round 2 of docs/website-framework.md, owner 29 Nov 2026 — the EV makers' sites take a test ride
// with a date and a time slot; every booking trade should). Pure: the days offered, the free hourly slots of a day, and checking a
// slot a visitor sends. The same hours as the WhatsApp desk (bridge/shop-desk.mjs freeSlots): one booking an hour, 9 am to 8 pm
// India time, the next days only, and today's slots only from the next whole hour.

export const SLOT_FIRST = 9;
export const SLOT_LAST = 20;   // the last slot starts at 20:00 (8 pm)
export const BOOK_DAYS = 7;

const istNow = (now: number) => new Date(now + 5.5 * 3600_000);
/** YYYY-MM-DD of `now` + `add` days, India time. */
export function istDay(now: number, add = 0): string {
  return istNow(now + add * 86400_000).toISOString().slice(0, 10);
}

/** The days a visitor may pick: today (while a slot is left) and the next ones, BOOK_DAYS in all. */
export function bookDays(now = Date.now()): string[] {
  const out: string[] = [];
  const h = istNow(now).getUTCHours();
  for (let i = 0; out.length < BOOK_DAYS && i < BOOK_DAYS + 1; i++) {
    if (i === 0 && h + 1 > SLOT_LAST) continue;
    out.push(istDay(now, i));
  }
  return out;
}

/** The hours (9…20) of `day` still free: not taken by a booking (`taken` = the starts_at of the day's bookings) and, today,
 *  only from the next whole hour on. */
export function freeSlots(day: string, taken: string[], now = Date.now()): number[] {
  if (!bookDays(now).includes(day)) return [];
  const busy = new Set(taken.map((iso) => {
    const d = istNow(new Date(iso).getTime());
    return d.toISOString().slice(0, 10) === day ? d.getUTCHours() : -1;
  }));
  const from = day === istDay(now) ? istNow(now).getUTCHours() + 1 : SLOT_FIRST;
  const out: number[] = [];
  for (let h = Math.max(SLOT_FIRST, from); h <= SLOT_LAST; h++) if (!busy.has(h)) out.push(h);
  return out;
}

/** "2026-12-03" + 16 → the instant (India time). */
export const slotInstant = (day: string, hour: number) => new Date(`${day}T${String(hour).padStart(2, "0")}:00:00+05:30`);

/** "4 pm" / "शाम 4 बजे". */
export function hourLabel(h: number, hindi: boolean): string {
  const h12 = h % 12 === 0 ? 12 : h % 12;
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

export type BookOwnerFacts = { botRules?: { tasks?: { booking?: boolean } } | null; botFollow?: { away?: { on?: boolean; text?: string; until?: string } | null } | null };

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
  if (!on || !facts) return undefined;
  if (facts.botRules?.tasks?.booking === false) return false;
  return openDays(bookDays(now), facts, now).length ? undefined : false;
}

/** The first of `days` with a free hour (`taken` = every booked starts_at in those days), or "" when all are full. */
export function firstFreeDay(days: string[], taken: string[], now = Date.now()): string {
  return days.find((d) => freeSlots(d, taken, now).length > 0) ?? "";
}
