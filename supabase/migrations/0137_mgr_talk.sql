-- 0137: the AI Manager keeps the conversation (27 Dec 2026): what the owner said in its popup and what it answered, so that the next
-- sentence is understood ("make that one 900", "and last month?"), also on another phone or after the app was closed.
-- Adds only; safe to run before or after the deploy, and again. Until it has run nothing breaks: only the talk before is not known.
-- Lines older than 30 days are deleted by the app as new ones are written (src/lib/mgr-talk.ts); "Forget everything" deletes them all.
-- The owner may read and delete their own lines; only the server (service role) writes them. Never used in an answer to a customer.
create table if not exists public.mgr_talk (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references auth.users (id) on delete cascade,
  who        text not null check (who in ('owner', 'you')),
  text       text not null check (char_length(text) <= 800),
  created_at timestamptz not null default now()
);
create index if not exists mgr_talk_owner_idx on public.mgr_talk (owner_id, created_at desc);
alter table public.mgr_talk enable row level security;
revoke all on public.mgr_talk from public, anon, authenticated;
grant select, delete on public.mgr_talk to authenticated;
grant select, insert, update, delete on public.mgr_talk to service_role;
drop policy if exists mgr_talk_own_read on public.mgr_talk;
create policy mgr_talk_own_read on public.mgr_talk for select to authenticated using (owner_id = auth.uid());
drop policy if exists mgr_talk_own_delete on public.mgr_talk;
create policy mgr_talk_own_delete on public.mgr_talk for delete to authenticated using (owner_id = auth.uid());

select 'manager talk ready' as done;
