// A list of customers out of an Excel file (lib/sheet-read.ts), as the tab-separated text the CRM's import box already reads.
// Only the first sheet that has rows; a tab or a line break inside a cell becomes a space. Pure, tested in lead-file.test.mjs.
import type { Sheet } from "@/lib/sheet-read";

export const LEAD_FILE_ROWS = 2001, LEAD_FILE_COLS = 12;
export function sheetToText(sheets: Sheet[]): string {
  const s = sheets.find((x) => x.rows.some((r) => r.some((c) => c !== "")));
  if (!s) return "";
  return s.rows.filter((r) => r.some((c) => c !== "")).slice(0, LEAD_FILE_ROWS)
    .map((r) => r.slice(0, LEAD_FILE_COLS).map((c) => String(c).replace(/[\t\r\n]+/g, " ").trim()).join("\t")).join("\n");
}
