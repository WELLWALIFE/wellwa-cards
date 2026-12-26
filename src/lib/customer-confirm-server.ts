// Sends the customer's confirmation (lib/customer-confirm.ts) from the owner's linked WhatsApp, through the bridge (sendCustomer in
// lib/customer-send.ts: the owner's plan or CRM service, and their linked number; not linked → nothing is sent, nothing fails).
// Never waited for by the form: the caller fires it and answers the visitor at once.
import { sendCustomer } from "@/lib/customer-send";
import { customerConfirmOn, customerMobile } from "@/lib/customer-confirm";

// Once per booking / enquiry: the key (the booking's id, or the lead's) is remembered, so a retried request does not send twice.
const sent = new Set<string>();
const MAX_SENT = 5000;

/** Send `text` to the number the customer typed, once for `key`. False when switched off, not a mobile, already sent, or not linked. */
export async function confirmToCustomer(ownerId: string, typedPhone: string, text: string, key: string): Promise<boolean> {
  if (!customerConfirmOn()) return false;
  const to = customerMobile(typedPhone);
  if (!to || !ownerId || !key) return false;
  const k = `${ownerId}:${key}`;
  if (sent.has(k)) return false;
  if (sent.size >= MAX_SENT) sent.clear();
  sent.add(k);
  try { return await sendCustomer(ownerId, to, text, ["crm"], { byHand: true }); } catch { return false; }
}
