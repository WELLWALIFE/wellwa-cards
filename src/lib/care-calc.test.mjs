// Run: node --test src/lib/care-calc.test.mjs
// Whose job a customer's alert is: a complaint and "talk to a person" are customer care's; an order or a buyer is not.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const C = await jiti.import("./care-calc.ts");

test("what the alert is about", () => {
  for (const a of ["COMPLAINT - machine leaking since two days", "Customer complains that the filter is late", "ग्राहक की शिकायत: पानी लीक", "Gave 2/5 after your work — not happy. Please talk to them.", "wants a refund", "machine kharab hai", "shikayat hai"]) assert.equal(C.alertKind(a), "complaint", a);
  for (const a of ['Customer chose "Talk to us" — wants to talk to you.', 'Customer chose "Insaan se baat" in the menu — wants to talk to you.', "Customer asked for an urgent call", "wants to talk to a person"]) assert.equal(C.alertKind(a), "human", a);
  assert.equal(C.alertKind("anything at all", "human"), "human");                 // the menu's own choice
  for (const a of ["Order: 2 x Ionizer, total 40000", "Booking: demo tomorrow 4 pm", "Wants to buy the K8 today", "Form filled: Enquiry", "Asked for a home demo in Gurgaon", ""]) assert.equal(C.alertKind(a), "other", a);
  assert.equal(C.alertKind("COMPLAINT - wants to talk to you", "human"), "complaint");   // a complaint stays a complaint
  assert.equal(C.alertKind(null), "other");
});

test("the complaint's line and the message to customer care", () => {
  assert.equal(C.complaintTitle("COMPLAINT - machine   leaking"), "machine leaking");
  assert.equal(C.complaintTitle("AI alert: COMPLAINT: no service visit"), "no service visit");
  assert.equal(C.complaintTitle("complaint"), "Customer complaint on WhatsApp");
  assert.equal(C.complaintTitle("x".repeat(400)).length, 200);
  let t = C.careText("complaint", { name: "Ramesh", phone: "+91 97284 11011", alert: "COMPLAINT - leaking", inbound: "paani leak ho raha hai" });
  assert.match(t, /ग्राहक की शिकायत/); assert.match(t, /Ramesh \(\+919728411011\)/); assert.match(t, /📌 leaking/); assert.match(t, /wa\.me\/919728411011/); assert.match(t, /paani leak/);
  t = C.careText("complaint", { alert: "COMPLAINT - again", phone: "" }, true);
  assert.match(t, /फिर लिख रहे हैं/); assert.match(t, /👤 ग्राहक\n/); assert.doesNotMatch(t, /wa\.me/);
  t = C.careText("human", { name: "Asha", phone: "919000000001", alert: 'Customer chose "Talk to us" — wants to talk to you.' });
  assert.match(t, /बात करना चाहते हैं/); assert.match(t, /Talk to us/);
  assert.equal(C.last10("+91 97284-11011"), "9728411011"); assert.equal(C.last10("12345"), "");
});

test("what is done: the owner keeps it unless everything is in place; one message per customer per half hour", () => {
  const base = { kind: "complaint", on: true, managerOn: true, people: 1, openComplaint: false, toldMsAgo: null };
  assert.equal(C.carePlan(base), "new");
  assert.equal(C.carePlan({ ...base, openComplaint: true }), "again");
  assert.equal(C.carePlan({ ...base, kind: "human" }), "human");
  assert.equal(C.carePlan({ ...base, kind: "human", openComplaint: true }), "human");
  for (const off of [{ on: false }, { managerOn: false }, { people: 0 }, { kind: "other" }]) assert.equal(C.carePlan({ ...base, ...off }), "owner", JSON.stringify(off));
  assert.equal(C.carePlan({ ...base, toldMsAgo: 29 * 60_000 }), "quiet");
  assert.equal(C.carePlan({ ...base, toldMsAgo: 31 * 60_000 }), "new");
  assert.equal(C.carePlan({ ...base, on: false, toldMsAgo: 1000 }), "owner");      // switched off in between: back to the owner at once
});
