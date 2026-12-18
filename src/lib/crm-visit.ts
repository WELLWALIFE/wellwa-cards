import "server-only";
// Visit fixed (owner, 18 Dec 2026): when a lead is in the "Visit fixed" stage with a person holding it and a time, that person
// (the sales executive) is told — through notify(), the app's own notification path, as an app notification only (no WhatsApp
// is sent from here). Once per lead + time (the ref), so saving the lead again does not tell them twice. Never throws.
import { notify } from "@/lib/notify";

export type VisitLead = { id: string; name: string; phone: string; city?: string | null; status: string; assigned_to: string | null; next_follow_up: string | null };

const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** Should the holder of this lead be told about its visit? Pure: the stage, a holder who is not the person saving, a time ahead. */
export function visitToTell(lead: VisitLead, actorId: string, now: number = Date.now()): { to: string; at: string } | null {
  if (lead.status !== "visit_fixed" || !lead.assigned_to || lead.assigned_to === actorId || !lead.next_follow_up) return null;
  const t = Date.parse(lead.next_follow_up);
  if (Number.isNaN(t) || t < now - 3600_000) return null;
  return { to: lead.assigned_to, at: new Date(t).toISOString() };
}

export async function tellVisitFixed(ownerId: string, lead: VisitLead, actorId: string): Promise<void> {
  try {
    const v = visitToTell(lead, actorId);
    if (!v) return;
    await notify(v.to, "followup_due", {
      title: `Visit fixed: ${lead.name || lead.phone}`,
      body: `${when(v.at)}${lead.city ? ` · ${lead.city}` : ""} · ${lead.phone}`,
      // Opens the lead in the team's CRM (the holder works there as a team member, unless they are the owner).
      path: `/poster/crm?${v.to === ownerId ? "" : `team=${ownerId}&`}lead=${lead.id}`,
      ref: `visit:${lead.id}:${v.at}`,
      channels: ["push"],
    });
  } catch { /* a notification that fails never fails the save */ }
}
