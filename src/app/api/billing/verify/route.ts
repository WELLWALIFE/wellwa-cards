// Verify a Razorpay payment server-side (signature, then the order and the payment as Razorpay holds them) and give what
// was paid for. The giving itself is applyBillingOrder (src/lib/payment-apply.ts) — the same function the webhook calls when the
// browser never comes back here, so one payment is given once whichever arrives first.

import crypto from "node:crypto";
import Razorpay from "razorpay";
import { razorpayConfigured } from "@/lib/billing";
import { requireUser, sameOrigin } from "@/lib/api-security";
import { applyBillingOrder, billingPrice } from "@/lib/payment-apply";
import { paymentAlert } from "@/lib/payment-alert";
import { orderKind, paymentProblem } from "@/lib/payment-rules";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ ok: false }, { status: 403 });
  const session = await requireUser();
  if (!session) return Response.json({ ok: false, error: "sign in required" }, { status: 401 });
  const body = (await request.json()) as {
    razorpay_order_id?: string;
    razorpay_payment_id?: string;
    razorpay_signature?: string;
  };

  if (!razorpayConfigured()) {
    return Response.json({ ok: false, error: "Payments are not configured." }, { status: 503 });
  }

  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = body;
  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    return Response.json({ ok: false, error: "missing fields" }, { status: 400 });
  }

  const expected = crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET!)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest("hex");

  const want = Buffer.from(expected), got = Buffer.from(String(razorpay_signature));
  if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) {
    return Response.json({ ok: false, error: "invalid signature" }, { status: 400 });
  }

  try {
    const razorpay = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID!,
      key_secret: process.env.RAZORPAY_KEY_SECRET!,
    });
    const [order, payment] = await Promise.all([
      razorpay.orders.fetch(razorpay_order_id),
      razorpay.payments.fetch(razorpay_payment_id),
    ]);
    const k = orderKind(order.notes);
    const amount = Number(order.amount);
    if (!k || k.kind !== "billing" || k.ownerId !== session.user.id || paymentProblem(order, payment, razorpay_order_id)) {
      return Response.json({ ok: false, error: "payment details do not match" }, { status: 400 });
    }
    const price = billingPrice(k);
    if (!price || amount !== price.amount) {
      // The signature is Razorpay's and the order is this account's own: the money is taken, only the price is not today's. Said aloud.
      await paymentAlert("PAID_NOT_GIVEN", { paymentId: razorpay_payment_id, ownerId: session.user.id, amountPaise: amount, what: `${k.plan} (billing order)`, why: `the order's amount is not today's price${price ? ` (${price.amount / 100})` : " (unknown plan)"}` });
      return Response.json({ ok: false, error: "payment details do not match" }, { status: 400 });
    }
    const r = await applyBillingOrder(session.user.id, { card: k.card, tier: k.tier, plan: k.plan, amount, orderId: razorpay_order_id, paymentId: razorpay_payment_id });
    if (!r.ok) return Response.json({ ok: false, error: r.error }, { status: 500 });
    return Response.json({ ok: true, paymentId: razorpay_payment_id, plan: k.card ? "card" : k.tier ? `saas:${k.tier}` : k.plan, result: r.data ?? null });
  } catch (error) {
    return Response.json({ ok: false, error: error instanceof Error ? error.message : "verification failed" }, { status: 500 });
  }
}
