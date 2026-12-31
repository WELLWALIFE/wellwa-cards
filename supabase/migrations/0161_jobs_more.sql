-- 0161: job cards, the additions of the final review (part B, number 27; 31 Dec 2026).
--   Orders & job cards (tailor / boutique): the "Urgent" mark, the trial date, and the karigar's wage by the piece
--     (job_karigars.rate_paise = the usual rate of one piece; job_orders.karigar_rate_paise = this job's own rate, 0 = the usual one).
--   Mobile shop repair jobs: the "Urgent" mark.
-- How an advance was paid needs no column: it is kept in job_events.status of a "payment" line (empty for payments until now).
-- The app works without this migration (it probes the columns and leaves the new fields out until they exist).
-- Money in paise. Safe to run more than once.

alter table public.job_orders   add column if not exists urgent boolean not null default false;
alter table public.job_orders   add column if not exists trial_date date;
alter table public.job_orders   add column if not exists karigar_rate_paise bigint not null default 0;
alter table public.job_karigars add column if not exists rate_paise bigint not null default 0;
alter table public.ms_jobs      add column if not exists urgent boolean not null default false;

notify pgrst, 'reload schema';
