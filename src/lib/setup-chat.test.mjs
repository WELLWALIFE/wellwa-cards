// Run: node --test src/lib/setup-chat.test.mjs
// Setting up by talking: what is kept from an answer, what is asked next, and that the kind of business is the owner's pick.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const C = await jiti.import("./setup-chat.ts");

test("facts: only known keys, within length; a year for since; merging keeps what was known", () => {
  assert.deepEqual(C.cleanFacts({ business: "  Asha   Store ", trade: "x".repeat(90), city: "Jaipur", phone: "9", since: "since 2012 ", hours: "" }), { business: "Asha Store", trade: "x".repeat(40), city: "Jaipur", since: "2012" });
  for (const y of ["1890", "next year", "2999", ""]) assert.equal(C.cleanFacts({ since: y }).since, undefined, y);
  assert.deepEqual(C.cleanFacts(null), {}); assert.deepEqual(C.cleanFacts([1]), {});
  assert.deepEqual(C.mergeFacts({ business: "A", city: "Jaipur" }, { city: "Delhi", about: "fresh daily" }), { business: "A", city: "Delhi", about: "fresh daily" });
  assert.deepEqual(C.mergeFacts({ business: "A" }, { business: "" }), { business: "A" });       // an empty answer does not wipe
});

test("what is asked next, in order; the chat never stops when the AI is silent", () => {
  assert.deepEqual(C.missingOf({}), ["business", "trade", "city"]);
  assert.match(C.nextQuestion({}, false), /called\?/);
  assert.match(C.nextQuestion({ business: "A" }, false), /do or sell/);
  assert.match(C.nextQuestion({ business: "A", trade: "sweets" }, true), /किस शहर/);
  assert.match(C.nextQuestion({ business: "A", trade: "sweets", city: "J" }, false), /understand it right/);
  assert.match(C.hello("Ravi", {}, false), /^Hello Ravi! I am your AI Manager/);
  assert.match(C.hello("", { business: "A" }, true), /^नमस्ते! .*क्या काम करते हैं/);
  assert.deepEqual(C.readCollected("not json"), { facts: {}, reply: "" });
  assert.deepEqual(C.readCollected('```json\n{"facts":{"city":"Pune","x":1},"reply":" ok  then "}\n```'), { facts: { city: "Pune" }, reply: "ok then" });
  const sys = C.collectSystem({ business: "A" }, "Ravi", true);
  assert.match(sys, /STILL MISSING: trade, city/); assert.match(sys, /Never ask for a phone number/); assert.match(sys, /Devanagari/);
});

test("the kind of business: an exact name is offered first and picked; otherwise nothing is picked; Other is always there", async () => {
  const all = (await jiti.import("./poster-categories.ts")).CATEGORIES;
  const one = all.find((c) => c.key !== "other");
  let r = C.tradeChoices(one.en.split(" / ")[0]);
  assert.equal(r.picked, one.key); assert.equal(r.choices[0].key, one.key); assert.equal(r.choices[r.choices.length - 1].key, "other");
  r = C.tradeChoices("zzqq unknown thing");
  assert.equal(r.picked, ""); assert.deepEqual(r.choices.map((c) => c.key), ["other"]);
  assert.ok(C.tradeChoices("repair").choices.length <= 5);
});

test("what is written on the account: the chat's facts over what is there; an unknown kind is Other", () => {
  const b = C.businessOf({ website: "https://x.test", role: "professional", gstin: "G", about: "old" }, { business: "Asha Store", trade: "Sweets and namkeen", city: "Jaipur" }, "nope");
  assert.deepEqual(b, { website: "https://x.test", role: "professional", gstin: "G", about: "old", name: "Asha Store", reach: "local", category: "other", trade: "Sweets and namkeen", city: "Jaipur" });
  assert.equal(C.businessOf({}, { business: "A", trade: "t", city: "c", about: "new", address: "MG Road" }, "other").about, "new");
});

