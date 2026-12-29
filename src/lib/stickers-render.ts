// The pixels of the sticker pack (server only: sharp). The picture of one sticker is the SVG from lib/stickers.ts, drawn with the
// poster fonts of bridge/fonts (Baloo 2 carries Devanagari and Latin), the shop's logo laid on top as a bitmap; the tray is the logo
// (or the first letter of the name) on the shop's colour. Sizes are WhatsApp's: 512×512 WebP under 100 KB, 96×96 PNG under 50 KB.
import path from "node:path";
import sharp from "sharp";
import { STICKER_MAX_BYTES, STICKER_PX, TRAY_PX, stickerSvg, type StickerLook } from "@/lib/stickers";

let fonts: Promise<unknown> | null = null;
/** bridge/fonts-setup.mjs once, before the first SVG with text (fontconfig reads its file on first use). */
function fontsReady(): Promise<unknown> {
  if (!fonts) {
    const file = path.join(process.cwd(), "bridge", "fonts-setup.mjs");
    // Webpack must not try to bundle the bridge module (same as posterEngine in lib/poster-server.ts).
    fonts = (new Function("f", "return import(f)") as (f: string) => Promise<{ setupFonts: () => string | null }>)(`file://${file}`).then((m) => m.setupFonts()).catch(() => null);
  }
  return fonts;
}

/** The shop's logo as a small round-cornered bitmap for the top of a sticker, or null when it cannot be read. */
export async function logoBitmap(logo: Buffer | null | undefined, px = 92): Promise<Buffer | null> {
  if (!logo?.length) return null;
  try {
    const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}"><rect width="${px}" height="${px}" rx="${Math.round(px / 4)}" fill="#fff"/></svg>`);
    return await sharp(logo).resize(px, px, { fit: "cover" }).ensureAlpha().composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
  } catch { return null; }
}

/** One sticker: WebP, 512×512, see-through outside the bubble, under 100 KB (a flat drawing is ~20 KB; quality steps down if not). */
export async function renderSticker(text: string, look: StickerLook, logo: Buffer | null): Promise<Buffer> {
  await fontsReady();
  const svg = Buffer.from(stickerSvg(text, { ...look, withLogo: !!logo }));
  let img = sharp(svg, { density: 72 }).resize(STICKER_PX, STICKER_PX);
  if (logo) img = img.composite([{ input: logo, left: 256 - 46, top: 72 }]);
  const base = await img.png().toBuffer();
  for (const quality of [88, 75, 60, 45]) {
    const out = await sharp(base).webp({ quality, effort: 4 }).toBuffer();
    if (out.length <= STICKER_MAX_BYTES) return out;
  }
  return sharp(base).webp({ quality: 30 }).toBuffer();
}

/** The tray picture: the logo (or the name's first letter) on the shop's colour, 96×96 PNG. */
export async function renderTray(look: { colour: string; name: string }, logo: Buffer | null): Promise<Buffer> {
  await fontsReady();
  const letter = (look.name.trim()[0] ?? "S").toUpperCase();
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${TRAY_PX}" height="${TRAY_PX}"><rect width="${TRAY_PX}" height="${TRAY_PX}" rx="22" fill="${look.colour}"/>${logo ? "" : `<text x="48" y="66" text-anchor="middle" font-family="'Baloo 2', Mukta, sans-serif" font-weight="800" font-size="52" fill="#fff">${letter.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</text>`}</svg>`);
  let img = sharp(svg);
  if (logo) { const small = await sharp(logo).resize(72, 72, { fit: "cover" }).png().toBuffer(); img = img.composite([{ input: small, left: 12, top: 12 }]); }
  return img.png({ compressionLevel: 9 }).toBuffer();
}
