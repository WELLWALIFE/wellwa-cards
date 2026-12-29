-- 0156: the AI Manager's live-window browser (29 Dec 2026). The AI does a job on ANOTHER website (IndiaMART, JustDial, Amazon Seller, a
-- supplier's site, a government portal) through a cloud browser, and the owner watches it live in the popup. Passwords, OTPs and
-- payments are typed by the owner in that window; the AI is never given them (src/lib/live-browser.ts).
-- Two things need a place:
--  · the shop's own switch on its AI Manager settings: off for everybody until the owner switches it on (AI Manager → Setup → Live
--    browser). The feature also needs the env key BROWSER_USE_API_KEY on the server; without it nothing is offered anywhere;
--  · each job the browser did: what was asked, on which site, the provider's task id, how it ended, and what it may have cost.
-- Written only by the server (service role); the owner reads their own rows. Safe to run more than once. Until it has run the route
-- answers "being switched on" and nothing breaks.
alter table public.mgr_settings add column if not exists live_browser boolean not null default false;
comment on column public.mgr_settings.live_browser is 'AI Manager may work on other websites through the live browser while the owner watches; src/lib/live-browser.ts';

create table if not exists public.ai_browser_tasks (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null references public.profiles(id) on delete cascade,
  task_id       text not null default '',                 -- the provider's id of the task
  session_id    text not null default '',                 -- the provider's browser session (its live view belongs to it)
  job           text not null check (char_length(job) <= 2000),
  site          text not null default '' check (char_length(site) <= 300),
  live_url      text not null default '',
  status        text not null default 'running' check (status in ('running', 'done', 'stopped', 'failed')),
  started_at    timestamptz not null default now(),
  ended_at      timestamptz,
  result        text not null default '',                 -- what the browser said at the end, cut short
  steps         int not null default 0,
  cost_estimate numeric(10, 2) not null default 0,        -- rupees, a guess from the steps: not the bill
  created_at    timestamptz not null default now()
);
create index if not exists ai_browser_tasks_owner_idx on public.ai_browser_tasks (owner_id, started_at desc);
create unique index if not exists ai_browser_tasks_task_idx on public.ai_browser_tasks (task_id) where task_id <> '';

alter table public.ai_browser_tasks enable row level security;
revoke all on public.ai_browser_tasks from public, anon, authenticated;
grant select on public.ai_browser_tasks to authenticated;
grant select, insert, update, delete on public.ai_browser_tasks to service_role;
drop policy if exists "owner reads ai_browser_tasks" on public.ai_browser_tasks;
create policy "owner reads ai_browser_tasks" on public.ai_browser_tasks for select to authenticated using (auth.uid() = owner_id);

select 'ai browser tasks ready' as done;
