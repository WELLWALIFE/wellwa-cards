import "server-only";
// Recurring bills, server side (lib/recurring.ts has the rules): the plans of a shop, and the daily run that makes today's bills.
import { restAsService } from "@/lib/poster-server";
import { istDay } from "@/lib/jewellery-server";
import { cleanLine, type MsSetup } from "@/lib/mobile";
import { createBill, sendBill } from "@/lib/mobile-server";
import { autoStopFor, stopAllOn } from "@/lib/customer-send";
import { notify } from "@/lib/notify";
import { cleanPlans, duePlans, nextDue, type RecurPlan } from "@/lib/recurring";

const crmOf = async (ownerId: string) => ((await restAsService<{ crm: Record<string, unknown> | null }[]>(`owner_prefs?owner_id=eq.${ownerId}&select=crm`)).data?.[0]?.crm ?? {}) as Record<string, unknown>;

export async function plansOf(ownerId: string): Promise<RecurPlan[]> {
  return cleanPlans((await crmOf(ownerId)).msRecurring, istDay());
}
export async function savePlans(ownerId: string, plans: RecurPlan[]): Promise<boolean> {
  const crm = await crmOf(ownerId);
  return (await restAsService("owner_prefs", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ owner_id: ownerId, crm: { ...crm, msRecurring: plans }, updated_at: new Date().toISOString() }) })).ok;
}

/** Make the bills that are due today for one shop. Each bill carries the plan and its day as its client id, so a second run on the
 *  same day (or a plan saved while the run was going) never makes the same bill twice. Returns how many were made and sent. */
export async function runPlans(ownerId: string, setup: MsSetup): Promise<{ made: number; sent: number }> {
  const today = istDay();
  const plans = await plansOf(ownerId);
  const due = duePlans(plans, today);
  if (!due.length) return { made: 0, sent: 0 };
  const scope = { ownerId, role: "owner" as const, userId: ownerId, token: "" };
  let made = 0, sent = 0;
  const done = new Map<string, string>();
  for (const p of due.slice(0, 100)) {
    try {
      const line = cleanLine({ name: p.what, qty: 1, price: p.paise, gstBp: setup.gstOn ? p.gstBp : 0, hsn: p.hsn });
      const bill = await createBill(scope, setup, "sale", { customer_name: p.name, customer_phone: `+91${p.phone}`, customer_gstin: "", customer_state: "", lines: [line], payments: [], discount_paise: 0,
        notes: "", due_date: null, client_id: `rec-${p.id}-${p.next}`, created_by: null, created_by_name: "Recurring bill" }, true);
      if (!bill) continue;
      made += 1; done.set(p.id, bill.code);
      // The bill is always made; it goes out by itself only when nothing says stop (the owner's switch, or this customer).
      const s = (await autoStopFor(ownerId, p.phone)) ? null : await sendBill(scope, setup, bill).catch(() => null);
      if (s?.sent) sent += 1;
    } catch (e) { console.error("[recurring]", ownerId, p.id, e); }
  }
  if (done.size) {
    // Read again before writing: the owner may have changed a plan while the bills were being made.
    const fresh = await plansOf(ownerId);
    await savePlans(ownerId, fresh.map((p) => (done.has(p.id) ? { ...p, next: nextDue(today, p.day, p.every), lastCode: done.get(p.id)!, lastAt: today } : p)));
    await notify(ownerId, "announcement", { title: `🔁 ${made} recurring bill${made > 1 ? "s" : ""} made today`, body: sent === made ? "All sent to the customers on WhatsApp." : (await stopAllOn(ownerId)) ? "Not sent: you have stopped all automatic sending. Open them and send them yourself." : `${sent} sent on WhatsApp; open the others and send them yourself.`, path: "/poster/mobile/recurring", ref: `recur:${today}`, channels: ["push"] }).catch(() => undefined);
  }
  return { made, sent };
}
