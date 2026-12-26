// Buy credits in-app (Razorpay). GET → the packs this user can buy (subscribers get the cheaper list);
// POST {pack} → order; POST {orderId,paymentId,signature,pack} → verify + grant.
import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { userFromRequest, restAsService } from "@/lib/poster-server";
import { applyCreditPack, packOfOrder } from "@/lib/payment-apply";
import { paymentProblem } from "@/lib/payment-rules";
import { packsFor } from "@/lib/media/ad-pricing";
const KEY = process.env.RAZORPAY_KEY_ID ?? "", SECRET = process.env.RAZORPAY_KEY_SECRET ?? "";
/** Subscribed = trial or paid plan still running (profiles), which earns the cheaper credit price. */
async function isSubscribed(userId: string): Promise<boolean> {
  const r = await restAsService<{ plan: string | null; plan_expires_at: string | null; saas_expires_at: string | null }[]>(`profiles?id=eq.${userId}&select=plan,plan_expires_at,saas_expires_at`);
  const p = r.data?.[0];
  const until = Math.max(...[p?.plan_expires_at, p?.saas_expires_at].map((d) => (d ? new Date(d).getTime() : 0)));
  return !!p && p.plan !== "free" && until > Date.now();
}

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const subscribed = await isSubscribed(me.id);
  return NextResponse.json({ subscribed, packs: packsFor(subscribed).map((p) => ({ credits: p.credits, paise: p.paise })) });
}

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  if (!KEY || !SECRET) return NextResponse.json({ error: "not_configured", message: "Online payment is being set up — WhatsApp par credits lein." }, { status: 503 });
  const b = await request.json().catch(() => ({}));
  const auth = "Basic " + Buffer.from(`${KEY}:${SECRET}`).toString("base64");
  if (!b.paymentId) {
    const pack = packsFor(await isSubscribed(me.id)).find((p) => p.credits === Number(b.pack));
    if (!pack) return NextResponse.json({ error: "bad pack" }, { status: 400 });
    const r = await fetch("https://api.razorpay.com/v1/orders", { method: "POST", headers: { Authorization: auth, "Content-Type": "application/json" }, body: JSON.stringify({ amount: pack.paise, currency: "INR", receipt: `cr-${me.id.slice(0, 8)}-${Date.now()}`, notes: { user_id: me.id, credits: String(pack.credits) } }) }).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (!r || !j) return NextResponse.json({ error: "Could not reach the payment service. Please try again." }, { status: 502 });
    if (!r.ok) return NextResponse.json({ error: j.error?.description ?? "order failed" }, { status: 502 });
    return NextResponse.json({ orderId: j.id, amount: j.amount, currency: j.currency, keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || KEY, credits: pack.credits });
  }
  const { orderId, paymentId, signature } = b;
  if (typeof orderId !== "string" || typeof paymentId !== "string" || !orderId || !paymentId) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const want = crypto.createHmac("sha256", SECRET).update(`${orderId}|${paymentId}`).digest("hex");
  if (typeof signature !== "string" || Buffer.byteLength(signature) !== want.length || !crypto.timingSafeEqual(Buffer.from(want), Buffer.from(signature))) return NextResponse.json({ error: "bad signature" }, { status: 400 });
  // The order AND the payment as Razorpay holds them: the payment must be for this order, for its amount, and in a paid state
  // (as /api/billing/verify asks) — a signature alone says only that the two ids belong together.
  const get = (path: string) => fetch(`https://api.razorpay.com/v1/${path}`, { headers: { Authorization: auth } }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const [o, pay] = await Promise.all([get(`orders/${encodeURIComponent(orderId)}`), get(`payments/${encodeURIComponent(paymentId)}`)]);
  if (!o || !pay) return NextResponse.json({ error: "Could not reach the payment service. Please try again." }, { status: 502 });
  // The pack is the one the ORDER was made for (its notes and amount), not today's price list: a plan that ran out
  // (or began) between paying and verifying must not turn a paid order into "order mismatch".
  const pack = packOfOrder(o.notes?.credits, o.amount);
  if (o.notes?.user_id !== me.id || !pack || paymentProblem(o, pay, orderId)) return NextResponse.json({ error: "order mismatch" }, { status: 400 });
  // Given once per payment (the ledger keeps the payment id) — by this call or by the webhook, whichever comes first.
  const r = await applyCreditPack(me.id, { credits: pack.credits, amount: pack.paise, paymentId });
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 500 });
  return NextResponse.json({ ok: true, credits: pack.credits });
}
