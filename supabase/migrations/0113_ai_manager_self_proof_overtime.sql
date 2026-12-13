-- 0113 — AI Manager, for everyone (owner, 13 Dec 2026: "baaki bhi complete karo"): the owner's own work and reminders (a
-- one-person business has no team to chase), proof with attendance (a selfie, or a WhatsApp location measured against the
-- workplace), and overtime in the salary. Additive only.
alter table public.mgr_settings   add column if not exists att_proof text not null default '';        -- '' | 'photo' | 'location'
alter table public.mgr_settings   add column if not exists self_day date;                               -- the owner's own morning list went out on
alter table public.mgr_units      add column if not exists lat double precision;                        -- the workplace
alter table public.mgr_units      add column if not exists lng double precision;
alter table public.mgr_people     add column if not exists ot_rate numeric(10,2) not null default 0;    -- ₹ an hour; 0 = salary ÷ days ÷ 8
alter table public.mgr_attendance add column if not exists ot_hours numeric(5,2) not null default 0;
alter table public.mgr_attendance add column if not exists lat double precision;
alter table public.mgr_attendance add column if not exists lng double precision;
alter table public.mgr_attendance add column if not exists dist_m int;                                  -- metres from the workplace

create table if not exists public.mgr_self (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null references public.profiles(id) on delete cascade,
  title        text not null,
  due_at       timestamptz,                                   -- one-time work: when to remind
  repeat       text not null default '' check (repeat in ('','daily','weekly','monthly')),
  on_day       int,                                           -- weekly: 0 Sunday…6; monthly: 1…28
  at_hour      int,                                           -- repeating work: the hour (India) to remind; null = morning list only
  done_at      timestamptz,                                   -- one-time work finished
  done_day     date,                                          -- repeating work: the last day it was done
  reminded_at  timestamptz,
  reminded_day date,
  created_at   timestamptz not null default now()
);
create index if not exists mgr_self_owner_idx on public.mgr_self(owner_id);
alter table public.mgr_self enable row level security;
do $$ begin create policy "owner reads mgr_self" on public.mgr_self for select using (auth.uid() = owner_id); exception when duplicate_object then null; end $$;
grant select on public.mgr_self to authenticated;
