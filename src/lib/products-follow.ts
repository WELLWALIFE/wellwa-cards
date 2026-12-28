// The owner's product list and the products on their website, kept in step on the server: the AI Manager and the website helper change one of
// the two on WhatsApp, where no screen is open that would do it (in the app: lib/card-personalize.ts syncProductsToCard and productsFollow).
// Until 28 Dec 2026 a price told on WhatsApp reached the posters and not the website. What goes over is decided in lib/card-products.ts.
// Best effort: nothing here throws, and nothing that could not be read is changed.
import { svc } from "@/lib/service";
import { isThinCard } from "@/lib/card-facts";
import { applyProducts, productEdits, sameProducts, type ProductSync } from "@/lib/card-products";
import type { Card } from "@/lib/types";

type CardRow = { id: string; username: string; active: boolean | null; data: Card };
const list = <T,>(r: { ok: boolean; data: T[] | null } | null): T[] | null => (r?.ok && Array.isArray(r.data) ? r.data : null);

/** The website that goes with the list: the only one, or the main one of several (the choice of setupCard in the app). */
async function siteOfList(ownerId: string): Promise<Card | null> {
  const cards = list(await svc<CardRow[]>(`cards?owner_id=eq.${ownerId}&select=id,username,active,data&limit=50`).catch(() => null)) ?? [];
  let row = cards.length === 1 ? cards[0] : undefined;
  if (cards.length > 1) {
    const facts = list(await svc<{ card_facts: { primaryCardId?: string } | null }[]>(`poster_profiles?user_id=eq.${ownerId}&select=card_facts&order=is_default.desc,created_at.asc&limit=1`).catch(() => null))?.[0]?.card_facts;
    row = facts?.primaryCardId ? cards.find((x) => x.id === facts.primaryCardId) : undefined;
  }
  const card = row && { ...(row.data as Card), id: row.id, username: row.username, active: row.active ?? true };
  return card && card.active && Array.isArray(card.pages) && !isThinCard(card) ? card : null;
}
const productsOf = async (ownerId: string) => list(await svc<ProductSync[]>(`poster_products?user_id=eq.${ownerId}&order=sort,created_at&select=*&limit=500`).catch(() => null));

/** The list changed: the website takes it. `save` writes the website the way its caller always does. */
export async function siteFollows(ownerId: string, save: (card: Card) => Promise<unknown>, was?: ProductSync | null): Promise<void> {
  try {
    const [card, rows] = await Promise.all([siteOfList(ownerId), productsOf(ownerId)]);
    if (!card || !rows?.length) return;
    const next = applyProducts(card, rows, was);
    if (next !== card) await save(next);
  } catch { /* the list is saved; the website follows at the next visit to the Products page */ }
}

/** The website changed: a price changed there, or a product taken off it, goes into the list. */
export async function listFollows(ownerId: string, before: Card, after: Card): Promise<void> {
  try {
    if (sameProducts(before, after)) return;
    const [card, rows] = await Promise.all([siteOfList(ownerId), productsOf(ownerId)]);
    if (!rows || card?.id !== after.id) return;
    const bare = (v: string) => v.trim().replace(/^(?:₹|rs\.?|inr)\s*/i, "").slice(0, 30).trim();   // as /api/poster/products keeps a price
    for (const { id, price, mrp, active } of productEdits(before, after, rows).slice(0, 40)) {
      const row = { ...(price !== undefined ? { price: bare(price) } : {}), ...(mrp !== undefined ? { mrp: bare(mrp) } : {}), ...(active !== undefined ? { active } : {}) };
      await svc(`poster_products?id=eq.${id}&user_id=eq.${ownerId}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(row) });
    }
  } catch { /* the website is saved; the list keeps what it had */ }
}
