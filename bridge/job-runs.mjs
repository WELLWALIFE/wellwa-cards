// The watchman's book for the bridge's scheduled jobs (migration 0133, table job_runs): one line when a run starts, one when it
// ends. /api/cron/watchman reads the book and tells the platform owners when a job has stopped. The same three calls as the app's
// src/lib/job-runs.ts. They never throw, never hold a job up for more than a few seconds, and do nothing when the table is not
// there yet or the keys are missing.
//   const { jobTried, jobOk, jobFailed } = jobRuns(env);   // env = the job's own loaded .env.local values
export function jobRuns(env = process.env, fetchFn = (...a) => fetch(...a)) {
  const url = env.NEXT_PUBLIC_SUPABASE_URL, key = env.SUPABASE_SERVICE_ROLE_KEY;
  const mark = async (job, what, error) => {
    if (!url || !key || !job) return false;
    try {
      const r = await fetchFn(`${url}/rest/v1/rpc/job_run_mark`, {
        method: "POST", signal: AbortSignal.timeout(8000),
        headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ p_job: String(job).slice(0, 120), p_what: what, p_error: error == null ? null : String(error?.message ?? error).slice(0, 500) }),
      });
      return r.ok;
    } catch { return false; }
  };
  return {
    jobTried: (job) => mark(job, "try"),
    jobOk: (job) => mark(job, "ok"),
    jobFailed: (job, error) => mark(job, "fail", error ?? "failed"),
  };
}
