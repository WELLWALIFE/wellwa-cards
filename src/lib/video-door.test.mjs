// Run: node --test src/lib/video-door.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname.replace(/\/$/, "") } });
const D = await jiti.import("./video-door.ts");
const page = (href) => new URL(`../app${href.split(/[?#]/)[0]}/page.tsx`, import.meta.url);
const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("every answer opens a real maker, is said once, in both languages, short enough for a phone", () => {
  assert.equal(new Set(D.VIDEO_DOOR.map((x) => x.key)).size, D.VIDEO_DOOR.length);
  assert.equal(new Set(D.VIDEO_DOOR.map((x) => x.en)).size, D.VIDEO_DOOR.length);
  for (const x of D.VIDEO_DOOR) {
    assert.ok(fs.existsSync(page(x.href)), x.href);
    for (const k of ["en", "hi", "pickEn", "pickHi", "emoji"]) assert.ok(x[k].trim(), `${x.key} ${k}`);
    assert.ok(x.en.length <= 30 && x.hi.length <= 30 && x.pickEn.length <= 36 && x.pickHi.length <= 36, x.key);
    assert.equal(!!x.whatEn, !!x.whatHi, x.key);
  }
});
test("two makers of the same job are not both on the door; the one left out keeps its own page", () => {
  const shown = D.VIDEO_DOOR.map((x) => x.href);
  for (const n of D.NOT_ON_DOOR) {
    assert.ok(!shown.includes(n.href), n.href);
    assert.ok(shown.includes(n.use), n.use);
    assert.ok(fs.existsSync(page(n.href)), `${n.href} must stay`);
    assert.ok(n.why.trim());
  }
  assert.deepEqual(D.NOT_ON_DOOR.map((n) => n.href).sort(), ["/poster/text-video", "/poster/video/pro"]);
  // the makers on the door: reel, product video, Pro video, long video, jingle — each at one address
  assert.deepEqual([...new Set(shown)].sort(), ["/poster/explainer", "/poster/jingle", "/poster/reel", "/poster/video", "/poster/video/real"]);
});
test("\"my own words\" opens the Reel, whose first choice is \"I will write\"", () => {
  const w = D.VIDEO_DOOR.find((x) => x.key === "words");
  assert.equal(w.href, "/poster/reel");
  const reel = read("app/poster/reel/page.tsx");
  assert.match(reel, /useState<"own" \| "ai">\("own"\)/);
  assert.ok(reel.includes("I will write") && w.whatEn.includes("I will write"));
});
test("each answer has its box of facts, and the door page draws the list from here and makes nothing", () => {
  const about = read("components/poster/video-about.tsx");
  for (const x of D.VIDEO_DOOR) {
    assert.ok(about.includes(`\n  ${x.about}: { href: "`), x.key);
    // an answer that is the maker itself opens the address its box names
    if (!x.whatEn) assert.ok(about.includes(`\n  ${x.about}: { href: "${x.href}"`), x.key);
  }
  const door = read("app/poster/videos/page.tsx").replace(/^\s*\/\/.*$/gm, "");
  assert.ok(door.includes("VIDEO_DOOR.map") && door.includes("MY_VIDEOS"));
  assert.doesNotMatch(door, /text-video|video\/pro|method:\s*"(POST|DELETE|PATCH|PUT)"/);
  // the old second door still lands on this one
  assert.ok(read("app/poster/videos/all/page.tsx").includes('redirect("/poster/videos")'));
});
