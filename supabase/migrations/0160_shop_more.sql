-- Shop, more (final review, Dec 2026): a second (wholesale) price on an item, and a note of every corrected count with its reason.
alter table public.ms_items add column if not exists price2_paise bigint not null default 0 check (price2_paise >= 0);

create table if not exists public.ms_stock_log (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references public.profiles(id) on delete cascade,
  item_id    uuid not null references public.ms_items(id) on delete cascade,
  store      text not null default '',
  qty_was    numeric(14,3) not null default 0,
  qty_now    numeric(14,3) not null default 0,
  reason     text not null default '',
  by_name    text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists ms_stock_log_item_idx on public.ms_stock_log (owner_id, item_id, created_at desc);
alter table public.ms_stock_log enable row level security;

notify pgrst, 'reload schema';
