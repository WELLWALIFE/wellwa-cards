// Run: node --test src/lib/wa-api-calc.test.mjs
// The official WhatsApp API, pure part: Meta's connect window (versions 5 and 4), who wrote when the number is hidden, news about the
// account, when a number must be registered, which line answers. The shapes are Meta's own examples (26 Dec 2026).
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const c = await jiti.import("./wa-api-calc.ts");

test("connect window: version 5, a number that stays on the phone", () => {
  const v5 = { type: "WA_EMBEDDED_SIGNUP", event: "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING", data: { phone_number_id: "106540352242922", is_on_biz_app: true, messaging_account_ids: ["102290129340398"], primary_waac_ids: [], business_id: "2729063490586005" } };
  assert.deepEqual(c.readSignup(JSON.stringify(v5)), { event: "finish", phoneId: "106540352242922", wabaId: "102290129340398", onPhone: true });
  assert.deepEqual(c.readSignup(v5), { event: "finish", phoneId: "106540352242922", wabaId: "102290129340398", onPhone: true });
  assert.equal(c.readSignup({ ...v5, event: "FINISH", data: { ...v5.data, is_on_biz_app: false } }).onPhone, false);
});
test("connect window: version 4, and a finish without the number", () => {
  assert.deepEqual(c.readSignup({ type: "WA_EMBEDDED_SIGNUP", event: "FINISH", data: { phone_number_id: "106540352242922", waba_id: "524126980791429" } }), { event: "finish", phoneId: "106540352242922", wabaId: "524126980791429", onPhone: false });
  assert.deepEqual(c.readSignup({ type: "WA_EMBEDDED_SIGNUP", event: "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING", data: { waba_id: "524126980791429" } }), { event: "finish", phoneId: "", wabaId: "524126980791429", onPhone: true });
});
test("connect window: closed, an error, and things that are not from it", () => {
  assert.deepEqual(c.readSignup({ type: "WA_EMBEDDED_SIGNUP", event: "CANCEL", data: { current_step: "PHONE_NUMBER_SETUP" } }), { event: "cancel", step: "PHONE_NUMBER_SETUP" });
  const e = c.readSignup({ type: "WA_EMBEDDED_SIGNUP", event: "ERROR", data: { error_message: "Number not eligible", error_code: "3441069", session_id: "x" } });
  assert.equal(e.event, "error"); assert.match(c.signupErrorText(e.code, e.text), /WhatsApp Business app first/);
  assert.match(c.signupErrorText("", "Something odd"), /Something odd/); assert.match(c.signupErrorText("", ""), /try again/);
  for (const x of [null, "", "cb=f1&domain=shubhora.com", { type: "other" }, 5, "{", { type: "WA_EMBEDDED_SIGNUP", event: "SOMETHING" }]) assert.equal(c.readSignup(x), null);
  assert.equal(c.readSignup({ type: "WA_EMBEDDED_SIGNUP", event: "FINISH", data: { phone_number_id: "1; drop", waba_id: "../me" } }).phoneId, "");
});

test("who wrote: a number, a hidden number, nobody", () => {
  assert.deepEqual(c.whoWrote({ from: "919876543210" }, [{ wa_id: "919876543210", profile: { name: "Asha" } }]), { who: "+919876543210", name: "Asha" });
  assert.deepEqual(c.whoWrote({ from_user_id: "IN.13491208655302741918" }, [{ user_id: "IN.13491208655302741918", profile: { name: "Ravi", username: "ravi.k" } }]), { who: "IN.13491208655302741918", name: "Ravi" });
  assert.equal(c.whoWrote({ from_user_id: "IN.13491208655302741918" }, [{ wa_id: "919876543210", user_id: "IN.13491208655302741918" }]).who, "+919876543210", "the number is used when the contact part has it");
  assert.deepEqual(c.whoWrote({}, []), { who: "", name: "" });
  assert.equal(c.whoGot({ to: "919876543210" }).who, "+919876543210"); assert.equal(c.whoGot({ to_user_id: "IN.ENT.11815799212886844830" }).who, "IN.ENT.11815799212886844830");
});
test("receiver: a number goes as `to`, an id as `recipient`", () => {
  assert.deepEqual(c.receiver("+91 98765-43210"), { to: "919876543210" });
  assert.deepEqual(c.receiver("IN.13491208655302741918"), { recipient: "IN.13491208655302741918" });
  for (const x of ["+919876543210", "919876543210@lid", "in.123456", "IN", "", null]) assert.equal(c.isBsuid(x), false);
});
test("a shared number counts only when they tapped our button", () => {
  const m = (origin) => ({ type: "contacts", contacts: [{ origin, phones: [{ phone: "+91 98765 43210", wa_id: "919876543210" }] }] });
  assert.equal(c.sharedNumber(m("contact_request")), "+919876543210"); assert.equal(c.sharedNumber(m("other")), ""); assert.equal(c.sharedNumber({ type: "text" }), ""); assert.equal(c.sharedNumber({ type: "contacts" }), "");
});

