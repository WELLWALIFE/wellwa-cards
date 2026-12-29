// Add to calendar for a booking (lib/booking-calendar.ts). Run: node --test src/lib/booking-calendar.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const C = await jiti.import("./booking-calendar.ts");
const e = { title: "Haircut · Raj Salon", startIso: "2026-12-30T04:30:00.000Z", minutes: 60, details: "Booked on the website; name: Asha", place: "12, MG Road, Jaipur" };

test("the Google link carries the instant (10:00 IST = 04:30 UTC), the title, the details and the place", () => {
  const u = new URL(C.googleCalendarUrl(e));
  assert.equal(u.host, "calendar.google.com"); assert.equal(u.searchParams.get("action"), "TEMPLATE");
  assert.equal(u.searchParams.get("dates"), "20261230T043000Z/20261230T053000Z"); assert.equal(u.searchParams.get("text"), e.title);
  assert.equal(u.searchParams.get("details"), e.details); assert.equal(u.searchParams.get("location"), e.place);
});

test("the .ics has one event with a reminder an hour before, commas and lines escaped, CRLF line ends", () => {
  const t = C.icsText({ ...e, details: "Line one\nLine two, with a comma; and a semicolon" }, "bk-123");
  assert.ok(t.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")); assert.ok(t.endsWith("END:VCALENDAR\r\n"));
  assert.match(t, /\r\nUID:bk-123@shubhora\r\n/); assert.match(t, /\r\nDTSTART:20261230T043000Z\r\nDTEND:20261230T053000Z\r\n/);
  assert.match(t, /\r\nSUMMARY:Haircut · Raj Salon\r\n/); assert.match(t, /\r\nDESCRIPTION:Line one\\nLine two\\, with a comma\\; and a semicolon\r\n/);
  assert.match(t, /\r\nLOCATION:12\\, MG Road\\, Jaipur\r\n/); assert.match(t, /BEGIN:VALARM\r\nTRIGGER:-PT60M\r\n/);
  assert.equal((t.match(/BEGIN:VEVENT/g) ?? []).length, 1);
  assert.ok(C.icsDataUrl(e, "bk-1").startsWith("data:text/calendar;charset=utf-8,BEGIN%3AVCALENDAR"));
});

test("a booking of 30 minutes and one with no details or place", () => {
  const t = C.icsText({ title: "Visit", startIso: "2027-01-05T13:00:00.000Z", minutes: 30 }, "x");
  assert.match(t, /DTEND:20270105T133000Z/); assert.ok(!t.includes("DESCRIPTION:") || /DESCRIPTION:Reminder/.test(t)); assert.ok(!t.includes("LOCATION:"));
  assert.equal(new URL(C.googleCalendarUrl({ title: "Visit", startIso: "2027-01-05T13:00:00.000Z", minutes: 0 })).searchParams.get("dates"), "20270105T130000Z/20270105T130500Z");
});
