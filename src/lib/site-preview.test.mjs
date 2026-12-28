// Run: node --test src/lib/site-preview.test.mjs
// Part 5 — the free website preview (18 Dec 2026): who may make one, how long it shows, the reminders and the IST window.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const f = await jiti.import("./site-preview.ts");

const H = 3600_000, D = 24 * H;
const ist = (s) => Date.parse(`${s}+05:30`);
const counts = (o = {}) => ({ paid: false, hasRow: false, mobile: "9876543210", mobileUsed: false, bizUsed: false, deviceUsed: false, accountAgeMs: 10 * 60_000, formFilled: true, dayCount: 0, franchiseDayCount: 0, ipDayCount: 0, ...o });

test("the preview's strip hides nothing a website keeps at the foot: every such part is lifted over it", () => {
  const dir = new URL("../components/", import.meta.url), found = new Map();
  for (const name of readdirSync(dir, { recursive: true })) {
    if (!/\.tsx?$/.test(name)) continue;
    const src = readFileSync(new URL(String(name).replaceAll("\\", "/"), dir), "utf8");
    // A rule of its own that is fixed and has a place at the foot, but does not fill the whole height (a drawer, a full sheet).
    for (const m of src.matchAll(/\.([a-zA-Z][\w-]*)\{([^{}]*position:fixed[^{}]*)\}/g)) if (/(^|;)bottom:/.test(m[2]) && !/(^|;)(top|inset):/.test(m[2])) found.set(m[1], name);
  }
  assert.ok(found.size >= 12, `only ${found.size} found: the search itself is broken`);
  // The arrow of the "add to home screen" help stands inside its own full sheet, above the strip.
  assert.deepEqual([...found].filter(([c]) => !f.PREVIEW_LIFT.includes(c) && c !== "adv-app-arrow"), []);
  const css = f.previewCss();
  for (const c of f.PREVIEW_LIFT) assert.ok(css.includes(`.${c}`), c);
  assert.ok(css.includes(`margin-bottom:${f.PREVIEW_FOOT}px!important`));
});

test("eligibility: once per account, once per mobile, never when paid, and the daily caps", () => {
  assert.deepEqual(f.previewEligible(counts()), { ok: true });
  assert.equal(f.previewEligible(counts({ paid: true })).reason, "paid");
  assert.equal(f.previewEligible(counts({ hasRow: true })).reason, "had-preview");
  // A Google / email login has no mobile: it gets its preview too (28 Dec 2026).
  assert.equal(f.previewEligible(counts({ mobile: "" })).ok, true);
  assert.equal(f.previewEligible(counts({ mobileUsed: true })).reason, "mobile-used");
  assert.equal(f.previewEligible(counts({ bizUsed: true })).ok, true);
  assert.equal(f.previewEligible(counts({ dayCount: f.PREVIEW_LIMITS.dayCap })).reason, "day-cap");
  assert.equal(f.previewEligible(counts({ dayCount: f.PREVIEW_LIMITS.dayCap - 1 })).ok, true);
  assert.equal(f.previewEligible(counts({ franchiseDayCount: f.PREVIEW_LIMITS.franchiseDayCap })).reason, "franchise-cap");
  assert.equal(f.previewEligible(counts({ ipDayCount: f.PREVIEW_LIMITS.ipDayCap })).reason, "ip-cap");
  // Paid wins over everything (a paid account is made for real).
  assert.equal(f.previewEligible(counts({ paid: true, hasRow: true, mobile: "" })).reason, "paid");
  assert.match(f.refusalText("mobile-used", true), /mobile/);
  assert.match(f.refusalText("day-cap", false), /tomorrow/);
});

test("mobiles: 10 digits from a typed number, +91, 0-prefix and the phone login", () => {
  assert.equal(f.normMobile("+91 98765 43210"), "9876543210");
  assert.equal(f.normMobile("09876543210"), "9876543210");
  assert.equal(f.normMobile("919876543210"), "9876543210");
  assert.equal(f.normMobile("12345"), "");
  assert.equal(f.normMobile("5876543210"), "");
  assert.equal(f.normMobile(null), "");
  assert.equal(f.mobileOfLogin("p919876543210@phone.neuraledge.me"), "9876543210");
  assert.equal(f.mobileOfLogin("someone@gmail.com"), "");
});

test("token: 24+ url-safe characters only", () => {
  assert.equal(f.isPreviewToken("a".repeat(24)), true);
  assert.equal(f.isPreviewToken("abc_DEF-123456789012345678"), true);
  assert.equal(f.isPreviewToken("a".repeat(23)), false);
  assert.equal(f.isPreviewToken("bench"), false);
  assert.equal(f.isPreviewToken("a/../b".padEnd(30, "x")), false);
});

