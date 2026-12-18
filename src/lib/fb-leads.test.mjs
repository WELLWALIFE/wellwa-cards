// Run: node --test src/lib/fb-leads.test.mjs
// Facebook lead forms → CRM (Part 6, 18 Dec 2026): the pure part — the switch, the webhook signature and handshake token, the
// webhook payload, Indian phone shapes, the name join and field_data mapping. No network: the Graph / Supabase side is not called.
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const f = await jiti.import("./fb-leads.ts");

const sign = (raw, secret) => `sha256=${crypto.createHmac("sha256", secret).update(raw).digest("hex")}`;

test("switch: OFF unless META_LEADS_ENABLED is set on", () => {
  assert.equal(f.leadsFlagOn({}), false);
  assert.equal(f.leadsFlagOn({ META_LEADS_ENABLED: "" }), false);
  assert.equal(f.leadsFlagOn({ META_LEADS_ENABLED: "0" }), false);
  assert.equal(f.leadsFlagOn({ META_LEADS_ENABLED: "no" }), false);
  assert.equal(f.leadsFlagOn({ META_LEADS_ENABLED: "1" }), true);
  assert.equal(f.leadsFlagOn({ META_LEADS_ENABLED: " true " }), true);
});

test("signature: right secret passes, anything else fails", () => {
  const raw = JSON.stringify({ object: "page", entry: [] });
  assert.equal(f.validSignature(raw, sign(raw, "s3cret"), "s3cret"), true);
  assert.equal(f.validSignature(raw, sign(raw, "s3cret").toUpperCase().replace("SHA256=", "sha256="), "s3cret"), true);
  assert.equal(f.validSignature(raw, sign(raw, "other"), "s3cret"), false);
  assert.equal(f.validSignature(raw + " ", sign(raw, "s3cret"), "s3cret"), false);
  assert.equal(f.validSignature(raw, null, "s3cret"), false);
  assert.equal(f.validSignature(raw, "", "s3cret"), false);
  assert.equal(f.validSignature(raw, "sha256=abc", "s3cret"), false);
  assert.equal(f.validSignature(raw, "sha1=" + "a".repeat(40), "s3cret"), false);
  assert.equal(f.validSignature(raw, sign(raw, ""), ""), false, "no app secret = nothing is trusted");
});

test("handshake token", () => {
  assert.equal(f.verifyTokenOk("abc", ["abc"]), true);
  assert.equal(f.verifyTokenOk("abc", [undefined, "abc"]), true);
  assert.equal(f.verifyTokenOk("abd", ["abc"]), false);
  assert.equal(f.verifyTokenOk("", [""]), false);
  assert.equal(f.verifyTokenOk("x", [undefined, ""]), false);
});

test("webhook payload: leadgen changes only, each id once", () => {
  const body = {
    object: "page",
    entry: [
      { id: "111", time: 1, changes: [
        { field: "leadgen", value: { leadgen_id: "9001", page_id: "111", form_id: "77", ad_id: "55", created_time: 1734500000 } },
        { field: "feed", value: { post_id: "x" } },
        { field: "leadgen", value: { leadgen_id: "9001", page_id: "111" } },
      ] },
      { id: "222", changes: [{ field: "leadgen", value: { leadgen_id: 9002, form_id: "78" } }] },
      { id: "333", changes: [{ field: "leadgen", value: { leadgen_id: "abc", page_id: "333" } }] },
    ],
  };
  assert.deepEqual(f.parseLeadgenWebhook(body), [
    { leadgen_id: "9001", page_id: "111", form_id: "77", ad_id: "55", created_time: 1734500000 },
    { leadgen_id: "9002", page_id: "222", form_id: "78", ad_id: "", created_time: 0 },
  ]);
  assert.deepEqual(f.parseLeadgenWebhook({ object: "whatsapp_business_account", entry: body.entry }), []);
  assert.deepEqual(f.parseLeadgenWebhook(null), []);
  assert.deepEqual(f.parseLeadgenWebhook({ object: "page", entry: "x" }), []);
});

