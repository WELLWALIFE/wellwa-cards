// Run: node --test src/lib/hashtags.test.mjs
// Hashtag sets and best hours (src/lib/hashtags.ts): the trade's own tags first, the city in, never more than 15, a group fallback;
// the hours from the shop's own posts only when there are enough with a reach, else the platform's usual hours.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const H = await jiti.import("./hashtags.ts");

test("a jeweller in Jaipur: the trade's tags, the city, the group, the always-tags, 15 at most, all lower-case #tags", () => {
  const s = H.hashtagSets("jewellery", "Jaipur", "Diwali");
  assert.equal(s.main[0], "#jewellery");
  assert.ok(s.main.includes("#jaipur") && s.main.includes("#jewelleryjaipur"));
  assert.ok(s.main.includes("#smallbusiness"));
  assert.ok(s.main.length <= 15 && s.main.length >= 10);
  assert.ok(s.main.every((t) => /^#[a-z0-9\u0900-\u097F]+$/.test(t)));
  assert.equal(new Set(s.main).size, s.main.length);
  assert.equal(s.short.length, 5);
  assert.deepEqual(s.occasion, ["#diwali", "#happydiwali", "#festival", "#celebration"]);
});

test("an unknown trade falls back to its group, then to the always-tags; no city, no occasion → empty lists", () => {
  const s = H.hashtagSets("club", "", "");
  assert.equal(s.main[0], "#community");
  assert.deepEqual(s.occasion, []);
  assert.ok(!s.main.some((t) => t === "#"));
  const z = H.hashtagSets("nonsense", "", "");
  assert.deepEqual(z.main, ["#smallbusiness", "#vocalforlocal", "#supportlocal", "#india"]);
  assert.ok(H.hashtagSets("kirana", "New Delhi 110001", "").main.includes("#new"));   // the first word of the city, letters only
});

test("best hours: defaults until eight posts with a reach; then the hours that reached the most, IST", () => {
  const def = H.bestTimes([], ["facebook"]);
  assert.deepEqual(def, [{ platform: "facebook", hours: [9, 13, 20], from: "default", posts: 0 }]);
  const at = (h, reach) => ({ provider: "facebook", created_at: `2026-12-10T${String((h - 6 + 24) % 24).padStart(2, "0")}:30:00Z`, reach });   // hh:30 UTC = (hh+6):00 IST
  const posts = [at(20, 500), at(20, 400), at(9, 100), at(9, 120), at(13, 300), at(13, 280), at(21, 900), at(11, 50)];
  const own = H.bestTimes(posts, ["facebook", "instagram"]);
  assert.equal(own[0].from, "own"); assert.equal(own[0].posts, 8);
  assert.deepEqual(own[0].hours, [21, 20, 13]);
  assert.equal(own[1].from, "default");
  // seven with a reach and one without → still the defaults
  const few = H.bestTimes([...posts.slice(0, 7), { provider: "facebook", created_at: "2026-12-10T10:00:00Z", reach: null }], ["facebook"]);
  assert.equal(few[0].from, "default"); assert.equal(few[0].posts, 8);
  assert.equal(H.hourSay(20), "8 pm"); assert.equal(H.hourSay(0), "12 am"); assert.equal(H.hourSay(12), "12 pm"); assert.equal(H.hourSay(9), "9 am");
  assert.equal(H.bestTimesLine(def, false), "Facebook: 9 am, 1 pm, 8 pm (usual Indian hours)");
  assert.ok(H.bestTimesLine(own, true).endsWith("(आपकी अपनी posts से)"));
});