test("IST: the day starts at IST midnight; the window is 10:00-19:00", () => {
  assert.equal(new Date(f.istDayStart(ist("2026-12-18T09:00:00"))).toISOString(), "2026-12-17T18:30:00.000Z");
  assert.equal(new Date(f.istDayStart(ist("2026-12-18T00:10:00"))).toISOString(), "2026-12-17T18:30:00.000Z");
  assert.equal(f.inIstWindow(ist("2026-12-18T09:59:00")), false);
  assert.equal(f.inIstWindow(ist("2026-12-18T10:00:00")), true);
  assert.equal(f.inIstWindow(ist("2026-12-18T18:59:00")), true);
  assert.equal(f.inIstWindow(ist("2026-12-18T19:00:00")), false);
});

test("status and expiry: building → ready (7 days) → ended (kept 30 days) → gone; paid wins", () => {
  const made = ist("2026-12-18T12:00:00");
  const row = { created_at: new Date(made).toISOString(), built_at: new Date(made).toISOString(), until: f.previewUntil(made), has_data: true };
  assert.equal(row.until, new Date(made + 7 * D).toISOString());
  assert.equal(f.previewStatus({ created_at: row.created_at, has_data: false }, made), "building");
  assert.equal(f.previewStatus(row, made + D), "ready");
  assert.equal(f.previewStatus(row, made + 7 * D + 1), "ended");
  assert.equal(f.previewStatus(row, made + 36 * D), "ended");
  assert.equal(f.previewStatus(row, made + 38 * D), "gone");
  assert.equal(f.previewStatus({ ...row, paid_at: new Date(made + D).toISOString() }, made + 2 * D), "paid");
  assert.equal(f.daysLeft(row.until, made), 7);
  assert.equal(f.daysLeft(row.until, made + 6.5 * D), 1);
  assert.equal(f.daysLeft(row.until, made + 8 * D), 0);
});

test("reminders: ~24 h, ~4 days, 6 days (its last day); IST window; at most 3; never after payment or the end", () => {
  const made = ist("2026-12-18T12:00:00");
  const row = (o = {}) => ({ created_at: new Date(made).toISOString(), built_at: new Date(made).toISOString(), until: f.previewUntil(made), has_data: true, reminders: 0, last_reminded_at: null, ...o });
  assert.equal(f.reminderDue(row(), made + 23 * H), 0);
  assert.equal(f.reminderDue(row(), ist("2026-12-19T12:00:00")), 1);
  // Outside 10:00-19:00 IST: nothing.
  assert.equal(f.reminderDue(row(), ist("2026-12-19T21:00:00")), 0);
  assert.equal(f.reminderDue(row(), ist("2026-12-20T08:00:00")), 0);
  // Second at ~4 days, after the first.
  const one = { reminders: 1, last_reminded_at: new Date(ist("2026-12-19T12:00:00")).toISOString() };
  assert.equal(f.reminderDue(row(one), ist("2026-12-21T12:00:00")), 0);
  assert.equal(f.reminderDue(row(one), ist("2026-12-22T12:00:00")), 2);
  // Third on its last day (144 h): 18 Dec 12:00 + 144 h = 24 Dec 12:00 — it ends 25 Dec 12:00 ("ends tomorrow").
  const two = { reminders: 2, last_reminded_at: new Date(ist("2026-12-22T12:00:00")).toISOString() };
  assert.equal(f.reminderDue(row(two), ist("2026-12-24T11:00:00")), 0);
  assert.equal(f.reminderDue(row(two), ist("2026-12-24T12:00:00")), 3);
  assert.equal(f.reminderDue(row(two), ist("2026-12-25T10:00:00")), 3);
  // Three sent: no more; ended: none at the end; paid: never.
  assert.equal(f.reminderDue(row({ reminders: 3 }), ist("2026-12-24T12:00:00")), 0);
  assert.equal(f.reminderDue(row(two), ist("2026-12-25T13:00:00")), 0);
  assert.equal(f.reminderDue(row({ paid_at: new Date(made + D).toISOString() }), ist("2026-12-19T12:00:00")), 0);
  // The clock missed a run of days: only the latest due one, never two in a row (the 20-hour gap).
  assert.equal(f.reminderDue(row(), ist("2026-12-22T12:00:00")), 2);
  assert.equal(f.reminderDue(row({ reminders: 2, last_reminded_at: new Date(ist("2026-12-22T12:00:00")).toISOString() }), ist("2026-12-22T15:00:00")), 0);
  // A preview not made yet gets nothing.
  assert.equal(f.reminderDue({ created_at: new Date(made).toISOString(), has_data: false, reminders: 0 }, ist("2026-12-19T12:00:00")), 0);
});

