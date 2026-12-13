-- 0109 — AI Manager, round 4 (owner, 13 Dec 2026: "haaziri, salary aur hafte wala score, jo bhi pending hai"): attendance by
-- WhatsApp or by the owner, each person's weekly day off, the month's salary sheet (cut by attendance, less advances), and work
-- that needs a photo before it counts as done. Additive only, on the AI Manager's own tables.

alter table public.mgr_settings add column if not exists attendance boolean not null default true;   -- ask "present?" each morning
alter table public.mgr_settings add column if not exists paid_leaves int not null default 1;         -- leave days a month that are not cut
alter table public.mgr_settings add column if not exists salary_month text;                          -- the last month whose sheet was told to the owner
alter table public.mgr_people   add column if not exists salary numeric(12,2) not null default 0;    -- a month
alter table public.mgr_people   add column if not exists week_off int not null default 0;            -- 0 Sunday … 6 Saturday, 7 = none
alter table public.mgr_tasks    add column if not exists need_photo boolean not null default false;
alter table public.mgr_duties   add column if not exists need_photo boolean not null default false;

create table if not exists public.mgr_attendance (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references public.profiles(id) on delete cascade,
  person_id  uuid not null references public.mgr_people(id) on delete cascade,
  day        date not null,                                   -- India date
  status     text not null check (status in ('present','half','leave','absent')),
  source     text not null default 'owner' check (source in ('owner','self','auto')),
  created_at timestamptz not null default now(),
  unique (person_id, day)
);
create index if not exists mgr_attendance_owner_idx on public.mgr_attendance(owner_id, day);

create table if not exists public.mgr_pay (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references public.profiles(id) on delete cascade,
  person_id  uuid not null references public.mgr_people(id) on delete cascade,
  month      text not null,                                   -- 'YYYY-MM' the money counts against
  kind       text not null check (kind in ('advance','salary')),
  amount     numeric(12,2) not null check (amount > 0),
  day        date not null,
  note       text not null default '',
  money_id   uuid references public.mgr_money(id) on delete set null,   -- its line in the money ledger
  created_at timestamptz not null default now()
);
create index if not exists mgr_pay_owner_idx on public.mgr_pay(owner_id, month);

alter table public.mgr_attendance enable row level security;
alter table public.mgr_pay enable row level security;
do $$ begin
  create policy "owner reads mgr_attendance" on public.mgr_attendance for select using (auth.uid() = owner_id);
exception when duplicate_object then null; end $$;
do $$ begin
  create policy "owner reads mgr_pay" on public.mgr_pay for select using (auth.uid() = owner_id);
exception when duplicate_object then null; end $$;
grant select on public.mgr_attendance, public.mgr_pay to authenticated;
