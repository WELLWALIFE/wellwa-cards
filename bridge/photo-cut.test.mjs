import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { backdrop, cutout, noBlackBox } from "./photo-cut.mjs";

const pic = (back, body, inner) => sharp(Buffer.from(`<svg width="400" height="500" xmlns="http://www.w3.org/2000/svg"><rect width="400" height="500" fill="${back}"/><rect x="60" y="60" width="280" height="380" rx="40" fill="${body}"/><rect x="140" y="140" width="120" height="180" fill="${inner}"/></svg>`)).jpeg({ quality: 88 }).toBuffer();
const raw = async (b) => { const { data, info } = await sharp(b).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data, w: info.width, h: info.height, at: (x, y) => [...data.subarray((y * info.width + x) * 4, (y * info.width + x) * 4 + 4)] }; };

test("a white machine in a black box: the box goes, its black panel stays, no dark line around it", async () => {
  const c = await raw(await cutout(await pic("#000", "#eee", "#000")));
  assert.ok(Math.abs(c.w - 280) <= 4 && Math.abs(c.h - 380) <= 4, `${c.w}x${c.h}`);
  assert.equal(c.at(1, 1)[3], 0);
  const mid = c.at(c.w >> 1, 170); assert.ok(mid[3] === 255 && mid[0] < 20);
  let dark = 0; for (let y = 60; y < c.h - 60; y++) for (const x of [0, 1, 2, 3]) { const p = c.at(x, y); if (p[3] > 128 && p[0] < 150) dark++; }
  assert.ok(dark < 12, `${dark} dark edge pixels`);
});
test("a light studio photo is cut as before; a busy photo is left alone", async () => {
  const c = await raw(await cutout(await pic("#fff", "#2457a6", "#fff"))); assert.ok(Math.abs(c.w - 280) <= 6); assert.equal(c.at(c.w >> 1, 170)[3], 255);
  const noise = await sharp({ create: { width: 300, height: 300, channels: 3, background: "#777", noise: { type: "gaussian", mean: 128, sigma: 60 } } }).png().toBuffer();
  assert.equal(await cutout(noise), null); assert.equal(await noBlackBox(noise), noise);
});
test("a see-through PNG only loses its empty margins", async () => {
  const png = await sharp({ create: { width: 300, height: 300, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: { create: { width: 100, height: 160, channels: 4, background: "#c33" } }, left: 50, top: 40 }]).png().toBuffer();
  const c = await raw(await cutout(png)); assert.deepEqual([c.w, c.h], [100, 160]);
});
test("shown whole, the black backdrop turns white and the panel stays black; a night photo is not touched", async () => {
  const c = await raw(await noBlackBox(await pic("#000", "#eee", "#000"))); assert.ok(c.at(5, 5)[0] > 250); assert.ok(c.at(200, 230)[0] < 20);
  const night = await sharp(Buffer.from('<svg width="400" height="400" xmlns="http://www.w3.org/2000/svg"><defs><radialGradient id="g"><stop offset="0" stop-color="#ffd9a0"/><stop offset="0.8" stop-color="#000"/></radialGradient></defs><rect width="400" height="400" fill="#000"/><rect width="400" height="400" fill="url(#g)"/></svg>')).jpeg().toBuffer();
  assert.equal(await noBlackBox(night), night);
});
test("backdrop: black needs most of the edge, a product may touch one side", () => {
  const w = 40, h = 40, d = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) d.fill(230, (y * w + w - 1) * 4, (y * w + w) * 4);
  assert.equal(backdrop(d, w, h), ""); for (let y = 0; y < 30; y++) d.fill(0, (y * w + w - 1) * 4, (y * w + w) * 4); assert.equal(backdrop(d, w, h), "black");
});
