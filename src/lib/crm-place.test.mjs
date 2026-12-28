import { test } from "node:test";
import assert from "node:assert/strict";
import { crmPlace, crmHref, openTab, daysLate, opensOn, orderHref, SECTIONS } from "./crm-place.ts";
const at = (q) => crmPlace(new URLSearchParams(q));
const none = { first: 0, due: 0, unread: 0, fresh: 0, callbacks: 0, bookings: 0, cold: 0 };

test("the address says the part, the customer and the tag", () => {
  assert.deepEqual(at(""), { section: "today", lead: null, tag: "", tab: null });
  assert.equal(at("s=reports").section, "reports");
  assert.equal(at("s=nonsense").section, "today");
  assert.deepEqual(at("tag=order"), { section: "customers", lead: null, tag: "order", tab: null });
  assert.equal(at("tag=order&s=today").section, "today");
  assert.equal(at("lead=3f1c-9").lead, "3f1c-9");
  assert.equal(at("lead=<script>").lead, null);
  assert.equal(at("tag=a b").tag, "");
  assert.equal(at("s=today&t=unread").tab, "unread");
  assert.equal(at("s=today&t=junk").tab, null);
});
test("an address made here is read back the same", () => {
  for (const s of SECTIONS) { const p = at(crmHref(s, { lead: "ab-1" }).split("?")[1]); assert.equal(p.section, s); assert.equal(p.lead, "ab-1"); }
  const p = at(crmHref("customers", { tag: "temp:hot" }).split("?")[1]); assert.equal(p.tag, "temp:hot");
  assert.equal(crmHref("today", { tag: "order" }), "/poster/crm?s=today");
  const t = at(crmHref("today", { tab: "due", lead: "ab-1" }).split("?")[1]); assert.equal(t.tab, "due"); assert.equal(t.lead, "ab-1");
  assert.equal(crmHref("customers", { tab: "due" }), "/poster/crm?s=customers");
});
test("a paid order's notification opens that customer on their Activity, with the list of orders behind", () => {
  const q = orderHref("3f1c-9").split("?")[1]; assert.deepEqual(at(q), { section: "customers", lead: "3f1c-9", tag: "order", tab: null }); assert.equal(opensOn(new URLSearchParams(q)), "activity");
  assert.equal(orderHref(null), "/poster/crm?tag=order");
  for (const other of ["", "lead=3f1c-9", "v=junk", crmHref("customers", { lead: "ab-1", tag: "order" }).split("?")[1]]) assert.equal(opensOn(new URLSearchParams(other)), "chat");
});
test("Today opens on people to call first, chats after", () => {
  assert.equal(openTab(none, null), "first");
  assert.equal(openTab({ ...none, unread: 9 }, null), "unread");
  assert.equal(openTab({ ...none, unread: 9, due: 1 }, null), "due");
  assert.equal(openTab({ ...none, first: 2, unread: 9 }, null), "first");
  assert.equal(openTab({ ...none, first: 2 }, "cold"), "cold");
});
test("days late: whole days only, never below zero", () => {
  const now = Date.parse("2026-12-27T10:00:00Z");
  assert.equal(daysLate("2026-12-27T09:00:00Z", now), 0);
  assert.equal(daysLate("2026-12-28T09:00:00Z", now), 0);
  assert.equal(daysLate("2026-12-20T09:00:00Z", now), 7);
  assert.equal(daysLate("junk", now), 0);
});
