-- GST in Bills & accounts (owner, 28 Dec 2026: "क्या साथ में हम जीएसटी वाला काम कर सकते हैं?"; docs/business-360.md, part 2).
-- These need a place:
--  · the tax details of a supplier's bill (HSN, taxable value, rate, CGST / SGST / IGST, credit allowed or not);
--  · what the government sites gave back for a bill (e-way bill number, IRN, acknowledgement) and the address / transport typed for them;
--  · the month's GSTR-2B file, as the owner downloaded it from the GST portal, and the credit left from the month before;
--  · filing GSTR-1 and GSTR-3B through a GST Suvidha Provider (owner, 28 Dec 2026): the connection of a GSTIN, and where each return
--    stands. These two stay empty until the provider's keys are set on the server.
-- Only the signed-in owner files, by their own tap and OTP. The GST portal's password is never asked, an OTP is never kept.
-- Read and written only by the server (service key) after checking the workspace, like the rest of Bills & accounts. Safe to run more
-- than once. Until it is run, purchases, bills and papers work as before and the GST page only says that it is not switched on yet.

-- null = "tax details missing" (every purchase made before today)
alter table public.ms_purchases add column if not exists gst jsonb;
comment on column public.ms_purchases.gst is 'GST on the supplier''s bill: { kind tax|none, inter, with, rcm, rows [{ name, hsn, bp, taxable, igst, cgst, sgst, credit }] } in paise and basis points; null = not filled';

-- the buyer's address, transport, and the numbers received (a challan keeps the same in ms_papers.meta.gov)
alter table public.ms_bills add column if not exists gov jsonb;
comment on column public.ms_bills.gov is 'e-way bill / e-invoice: { to, ship, move, items, num { ewb, ewbAt, ewbTill, irn, ack, ackAt, qr } }';

create table if not exists public.ms_gst_months (
  owner_id uuid not null references public.profiles(id) on delete cascade,
  month text not null check (month ~ '^20[0-9]{2}-(0[1-9]|1[0-2])$'),
  -- the bills read from the GSTR-2B file of the month (lib/gst.ts, TwoBDoc[]); null = no file yet
  docs jsonb,
  -- { name, made, other, rejected, count }: what the file was, for the line on the screen
  file jsonb,
  file_at timestamptz,
  file_by text not null default '',
  -- credit left from the month before, as the portal shows it: { igst, cgst, sgst } in paise
  opening jsonb not null default '{}'::jsonb,
  -- where the credit is taken from: 'books' (purchases) or '2b' (the file)
  basis text not null default '2b' check (basis in ('books', '2b')),
  updated_at timestamptz not null default now(),
  primary key (owner_id, month)
);

create index if not exists ms_purchases_owner_day_idx on public.ms_purchases (owner_id, bill_date);

-- The connection with the GST system for one GSTIN: made by the owner with an OTP, over after some hours.
create table if not exists public.ms_gst_links (
  owner_id uuid primary key references public.profiles(id) on delete cascade,
  gstin text not null check (gstin ~ '^[0-9]{2}[0-9A-Z]{13}$'),
  -- the user name of the GST portal, so that the next OTP can be asked for (never the password)
  username text not null default '',
  test boolean not null default false,
  -- the provider's pass, sealed like the customers' Razorpay secrets (AES-256-GCM); never sent to a browser, never logged
  session text,
  session_until timestamptz,
  -- when an OTP was last asked for, and how many that day: the next one has to wait a little, and a day has an end to it
  otp_at timestamptz,
  otp_day date,
  otp_count integer not null default 0,
  updated_at timestamptz not null default now()
);

-- One return of one GSTIN for one month. The unique key is the lock against filing twice, also from a second account with the same GSTIN.
create table if not exists public.ms_gst_returns (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  gstin text not null check (gstin ~ '^[0-9]{2}[0-9A-Z]{13}$'),
  kind text not null check (kind in ('gstr1', 'gstr3b')),
  month text not null check (month ~ '^20[0-9]{2}-(0[1-9]|1[0-2])$'),
  -- made with the provider's test keys: nothing real was filed, and it never stands in the way of the real return
  test boolean not null default false,
  -- lib/gst-filing.ts, ReturnState
  state text not null default 'new' check (state in ('new', 'sending', 'refused', 'ready', 'differs', 'filing', 'unsure', 'filed')),
  nil boolean not null default false,
  -- what the GST system is working on, and its reference number
  step text not null default '' check (step in ('', 'save', 'proceed')),
  ref text not null default '',
  -- what was sent (GSTR-1: the totals of each table; GSTR-3B: the return), and a fingerprint of the books it was made from
  sent jsonb,
  hash text not null default '',
  -- our figures beside the portal's as the owner saw them, a fingerprint of the portal's, and what was to be paid (GSTR-3B)
  rows jsonb,
  seen text not null default '',
  due jsonb,
  errors jsonb,
  sent_at timestamptz,
  tried_at timestamptz,
  ack text not null default '',
  arn text not null default '',
  filed_on date,
  filed_by_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (gstin, kind, month, test)
);
create index if not exists ms_gst_returns_owner_idx on public.ms_gst_returns (owner_id, month);

-- A filed return is closed for good: only its ARN and date may still be written in, whoever asks.
create or replace function public.ms_gst_return_closed()
returns trigger language plpgsql set search_path = public as $$
begin
  if old.state = 'filed' and (to_jsonb(new) - array['arn', 'filed_on', 'updated_at']) is distinct from (to_jsonb(old) - array['arn', 'filed_on', 'updated_at']) then
    raise exception 'This return is filed and cannot be changed';
  end if;
  return new;
end $$;
drop trigger if exists ms_gst_returns_closed on public.ms_gst_returns;
create trigger ms_gst_returns_closed before update on public.ms_gst_returns for each row execute function public.ms_gst_return_closed();

alter table public.ms_gst_months enable row level security;
alter table public.ms_gst_links enable row level security;
alter table public.ms_gst_returns enable row level security;
revoke all on public.ms_gst_months, public.ms_gst_links, public.ms_gst_returns from anon, authenticated;
