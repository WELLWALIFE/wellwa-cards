import "server-only";
// A customer's complaint, or "I want to talk to a person", from the WhatsApp bot: to the business's customer care people instead of the
// owner, when the owner has turned that on (AI Manager → Settings → "How far I may go"; it starts OFF). Customer care = the people of the
// "Customer Support" department (its head, or its members). A complaint is also written down: as complaint work in the AI Manager (so it
// is followed up, reminded and reported like all work) and, where the business has the complaints register, there too.
// Nothing is lost: with the switch off, the AI Manager off, nobody in Customer Support, or a message that could not be sent, the alert
// goes to the owner exactly as before (owner-alert.ts). Orders, bookings and buyers always go to the owner.
import { restAsService } from "@/lib/poster-server";
import { ownerAlert } from "@/lib/owner-alert";
import { cleanLimits } from "@/lib/gm-calc";
import { deptPeople, giveWork, loadAll, normPhone, sendOne, sendTask, type MgrDept, type MgrPerson } from "@/lib/ai-manager";
import { shopOpen } from "@/lib/mobile-server";
import { BIZ, cleanRecord } from "@/lib/biz";
import { alertKind, carePlan, careText, complaintTitle, last10 } from "@/lib/care-calc";

type Alert = { name?: string; phone?: string; alert: string; inbound?: string; hint?: "human" };
type All = Awaited<ReturnType<typeof loadAll>>;
const told = new Map<string, number>();      // one message per customer per 30 minutes, like the owner's alert

/** The customer care people: the head of each Customer Support department, else its members; three at most. */
export function carePeople(all: All): { person: MgrPerson; dept: MgrDept }[] {
  const out: { person: MgrPerson; dept: MgrDept }[] = [];
  for (const dept of all.depts.filter((d) => d.kind === "support")) for (const person of deptPeople(all, dept.id)) if (!out.some((x) => x.person.id === person.id)) out.push({ person, dept });
  return out.slice(0, 3);
}
/** For the settings screen: who it would go to now. */
export async function careNames(ownerId: string): Promise<string[]> { return carePeople(await loadAll(ownerId)).map((x) => x.person.name); }

async function careOn(ownerId: string): Promise<boolean> {
  const r = await restAsService<{ limits: unknown }[]>(`gm_settings?owner_id=eq.${ownerId}&select=limits&limit=1`).catch(() => null);
  return !!r?.ok && Array.isArray(r.data) && cleanLimits(r.data[0]?.limits).care;
}

/** true = customer care has it (the owner is not disturbed). false = it must go to the owner. */
async function toCare(ownerId: string, kind: "complaint" | "human", a: Alert): Promise<boolean> {
  if (!(await careOn(ownerId))) return false;
  const all = await loadAll(ownerId);
  const who = carePeople(all), ten = last10(a.phone), key = `${ownerId}:${ten || a.name || "x"}`, now = Date.now();
  const open = ten ? all.tasks.find((t) => t.kind === "complaint" && (t.status === "open" || t.status === "stuck") && last10(t.customer_phone) === ten) : undefined;
  const plan = carePlan({ kind, on: true, managerOn: !!all.settings.enabled, people: who.length, openComplaint: !!open, toldMsAgo: told.has(key) ? now - told.get(key)! : null });
  if (plan === "owner") return false;
  if (plan === "quiet") return true;
  let sent = false;
  if (plan === "human") { for (const w of who) if (await sendOne(ownerId, w.person.phone, careText("human", a))) sent = true; }
  else {
    if (plan === "again" && open) {
      const p = all.people.find((x) => x.id === open.person_id && x.active) ?? who[0].person;
      sent = await sendOne(ownerId, p.phone, careText("complaint", a, true));
    } else {
      const title = complaintTitle(a.alert), customer = (a.name ?? "").trim().slice(0, 80) || "WhatsApp customer";
      // Four hours to answer: after that the AI Manager's own reminders, and then its word to the owner, take over.
      const made = await giveWork(all, [who[0]], title, a.inbound ? `Customer wrote: "${a.inbound.slice(0, 300)}"` : "", new Date(now + 4 * 3600_000).toISOString(), false, { customer, customer_phone: normPhone(a.phone ?? "") });
      for (const t of made) if (await sendTask(all, t)) sent = true;
      if (made.length && ten && (await shopOpen(ownerId).catch(() => null))) {
        const c = cleanRecord(BIZ.ticket, { person: customer, phone: ten, title, detail: (a.inbound ?? "").slice(0, 500), type: "complaint", staff: who[0].person.name });
        if (c.ok) await restAsService("biz_records", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ ...c.rec, owner_id: ownerId, kind: "ticket", parent_id: null }) }).catch(() => null);
      }
    }
  }
  if (sent) told.set(key, now);
  if (told.size > 5000) for (const [k, at] of told) if (now - at > 30 * 60_000) told.delete(k);
  return sent;
}

/** The bot's alert about a customer: to customer care when it is theirs and the owner turned that on, else to the owner. */
export async function customerAlert(ownerId: string, a: Alert) {
  const kind = alertKind(a.alert, a.hint);
  if (kind !== "other") {
    const care = await toCare(ownerId, kind, a).catch((e) => { console.error("[care-alert]", e instanceof Error ? e.message : e); return false; });
    if (care) return { care: true };
  }
  return ownerAlert(ownerId, a);
}
