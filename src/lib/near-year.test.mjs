// Run: node --test src/lib/near-year.test.mjs
// "5 January" said in the last days of December, written by the AI with the old year: the next year is meant. Nothing else is touched.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const { nearYear } = await jiti.import("./near-year.ts");
const at = (iso) => Date.parse(iso + "+05:30");

test("a day more than ten months behind us is next year's day", () => {
  const now = at("2026-12-28T13:00:00");
  assert.equal(nearYear("2026-01-05", now), "2027-01-05");
  assert.equal(nearYear("2026-01-05T16:00", now), "2027-01-05T16:00");
  assert.equal(nearYear("2026-01-26T09:30:00+05:30", now), "2027-01-26T09:30:00+05:30");
  assert.equal(nearYear("2026-01-01", at("2026-12-31T23:30:00")), "2027-01-01");
  assert.equal(nearYear("2025-12-29", now), "2026-12-29", "the coming days of this year, written with last year's");
});
test("every other day stays as it was", () => {
  const now = at("2026-12-28T13:00:00");
  for (const v of ["2027-01-05", "2026-12-28", "2026-12-20", "2026-06-01", "2026-04-02", "2025-11-01", "2024-01-05", "", "tomorrow", "2026-13-40", "5 January"]) assert.equal(nearYear(v, now), v);
  // in January nothing of last month moves
  assert.equal(nearYear("2026-12-30", at("2027-01-03T10:00:00")), "2026-12-30");
  // 29 February has no such day in the next year
  assert.equal(nearYear("2028-02-29", at("2029-02-10T10:00:00")), "2028-02-29");
});

// The same through the places that take a day from the AI. The clock is the real one: a day of next week, written with last year's number.
const soon = new Date(Date.now() + 5.5 * 3600_000 + 6 * 86_400_000).toISOString().slice(0, 10), old = `${Number(soon.slice(0, 4)) - 1}${soon.slice(4)}`;
test("the AI Manager: a reminder, work, an offer, a meeting", { skip: soon.endsWith("02-29") }, async () => {
  const C = await jiti.import("./gm-tell-calc.ts");
  const text = (w) => JSON.stringify(C.cleanRouted({ kind: "do", actions: [w] }));
  assert.match(text({ do: "remind", title: "Bank", at: `${old}T10:00` }), new RegExp(`${soon}T10:00`));
  assert.match(text({ do: "work", to: "Ravi", title: "Delivery", at: `${old}T10:00` }), new RegExp(`${soon}T10:00`));
  assert.match(text({ do: "offer", text: "10% off", from: old, till: old }), new RegExp(`"from":"${soon}","till":"${soon}"`));
  assert.match(JSON.stringify(C.cleanRouted({ kind: "event", title: "Meeting", at: `${old}T11:00` })), new RegExp(`${soon}T11:00`));
});
test("a booking on WhatsApp, the owner's own list, a notice on the website", { skip: soon.endsWith("02-29") }, async () => {
  const B = await jiti.import("./bookings.ts"), P = await jiti.import("./partner-calc.ts"), E = await jiti.import("./card-edits.ts");
  assert.equal(B.istInstant(`${old}T16:00`)?.toISOString(), new Date(`${soon}T16:00:00+05:30`).toISOString(), "was dropped without a word");
  assert.equal(B.istInstant("2020-01-01T10:00"), null);
  const { row } = P.selfFields({ title: "Bank", due: `${old}T10:00` }, Date.now(), true);
  assert.equal(row.due_at, new Date(`${soon}T10:00:00+05:30`).toISOString());
  assert.equal(E.cleanOps([{ op: "set_notice", text: "Admission open", until: old }])[0].until, soon);
});
