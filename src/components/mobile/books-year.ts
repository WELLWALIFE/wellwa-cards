"use client";
// Which year of the books is looked at, and up to which day: the same choice on every page that shows a year (docs/ca-books.md).
import { useState } from "react";
import { isDay } from "@/lib/books-assets";

/** What every answer about a year brings with it. */
export type YearBase = { years: number[]; y: number; to: string; begin: string; today: string };
export function useYear(sp: { get: (k: string) => string | null }) {
  const [at, set] = useState<{ y?: number; to?: string }>(() => { const y = Number(sp.get("y")), to = sp.get("to"); return { ...(Number.isInteger(y) && y > 2000 ? { y } : {}), ...(isDay(to) ? { to } : {}) }; });
  return { set, query: `${at.y ? `&y=${at.y}` : ""}${at.to ? `&to=${at.to}` : ""}` };
}
