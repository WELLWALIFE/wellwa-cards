// Barcode label sheets (owner, 29 Dec 2026: ahead of Vyapar's labels): the sizes a shop really has — a 2-inch roll printer's stickers in
// three sizes, or A4 sticker sheets of 24, 40 or 65 — with a start position on a part-used sheet, and the fields the shop wants on the
// sticker. Pure: the page's CSS and the order of the stickers come from here. Tested in label-sheet.test.mjs.
export type LabelSize = { key: string; en: string; hi: string; /** mm */ w: number; h: number; /** a roll: one sticker is one page; a sheet: the grid of one A4 page */ roll: boolean; cols: number; rows: number; /** mm: the sheet's outer margins and the gaps */ top: number; left: number; gapX: number; gapY: number };
export const LABEL_SIZES: LabelSize[] = [
  { key: "r50x25", en: "Roll 50 × 25 mm (2-inch printer)", hi: "Roll 50 × 25 mm (2-inch printer)", w: 50, h: 25, roll: true, cols: 1, rows: 1, top: 0, left: 0, gapX: 0, gapY: 0 },
  { key: "r38x25", en: "Roll 38 × 25 mm", hi: "Roll 38 × 25 mm", w: 38, h: 25, roll: true, cols: 1, rows: 1, top: 0, left: 0, gapX: 0, gapY: 0 },
  { key: "r50x30", en: "Roll 50 × 30 mm", hi: "Roll 50 × 30 mm", w: 50, h: 30, roll: true, cols: 1, rows: 1, top: 0, left: 0, gapX: 0, gapY: 0 },
  { key: "a4x65", en: "A4 sheet, 65 stickers (38 × 21 mm)", hi: "A4 sheet, 65 sticker (38 × 21 mm)", w: 38.1, h: 21.2, roll: false, cols: 5, rows: 13, top: 10.7, left: 4.7, gapX: 2.5, gapY: 0 },
  { key: "a4x40", en: "A4 sheet, 40 stickers (52 × 30 mm)", hi: "A4 sheet, 40 sticker (52 × 30 mm)", w: 52.5, h: 29.6, roll: false, cols: 4, rows: 10, top: 0, left: 0, gapX: 0, gapY: 0 },
  { key: "a4x24", en: "A4 sheet, 24 stickers (70 × 37 mm)", hi: "A4 sheet, 24 sticker (70 × 37 mm)", w: 70, h: 37, roll: false, cols: 3, rows: 8, top: 0.5, left: 0, gapX: 0, gapY: 0 },
];
export const labelSize = (key: unknown): LabelSize => LABEL_SIZES.find((s) => s.key === key) ?? LABEL_SIZES[0];
export type LabelFields = { price: boolean; mrp: boolean; shop: boolean; code: boolean };
export const LABEL_FIELDS_DEFAULT: LabelFields = { price: true, mrp: false, shop: true, code: true };
export type LabelChoice = { size: string; skip: number; fields: LabelFields };
export const LABEL_CHOICE_KEY = "ms.labels";
export function cleanLabelChoice(v: unknown): LabelChoice {
  const x = (v && typeof v === "object" ? v : {}) as Record<string, unknown>, f = (x.fields && typeof x.fields === "object" ? x.fields : {}) as Record<string, unknown>;
  const size = labelSize(x.size), skip = Math.round(Number(x.skip)), perSheet = size.cols * size.rows;
  return { size: size.key, skip: Number.isFinite(skip) && skip > 0 && !size.roll ? Math.min(perSheet - 1, skip) : 0,
    fields: { price: f.price !== false, mrp: f.mrp === true, shop: f.shop !== false, code: f.code !== false } };
}

/** The @page and the sticker's box for a print. A roll: the page IS the sticker (no margin at all, or the printer feeds a blank one);
 *  a sheet: A4 with the sheet's margins, stickers in a grid with its gaps. */
export function sheetCss(size: LabelSize): string {
  const page = size.roll ? `@page { size: ${size.w}mm ${size.h}mm; margin: 0; }` : `@page { size: A4; margin: ${size.top}mm 0 0 ${size.left}mm; }`;
  const grid = size.roll ? `.ms-labels { display: block; } .ms-label { page-break-after: always; break-after: page; }`
    : `.ms-labels { display: grid; grid-template-columns: repeat(${size.cols}, ${size.w}mm); column-gap: ${size.gapX}mm; row-gap: ${size.gapY}mm; } .ms-label:nth-child(${size.cols * size.rows}n) { break-after: page; }`;
  return `${page} .ms-label { width: ${size.w}mm; height: ${size.h}mm; box-sizing: border-box; overflow: hidden; break-inside: avoid; } ${grid}`;
}
/** The stickers in print order: `skip` blanks first (a part-used sheet; none on a roll), then every item as often as asked, at most `max`. */
export function labelPlan<T>(items: { it: T; n: number }[], size: LabelSize, skip: number, max = 2000): (T | null)[] {
  const out: (T | null)[] = size.roll ? [] : Array.from({ length: Math.max(0, Math.min(size.cols * size.rows - 1, Math.round(skip) || 0)) }, () => null);
  for (const { it, n } of items) for (let i = 0; i < Math.max(0, Math.min(500, Math.round(n) || 0)) && out.length < max; i++) out.push(it);
  return out;
}
/** How the text and the bars fit the sticker: the font size (pt) and the barcode height (mm) by the sticker's height; whether the shop
 *  name has room. */
export function labelFit(size: LabelSize, fields: LabelFields): { title: number; small: number; price: number; bar: number; shopRoom: boolean } {
  const short = size.h < 24;
  const lines = 1 + (fields.code || fields.price || fields.mrp ? 1 : 0) + (fields.shop && !short ? 1 : 0);
  const bar = Math.max(6, Math.min(12, size.h - 4 - lines * (short ? 2.8 : 3.4)));
  return { title: short ? 6.5 : 7.5, small: short ? 6 : 7, price: short ? 8.5 : 10, bar, shopRoom: fields.shop && !short };
}
