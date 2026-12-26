// Run: node --test bridge/answer-mode.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { modeOf, configFor, isMode, waitMinutes, splitMarks, asksForPerson, handOver, noteWaiting, dueWaiting, stopAllIn, leadSaysStop, autoStop } from "./answer-mode.mjs";

test("an account that never chose: the old switch alone decides", () => {
  assert.equal(modeOf({ enabled: true }), "ai");
  assert.equal(modeOf({ enabled: false }), "me");
  assert.equal(modeOf({}), "me");
  assert.equal(modeOf(null), "me");
});

test("the old switch wins over a stored choice", () => {
  assert.equal(modeOf({ enabled: false, answerMode: "ai" }), "me");
  assert.equal(modeOf({ enabled: false, answerMode: "ai_then_me" }), "me");
  assert.equal(modeOf({ enabled: true, answerMode: "me" }), "ai");            // switched on again with the old switch
  assert.equal(modeOf({ enabled: true, answerMode: "ai_then_me" }), "ai_then_me");
  assert.equal(modeOf({ enabled: true, answerMode: "rubbish" }), "ai");
  assert.equal(modeOf({ enabled: "true", answerMode: "ai" }), "me");          // only a real true is on
});

test("a choice writes the switch; only ai / ai_then_me set it on", () => {
  assert.deepEqual(configFor("me"), { enabled: false, answerMode: "me" });
  assert.deepEqual(configFor("ai"), { enabled: true, answerMode: "ai" });
  assert.deepEqual(configFor("ai_then_me"), { enabled: true, answerMode: "ai_then_me" });
  for (const bad of [undefined, null, "", "AI", "on", true, 1, {}]) assert.equal(configFor(bad), null);
  for (const m of ["ai", "me", "ai_then_me"]) { assert.ok(isMode(m)); assert.equal(modeOf(configFor(m)), m); }
});

test("nobody answered: off unless one of the three choices", () => {
  for (const v of [undefined, null, 0, "", "off", 10, 45, -30, true, "abc"]) assert.equal(waitMinutes(v), 0);
  assert.equal(waitMinutes(15), 15); assert.equal(waitMinutes("30"), 30); assert.equal(waitMinutes(60), 60);
});

test("marks are taken out of the answer", () => {
  assert.deepEqual(splitMarks("जी, मैं टीम से पूछकर बताता हूँ 🙏\n[[UNKNOWN: delivery charge to Jaipur]]"), { text: "जी, मैं टीम से पूछकर बताता हूँ 🙏", human: false, unknown: "delivery charge to Jaipur" });
  assert.deepEqual(splitMarks("Ravi ji aapse baat karenge.\n[[HUMAN]]"), { text: "Ravi ji aapse baat karenge.", human: true, unknown: null });
  assert.deepEqual(splitMarks("ok [[ human ]] [[UNKNOWN]]"), { text: "ok", human: true, unknown: "a question" });
  assert.deepEqual(splitMarks("plain answer"), { text: "plain answer", human: false, unknown: null });
  assert.deepEqual(splitMarks(null), { text: "", human: false, unknown: null });
  // another marker of the worker is left alone
  assert.equal(splitMarks("ठीक है\n[[UNKNOWN: x]]\n[[ALERT: wants a call]]").text, "ठीक है\n[[ALERT: wants a call]]");
  assert.equal(splitMarks("line\n[MEDIA] https://a.b/c.jpg\n[[HUMAN]]").text, "line\n[MEDIA] https://a.b/c.jpg");
});

test("asks for a person: clear words only", () => {
  for (const yes of ["I want to talk to a human", "can I speak with someone?", "connect me to the owner please", "talk to a real person", "need a human", "are you a bot? not a bot please",
    "kisi se baat karni hai", "mujhe owner se baat karni hai", "insaan se baat karwao", "malik se baat karao", "kisi aadmi se baat karni h", "sir se baat karni hai",
    "किसी से बात करनी है", "मुझे मालिक से बात करनी है", "इंसान से बात कराओ", "bot se nahi baat karni"])
    assert.equal(asksForPerson(yes), true, yes);
  for (const no of ["", "price kya hai", "delivery kab hogi", "what is the price for a person", "2 person ka table chahiye", "owner kaun hai", "baat ho gayi thi kal", "thanks", "team size kya hai",
    "kisi ko gift dena hai", "talk later", "send someone to fix my AC", "सर नमस्ते", "मुझे 2 लोगों के लिए चाहिए"])
    assert.equal(asksForPerson(no), false, no);
});

