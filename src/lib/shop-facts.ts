import "server-only";
// The price list for the AI Manager's answers: the products of the website and the items of the bill book (shop-facts-calc.ts).
import { restAsService } from "@/lib/poster-server";
import { accountFacts } from "@/lib/account-facts";
import { shopFactsOf, type BookItem, type SiteProduct } from "@/lib/shop-facts-calc";

const list = <T,>(r: { data: T[] | null }) => (Array.isArray(r.data) ? r.data : []);
/** Never throws: what cannot be read is left out, and the rules of the answer say "not entered" only for what the lists hold. */
export async function shopFacts(ownerId: string, about: string): Promise<Record<string, unknown>> {
  const [site, items, known] = await Promise.all([
    restAsService<SiteProduct[]>(`poster_products?user_id=eq.${ownerId}&active=eq.true&select=name,price,mrp,benefits,offer&order=sort,created_at&limit=500`).then(list).catch(() => []),
    restAsService<BookItem[]>(`ms_items?owner_id=eq.${ownerId}&active=is.true&select=name,brand,model,variant,price_paise,qty,serial,kind&order=name&limit=5000`).then(list).catch(() => []),
    accountFacts(ownerId).catch(() => null),
  ]);
  const pub = known?.pub;
  return { price_list: shopFactsOf(site, items, about), ...(pub && (pub.phone || pub.address) ? { shop_as_customers_see_it: { ...(pub.phone ? { phone: pub.phone } : {}), ...(pub.address ? { address: pub.address } : {}) } } : {}) };
}
