// The watchman's book (migration 0133, table job_runs): every scheduled job writes one line when it starts and one when it ends.
// /api/cron/watchman reads the book every 15 minutes and tells the platform owners when a job has stopped — until 26 Dec 2026 a
// job that stopped was noticed by nobody. The bridge's jobs write the same book through bridge/job-runs.mjs.
// These calls never throw, never hold a job up for more than a few seconds, and do nothing while the table is not there yet.
import { SUPA_URL, serviceConfigured, serviceHeaders } from "@/lib/service";

async function mark(job: string, what: "try" | "ok" | "fail", error?: unknown): Promise<boolean> {
  if (!job || !serviceConfigured()) return false;
  try {
    const r = await fetch(`${SUPA_URL}/rest/v1/rpc/job_run_mark`, {
      method: "POST", cache: "no-store", signal: AbortSignal.timeout(8000), headers: serviceHeaders(),
      body: JSON.stringify({ p_job: job.slice(0, 120), p_what: what, p_error: error == null ? null : String(error instanceof Error ? error.message : error).slice(0, 500) }),
    });
    return r.ok;
  } catch { return false; }
}
/** The job has started. */
export const jobTried = (job: string) => mark(job, "try");
/** The job has ended well (its last error is cleared). */
export const jobOk = (job: string) => mark(job, "ok");
/** The job has ended with an error. */
export const jobFailed = (job: string, error: unknown) => mark(job, "fail", error ?? "failed");

export type JobRow = { job: string; last_ok: string | null; last_try: string | null; last_error: string | null; runs: number };
/** Every line of the book; null when it cannot be read (the table is not there yet, or the database is away). */
export async function jobRows(): Promise<JobRow[] | null> {
  if (!serviceConfigured()) return null;
  try {
    const r = await fetch(`${SUPA_URL}/rest/v1/job_runs?select=job,last_ok,last_try,last_error,runs&limit=2000`, { cache: "no-store", signal: AbortSignal.timeout(8000), headers: serviceHeaders() });
    const j: unknown = r.ok ? await r.json() : null;
    return Array.isArray(j) ? (j as JobRow[]) : null;
  } catch { return null; }
}

type Handler = (request: Request) => Promise<Response>;
/** A cron route with its two lines in the book: "started" before it runs, then "ended well" (an answer under 400) or the error.
 *  `job` may depend on the call (ads-sync hourly / daily). A call without the cron key, or one
 *  the route names "" (a dry look), is not a run and is not written down.
 *  `everyMinute`: a job that runs every minute writes a good run only every fourth minute (the watchman rings after ten); an error, and
 *  the first good run after one, always. Until 28 Dec 2026 such lines were a tenth of all the database was asked at night. */
export function watched(job: string | ((request: Request) => string), handler: Handler, { everyMinute = false } = {}): Handler {
  let writtenAt = -Infinity;
  return async (request: Request) => {
    if (!process.env.CRON_KEY || request.headers.get("x-cron-key") !== process.env.CRON_KEY) return handler(request);
    const name = typeof job === "string" ? job : job(request);
    if (!name) return handler(request);   // a look only (?dry=1): not a run
    const now = Date.now(), silent = everyMinute && now - writtenAt < 3.5 * MIN;
    if (!silent) await jobTried(name);
    try {
      const res = await handler(request);
      if (res.status < 400) { if (!silent && await jobOk(name)) writtenAt = now; }
      else { writtenAt = -Infinity; await jobFailed(name, `answered ${res.status}${await res.clone().text().then((t) => ` ${t.slice(0, 200)}`).catch(() => "")}`); }
      return res;
    } catch (e) {
      writtenAt = -Infinity;
      await jobFailed(name, e);
      throw e;
    }
  };
}

/* ---------------- what the watchman looks for in the book ---------------- */
/** One scheduled job: how often it runs (minutes), how long one run may take (minutes, default 20), and `needsOk`: no alarm before
 *  it has ended well once (a job whose route may not be on the server yet). */
export type JobPlan = { every: number; run?: number; needsOk?: boolean };
export type JobProblem = { key: string; text: string };
const MIN = 60_000;
const ago = (ms: number) => { const m = Math.round(ms / MIN); return m < 120 ? `${m} min` : m < 2880 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} days`; };

/** The jobs that have stopped. A job is in trouble when
 *   - its last good end is older than 2.5 × its period (never under 10 minutes), or
 *   - it has started and never once ended well, for that long (not for a `needsOk` job), or
 *   - it runs hourly or less often, and its last start is older than its run time with no good end after it (killed or failed).
 *  A job that has no line yet (never run since the book exists) is not reported. */
export function jobProblems(rows: JobRow[], plan: Record<string, JobPlan>, now: number): JobProblem[] {
  const out: JobProblem[] = [];
  for (const [job, p] of Object.entries(plan)) {
    const r = rows.find((x) => x.job === job);
    if (!r) continue;
    const ok = r.last_ok ? Date.parse(r.last_ok) : NaN, tried = r.last_try ? Date.parse(r.last_try) : NaN;
    const late = Math.max(2.5 * p.every, 10) * MIN, why = r.last_error ? ` Last error: ${r.last_error.slice(0, 160)}` : "";
    if (Number.isFinite(ok) && now - ok > late) out.push({ key: `job:${job}`, text: `${job}: last ended well ${ago(now - ok)} ago (it should every ${ago(p.every * MIN)}).${why}` });
    else if (!Number.isFinite(ok) && !p.needsOk && Number.isFinite(tried) && now - tried > late) out.push({ key: `job:${job}`, text: `${job}: started ${ago(now - tried)} ago and has never ended well.${why}` });
    else if (p.every >= 60 && Number.isFinite(tried) && (!Number.isFinite(ok) || tried > ok) && !(p.needsOk && !Number.isFinite(ok)) && now - tried > (p.run ?? 20) * MIN && now - tried <= late)
      out.push({ key: `job:${job}`, text: `${job}: started ${ago(now - tried)} ago and did not end well (stopped half way, or failed).${why}` });
  }
  return out;
}