test("hand-over only in ai_then_me", () => {
  assert.equal(handOver({ mode: "ai", human: true, unknown: "x", asked: true }), null);
  assert.equal(handOver({ mode: "me", human: true }), null);
  assert.equal(handOver({ mode: undefined, asked: true }), null);
  assert.equal(handOver({ mode: "ai_then_me" }), null);
  assert.equal(handOver({ mode: "ai_then_me", human: true }), "human");
  assert.equal(handOver({ mode: "ai_then_me", asked: true }), "human");
  assert.equal(handOver({ mode: "ai_then_me", unknown: "delivery charge" }), "unknown");
  assert.equal(handOver({ mode: "ai_then_me", unknown: "x", asked: true }), "human");
});

test("waiting: one spell, one alert", () => {
  const MIN = 60_000, t0 = 1_000_000_000;
  const w = new Map();
  w.set("a", noteWaiting(undefined, { now: t0, name: "Ravi", text: "price?" }));
  assert.deepEqual(dueWaiting(w, t0 + 29 * MIN, 30), []);
  // a second message does not move the start of the spell
  w.set("a", noteWaiting(w.get("a"), { now: t0 + 20 * MIN, text: "hello??" }));
  assert.equal(w.get("a").since, t0); assert.equal(w.get("a").name, "Ravi"); assert.equal(w.get("a").text, "hello??");
  assert.deepEqual(dueWaiting(w, t0 + 30 * MIN, 30), ["a"]);
  assert.deepEqual(dueWaiting(w, t0 + 30 * MIN, 60), []);
  assert.deepEqual(dueWaiting(w, t0 + 16 * MIN, 15), ["a"]);
  // off (the default) and anything odd: never
  for (const off of [0, undefined, null, "off", 45]) assert.deepEqual(dueWaiting(w, t0 + 600 * MIN, off), []);
  // said once: not again, also after more messages
  w.get("a").alerted = true;
  w.set("a", noteWaiting(w.get("a"), { now: t0 + 40 * MIN, text: "?" }));
  assert.deepEqual(dueWaiting(w, t0 + 300 * MIN, 30), []);
  // a person answered (the worker deletes the entry): the next message opens a new spell
  w.delete("a");
  w.set("a", noteWaiting(w.get("a"), { now: t0 + 400 * MIN, text: "one more" }));
  assert.equal(w.get("a").alerted, false);
  assert.deepEqual(dueWaiting(w, t0 + 431 * MIN, 30), ["a"]);
  assert.deepEqual(dueWaiting([["b", noteWaiting(null, { now: t0 })]], t0 + 15 * MIN, 15), ["b"]);
});

test("stop: the big switch and the customer's own stop", () => {
  for (const off of [null, undefined, {}, { stopAll: false }, { stopAll: "true" }, { stopAll: 1 }, "x", []]) assert.equal(stopAllIn(off), false);
  assert.equal(stopAllIn({ stopAll: true, blocked: [] }), true);
  assert.equal(leadSaysStop([]), false);
  assert.equal(leadSaysStop(null), false);
  assert.equal(leadSaysStop([{ opted_out: false, tags: ["vip", "ai-off"] }]), false);   // "I answer myself" is not a stop for wishes
  assert.equal(leadSaysStop([{ opted_out: true, tags: [] }]), true);
  assert.equal(leadSaysStop([{ opted_out: null, tags: null }, { tags: ["not-interested"] }]), true);
  assert.equal(autoStop({ stopAll: true, rows: [] }), "all");
  assert.equal(autoStop({ stopAll: false, rows: [{ opted_out: true }] }), "customer");
  assert.equal(autoStop({ stopAll: false, rows: [{ opted_out: false, tags: [] }] }), null);
  assert.equal(autoStop({}), null);
});

test("the worker's code: nothing but POST /config writes the switch, and the new settings have no default", () => {
  const src = readFileSync(new URL("./index.mjs", import.meta.url), "utf8");
  assert.equal(/config\.enabled\s*=[^=]/.test(src), false, "config.enabled is assigned somewhere");
  const defaults = src.slice(src.indexOf("const defaultConfig = {"), src.indexOf("/* Invisible signature"));
  assert.ok(defaults.length > 200);
  assert.equal(/answerMode|nobodyAnswered|stopAll/.test(defaults), false, "a new setting got a default: unset must stay as before");
  // the marks never reach a customer: they are taken out where the AI's answer is made
  assert.ok(src.includes("const marks = splitMarks(out);"));
  // an automatic Status post is refused only when it says it is automatic
  assert.ok(src.includes("auto === true && (await stopAllOn())"));
});
