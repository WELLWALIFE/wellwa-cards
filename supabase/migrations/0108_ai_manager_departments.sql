-- 0108 — AI Manager, round 3 (owner, 13 Dec 2026: "ek company ke andar jitne departments hote hain sabka option … ek bande ko
-- multiple department ke kaam ya alag alag department ko alag alag kaam … badi se badi company jaisa"). Every company has its
-- departments (standard list or its own), a person can sit in many departments (also across companies), work goes to a person or
-- to a department, and a department or a person can have fixed work that repeats (daily / weekly / monthly).
-- Additive, on the AI Manager's own tables only (made today in 0106).

create table if not exists public.mgr_depts (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references public.profiles(id) on delete cascade,
  unit_id    uuid not null references public.mgr_units(id) on delete cascade,
  name       text not null,
  kind       text not null default '',            -- the standard department it came from ("sales", "accounts"…), '' for the owner's own
  head_id    uuid references public.mgr_people(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (unit_id, name)
);
create index if not exists mgr_depts_owner_idx on public.mgr_depts(owner_id);

create table if not exists public.mgr_roles (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references public.profiles(id) on delete cascade,
  person_id  uuid not null references public.mgr_people(id) on delete cascade,
  dept_id    uuid not null references public.mgr_depts(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (person_id, dept_id)
);
create index if not exists mgr_roles_owner_idx on public.mgr_roles(owner_id);

create table if not exists public.mgr_duties (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references public.profiles(id) on delete cascade,
  dept_id    uuid references public.mgr_depts(id) on delete cascade,     -- the department's fixed work (its head, else everyone in it)
  person_id  uuid references public.mgr_people(id) on delete cascade,    -- or one person's
  title      text not null,
  freq       text not null default 'daily' check (freq in ('daily','weekly','monthly')),
  on_day     int,                                 -- weekly: 0 (Sunday) … 6; monthly: 1 … 28
  active     boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists mgr_duties_owner_idx on public.mgr_duties(owner_id);

alter table public.mgr_tasks add column if not exists dept_id uuid references public.mgr_depts(id) on delete set null;
alter table public.mgr_tasks add column if not exists duty_id uuid references public.mgr_duties(id) on delete set null;
alter table public.mgr_tasks add column if not exists day date;                    -- a fixed duty's India date (one per person a day)
-- A fixed duty not done by the next day is "missed" (counted in the report, not chased for ever).
alter table public.mgr_tasks drop constraint if exists mgr_tasks_status_check;
alter table public.mgr_tasks add constraint mgr_tasks_status_check check (status in ('open','done','stuck','missed'));
-- Not a partial index: the app saves with on_conflict, which needs a plain one (rows without a duty never clash: nulls differ).
create unique index if not exists mgr_tasks_duty_day_idx on public.mgr_tasks(duty_id, person_id, day);

alter table public.mgr_depts enable row level security;
alter table public.mgr_roles enable row level security;
alter table public.mgr_duties enable row level security;
drop policy if exists "owner reads mgr_depts" on public.mgr_depts;
create policy "owner reads mgr_depts" on public.mgr_depts for select using (auth.uid() = owner_id);
drop policy if exists "owner reads mgr_roles" on public.mgr_roles;
create policy "owner reads mgr_roles" on public.mgr_roles for select using (auth.uid() = owner_id);
drop policy if exists "owner reads mgr_duties" on public.mgr_duties;
create policy "owner reads mgr_duties" on public.mgr_duties for select using (auth.uid() = owner_id);
grant select on public.mgr_depts, public.mgr_roles, public.mgr_duties to authenticated;
