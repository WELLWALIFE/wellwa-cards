-- 0153: ahead of the other apps in the shop module (owner, 29 Dec 2026: "बराबरी का काम नहीं करना है, एडवांस चाहिए"). Three things need a
-- place; everything else of that work lives in owner_prefs.crm (settings) or in columns that exist. Safe to run more than once. Until it
-- is run nothing changes: the routes answer "not set up yet" or work without the new column.
--
-- 1. An estimate accepted online by the customer carries WHO accepted it, WHEN and from WHERE (name typed, time, IP, browser): an e-sign
--    that stands on the estimate and is printed on the bill made from it (src/app/api/mb/accept/route.ts).
alter table public.ms_bills add column if not exists accepted jsonb;
comment on column public.ms_bills.accepted is '{ name, at, ip, ua }: the customer''s "I accept" on an estimate link; null = not accepted online';

-- 2. Udhaar (credit) per customer: the day the shop collects from them, the tone of the reminder, and the automatic schedule
--    (every N days, at most `max_n` times for one lot of dues; stops by itself when nothing is due). OFF for every customer until the shop
--    switches it on for that customer (src/lib/udhaar.ts, src/app/api/mobile/collect/route.ts, src/app/api/cron/udhaar/route.ts).
create table if not exists public.ms_udhaar (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references public.profiles(id) on delete cascade,
  phone       text not null,                              -- +91XXXXXXXXXX, as on ms_bills.customer_phone
  name        text not null default '',
  day         integer not null default 0,                 -- the day of the month the shop collects from this customer (0 = no fixed day)
  tone        text not null default 'soft' check (tone in ('soft', 'firm')),
  auto        boolean not null default false,             -- automatic reminders for this customer (off until the shop switches it on)
  every_days  integer not null default 7,                 -- between two automatic reminders
  max_n       integer not null default 3,                 -- at most this many automatic reminders for one lot of dues
  sent_n      integer not null default 0,                 -- how many went for the dues that stand now (back to 0 when everything is paid)
  last_at     timestamptz,                                -- the last automatic reminder
  promise     date,                                       -- "will pay on": the customer's promise, written by the shop
  note        text not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (owner_id, phone)
);
create index if not exists ms_udhaar_auto_idx on public.ms_udhaar (owner_id) where auto = true;
alter table public.ms_udhaar enable row level security;
revoke all on public.ms_udhaar from anon, authenticated;
grant select, insert, update, delete on public.ms_udhaar to service_role;

-- 3. Bookings: a customer who wanted a time that is taken waits for it. When that booking is cancelled, the OWNER is told who waits
--    (with a tap-to-WhatsApp link); nobody is messaged by itself (src/app/api/book/[username]/route.ts, src/app/api/bookings/route.ts).
create table if not exists public.booking_waits (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references public.profiles(id) on delete cascade,
  card_id     uuid references public.cards(id) on delete set null,
  name        text not null,
  phone       text not null,                              -- +91XXXXXXXXXX
  service     text not null default '',
  day         date not null,                              -- the India day wanted
  hour        numeric not null,                           -- 9, 9.5 … as the slots are counted (src/lib/booking-slots.ts)
  note        text not null default '',
  status      text not null default 'waiting' check (status in ('waiting', 'told', 'booked', 'cancelled')),
  told_at     timestamptz,                                -- the owner was told that this time came free
  created_at  timestamptz not null default now()
);
create index if not exists booking_waits_slot_idx on public.booking_waits (owner_id, day, hour) where status = 'waiting';
create unique index if not exists booking_waits_once_idx on public.booking_waits (owner_id, phone, day, hour) where status = 'waiting';
alter table public.booking_waits enable row level security;
drop policy if exists "owner reads waits" on public.booking_waits;
create policy "owner reads waits" on public.booking_waits for select using (auth.uid() = owner_id);
revoke insert, update, delete on public.booking_waits from anon, authenticated;
grant select, insert, update, delete on public.booking_waits to service_role;

-- Back to before: alter table public.ms_bills drop column if exists accepted; drop table if exists public.ms_udhaar; drop table if exists public.booking_waits;