test("phone: Indian shapes Facebook forms bring", () => {
  for (const s of ["+919876543210", "+91 98765-43210", "9876543210", "09876543210", "091 98765 43210", "0091 9876543210", "(+91) 98765 43210", "91-9876543210", " 98765 43210 "]) {
    assert.equal(f.fbPhone(s), "+919876543210", s);
  }
  // the 0 Indians type after +91 / 91
  for (const s of ["+91 098765 43210", "+91-0987654-3210", "91 09876543210", "910 9876543210"]) assert.equal(f.fbPhone(s), "+919876543210", s);
  // spaces / dashes / dots
  assert.equal(f.fbPhone("98765.43210"), "+919876543210");
  assert.equal(f.fbPhone("+91 – 98765 – 43210"), "+919876543210");
  // non-Indian numbers stay +<digits>
  assert.equal(f.fbPhone("+1 415 555 0100"), "+14155550100");
  assert.equal(f.fbPhone("+971 50 123 4567"), "+971501234567");
  assert.equal(f.fbPhone("+61 412 345 678"), "+61412345678");
  assert.equal(f.fbPhone("+44 7700 900123"), "+447700900123");
  assert.equal(f.fbPhone("12345"), "");
  assert.equal(f.fbPhone(""), "");
  assert.equal(f.fbPhone(null), "");
  assert.equal(f.fbPhone("1".repeat(17)), "");
});

test("name join", () => {
  assert.equal(f.joinName("Ravi", "Kumar"), "Ravi Kumar");
  assert.equal(f.joinName("Ravi Kumar", "Kumar"), "Ravi Kumar");
  assert.equal(f.joinName("", "Kumar"), "Kumar");
  assert.equal(f.joinName("  Ravi ", ""), "Ravi");
});

test("field_data: standard questions, custom ones as lines", () => {
  const m = f.mapFieldData([
    { name: "full_name", values: ["Ravi  Kumar"] },
    { name: "phone_number", values: ["+91 98765-43210"] },
    { name: "email", values: ["ravi@example.com"] },
    { name: "city", values: ["Rewari"] },
    { name: "what_is_your_budget?", values: ["5-10 lakh"] },
    { name: "which_service_do_you_need", values: ["Loan", "Insurance"] },
    { name: "empty_one", values: [""] },
  ]);
  assert.deepEqual(m, { name: "Ravi Kumar", phone: "+919876543210", email: "ravi@example.com", city: "Rewari", lines: ["What is your budget?: 5-10 lakh", "Which service do you need: Loan, Insurance"] });
  assert.equal(f.leadMessage(m, { ad_name: "Diwali offer" }), "Email: ravi@example.com\nWhat is your budget?: 5-10 lakh\nWhich service do you need: Loan, Insurance\nForm: Diwali offer");
});

test("field_data: first + last name, custom phone question, state as city, no phone", () => {
  const a = f.mapFieldData([{ name: "first_name", values: ["Sita"] }, { name: "last_name", values: ["Devi"] }, { name: "whatsapp_number", values: ["098765 43210"] }, { name: "state", values: ["Haryana"] }]);
  assert.equal(a.name, "Sita Devi");
  assert.equal(a.phone, "+919876543210");
  assert.equal(a.city, "Haryana");
  const b = f.mapFieldData([{ name: "full_name", values: ["No Phone"] }, { name: "email", values: ["x@y.in"] }, { name: "phone_number", values: ["call me"] }]);
  assert.equal(b.phone, "");
  assert.equal(b.email, "x@y.in");
  assert.deepEqual(b.lines, ["Phone number: call me"]);
  assert.deepEqual(f.mapFieldData(undefined), { name: "", phone: "", email: "", city: "", lines: [] });
  assert.equal(f.leadMessage({ name: "", phone: "", email: "", city: "", lines: [] }), "");
});

test("reconnect errors", () => {
  assert.equal(f.needsReconnect("Error validating access token: Session has expired"), true);
  assert.equal(f.needsReconnect("(#200) Requires leads_retrieval permission"), true);
  assert.equal(f.needsReconnect("Graph 500"), false);
});
