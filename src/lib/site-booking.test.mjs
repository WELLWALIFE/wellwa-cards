// Run: node --test src/lib/site-booking.test.mjs
// The owner's own booking hours (website editor → Settings → Booking hours): the cleaner, the defaults, and the slots that follow them.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const s = await jiti.import("./site-booking.ts");
const b = await jiti.import("./booking-slots.ts");

// Monday 30 Nov 2026, 10:30 India time = 05:00 UTC
const NOW = Date.parse("2026-11-30T05:00:00Z");
const at = (day, hm) => new Date(`${day}T${hm}:00+05:30`).toISOString();

test("cleanBooking: only the listed keys, in range; never throws", () => {
  for (const junk of [undefined, null, 0, "x", [], [1], true, () => 1]) assert.equal(s.cleanBooking(junk, NOW), null);
  assert.equal(s.cleanBooking({}, NOW), null);
  assert.equal(s.cleanBooking({ hello: 1, on: "yes", days: "mon", from: "9", every: 45, ahead: 0, closed: "2026-12-25" }, NOW), null);
  assert.deepEqual(
    s.cleanBooking({ on: false, days: [6, 1, 1, 9, -1, "2", 2.5, 3], from: 10, to: 19, every: 30, ahead: 14, closed: ["2026-12-25", "2026-12-25", "2026-12-05"], extra: "x" }, NOW),
    { on: false, days: [1, 3, 6], from: 10, to: 19, every: 30, ahead: 14, closed: ["2026-12-05", "2026-12-25"] },
  );
});

test("cleanBooking: hours whole, 0–23, from before to — else both dropped", () => {
  assert.deepEqual(s.cleanBooking({ from: 0, to: 23 }, NOW), { from: 0, to: 23 });
  assert.equal(s.cleanBooking({ from: 19, to: 10 }, NOW), null);
  assert.equal(s.cleanBooking({ from: 10, to: 10 }, NOW), null);
  assert.equal(s.cleanBooking({ from: 9.5, to: 24 }, NOW), null);
  assert.equal(s.cleanBooking({ from: -1 }, NOW), null);
  assert.equal(s.cleanBooking({ from: 21 }, NOW), null, "21 is not before the default last hour, 20");
  assert.deepEqual(s.cleanBooking({ from: 11 }, NOW), { from: 11 });
  assert.equal(s.cleanBooking({ to: 9 }, NOW), null, "9 is not after the default first hour, 9");
  assert.deepEqual(s.cleanBooking({ to: 18 }, NOW), { to: 18 });
});

test("cleanBooking: days, length, days ahead, closed dates", () => {
  assert.equal(s.cleanBooking({ days: [] }, NOW), null, "no day at all is not a setting: the switch turns bookings off");
  assert.deepEqual(s.cleanBooking({ days: [0, 1, 2, 3, 4, 5, 6] }, NOW), { days: [0, 1, 2, 3, 4, 5, 6] });
  assert.deepEqual(s.cleanBooking({ every: 60, ahead: 30 }, NOW), { every: 60, ahead: 30 });
  assert.equal(s.cleanBooking({ ahead: 31 }, NOW), null);
  assert.equal(s.cleanBooking({ ahead: 2.5 }, NOW), null);
  // past dates dropped (today, India time, stays), dates that do not exist dropped
  assert.deepEqual(s.cleanBooking({ closed: ["2026-11-29", "2026-11-30", "2026-02-30", "2026-13-01", "25-12-2026", 5, null] }, NOW), { closed: ["2026-11-30"] });
  // 23:30 UTC on the 30th is already 1 Dec in India
  assert.equal(s.cleanBooking({ closed: ["2026-11-30"] }, Date.parse("2026-11-30T23:30:00Z")), null);
  const many = Array.from({ length: 45 }, (_, i) => `2027-01-${String((i % 31) + 1).padStart(2, "0")}`).concat(Array.from({ length: 20 }, (_, i) => `2027-02-${String(i + 1).padStart(2, "0")}`));
  assert.equal(s.cleanBooking({ closed: many }, NOW).closed.length, 30);
});

