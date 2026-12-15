// The Products / Services section's own settings (card.site.catalog), set in Website edit → Products / Services (catalog-panel.tsx).
// One cleaner for the editor, the save route and the website. Nothing stored = the section exactly as it was drawn before.
import type { Card } from "./types";

export type SiteCatalog = {
  /** The small label over the heading ("OUR RANGE"); unset = the website's own "Products" / "Services". */ kicker?: string;
  /** One line under the heading; unset = none, as before. */ line?: string;
};
export const CATALOG_LIMITS = { kicker: 30, line: 160 } as const;

const words = (v: unknown, max: number): string => (typeof v === "string" ? Array.from(v.replace(/\s+/g, " ").trim()).slice(0, max).join("") : "");

/** Anything → the listed fields only, trimmed and capped; null when nothing is set. */
export function cleanCatalog(raw: unknown): SiteCatalog | null {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const kicker = words(o.kicker, CATALOG_LIMITS.kicker), line = words(o.line, CATALOG_LIMITS.line);
  const out: SiteCatalog = { ...(kicker ? { kicker } : {}), ...(line ? { line } : {}) };
  return Object.keys(out).length ? out : null;
}
export function catalogOf(card: Pick<Card, "site">): SiteCatalog | null {
  const c = (card.site as { catalog?: unknown } | undefined)?.catalog;
  return c ? cleanCatalog(c) : null;
}
