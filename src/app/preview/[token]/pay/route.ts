// /preview/<token>/pay — "Pay and go live" from the preview (its banner, the WhatsApp reminder, the sales executive on the customer's
// phone): no login needed. Opens the payment of the preview's plan — the owner's open package link FOR THAT PLAN if there is one (their own, or one
// Shubhora / the franchise made), else a new one of their own at the list price — on the usual /pay/<code> page. Paid: the live website.
import { NextResponse } from "next/server";
import { restAsService } from "@/lib/poster-server";
import { clientIp, rateLimited } from "@/lib/api-security";
import { createRequest, isOpen } from "@/lib/payments-server";
import { payLink, type PaymentRequest } from "@/lib/payments";
import { SITE_PKG, isSitePkg, pkgNote, pkgOfNote, type SitePkg } from "@/lib/site-order";
import { previewRowByToken } from "@/lib/site-preview-db";
import { myCard } from "@/lib/site-server";
import { SITE_URL } from "@/lib/site-url";

export const dynamic = "force-dynamic";

const noindex = (res: NextResponse) => { res.headers.set("X-Robots-Tag", "noindex, nofollow"); res.headers.set("Cache-Control", "no-store"); return res; };

export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (rateLimited(`preview-pay:${clientIp(request)}`, 30, 60 * 60_000)) return noindex(NextResponse.json({ error: "Too many tries. Please wait a little." }, { status: 429 }));
  const row = await previewRowByToken(token);
  if (!row) return noindex(NextResponse.redirect(SITE_URL, 302));
  if (row.paid_at) {
    const card = await myCard(row.user_id).catch(() => null);
    return noindex(NextResponse.redirect(card ? `${SITE_URL}/c/${card.username}` : SITE_URL, 302));
  }
  const plan: SitePkg = isSitePkg(row.plan) ? row.plan : "site_standard";
  const rows = (await restAsService<PaymentRequest[]>(`payment_requests?owner_id=eq.${row.user_id}&kind=eq.custom&status=eq.open&order=created_at.desc&limit=20&select=*`)).data;
  const open = (Array.isArray(rows) ? rows : []).filter((r) => {
    const k = pkgOfNote(r.note);
    return !!k && isOpen(r) && r.amount_paise >= SITE_PKG[k].amount && (r.created_role === "self" ? r.amount_paise === SITE_PKG[k].amount : r.created_role === "admin" || r.created_role === "franchise");
  });
  // Only a link for the preview's own plan — never another plan's (a new one of the right plan is made instead).
  const have = open.find((r) => pkgOfNote(r.note) === plan);
  if (have) return noindex(NextResponse.redirect(payLink(have.code), 302));
  const made = await createRequest({ ownerId: row.user_id, createdBy: row.user_id, createdRole: "self", kind: "custom", amountPaise: SITE_PKG[plan].amount, title: SITE_PKG[plan].title, note: pkgNote(plan) });
  if (!made.ok) return noindex(NextResponse.redirect(`${SITE_URL}/poster/site/order`, 302));
  return noindex(NextResponse.redirect(payLink(made.request.code), 302));
}
