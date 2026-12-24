// The plan dates, the reminders and their words (lib/plan-status.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const P = await jiti.import("./plan-status.ts");
const NOW = Date.parse("2026-12-24T12:00:00Z"), D = P.DAY_MS;
const at = (n) => new Date(NOW + n * D).toISOString();
const marks = (row, o) => P.dueReminders(P.planStatus(row, NOW, o)).map((d) => `${d.kind}:${d.mark}`);
const rajwal = { plan: "pro", plan_expires_at: "2026-12-24T08:11:58Z", saas_tier: "growth", saas_expires_at: "2026-11-17T05:33:21Z", package: "site_premium", package_until: "2027-11-24T08:11:58Z" };

test("Rajwal: the Growth plan has ended, the website runs a year", () => {
  const s = P.planStatus(rajwal, NOW);
  assert.equal(s.growth.state, "ended"); assert.equal(s.site.state, "active"); assert.equal(P.websiteOn(s), true);
  assert.deepEqual(marks(rajwal), ["growth:ended"]);
  const t = P.reminderText(P.dueReminders(s)[0], s, true, "https://x");
  assert.match(t.title, /ख़त्म हो गया/); assert.match(t.body, /24 नवंबर 2027 तक चालू/); assert.match(t.whatsapp, /https:\/\/x\/poster\/plan\?renew=growth/);
});
test("every day of a month's plan: 7, 3, 1 day before, the day, 3 and 7 after, each once", () => {
  const seen = [];
  for (let n = 25; n >= -40; n--) for (const d of P.dueReminders(P.planStatus({ plan: "pro", plan_expires_at: at(n) }, NOW))) if (!seen.includes(d.mark)) seen.push(d.mark);
  assert.deepEqual(seen, ["d7", "d3", "d1", "ended", "after3", "after7"]);
  assert.deepEqual(marks({ plan: "pro", plan_expires_at: at(8) }), []); assert.deepEqual(marks({ plan: "pro", plan_expires_at: at(-14) }), []);
});
test("a run that was missed for a day is caught up, and the ref stays the same while the mark does", () => {
  const until = NOW + 7 * D; const ref = (n) => P.dueReminders(P.planStatus({ plan: "pro", plan_expires_at: new Date(until).toISOString() }, n))[0]?.ref;
  assert.equal(ref(NOW), ref(NOW + D)); assert.notEqual(ref(NOW), ref(NOW + 5 * D));
});
test("a paid month: the end is the month's, then 7 days of grace", () => {
  const row = (n) => ({ plan: "pro", plan_expires_at: at(n + 7), saas_tier: "growth", saas_expires_at: at(n) });
  assert.equal(P.planStatus(row(-2), NOW).growth.state, "grace"); assert.equal(P.planStatus(row(-7), NOW).growth.state, "ended");
  assert.equal(P.planStatus(row(5), NOW).growth.left, 5);
  const s = P.planStatus(row(-2), NOW); assert.match(P.reminderText(P.dueReminders(s)[0], s, false, "").body, /still works till/);
});
test("autopay: silent before the debit, speaks when the month was not renewed", () => {
  const row = (n) => ({ plan: "pro", plan_expires_at: at(n + 7), saas_tier: "growth", saas_expires_at: at(n) });
  assert.deepEqual(marks(row(3), { autopay: true }), []); assert.deepEqual(marks(row(-1), { autopay: true }), []);
  assert.deepEqual(marks(row(-4), { autopay: true }), ["growth:after3"]);
  assert.equal(P.stripOf(P.planStatus(row(3), NOW, { autopay: true }), true), null);
});
test("the website's year: 30, 7, 1 day before; ended says the card shows", () => {
  const row = (n) => ({ plan: "free", package: "site_standard", package_until: at(n) });
  assert.deepEqual(marks(row(30)), ["site:d30"]); assert.deepEqual(marks(row(5)), ["site:d7"]); assert.deepEqual(marks(row(1)), ["site:d1"]); assert.deepEqual(marks(row(31)), []);
  const s = P.planStatus(row(-0.5), NOW); assert.equal(P.websiteOn(s), false);
  assert.match(P.reminderText(P.dueReminders(s)[0], s, true, "").body, /digital card/); assert.match(P.reminderText(P.dueReminders(s)[0], s, true, "").body, /₹2,999/);
});
test("a Growth plan running past the website's year keeps it on: no website reminder", () => {
  assert.deepEqual(marks({ plan: "pro", plan_expires_at: at(60), package: "site_premium", package_until: at(5) }), []);
  assert.deepEqual(marks({ plan: "pro", plan_expires_at: at(3), package: "site_premium", package_until: at(5) }).sort(), ["growth:d3", "site:d7"]);
});
test("a website made on a paid month of Growth: 12 months from the last payment", () => {
  const s = P.planStatus({ plan: "pro", plan_expires_at: "2026-11-06T00:00:00Z", saas_tier: "growth", saas_expires_at: "2026-10-30T00:00:00Z" }, NOW, { lastPaid: "2026-09-30T10:00:00Z" });
  assert.equal(new Date(s.site.until).toISOString().slice(0, 10), "2027-09-30"); assert.equal(P.websiteOn(s), true); assert.deepEqual(P.dueReminders(s), []);
});
test("free, never paid, for ever, and odd rows: nothing is said", () => {
  for (const r of [{ plan: "free" }, {}, { plan: "free", saas_tier: "none" }, { plan: "free", package: "", package_until: null }, { plan: "free", package: "site_premium", package_until: "bad" }]) {
    const s = P.planStatus(r, NOW); assert.deepEqual(P.dueReminders(s), []); assert.equal(P.stripOf(s, true), null); assert.equal(P.websiteOn(s), false);
  }
  const f = P.planStatus({ plan: "pro", plan_expires_at: null }, NOW); assert.equal(f.growth.state, "active"); assert.equal(P.stripOf(f, true), null);
});
test("single services: told only when no Growth plan runs", () => {
  assert.deepEqual(marks({ plan: "free", svc_wa_ai_until: at(2) }), ["wa_ai:d3"]); assert.deepEqual(marks({ plan: "pro", plan_expires_at: at(40), svc_wa_ai_until: at(2) }), []);
  assert.equal(P.planStatus({ plan: "free", svc_crm_until: at(-3) }, NOW).services[0].state, "grace");
});
test("the strip: ended first, then what ends soon; gone after 60 days", () => {
  assert.equal(P.stripOf(P.planStatus({ plan: "pro", plan_expires_at: at(-1), package: "site_premium", package_until: at(20) }, NOW), true).kind, "growth");
  assert.equal(P.stripOf(P.planStatus({ plan: "pro", plan_expires_at: at(-61) }, NOW), true), null);
});
test("no message has a hole in it", () => {
  const rows = [rajwal, { plan: "pro", plan_expires_at: at(2) }, { plan: "pro", plan_expires_at: at(5), saas_tier: "growth", saas_expires_at: at(-2) }, { package: "custom", package_until: at(9) }, { package: "site_standard", package_until: at(-4) }, { svc_google_until: at(-9) }, { svc_posters_until: at(1) }];
  for (const r of rows) for (const hi of [true, false]) { const s = P.planStatus(r, NOW); const all = P.dueReminders(s); assert.ok(all.length); for (const d of all) { const t = P.reminderText(d, s, hi, "https://x"); for (const v of Object.values(t)) { assert.ok(v.length > 3); assert.doesNotMatch(v, /undefined|null|NaN|Invalid/); } } }
});
