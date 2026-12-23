// A quotation's own link for the customer (owner, 24 Dec 2026: "sab banao" — the customer accepts a quotation on a link). The
// table has no token column, so the key is a signature of the quotation's id made with the server's secret. Server only.
import crypto from "node:crypto";
import { SITE_URL } from "@/lib/site-url";

const secret = () => process.env.LINK_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "";
/** 20 characters; "" when the server has no secret (then no link is given at all). */
export const quoteKey = (id: string) => (secret() && /^[0-9a-f-]{36}$/i.test(id) ? crypto.createHmac("sha256", secret()).update(`quote:${id.toLowerCase()}`).digest("base64url").slice(0, 20) : "");
export const quoteLink = (id: string) => { const k = quoteKey(id); return k ? `${SITE_URL}/q/${id}?k=${k}` : ""; };
export function quoteKeyOk(id: string, k: string): boolean {
  const want = quoteKey(id);
  return !!want && k.length === want.length && crypto.timingSafeEqual(Buffer.from(k), Buffer.from(want));
}
/** Today as an India day, "YYYY-MM-DD". */
export const istToday = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
