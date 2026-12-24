import test from "node:test";
import assert from "node:assert/strict";
import { readMessage, isNews, knownPhone, sendGap, digitsOf } from "./manager-line-rules.mjs";

test("what a message says", () => {
  assert.deepEqual(readMessage({ conversation: " हो गया " }), { kind: "text", text: "हो गया" });
  assert.deepEqual(readMessage({ ephemeralMessage: { message: { extendedTextMessage: { text: "ok" } } } }), { kind: "text", text: "ok" });
  assert.deepEqual(readMessage({ imageMessage: {} }), { kind: "image", text: "[image]" });
  assert.deepEqual(readMessage({ imageMessage: { caption: "काम पूरा" } }), { kind: "image", text: "काम पूरा" });
  assert.deepEqual(readMessage({ locationMessage: { degreesLatitude: 28.4595, degreesLongitude: 77.0266 } }), { kind: "location", text: "📍 28.45950,77.02660" });
  assert.equal(readMessage({ audioMessage: { seconds: 4 } }).kind, "audio");
  assert.equal(readMessage({ reactionMessage: { text: "👍" } }), null);
  assert.equal(readMessage(undefined), null);
});
test("only a person's own new message", () => {
  const now = Date.parse("2026-12-24T10:00:00Z"), msg = { conversation: "hi" }, ts = now / 1000;
  const m = (key, at = ts - 60) => ({ key, message: msg, messageTimestamp: at });
  assert.equal(isNews(m({ remoteJid: "919728411011@s.whatsapp.net" }), now), true);
  assert.equal(isNews(m({ remoteJid: "123@lid" }), now), true);
  assert.equal(isNews(m({ remoteJid: "919728411011@s.whatsapp.net", fromMe: true }), now), false);
  assert.equal(isNews(m({ remoteJid: "120363@g.us" }), now), false);
  assert.equal(isNews(m({ remoteJid: "status@broadcast" }), now), false);
  assert.equal(isNews(m({ remoteJid: "919728411011@s.whatsapp.net" }, ts - 3 * 86400), now), false);
  assert.equal(isNews({ key: { remoteJid: "1@s.whatsapp.net" } }, now), false);
});
test("only the owner and the team are known", () => {
  const list = ["+918607447888", "+918889879846"];
  assert.equal(knownPhone("918889879846", list), "+918889879846");
  assert.equal(knownPhone("917000000000", list), null);
  assert.equal(knownPhone("", list), null);
  assert.equal(digitsOf("918889879846:12@s.whatsapp.net"), "918889879846");
});
test("a pause between two messages", () => {
  assert.equal(sendGap(0, 100_000), 0);
  assert.equal(sendGap(100_000, 100_000, 0), 2000);
  assert.equal(sendGap(100_000, 101_000, 1), 3000);
});
