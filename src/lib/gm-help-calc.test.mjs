// Run: node --test src/lib/gm-help-calc.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import * as C from "./gm-help-calc.ts";
const D = (o = {}) => ({ what: "mail", to: "a@b.co", subject: "Late parcel", body: "Dear Sir,\nThe parcel is late.", ...o });

test("who it goes to: an address for a mail, a mobile for a message, else the name only", () => {
  assert.deepEqual(C.cleanWrite({ what: "mail", to: "info@bank.co.in", points: "card is blocked" }), { what: "mail", to: "info@bank.co.in", name: "", points: "card is blocked" });
  assert.deepEqual(C.cleanWrite({ what: "mail", to: "Sharma ji", points: "send the parcel" }), { what: "mail", to: "", name: "Sharma ji", points: "send the parcel" });
  assert.equal(C.cleanWrite({ what: "message", to: "098765 43210", points: "parcel is ready" }).to, "919876543210");
  assert.equal(C.cleanWrite({ what: "letter", to: "a@b.co", points: "leave for staff" }).to, "");
  assert.equal(C.cleanWrite({ what: "mail", to: "a@b.co", points: "" }), null);
  assert.equal(C.isMail("a@b.co,c@d.co"), false); assert.equal(C.isMail("a b@c.co"), false);
});
test("the links hold every word, and a text too long for a link is copied instead", () => {
  const g = new URL(C.gmailLink(D()).href);
  assert.deepEqual([g.host, g.searchParams.get("to"), g.searchParams.get("su"), g.searchParams.get("body")], ["mail.google.com", "a@b.co", "Late parcel", "Dear Sir,\nThe parcel is late."]);
  assert.equal(C.mailtoLink(D()).href, "mailto:a@b.co?subject=Late%20parcel&body=Dear%20Sir%2C%0D%0AThe%20parcel%20is%20late.");
  assert.equal(C.waLink(D({ to: "919876543210", body: "नमस्ते" })).href, `https://wa.me/919876543210?text=${encodeURIComponent("नमस्ते")}`);
  for (const f of [C.gmailLink, C.mailtoLink, C.waLink]) { const r = f(D({ body: "क".repeat(1500) })); assert.equal(r.whole, false); assert.ok(r.href.length < 300); }
});
test("a meeting on Google Calendar, India time", () => {
  const e = C.cleanEvent({ title: "Meeting", at: "2026-12-28T10:00", minutes: 30, place: "Office", guests: ["a@b.co", "no"] });
  const u = new URL(C.calendarLink(e));
  assert.equal(u.searchParams.get("dates"), "20261228T043000Z/20261228T050000Z");
  assert.deepEqual([u.searchParams.get("text"), u.searchParams.get("location"), u.searchParams.get("add"), u.searchParams.get("ctz")], ["Meeting", "Office", "a@b.co", "Asia/Kolkata"]);
  assert.equal(C.cleanEvent({ title: "Meeting", at: "tomorrow" }).at, ""); assert.equal(C.cleanEvent({ title: "M" }), null); assert.equal(C.cleanEvent({ title: "Meeting", minutes: 0 }).minutes, 60);
});
test("the writer's answer is plain words or nothing", () => {
  const w = { what: "mail", to: "", name: "", points: "x" };
  assert.deepEqual(C.cleanDraft({ subject: " Hi ", body: "**Dear** Sir,\r\n\r\n\r\nPlease send it." }, w), { what: "mail", to: "", subject: "Hi", body: "Dear Sir,\n\nPlease send it." });
  assert.equal(C.cleanDraft({ body: "" }, w), null); assert.equal(C.cleanDraft(null, w), null);
  assert.equal(C.cleanDraft({ subject: "x", body: "*Ready*: your parcel" }, { ...w, what: "message" }).body, "*Ready*: your parcel");
});
