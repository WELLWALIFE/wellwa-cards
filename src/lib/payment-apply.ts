import "server-only";
// What a paid Razorpay ORDER gives, in one place — called by the checkout's verify routes AND by the webhook
// (api/billing/webhook), so a customer whose phone never came back after paying still gets what they paid for.
//   applyBillingOrder()    V-Card renewal, a Starter / Pro month (and an order of the old card plans made before they were closed)
//   applyCreditPack()      a credit pack
//   applyAdvancedUpgrade() the Premium website (the Standard → Premium difference)
//   finishPaidOrder()      the webhook's way in: the ORDER is fetched from Razorpay by the payment's order_id and its own notes
//                          and amount decide what is given — never payment.notes, which a browser can set at checkout
//   recordReversal()       a refund / dispute: nothing is taken back by the app; it is written down and the admin is told
// Each apply is safe to call twice for one payment (the database refuses the second line), one payment is worked on by one
// caller at a time (withPaymentLock), and money taken that cannot be given always ends in paymentAlert("PAID_NOT_GIVEN").
import Razorpay from "razorpay";
import { restAsService } from "@/lib/poster-server";
import { CARD_RENEWAL, PLAN_PRICE, SAAS_PLANS, type PaidPlan, type SaasTier } from "@/lib/billing";
import { ADVANCED_PRICE_PAISE, ADVANCED_UPGRADE_PAISE, grantAdvanced, readAdvancedMeta } from "@/lib/advanced-access";
import { franchiseEarning } from "@/lib/franchise-server";
import { notify } from "@/lib/notify";
import { packsFor } from "@/lib/media/ad-pricing";
import { paymentAlert } from "@/lib/payment-alert";
import { orderKind, paymentProblem, withPaymentLock, type WebhookClass } from "@/lib/payment-rules";
import { requestByCode, settleRequest, tellPartner } from "@/lib/payments-server";

export type Applied = { ok: true; replayed: boolean; data?: Record<string, unknown> | null } | { ok: false; error: string };

const rzp = () => new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID!, key_secret: process.env.RAZORPAY_KEY_SECRET! });
const rupees = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN")}`;

/* ---------------- /api/billing/order: card renewal, Starter / Pro month ---------------- */

export type BillingWhat = { card: boolean; tier: string; plan: string };
/** The price an order of this kind must carry (own keys only: "toString" is not a plan). */
export function billingPrice(w: BillingWhat): { amount: number; label: string } | null {
  if (w.card) return CARD_RENEWAL;
  if (w.tier) return Object.hasOwn(SAAS_PLANS, w.tier) ? SAAS_PLANS[w.tier as SaasTier] : null;
  return Object.hasOwn(PLAN_PRICE, w.plan) ? PLAN_PRICE[w.plan as PaidPlan] : null;
}

export function applyBillingOrder(userId: string, o: BillingWhat & { amount: number; orderId: string; paymentId: string }): Promise<Applied> {
  return withPaymentLock(o.paymentId, async () => {
    const what = o.card ? "V-Card renewal" : o.tier ? `${o.tier} plan, 1 month` : `${o.plan} plan, 1 month`;
    const body = { p_user: userId, p_ref: o.paymentId, p_order_ref: o.orderId, p_amount: o.amount };
    const r = o.card
      ? await restAsService<Record<string, unknown>>("rpc/apply_card_renewal", { method: "POST", body: JSON.stringify(body) })
      : o.tier
      ? await restAsService<Record<string, unknown>>("rpc/apply_saas_payment", { method: "POST", body: JSON.stringify({ ...body, p_tier: o.tier, p_credits: SAAS_PLANS[o.tier as SaasTier]?.credits ?? 0 }) })
      : await restAsService<Record<string, unknown>>("rpc/apply_verified_payment", { method: "POST", body: JSON.stringify({ ...body, p_plan: o.plan }) });
    if (!r.ok) {
      await paymentAlert("PAID_NOT_GIVEN", { paymentId: o.paymentId, ownerId: userId, amountPaise: o.amount, what, why: `the database answered ${r.status} ${r.text.slice(0, 200)}` });
      return { ok: false, error: "Your payment is received, but the plan could not be switched on yet. Shubhora has been told and will set it." };
    }
    const data = r.data ?? null;
    // A payment already applied (the same verify sent twice, a page reload, the webhook after the browser) is not reported or announced again.
    const replayed = data?.replayed === true;
    // Every account is a partner account: the payment turns their ID green (or renews it) and pays the team.
    // A ₹1,499 V-Card renewal is NOT reported: BV comes only from Growth (owner's call, 27 Sep 2026).
    if (o.tier && !o.card && !replayed) await tellPartner(userId, { totalPaise: o.amount, tier: o.tier, ref: o.paymentId });
    // The user's franchise (if any) earns its commission on every payment, once (its ledger refuses a second line for a payment).
    await franchiseEarning(userId, { paise: o.amount, ref: o.paymentId, what: o.card ? "V-Card renewal" : o.tier || o.plan });
    const until = o.card && data?.expires ? new Date(String(data.expires)).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : "";
    if (!replayed) await notify(userId, "payment", o.card
      ? { title: "V-Card renewed", body: `Thank you. Your V-Card is active${until ? ` till ${until}` : " for one more year"}.`, path: "/poster/plan", ref: o.paymentId }
      : { title: "Payment received", body: "Thank you. Your Shubhora plan is active.", path: "/settings", ref: o.paymentId }).catch(() => undefined);
    return { ok: true, replayed, data };
  });
}

