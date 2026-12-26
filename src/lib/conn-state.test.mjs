// Run: node --test src/lib/conn-state.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const { connStates } = await createJiti(import.meta.url).import("./conn-state.ts");
const acc = (provider, o = {}) => ({ provider, status: "ok", is_active: true, auto_post: false, ...o });
const base = { accounts: [acc("facebook"), acc("instagram")], google: { connected: true, status: "ok" }, wa: { linked: true }, read: { social: true, google: true } };
const of = (o) => connStates({ ...base, ...o }).map((x) => x.state).join(" ");
test("all four work", () => assert.equal(of({}), "on on on on"));
test("nothing linked yet", () => assert.equal(of({ accounts: [], google: { connected: false, status: "none" }, wa: { linked: false } }), "off off off off"));
test("an expired login asks to connect again", () => assert.equal(of({ accounts: [acc("facebook", { status: "expired" }), acc("instagram")], google: { connected: true, status: "reconnect" } }), "on fix on fix"));
test("WhatsApp: fell off, unreadable, official API, no answer", () => {
  assert.match(of({ wa: { linked: false }, accounts: [acc("whatsapp", { auto_post: true })] }), /^fix/);
  assert.match(of({ wa: { linked: true, broken: true } }), /^fix/);
  assert.match(of({ wa: { linked: false, api: true } }), /^on/);
  assert.match(of({ wa: { linked: false, down: true } }), /^unknown/);
  assert.match(of({ wa: null }), /^unknown/);
});
test("an answer that did not come is never 'not connected'", () => assert.equal(of({ accounts: [], read: { social: false, google: false }, google: { connected: false, status: "none" } }), "on unknown unknown unknown"));
