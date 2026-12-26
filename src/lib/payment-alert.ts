import "server-only";
// Money was taken and something about it needs a person (lib/payment-rules.ts has the words).
// Nothing new is invented here — the three ways this code base already tells its admins:
//   1. the server log: one line that starts with "[payment] PAID_NOT_GIVEN" (or REFUND / DISPUTE / PARTNER_NOT_TOLD);
//   2. audit_log, action "error.payment.<code>" — Admin → Audit lists it, Admin → System counts "error.*" of the last 24 hours;
//   3. a "system_alert" to every Super Admin (push + WhatsApp, as the website check does: api/cron/site-live) and an email to
//      the owners (as api/notify/owner does).
// Never throws, and never fails the payment path that calls it.
import { audit } from "@/lib/admin-v2";
import { svc } from "@/lib/service";
import { notify } from "@/lib/notify";
import { sendMail } from "@/lib/mailer";
import { OWNER_EMAILS } from "@/lib/owner-emails";
import { alertLine, type AlertCode, type AlertFacts } from "@/lib/payment-rules";

const TITLE: Record<AlertCode, string> = {
  PAID_NOT_GIVEN: "Payment taken, NOT given",
  REFUND: "Refund on a payment",
  DISPUTE: "Dispute (chargeback) on a payment",
  PARTNER_NOT_TOLD: "Payment not reported to the partner panel",
};
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Told in the last hour (this process): verify, the webhook and Razorpay's retries bring the same fault again and again — the log
 *  line is written every time, the audit line, the message and the email once an hour per payment and reason. */
const told = new Map<string, number>();

export async function paymentAlert(code: AlertCode, f: AlertFacts): Promise<void> {
  const line = alertLine(code, f);
  console.error(line);
  const key = `${code}:${f.paymentId}:${f.why}`.slice(0, 300);
  const last = told.get(key) ?? 0;
  if (Date.now() - last < 3600_000) return;
  told.set(key, Date.now());
  for (const [k, t] of told) if (Date.now() - t > 2 * 3600_000) told.delete(k);
  try {
    const rupees = typeof f.amountPaise === "number" && Number.isFinite(f.amountPaise) ? `₹${(f.amountPaise / 100).toLocaleString("en-IN")}` : "";
    await audit(null, `error.payment.${code.toLowerCase()}`, {
      type: f.ownerId ? "user" : "payment", id: f.ownerId || f.paymentId, label: `${f.paymentId} ${rupees}`.trim(),
      note: `${f.what} — ${f.why}`, after: { payment_id: f.paymentId, account: f.ownerId ?? null, amount_paise: f.amountPaise ?? null, what: f.what, why: f.why },
    });
    const text = [`${TITLE[code]}.`, `Payment: ${f.paymentId}`, f.ownerId ? `Account: ${f.ownerId}` : "", rupees ? `Amount: ${rupees}` : "", `What: ${f.what}`, `Why: ${f.why}`, "",
      code === "PAID_NOT_GIVEN" ? "Please give it by hand (Admin → the user) or refund it in Razorpay." : code === "PARTNER_NOT_TOLD" ? "The customer has what they paid for; the partner panel does not know of this payment." : "Nothing was changed by the app. Decide what to take back (plan, credits, commission)."].filter((x, i) => x || i === 6).join("\n");
    const admins = (await svc<{ id: string }[]>("admin_users?role=eq.super_admin&active=is.true&franchise_id=is.null&select=id&limit=10")).data;
    const ref = `${code}:${f.paymentId}`;
    await Promise.all([
      ...(Array.isArray(admins) ? admins : []).map((a) => notify(a.id, "system_alert", { title: `⚠️ ${TITLE[code]}`, body: `${f.paymentId}${rupees ? ` · ${rupees}` : ""} · ${f.what} — ${f.why}`.slice(0, 300), path: "/admin/audit", ref, whatsappText: `*⚠️ ${TITLE[code]}*\n${text}` }).catch(() => undefined)),
      ...OWNER_EMAILS.map((to) => sendMail({ to, subject: `[Shubhora alert] ${TITLE[code]} — ${f.paymentId}`, text, html: `<p style="white-space:pre-wrap;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6">${esc(text)}</p>` }).catch(() => undefined)),
    ]);
  } catch (e) {
    console.error("[payment] alert could not be delivered", f.paymentId, e instanceof Error ? e.message : e);
  }
}