test("the kind is not asked a second time when the typed trade names ONE kind clearly; otherwise it is only offered", () => {
  // Every word is a name of one kind, or a filler.
  for (const [said, key] of [["Kirana", "kirana"], ["sweets and namkeen", "sweets"], ["Sweets shop", "sweets"], ["mithai ki dukaan", "sweets"], ["मिठाई की दुकान", "sweets"], ["Saree shop", "textile"], ["Medical store", "medical"], ["AC repair", "electrician"], ["Coaching classes", "coaching"], ["mobile phones", "mobile"], ["Sweets / bakery", "sweets"], ["फर्नीचर", "furniture"]]) {
    assert.equal(C.clearCategory(said), key, said);
    const r = C.tradeChoices(said);
    assert.equal(r.sure, true, said); assert.equal(r.picked, key, said); assert.equal(r.choices[0].key, key, said);
  }
  // One stray word, two kinds, a word that is two kinds, own words: asked (owner, 5 Oct 2026: nothing guessed into a kind).
  for (const said of ["Drone repair", "dance classes", "halwai", "Mithai wala", "medical centre", "family business", "meri dukaan hai", "zzqq unknown thing", "", "phone and laptop repair"]) {
    assert.equal(C.clearCategory(said), "", said); assert.equal(C.tradeChoices(said).sure, false, said);
  }
  // Asked, but the nearest kind is offered (never picked), and "Other" is always last.
  let r = C.tradeChoices("Drone repair");
  assert.equal(r.picked, ""); assert.ok(r.choices.some((c) => c.key === "mobile")); assert.equal(r.choices.at(-1).key, "other");
  // A word that is exactly two kinds: the first is picked as before, and it is still asked.
  r = C.tradeChoices("halwai");
  assert.equal(r.picked, "sweets"); assert.equal(r.sure, false); assert.ok(r.choices.some((c) => c.key === "catering"));
  // The kind already on the account is picked when the trade names none; a clear trade wins over it.
  assert.equal(C.tradeChoices("Drone repair", "", "tailor").picked, "tailor");
  assert.equal(C.tradeChoices("Drone repair", "", "tailor").choices[0].key, "tailor");
  assert.equal(C.tradeChoices("sweets shop", "", "tailor").picked, "sweets");
  assert.equal(C.tradeChoices("Drone repair", "", "nope").picked, "");
  assert.ok(C.tradeChoices("sweets and namkeen and mithai and cake and bakery").choices.length <= 5);
});

test("each answer is kept: only what the chat knows goes over the account's business; coming back goes on from the next question", () => {
  assert.deepEqual(C.keepBusinessOf({ website: "https://x.test", category: "tailor", role: "professional", name: "Old" }, { business: " Asha  Store ", city: "Jaipur", hours: "9 to 9", since: "2012" }),
    { website: "https://x.test", category: "tailor", role: "professional", name: "Asha Store", city: "Jaipur" });
  assert.deepEqual(C.keepBusinessOf({ name: "A", city: "J" }, {}), { name: "A", city: "J" });          // an empty answer wipes nothing
  assert.equal(C.keptChanged({ business: "A" }, { business: "A", hours: "9 to 9" }), false);
  assert.equal(C.keptChanged({ business: "A" }, { business: "A", city: "Pune" }), true);
  // Back in the middle: what was kept is said, then the next question; a fresh start and a finished one read as before.
  assert.match(C.hello("Ravi", { business: "Asha Store", trade: "sweets" }, false), /^Hello Ravi! I am your AI Manager\. I have kept what you told me: Asha Store, sweets\. Which city/);
  assert.match(C.hello("", { business: "Asha Store" }, true), /^नमस्ते! .*Asha Store। .*क्या काम करते हैं/);
  assert.match(C.hello("Ravi", {}, false), /I will ask two or three things/);
  assert.match(C.hello("Ravi", { business: "A", trade: "t", city: "c" }, false), /I will ask two or three things.*understand it right/);
});
