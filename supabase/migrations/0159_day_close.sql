-- Day close (final review, Dec 2026): the cash drawer of a day. Opening cash + cash in - cash expenses - cash to suppliers
-- - cash put in the bank = what should be in the drawer; the owner types what was counted, and the difference is kept.
-- One row for a shop's day. Server-only (service role), like every ms_ table.
create table if not exists public.ms_day_close (
  owner_id       uuid not null references public.profiles(id) on delete cascade,
  day            date not null,
  opening_paise  bigint not null default 0 check (opening_paise >= 0),
  bank_paise     bigint not null default 0 check (bank_paise >= 0),
  counted_paise  bigint check (counted_paise is null or counted_paise >= 0),
  expected_paise bigint not null default 0,
  note           text not null default '',
  closed_by      uuid references public.profiles(id) on delete set null,
  closed_by_name text not null default '',
  closed_at      timestamptz,
  updated_at     timestamptz not null default now(),
  primary key (owner_id, day)
);
alter table public.ms_day_close enable row level security;

-- How a supplier was paid on a purchase: [{ day, paise, mode }]. Without it a cash payment to a supplier never left the drawer.
alter table public.ms_purchases add column if not exists pays jsonb not null default '[]'::jsonb;

notify pgrst, 'reload schema';
