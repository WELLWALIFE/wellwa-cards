// node --test bridge/followup-rules.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { isRefusal, isStop, isAck, followLimit, endReason, leadClosed, onInbound, STALE_MS } from "./followup-rules.mjs";

test("a clear stop is told apart from a no to the offer", () => {
  for (const t of ["stop", "STOP", "Stop please", "band karo", "बंद करो", "message mat bhejo", "मैसेज मत भेजो", "unsubscribe", "please dont message me", "mat bhejo", "मुझे परेशान मत करो",
    "sir please ye roz roz ke message band karo bahut ho gaya", "stop sending me messages"]) assert.equal(isStop(t), true, t);
  for (const t of ["nahi chahiye", "नहीं चाहिए", "not interested", "no need", "interest nahi hai", "machine band ho gayi", "मशीन बंद हो गई", "price batao", "ok", "", null,
    "kal mat bhejo, parso bhejna", "band karo kya?", "delivery nahi chahiye, khud aa jaunga", "red nahi chahiye, blue dikhao"]) assert.equal(isStop(t), false, String(t));
  // every stop is also a refusal: the worker's own follow-up ends too
  for (const t of ["stop", "band karo", "message mat bhejo", "unsubscribe"]) assert.equal(isRefusal(t), true, t);
});

const DAY = 86400_000, NOW = Date.parse("2026-12-24T10:00:00+05:30");
const o = (text) => ({ name: "Ravi", text, now: NOW, gap: DAY, at: (t) => t });

test("a no is understood in Hindi, Hinglish and English", () => {
  for (const t of ["stop", "STOP.", "Please stop", "stop it", "band karo", "Band kar do", "nahi chahiye", "nahin chahiye", "nahi chaiye", "nhi chiye", "mujhe nahi chahiye bhai",
    "नहीं चाहिए", "मुझे नहीं चाहिए।", "नही चाहिये", "मत भेजो", "मैसेज मत भेजो", "बंद करो", "बंद कर दो", "message mat karo", "msg mat bhejo", "mat bhejo", "not interested", "I am not interested",
    "interested nahi hu", "interest nahi hai", "ज़रूरत नहीं है", "jarurat nahi hai", "don't message me", "Do not send messages", "please dont disturb", "unsubscribe", "opt out", "stop sending messages",
    "nahi lena hai", "मुझे परेशान मत करो", "no need", "sir please ye roz roz ke message band karo bahut ho gaya"]) assert.equal(isRefusal(t), true, t);
});
test("ordinary customer messages are not a no", () => {
  for (const t of ["bus stop ke paas hu", "red nahi chahiye, blue dikhao", "लाल नहीं चाहिए, नीला दिखाओ", "abhi mat bhejo, kal bhejna", "non stop water milega kya", "dukan kab band karte ho", "kya aap band karo wala model rakhte ho?",
    "nahi chahiye kya?", "installation nahi hua", "paani nahi aa raha", "price batao", "ok", "machine band ho gayi", "mujhe chahiye na", "haan chahiye na bhai", "मुझे चाहिए ना", "मशीन बंद हो गई", "payment nahi hua", "I am interested", "", null, "नमस्ते", "message mila", "delivery nahi chahiye, khud aa jaunga"]) assert.equal(isRefusal(t), false, String(t));
});
test("ok / thanks is only politeness", () => {
  for (const t of ["ok", "OK.", "Thanks", "thank you 🙏", "ठीक है", "👍", "🙏🙏", "धन्यवाद", "ok sir"]) assert.equal(isAck(t), true, t);
  for (const t of ["ok?", "ok price batao", "haan bhejo", "hi", "", "12", "kitne ka hai"]) assert.equal(isAck(t), false, t);
});
test("three messages, then the end; weekly only when the owner switched it on, and four times", () => {
  assert.equal(followLimit({}), 3); assert.equal(followLimit(undefined), 3); assert.equal(followLimit({ weekly: false }), 3); assert.equal(followLimit({ weekly: true }), 7);
  const e = (step) => ({ active: true, step, nextAt: NOW });
  assert.deepEqual([0, 1, 2, 3, 9].map((s) => endReason(e(s), {}, NOW)), [null, null, null, "done", "done"]);
  assert.deepEqual([3, 6, 7].map((s) => endReason(e(s), { weekly: true }, NOW)), [null, null, "done"]);
  assert.equal(endReason(e(5), null, NOW), null, "plan not loaded: wait");
  assert.equal(endReason({ active: false, step: 9 }, {}, NOW), null);
});
test("a message more than three days late is dropped, not sent", () => {
  assert.equal(endReason({ active: true, step: 0, nextAt: NOW - STALE_MS - 1 }, null, NOW), "stale");
  assert.equal(endReason({ active: true, step: 0, nextAt: NOW - DAY }, {}, NOW), null);
});
test("sold, lost, opted out or team in the CRM ends it", () => {
  for (const r of [{ status: "won" }, { status: "converted" }, { status: "lost" }, { status: "new", opted_out: true }, { status: "new", tags: ["team"] }]) assert.equal(leadClosed([r]), true);
  assert.equal(leadClosed([{ status: "contacted", tags: ["vip"], opted_out: false }]), false); assert.equal(leadClosed(null), false); assert.equal(leadClosed([]), false);
});
test("what a customer's message does to the count", () => {
  const mid = { name: "Ravi", lastMsg: "price?", step: 2, nextAt: NOW + 3600_000, active: true, optedOut: false, updatedAt: 1 };
  const ok = onInbound(mid, o("ok"));
  assert.equal(ok.step, 2); assert.equal(ok.lastMsg, "price?"); assert.equal(ok.nextAt, NOW + DAY);
  const done = { ...mid, step: 3, active: false };
  assert.equal(onInbound(done, o("thanks")).active, false, "a finished line stays finished");
  const fresh = onInbound(done, o("price batao")); assert.equal(fresh.step, 0); assert.equal(fresh.active, true);
  assert.equal(onInbound(undefined, o("hi")).active, true);
  const no = onInbound(mid, o("नहीं चाहिए")); assert.equal(no.optedOut, true); assert.equal(no.active, false);
  assert.equal(onInbound(no, o("price batao")).optedOut, true, "for good");
});
