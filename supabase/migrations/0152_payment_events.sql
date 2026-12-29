-- 0152: "Payment sound" — our own soundbox (29 Dec 2026; the comparison row "Loan और payment की आवाज़", Paytm / PhonePe / BharatPe lead).
-- A soundbox of a payment app announces what ITS bank account received. Shubhora has no bank's data, so it announces what the app itself
-- KNOWS came in: a bill paid online through the shop's Razorpay (api/mb/paid), a paid order of the website's cart (shop_orders, 0146),
-- a payment the counter wrote on a bill or a repair job, a receipt (advance), a sum written by hand on the sound page.
-- Every one of these paths calls ONE helper, notePayment() (src/lib/payment-note.ts), which writes one row here and — when the shop's
-- switch is on — sends the owner's phones a push; the open app reads the new rows (api/mobile/sound) and speaks them.
-- `ref` is the event's own name ("rzp:plink_…", "bill:<id>:<key>", "shop-order:<id>"): the same payment, told twice, is written once.
-- Read and written only by the server (service key), after the workspace check of Bills & accounts. Safe to run more than once.
-- Until it is run nothing changes: the helper finds no table, writes nothing and says so quietly; the pushes go out all the same.

create table if not exists public.payment_events (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null references public.profiles(id) on delete cascade,
  -- where the app learnt of it: bill_online (Razorpay on a bill), shop_order (website cart), bill_counter (a payment written on a
  -- bill or a repair job), receipt (an advance / money against the account), wa_order (a WhatsApp order, when that path can tell),
  -- hand (typed on the sound page: a QR payment that is on no bill)
  source       text not null check (source in ('bill_online', 'shop_order', 'bill_counter', 'receipt', 'wa_order', 'hand')),
  amount_paise bigint not null check (amount_paise > 0),
  payer        text not null default '',                 -- the customer's name, else their number, else ''
  ref          text not null check (length(ref) between 1 and 160),
  mode         text not null default '',                 -- cash, upi, card, bank, cheque, razorpay, other
  href         text not null default '',                 -- the screen that shows it (the bill, the order)
  test         boolean not null default false,           -- a test key: no real money
  by_name      text not null default '',                 -- who wrote it, when a person did
  at           timestamptz not null default now(),       -- when the money came (Razorpay's time where it says one)
  created_at   timestamptz not null default now(),
  unique (owner_id, ref)
);
create index if not exists payment_events_owner_at_idx on public.payment_events (owner_id, at desc);

alter table public.payment_events enable row level security;
revoke all on public.payment_events from anon, authenticated;
grant select, insert, update, delete on public.payment_events to service_role;

-- Back to before: drop table if exists public.payment_events;
