// Run: node --test src/lib/customer-confirm.test.mjs
// The customer's confirmation: off unless CUSTOMER_CONFIRM=1, only to a real Indian mobile the customer typed, only the form's facts.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const C = await jiti.import("./customer-confirm.ts");

test("the switch is off by default", () => {
  assert.equal(C.customerConfirmOn({}), false);
  assert.equal(C.customerConfirmOn({ CUSTOMER_CONFIRM: "true" }), false);
  assert.equal(C.customerConfirmOn({ CUSTOMER_CONFIRM: "1" }), true);
});

test("only a mobile number the customer typed", () => {
  assert.equal(C.customerMobile("98765 43210"), "919876543210");
  assert.equal(C.customerMobile("+91-98765-43210"), "919876543210");
  assert.equal(C.customerMobile("09876543210"), "919876543210");
  assert.equal(C.customerMobile("0124 2345678"), "", "a landline gets nothing");
  assert.equal(C.customerMobile("12345"), "");
  assert.equal(C.customerMobile("me@example.com"), "");
  assert.equal(C.customerMobile("+1 415 555 0100"), "");
});

test("booking text: the shop, what and when, in the card's language", () => {
  const en = C.bookingConfirmText({ biz: "TEST Auto", name: "Ravi Kumar", what: "Test ride", when: "Mon 8 Dec, 11:00 am", hindi: false });
  assert.equal(en, "Hello Ravi 🙏 Thank you! *TEST Auto* got your booking: Test ride, Mon 8 Dec, 11:00 am. To change anything, just reply in this chat.");
  const hi = C.bookingConfirmText({ biz: "TEST Auto", name: "", what: "बुकिंग", when: "सोम 8 दिस, 11:00", hindi: true });
  assert.match(hi, /^नमस्ते 🙏/);
  assert.match(hi, /\*TEST Auto\* को आपकी बुकिंग मिल गई है: बुकिंग, सोम 8 दिस, 11:00।/);
});

test("enquiry text promises no time and folds a typed newline", () => {
  const t = C.enquiryConfirmText({ biz: "TEST\nShop", name: "Asha", hindi: false });
  assert.equal(t, "Hello Asha 🙏 Thank you! *TEST Shop* got your message and will reply soon.");
  assert.doesNotMatch(t, /\d/);
});
