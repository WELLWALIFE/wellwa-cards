// Run: node --test src/lib/booking-slots.test.mjs
// Round 2 of docs/website-framework.md: website booking slots and the money tools (EMI, savings over petrol).
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const b = await jiti.import("./booking-slots.ts");
const e = await jiti.import("./emi.ts");

// 30 Nov 2026, 10:30 India time = 05:00 UTC
const NOW = Date.parse("2026-11-30T05:00:00Z");

test("days: today while a slot is left, seven in all", () => {
  const d = b.bookDays(NOW);
  assert.equal(d.length, 7);
  assert.equal(d[0], "2026-11-30");
  assert.equal(d[6], "2026-12-06");
  // 20:30 India time: today has no slot left
  assert.equal(b.bookDays(Date.parse("2026-11-30T15:00:00Z"))[0], "2026-12-01");
});

test("free hours: from the next whole hour today, taken hours out, other days 9 to 8", () => {
  assert.deepEqual(b.freeSlots("2026-11-30", [], NOW), [11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
  const taken = [new Date("2026-12-01T16:00:00+05:30").toISOString(), new Date("2026-12-02T10:00:00+05:30").toISOString()];
  const tomorrow = b.freeSlots("2026-12-01", taken, NOW);
  assert.equal(tomorrow[0], 9);
  assert.ok(!tomorrow.includes(16));
  assert.equal(tomorrow.length, 11);
  assert.deepEqual(b.freeSlots("2026-12-20", [], NOW), [], "a day beyond the week is not offered");
  assert.deepEqual(b.freeSlots("2026-11-29", [], NOW), [], "nor a day gone");
});

test("slot instant, labels, mobile numbers", () => {
  assert.equal(b.slotInstant("2026-12-01", 16).toISOString(), "2026-12-01T10:30:00.000Z");
  assert.equal(b.hourLabel(16, false), "4 pm");
  assert.equal(b.hourLabel(9, true), "सुबह 9 बजे");
  assert.equal(b.hourLabel(12, false), "12 pm");
  assert.equal(b.mobileOf("+91 98765-43210"), "9876543210");
  assert.equal(b.mobileOf("09876543210"), "9876543210");
  assert.equal(b.mobileOf("12345"), "");
  assert.equal(b.mobileOf("5876543210"), "", "an Indian mobile starts with 6–9");
});

test("money: rupees from what owners write, EMI, from-line, savings", () => {
  assert.equal(e.rupees("₹1,21,000"), 121000);
  assert.equal(e.rupees("Rs. 65000"), 65000);
  assert.equal(e.rupees("1.2 lakh"), 120000);
  assert.equal(e.rupees("On request"), 0);
  assert.equal(e.rupees("₹50,000 - ₹70,000"), 0, "a range is not one price");
  assert.equal(e.emi(100000, 12, 12), 8885);
  assert.equal(e.emi(120000, 0, 12), 10000);
  assert.equal(e.emiFrom(10000), 0, "too cheap for a loan line");
  assert.ok(e.emiFrom(121000) > 2000 && e.emiFrom(121000) < 3000);
  const s = e.evSavings(30);
  assert.equal(s.petrol, 2100);
  assert.equal(s.ev, 230);
  assert.equal(s.saved, 1880, "₹2,100 − ₹225, rounded to ₹10");
  assert.ok(e.isEvBusiness("", "Chitraka EV Motors"));
  assert.ok(e.isEvBusiness("ev-dealer"));
  assert.ok(!e.isEvBusiness("garments", "Sharma Sarees", "Banarasi silk"));
});
