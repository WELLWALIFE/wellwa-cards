-- 0132 — AI Manager, the caring partner (owner, 26 Dec 2026: "ऐसा दोस्त चाहिए था"; docs/LAUNCH-PLAN.md B1–B4): the owner's own
-- reminders ring at the exact minute, several times a day, on chosen weekdays, until a last day; every ring is followed through
-- ("done / in 10 minutes / not today") and a small record of the week is kept. Read by src/lib/partner-server.ts, which is run
-- every minute by /api/cron/reminders. Additive only, and safe to run twice. Until it has run the app works as before
-- (reminders by the hour, from the 15-minute run).

-- What kind of reminder, when it rings, and where its ring stands.
alter table public.mgr_self add column if not exists kind       text        not null default '';      -- '' own work | medicine | food | water | sleep | exercise | study | meeting | call | payment | other
alter table public.mgr_self add column if not exists times      text[]      not null default '{}';    -- "HH:MM" India time, sorted, at most 8; empty = the morning list only (or at_hour, the old way)
alter table public.mgr_self add column if not exists days       smallint[]  not null default '{}';    -- daily work: 0 Sunday … 6 Saturday; empty = every day
alter table public.mgr_self add column if not exists until_day  date;                                  -- the last day it rings; null = no end
alter table public.mgr_self add column if not exists paused     boolean     not null default false;
alter table public.mgr_self add column if not exists next_at    timestamptz;                           -- the next ring; null = none to come
alter table public.mgr_self add column if not exists rung_at    timestamptz;                           -- a ring that still waits for an answer: when it rang
alter table public.mgr_self add column if not exists rung_slot  text;                                  -- … and which one: "YYYY-MM-DD HH:MM" (India)
alter table public.mgr_self add column if not exists nudged_at  timestamptz;                           -- the one nudge for that ring went (or was decided against)
alter table public.mgr_self add column if not exists sched      smallint    not null default 0;       -- 0 not taken by the every-minute pass yet | 1 scheduled | 2 "in 10 minutes" was said
alter table public.mgr_self add column if not exists replied_at timestamptz;                           -- the time of the last WhatsApp answer taken for a ring (so one message is never read twice)

do $$ begin
  alter table public.mgr_self add constraint mgr_self_kind_ok check (kind in ('','medicine','food','water','sleep','exercise','study','meeting','call','payment','other'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.mgr_self add constraint mgr_self_times_ok check (coalesce(array_length(times, 1), 0) <= 8);
exception when duplicate_object then null; end $$;

-- The every-minute pass asks three small questions: what is due, what still waits for an answer, what is not taken yet.
create index if not exists mgr_self_next_idx  on public.mgr_self(next_at) where next_at is not null and not paused;
create index if not exists mgr_self_rung_idx  on public.mgr_self(rung_at) where rung_at is not null;
create index if not exists mgr_self_sched_idx on public.mgr_self(created_at) where sched = 0;

-- What became of each ring: one row per reminder, day and time. slot '' = work with no clock time, done that day.
create table if not exists public.mgr_self_log (
  id        uuid primary key default gen_random_uuid(),
  owner_id  uuid not null references public.profiles(id) on delete cascade,
  self_id   uuid not null references public.mgr_self(id) on delete cascade,
  day       date not null,                                   -- India date of the ring
  slot      text not null default '',                        -- "HH:MM" India time
  status    text not null check (status in ('done','skip','missed')),
  at        timestamptz not null default now(),
  unique (self_id, day, slot)
);
create index if not exists mgr_self_log_owner_idx on public.mgr_self_log(owner_id, day);
alter table public.mgr_self_log enable row level security;
-- The owner may read their own record; every write is the server's (service role), as for mgr_self (0113).
do $$ begin create policy "owner reads mgr_self_log" on public.mgr_self_log for select using (auth.uid() = owner_id); exception when duplicate_object then null; end $$;
revoke all on public.mgr_self_log from anon, authenticated;
grant select on public.mgr_self_log to authenticated;
grant all on public.mgr_self_log to service_role;

-- The day the morning, the mid-day and the evening word went (one each a day, and only when the owner chose "normal" or "more").
alter table public.mgr_settings add column if not exists care_am  date;
alter table public.mgr_settings add column if not exists care_mid date;
alter table public.mgr_settings add column if not exists care_pm  date;