/* ---------------- credit packs ---------------- */

/** The pack an order was made for (its notes and amount), from either price list: a plan that ran out between paying and verifying
 *  must not turn a paid order into a mismatch. */
export const packOfOrder = (credits: unknown, amount: unknown) =>
  [...packsFor(true), ...packsFor(false)].find((p) => String(p.credits) === String(credits ?? "") && p.paise === Number(amount)) ?? null;

export function applyCreditPack(userId: string, o: { credits: number; amount: number; paymentId: string }): Promise<Applied> {
  return withPaymentLock(o.paymentId, async () => {
    const notGiven = async (why: string): Promise<Applied> => {
      await paymentAlert("PAID_NOT_GIVEN", { paymentId: o.paymentId, ownerId: userId, amountPaise: o.amount, what: `${o.credits} credits`, why });
      return { ok: false, error: "Your payment is received, but the credits could not be added yet. Shubhora has been told and will add them." };
    };
    // One line per payment in the ledger: the second call finds it and adds nothing.
    const dup = await restAsService<{ id: string }[]>(`credit_ledger?reason=eq.purchase&ref=eq.${encodeURIComponent(o.paymentId)}&select=id&limit=1`);
    if (!dup.ok) return notGiven(`the credit ledger could not be read (${dup.status})`);
    if (dup.data?.length) return { ok: true, replayed: true };
    const g = await restAsService("rpc/grant_credits", { method: "POST", body: JSON.stringify({ p_user: userId, p_amount: o.credits, p_reason: "purchase", p_ref: o.paymentId }) });
    // 409 = the database's own "one purchase line per payment" (migration 0072) refused a second copy: it is there already.
    if (!g.ok && g.status === 409) return { ok: true, replayed: true };
    if (!g.ok) return notGiven(`grant_credits answered ${g.status} ${g.text.slice(0, 200)}`);
    return { ok: true, replayed: false };
  });
}

/* ---------------- the Premium website (Standard → Premium difference) ---------------- */

export const advancedOrderOk = (amount: number, growthNote: boolean) =>
  [ADVANCED_PRICE_PAISE, ADVANCED_UPGRADE_PAISE].includes(amount) && (amount !== ADVANCED_UPGRADE_PAISE || growthNote);

export function applyAdvancedUpgrade(userId: string, o: { amount: number; paymentId: string }): Promise<Applied & { busy?: boolean }> {
  return withPaymentLock(o.paymentId, async () => {
    const notGiven = async (why: string): Promise<Applied> => {
      await paymentAlert("PAID_NOT_GIVEN", { paymentId: o.paymentId, ownerId: userId, amountPaise: o.amount, what: "Premium website", why });
      return { ok: false, error: "Your payment is received, but the Premium website could not be opened yet. Shubhora has been told and will open it." };
    };
    // idempotent: the same payment (or an account already paid) never re-grants or resets the tries
    const meta = await readAdvancedMeta(userId);
    if (meta === undefined) return { ...(await notGiven("the account could not be read (auth admin)")), busy: true };
    if (meta?.paid === true) {
      // Paid already by ANOTHER payment: this one bought nothing — a person must refund it or give something for it.
      if (meta.paymentId && meta.paymentId !== o.paymentId && meta.paymentId !== "package") {
        const mine = await restAsService<{ id: string }[]>(`credit_ledger?reason=eq.advanced-site&ref=eq.${encodeURIComponent(o.paymentId)}&select=id&limit=1`);
        if (mine.ok && !mine.data?.length) await paymentAlert("PAID_NOT_GIVEN", { paymentId: o.paymentId, ownerId: userId, amountPaise: o.amount, what: "Premium website", why: `the account already has the Premium website from ${meta.paymentId}: this second payment gave nothing` });
      }
      return { ok: true, replayed: true };
    }
    const dup = await restAsService<{ id: string }[]>(`credit_ledger?reason=eq.advanced-site&ref=eq.${encodeURIComponent(o.paymentId)}&select=id`);
    if (!dup.data?.length) {
      // audit row only (delta 0, no credits move); best effort, the metadata below is the entitlement
      await restAsService("credit_ledger", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ user_id: userId, delta: 0, reason: "advanced-site", ref: o.paymentId }) }).catch(() => null);
    }
    if (!(await grantAdvanced(userId, o.paymentId))) return notGiven("grantAdvanced failed (auth admin)");
    // Partner Plan v3: the Standard → Premium difference is an upgrade on the partner side too (1 PV more into the tree,
    // the daily cap doubles). Never a failed payment: the website is already granted.
    if (o.amount === ADVANCED_UPGRADE_PAISE) await tellPartner(userId, { totalPaise: o.amount, tier: "upgrade", ref: o.paymentId });
    await franchiseEarning(userId, { paise: o.amount, ref: o.paymentId, what: "Premium website" });
    return { ok: true, replayed: false };
  });
}

