-- 0138: the AI Manager's standing rules (27 Dec 2026): "हर सोमवार उधार की list दो", "every Friday see what the other shops ask for this".
-- Said once, it runs by itself at its time: the AI prepares the answer (from the records, or from public web pages) and tells the OWNER.
-- A rule never writes to a customer, never changes anything and never spends money (src/lib/gm-rules-server.ts).
-- Adds only; safe to run before or after the deploy, and again. Until it has run nothing breaks: a rule is only refused in plain words.
create table if not exists public.mgr_rules (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references auth.users (id) on delete cascade,
  title      text not null check (char_length(title) between 2 and 160),     -- in the owner's words, for the list
  ask        text not null check (char_length(ask) between 2 and 600),       -- the question it answers each time
  source     text not null default 'records' check (source in ('records', 'web')),
  repeat     text not null check (repeat in ('daily', 'weekly', 'monthly')),
  times      text[]     not null default '{}' check (coalesce(array_length(times, 1), 0) between 1 and 3),   -- "HH:MM" India time
  days       smallint[] not null default '{}',                               -- daily: 0 Sunday … 6 Saturday; empty = every day
  on_day     smallint,                                                       -- weekly: the weekday; monthly: the date
  until_day  date,
  paused     boolean not null default false,
  lang       text not null default 'hi' check (lang in ('hi', 'en')),
  next_at    timestamptz,                                                    -- its next run; null = none to come
  last_at    timestamptz,
  last_text  text not null default '' check (char_length(last_text) <= 4000),  -- what it told the last time
  last_ok    boolean,
  created_at timestamptz not null default now()
);
create index if not exists mgr_rules_owner_idx on public.mgr_rules (owner_id, created_at);
create index if not exists mgr_rules_next_idx  on public.mgr_rules (next_at) where next_at is not null and not paused;
alter table public.mgr_rules enable row level security;
-- The owner may read their own rules; every write is the server's (service role).
revoke all on public.mgr_rules from public, anon, authenticated;
grant select on public.mgr_rules to authenticated;
grant select, insert, update, delete on public.mgr_rules to service_role;
drop policy if exists mgr_rules_own_read on public.mgr_rules;
create policy mgr_rules_own_read on public.mgr_rules for select to authenticated using (owner_id = auth.uid());

select 'manager rules ready' as done;
