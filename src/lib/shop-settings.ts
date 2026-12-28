import "server-only";
// What a shop sets for itself stands in ONE field, owner_prefs.crm: bill settings, GST name and address, staff and their rights, monthly
// bills, the Razorpay keys, blocked numbers, "stop all". Every screen saves its own part by reading the whole and writing the whole back.
// Until 28 Dec 2026 two things could cost a shop all the rest: the read got no answer and was taken for "nothing is set yet", or two saves
// of one moment met and the second went over the first. So: read with readCrm(), save a part with changeCrm(), and never treat "no answer"
// as "empty": a bill made with empty settings has no GST and another number.
import { restAsService } from "@/lib/poster-server";

export type Crm = Record<string, unknown>;
const WAIT = 10_000;
/** What the owner reads when their settings could not be read. */
export const NOT_READ = "Your settings could not be read just now. Please try again in a moment.";

/** Everything this shop has set; {} = nothing yet; null = the database gave no answer. */
export async function readCrm(ownerId: string): Promise<Crm | null> {
  const r = await restAsService<{ crm: Crm | null }[]>(`owner_prefs?owner_id=eq.${ownerId}&select=crm`, { signal: AbortSignal.timeout(WAIT) }).catch(() => null);
  return r?.ok && Array.isArray(r.data) ? { ...(r.data[0]?.crm ?? {}) } : null;
}

const turns = new Map<string, Promise<unknown>>();
/** Changes one part and keeps all the others; for one shop one save after the other (the app runs as one process). Answers with what is
 *  kept now; null = not saved. A change that gives back the very thing it got has nothing to write. */
export function changeCrm(ownerId: string, change: (crm: Crm) => Crm): Promise<Crm | null> {
  const save = async (): Promise<Crm | null> => {
    const crm = await readCrm(ownerId);
    if (!crm) return null;
    const next = change(crm);
    if (next === crm) return crm;
    const w = await restAsService("owner_prefs", { method: "POST", signal: AbortSignal.timeout(WAIT), headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ owner_id: ownerId, crm: next, updated_at: new Date().toISOString() }) }).catch(() => null);
    return w?.ok ? next : null;
  };
  const mine = (turns.get(ownerId) ?? Promise.resolve()).then(save, save), over = () => { if (turns.get(ownerId) === mine) turns.delete(ownerId); };
  turns.set(ownerId, mine); mine.then(over, over);
  return mine;
}