/* ---------------- the webhook ---------------- */

type PayEntity = { id?: unknown; order_id?: unknown; amount?: unknown; status?: unknown };
export type HookAnswer = { status: number; body: Record<string, unknown> };

/** payment.captured / order.paid: finish the order this payment paid, whatever kind it is. 200 = done, already done, or not ours;
 *  500 = could not be given just now (Razorpay sends it again, and the next try finishes it). */
export async function finishPaidOrder(pay: PayEntity | null | undefined): Promise<HookAnswer> {
  const paymentId = String(pay?.id ?? ""), orderId = String(pay?.order_id ?? "");
  if (!paymentId || !orderId) return { status: 200, body: { ok: true, ignored: "no order behind this payment" } };
  // The order as Razorpay holds it: its notes were written by our server when the order was made.
  const order = await rzp().orders.fetch(orderId);
  const k = orderKind(order.notes);
  if (!k) return { status: 200, body: { ok: true, ignored: "not an order made here" } };
  const amount = Number(order.amount);
  const problem = paymentProblem(order, pay, orderId);
  if (problem) { console.error("[payment] webhook: payment does not pay its order", paymentId, orderId, problem); return { status: 200, body: { ok: true, ignored: problem } }; }
  const notGiven = async (what: string, why: string): Promise<HookAnswer> => {
    await paymentAlert("PAID_NOT_GIVEN", { paymentId, ownerId: k.ownerId, amountPaise: amount, what, why });
    return { status: 200, body: { ok: true, kind: k.kind, applied: false, alerted: why } };
  };
  const answer = (r: Applied): HookAnswer => (r.ok ? { status: 200, body: { ok: true, kind: k.kind, applied: !r.replayed, replayed: r.replayed } } : { status: 500, body: { error: "temporary failure", kind: k.kind } });

  if (k.kind === "flex") {
    const req = await requestByCode(k.code);
    if (!req || req.owner_id !== k.ownerId || amount !== req.amount_paise) return notGiven(`/pay/${k.code}`, "the order does not match its payment request (account or amount)");
    // The request keeps the id of the order made for it: a payment of any other order is not taken for it here.
    if (req.order_id && req.order_id !== orderId) {
      if (req.status === "paid" && req.payment_id === paymentId) return { status: 200, body: { ok: true, kind: k.kind, applied: false, replayed: true } };
      return notGiven(`/pay/${k.code}`, `this payment paid order ${orderId}, an older order of the request (it keeps ${req.order_id}). If the request already shows paid by this payment, nothing is to be done; else give it by hand`);
    }
    return answer(await settleRequest(req, { paymentId, orderId, amount }));
  }
  if (k.kind === "billing") {
    const price = billingPrice(k);
    if (!price || price.amount !== amount) return notGiven(`${k.plan} (billing order)`, `the order's amount ${rupees(amount)} is not today's price${price ? ` ${rupees(price.amount)}` : " (unknown plan)"}`);
    return answer(await applyBillingOrder(k.ownerId, { card: k.card, tier: k.tier, plan: k.plan, amount, orderId, paymentId }));
  }
  if (k.kind === "credits") {
    const pack = packOfOrder(k.credits, amount);
    if (!pack) return notGiven(`${k.credits} credits`, `no credit pack of ${k.credits} credits costs ${rupees(amount)}`);
    return answer(await applyCreditPack(k.ownerId, { credits: pack.credits, amount, paymentId }));
  }
  if (k.kind === "advanced") {
    if (!advancedOrderOk(amount, k.growth)) return notGiven("Premium website", `the order's amount ${rupees(amount)} is not a Premium price`);
    return answer(await applyAdvancedUpgrade(k.ownerId, { amount, paymentId }));
  }
  // The old poster plans (Personal / Business) are no longer sold; an order made before that is finished only by its own verify.
  const seen = await restAsService<{ id: string }[]>(`poster_payments?razorpay_payment_id=eq.${encodeURIComponent(paymentId)}&select=id&limit=1`);
  if (seen.ok && seen.data?.length) return { status: 200, body: { ok: true, kind: k.kind, applied: false, replayed: true } };
  return notGiven(`old poster plan "${k.plan}"`, "paid, and the app's own confirmation has not come (yet). If it does not show in poster_payments in a few minutes, give the month by hand");
}

