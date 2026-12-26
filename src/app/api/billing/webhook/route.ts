// Razorpay → Shubhora: everything Razorpay tells us after (or instead of) the checkout.
//
//   Razorpay Dashboard → Account & Settings → Webhooks → https://shubhora.com/api/billing/webhook
//   events to tick (the full list is WEBHOOK_EVENTS in src/lib/payment-rules.ts; scripts/set-razorpay-webhook.sh prints it):
//     payment.captured, order.paid                 a paid ORDER is finished here when the browser never came back
//     subscription.*                               autopay mandates (charged, activated, authenticated, pending, halted, …)
//     refund.*, payment.dispute.*                  written down and told to the admin — nothing is taken back by the app
//   secret: RAZORPAY_WEBHOOK_SECRET in the server's .env.local (scripts/set-razorpay-webhook.sh sets both sides up)
//
// payment.captured / order.paid: the ORDER is fetched from Razorpay by the payment's order_id, and the order's own notes and
// amount (written by our server) decide what is given — V-Card renewal, Starter / Pro month, credit pack, Premium upgrade,
// /pay/<code> (plans, single services, website packages, advance). Never payment.notes: a browser can set those at checkout.
// The same idempotent functions as the checkout's verify are called (src/lib/payment-apply.ts), so one payment gives once.
//
// subscription.charged = a monthly debit went through → one more month of Growth + partner BV (applyAutopayCharge,
// counted once even if Razorpay sends the event again). Every event also stores the mandate's state, so we always know
// the truth (active, stopped from the UPI app, failing …). A debit that fails simply adds no month — the plan ends as usual.
// Answers 200 for what it has understood or safely ignored (unknown events too) — Razorpay retries anything else.
import crypto from "node:crypto";
import { AUTOPAY_TIER, applyAutopayCharge, saveAutopay } from "@/lib/autopay";
import { finishPaidOrder, recordReversal } from "@/lib/payment-apply";
import { webhookClass } from "@/lib/payment-rules";

type Entity = Record<string, unknown> & { id?: string; notes?: Record<string, string> | null };
type Event = { event?: string; payload?: { subscription?: { entity?: Entity }; payment?: { entity?: Entity }; refund?: { entity?: Entity }; dispute?: { entity?: Entity } } };

export async function POST(request: Request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET ?? "";
  if (!secret) return Response.json({ error: "webhook not configured" }, { status: 503 });
  const raw = await request.text();
  const sig = request.headers.get("x-razorpay-signature") ?? "";
  const expected = crypto.createHmac("sha256", secret).update(raw).digest("hex");
  const got = Buffer.from(sig), want = Buffer.from(expected);
  if (!sig || got.length !== want.length || !crypto.timingSafeEqual(got, want)) {
    return Response.json({ error: "invalid signature" }, { status: 400 });
  }

  let ev: Event;
  try { ev = JSON.parse(raw) as Event; } catch { return Response.json({ ok: true, ignored: "bad json" }); }
  const name = String(ev.event ?? "");
  const cls = webhookClass(name);
  if (cls === "ignore") return Response.json({ ok: true, ignored: name || "no event" });
  // A paid order (any kind) whose own verify never arrived (phone closed) — or arrives at the same moment: given once either way.
  if (cls === "paid") {
    try {
      const a = await finishPaidOrder(ev.payload?.payment?.entity);
      return Response.json({ event: name, ...a.body }, { status: a.status });
    } catch (e) {
      console.error("[payment] webhook could not finish an order", name, ev.payload?.payment?.entity?.id, e instanceof Error ? e.message : e);
      return Response.json({ error: "temporary failure" }, { status: 500 }); // Razorpay tries again
    }
  }
  // A refund or a dispute: recorded and told to the admin; a person decides what to take back.
  if (cls === "refund" || cls === "dispute") {
    const a = await recordReversal(cls, name, cls === "refund" ? ev.payload?.refund?.entity : ev.payload?.dispute?.entity).catch((e) => { console.error("[payment] webhook could not record", name, e instanceof Error ? e.message : e); return { status: 200, body: { ok: true, event: name, recorded: false } }; });
    return Response.json(a.body, { status: a.status });
  }
  const sub = ev.payload?.subscription?.entity;
  if (!name.startsWith("subscription.") || !sub?.id) return Response.json({ ok: true, ignored: name || "no event" });
  const owner = String(sub.notes?.owner_id ?? "");
  if (!owner || String(sub.notes?.saas ?? "") !== AUTOPAY_TIER) return Response.json({ ok: true, ignored: "not a Shubhora autopay" });

  try {
    await saveAutopay({
      id: String(sub.id), owner_id: owner, status: String(sub.status ?? name.split(".")[1]),
      charge_at: typeof sub.charge_at === "number" ? sub.charge_at : null,
      paid_count: typeof sub.paid_count === "number" ? sub.paid_count : undefined,
    });

    if (name === "subscription.charged") {
      const pay = ev.payload?.payment?.entity;
      if (pay?.id && ["captured", "authorized"].includes(String(pay.status))) {
        const res = await applyAutopayCharge(owner, { paymentId: String(pay.id), subscriptionId: String(sub.id), amount: Number(pay.amount), premium: String(sub.notes?.premium ?? "") === "1" });
        return Response.json({ ok: true, event: name, applied: res.applied, reason: res.reason });
      }
    }

    return Response.json({ ok: true, event: name });
  } catch (e) {
    console.error("[autopay] webhook failed", name, sub.id, e);
    return Response.json({ error: "temporary failure" }, { status: 500 }); // Razorpay tries again
  }
}
