import "server-only";
// The owner's side of Staff logins that touches other parts of the app: the business's name, and the AI Manager's own list of people.
import { restAsService } from "@/lib/poster-server";
import { hideTeamFromCrm, loadAll } from "@/lib/ai-manager";

export const list = <T,>(r: { data: T[] | null }) => (Array.isArray(r.data) ? r.data : []);
export async function businessOf(ownerId: string): Promise<string> {
  const c = list(await restAsService<{ company: string | null; name: string | null }[]>(`cards?owner_id=eq.${ownerId}&order=created_at&limit=1&select=company,name`))[0];
  if (c?.company?.trim() || c?.name?.trim()) return (c.company?.trim() || c.name!.trim()).slice(0, 80);
  return list(await restAsService<{ full_name: string | null }[]>(`profiles?id=eq.${ownerId}&select=full_name`))[0]?.full_name?.trim().slice(0, 80) || "Shubhora";
}

export type WorkPerson = { id: string; name: string; phone: string; role: string; active: boolean };
export const workPeople = async (ownerId: string): Promise<WorkPerson[]> => list(await restAsService<WorkPerson[]>(`mgr_people?owner_id=eq.${ownerId}&select=id,name,phone,role,active&order=created_at.asc&limit=500`));
export const linePhone = async (ownerId: string): Promise<string> => list(await restAsService<{ line_phone: string | null }[]>(`mgr_settings?owner_id=eq.${ownerId}&select=line_phone&limit=1`))[0]?.line_phone ?? "";

/** The AI Manager's list follows the "Work from the AI Manager" tick. A person already there keeps their city, salary and duties; taking
 *  the tick away only switches them off. A person who was never there is not touched when the tick is off. */
export async function syncWork(ownerId: string, p: { name: string; phone: string; designation: string; oldPhone?: string }, on: boolean): Promise<boolean> {
  const own = `owner_id=eq.${ownerId}`, people = await workPeople(ownerId);
  const now = people.find((x) => x.phone === p.phone) ?? people.find((x) => x.phone === (p.oldPhone ?? ""));
  if (!now) {
    if (!on) return true;
    const made = await restAsService("mgr_people", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ owner_id: ownerId, name: p.name, phone: p.phone, role: p.designation }) });
    if (!made.ok) return false;
    await hideTeamFromCrm(await loadAll(ownerId)).catch(() => 0);   // staff, not a lead, in the CRM
    return true;
  }
  const patch = { ...(now.phone !== p.phone ? { phone: p.phone } : {}), ...(now.name !== p.name ? { name: p.name } : {}), ...(!now.role && p.designation ? { role: p.designation } : {}), ...(now.active !== on ? { active: on } : {}) };
  if (!Object.keys(patch).length) return true;
  return (await restAsService(`mgr_people?id=eq.${now.id}&${own}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(patch) })).ok;
}