/** What the app gave for a payment — for the person who decides about a refund or a dispute. */
async function whatWasGiven(paymentId: string): Promise<{ ownerId: string | null; text: string }> {
  const id = encodeURIComponent(paymentId);
  const rows = async <T,>(q: string) => { const r = await restAsService<T[]>(q).catch(() => null); return Array.isArray(r?.data) ? r.data : []; };
  const [subs, reqs, credits, svcs, adv, fr, poster] = await Promise.all([
    rows<{ owner_id: string; plan: string; amount: number; current_end: string | null }>(`subscriptions?provider_ref=eq.${id}&select=owner_id,plan,amount,current_end&limit=3`),
    rows<{ owner_id: string; kind: string; title: string; note: string; code: string; months: number }>(`payment_requests?payment_id=eq.${id}&select=owner_id,kind,title,note,code,months&limit=1`),
    rows<{ user_id: string; delta: number; reason: string }>(`credit_ledger?ref=eq.${id}&select=user_id,delta,reason&limit=5`),
    rows<{ owner_id: string; service: string; months: number }>(`svc_ledger?ref=eq.${id}&select=owner_id,service,months&limit=1`),
    rows<{ owner_id: string; delta_paise: number }>(`advance_ledger?ref=eq.${id}&select=owner_id,delta_paise&limit=1`),
    rows<{ franchise_id: string; amount_paise: number }>(`franchise_ledger?payment_ref=eq.${id}&kind=eq.earning&select=franchise_id,amount_paise&limit=5`),
    rows<{ user_id: string; plan: string }>(`poster_payments?razorpay_payment_id=eq.${id}&select=user_id,plan&limit=1`),
  ]);
  const parts = [
    ...subs.map((s) => `plan line "${s.plan}" (till ${s.current_end ? s.current_end.slice(0, 10) : "?"})`),
    ...reqs.map((r) => `payment request /pay/${r.code}: ${r.kind}${r.kind === "plan" || r.kind === "service" ? ` × ${r.months} month(s)` : ""} ${r.title || r.note.slice(0, 60)}`.trim()),
    ...credits.map((c) => (c.reason === "advanced-site" ? "Premium website" : `${c.delta} credits (${c.reason})`)),
    ...svcs.map((s) => `service ${s.service} × ${s.months} month(s)`),
    ...adv.map((a) => `advance ${rupees(a.delta_paise)}`),
    ...fr.map((f) => `franchise commission ${rupees(f.amount_paise)} (franchise ${f.franchise_id})`),
    ...poster.map((p) => `poster plan ${p.plan}`),
  ];
  const ownerId = subs[0]?.owner_id ?? reqs[0]?.owner_id ?? credits[0]?.user_id ?? svcs[0]?.owner_id ?? adv[0]?.owner_id ?? poster[0]?.user_id ?? null;
  return { ownerId, text: parts.length ? `given: ${parts.join("; ")}` : "nothing found in our tables for this payment (a monthly autopay debit is kept under its payment id in subscriptions; a bill link is the shop's own)" };
}

/** refund.* / payment.dispute.*: written to audit_log and told to the admin, with what was given. Nothing is reversed here — a person decides. */
export async function recordReversal(cls: Extract<WebhookClass, "refund" | "dispute">, event: string, entity: Record<string, unknown> | null | undefined): Promise<HookAnswer> {
  const paymentId = String(entity?.payment_id ?? "");
  if (!paymentId) return { status: 200, body: { ok: true, ignored: "no payment id" } };
  const given = await whatWasGiven(paymentId).catch(() => ({ ownerId: null, text: "what was given could not be read" }));
  const amount = Number(entity?.amount);
  await paymentAlert(cls === "refund" ? "REFUND" : "DISPUTE", {
    paymentId, ownerId: given.ownerId, amountPaise: Number.isFinite(amount) ? amount : null, what: given.text,
    why: `${event} ${String(entity?.id ?? "")} (${String(entity?.status ?? "")}${entity?.reason_code ? `, ${String(entity.reason_code)}` : ""})`.trim(),
  });
  return { status: 200, body: { ok: true, event, recorded: true } };
}
