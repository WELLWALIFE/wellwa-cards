// The Products / Services section's own settings (card.site.catalog), set in Website edit → Products / Services (catalog-panel.tsx).
// One cleaner for the editor, the save route and the website. Nothing stored = the section exactly as it was drawn before.
import type { Card } from "./types";

export type SiteCatalog = {
  /** The small label over the heading ("OUR RANGE"); unset = the website's own "Products" / "Services". */ kicker?: string;
  /** One line under the heading; unset = none, as before. */ line?: string;
  /** "off" = no prices anywhere on the website (home, the list page, an item's own page); unset = prices shown, as before. */ price?: "off";
  /** How many items the section on Home draws; unset = up to 9, as before. */ count?: 3 | 4 | 6 | 8;
  /** The number came with the template, the owner chose none: a design of large cards may show fewer (site-adv/index.tsx BIG_CARDS). */ auto?: true;
  /** The owner's words on every item's enquiry button; unset = the website's own ("Ask", "Order on WhatsApp"...). An item's own words still win. */ btnLabel?: string;
  /** The full list page: "off" takes away its search box / price sorting / category chips; unset = shown when the list is long enough, as before. */
  search?: "off"; sort?: "off"; cats?: "off";
  /** The full list page's look; unset = the one that goes with the home section's design, as before. */ look?: CatalogLook;
};
export type CatalogLook = "cards" | "wide" | "editorial" | "list";
export const CATALOG_LOOKS: readonly CatalogLook[] = ["cards", "wide", "editorial", "list"];
export const CATALOG_COUNTS = [3, 4, 6, 8] as const;
/** How many items the home section draws when nothing is set. */
export const CATALOG_COUNT_AUTO = 9;
export const CATALOG_LIMITS = { kicker: 30, line: 160, btnLabel: 24 } as const;

const words = (v: unknown, max: number): string => (typeof v === "string" ? Array.from(v.replace(/\s+/g, " ").trim()).slice(0, max).join("") : "");

/** Anything → the listed fields only, trimmed and capped; null when nothing is set. */
export function cleanCatalog(raw: unknown): SiteCatalog | null {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const kicker = words(o.kicker, CATALOG_LIMITS.kicker), line = words(o.line, CATALOG_LIMITS.line);
  const btnLabel = words(o.btnLabel, CATALOG_LIMITS.btnLabel);
  const count = (CATALOG_COUNTS as readonly unknown[]).includes(o.count) ? (o.count as SiteCatalog["count"]) : undefined;
  const look = (CATALOG_LOOKS as readonly unknown[]).includes(o.look) ? (o.look as CatalogLook) : undefined;
  const off = (k: "price" | "search" | "sort" | "cats") => (o[k] === "off" ? { [k]: "off" as const } : {});
  const out: SiteCatalog = { ...(kicker ? { kicker } : {}), ...(line ? { line } : {}), ...off("price"), ...(count ? { count } : {}), ...(count && o.auto === true ? { auto: true as const } : {}), ...(btnLabel ? { btnLabel } : {}),
    ...off("search"), ...off("sort"), ...off("cats"), ...(look ? { look } : {}) };
  return Object.keys(out).length ? out : null;
}
export function catalogOf(card: Pick<Card, "site">): SiteCatalog | null {
  const c = (card.site as { catalog?: unknown } | undefined)?.catalog;
  return c ? cleanCatalog(c) : null;
}

/** How many items the home section draws. */
export const catalogCount = (c: SiteCatalog | null | undefined): number => c?.count ?? CATALOG_COUNT_AUTO;

/** The card the website draws from: with prices switched off, every product's price and MRP are taken out here, once, so no page
 *  (home, the list, an item's own page, a whole-page design) can show one. Prices on = the very same card object. */
export function shownCard<T extends Pick<Card, "site" | "pages">>(card: T): T {
  if (catalogOf(card)?.price !== "off") return card;
  return { ...card, pages: card.pages.map((p) => ({ ...p, blocks: p.blocks.map((b) => (b.kind === "product" ? { ...b, items: b.items.map((it) => { const { price: _p, mrp: _m, ...rest } = it; void _p; void _m; return rest.variants ? { ...rest, variants: rest.variants.map((v) => { const { price: _v, ...w } = v; void _v; return w; }) } : rest; }) } : b)) })) };
}

/** The words on an item's enquiry button: the item's own, else the owner's for all items, else `auto` (the website's own). */
export function itemButtonLabel(card: Pick<Card, "site">, own: string | undefined, auto: string): { text: string; own: boolean } {
  const mine = (own ?? "").trim() || catalogOf(card)?.btnLabel || "";
  return mine ? { text: mine, own: true } : { text: auto, own: false };
}

/** The full list page's look: the owner's pick, except a list with no photos at all, which stays as the website draws it (a plain list). */
export function catalogLook<L extends string>(c: SiteCatalog | null | undefined, auto: L, hasPhotos: boolean): L | CatalogLook {
  return c?.look && hasPhotos ? c.look : auto;
}
/** The items the home section draws out of the (up to 9) the website keeps for it; the same list when no count is set. */
export function homeItems<O extends { items: unknown[]; home?: number }>(o: O): O {
  return o.home && o.home < o.items.length ? { ...o, items: o.items.slice(0, o.home) } : o;
}
