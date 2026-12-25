// What the AI Manager has learned, the server part (phase 8): reads what it sees around the business (phase 4), its own advice and
// work, and the weekly Google reports, for src/lib/gm-learn-calc.ts. It only reads, and keeps one number: the day's health score, on the
// day's row of gm_days (state.health), so the score has a history. Server only.
import { svc as rest } from "@/lib/service";
import { lookAround } from "@/lib/gm-eyes-calc";
import { eyesRaw } from "@/lib/gm-eyes-server";
import { learnFactsOf, learnOf, type Learn, type LearnRaw } from "@/lib/gm-learn-calc";
import { fileOf } from "@/lib/gm-file-server";

const enc = encodeURIComponent, DAY = 86_400_000;
const rows = async <T,>(path: string): Promise<T[] | null> => { const r = await rest<T[]>(path).catch(() => null); return r?.ok && Array.isArray(r.data) ? r.data : null; };

export async function learnRaw(ownerId: string, file: LearnRaw["file"] = null): Promise<LearnRaw> {
  const now = Date.now(), ago = (d: number) => enc(new Date(now - d * DAY).toISOString());
  const [eyes, proposals, commands, checks, days] = await Promise.all([
    eyesRaw(ownerId).catch(() => null),
    rows<NonNullable<LearnRaw["proposals"]>[number]>(`gm_proposals?owner_id=eq.${ownerId}&created_at=gte.${ago(120)}&order=created_at.desc&limit=300&select=kind,data,status,base,outcome,created_at,decided_at`),
    rows<{ status: string; created_at: string }>(`gm_commands?owner_id=eq.${ownerId}&created_at=gte.${ago(30)}&order=created_at.desc&limit=1000&select=status,created_at`),
    rows<NonNullable<LearnRaw["checks"]>[number]>(`google_checks?user_id=eq.${ownerId}&query=eq.${enc("weekly health")}&created_at=gte.${ago(100)}&order=created_at.desc&limit=14&select=created_at,report`),
    rows<{ day: string; health: number | null }>(`gm_days?owner_id=eq.${ownerId}&day=gte.${istDay(now - 92 * DAY)}&order=day.asc&limit=100&select=day,health:state->health`),
  ]);
  // Which sources were read: the same names phase 4 uses for what it says.
  const read = eyes ? ([["expenses", eyes.expenses], ["suppliers", eyes.purchases], ["repairs", eyes.jobs], ["orders", eyes.orders], ["complaints", eyes.tickets], ["followups", eyes.followups], ["weborders", eyes.webOrders], ["bookings", eyes.bookings],
    ["google", eyes.google], ["posting", eyes.accounts?.any ? eyes.posts : null], ["work", eyes.work]] as [string, unknown][]).filter(([, v]) => v !== null && v !== undefined).map(([k]) => k) : [];
  return { now, seen: eyes ? lookAround(eyes).seen : [], read, file, proposals, commands, checks, history: (days ?? []).filter((d) => d.health !== null && Number.isFinite(Number(d.health))).map((d) => ({ day: d.day, score: Number(d.health) })) };
}
const istDay = (ms: number) => new Date(ms + 5.5 * 3600_000).toISOString().slice(0, 10);
/** Writes the day's score on the day's row, beside whatever the daily check keeps there. */
async function keepHealth(ownerId: string, day: string, score: number): Promise<boolean> {
  const cur = await rows<{ state: Record<string, unknown> | null }>(`gm_days?owner_id=eq.${ownerId}&day=eq.${day}&select=state&limit=1`);
  if (cur === null) return false;
  const state = { ...(cur[0]?.state ?? {}), health: score }, stamp = new Date().toISOString();
  const r = cur.length
    ? await rest(`gm_days?owner_id=eq.${ownerId}&day=eq.${day}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ state, updated_at: stamp }) }).catch(() => null)
    : await rest("gm_days?on_conflict=owner_id,day", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify([{ owner_id: ownerId, day, state, updated_at: stamp }]) }).catch(() => null);
  return !!r?.ok;
}
/** keep: also write today's score on the day's row when it is not there or has changed (the screen and the daily run ask for that). A score
 *  worked out without the business file is never kept: it would not be the same number. */
export async function learnFor(ownerId: string, file: LearnRaw["file"] = null, keep = false): Promise<Learn> {
  const raw = await learnRaw(ownerId, file), l = learnOf(raw);
  if (keep && file && l.health) {
    const day = istDay(raw.now);
    if (!(raw.history ?? []).some((h) => h.day === day && h.score === l.health!.score)) await keepHealth(ownerId, day, l.health.score).catch(() => false);
  }
  return l;
}
const fileKnown = async (ownerId: string): Promise<LearnRaw["file"]> => { const f = await fileOf({ id: ownerId }).catch(() => null); return f ? { known: f.known, total: f.total } : null; };
/** The daily run: keeps the day's score once, from 9 in the morning (India), so that a business nobody opened that day still has its day.
 *  One small read when the day is already kept. */
export async function healthDaily(ownerId: string): Promise<boolean> {
  const now = Date.now(), day = istDay(now);
  if (new Date(now + 5.5 * 3600_000).getUTCHours() < 9) return false;
  const had = await rows<{ health: number | null }>(`gm_days?owner_id=eq.${ownerId}&day=eq.${day}&select=health:state->health&limit=1`);
  if (had === null || (had[0]?.health !== null && had[0]?.health !== undefined)) return false;
  const file = await fileKnown(ownerId);
  if (!file) return false;
  return !!(await learnFor(ownerId, file, true)).health;
}
/** For the manager's answers: the same score as the screen's, so it reads the business file too. When the file cannot be read the score
 *  is left out (without it the number comes out different, and two scores for one business is worse than none). */
export const learnFacts = async (ownerId: string): Promise<Record<string, unknown>> => {
  const file = await fileKnown(ownerId), f = learnFactsOf(await learnFor(ownerId, file));
  if (!file) { delete f.business_health_score; delete f.health_score_over_time; }
  return f;
};
