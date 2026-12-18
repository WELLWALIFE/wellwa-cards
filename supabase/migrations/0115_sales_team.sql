-- Sales team (owner, 18 Dec 2026): Shubhora's own team and every franchise's team — telecallers, sales executives, managers.
-- Safe to run again. Until this runs, Admin → My team says "Run migration 0115" and nothing else changes.
--
--   sales_teams           one row per team (franchise_id null = Shubhora's own direct team): whose member-app CRM is the team's
--                         "sales CRM" (crm_owner_id) and what the team pays per sale (incentives — numbers only, no money moves)
--   sales_team_members    the people: name, mobile, role, own code (the s= of their sign-up link). An account on that mobile is
--                         only noted (found_user_id); user_id and crm_agent_id (their row in the sales CRM's team, crm_agents
--                         0035) are set when the franchise presses Confirm — sign-up has no OTP, so a number alone is not trusted
--   sales_attributions    who sold to which account (one row per customer account, written once at sign-up by the member's link)
--   payment_requests.seller_id   the member a payment link was made for
-- Every table is read and written by the server only (service role), like admin_login_events: no policy = no access from the app.

create table if not exists public.sales_teams (
  id            uuid primary key default gen_random_uuid(),
  franchise_id  uuid references public.franchises(id) on delete cascade,      -- null = Shubhora's own team
  crm_owner_id  uuid references public.profiles(id) on delete set null,       -- the account whose CRM the team works in
  incentives    jsonb not null default '{}'::jsonb,                           -- { telecaller: { type: flat|pct, value }, sales_executive: …, manager: … }
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
-- One team per franchise, and one direct team.
create unique index if not exists sales_teams_one_idx on public.sales_teams (coalesce(franchise_id, '00000000-0000-0000-0000-000000000000'::uuid));
alter table public.sales_teams enable row level security;   -- service role only
grant all on public.sales_teams to service_role;

create table if not exists public.sales_team_members (
  id            uuid primary key default gen_random_uuid(),
  franchise_id  uuid references public.franchises(id) on delete cascade,      -- null = Shubhora's own team
  name          text not null default '',
  phone         text not null default '',                                     -- ten digits
  role          text not null default 'telecaller' check (role in ('telecaller','sales_executive','manager')),
  code          text not null unique,                                         -- /start?f=<franchise>&s=<code>
  user_id       uuid references public.profiles(id) on delete set null,       -- null until the franchise CONFIRMS the account
  found_user_id uuid references public.profiles(id) on delete set null,       -- an account seen on this mobile, waiting for Confirm (gives no access)
  crm_agent_id  uuid references public.crm_agents(id) on delete set null,
  active        boolean not null default true,
  added_by      uuid,
  created_at    timestamptz not null default now(),
  linked_at     timestamptz,
  removed_at    timestamptz                                                   -- removed members stay for old sales and statements
);
create index if not exists sales_team_members_fr_idx on public.sales_team_members (franchise_id, created_at);
create index if not exists sales_team_members_user_idx on public.sales_team_members (user_id) where user_id is not null;
-- A mobile waiting for its account is found by its number when it signs up or opens the CRM.
create index if not exists sales_team_members_pending_idx on public.sales_team_members (phone) where user_id is null and removed_at is null;
-- A mobile is in a team once (a removed member may be added again).
create unique index if not exists sales_team_members_once_idx on public.sales_team_members (coalesce(franchise_id, '00000000-0000-0000-0000-000000000000'::uuid), phone) where removed_at is null;
alter table public.sales_team_members enable row level security;   -- service role only
grant all on public.sales_team_members to service_role;

create table if not exists public.sales_attributions (
  user_id       uuid primary key references public.profiles(id) on delete cascade,   -- the customer's account
  member_id     uuid references public.sales_team_members(id) on delete set null,
  franchise_id  uuid references public.franchises(id) on delete set null,
  at            timestamptz not null default now()
);
create index if not exists sales_attributions_member_idx on public.sales_attributions (member_id);
alter table public.sales_attributions enable row level security;   -- service role only (a profile column could be written by the user)
grant all on public.sales_attributions to service_role;

alter table public.payment_requests add column if not exists seller_id uuid references public.sales_team_members(id) on delete set null;
create index if not exists payment_requests_seller_idx on public.payment_requests (seller_id) where seller_id is not null;

select 'sales team ready' as status;