test("no setting = exactly the old hours: 9–20, every day, hourly, seven days ahead", () => {
  const plain = { on: true, days: [0, 1, 2, 3, 4, 5, 6], from: 9, to: 20, every: 60, ahead: 7, closed: [] };
  for (const none of [undefined, null, {}, "junk", { from: 30, days: "x" }]) assert.deepEqual(s.bookingRules(none), plain);
  assert.equal(b.SLOT_FIRST, 9); assert.equal(b.SLOT_LAST, 20); assert.equal(b.BOOK_DAYS, 7);
  const rules = s.bookingRules(undefined);
  // the days: with and without the rules passed, the same seven
  const days = ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"];
  assert.deepEqual(b.bookDays(NOW), days);
  assert.deepEqual(b.bookDays(NOW, rules), days);
  // 20:30: today is over, seven days from tomorrow; 19:59: today still has 8 pm
  assert.deepEqual(b.bookDays(Date.parse("2026-11-30T15:00:00Z"), rules), ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07"]);
  assert.deepEqual(b.freeSlots("2026-11-30", [], Date.parse("2026-11-30T14:29:00Z"), rules), [20]);
  assert.deepEqual(b.freeSlots("2026-11-30", [], Date.parse("2026-11-30T14:30:00Z"), rules), []);
  // the hours: today from the next whole hour, other days 9…20, a taken hour out — a booking at 4:30 blocks 4 pm as it always did
  assert.deepEqual(b.freeSlots("2026-11-30", [], NOW, rules), [11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
  assert.deepEqual(b.freeSlots("2026-12-01", [], NOW, rules), [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
  assert.deepEqual(b.freeSlots("2026-12-01", [at("2026-12-01", "16:30"), at("2026-12-02", "10:00")], NOW), [9, 10, 11, 12, 13, 14, 15, 17, 18, 19, 20]);
  assert.deepEqual(b.freeSlots("2026-12-07", [], NOW, rules), []);
  assert.equal(b.firstFreeDay(days, [], NOW, rules), "2026-11-30");
  assert.equal(b.bookKnown({}, false, NOW), undefined);
});

test("the owner's days, hours, days ahead and closed dates", () => {
  // Mon–Sat, 10 am – 7 pm, 14 days ahead, 2 Dec closed
  const rules = s.bookingRules({ days: [1, 2, 3, 4, 5, 6], from: 10, to: 19, ahead: 14, closed: ["2026-12-02"] });
  const days = b.bookDays(NOW, rules);
  assert.equal(days[0], "2026-11-30");
  assert.ok(!days.includes("2026-12-02"), "a closed date is not offered");
  assert.ok(!days.includes("2026-12-06") && !days.includes("2026-12-13"), "Sundays are off");
  assert.equal(days[days.length - 1], "2026-12-12", "14 calendar days in all: 30 Nov … 13 Dec, the 13th a Sunday");
  assert.equal(days.length, 11);
  assert.deepEqual(b.freeSlots("2026-12-01", [], NOW, rules), [10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
  assert.deepEqual(b.freeSlots("2026-11-30", [], NOW, rules), [11, 12, 13, 14, 15, 16, 17, 18, 19]);
  // someone posting by hand: an hour outside the owner's, a closed date, a Sunday, a day too far
  assert.ok(!b.freeSlots("2026-12-01", [], NOW, rules).includes(9));
  assert.ok(!b.freeSlots("2026-12-01", [], NOW, rules).includes(20));
  assert.deepEqual(b.freeSlots("2026-12-02", [], NOW, rules), []);
  assert.deepEqual(b.freeSlots("2026-12-06", [], NOW, rules), []);
  assert.deepEqual(b.freeSlots("2026-12-14", [], NOW, rules), []);
  // early morning before opening: today starts at the owner's first hour
  assert.equal(b.freeSlots("2026-11-30", [], Date.parse("2026-11-30T01:00:00Z"), rules)[0], 10);
  // 3 days ahead
  assert.deepEqual(b.bookDays(NOW, s.bookingRules({ ahead: 3 })), ["2026-11-30", "2026-12-01", "2026-12-02"]);
  // today closed → the first day is tomorrow, and it is not made up for at the far end
  assert.deepEqual(b.bookDays(NOW, s.bookingRules({ ahead: 3, closed: ["2026-11-30"] })), ["2026-12-01", "2026-12-02"]);
});

test("bookings switched off: no day, no hour, and the button knows from the card", () => {
  const rules = s.bookingRules({ on: false });
  assert.deepEqual(b.bookDays(NOW, rules), []);
  assert.deepEqual(b.freeSlots("2026-12-01", [], NOW, rules), []);
  assert.equal(b.bookKnown({ site: { booking: { on: false } } }, false, NOW), false, "the owner's own switch needs no env switch");
  assert.equal(b.bookKnown({ site: { booking: { on: true, from: 10 } } }, false, NOW), undefined);
  assert.equal(b.bookKnown({ site: null }, false, NOW), undefined);
  assert.equal(b.bookKnown(null, false, NOW), undefined);
});

test("30-minute bookings: half-hour slots, and bookings still block the right one", () => {
  const rules = s.bookingRules({ every: 30, from: 10, to: 12 });
  assert.deepEqual(b.freeSlots("2026-12-01", [], NOW, rules), [10, 10.5, 11, 11.5, 12]);
  // today at 10:30 → from 11:00; at 10:40 → from 11:00; at 10:10 → from 10:30
  assert.deepEqual(b.freeSlots("2026-11-30", [], NOW, rules), [11, 11.5, 12]);
  assert.deepEqual(b.freeSlots("2026-11-30", [], Date.parse("2026-11-30T04:40:00Z"), rules), [10.5, 11, 11.5, 12]);
  // an hourly booking made before (11:00) blocks 11:00; a half-hour one blocks its own half hour only
  assert.deepEqual(b.freeSlots("2026-12-01", [at("2026-12-01", "11:00")], NOW, rules), [10, 10.5, 11.5, 12]);
  assert.deepEqual(b.freeSlots("2026-12-01", [at("2026-12-01", "10:30")], NOW, rules), [10, 11, 11.5, 12]);
  // back to hourly: the 10:30 booking blocks the 10 am hour (no second booking in that hour)
  assert.deepEqual(b.freeSlots("2026-12-01", [at("2026-12-01", "10:30")], NOW, s.bookingRules({ from: 10, to: 12 })), [11, 12]);
  // a broken starts_at never throws
  assert.deepEqual(b.freeSlots("2026-12-01", ["not a date"], NOW, rules), [10, 10.5, 11, 11.5, 12]);
  // the instant and the labels of a half hour
  assert.equal(b.slotInstant("2026-12-01", 16.5).toISOString(), "2026-12-01T11:00:00.000Z");
  assert.equal(b.slotInstant("2026-12-01", 9).toISOString(), "2026-12-01T03:30:00.000Z");
  assert.equal(b.hourLabel(16.5, false), "4:30 pm");
  assert.equal(b.hourLabel(9.5, true), "सुबह 9:30 बजे");
  assert.equal(b.hourLabel(0, false), "12 am");
  assert.equal(b.hourLabel(12.5, false), "12:30 pm");
  // the last half-hour slot today: 11:59 → 12:00 is still offered; 12:00 → the day is over
  assert.deepEqual(b.freeSlots("2026-11-30", [], Date.parse("2026-11-30T06:29:00Z"), rules), [12]);
  assert.equal(b.bookDays(Date.parse("2026-11-30T06:30:00Z"), rules)[0], "2026-12-01");
});

test("the editor's sheet: what it stores, and the one-line summary", () => {
  assert.equal(s.bookingSetting(s.bookingRules()), undefined, "the default hours store nothing");
  assert.deepEqual(s.bookingSetting({ ...s.bookingRules(), days: [6, 1, 2, 3, 4, 5], from: 10, to: 19 }), { on: true, days: [1, 2, 3, 4, 5, 6], from: 10, to: 19, every: 60, ahead: 7 });
  const off = s.bookingSetting({ ...s.bookingRules(), on: false });
  assert.equal(off.on, false);
  assert.deepEqual(s.cleanBooking(off, NOW), off, "what the sheet writes passes the cleaner unchanged");
  assert.equal(b.bookingSummary(undefined, false), "Every day · 9 am – 8 pm · 1 hour each");
  assert.equal(b.bookingSummary({ days: [1, 2, 3, 4, 5, 6], from: 10, to: 19 }, false), "Mon–Sat · 10 am – 7 pm · 1 hour each");
  assert.equal(b.bookingSummary({ days: [1, 3, 5], every: 30 }, false), "Mon, Wed, Fri · 9 am – 8 pm · 30 min each");
  assert.equal(b.bookingSummary({ days: [6, 0] }, false), "Sat, Sun · 9 am – 8 pm · 1 hour each");
  assert.equal(b.bookingSummary({ days: [1, 2, 3, 4, 5, 6], from: 10, to: 19 }, true), "सोम–शनि · सुबह 10 बजे – रात 7 बजे · हर बुकिंग 1 घंटा");
  assert.match(b.bookingSummary({ on: false }, false), /^Off/);
  assert.match(b.bookingSummary({ on: false }, true), /^बंद/);
});
