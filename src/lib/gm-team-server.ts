// The AI Manager and the team, the server part (phase 7): reads the people lists, the team's work, the customer chats and the open
// complaints for src/lib/gm-team-calc.ts. It only reads. A read that fails or comes back cut short makes that part null. Server only.
import { svc as rest } from "@/lib/service";
import { teamFactsOf, teamOf, type Team, type TeamRaw } from "@/lib/gm-team-calc";

const enc = encodeURIComponent, DAY = 86_400_000;
async function pages<T>(path: string, max = 3): Promise<T[] | null> {
  const out: T[] = [];
  for (let i = 0; i < max; i += 1) {
    const r = await rest<T[]>(`${path}&limit=1000&offset=${i * 1000}`).catch(() => null);
    if (!r?.ok || !Array.isArray(r.data)) return null;
    out.push(...r.data);
    if (r.data.length < 1000) return out;
  }
  return null;
}

export async function teamRaw(ownerId: string): Promise<TeamRaw> {
  const now = Date.now(), own = `owner_id=eq.${ownerId}`, ago = (d: number) => enc(new Date(now - d * DAY).toISOString());
  const [people, agents, register, tasks, chats, tickets] = await Promise.all([
    pages<{ id: string; name: string; phone: string | null; role: string | null }>(`mgr_people?${own}&active=is.true&order=name,id&select=id,name,phone,role`, 1),
    pages<{ name: string | null; phone: string | null; tasks: string[] | null }>(`crm_agents?${own}&active=is.true&order=id&select=name,phone,tasks`, 1),
    pages<{ person: string | null; phone: string | null; title: string | null }>(`biz_records?${own}&kind=eq.staff&status=eq.working&order=id&select=person,phone,title`, 1),
    pages<NonNullable<TeamRaw["tasks"]>[number]>(`mgr_tasks?${own}&or=(status.in.(open,stuck),created_at.gte.${ago(30)})&order=created_at.desc,id&select=person_id,status,due_at,done_at,created_at,kind`),
    pages<{ phone: string; direction: string; sent_at: string }>(`wa_messages?${own}&sent_at=gte.${ago(7)}&order=sent_at.desc,id&select=phone,direction,sent_at`, 8),
    pages<{ id: string }>(`biz_records?${own}&kind=eq.ticket&status=neq.done&order=id&select=id`, 2),
  ]);
  return { now, people, agents, register, tasks, chats, tickets: tickets ? tickets.length : null };
}
export const teamFor = async (ownerId: string): Promise<Team> => teamOf(await teamRaw(ownerId));
export const teamFacts = async (ownerId: string): Promise<Record<string, unknown>> => teamFactsOf(await teamFor(ownerId));
