import "server-only";
// Recurring bills, server side (lib/recurring.ts has the rules): the plans of a shop, and the daily run that makes today's bills.
import { changeCrm, readCrm } from "@/lib/shop-settings";
import { istDay } from "@/lib/jewellery-server";
import { cleanLine, type MsSetup } from "@/lib/mobile";
import { billLink, createBill, shopOf } from "@/lib/mobile-server";
import { autoStopFor, stopAllOn } from "@/lib/customer-send";
import { notify } from "@/lib/notify";
import { cleanPlans, duePlans, nextDue, recurDueDate, recurMessage, type RecurPlan } from "@/lib/recurring";
import { shopSend } from "@/lib/jobs-server";

/** Does this shop send its recurring bills to the customers by itself (owner_prefs.crm.msRecurSend)? ON as it always was (the bills went
 *  out before this switch existed, 24 Dec 2026); the owner may turn it off (Bills → Recurring bills): the bills are then made all the same,
 *  and the owner is told to send them. null = the database gave no answer. */
export async function recurSendOn(ownerId: string): Promise<boolean | null> {
  const crm = await readCrm(ownerId);
  return crm && crm.msRecurSend !== false;
}
export async function setRecurSend(ownerId: string, on: boolean): Promise<boolean> {
  return !!(await changeCrm(ownerId, (crm) => ({ ...crm, msRecurSend: on })));
}

/** null = the database gave no answer: not the same as a shop without monthly bills. */
export async function plansOf(ownerId: string): Promise<RecurPlan[] | null> {
  const crm = await readCrm(ownerId);
  return crm && cleanPlans(crm.msRecurring, istDay());
}
/** Changes the list as it stands at this moment, not as it was when somebody opened it. Answers with the new list; null = not saved. */
export async function changePlans(ownerId: string, change: (plans: RecurPlan[]) => RecurPlan[]): Promise<RecurPlan[] | null> {
  let next: RecurPlan[] = [];
  return (await changeCrm(ownerId, (crm) => ({ ...crm, msRecurring: (next = change(cleanPlans(crm.msRecurring, istDay()))) }))) && next;
}

/** Make the bills that are due today for one shop. Each bill carries the plan and its day as its client id, so a second run on the
 *  same day (or a plan saved while the run was going) never makes the same bill twice. Returns how many were made and sent. */
export async function runPlans(ownerId: string, setup: MsSetup): Promise<{ made: number; sent: number }> {
  const today = istDay();
  const plans = await plansOf(ownerId);
  if (!plans) throw new Error("the monthly bills could not be read");
  const due = duePlans(plans, today);
  if (!due.length) return { made: 0, sent: 0 };
  const scope = { ownerId, role: "owner" as const, userId: ownerId, token: "" };
  const sendOn = await recurSendOn(ownerId), shop = await shopOf(ownerId, setup);
  let made = 0, sent = 0;
  for (const p of due.slice(0, 100)) {
    try {
      const line = cleanLine({ name: p.what, qty: 1, price: p.paise, gstBp: setup.gstOn ? p.gstBp : 0, hsn: p.hsn });
      const bill = await createBill(scope, setup, "sale", { customer_name: p.name, customer_phone: `+91${p.phone}`, customer_gstin: "", customer_state: "", lines: [line], payments: [], discount_paise: 0,
        notes: "", due_date: recurDueDate(today), client_id: `rec-${p.id}-${p.next}`, created_by: null, created_by_name: "Recurring bill" }, true);
      if (!bill) continue;
      // Its next day is saved before it goes out (the plan as it stands now: the owner may have changed it meanwhile). When that cannot be
      // saved, the bill waits: tomorrow's run finds the same one by its client id and sends it then. Sent now, the customer got it twice.
      if (!(await changePlans(ownerId, (now) => now.map((x) => (x.id === p.id ? { ...x, next: nextDue(today, x.day, x.every), lastCode: bill.code, lastAt: today } : x))))) { console.error("[recurring]", ownerId, p.id, "made, not sent: its next day could not be saved"); continue; }
      made += 1;
      // The bill is always made; it goes out by itself only when the shop switched sending on, and nothing says stop (the owner's
      // stop-all, or this customer). Its own words: what for, which month, by when, and the link that takes the payment.
      if (sendOn && !(await autoStopFor(ownerId, p.phone))) {
        const ok = await shopSend(scope, bill.customer_phone, recurMessage(p, bill, shop, billLink(bill), today)).catch(() => false);
        if (ok) sent += 1;
      }
    } catch (e) { console.error("[recurring]", ownerId, p.id, e); }
  }
  if (made) {
    await notify(ownerId, "announcement", { title: `🔁 ${made} recurring bill${made > 1 ? "s" : ""} made today`, body: sent === made ? "All sent to the customers on WhatsApp." : !sendOn ? "Not sent: sending by itself is off (switch it on in Recurring bills). Open them and send them yourself." : (await stopAllOn(ownerId)) ? "Not sent: you have stopped all automatic sending. Open them and send them yourself." : `${sent} sent on WhatsApp; open the others and send them yourself.`, path: "/poster/mobile/recurring", ref: `recur:${today}`, channels: ["push"] }).catch(() => undefined);
  }
  return { made, sent };
}
