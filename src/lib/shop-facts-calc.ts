// What the business sells and what it costs, for the AI Manager's answers (27 Dec 2026: asked on the live account for the price of a
// product that stands on the website, it said "not entered in Shubhora": its records held sales and stock, never the price list).
// Pure; read by shop-facts.ts, tested in shop-facts.test.mjs.

export type SiteProduct = { name?: string | null; price?: string | null; mrp?: string | null; benefits?: unknown; offer?: string | null };
export type BookItem = { name?: string; brand?: string; model?: string; variant?: string; price_paise?: number; qty?: number; serial?: boolean; kind?: string };
export const SITE_MAX = 60, ITEMS_MAX = 60;

const DEV = "०१२३४५६७८९";
/** The words of a sentence that can name a product. No look-behind, and combining marks stay with their letters. */
const words = (s: string) => new Set((s.toLowerCase().replace(/[०-९]/g, (c) => String(DEV.indexOf(c))).match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).filter((w) => w.length > 1 || /\d/.test(w)));
const title = (i: BookItem) => [i.brand, i.name || i.model, i.name && i.model && !i.name.toLowerCase().includes(i.model.toLowerCase()) ? i.model : "", i.variant].filter(Boolean).join(" ").slice(0, 100);
/** Those the talk is about first, the rest in their own order; `max` of them. */
function first<T>(rows: T[], name: (x: T) => string, asked: Set<string>, max: number): T[] {
  if (rows.length <= max) return rows;
  const score = (x: T) => { let n = 0; for (const w of words(name(x))) if (asked.has(w)) n += 1; return n; };
  return rows.map((x, i) => ({ x, i, n: score(x) })).sort((a, b) => b.n - a.n || a.i - b.i).slice(0, max).map((r) => r.x);
}
const text = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");

/** `about` = the question and the talk before it: a long list keeps the products named there. A price that is not entered says so,
 *  and a list that was cut says how many are left out, so that "not entered" is never said of something that is there. */
export function shopFactsOf(site: SiteProduct[], items: BookItem[], about: string): Record<string, unknown> {
  const asked = words(about), a = site.filter((p) => text(p.name, 100)), b = items.filter((i) => title(i));
  const p = first(a, (x) => text(x.name, 100), asked, SITE_MAX), q = first(b, title, asked, ITEMS_MAX);
  return {
    products_on_website: p.map((x) => {
      const good = (Array.isArray(x.benefits) ? x.benefits : []).map((w) => text(w, 80)).filter(Boolean).slice(0, 5);
      return { name: text(x.name, 100), price: text(x.price, 40) || "not entered", ...(text(x.mrp, 40) ? { mrp: text(x.mrp, 40) } : {}), ...(text(x.offer, 60) ? { offer: text(x.offer, 60) } : {}), ...(good.length ? { about: good } : {}) };
    }),
    ...(a.length > p.length ? { products_not_shown_here: a.length - p.length } : {}),
    ...(q.length ? { items_in_bill_book: q.map((x) => ({ name: title(x), price: x.price_paise ? Math.round(x.price_paise) / 100 : "not entered", ...(!x.serial && x.kind !== "service" && Number.isFinite(x.qty) ? { left_in_stock: x.qty } : {}) })) } : {}),
    ...(b.length > q.length ? { items_not_shown_here: b.length - q.length } : {}),
  };
}
