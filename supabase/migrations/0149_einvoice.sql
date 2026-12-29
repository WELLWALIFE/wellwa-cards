-- E-invoice (IRN + signed QR) and e-way bill made straight from a bill (owner, 29 Dec 2026; docs/business-360.md, part 2). Until now the
-- app only made the files for the government sites' bulk upload (migration 0143: ms_bills.gov). From here it can also send them through
-- a GST Suvidha Provider with the shop's own API credentials (kept sealed in owner_prefs.crm.msGsp, lib/einvoice-server.ts), and keep
-- what came back. The numbers are still mirrored into ms_bills.gov.num, so the bill, the slip and the customer's link print them as before.
-- Nothing here is read by a browser: every read and write goes through the server after checking the workspace (service key).
-- Safe to run more than once. Until it is run the buttons say that direct e-invoicing is being switched on; the files work as before.

-- One e-invoice of one bill. "sending" and "made" are live: a bill may have only one of those at a time (the lock against two taps).
create table if not exists public.ms_gst_einvoices (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  bill_id uuid not null,
  gstin text not null check (gstin ~ '^[0-9]{2}[0-9A-Z]{13}$'),
  -- made against the sandbox of the government site: not a real e-invoice
  test boolean not null default false,
  -- sending: asked, no answer kept yet · made: IRN received · cancelled: cancelled on the site (within 24 h) · failed: the site said no
  -- unsure: no clear answer came; "Look it up" asks the site whether the IRN exists
  status text not null default 'sending' check (status in ('sending', 'made', 'cancelled', 'failed', 'unsure')),
  irn text not null default '',
  ack_no text not null default '',
  ack_dt timestamptz,
  -- the text of the signed QR code (three parts with dots): the bill prints it as a QR code
  signed_qr text not null default '',
  -- the signed invoice (JWS) as the site gave it; the shop's proof
  signed_invoice text not null default '',
  -- the e-way bill made in the same step, when transport was given
  ewb_no text not null default '',
  ewb_valid_till timestamptz,
  error text not null default '',
  -- what was sent (schema 1.1) and what came back, as they were
  raw jsonb,
  cancel_reason text not null default '',
  cancel_remark text not null default '',
  cancelled_at timestamptz,
  made_by_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ms_gst_einvoices_owner_idx on public.ms_gst_einvoices (owner_id, bill_id);
create unique index if not exists ms_gst_einvoices_live_idx on public.ms_gst_einvoices (bill_id) where status in ('sending', 'made');

-- One e-way bill of one bill (a challan's e-way bill is still made by file). Vehicle changes are added to `moves`.
create table if not exists public.ms_gst_eway (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  bill_id uuid not null,
  gstin text not null check (gstin ~ '^[0-9]{2}[0-9A-Z]{13}$'),
  test boolean not null default false,
  status text not null default 'sending' check (status in ('sending', 'made', 'cancelled', 'failed', 'unsure')),
  -- made through the e-invoice (with the IRN) or through the e-way bill system on its own
  via text not null default 'ewb' check (via in ('irn', 'ewb')),
  ewb_no text not null default '',
  ewb_dt timestamptz,
  valid_upto timestamptz,
  vehicle text not null default '',
  distance integer not null default 0,
  -- 1 road, 2 rail, 3 air, 4 ship
  mode text not null default '1',
  trans_id text not null default '',
  trans_name text not null default '',
  doc_no text not null default '',
  doc_dt date,
  -- [{ at, vehicle, from, reason, remark, validUpto }] — every vehicle change, newest last
  moves jsonb not null default '[]'::jsonb,
  error text not null default '',
  raw jsonb,
  cancel_reason text not null default '',
  cancel_remark text not null default '',
  cancelled_at timestamptz,
  made_by_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ms_gst_eway_owner_idx on public.ms_gst_eway (owner_id, bill_id);
create unique index if not exists ms_gst_eway_live_idx on public.ms_gst_eway (bill_id) where status in ('sending', 'made');

-- The mark GSTR-1 reads: this bill has a live e-invoice, so the GST portal fills it into GSTR-1 by itself (lib/gst-filing.ts).
alter table public.ms_bills add column if not exists einv boolean not null default false;
comment on column public.ms_bills.einv is 'true = a live e-invoice (IRN) exists for this bill; GSTR-1 shows it as filled in by the portal itself';

alter table public.ms_gst_einvoices enable row level security;
alter table public.ms_gst_eway enable row level security;
revoke all on public.ms_gst_einvoices, public.ms_gst_eway from anon, authenticated;
