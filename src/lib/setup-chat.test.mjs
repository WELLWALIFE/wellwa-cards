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

test("what is asked next: the work first, the same for everybody, and then only what fits that work", () => {
  assert.deepEqual(C.missingOf({}), ["trade", "business", "city"]);
  assert.equal(C.nextQuestion({}, false), "What do you do?");
  assert.equal(C.nextQuestion({}, true), "आप क्या करते हैं?");
  assert.equal(C.missingOf({ trade: "drone repair" })[0], "kind");
  // A leader, a singer, a student, a family: no name of a business is ever asked; what is asked never says shop or business.
  for (const category of ["political", "mla", "singer", "student", "personal", "employee", "guru"]) {
    assert.deepEqual(C.missingOf({ category }), ["city"], category);
    for (const hi of [true, false]) assert.doesNotMatch(C.nextQuestion({ category }, hi), /shop|business|दुकान|बिज़नेस/i, category);
    assert.deepEqual(C.missingOf({ category, city: "Hisar" }), [], category);
  }
  assert.match(C.nextQuestion({ category: "mla" }, true), /क्षेत्र/);
  for (const [category, word] of [["temple", /मंदिर/], ["doctor", /clinic/], ["sweets", /दुकान/], ["samaj", /संस्था/], ["restaurant", /रेस्टोरेंट/]]) assert.match(C.nextQuestion({ category }, true), word, category);
  for (const category of ["temple", "samaj", "ngo", "club", "union", "housing"]) for (const f of [{ category }, { category, business: "X" }]) assert.doesNotMatch(C.nextQuestion(f, false), /shop|business/i, category);
  // "Other": their own words are needed.
  assert.equal(C.missingOf({ category: "other" })[0], "trade");
  assert.deepEqual(C.missingOf({ category: "other", trade: "drone repair", business: "A", city: "J" }), []);
  assert.match(C.nextQuestion({ category: "sweets", business: "A", city: "J" }, false), /is it right/);
  assert.match(C.hello("Ravi Kumar", {}, false), /^Hello Ravi! I am your AI Manager\. What do you do\?$/);
  assert.match(C.hello("", { business: "A" }, true), /^नमस्ते! .*आप क्या करते हैं/);
});

test("an answer put with what is known: a clear word sets the kind, a tapped kind is not lost by a word about something else", () => {
  assert.deepEqual(C.afterAnswer({}, { trade: "politician" }), { trade: "politician", category: "political" });
  assert.deepEqual(C.afterAnswer({}, { trade: "मैं सरपंच हूँ" }).category, "mla");
  assert.equal(C.afterAnswer({}, { trade: "drone repair" }).category, undefined);
  assert.deepEqual(C.afterAnswer({ category: "sweets" }, { business: "Sharma Sweets", trade: "namkeen counter" }), { category: "sweets", business: "Sharma Sweets" });
  assert.equal(C.afterAnswer({ category: "other" }, { trade: "drone repair" }).category, "other");
  // Everything known and corrected: the new words count, and an unclear one is asked again.
  const all = { category: "sweets", business: "A", city: "J" };
  assert.equal(C.afterAnswer(all, { trade: "tailor" }).category, "tailor");
  assert.equal(C.missingOf(C.afterAnswer(all, { trade: "drone repair" }))[0], "kind");
  assert.equal(C.afterAnswer({}, { category: "mla" }).category, undefined);            // the AI never sets the kind
  // The AI was silent: a short answer is taken as said.
  assert.deepEqual(C.asSaid({ category: "mla" }, "हिसार"), { city: "हिसार" });
  assert.deepEqual(C.asSaid({ category: "sweets" }, "Sharma Sweets"), { business: "Sharma Sweets" });
  assert.deepEqual(C.asSaid({ category: "sweets" }, "x".repeat(90)), {});
});

test("the AI's answer is checked, and it is told who it is talking to", () => {
  assert.deepEqual(C.readCollected("not json"), { facts: {}, reply: "", kind: "" });
  assert.deepEqual(C.readCollected('```json\n{"facts":{"city":"Pune","x":1,"category":"mla"},"kind":"mla","answer":" ok  then "}\n```'), { facts: { city: "Pune" }, reply: "ok then", kind: "mla" });
  assert.equal(C.readCollected('{"facts":{},"kind":"nope"}').kind, "");
  const sys = C.collectSystem({ category: "mla" }, "Ravi Kumar", true);
  assert.match(sys, /public leader\. Never say shop/); assert.match(sys, /Never ask for a phone number/); assert.match(sys, /Devanagari/);
  assert.match(C.collectSystem({}, "", false), /political/);
});

test("the profile and the account of each kind", () => {
  assert.deepEqual(C.profileOf({ category: "mla", city: "Hisar" }, "Ravi Kumar"), { name: "Ravi Kumar", persona: "community", showName: false });
  assert.deepEqual(C.profileOf({ category: "sweets", business: "Asha Sweets" }, "Ravi"), { name: "Asha Sweets", persona: "business", showName: true });
  assert.deepEqual(C.profileOf({ category: "temple", business: "Shiv Mandir" }, "Ravi"), { name: "Shiv Mandir", persona: "community", showName: true });
  assert.equal(C.profileOf({ category: "doctor", business: "City Clinic" }, "Dr Ravi").name, "Dr Ravi");
  const b = C.businessOf({}, { category: "mla", city: "Hisar" }, "mla");
  assert.deepEqual([b.role, b.category, b.name, b.city], ["personal", "mla", "", "Hisar"]);
  assert.equal(C.keepBusinessOf({ category: "sweets", role: "business" }, { category: "singer" }).role, "professional");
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
  assert.match(C.hello("Ravi", { business: "Asha Store", trade: "sweets", category: "sweets" }, false), /^Hello Ravi! I have kept what you told me: Asha Store, sweets\. Which city/);
  assert.match(C.hello("", { business: "Asha Store" }, true), /^नमस्ते! .*Asha Store। .*आप क्या करते हैं/);
  assert.match(C.hello("Ravi", {}, false), /What do you do\?$/);
  assert.match(C.hello("Ravi", { business: "A", trade: "t", category: "other", city: "c" }, false), /That is all\. Look below/);
});
