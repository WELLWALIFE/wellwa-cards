// Run: node --test src/lib/book-action.test.mjs
// A booking button only where a booking can happen: the sheet when the server offers a free hour, else WhatsApp with a line naming
// the service, else a call, else nothing.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const a = await jiti.import("./book-action.ts");
const b = await jiti.import("./booking-slots.ts");

const waHref = (text) => `https://wa.me/919876543210?text=${encodeURIComponent(text ?? "Hello")}`;
const base = { wa: "+91 98765 43210", phone: "098765 43210", service: "Test ride — Activa 6G", hi: false, waHref };
// 30 Nov 2026, 10:30 India time
const NOW = Date.parse("2026-11-30T05:00:00Z");

test("known bookable → the sheet; not known → the button asks on the tap", () => {
  assert.deepEqual(a.bookAction({ ...base, can: true }), { kind: "sheet" });
  assert.deepEqual(a.bookAction({ ...base, can: undefined }), { kind: "ask" });
});

test("cannot book → WhatsApp with a ready line naming the service", () => {
  const s = a.bookAction({ ...base, can: false });
  assert.equal(s.kind, "wa");
  assert.match(s.text, /I'd like to book Test ride — Activa 6G — which time suits\?/);
  assert.ok(s.href.startsWith("https://wa.me/919876543210?text="));
  assert.ok(decodeURIComponent(s.href).includes("Test ride — Activa 6G"));
  const h = a.bookAction({ ...base, hi: true, can: false });
  assert.match(h.text, /Test ride — Activa 6G बुक करना है — कौन सा समय ठीक रहेगा\?/);
});

test("no WhatsApp → a call; neither → not drawn", () => {
  assert.deepEqual(a.bookAction({ ...base, wa: "", can: false }), { kind: "call", href: "tel:09876543210" });
  assert.deepEqual(a.bookAction({ ...base, wa: undefined, phone: "+91-98765 43210", can: false }), { kind: "call", href: "tel:+919876543210" });
  assert.deepEqual(a.bookAction({ ...base, wa: "", phone: "", can: false }), { kind: "none" });
  assert.deepEqual(a.bookAction({ ...base, wa: null, phone: "n/a", can: false }), { kind: "none" });
  // a WhatsApp link the page could not make ("#") is not an action
  assert.equal(a.bookAction({ ...base, waHref: () => "#", can: false }).kind, "call");
});

test("the ready line without a service, trimmed and never endless", () => {
  assert.equal(a.bookAsk("", false), "Hello 🙏 I'd like to book a time — which time suits?");
  assert.equal(a.bookAsk(undefined, true), "नमस्ते 🙏 मुझे समय बुक करना है — कौन सा समय ठीक रहेगा?");
  assert.ok(a.bookAsk("x".repeat(500), false).length < 180);
  assert.match(a.bookAsk("  Demo \n class ", false), /book Demo class —/);
});

test("the server's answer: only free hours open the sheet", () => {
  assert.equal(a.canBookFrom(200, { ok: true, open: true, days: ["2026-12-01"], day: "2026-12-01", free: [10, 11] }), true);
  assert.equal(a.canBookFrom(200, { ok: true, open: true, days: ["2026-12-01"], day: "2026-12-01", free: [] }), true); // this day full, another is free
  assert.equal(a.canBookFrom(200, { ok: false, open: false, why: "setup", days: [], free: [] }), false);
  assert.equal(a.canBookFrom(200, { ok: false, why: "full", days: [], free: [] }), false);
  assert.equal(a.canBookFrom(404, { error: "not found" }), false);
  assert.equal(a.canBookFrom(429, { error: "Please try again later." }), false);
  assert.equal(a.canBookFrom(200, null), false);
  assert.equal(a.canBookFrom(200, { days: [], free: [] }), false);
  // an older answer without `ok`
  assert.equal(a.canBookFrom(200, { days: ["2026-12-01"], day: "2026-12-01", free: [9] }), true);
  assert.equal(a.canBookFrom(200, { days: ["2026-12-01"], day: "2026-12-01", free: [] }), false);
});

test("the owner's words are read only with the switch", () => {
  const off = { botRules: { tasks: { booking: false } } };
  assert.equal(b.bookKnown(off, false, NOW), undefined);
  assert.equal(b.bookKnown(off, true, NOW), false);
  assert.equal(b.bookKnown({ botRules: { tasks: { booking: true } } }, true, NOW), undefined);
  assert.equal(b.bookKnown({}, true, NOW), undefined);
  assert.equal(b.bookKnown(undefined, true, NOW), undefined);
});

test("on leave: the closed days are not offered; closed with no end → no booking", () => {
  const days = b.bookDays(NOW);
  const leave = (until) => ({ botFollow: { away: { on: true, text: "Shop closed for a wedding", until } } });
  assert.deepEqual(b.openDays(days, leave("2026-12-02"), NOW), days.filter((d) => d > "2026-12-02"));
  assert.equal(b.bookKnown(leave("2026-12-02"), true, NOW), undefined);
  assert.equal(b.bookKnown(leave("2026-12-31"), true, NOW), false);
  assert.equal(b.bookKnown(leave(undefined), true, NOW), false);
  // a leave that is over, a leave with no line, a leave switched off: open
  assert.deepEqual(b.openDays(days, leave("2026-11-20"), NOW), days);
  assert.deepEqual(b.openDays(days, { botFollow: { away: { on: true, text: " ", until: "2026-12-31" } } }, NOW), days);
  assert.deepEqual(b.openDays(days, { botFollow: { away: { on: false, text: "x", until: "2026-12-31" } } }, NOW), days);
});

test("the first day with a free hour; none when every hour of every day is taken", () => {
  const days = b.bookDays(NOW).slice(0, 2);
  assert.equal(b.firstFreeDay(days, [], NOW), "2026-11-30");
  const all = (day) => Array.from({ length: 12 }, (_, i) => b.slotInstant(day, 9 + i).toISOString());
  assert.equal(b.firstFreeDay(days, all("2026-11-30"), NOW), "2026-12-01");
  assert.equal(b.firstFreeDay(days, [...all("2026-11-30"), ...all("2026-12-01")], NOW), "");
  assert.equal(b.firstFreeDay([], [], NOW), "");
});
