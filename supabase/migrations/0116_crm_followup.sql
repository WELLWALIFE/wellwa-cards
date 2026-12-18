-- CRM automatic follow-up sequence (Part 4, 18 Dec 2026). Safe to run again. Until this runs nothing changes: the cron
-- (/api/cron/crm-followup) does nothing, CRM → Settings → "Auto follow-up" says "Run migration 0116", and the lead page shows no line.
--
--   crm_followups   one row per lead that entered the sequence (lib/crm-followup.ts): which step is next and when, how it started
--                   (inbound = the customer wrote first, call = a connected call, manual = restarted from the lead page), and
--                   why it stopped (replied / converted / lost / opted_out / not_interested / blocked / done / manual …).
--                   A lead with a stopped row is never started again by itself — only "Restart" on the lead page does that.
-- Read and written by the server only (service role), like the sales team tables (0115): no policy = no access from the app.

create table if not exists public.crm_followups (
  lead_id       uuid primary key references public.leads(id) on delete cascade,
  owner_id      uuid not null references public.profiles(id) on delete cascade,
  step          int not null default 0,                 -- index of the NEXT step to send (0 = the first)
  next_at       timestamptz,                            -- when that step is due (already moved into 10:00–19:00 IST)
  started_at    timestamptz not null default now(),
  started_by    text not null default 'inbound' check (started_by in ('inbound', 'call', 'manual')),
  stopped_at    timestamptz,
  stop_reason   text not null default '',
  last_error    text not null default '',
  sends         int not null default 0,                 -- messages actually sent (a hand-off task is not counted)
  fails         int not null default 0,                 -- failures of the current step (1 = retried once already)
  last_sent_at  timestamptz,                            -- the last automatic send / hand-off (a reply after it stops the sequence)
  updated_at    timestamptz not null default now()
);
create index if not exists crm_followups_due_idx on public.crm_followups (next_at) where stopped_at is null;
create index if not exists crm_followups_owner_idx on public.crm_followups (owner_id) where stopped_at is null;

alter table public.crm_followups enable row level security;   -- service role only
grant all on public.crm_followups to service_role;

select 'crm follow-up ready' as status;
