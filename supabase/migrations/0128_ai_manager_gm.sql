-- 0128 — AI Manager as the general manager, phase 1: the spine (owner, 24 Dec 2026: "sab kuch dekhe, na keval report de balki
-- better kaise kar sakte hain soche; jo khud kar sakta hai khud kare, jo team se karwa sakta hai team se karwaye, aur jis cheez
-- ki zarurat ho uski permission le"). Four tables of its own; nothing that exists is changed. Safe to run more than once.
--   gm_settings   one row an account: its limits, and what the last check found (for the screen)
--   gm_goals      what the owner wants, how much, by when
--   gm_days       the daily record: one row a day, so "up or down, and since when" can be answered
--   gm_proposals  what it found and wants to do: waits for the owner's yes or no, then keeps what was done and what came of it

create table if not exists public.gm_settings (
  owner_id   uuid primary key references public.profiles(id) on delete cascade,
  limits     jsonb not null default '{}'::jsonb,     -- {"quiet_from":21,"quiet_to":8,"brief":false,"auto_team":false}; brief and auto_team start off
  insight    jsonb not null default '{}'::jsonb,     -- what the last check found: products, leads, money
  asked      jsonb not null default '[]'::jsonb,     -- the numbers in the last WhatsApp question: [{"n":1,"id":"…"}]
  check_day  date,                                   -- the day the check last ran by itself
  brief_day  date,                                   -- the day the owner was last written to about it
  checked_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.gm_goals (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references public.profiles(id) on delete cascade,
  kind       text not null default 'sale' check (kind in ('sale','profit','orders','leads','other')),
  title      text not null default '',               -- the owner's own words; kind 'other' has only this
  target     numeric(16,2) not null default 0,       -- rupees for sale / profit, a count for orders / leads; 0 for 'other'
  from_day   date not null,
  to_day     date not null,
  done_at    timestamptz,                            -- kind 'other': the owner ticked it
  created_at timestamptz not null default now()
);
create index if not exists gm_goals_owner_idx on public.gm_goals(owner_id, to_day desc);

create table if not exists public.gm_days (
  owner_id   uuid not null references public.profiles(id) on delete cascade,
  day        date not null,
  books      jsonb not null default '{}'::jsonb,     -- counted from that day's bills and leads; written again while the day is recent
  state      jsonb not null default '{}'::jsonb,     -- how things stood that day (stock, money owed, ads, rating): written on the day only
  updated_at timestamptz not null default now(),
  primary key (owner_id, day)
);

create table if not exists public.gm_proposals (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references public.profiles(id) on delete cascade,
  ref        text not null,                          -- the thing and its week or month ("fall:<item>:2026-12"): never proposed twice
  area       text not null default '',               -- products | stock | leads | money
  kind       text not null,                          -- which finding; its words are written from kind + data, in the reader's language
  lane       text not null default 'owner' check (lane in ('self','team','owner')),
  data       jsonb not null default '{}'::jsonb,     -- the figures it stands on
  action     jsonb not null default '{}'::jsonb,     -- what a yes does: {"type":"task","to":[…],"hours":24} | {"type":"self"} | {"type":"watch","key":"leads"}
  weight     numeric(16,2) not null default 0,       -- rupees at stake, where that can be said
  status     text not null default 'pending' check (status in ('pending','done','rejected','failed','expired')),
  result     jsonb not null default '{}'::jsonb,     -- what was done: {"who":"…"} | {"self":true} | {"watch":"leads"} | {"auto":true}
  base       jsonb not null default '{}'::jsonb,     -- the figure to measure against: {"metric":"item_units","key":"…","value":12,"day":"…"}
  outcome    jsonb not null default '{}'::jsonb,     -- measured later: {"value":19,"day":"…"}
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  unique (owner_id, ref)
);
create index if not exists gm_proposals_owner_idx on public.gm_proposals(owner_id, status, created_at desc);

alter table public.gm_settings  enable row level security;
alter table public.gm_goals     enable row level security;
alter table public.gm_days      enable row level security;
alter table public.gm_proposals enable row level security;
drop policy if exists "owner reads gm_settings" on public.gm_settings;
create policy "owner reads gm_settings" on public.gm_settings for select using (auth.uid() = owner_id);
drop policy if exists "owner reads gm_goals" on public.gm_goals;
create policy "owner reads gm_goals" on public.gm_goals for select using (auth.uid() = owner_id);
drop policy if exists "owner reads gm_days" on public.gm_days;
create policy "owner reads gm_days" on public.gm_days for select using (auth.uid() = owner_id);
drop policy if exists "owner reads gm_proposals" on public.gm_proposals;
create policy "owner reads gm_proposals" on public.gm_proposals for select using (auth.uid() = owner_id);
grant select on public.gm_settings, public.gm_goals, public.gm_days, public.gm_proposals to authenticated;
grant all on public.gm_settings, public.gm_goals, public.gm_days, public.gm_proposals to service_role;

select 'ok' as status;
