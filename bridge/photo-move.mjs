// How a still photo is shown in a reel (owner, 25 Dec 2026): it moves a different way in every scene, the part the
// owner chose of a wide photo fills the screen, and the logo and the words keep off the busiest part of the picture.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** How much is drawn in a box (fractions of the picture), on a small grey copy (135×240): 0 = plain wall, 5+ = printing, a face, a
 *  product's edge. Differences under 16 are a surface's grain, not a drawing: counted, they hid the logo printed on a dotted panel. */
export function detail(px, w, h, box) {
  const x0 = Math.round(clamp(box.x, 0, 1) * w), x1 = Math.min(w - 1, Math.round(clamp(box.x + box.w, 0, 1) * w));
  const y0 = Math.round(clamp(box.y, 0, 1) * h), y1 = Math.min(h - 1, Math.round(clamp(box.y + box.h, 0, 1) * h));
  let sum = 0, n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const p = px[y * w + x]; sum += Math.max(0, Math.abs(p - px[y * w + x + 1]) + Math.abs(p - px[(y + 1) * w + x]) - 16); n++; }
  return n ? sum / n : 0;
}

/** The first box is the usual place; another one is taken only when it is clearly calmer. */
export function calmer(scores, gain = 0.8) {
  let at = 0;
  for (let i = 1; i < scores.length; i++) if (scores[i] < scores[0] * gain && scores[i] < scores[at]) at = i;
  return at;
}

/** full = fills the screen · pan = the owner chose which part fills the screen · whole = shown complete on a soft copy of itself.
 *  A photo is never cropped by a guess: tried on a kitchen photo, the automatic choice showed the plants and not the machine. */
export function fitOf(w, h, focus) {
  if (!(w > 0 && h > 0)) return "whole";
  if (w / h <= 0.62 && w >= 480) return "full";
  return Number.isFinite(focus) ? "pan" : "whole";
}

/** The window's start and end on a photo as tall as the screen. focus 0 = left edge … 1 = right edge (CSS object-position, what the
 *  scene card shows). It ends exactly there, after a short travel from the side with more room. */
export function panPath(photoW, screenW, focus) {
  const max = Math.max(0, photoW - screenW), to = Math.round(max * clamp(focus, 0, 1)), far = Math.round(screenW * 0.16);
  return { from: to >= max - to ? Math.max(0, to - far) : Math.min(max, to + far), to };
}

/** zoompan for a photo that fills the screen: in, out, in to the upper part, out from it — never the same twice running, and moving to the last frame. */
export function zoomMove(i, frames, { W, H, FPS }) {
  const n = Math.max(2, Math.ceil(frames)), z = clamp(0.045 * (n / FPS), 0.1, 0.22).toFixed(3), p = `(on/${n - 1})`;
  const zoom = i % 2 ? `${(1 + Number(z)).toFixed(3)}-${z}*${p}` : `1+${z}*${p}`;
  const y = i % 4 >= 2 ? "(ih-ih/zoom)*0.3" : "(ih-ih/zoom)*0.5";
  return `zoompan=z='${zoom}':x='(iw-iw/zoom)*0.5':y='${y}':d=${n}:s=${W}x${H}:fps=${FPS}`;
}
