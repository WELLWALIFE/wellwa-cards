-- 0111 — AI Manager, round 6 (owner, 13 Dec 2026: "jo baaki reh gaya wo sab complete karo"): a customer-complaint register (a
-- complaint is a piece of work with the customer on it, so it is chased like any work), stock with a low mark, leave requests
-- the owner approves, and a reminder to a party that owes money — only for a due the owner ticked. Additive only.

alter table public.mgr_tasks add column if not exists kind text not null default 'work';            -- 'work' | 'complaint'
alter table public.mgr_tasks add column if not exists customer text not null default '';
alter table public.mgr_tasks add column if not exists customer_phone text not null default '';
alter table public.mgr_dues  add column if not exists phone text not null default '';               -- the party's WhatsApp
alter table public.mgr_dues  add column if not exists remind boolean not null default false;        -- the owner ticked: remind them
alter table public.mgr_dues  add column if not exists party_nudges int not null default 0;
alter table public.mgr_dues  add column if not exists party_reminded_on date;

create table if not exists public.mgr_stock (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references public.profiles(id) on delete cascade,
  unit_id    uuid references public.mgr_units(id) on delete set null,
  name       text not null,
  unit       text not null default '',                        -- pcs, kg, litre …
  qty        numeric(14,2) not null default 0,
  low_at     numeric(14,2) not null default 0,                -- warn at or below this; 0 = never
  created_at timestamptz not null default now(),
  unique (owner_id, name)
);
create table if not exists public.mgr_stock_moves (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references public.profiles(id) on delete cascade,
  item_id    uuid not null references public.mgr_stock(id) on delete cascade,
  person_id  uuid references public.mgr_people(id) on delete set null,
  day        date not null,
  delta      numeric(14,2) not null,                          -- + came in, − went out
  note       text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists mgr_stock_moves_owner_idx on public.mgr_stock_moves(owner_id, created_at desc);

create table if not exists public.mgr_leaves (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references public.profiles(id) on delete cascade,
  person_id  uuid not null references public.mgr_people(id) on delete cascade,
  from_day   date not null,
  to_day     date not null,
  reason     text not null default '',
  status     text not null default 'pending' check (status in ('pending','approved','rejected')),
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists mgr_leaves_owner_idx on public.mgr_leaves(owner_id, from_day);

alter table public.mgr_stock enable row level security;
alter table public.mgr_stock_moves enable row level security;
alter table public.mgr_leaves enable row level security;
do $$ begin create policy "owner reads mgr_stock" on public.mgr_stock for select using (auth.uid() = owner_id); exception when duplicate_object then null; end $$;
do $$ begin create policy "owner reads mgr_stock_moves" on public.mgr_stock_moves for select using (auth.uid() = owner_id); exception when duplicate_object then null; end $$;
do $$ begin create policy "owner reads mgr_leaves" on public.mgr_leaves for select using (auth.uid() = owner_id); exception when duplicate_object then null; end $$;
grant select on public.mgr_stock, public.mgr_stock_moves, public.mgr_leaves to authenticated;
