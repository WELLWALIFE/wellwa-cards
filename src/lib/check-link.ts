// A lead's own Google check link (owner, 13 Dec 2026: "agent link bheje, saamne wala khud test kare — faith hoga; naam fill karne ki
// zaroorat na ho; agent help kare"). The link carries the lead, signed, so the page knows who it is for: no name or number to type,
// the report lands on that lead in the CRM and the agent it is assigned to is told at once. Server only.
import crypto from "node:crypto";
import { SITE_URL } from "@/lib/site-url";

const secret = () => process.env.LINK_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const sign = (id: string) => crypto.createHmac("sha256", secret()).update(`gcheck:${id}`).digest("base64url").slice(0, 16);
const short = (id: string) => Buffer.from(id.replace(/-/g, ""), "hex").toString("base64url");
const long = (s: string) => { const h = Buffer.from(s, "base64url").toString("hex"); return h.length === 32 ? `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}` : ""; };

/** `<22-char lead id>.<16-char signature>` — short enough for a WhatsApp message. Empty when the server has no secret. */
export function checkToken(leadId: string): string {
  if (!secret() || !/^[0-9a-f-]{36}$/i.test(leadId)) return "";
  return `${short(leadId.toLowerCase())}.${sign(leadId.toLowerCase())}`;
}
/** The lead id in a token, or null when it was not made here. */
export function leadOfToken(token: string): string | null {
  if (!secret() || typeof token !== "string" || token.length > 60) return null;
  const [a, sig] = token.split(".");
  if (!a || !sig) return null;
  const id = long(a);
  if (!id) return null;
  const want = sign(id);
  if (sig.length !== want.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want))) return null;
  return id;
}
export const checkLinkFor = (leadId: string) => { const t = checkToken(leadId); return t ? `${SITE_URL}/google-check?l=${t}` : `${SITE_URL}/google-check`; };
export const CHECK_TASK = "Google check: help them run it";
