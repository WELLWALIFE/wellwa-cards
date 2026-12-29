-- 0147: batch and expiry for stock and bills (owner, 29 Dec 2026 — the comparison row where Vyapar / myBillBook lead: medicines, food,
-- cosmetics). A counted item may "track batch and expiry": each purchase brings a batch (number, mfg, expiry, qty, cost, MRP); a bill
-- takes the batch that expires first (FEFO) unless the counter picks another; the bill prints batch and expiry on the line. The line
-- keeps batchId / batchNo / expiry INSIDE the bill's JSON lines (ms_bills.lines, ms_papers.lines) — no new column, nothing changes for
-- a bill without batches. ms_items.qty stays the WHOLE stock; a batch is a part of it, so every count, report and book of an item
-- without batches gives the same numbers as before. Service role only (RLS on, nothing granted). Safe to run more than once.

alter table public.ms_items add column if not exists track_batch boolean not null default false;

create table if not exists public.ms_batches (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null references public.profiles(id) on delete cascade,
  item_id      uuid not null references public.ms_items(id) on delete cascade,
  batch_no     text not null default '',
  mfg_date     date,
  expiry_date  date,
  qty          integer not null default 0,                 -- pieces of this batch on the shelf now
  cost         bigint not null default 0,                  -- what one cost, paise (as typed on the purchase)
  mrp          bigint not null default 0,                  -- printed MRP of this batch, paise
  purchase_id  uuid references public.ms_purchases(id) on delete set null,
  note         text not null default '',                   -- why pieces were taken out by hand (expired, thrown away…)
  created_at   timestamptz not null default now()
);
create index if not exists ms_batches_item_idx on public.ms_batches (owner_id, item_id, expiry_date);
create index if not exists ms_batches_expiry_idx on public.ms_batches (owner_id, expiry_date) where qty > 0 and expiry_date is not null;

-- A batch's count moves in one statement, like ms_qty_add, so two counters selling at once never lose a count.
create or replace function public.ms_batch_qty_add(p_owner uuid, p_batch uuid, p_delta integer)
returns integer language sql security definer set search_path = public as $$
  update public.ms_batches set qty = qty + p_delta where id = p_batch and owner_id = p_owner returning qty;
$$;
revoke all on function public.ms_batch_qty_add(uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.ms_batch_qty_add(uuid, uuid, integer) to service_role;

alter table public.ms_batches enable row level security;
revoke all on public.ms_batches from anon, authenticated;
