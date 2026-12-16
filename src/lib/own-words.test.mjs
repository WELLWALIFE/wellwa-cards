// Run: node --test src/lib/own-words.test.mjs
// What the owner really said (owner's new-user test, 16 Dec 2026): no invented product names, no About for an old business name.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const w = await jiti.import("./own-words.ts");

const OWNER = [
  "We have / offer: Sweets, Namkeen",
  "What makes us special (owner's words): Ghewar, Rasgulla",
  "Fresh sweets daily", "Festival & gift boxes", "Home delivery",
].join("\n");

test("a sweet shop: only the names its own words back", () => {
  const ai = ["Kaju Katli", "Motichoor Ladoo", "Crispy Namkeen", "Ghewar", "Rasgulla", "Fresh sweets daily", "Festival gift boxes", "Home delivery"].map((name) => ({ name }));
  assert.deepEqual(w.ownItemsOnly(ai, OWNER).map((x) => x.name), ["Ghewar", "Rasgulla", "Fresh sweets daily", "Festival gift boxes", "Home delivery"]);
});

test("case, plurals and punctuation do not matter; filler words alone are backed", () => {
  assert.equal(w.backedByOwner("GHEWARS", OWNER), true);
  assert.equal(w.backedByOwner("Namkeen", OWNER), true);
  assert.equal(w.backedByOwner("Fresh & daily", OWNER), true);
  assert.equal(w.backedByOwner("Kaju-Katli", OWNER), false);
});

test("Hindi words are matched whole (vowel signs are part of the word)", () => {
  assert.equal(w.backedByOwner("घेवर", "ख़ास: घेवर, रसगुल्ला"), true);
  assert.equal(w.backedByOwner("काजू कतली", "ख़ास: घेवर, रसगुल्ला"), false);
});

test("an About for the old business name is spotted; the owner's own About is never judged", () => {
  assert.equal(w.aboutNamesOther("Welcome to Meri Apni Dukan in Delhi. We sell…", "Hariom Sweets"), true);
  assert.equal(w.aboutNamesOther("Welcome to Hariom Sweets in Delhi. Fresh ghewar…", "Hariom Sweets"), false);
  assert.equal(w.aboutNamesOther("Welcome to Hariom, Delhi's sweet shop.", "Hariom Sweets"), false);
  assert.equal(w.aboutNamesOther("We have made sweets in Delhi since our grandfather's time.", "Hariom Sweets"), false);
  assert.equal(w.aboutNamesOther("Welcome to Meri Apni Dukan", ""), false);
});
