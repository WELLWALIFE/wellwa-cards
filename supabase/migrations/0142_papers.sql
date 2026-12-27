-- 0142: business papers (owner, 27 Dec 2026: "चालान भी बनना चाहिए, पीओ भी बनना चाहिए"). One table for every paper of a company that is
-- not itself a bill: proforma, customer's order, delivery challan, purchase order, goods received note, receipt, payment voucher,
-- debit note. Bills stay in ms_bills, purchases in ms_purchases, expenses in ms_expenses; a paper points at them. Read and written
-- only through the app's API with the service role (RLS on, nothing granted). Safe to run more than once.
create table if not exists public.ms_papers (
  id              uuid primary key default gen_random_uuid(),
  owner_id        uuid not null references public.profiles(id) on delete cascade,
  kind            text not null check (kind in ('proforma','order','challan','po','grn','receipt','voucher','debit')),
  number          integer not null,
  fin_year        text not null,
  code            text not null,
  status          text not null default 'open' check (status in ('open','part','done','cancelled')),
  party_name      text not null default '',
  party_phone     text not null default '',
  party_gstin     text not null default '',
  party_state     text not null default '',
  party_address   text not null default '',
  ship_to         text not null default '',
  lines           jsonb not null default '[]'::jsonb,     -- PaperLine[] (lib/papers.ts)
  discount_paise  bigint not null default 0,
  total_paise     bigint not null default 0,              -- worked out by the server; for a receipt / voucher: the money
  gst_paise       bigint not null default 0,
  gst_on          boolean not null default false,
  meta            jsonb not null default '{}'::jsonb,     -- PaperMeta
  notes           text not null default '',
  from_id         uuid references public.ms_papers(id) on delete set null,     -- the paper this one was made from
  from_bill       uuid references public.ms_bills(id) on delete set null,      -- … or the estimate
  bill_id         uuid references public.ms_bills(id) on delete set null,      -- the bill made from it / the bill a receipt is for
  purchase_id     uuid references public.ms_purchases(id) on delete set null,
  expense_id      uuid references public.ms_expenses(id) on delete set null,
  token           text not null default replace(gen_random_uuid()::text, '-', ''),
  client_id       text,
  store           text not null default '',
  created_by      uuid references public.profiles(id) on delete set null,
  created_by_name text not null default '',
  cancel_reason   text not null default '',
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (owner_id, kind, fin_year, number)
);
create index if not exists ms_papers_owner_idx on public.ms_papers (owner_id, kind, created_at desc);
create index if not exists ms_papers_from_idx on public.ms_papers (from_id) where from_id is not null;
create index if not exists ms_papers_bill_idx on public.ms_papers (bill_id) where bill_id is not null;
create unique index if not exists ms_papers_client_idx on public.ms_papers (owner_id, client_id) where client_id is not null;
create unique index if not exists ms_papers_purchase_idx on public.ms_papers (purchase_id, kind) where purchase_id is not null and kind in ('po','grn');
create unique index if not exists ms_papers_expense_idx on public.ms_papers (expense_id) where expense_id is not null;
create unique index if not exists ms_papers_pay_idx on public.ms_papers (bill_id, (meta->>'pay_at')) where kind = 'receipt' and bill_id is not null and meta ? 'pay_at';

-- A bill made straight from an order or a proforma remembers it, so the order knows what has gone.
alter table public.ms_bills add column if not exists from_paper uuid references public.ms_papers(id) on delete set null;
create index if not exists ms_bills_paper_idx on public.ms_bills (from_paper) where from_paper is not null;

alter table public.ms_papers enable row level security;
revoke all on public.ms_papers from anon, authenticated;
