-- 0133: the watchman's book (26 Dec 2026). One row per scheduled job: when it last started, when it last ended well, and its last
-- error. Every cron route and bridge job writes here (src/lib/job-runs.ts, bridge/job-runs.mjs); /api/cron/watchman reads it every
-- 15 minutes and tells the platform owners when a job has stopped. Rows named "alert:<problem>" are the watchman's own marks
-- ("told at"), so the same trouble is said once in 6 hours.
-- Only the server (service role) reads or writes it: row level security on, and no policy for a browser.
-- Adds only; safe to run before or after the deploy, and again. Until it has run, the app and the jobs work as before and write nothing.
create table if not exists public.job_runs (
  job        text primary key,
  last_ok    timestamptz,
  last_try   timestamptz,
  last_error text,
  runs       int not null default 0
);
alter table public.job_runs enable row level security;
revoke all on public.job_runs from anon, authenticated;
grant select, insert, update, delete on public.job_runs to service_role;

-- One call per mark, so "runs" counts up without a read first. what: 'try' (started), 'ok' (ended well), 'fail' (ended with an error).
create or replace function public.job_run_mark(p_job text, p_what text, p_error text default null)
returns void language sql security definer set search_path = public as $$
  insert into public.job_runs as j (job, last_try, last_ok, last_error, runs)
  values (left(p_job, 120),
          case when p_what = 'try' then now() end,
          case when p_what = 'ok' then now() end,
          case when p_what = 'fail' then left(coalesce(p_error, 'failed'), 500) end,
          case when p_what = 'try' then 1 else 0 end)
  on conflict (job) do update set
    last_try   = case when p_what = 'try' then now() else j.last_try end,
    last_ok    = case when p_what = 'ok' then now() else j.last_ok end,
    last_error = case when p_what = 'fail' then left(coalesce(p_error, 'failed'), 500) when p_what = 'ok' then null else j.last_error end,
    runs       = j.runs + case when p_what = 'try' then 1 else 0 end;
$$;
revoke all on function public.job_run_mark(text, text, text) from public, anon, authenticated;
grant execute on function public.job_run_mark(text, text, text) to service_role;

select 'job runs ready' as done;
