// A product photo without its backdrop (moved here from ad-engine.mjs, 25 Dec 2026).
// Two backdrops are plain enough to remove without AI: a light studio one, and pure black. Black is what a see-through PNG
// became when it was saved as a JPEG (the owner's product video, 25 Dec 2026: the machine stood in a black box). Tests: photo-cut.test.mjs.
import sharp from "sharp";

const top = (d, i) => Math.max(d[i], d[i + 1], d[i + 2]);

/** "light" | "black" | "" (busy: leave the photo alone), read from the pixels around the edge. */
export function backdrop(data, w, h) {
  const edge = [], at = (x, y) => (y * w + x) * 4;
  for (let x = 0; x < w; x += 4) edge.push(at(x, 0), at(x, h - 1));
  for (let y = 0; y < h; y += 4) edge.push(at(0, y), at(w - 1, y));
  // 80%: a product may touch one side of its photo
  if (edge.filter((i) => top(data, i) <= 14).length / edge.length >= 0.8) return "black";
  const avg = [0, 1, 2].map((c) => edge.reduce((a, i) => a + data[i + c], 0) / edge.length);
  const near = edge.filter((i) => Math.abs(data[i] - avg[0]) + Math.abs(data[i + 1] - avg[1]) + Math.abs(data[i + 2] - avg[2]) < 60).length;
  return avg[0] + avg[1] + avg[2] >= 560 && near / edge.length >= 0.85 ? "light" : "";
}

/** Marks every pixel joined to the edge for which is(i) holds, so the same colour INSIDE the product stays. */
function flood(w, h, is) {
  const seen = new Uint8Array(w * h), q = [];
  const push = (x, y) => { const k = y * w + x; if (!seen[k] && is(k * 4)) { seen[k] = 1; q.push(k); } };
  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
  while (q.length) { const k = q.pop(), x = k % w, y = (k / w) | 0; if (x > 0) push(x - 1, y); if (x < w - 1) push(x + 1, y); if (y > 0) push(x, y - 1); if (y < h - 1) push(x, y + 1); }
  return seen;
}

/** A product stands out sharply from the black around it; a lamp or a face in a dark room fades into it, and stays as it is. */
function sharpOutline(data, seen, w, h) {
  let n = 0, clear = 0;
  for (let y = 5; y < h - 5; y++) for (let x = 5; x < w - 5; x++) {
    const k = y * w + x; if (seen[k] || !(seen[k - 1] || seen[k + 1] || seen[k - w] || seen[k + w])) continue;
    n++; let best = 0; for (const d of [-5, 5, -5 * w, 5 * w]) best = Math.max(best, top(data, (k + d) * 4)); if (best >= 90) clear++;
  }
  return n > 0 && clear / n >= 0.6;
}

/** On black the product's own edge was mixed with black: within 2 px of the backdrop its colour and its see-through part are
 *  worked back from the brightest product pixel beside it, or a dark line would follow the whole outline. */
function unblacken(data, seen, w, h) {
  const src = Uint8Array.from(data);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = y * w + x; if (seen[k]) continue;
    let edge = false, ref = 0;
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const n = ny * w + nx; if (seen[n]) { if (Math.abs(dx) <= 2 && Math.abs(dy) <= 2) edge = true; } else ref = Math.max(ref, top(src, n * 4));
    }
    if (!edge || ref < 60) continue; // a dark product: nothing to tell its edge from the backdrop by
    const a = Math.min(1, top(src, k * 4) / ref); if (a > 0.9) continue;
    for (let c = 0; c < 3; c++) data[k * 4 + c] = Math.min(255, Math.round(src[k * 4 + c] / Math.max(a, 0.05)));
    data[k * 4 + 3] = Math.round(a * 255);
  }
}

/** The product alone on a see-through ground, or null when the backdrop is busy, or nothing sensible would be left. */
export async function cutout(buf) {
  try {
    const { data, info } = await sharp(buf).rotate().resize(1000, 1000, { fit: "inside", withoutEnlargement: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const { width: w, height: h } = info;
    // Already see-through at the edges: it only needs its empty margins taken off.
    let clear = 0; for (let k = 0; k < w * h; k++) if (data[k * 4 + 3] < 20) clear++;
    if (clear > w * h * 0.05) return await sharp(data, { raw: { width: w, height: h, channels: 4 } }).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 10 }).png().toBuffer();
    const kind = backdrop(data, w, h); if (!kind) return null;
    let seen;
    if (kind === "black") { seen = flood(w, h, (i) => top(data, i) <= 14); if (!sharpOutline(data, seen, w, h)) return null; }
    else {
      const e = []; for (let x = 0; x < w; x += 4) e.push(x * 4, ((h - 1) * w + x) * 4); for (let y = 0; y < h; y += 4) e.push(y * w * 4, (y * w + w - 1) * 4);
      const avg = [0, 1, 2].map((c) => e.reduce((a, i) => a + data[i + c], 0) / e.length);
      seen = flood(w, h, (i) => Math.abs(data[i] - avg[0]) + Math.abs(data[i + 1] - avg[1]) + Math.abs(data[i + 2] - avg[2]) < 70);
    }
    let kept = 0, x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let k = 0; k < w * h; k++) {
      if (seen[k]) { data[k * 4 + 3] = 0; continue; }
      kept++; const x = k % w, y = (k / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      // a soft 1px edge: a kept pixel next to a removed one is half see-through, so it does not look cut with scissors
      if (kind === "light" && ((x > 0 && seen[k - 1]) || (x < w - 1 && seen[k + 1]) || (y > 0 && seen[k - w]) || (y < h - 1 && seen[k + w]))) data[k * 4 + 3] = 150;
    }
    if (kept < w * h * 0.05 || kept > w * h * 0.97) return null; // nothing left, or nothing removed
    if (kind === "black") unblacken(data, seen, w, h);
    return await sharp(data, { raw: { width: w, height: h, channels: 4 } }).extract({ left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 }).png().toBuffer();
  } catch { return null; }
}

/** The photo as it is, except that a black backdrop turns white (a reel shows the whole photo, not the product alone). */
export async function noBlackBox(buf) {
  try {
    const { data, info } = await sharp(buf).rotate().resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).flatten({ background: "#ffffff" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const { width: w, height: h } = info; if (backdrop(data, w, h) !== "black") return buf;
    const seen = flood(w, h, (i) => top(data, i) <= 14);
    let kept = 0; for (let k = 0; k < w * h; k++) { if (seen[k]) data[k * 4 + 3] = 0; else kept++; }
    if (kept < w * h * 0.05 || kept > w * h * 0.97 || !sharpOutline(data, seen, w, h)) return buf;
    unblacken(data, seen, w, h);
    return await sharp(data, { raw: { width: w, height: h, channels: 4 } }).flatten({ background: "#ffffff" }).png().toBuffer();
  } catch { return buf; }
}