test("registering: only a number that is not on yet, never one from the phone app", () => {
  assert.equal(c.needsRegister({ platform_type: "CLOUD_API", status: "CONNECTED" }), false); assert.equal(c.needsRegister({ platform_type: "CLOUD_API", status: "PENDING" }), true);
  assert.equal(c.needsRegister({ platform_type: "NOT_APPLICABLE" }), true); assert.equal(c.needsRegister({ is_on_biz_app: true, platform_type: "NOT_APPLICABLE" }), false); assert.equal(c.needsRegister({}), true);
});
test("an Indian number billed in another currency than rupees is told so, nobody else is", () => {
  assert.match(c.rupeeNote("USD", "+91 74109 95599"), /^Billing currency at Meta: USD\. Choose INR/); assert.match(c.rupeeNote("usd", "917410995599"), /1 January 2027/);
  for (const [cur, phone] of [["INR", "+91 74109 95599"], ["", "+91 74109 95599"], [undefined, "+91 74109 95599"], ["USD", "+971 50 123 4567"], ["USD", "+1 919 555 0100"], ["USD", ""]]) assert.equal(c.rupeeNote(cur, phone), "", `${cur} ${phone}`);
  assert.ok(c.rupeeNote("USD", "+91 74109 95599").length <= 200);
});
test("the number and the account from Meta's lists", () => {
  assert.equal(c.newestPhone([{ id: "111111111", last_onboarded_time: "2026-01-01T00:00:00+0000" }, { id: "222222222", last_onboarded_time: "2026-12-26T00:00:00+0000" }, { id: "x" }]).id, "222222222");
  assert.equal(c.newestPhone([]), null);
  assert.equal(c.wabaOfToken({ granular_scopes: [{ scope: "whatsapp_business_messaging", target_ids: ["333333333"] }, { scope: "whatsapp_business_management", target_ids: ["102289599326934", "101569239400667"] }] }), "102289599326934");
  assert.equal(c.wabaOfToken(undefined), "");
  assert.equal(c.limitOf({ whatsapp_business_manager_messaging_limit: "TIER_250" }), "TIER_250"); assert.equal(c.limitOf({}), "");
});

test("news about the account", () => {
  for (const event of ["PARTNER_REMOVED", "PARTNER_APP_UNINSTALLED", "ACCOUNT_OFFBOARDED", "ACCOUNT_DELETED"]) { const n = c.accountNews({ event }); assert.equal(n.do, "off"); assert.ok(n.text.startsWith(c.OFF_MARK)); }
  assert.match(c.accountNews({ event: "PARTNER_REMOVED", disconnection_info: { reason: "PRIMARY_INACTIVITY" } }).text, /14 days/);
  assert.equal(c.accountNews({ event: "ACCOUNT_RECONNECTED" }).do, "on");
  assert.equal(c.accountNews({ event: "DISABLED_UPDATE", ban_info: { waba_ban_state: "DISABLE" } }).do, "off"); assert.equal(c.accountNews({ event: "DISABLED_UPDATE", ban_info: { waba_ban_state: "REINSTATE" } }).do, "on"); assert.equal(c.accountNews({ event: "DISABLED_UPDATE", ban_info: { waba_ban_state: "SCHEDULE_FOR_DISABLE" } }).do, "tell");
  assert.equal(c.accountNews({ event: "ACCOUNT_VIOLATION", violation_info: { violation_type: "SPAM" } }).do, "tell");
  for (const event of ["PARTNER_ADDED", "PARTNER_APP_INSTALLED", "VOLUME_BASED_PRICING_TIER_UPDATE", "SOMETHING_NEW", undefined]) assert.equal(c.accountNews({ event }).do, "none");
  assert.equal(c.accountNews(undefined).do, "none");
});

test("which line answers", () => {
  assert.equal(c.wayOf({ cloud: false, qr: true, last: "cloud" }), "qr"); assert.equal(c.wayOf({ cloud: true, qr: false, last: "" }), "cloud"); assert.equal(c.wayOf({ cloud: true, qr: false, last: "qr" }), "cloud");
  assert.equal(c.wayOf({ cloud: true, qr: true, last: "cloud" }), "cloud"); assert.equal(c.wayOf({ cloud: true, qr: true, last: "qr" }), "qr"); assert.equal(c.wayOf({ cloud: true, qr: true, last: "" }), "qr");
  assert.equal(c.sameNumber("917410995599", "+91 74109 95599"), true); assert.equal(c.sameNumber("917410995599", "+91 97284 11011"), false); assert.equal(c.sameNumber("", ""), false);
});

test("who answers on the API number: off = the people; on = the AI, or AI first when that was chosen", () => {
  assert.equal(c.apiModeOf(false, undefined), "me");
  assert.equal(c.apiModeOf(false, "ai_then_me"), "me");          // the old checkbox switched off wins
  assert.equal(c.apiModeOf(true, undefined), "ai");              // never chosen: exactly as before
  assert.equal(c.apiModeOf(true, "ai_then_me"), "ai_then_me");
  for (const odd of ["me", "ai", "", null, 1, {}]) assert.equal(c.apiModeOf(true, odd), "ai");
});
