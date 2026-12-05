// Run: node --test src/lib/owner-numbers.test.mjs
// The owner's numbers: raw visit sources and button names → plain buckets, the period's days, the sums, and the daily site alert.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const m = await jiti.import("./owner-numbers.ts");

test("sourceOf: share tags, utm, referrer, paid first", () => {
  assert.equal(m.sourceOf({ src: "whatsapp" }), "whatsapp");
  assert.equal(m.sourceOf({ src: "status" }), "whatsapp");
  assert.equal(m.sourceOf({ src: "insta" }), "instagram");
  assert.equal(m.sourceOf({ src: "fb" }), "facebook");
  assert.equal(m.sourceOf({ src: "qr" }), "qr");
  assert.equal(m.sourceOf({ src: "copy" }), "direct");
  assert.equal(m.sourceOf({ src: "share" }), "direct");
  assert.equal(m.sourceOf({ src: "app" }), "direct");
  assert.equal(m.sourceOf({}), "direct");
  assert.equal(m.sourceOf({ utm_source: "instagram", utm_medium: "paid_social" }), "ads");
  assert.equal(m.sourceOf({ utm_source: "facebook", utm_campaign: "diwali-offer" }), "ads");
  assert.equal(m.sourceOf({ utm_source: "google", utm_medium: "cpc" }), "ads");
  assert.equal(m.sourceOf({ has_campaign: true }), "ads");
  assert.equal(m.sourceOf({ utm_source: "google", utm_medium: "organic" }), "google");
  assert.equal(m.sourceOf({ utm_source: "gbp" }), "google");
  assert.equal(m.sourceOf({ referrer: "https://www.google.com/" }), "google");
  assert.equal(m.sourceOf({ referrer: "https://www.google.co.in/search?q=x" }), "google");
  assert.equal(m.sourceOf({ ref_host: "l.instagram.com" }), "instagram");
  assert.equal(m.sourceOf({ referrer: "https://m.facebook.com/" }), "facebook");
  assert.equal(m.sourceOf({ referrer: "https://lm.facebook.com/l.php?u=x" }), "facebook");
  assert.equal(m.sourceOf({ referrer: "https://notgoogle.example.com/" }), "direct");
  assert.equal(m.sourceOf({ referrer: "https://shubhora.com/c/x" }), "direct");
  // A share tag outranks the referrer.
  assert.equal(m.sourceOf({ src: "whatsapp", referrer: "https://www.google.com/" }), "whatsapp");
});

test("buttonOf: the names the live sites really send", () => {
  const cases = { "cta-join": "join", "shubhora-join": "join", "popup-join": "join", "site-start": "join", "vcard": "save", "share-whatsapp": "save", "upi-copy": "save",
    "item-ask-3": "whatsapp", "cat-enquire": "whatsapp", "cr-dock-reach": "whatsapp", "dk-float": "whatsapp", "faq-compose": "whatsapp",
    "footer-hotline": "call", "contact-number": "call", "ets-loc-mapcard": "directions", "gallery-zoom": "other" };
  for (const [raw, want] of Object.entries(cases)) assert.equal(m.buttonOf(raw), want, raw);
});

test("buttonOf: basic page and Premium targets", () => {
  const cases = {
    "site-whatsapp": "whatsapp", whatsapp: "whatsapp", "site-bar-whatsapp": "whatsapp", "adv-sr-talk-wa": "whatsapp", "adv-sr-talk-wa2": "whatsapp",
    "adv-sr-float": "whatsapp", "adv-sr-enquire": "whatsapp", "adv-sr-hero-primary": "whatsapp", "sr-hero-primary": "whatsapp", "adv-sr-model-wa": "whatsapp",
    "site-bar-phone": "call", call: "call", phone: "call", "primary-call": "call", "adv-kt-visit-call": "call", "adv-kt-talk-call": "call", "site-cta-phone": "call",
    "site-visit-directions": "directions", "site-hero-map": "directions", "adv-sr-map": "directions", "adv-kt-visit-map": "directions", "adv-kt-order-map": "directions", "site-tile-map": "directions",
    "adv-book-open": "book", "adv-book-done": "book", "adv-book-wa": "book", "site-hero-book": "book",
    "adv-book-wa-instead": "whatsapp", "adv-book-call-instead": "call", "adv-book-shut": "other",
    "kt-order-wa": "order", "adv-kt-order-wa": "order", "adv-kt-order-call": "call", "adv-kt-float": "order", "site-bulk-quote": "order",
    "cta-join": "join", vcard: "save", upi: "save", "share-copy": "save", "product:Aura Plus": "other", "": "other",
  };
  for (const [raw, want] of Object.entries(cases)) assert.equal(m.buttonOf(raw), want, raw);
});

