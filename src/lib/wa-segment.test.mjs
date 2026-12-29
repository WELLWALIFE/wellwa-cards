// Run: node --test src/lib/wa-segment.test.mjs
// Broadcast audiences (city, last purchase, udhaar) and the campaign report with its morning retry (src/lib/wa-segment.ts). Pure; no network.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const m = await jiti.import("./wa-segment.ts");

const DAY = 86400_000, NOW = Date.parse("2026-12-29T06:00:00Z");
const L = (id, phone, more = {}) => ({ id, name: `TEST ${id}`, phone, city: "", status: "new", tags: [], opted_out: false, ...more });
const leads = [
  L("a", "+919000000001", { city: "Jaipur", status: "converted" }),
  L("b", "+919000000002", { city: "jaipur ", status: "new", tags: ["wholesale"] }),
  L("c", "+919000000003", { city: "Kota", status: "contacted" }),
  L("d", "+919000000004", { opted_out: true }),
  L("e", "+919000000005", { tags: ["not-interested"] }),
  L("f", "9000000006"),   // no country code: never a target
];
const facts = { lastBuy: new Map([["9000000001", NOW - 10 * DAY], ["9000000003", NOW - 120 * DAY]]), due: new Set(["9000000002"]) };
const ids = (rows) => rows.map((r) => r.id);

test("stage and tag filters work as before; STOP, not-interested and a bad number are never in", () => {
  assert.deepEqual(ids(m.segmentLeads(leads, { all: true }, facts, NOW)), ["a", "b", "c"]);
  assert.deepEqual(ids(m.segmentLeads(leads, { stages: ["new"] }, facts, NOW)), ["b"]);
  assert.deepEqual(ids(m.segmentLeads(leads, { tags: ["wholesale"] }, facts, NOW)), ["b"]);
});
test("city ignores case and spaces, and narrows even 'all'", () => {
  assert.deepEqual(ids(m.segmentLeads(leads, { all: true, city: "JAIPUR" }, facts, NOW)), ["a", "b"]);
});
test("bought in the last 30 / 180 days, or never", () => {
  assert.deepEqual(ids(m.segmentLeads(leads, { all: true, bought: "30" }, facts, NOW)), ["a"]);
  assert.deepEqual(ids(m.segmentLeads(leads, { all: true, bought: "180" }, facts, NOW)), ["a", "c"]);
  assert.deepEqual(ids(m.segmentLeads(leads, { all: true, bought: "never" }, facts, NOW)), ["b"]);
});
test("udhaar = only the numbers that owe money; without facts nobody", () => {
  assert.deepEqual(ids(m.segmentLeads(leads, { all: true, udhaar: true }, facts, NOW)), ["b"]);
  assert.deepEqual(ids(m.segmentLeads(leads, { all: true, udhaar: true })), []);
});
test("cleanAudience drops nonsense and keeps the five filters", () => {
  assert.deepEqual(m.cleanAudience({ all: "1", stages: ["new", 7], city: "  Kota ", bought: "45", udhaar: "1" }), { all: true, stages: ["new", "7"], tags: [], city: "Kota", bought: "", udhaar: true });
  assert.equal(m.needsFacts({ city: "Kota" }), false);
  assert.equal(m.needsFacts({ bought: "90" }), true);
});
test("lastBuyMap takes the newest of bills (by phone) and CRM sales (by lead)", () => {
  const map = m.lastBuyMap(
    [{ customer_phone: "9000000001", created_at: "2026-12-01T00:00:00Z" }, { customer_phone: "+91 90000 00001", created_at: "2026-12-20T00:00:00Z" }],
    [{ lead_id: "c", sold_at: "2026-11-01T00:00:00Z" }, { lead_id: "zz", sold_at: "2026-11-01T00:00:00Z" }], leads);
  assert.equal(map.get("9000000001"), Date.parse("2026-12-20T00:00:00Z"));
  assert.equal(map.get("9000000003"), Date.parse("2026-11-01T00:00:00Z"));
  assert.equal(map.size, 2);
});

test("retryable: Meta's moment errors yes; the customer's no, the owner's stop, not-on-WhatsApp, template faults no", () => {
  for (const e of ["130429 Rate limit hit", "190 token expired", "500 ", "131000 Something went wrong"]) assert.equal(m.retryable(e), true, e);
  for (const e of ["", null, "cancelled", "customer asked for no messages", "stopped: all automatic sending is off", "interrupted (may have been sent)", "API not connected", "131026 Message undeliverable", "132001 Template does not exist", "100 Invalid parameter"]) assert.equal(m.retryable(e), false, String(e));
});
test("nextMorningIST = tomorrow 10:00 IST (04:30 UTC)", () => {
  assert.equal(m.nextMorningIST(Date.parse("2026-12-29T15:00:00Z")), "2026-12-30T04:30:00.000Z");   // 20:30 IST → next day
  assert.equal(m.nextMorningIST(Date.parse("2026-12-29T20:00:00Z")), "2026-12-31T04:30:00.000Z");   // 01:30 IST on the 30th → the 31st
});
test("campaignReport counts sent/delivered/read in steps, replies by number, and what can be retried", () => {
  const items = [
    { phone: "+919000000001", name: "A", status: "read", error: null },
    { phone: "+919000000002", name: "B", status: "delivered", error: null },
    { phone: "+919000000003", name: "C", status: "sent", error: null },
    { phone: "+919000000004", name: "D", status: "failed", error: "130429 Rate limit hit" },
    { phone: "+919000000005", name: "E", status: "failed", error: "customer asked for no messages" },
    { phone: "+919000000006", name: "F", status: "queued", error: null },
  ];
  const r = m.campaignReport(items, ["919000000001", "+919000000004", "919000000002"]);
  assert.deepEqual({ ...r, failedItems: r.failedItems.length }, { total: 6, sent: 3, delivered: 2, read: 1, failed: 2, replied: 2, retryable: 1, failedItems: 2 });
  assert.deepEqual(r.failedItems[0], { phone: "+919000000004", name: "D", error: "130429 Rate limit hit", retryable: true });
});
