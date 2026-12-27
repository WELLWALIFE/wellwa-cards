-- 0139: what the app does on the owner's Google besides a linked profile (27 Dec 2026: "गूगल प्रोफाइल बनाना नहीं आता तो AI बना दे").
--   kind 'profile' = a Google login that has no Business Profile yet: the app makes one on it (src/lib/gbp-make-server.ts).
--   kind 'files'   = Google Forms and Sheets the app makes and reads (only files it made itself: Google's drive.file permission).
-- Kept apart from google_accounts on purpose: everything that posts to Google reads that table and expects a location in it.
-- Holds sign-in tokens: nobody but the server reads it. Adds only; safe to run before or after the deploy, and again.
create table if not exists public.google_work (
  owner_id         uuid not null references auth.users (id) on delete cascade,
  kind             text not null check (kind in ('profile', 'files')),
  access_token     text not null default '',
  refresh_token    text not null default '',
  token_expires_at timestamptz,
  status           text not null default 'ok' check (status in ('ok', 'reconnect')),
  data             jsonb not null default '{}'::jsonb,   -- profile: the account and the location made; files: the forms and sheets
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  primary key (owner_id, kind)
);
alter table public.google_work enable row level security;
revoke all on public.google_work from public, anon, authenticated;
grant select, insert, update, delete on public.google_work to service_role;

select 'google work ready' as done;
