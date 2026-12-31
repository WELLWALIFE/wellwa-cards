// Run: node --test src/lib/my-videos.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname.replace(/\/$/, "") } });
const M = await jiti.import("./my-videos.ts");
const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const code = (p) => read(p).replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/^\s*\/\/.*$/gm, "");

const v = (id, at, href, extra = {}) => ({ id, type: "video", url: `https://x.test/${id}.mp4`, title: id, at, href, ...extra });
const ITEMS = [
  v("old-reel", "2026-12-01T10:00:00Z", "/poster/reel"),
  { id: "p1", type: "poster", url: "https://x.test/p1.png", title: "poster", at: "2026-12-30T10:00:00Z", href: "/poster/history" },
  v("long", "2026-12-20T10:00:00Z", "/poster/explainer"),
  { id: "j1", type: "audio", url: "https://x.test/j1.mp3", title: "Jingle", at: "2026-12-29T10:00:00Z", href: "/poster/jingle" },
  v("pro", "2026-12-25T10:00:00Z", "/poster/video/real"),
  v("product", "2026-12-28T10:00:00Z", "/poster/video"),
  v("new-reel", "2026-12-31T10:00:00Z", "/poster/reel"),
  v("unknown", "2026-12-10T10:00:00Z", "/poster/videos"),
  v("no-file", "2026-12-31T11:00:00Z", "/poster/reel", { url: "" }),
];

test("every kind of finished video is in the one list, newest first; posters, photos and tunes are not", () => {
  const list = M.myVideos(ITEMS);
  assert.deepEqual(list.map((x) => x.id), ["new-reel", "product", "pro", "long", "unknown", "old-reel"]);
  assert.deepEqual(list.map((x) => x.sort), ["reel", "product", "pro", "long", "other", "reel"]);
  assert.deepEqual(M.myVideos(null), []); assert.deepEqual(M.myVideos(undefined), []);
});
test("the kind comes from the maker the library route names; each kind has a name in both languages", () => {
  const route = code("app/api/poster/library/route.ts");
  for (const [href, sort] of [["/poster/reel", "reel"], ["/poster/video", "product"], ["/poster/video/real", "pro"], ["/poster/explainer", "long"]]) {
    assert.equal(M.sortOf(href), sort); assert.ok(route.includes(`"${href}"`), href);
  }
  assert.equal(M.sortOf(undefined), "other"); assert.equal(M.sortOf("/poster/whatever"), "other");
  for (const k of M.SORT_ORDER) { assert.ok(M.SORT_NAME[k][0]); assert.ok(M.SORT_NAME[k][1]); }
});
test("the buttons on top: All and the kinds that have a video; none when there is one kind only", () => {
  const list = M.myVideos(ITEMS);
  assert.deepEqual(M.sortTabs(list), [{ key: "all", n: 6 }, { key: "reel", n: 2 }, { key: "product", n: 1 }, { key: "pro", n: 1 }, { key: "long", n: 1 }, { key: "other", n: 1 }]);
  assert.deepEqual(M.sortTabs(list.filter((x) => x.sort === "reel")), []);
  assert.deepEqual(M.sortTabs([]), []);
  assert.deepEqual(M.ofSort(list, "reel").map((x) => x.id), ["new-reel", "old-reel"]);
  assert.equal(M.ofSort(list, "all").length, 6);
});
test("how long ago: minutes, hours, days, then the date; no clock or a clock behind gives the date", () => {
  const at = "2026-12-31T10:00:00Z", t = +new Date(at);
  assert.equal(M.agoWords(at, t + 20_000, false), "1 min ago");
  assert.equal(M.agoWords(at, t + 5 * 60_000, false), "5 min ago");
  assert.equal(M.agoWords(at, t + 5 * 60_000, true), "5 मिनट पहले");
  assert.equal(M.agoWords(at, t + 3 * 3_600_000, false), "3 h ago");
  assert.equal(M.agoWords(at, t + 2 * 86_400_000, true), "2 दिन पहले");
  assert.match(M.agoWords(at, t + 9 * 86_400_000, false), /31/);
  assert.match(M.agoWords(at, 0, false), /31/);
  assert.match(M.agoWords(at, t - 60_000, false), /31/);
  assert.equal(M.agoWords("not a date", t, false), "");
});
test("My videos only shows and hands out: it makes nothing, charges nothing, posts nothing and deletes nothing", () => {
  for (const p of ["app/poster/videos/mine/page.tsx", "components/poster/work-viewer.tsx", "lib/my-videos.ts"]) {
    const s = code(p);
    assert.doesNotMatch(s, /method:\s*"(POST|DELETE|PATCH|PUT)"/, p);
    assert.doesNotMatch(s, /api\/media\/|api\/social|MadeVideoPost|VideoPost|localStorage|sessionStorage/, p);
  }
  assert.ok(code("app/poster/videos/mine/page.tsx").includes('"/api/poster/library"'));
});
test("the other lists lead to the one list: every maker, the Video door and All my work", () => {
  for (const p of ["app/poster/reel/page.tsx", "components/poster/video-maker.tsx", "app/poster/explainer/page.tsx", "app/poster/text-video/page.tsx", "app/poster/video/pro/page.tsx"])
    assert.ok(read(p).includes(`"${M.MY_VIDEOS}"`), p);
  for (const p of ["app/poster/videos/page.tsx", "app/poster/library/page.tsx"]) assert.ok(code(p).includes("MY_VIDEOS"), p);
  assert.ok(fs.existsSync(new URL("../app/poster/videos/mine/page.tsx", import.meta.url)));
  // All my work lists no video a second time, and has no Videos tab of its own
  const lib = code("app/poster/library/page.tsx");
  assert.ok(lib.includes('i.type !== "video"')); assert.doesNotMatch(lib, /\["video",/);
});
test("Past posters and All my work are one list: the old address lands on the Posters tab (a staff login keeps its list)", () => {
  const old = code("app/poster/history/page.tsx");
  assert.ok(old.includes('redirect("/poster/library?tab=poster")'));
  assert.doesNotMatch(old, /"use client"/);
  assert.ok(old.includes('"sh_staff"') && read("lib/staff-client.ts").includes('"sh_staff"'));
  const lib = code("app/poster/library/page.tsx");
  assert.ok(lib.includes('asked === "poster"') && lib.includes("PosterCard") && lib.includes("/api/poster/history?profile="));
  // the routes both lists read are still there
  for (const r of ["poster/history", "poster/library", "media/jobs"]) assert.ok(fs.existsSync(new URL(`../app/api/${r}/route.ts`, import.meta.url)), r);
});
