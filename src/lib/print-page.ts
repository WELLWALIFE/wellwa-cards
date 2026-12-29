// What goes to paper from a bill screen (29 Dec 2026, "Shubhora on the PC"). One rule for the phone, a desktop window and the Electron shell:
//   · on the screen the slip is drawn at the paper's real width (58 / 80 mm, A5 148 mm, A4 210 mm), in the middle of a wide window;
//   · on paper only the slip prints (.ms-doc), at the full printable width of the page the printer was told — so a 210 mm article is
//     never pushed onto a second page by the page's own margins, and a thermal roll gets no margin but the slip's own 3 mm;
//   · `@page size` tells Chrome / Edge / Electron which paper to pick, so the print box opens on the right size (A4, A5 or the roll).
// Pure: tested in src/lib/pc.test.mjs.

export type Paper = "58" | "80" | "a5" | "a4";

/** The on-screen width of the slip for a paper (the real width: a desktop window shows a true-size preview). */
export const paperWidth = (paper: string): string => (paper === "58" ? "58mm" : paper === "80" ? "80mm" : paper === "a5" ? "148mm" : "210mm");

export const isRoll = (paper: string): boolean => paper === "58" || paper === "80";

/** The @page size: a roll's width with any length; A4 / A5 for a sheet. */
export const pageSize = (paper: string): string => (paper === "58" ? "58mm auto" : paper === "80" ? "80mm auto" : paper === "a5" ? "A5" : "A4");

/** The whole `@media print` block for a bill screen. `extra`: more selectors that must stay visible (none by default). */
export function printCss(paper: string): string {
  const roll = isRoll(paper);
  return `@media print { body * { visibility: hidden !important; } .ms-doc, .ms-doc * { visibility: visible !important; } ` +
    `.ms-doc { position: absolute; left: 0; top: 0; width: 100% !important; max-width: none !important; margin: 0 !important; } ` +
    `@page { size: ${pageSize(paper)}; margin: ${roll ? "0" : "8mm"}; } }`;
}
