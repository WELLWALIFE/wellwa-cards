// Razorpay sends the customer here after a bill's online payment (the callback of the link made in api/mb/pay). What Razorpay puts in
// the address is not trusted by itself: lib/merchant-pay.ts asks Razorpay, with the shop's own keys, whether that link is paid and
// for this bill. Then the customer lands back on their bill.
import { NextResponse } from "next/server";
import { settleBillLink } from "@/lib/merchant-pay";
import { SITE_URL } from "@/lib/site-url";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const id = q.get("id") ?? "", t = q.get("t") ?? "", link = q.get("razorpay_payment_link_id") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id) || !/^[0-9a-f]{16,40}$/i.test(t)) return NextResponse.redirect(SITE_URL, 303);
  const ok = await settleBillLink(id, t, link).catch(() => false);
  return NextResponse.redirect(`${SITE_URL}/mb/${id}?t=${t}&paid=${ok ? 1 : 0}`, 303);
}
