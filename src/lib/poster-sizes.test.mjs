// Run: node --test src/lib/poster-sizes.test.mjs
// One poster → every size (src/lib/poster-sizes.ts): the poster always lands whole inside the canvas, keeps its shape, and only a poster
// file of ours gets an address in another size.
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("../", import.meta.url).pathname } });
const S = await jiti.import("./poster-sizes.ts");

test("every size: a square poster lands whole inside the canvas, square, with a margin on the long side", () => {
  for (const key of S.SIZE_KEYS) {
    const p = S.fitPlan(key, 1080, 1080), c = p.canvas, q = p.poster;
    assert.deepEqual(c, { w: S.SIZES[key].w, h: S.SIZES[key].h }, key);
    assert.ok(q.x >= 0 && q.y >= 0 && q.x + q.w <= c.w && q.y + q.h <= c.h, `${key} inside: ${JSON.stringify(q)}`);
    assert.ok(Math.abs(q.w - q.h) <= 1, `${key} stays square`);
    assert.ok(q.w <= Math.min(c.w, c.h), `${key} never wider than the short side`);
    assert.ok(p.radius > 0, `${key} is inset, so it gets soft corners`);
  }
});

test("a story puts the poster a little above the middle, an A4 flyer higher still, a cover and a card back in the centre", () => {
  const story = S.fitPlan("story", 1080, 1080).poster, a4 = S.fitPlan("a4", 1080, 1080).poster;
  assert.ok(story.y + story.h / 2 < 1920 / 2, "story: above the middle");
  assert.ok(a4.y + a4.h / 2 < 3508 * 0.45, "a4: in the upper part");
  const cover = S.fitPlan("cover", 1080, 1080).poster;
  assert.equal(cover.x + Math.round(cover.w / 2), 820);
  assert.equal(cover.y, Math.round((624 - cover.h) / 2));
  const back = S.fitPlan("cardback", 1080, 1080).poster;
  assert.equal(back.h, 540);
  assert.equal(back.x, Math.round((1050 - 540) / 2));
});

test("a poster that is not square keeps its shape and still fits", () => {
  const p = S.fitPlan("cover", 1080, 1350).poster;
  assert.ok(Math.abs(p.w / p.h - 1080 / 1350) < 0.01);
  assert.ok(p.h <= 624 && p.y >= 0);
  const q = S.fitPlan("story", 1920, 1080).poster;   // a wide picture on a tall canvas: as wide as allowed, never past the edge
  assert.ok(q.w <= 1080 && q.x >= 0 && q.x + q.w <= 1080);
  const z = S.fitPlan("status", 0, 0).poster;        // no measurements: still a plan, never NaN
  assert.ok(z.w >= 1 && z.h >= 1 && Number.isFinite(z.x) && Number.isFinite(z.y));
});

test("only a poster file of ours gets a second address; a video, a storage file or nothing gets none", () => {
  const name = "0b1c2d3e-1111-4222-8333-444455556666-2026-12-29-s.jpg";
  assert.equal(S.sizeUrl(`/api/poster/img/${name}`, "story"), `/api/poster/sizes/${name}?size=story`);
  assert.equal(S.sizeUrl(`/api/poster/img/${name}?v=2`, "a4"), `/api/poster/sizes/${name}?size=a4`);
  assert.equal(S.sizeUrl(`/api/poster/img/${name.replace(".jpg", ".mp4")}`, "story"), "");
  assert.equal(S.sizeUrl("https://x.supabase.co/storage/v1/object/public/media/a.jpg", "story"), "");
  assert.equal(S.sizeUrl("/api/poster/img/../../etc/passwd.jpg", "story"), "");
  assert.equal(S.sizeUrl(null, "story"), "");
  assert.equal(S.isSizeKey("story"), true);
  assert.equal(S.isSizeKey("toString"), false);
  assert.equal(S.isSizeKey("square"), false);
  assert.equal(S.sizeFileName("2026-12-29", "cover"), "shubhora-2026-12-29-cover.jpg");
  assert.equal(S.sizeFileName("today", "cover"), "shubhora-poster-cover.jpg");
});
