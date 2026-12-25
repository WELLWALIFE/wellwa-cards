import test from "node:test"; import assert from "node:assert/strict";
import { detail, calmer, fitOf, panPath, zoomMove } from "./photo-move.mjs";

test("a printed area scores higher than a plain one, and the logo moves only when it clearly helps", () => {
  const w = 40, h = 40, px = new Uint8Array(w * h).fill(200);
  for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) px[y * w + x] = (x + y) % 2 ? 0 : 255;
  const busy = detail(px, w, h, { x: 0, y: 0, w: 0.45, h: 0.45 }), calm = detail(px, w, h, { x: 0.55, y: 0, w: 0.45, h: 0.45 });
  assert.ok(busy > 100 && calm === 0);
  assert.equal(calmer([busy, calm]), 1); assert.equal(calmer([10, 9]), 0); assert.equal(calmer([10, 6, 3]), 2); assert.equal(calmer([0, 0]), 0);
});
test("a photo is cropped only where the owner said; an upright one fills the screen", () => {
  assert.equal(fitOf(1600, 900), "whole"); assert.equal(fitOf(1600, 900, 0), "pan"); assert.equal(fitOf(1000, 1000, 0.5), "pan");
  assert.equal(fitOf(1080, 1920), "full"); assert.equal(fitOf(300, 600), "whole"); assert.equal(fitOf(0, 0, 0.5), "whole");
});
test("the camera ends on the chosen part and stays inside the photo", () => {
  for (const f of [-1, 0, 0.3, 0.5, 0.84, 1, 7]) { const { from, to } = panPath(3413, 1080, f); assert.ok(from >= 0 && from <= 2333 && Math.abs(from - to) <= 173 && from !== to); assert.equal(to, Math.round(2333 * Math.min(1, Math.max(0, f)))); }
  assert.deepEqual(panPath(1080, 1080, 0.5), { from: 0, to: 0 });
});
test("neighbouring scenes move differently, and the move lasts the whole scene", () => {
  const o = { W: 1080, H: 1920, FPS: 30 };
  for (let i = 0; i < 5; i++) assert.notEqual(zoomMove(i, 120, o), zoomMove(i + 1, 120, o));
  assert.match(zoomMove(0, 150, o), /on\/149/); assert.match(zoomMove(0, 150, o), /d=150/);
});