test("reminder words: English and Hindi, the preview link and the pay link in every one", () => {
  const o = { business: "Asha Sarees", previewUrl: "https://x.test/preview/abc", payUrl: "https://x.test/preview/abc/pay", days: 3, plan: "site_standard", price: "₹2,999" };
  for (const hi of [false, true]) for (const step of [1, 2, 3]) {
    const t = f.reminderText(step, { ...o, hi });
    assert.ok(t.whatsapp.includes(o.previewUrl) && t.whatsapp.includes(o.payUrl), `${hi} ${step}`);
    assert.ok(t.title && t.body);
  }
  assert.match(f.reminderText(3, { ...o, hi: false }).title, /ends tomorrow/);
  assert.match(f.reminderText(3, { ...o, hi: true }).title, /कल/);
  assert.match(f.reminderText(1, { ...o, hi: false, plan: "site_premium", price: "₹5,999" }).whatsapp, /Premium — ₹5,999/);
  assert.doesNotMatch(f.reminderText(2, { ...o, hi: false, business: "" }).whatsapp, /undefined|: your/);
});

test("too-new: the screen waits by itself for as long as the server says, at most 3 minutes and 4 asks", () => {
  // No account waits since 28 Dec 2026 (nothing is spent on a preview): only the small margin is left.
  assert.equal(f.tooNewWait(0, 0, 1), 2_000);
  // Never longer than the rule itself, whatever the answer says.
  assert.equal(f.tooNewWait(10 * 60_000, 0, 1), 2_000);
  // No number (an older server, the account's age not known): every 15 seconds.
  for (const v of [undefined, null, NaN, -5, "30000"]) assert.equal(f.tooNewWait(v, 0, 1), 15_000);
  // Never past 3 minutes in all, and it stops there.
  assert.equal(f.tooNewWait(undefined, 170_000, 2), 10_000);
  assert.equal(f.tooNewWait(40_000, 180_000, 2), null);
  assert.equal(f.tooNewWait(40_000, NaN, 2), null);
  // 4 asks in all: the route allows 5 an hour, one is left for "Try again".
  assert.equal(f.tooNewWait(1_000, 60_000, 3), 2_000);
  assert.equal(f.tooNewWait(1_000, 60_000, 4), null);
});

test("a preview costs nothing now: only caps against a script; a filled form is still needed; one language rule", () => {
  // Made by code from a template since 28 Dec 2026 (no AI): a new account, a shared phone or a busy network is never told to wait.
  assert.deepEqual([f.PREVIEW_LIMITS.dayCap, f.PREVIEW_LIMITS.franchiseDayCap, f.PREVIEW_LIMITS.ipDayCap, f.PREVIEW_LIMITS.minAccountAgeMs], [3000, 300, 300, 0]);
  assert.equal(f.previewEligible(counts({ accountAgeMs: 0 })).ok, true);
  assert.equal(f.previewEligible(counts({ deviceUsed: true })).ok, true);
  assert.equal(f.previewEligible(counts({ formFilled: false })).reason, "no-details");
  // Hindi only for a Hindi / Hinglish account; empty, English or unknown → English.
  assert.equal(f.isHindiLang("hi"), true);
  assert.equal(f.isHindiLang("hinglish"), true);
  assert.equal(f.isHindiLang(""), false);
  assert.equal(f.isHindiLang("en"), false);
  assert.equal(f.isHindiLang(null), false);
  assert.equal(f.isHindiLang("mr"), false);
});

test("stuck preview: tries used up or stale → failed (not while its build runs)", () => {
  const at = ist("2026-12-18T12:00:00");
  const r = (o = {}) => ({ created_at: new Date(at).toISOString(), has_data: false, tries: 1, ...o });
  assert.equal(f.previewStatus(r(), at + H), "building");
  assert.equal(f.previewStatus(r({ tries: 3 }), at + H), "failed");
  assert.equal(f.previewStatus(r({ tries: 3 }), at + H, true), "building");
  assert.equal(f.previewStatus(r(), at + 3 * D + 1), "failed");
  assert.equal(f.previewStatus(r({ tries: 0 }), at + 2 * D), "building");
});

test("third reminder: 'ends today' or 'ends tomorrow' by the IST date of `until` at send time", () => {
  const until = new Date(ist("2026-12-25T12:00:00")).toISOString();
  assert.equal(f.endDayIst(until, ist("2026-12-24T18:00:00")), "tomorrow");
  assert.equal(f.endDayIst(until, ist("2026-12-25T10:00:00")), "today");
  assert.equal(f.endDayIst(until, ist("2026-12-23T18:00:00")), "later");
  // An end just after IST midnight: the evening before is "tomorrow", not "today".
  assert.equal(f.endDayIst(new Date(ist("2026-12-25T00:30:00")).toISOString(), ist("2026-12-24T18:00:00")), "tomorrow");
  const o = { business: "", previewUrl: "u", payUrl: "p", days: 1, plan: "site_standard", price: "₹2,999" };
  assert.match(f.reminderText(3, { ...o, hi: false, endDay: "today" }).title, /ends today/);
  assert.match(f.reminderText(3, { ...o, hi: false, endDay: "tomorrow" }).whatsapp, /ends tomorrow/);
  assert.match(f.reminderText(3, { ...o, hi: true, endDay: "today" }).title, /आज/);
  assert.match(f.reminderText(3, { ...o, hi: true, endDay: "tomorrow" }).title, /कल/);
});
