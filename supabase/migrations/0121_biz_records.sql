-- 0121: "More tools" (owner, 23 Dec 2026, after the Odoo comparison): complaints, events, feedback forms, courses, rentals, tasks,
-- approvals, notes, documents, hiring, leave, duty roster, salary slips — every one is a list of small records of one owner, so
-- they share ONE table. `kind` says which tool (src/lib/biz.ts holds the list and each tool's fields); the few things every tool
-- shows or searches are columns, the rest is in `data`. A record with a parent is an answer to it (a registration for an event, an
-- application for a job). Additive only: nothing existing is changed.
create table if not exists public.biz_records (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null references auth.users(id) on delete cascade,
  kind          text not null,
  parent_id     uuid references public.biz_records(id) on delete cascade,
  title         text not null default '',
  person        text not null default '',
  phone         text not null default '',
  amount_paise  bigint not null default 0,
  day           date,
  status        text not null default '',
  data          jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists biz_records_owner_kind_idx on public.biz_records (owner_id, kind, created_at desc);
create index if not exists biz_records_parent_idx on public.biz_records (parent_id) where parent_id is not null;
-- Only the server (service role) reads and writes it; the app's own routes check the owner. No policy = no direct access.
alter table public.biz_records enable row level security;