test("periodDays: India calendar days, today last, never more than 31", () => {
  // 5 Dec 2026, 02:00 IST = 4 Dec 20:30 UTC: today in India is the 5th.
  const now = Date.parse("2026-12-04T20:30:00Z");
  const t = m.periodDays("today", now);
  assert.deepEqual(t.days, ["2026-12-05"]);
  assert.equal(t.since, "2026-12-04T18:30:00.000Z");
  const w = m.periodDays("7d", now);
  assert.equal(w.days.length, 7);
  assert.equal(w.days[0], "2026-11-29");
  assert.equal(w.days[6], "2026-12-05");
  assert.equal(w.since, "2026-11-28T18:30:00.000Z");
  const mo = m.periodDays("30d", now);
  assert.equal(mo.days.length, 30);
  assert.ok(mo.days.length <= m.MAX_DAYS);
  assert.equal(new Set(mo.days).size, 30);
});

test("aggregate: single rows and grouped rows, outside days ignored", () => {
  const days = ["2026-12-04", "2026-12-05"];
  const rows = [
    { kind: "view", src: "whatsapp", created_at: "2026-12-04T10:00:00Z" },
    { kind: "view", referrer: "https://www.google.com/", created_at: "2026-12-04T19:00:00Z" }, // 00:30 IST on the 5th
    { kind: "view", day: "2026-12-05", src: "insta", n: 3 },
    { kind: "click", day: "2026-12-05", target: "adv-kt-order-wa", n: "2" },
    { kind: "click", created_at: "2026-12-05T05:00:00Z", target: "site-bar-phone" },
    { kind: "view", day: "2026-11-20", src: "qr", n: 50 },
    { kind: "click", day: "2026-12-05", target: "x", n: 0 },
  ];
  const a = m.aggregate(rows, days);
  assert.equal(a.views, 5);
  assert.equal(a.taps, 3);
  assert.deepEqual(a.perDay, [{ day: "2026-12-04", views: 1, taps: 0 }, { day: "2026-12-05", views: 4, taps: 3 }]);
  assert.deepEqual(a.sources, [{ key: "instagram", n: 3 }, { key: "google", n: 1 }, { key: "whatsapp", n: 1 }]);
  assert.deepEqual(a.buttons, [{ key: "order", n: 2 }, { key: "call", n: 1 }]);
  const empty = m.aggregate([], days);
  assert.equal(empty.views, 0);
  assert.deepEqual(empty.sources, []);
});

test("siteAlerts: only real trouble, only recent checks", () => {
  const now = Date.parse("2026-12-05T04:00:00Z");
  assert.deepEqual(m.siteAlerts({ now }), []);
  assert.deepEqual(m.siteAlerts({ now, quality: { score: 82, at: "2026-12-04T00:00:00Z" }, opens: [{ url: "https://x.com", ok: true }] }), []);
  const low = m.siteAlerts({ now, quality: { score: 61, at: "2026-12-04T00:00:00Z" } });
  assert.equal(low.length, 1);
  assert.equal(low[0].key, "quality");
  assert.equal(low[0].ref, "quality:2026-12-04T00:00:00Z");
  assert.match(low[0].en, /61\/100/);
  assert.match(low[0].hi, /61\/100/);
  // An old check, a missing time or a non-number is not an alert.
  assert.deepEqual(m.siteAlerts({ now, quality: { score: 40, at: "2026-11-01T00:00:00Z" } }), []);
  assert.deepEqual(m.siteAlerts({ now, quality: { score: 40 } }), []);
  assert.deepEqual(m.siteAlerts({ now, quality: { score: "40", at: "2026-12-04T00:00:00Z" } }), []);
  assert.equal(m.siteAlerts({ now, quality: { score: 75, at: "2026-12-04T00:00:00Z" } }).length, 0);
  // Could not tell (null) is no alert; an error is, once per India day.
  assert.deepEqual(m.siteAlerts({ now, opens: [{ url: "https://shubhora.com/c/a", ok: null }] }), []);
  const down = m.siteAlerts({ now, opens: [{ url: "https://shubhora.com/c/a", ok: true }, { url: "https://mydomain.in", ok: false, status: 502 }] });
  assert.equal(down.length, 1);
  assert.equal(down[0].key, "down");
  assert.equal(down[0].ref, "down:2026-12-05");
  assert.match(down[0].en, /mydomain\.in \(502\)/);
  assert.doesNotMatch(down[0].en, /shubhora\.com/);
});
