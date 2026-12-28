// The customer's bill link → "Pay online": POST { id, t } → { url } — a Razorpay payment page for what is due, made with the
// SHOP's own Razorpay keys (lib/merchant-pay.ts). Public; the token in the bill link is the key.
import { NextResponse } from "next/server";
import { clientKey, rateLimited, sameOrigin } from "@/lib/api-security";
import { restAsService } from "@/lib/poster-server";
import { BILL_COLS, type BillRow } from "@/lib/mobile";
import { billLink, msSetup, shopOf } from "@/lib/mobile-server";
import { createBillLink } from "@/lib/merchant-pay";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  if (rateLimited(clientKey(request, "mb-pay"), 8, 10 * 60_000)) return NextResponse.json({ error: "Please try again in a few minutes." }, { status: 429 });
  const b = (await request.json().catch(() => ({}))) as { id?: unknown; t?: unknown };
  const id = String(b.id ?? ""), t = String(b.t ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id) || !/^[0-9a-f]{16,40}$/i.test(t)) return NextResponse.json({ error: "Bill not found." }, { status: 404 });
  const bill = (await restAsService<BillRow[]>(`ms_bills?id=eq.${id}&token=eq.${t}&select=${BILL_COLS}&limit=1`)).data?.[0];
  if (!bill) return NextResponse.json({ error: "Bill not found." }, { status: 404 });
  const setup = await msSetup(bill.owner_id).catch(() => null);
  if (!setup) return NextResponse.json({ error: "Could not open the payment page. Please try again, or pay by UPI." }, { status: 503 });
  const shop = await shopOf(bill.owner_id, setup);
  const back = billLink(bill).replace(`/mb/${bill.id}?t=`, `/api/mb/paid?id=${bill.id}&t=`);
  const r = await createBillLink(bill, shop, back);
  return r.ok ? NextResponse.json({ url: r.url }) : NextResponse.json({ error: r.error }, { status: 400 });
}
