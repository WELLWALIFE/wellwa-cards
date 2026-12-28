// Razorpay sends the customer here when the order of a website's cart is paid (the callback of the page made in api/shop/pay). What stands in
// the address is never the proof: when Razorpay's own signature is on it, Razorpay is asked whether that page is paid (lib/shop-pay-server.ts
// cameBack). Then the customer lands on their receipt, whatever came of that: it says how it stands and goes on asking while it is not paid,
// also when the database has no answer at this moment. Somebody who has just paid never lands on a page that knows nothing of it.
import { NextResponse } from "next/server";
import { cameBack, orderForm, receiptLink } from "@/lib/shop-pay-server";
import { SITE_URL } from "@/lib/site-url";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams, id = q.get("id") ?? "", token = q.get("t") ?? "";
  await cameBack(q).catch((e) => console.error("[shop-pay] coming back:", (e as Error)?.message));
  return NextResponse.redirect(orderForm(id, token) ? receiptLink({ id, token }) : SITE_URL, 303);
}
