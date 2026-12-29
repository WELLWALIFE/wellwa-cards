// One poster → every size (29 Dec 2026; Canva's best, "resize"). The day's poster is a square picture; a story, a WhatsApp status, a
// Facebook cover, an A4 flyer and the back of a visiting card are the SAME design put on a bigger canvas — no new AI picture, no new
// words, so nothing can be misspelt and nothing costs. The canvas around the poster is the poster itself, enlarged and blurred (the
// "smart fill" of the design apps), so the colours always match. This file is the pure part: the sizes and where the poster goes on
// each; the drawing is src/app/api/poster/sizes/[name]/route.ts (sharp). Tested in poster-sizes.test.mjs.
// Isomorphic: no 'use client', no 'server-only'.

export type SizeKey = "story" | "status" | "cover" | "a4" | "cardback";
export type SizeSpec = { w: number; h: number; en: string; hi: string; /** the poster's width as a part of the canvas' smaller side */ fill: number; /** where the poster's middle sits on the long side (0.5 = centre) */ at: number };

/** Every size the owner can take the day's poster in, in the order they are shown. The square post itself is the poster as it is. */
export const SIZES: Record<SizeKey, SizeSpec> = {
  story: { w: 1080, h: 1920, en: "Story (9:16)", hi: "Story (9:16)", fill: 0.9, at: 0.47 },
  status: { w: 1080, h: 1920, en: "WhatsApp status", hi: "WhatsApp status", fill: 0.9, at: 0.47 },
  cover: { w: 1640, h: 624, en: "Facebook cover", hi: "Facebook cover", fill: 0.9, at: 0.5 },
  a4: { w: 2480, h: 3508, en: "A4 flyer (print)", hi: "A4 पर्चा (print)", fill: 0.86, at: 0.42 },
  cardback: { w: 1050, h: 600, en: "Visiting card back", hi: "Visiting card का पिछला हिस्सा", fill: 0.9, at: 0.5 },
};
export const SIZE_KEYS = Object.keys(SIZES) as SizeKey[];
export const isSizeKey = (v: unknown): v is SizeKey => typeof v === "string" && Object.hasOwn(SIZES, v);

export type FitPlan = { canvas: { w: number; h: number }; poster: { x: number; y: number; w: number; h: number }; /** corner radius of the poster on the canvas, 0 = none */ radius: number };

/**
 * Where a poster of `pw` × `ph` goes on the canvas of `size`: scaled to `fill` of the canvas' smaller side (never larger than the canvas,
 * never wider than it), its middle at `at` of the long side, whole pixels, always inside the canvas. A poster that is not square keeps
 * its own shape.
 */
export function fitPlan(size: SizeKey, pw: number, ph: number): FitPlan {
  const s = SIZES[size], W = s.w, H = s.h;
  const w0 = Math.max(1, pw || 1), h0 = Math.max(1, ph || 1), tall = H >= W;
  const side = Math.min(W, H) * s.fill;
  // The poster's longer side takes `side` pixels; the other follows its shape, and both stay inside the canvas.
  const scale = Math.min(side / Math.max(w0, h0), (W * 0.96) / w0, (H * 0.96) / h0);
  const w = Math.max(1, Math.round(w0 * scale)), h = Math.max(1, Math.round(h0 * scale));
  const mid = tall ? Math.round(H * s.at) : Math.round(W * s.at);
  const x = tall ? Math.round((W - w) / 2) : Math.min(W - w, Math.max(0, Math.round(mid - w / 2)));
  const y = tall ? Math.min(H - h, Math.max(0, Math.round(mid - h / 2))) : Math.round((H - h) / 2);
  const inset = w < W && h < H;
  return { canvas: { w: W, h: H }, poster: { x, y, w, h }, radius: inset ? Math.round(Math.min(w, h) * 0.035) : 0 };
}

/** The poster's address (/api/poster/img/<name>.jpg) → the address of the same poster in another size; "" for anything else (a video,
 *  a storage file, an old poster that is not a file of ours). */
export function sizeUrl(posterUrl: string | null | undefined, size: SizeKey): string {
  const m = /^\/api\/poster\/img\/([A-Za-z0-9-]+\.jpg)$/.exec((posterUrl ?? "").split("?")[0]);
  return m ? `/api/poster/sizes/${m[1]}?size=${size}` : "";
}

/** "shubhora-2026-12-29-story.jpg": the file as it is saved on the phone. */
export const sizeFileName = (date: string, size: SizeKey) => `shubhora-${/^\d{4}-\d{2}-\d{2}$/.test(date) ? date : "poster"}-${size}.jpg`;
