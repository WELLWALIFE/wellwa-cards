// What goes to paper from a bill screen (29 Dec 2026, "Shubhora on the PC"). One rule for the phone, a desktop window and the Electron shell:
//   · on the screen the slip is drawn at the paper's real width (58 / 80 mm, A5 148 mm, A4 210 mm), in the middle of a wide window;
//   · on paper only the slip prints (.ms-doc), at the full printable width of the page the printer was told — so a 210 mm article is
//     never pushed onto a second page by the page's own margins, and a thermal roll gets no margin but the slip's own 5 mm (58) / 4 mm (80) at the sides;
//   · `@page size` tells Chrome / Edge / Electron which sheet to pick (A4 or A5); a roll's page comes from the printer's own driver.
// Pure: tested in src/lib/pc.test.mjs.

export type Paper = "58" | "80" | "a5" | "a4";

/** The on-screen width of the slip for a paper (the real width: a desktop window shows a true-size preview). */
export const paperWidth = (paper: string): string => (paper === "58" ? "58mm" : paper === "80" ? "80mm" : paper === "a5" ? "148mm" : "210mm");

export const isRoll = (paper: string): boolean => paper === "58" || paper === "80";

/** The @page size for a sheet (A4 / A5). A roll has none ("") : `58mm auto` is not valid CSS and the browser dropped the whole line;
 *  a roll's page is the paper the printer's own driver names (the desktop shell sends none for a roll either, desktop/main.js). */
export const pageSize = (paper: string): string => (isRoll(paper) ? "" : paper === "a5" ? "A5" : "A4");

/** The whole `@media print` block for a bill screen.
 *  A sheet: the slip takes the page's width. A roll: the slip keeps the roll's width (58 / 80 mm), never wider than the page the
 *  driver gives, with 5 mm (58) / 4 mm (80) at the sides: a thermal head prints only ~48 / ~72 mm and cut the edges off before. */
export function printCss(paper: string): string {
  const roll = isRoll(paper);
  const box = roll
    ? `width: ${paperWidth(paper)} !important; max-width: 100% !important; margin: 0 !important; box-sizing: border-box !important; padding-left: ${paper === "58" ? "5mm" : "4mm"} !important; padding-right: ${paper === "58" ? "5mm" : "4mm"} !important;`
    : `width: 100% !important; max-width: none !important; margin: 0 !important;`;
  return `@media print { body * { visibility: hidden !important; } .ms-doc, .ms-doc * { visibility: visible !important; } ` +
    `.ms-doc { position: absolute; left: 0; top: 0; ${box} } ` +
    `@page { ${roll ? "" : `size: ${pageSize(paper)}; `}margin: ${roll ? "0" : "8mm"}; } }`;
}
