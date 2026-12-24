-- 0124 — AI Manager with its own WhatsApp number (owner, 24 Dec 2026: "iska apna ek alg se whats app no hona chieye … complete
-- organization ko dekhana, overview karna"). The number is linked beside the business number; what the team and the owner write
-- to it is kept here and not in wa_messages, because a row there makes a customer lead. Additive only.
alter table public.mgr_settings add column if not exists line_phone text not null default '';      -- "+9197…" once linked; '' = the business number is used, as before
alter table public.mgr_settings add column if not exists watch jsonb not null default '{}'::jsonb;  -- what it may find and give by itself: {"leads":true,"stock":true,"payments":true,"sales":true}
alter table public.mgr_tasks    add column if not exists ref text;                                  -- work the AI Manager found itself ("low:<item>:2026-12"): never made twice
create unique index if not exists mgr_tasks_ref_idx on public.mgr_tasks(owner_id, ref);             -- rows without a ref (null) are not limited

create table if not exists public.mgr_messages (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references public.profiles(id) on delete cascade,
  phone      text not null,
  wa_id      text not null,
  direction  text not null check (direction in ('in','out')),
  kind       text not null default 'text',
  text       text not null default '',
  sent_at    timestamptz not null default now(),
  unique (owner_id, wa_id)
);
create index if not exists mgr_messages_thread_idx on public.mgr_messages(owner_id, phone, sent_at desc);
alter table public.mgr_messages enable row level security;
drop policy if exists "owner reads mgr_messages" on public.mgr_messages;
create policy "owner reads mgr_messages" on public.mgr_messages for select using (auth.uid() = owner_id);
grant select on public.mgr_messages to authenticated;
grant all on public.mgr_messages to service_role;
