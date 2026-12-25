// What the AI Manager has learned, the server part (phase 8): reads what it sees around the business (phase 4), its own advice and
// work, and the weekly Google reports, for src/lib/gm-learn-calc.ts. It only reads and stores nothing. Server only.
import { svc as rest } from "@/lib/service";
import { lookAround } from "@/lib/gm-eyes-calc";
import { eyesRaw } from "@/lib/gm-eyes-server";
import { learnFactsOf, learnOf, type Learn, type LearnRaw } from "@/lib/gm-learn-calc";

const enc = encodeURIComponent, DAY = 86_400_000;
const rows = async <T,>(path: string): Promise<T[] | null> => { const r = await rest<T[]>(path).catch(() => null); return r?.ok && Array.isArray(r.data) ? r.data : null; };

export async function learnRaw(ownerId: string, file: LearnRaw["file"] = null): Promise<LearnRaw> {
  const now = Date.now(), ago = (d: number) => enc(new Date(now - d * DAY).toISOString());
  const [eyes, proposals, commands, checks] = await Promise.all([
    eyesRaw(ownerId).catch(() => null),
    rows<NonNullable<LearnRaw["proposals"]>[number]>(`gm_proposals?owner_id=eq.${ownerId}&created_at=gte.${ago(120)}&order=created_at.desc&limit=300&select=kind,data,status,base,outcome,created_at,decided_at`),
    rows<{ status: string; created_at: string }>(`gm_commands?owner_id=eq.${ownerId}&created_at=gte.${ago(30)}&order=created_at.desc&limit=1000&select=status,created_at`),
    rows<NonNullable<LearnRaw["checks"]>[number]>(`google_checks?user_id=eq.${ownerId}&query=eq.${enc("weekly health")}&created_at=gte.${ago(100)}&order=created_at.desc&limit=14&select=created_at,report`),
  ]);
  // Which sources were read: the same names phase 4 uses for what it says.
  const read = eyes ? ([["expenses", eyes.expenses], ["suppliers", eyes.purchases], ["repairs", eyes.jobs], ["orders", eyes.orders], ["complaints", eyes.tickets], ["followups", eyes.followups], ["weborders", eyes.webOrders], ["bookings", eyes.bookings],
    ["google", eyes.google], ["posting", eyes.accounts?.any ? eyes.posts : null], ["work", eyes.work]] as [string, unknown][]).filter(([, v]) => v !== null && v !== undefined).map(([k]) => k) : [];
  return { now, seen: eyes ? lookAround(eyes).seen : [], read, file, proposals, commands, checks };
}
export const learnFor = async (ownerId: string, file: LearnRaw["file"] = null): Promise<Learn> => learnOf(await learnRaw(ownerId, file));
/** For the manager's answers. The score is left out here: without the business file (which only the screen's own request can read) it would
 *  come out different from the one on the screen, and two scores for one business is worse than none. What pulls it down is still told. */
export const learnFacts = async (ownerId: string): Promise<Record<string, unknown>> => { const f = learnFactsOf(await learnFor(ownerId)); delete f.business_health_score; return f; };
