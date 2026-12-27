import "server-only";
// What anybody can see of the business, for a question put to the web (web-ask.ts), a mail or a letter (gm-write.ts): its name, kind,
// city, and the price list of its website. Never stock, sales, dues, leads or staff.
import { restAsService } from "@/lib/poster-server";
import { accountFacts } from "@/lib/account-facts";
import { shopFactsOf, type SiteProduct } from "@/lib/shop-facts-calc";
import { categoryOf } from "@/lib/poster-categories";
import type { WebBiz } from "@/lib/web-ask";

export type WriteBiz = WebBiz & { owner: string; phone: string; address: string; website: string; email: string };
const S = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");
type Prof = { name?: string | null; business_name?: string | null; city?: string | null; category?: string | null };
/** Never throws: what cannot be read is empty. */
export async function writeBiz(ownerId: string, about: string): Promise<WriteBiz> {
  const [known, prof, site] = await Promise.all([
    accountFacts(ownerId).catch(() => null),
    restAsService<Prof[]>(`poster_profiles?user_id=eq.${ownerId}&order=is_default.desc,created_at&limit=1&select=*`).then((r) => (Array.isArray(r.data) ? r.data[0] ?? null : null)).catch(() => null),
    restAsService<SiteProduct[]>(`poster_products?user_id=eq.${ownerId}&active=eq.true&select=name,price,mrp,offer&order=sort,created_at&limit=200`).then((r) => (Array.isArray(r.data) ? r.data : [])).catch(() => []),
  ]);
  const c = (known?.card ?? {}) as { company?: unknown; name?: unknown; jobTitle?: unknown; seo?: { city?: unknown; category?: unknown } }, biz = known?.business ?? {};
  const list = (shopFactsOf(site, [], about).products_on_website as { name: string; price: string; offer?: string }[] | undefined) ?? [];
  const cat = S(prof?.category, 40);
  return {
    name: S(c.company, 80) || S(prof?.name, 80) || S(c.name, 80), trade: S(c.seo?.category, 60) || (cat ? categoryOf(cat)?.en ?? cat : "") || S(c.jobTitle, 60), city: S(prof?.city, 60) || S(c.seo?.city, 60) || S(biz.city, 60),
    prices: list.slice(0, 40).map((p) => `${p.name}: ${p.price}${p.offer ? ` (${p.offer})` : ""}`).join("; "),
    owner: S(c.name, 80), phone: known?.pub.phone ?? "", address: known?.pub.address ?? "", email: known?.pub.email ?? "", website: "",
  };
}
export const webBiz = async (ownerId: string, about: string): Promise<WebBiz> => { const { name, trade, city, prices } = await writeBiz(ownerId, about); return { name, trade, city, prices }; };
