// Razorpay sends the customer here when the order of a website's cart is paid (the callback of the page made in api/shop/pay). What stands in
// the address is never the proof: when Razorpay's own signature is on it, Razorpay is asked whether that page is paid (lib/shop-pay-server.ts
// cameBack). Then the customer lands on their receipt, which says how it stands and goes on asking while it is not paid.
import { NextResponse } from "next/server";
import { cameBack, orderOf, receiptLink } from "@/lib/shop-pay-server";
import { SITE_URL } from "@/lib/site-url";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const x = (await cameBack(q).catch(() => null)) ?? (await orderOf(q.get("id") ?? "", q.get("t") ?? "").catch(() => null));
  return NextResponse.redirect(x ? receiptLink(x) : SITE_URL, 303);
}
