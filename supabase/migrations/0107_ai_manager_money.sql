-- 0107 — AI Manager, round 2 (owner, 13 Dec 2026): the morning work list, work given by the owner's own WhatsApp message, a money
-- ledger per company (filled from the evening answers and by the owner) and the dues to pay / receive with reminders.
-- Additive only: new columns with defaults and two new tables.

alter table public.mgr_settings add column if not exists morning_hour int not null default 9;          -- India time: "today's work" to each person
alter table public.mgr_settings add column if not exists cmd_read_until timestamptz;                   -- the owner's WhatsApp messages read up to here
alter table public.mgr_people   add column if not exists morning_day date;                             -- the last day the morning list went

create table if not exists public.mgr_money (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references public.profiles(id) on delete cascade,
  unit_id    uuid references public.mgr_units(id) on delete set null,
  person_id  uuid references public.mgr_people(id) on delete set null,
  day        date not null,                                   -- India date
  kind       text not null check (kind in ('in','out')),
  amount     numeric(12,2) not null check (amount >= 0),
  note       text not null default '',
  source     text not null default 'owner' check (source in ('owner','checkin')),
  created_at timestamptz not null default now()
);
create index if not exists mgr_money_owner_idx on public.mgr_money(owner_id, day);

create table if not exists public.mgr_dues (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references public.profiles(id) on delete cascade,
  kind        text not null default 'pay' check (kind in ('pay','receive')),   -- we owe / owed to us
  party       text not null,
  amount      numeric(12,2) not null check (amount >= 0),
  due_on      date not null,
  note        text not null default '',
  reminded_on date,
  paid_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists mgr_dues_owner_idx on public.mgr_dues(owner_id, due_on);

alter table public.mgr_money enable row level security;
alter table public.mgr_dues enable row level security;
drop policy if exists "owner reads mgr_money" on public.mgr_money;
create policy "owner reads mgr_money" on public.mgr_money for select using (auth.uid() = owner_id);
drop policy if exists "owner reads mgr_dues" on public.mgr_dues;
create policy "owner reads mgr_dues" on public.mgr_dues for select using (auth.uid() = owner_id);
grant select on public.mgr_money, public.mgr_dues to authenticated;
