-- Facebook / Instagram Lead Ads forms straight into the CRM (Part 6, 18 Dec 2026). Safe to run again. Until this runs nothing
-- changes: the "Connect Facebook lead forms" button stays hidden and /api/meta/webhook answers 200 and only logs.
--
--   fb_lead_pages        a Facebook Page whose lead forms go to ONE owner's CRM (page_id is the key: a Page maps to one account).
--                        page_token = the Page token from the separate lead-forms login (never expires while the login stands);
--                        user_token = that login's long-lived user token. last_lead_at / last_error show on CRM → Lead sources.
--   fb_leadgen_seen      every leadgen id the webhook brought, once (Meta resends): what became of it (ok / failed / no_page /
--                        no_phone / pending / owner_changed / dropped), the lead made, the error. A failed one (or one left pending
--                        over 10 minutes by a restart) is tried again on the next webhook of that
--                        Page or by the owner's "Retry" button — only for the owner it was first meant for (owner_id is set
--                        when it arrives); a Page that changed hands gets owner_changed, a Disconnect drops that owner's waiting rows.
--   fb_lead_candidates   the Pages of the owner's last lead-forms login, waiting for the SAME logged-in owner to tick them (15 minutes).
-- Tokens: read and written by the server only (service role), like 0115-0117: RLS on, no policy = no access from the app or anon key.

create table if not exists public.fb_lead_pages (
  page_id       text primary key,
  owner_id      uuid not null references public.profiles(id) on delete cascade,
  page_name     text not null default '',
  page_token    text not null default '',
  user_token    text,
  meta_user_id  text,
  connected_at  timestamptz not null default now(),
  last_lead_at  timestamptz,
  last_error    text not null default '',
  subscribed    boolean not null default false
);
create index if not exists fb_lead_pages_owner_idx on public.fb_lead_pages (owner_id);
alter table public.fb_lead_pages enable row level security;   -- service role only
grant all on public.fb_lead_pages to service_role;

create table if not exists public.fb_leadgen_seen (
  leadgen_id  text primary key,
  page_id     text not null default '',
  owner_id    uuid references public.profiles(id) on delete cascade,
  lead_id     uuid references public.leads(id) on delete set null,
  status      text not null default 'pending' check (status in ('pending', 'ok', 'failed', 'no_page', 'no_phone', 'owner_changed', 'dropped')),
  error       text not null default '',
  tries       int not null default 0,
  raw         jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists fb_leadgen_seen_owner_idx on public.fb_leadgen_seen (owner_id, created_at desc);
create index if not exists fb_leadgen_seen_retry_idx on public.fb_leadgen_seen (page_id, created_at) where status in ('failed', 'pending');
alter table public.fb_leadgen_seen enable row level security;   -- service role only
grant all on public.fb_leadgen_seen to service_role;

create table if not exists public.fb_lead_candidates (
  owner_id      uuid not null references public.profiles(id) on delete cascade,
  page_id       text not null,
  page_name     text not null default '',
  page_token    text not null default '',
  user_token    text,
  meta_user_id  text,
  created_at    timestamptz not null default now(),
  primary key (owner_id, page_id)
);
alter table public.fb_lead_candidates enable row level security;   -- service role only
grant all on public.fb_lead_candidates to service_role;
