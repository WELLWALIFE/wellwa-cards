-- Shubhora inside ChatGPT and Claude (27 Dec 2026): the logins the owner gave to those apps. src/lib/mcp-auth.ts.
-- Only hashes of the codes and tokens are kept. The server reads and writes these; nobody else can.
create table if not exists public.app_clients (
  id text primary key,
  name text not null default '',
  redirect_uris text[] not null check (array_length(redirect_uris, 1) between 1 and 10),
  created_at timestamptz not null default now()
);
create table if not exists public.app_codes (
  hash text primary key,
  owner_id uuid not null references auth.users (id) on delete cascade,
  client_id text not null,
  redirect_uri text not null,
  challenge text not null,
  scope text not null check (scope in ('read', 'write')),
  app text not null default '',
  expires_at timestamptz not null
);
create table if not exists public.app_logins (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  client_id text not null,
  app text not null default '',
  scope text not null check (scope in ('read', 'write')),
  access_hash text not null unique,
  access_until timestamptz not null,
  refresh_hash text not null unique,
  refresh_was text not null default '',
  turned_at timestamptz not null default now(),
  used_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists app_logins_owner_idx on public.app_logins (owner_id);
create index if not exists app_logins_was_idx on public.app_logins (refresh_was) where refresh_was <> '';
alter table public.app_clients enable row level security;
alter table public.app_codes enable row level security;
alter table public.app_logins enable row level security;
revoke all on public.app_clients, public.app_codes, public.app_logins from public, anon, authenticated;
grant select, insert, update, delete on public.app_clients, public.app_codes, public.app_logins to service_role;
