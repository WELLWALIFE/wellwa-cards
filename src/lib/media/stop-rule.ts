// When may the owner still stop a video that is being made? (owner, 30 Dec 2026)
// Until we have paid for anything (voice, pictures, clips) Stop is open and every credit comes back. From the moment
// the worker records the spend (media_jobs.spent_credits, written right before the first paid call) the video can no
// longer be stopped: a Long video stopped at shot 24 of 29 used to hand back all 30 credits after the voice and every
// picture had been bought. Two ways out stay open: an EDIT of a finished Long video (its own credits, its own rule in
// the jobs route), and a video that has gone silent for 20 minutes, which is our fault and is refunded in full.
export const STUCK_MS = 20 * 60_000;
type Row = { status?: string | null; cost?: number | null; spent_credits?: number | null; updated_at?: string | null; kind?: string | null; input?: unknown };
const editing = (j: Row) => j.kind === "explainer" && Number((j.input as { edit?: { n?: number } } | null)?.edit?.n) > 0;
/** A running video we have already paid for and that has gone silent: stopping it gives every credit back. */
export function stopStuck(j: Row, now = Date.now()): boolean {
  const at = j.updated_at ? Date.parse(j.updated_at) : NaN;
  return j.status === "running" && Number(j.spent_credits) > 0 && Number.isFinite(at) && now - at > STUCK_MS;
}
/** True when Stop must not be offered (and is refused): paid work has started and the video is still moving. */
export function stopLocked(j: Row, now = Date.now()): boolean {
  if (j.status !== "running" || editing(j)) return false;
  if (!(Number(j.spent_credits) > 0)) return false;
  return !stopStuck(j, now);
}
export const STOP_LOCKED_EN = "This video is already being made, so it cannot be stopped now. It will be ready soon.";
export const STOP_LOCKED_HI = "यह video बन रही है, इसलिए अब रोकी नहीं जा सकती। थोड़ी देर में तैयार हो जाएगी।";
