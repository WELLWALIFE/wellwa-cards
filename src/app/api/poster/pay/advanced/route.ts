// Advanced website (Rs 5,999, owner 15-16 Oct 2026). Flags are documented in src/lib/advanced-access.ts:
// ADVANCED_SITE_OPEN=1 lets reviewers in free; ADVANCED_SITE_SELL=1 lets the order be created (default: closed, 503).
// GET → {allowed, reason, price, openForReview}; POST {} → Razorpay order; POST {orderId,paymentId,signature} → verify + grant.
import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { userFromRequest } from "@/lib/poster-server";
import { advancedOrderOk, applyAdvancedUpgrade } from "@/lib/payment-apply";
import { paymentProblem } from "@/lib/payment-rules";
import { advancedPriceFor, isAdvancedAllowed, readAdvancedMeta } from "@/lib/advanced-access";
const KEY = process.env.RAZORPAY_KEY_ID ?? "", SECRET = process.env.RAZORPAY_KEY_SECRET ?? "";
const PRODUCT = "advanced-site";

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const a = await isAdvancedAllowed(me.id);
  const pr = await advancedPriceFor(me.token);
  const triesLeft = a.allowed ? (await readAdvancedMeta(me.id))?.triesLeft : undefined;
  return NextResponse.json({ allowed: a.allowed, reason: a.reason ?? null, price: pr.rupees, growth: pr.growth, triesLeft, openForReview: process.env.ADVANCED_SITE_OPEN === "1", selling: process.env.ADVANCED_SITE_SELL === "1" });
}

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const b = await request.json().catch(() => ({}));
  const verifying = !!b.paymentId;
  // Closed until the owner has reviewed the feature. A payment already made is still verified below, so money taken is never orphaned.
  if (!verifying && process.env.ADVANCED_SITE_SELL !== "1") return NextResponse.json({ error: "advanced_closed" }, { status: 503 });
  if (!KEY || !SECRET) return NextResponse.json({ error: "not_configured", message: "Online payment is being set up — WhatsApp par sampark karein." }, { status: 503 });
  const auth = "Basic " + Buffer.from(`${KEY}:${SECRET}`).toString("base64");
  if (!verifying) {
    const have = await readAdvancedMeta(me.id);
    // lookup failed: do not open a second order for someone who may have paid already
    if (have === undefined) return NextResponse.json({ error: "Please try again in a moment." }, { status: 503 });
    if (have?.paid === true) return NextResponse.json({ error: "already_paid" }, { status: 409 });
    // amount is fixed here on the server (the difference for a running Growth plan); nothing the client sends is used
    const pr = await advancedPriceFor(me.token);
    // Premium is a subscription (first month 5,999, then 2,999): only a running Standard customer pays the 3,000 difference as a one-off here.
    if (!pr.growth) return NextResponse.json({ error: "premium_subscribe" }, { status: 402 });
    const r = await fetch("https://api.razorpay.com/v1/orders", { method: "POST", headers: { Authorization: auth, "Content-Type": "application/json" }, body: JSON.stringify({ amount: pr.paise, currency: "INR", receipt: `adv-${me.id.slice(0, 8)}-${Date.now()}`, notes: { user_id: me.id, product: PRODUCT, ...(pr.growth ? { growth: "1" } : {}) } }) }).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (!r || !j) return NextResponse.json({ error: "Could not reach the payment service. Please try again." }, { status: 502 });
    if (!r.ok) return NextResponse.json({ error: j.error?.description ?? "order failed" }, { status: 502 });
    return NextResponse.json({ orderId: j.id, amount: j.amount, currency: j.currency, keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || KEY, price: pr.rupees, growth: pr.growth });
  }
  const { orderId, paymentId, signature } = b;
  if (typeof orderId !== "string" || typeof paymentId !== "string") return NextResponse.json({ error: "bad request" }, { status: 400 });
  const want = crypto.createHmac("sha256", SECRET).update(`${orderId}|${paymentId}`).digest("hex");
  if (typeof signature !== "string" || Buffer.byteLength(signature) !== want.length || !crypto.timingSafeEqual(Buffer.from(want), Buffer.from(signature))) return NextResponse.json({ error: "bad signature" }, { status: 400 });
  // The order AND the payment as Razorpay holds them: the payment must be for this order, for its amount, and in a paid state
  // (as /api/billing/verify asks).
  const get = (path: string) => fetch(`https://api.razorpay.com/v1/${path}`, { headers: { Authorization: auth } }).then((r) => (r.ok ? r.json() : null)).catch(() => undefined);
  const [o, pay] = await Promise.all([get(`orders/${encodeURIComponent(orderId)}`), get(`payments/${encodeURIComponent(paymentId)}`)]);
  if (o === undefined || pay === undefined) return NextResponse.json({ error: "Could not reach the payment service. Please try again." }, { status: 502 });
  if (!o || !pay || o.notes?.user_id !== me.id || o.notes?.product !== PRODUCT || !advancedOrderOk(Number(o.amount), o.notes?.growth === "1") || paymentProblem(o, pay, orderId)) return NextResponse.json({ error: "order mismatch" }, { status: 400 });
  // Given once per payment — by this call or by the webhook, whichever comes first (src/lib/payment-apply.ts). A grant that
  // fails is told to the admin there: the money is taken.
  const r = await applyAdvancedUpgrade(me.id, { amount: Number(o.amount), paymentId });
  if (!r.ok) return NextResponse.json({ error: r.busy ? "Please try again in a moment." : "grant failed", message: r.error }, { status: r.busy ? 503 : 500 });
  return NextResponse.json(r.replayed ? { ok: true, already: true } : { ok: true });
}
