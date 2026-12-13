-- 0110 — AI Manager, round 5 (owner, 13 Dec 2026: "sales ka kaam ho to sales team ko kaise operate karega, accounts ka ho to
-- accounts ki saari cheezein"): each department's own numbers (calls, demos, units made …) kept day by day against a monthly
-- target per person, and a category on every money entry (rent, purchase, salary …). Additive only.

alter table public.mgr_money add column if not exists category text not null default '';

create table if not exists public.mgr_metrics (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references public.profiles(id) on delete cascade,
  dept_id    uuid not null references public.mgr_depts(id) on delete cascade,
  name       text not null,
  unit       text not null default '',                       -- '' a count, '₹' money
  target     numeric(14,2) not null default 0,               -- per person, per month; 0 = none
  created_at timestamptz not null default now(),
  unique (dept_id, name)
);
create index if not exists mgr_metrics_owner_idx on public.mgr_metrics(owner_id);

create table if not exists public.mgr_numbers (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references public.profiles(id) on delete cascade,
  metric_id  uuid not null references public.mgr_metrics(id) on delete cascade,
  person_id  uuid not null references public.mgr_people(id) on delete cascade,
  day        date not null,                                  -- India date
  value      numeric(14,2) not null check (value >= 0),
  source     text not null default 'checkin' check (source in ('checkin','owner')),
  created_at timestamptz not null default now(),
  unique (metric_id, person_id, day)
);
create index if not exists mgr_numbers_owner_idx on public.mgr_numbers(owner_id, day);

alter table public.mgr_metrics enable row level security;
alter table public.mgr_numbers enable row level security;
do $$ begin
  create policy "owner reads mgr_metrics" on public.mgr_metrics for select using (auth.uid() = owner_id);
exception when duplicate_object then null; end $$;
do $$ begin
  create policy "owner reads mgr_numbers" on public.mgr_numbers for select using (auth.uid() = owner_id);
exception when duplicate_object then null; end $$;
grant select on public.mgr_metrics, public.mgr_numbers to authenticated;
