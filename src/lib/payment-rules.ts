// The small rules every payment path shares (pure: no database, no network — tested in payment-rules.test.mjs).
//   orderKind()       what a Razorpay ORDER was made for, read from the order's own notes (written by our server when the order
//                     was made). Never from payment.notes: the browser can set those at checkout.
//   paymentProblem()  does this payment really pay this order? ("" = yes)
//   webhookClass()    which Razorpay events mean what to us
//   packageApplied()  was a website package already set for this payment? (applyPackage writes the payment id into package_note)
//   withPaymentLock() one payment is worked on by one caller at a time in this process (verify and the webhook arrive together)
//   alertLine()       the one log line for money that was taken and not given
// Isomorphic: no 'server-only'.

export type OrderKind =
  | { kind: "flex"; code: string; ownerId: string }
  | { kind: "billing"; ownerId: string; plan: string; tier: string; card: boolean }
  | { kind: "credits"; ownerId: string; credits: string }
  | { kind: "advanced"; ownerId: string; growth: boolean }
  | { kind: "poster"; ownerId: string; plan: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i;
const str = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v) : "");

/** What this order buys and for which account, or null when it is not one of ours (a subscription's own invoice, a bill link …). */
export function orderKind(notes: unknown): OrderKind | null {
  const n = (notes && typeof notes === "object" && !Array.isArray(notes) ? notes : {}) as Record<string, unknown>;
  const flex = str(n.flex), owner = str(n.owner_id), user = str(n.user_id), plan = str(n.plan);
  if (flex) return UUID.test(owner) && /^[a-z0-9]{6,16}$/i.test(flex) ? { kind: "flex", code: flex, ownerId: owner } : null;
  // /api/billing/order: { plan, owner_id, saas?, card? }
  if (plan && UUID.test(owner)) {
    const card = plan === "card";
    return { kind: "billing", ownerId: owner, plan, tier: card ? "" : str(n.saas), card };
  }
  if (!UUID.test(user)) return null;
  if (str(n.product) === "advanced-site") return { kind: "advanced", ownerId: user, growth: str(n.growth) === "1" };
  if (str(n.credits)) return { kind: "credits", ownerId: user, credits: str(n.credits) };
  if (plan === "personal" || plan === "business") return { kind: "poster", ownerId: user, plan };
  return null;
}

/** The states in which Razorpay holds the customer's money for us (the same two /api/billing/verify has always taken). */
export const PAID_STATES = ["authorized", "captured"];

/** "" when `payment` pays `order` in full, else why not. Both are Razorpay's own objects (fetched, or from a signed webhook). */
export function paymentProblem(order: { id?: unknown; amount?: unknown; currency?: unknown } | null | undefined, payment: { order_id?: unknown; amount?: unknown; status?: unknown } | null | undefined, orderId: string): string {
  if (!order || !payment) return "order or payment not found";
  if (order.id !== undefined && String(order.id) !== orderId) return "not this order";
  if (String(payment.order_id ?? "") !== orderId) return "the payment is for another order";
  if (order.currency !== "INR") return "not in rupees";
  if (!Number.isFinite(Number(order.amount)) || Number(order.amount) <= 0 || Number(payment.amount) !== Number(order.amount)) return "the amount paid is not the order's amount";
  if (!PAID_STATES.includes(String(payment.status ?? ""))) return `the payment is ${String(payment.status ?? "unknown")}`;
  return "";
}

export type WebhookClass = "paid" | "subscription" | "refund" | "dispute" | "ignore";
/** payment.captured / order.paid finish an order; refunds and disputes are only written down and told to the admin; the rest is ignored. */
export function webhookClass(event: string): WebhookClass {
  if (event === "payment.captured" || event === "order.paid") return "paid";
  if (event.startsWith("subscription.")) return "subscription";
  if (event.startsWith("refund.")) return "refund";
  if (event.startsWith("payment.dispute.")) return "dispute";
  return "ignore";
}

/** Every event the webhook understands — the list to tick in the Razorpay dashboard (scripts/set-razorpay-webhook.sh prints it). */
export const WEBHOOK_EVENTS = [
  "payment.captured", "order.paid",
  "subscription.authenticated", "subscription.activated", "subscription.charged", "subscription.pending", "subscription.halted",
  "subscription.cancelled", "subscription.completed", "subscription.paused", "subscription.resumed", "subscription.updated",
  "refund.created", "refund.processed", "refund.failed",
  "payment.dispute.created", "payment.dispute.won", "payment.dispute.lost", "payment.dispute.closed", "payment.dispute.under_review", "payment.dispute.action_required",
] as const;

/** applyPackage() (lib/site-order-server.ts) writes "Paid online · <payment id>" into profiles.package_note. */
export const packageApplied = (packageNote: string | null | undefined, paymentId: string): boolean =>
  !!paymentId && typeof packageNote === "string" && packageNote.includes(paymentId);

const tails = new Map<string, Promise<unknown>>();
/** Runs `fn` after any earlier call for the same key in this process has ended (the app is one process: pm2 "neuraledge-app"). */
export function withPaymentLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const before = tails.get(key) ?? Promise.resolve();
  const run = before.then(fn, fn);
  const tail = run.then(() => undefined, () => undefined);
  tails.set(key, tail);
  void tail.then(() => { if (tails.get(key) === tail) tails.delete(key); });
  return run;
}

export type AlertCode = "PAID_NOT_GIVEN" | "REFUND" | "DISPUTE" | "PARTNER_NOT_TOLD";
export type AlertFacts = { paymentId: string; ownerId?: string | null; what: string; why: string; amountPaise?: number | null };
const one = (s: unknown, max: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);
/** One line, greppable: "[payment] PAID_NOT_GIVEN payment=pay_x account=<id> amount=2999.00 what=… why=…". */
export function alertLine(code: AlertCode, f: AlertFacts): string {
  const amount = typeof f.amountPaise === "number" && Number.isFinite(f.amountPaise) ? ` amount=${(f.amountPaise / 100).toFixed(2)}` : "";
  return `[payment] ${code} payment=${one(f.paymentId, 60) || "-"} account=${one(f.ownerId, 40) || "-"}${amount} what=${one(f.what, 120) || "-"} why=${one(f.why, 300) || "-"}`;
}
