-- 0136: the AI Manager's mind (26 Dec 2026): what its thinking costs each account a day, and what it remembers about the person.
-- Adds only; safe to run before or after the deploy, and again. Until it has run the app works as before: the daily limit is counted
-- in each server process's own memory (src/lib/ai-usage.ts) and nothing is remembered about the person (src/lib/partner-talk.ts).

-- 1. ai_spend: one row per account per day (India's day). micro = millionths of a rupee (₹1 = 1,000,000), whole numbers.
--    Over the day's limit the manager still answers, from the light model. Only the server (service role) reads or writes it:
--    row level security on, and no policy for a browser.
create table if not exists public.ai_spend (
  owner_id uuid   not null references auth.users (id) on delete cascade,
  day      date   not null,
  micro    bigint not null default 0,
  calls    int    not null default 0,
  primary key (owner_id, day)
);
alter table public.ai_spend enable row level security;
revoke all on public.ai_spend from public, anon, authenticated;
grant select, insert, update, delete on public.ai_spend to service_role;

-- Adds the cost of one call and gives back the day's total, in one step (two server processes never lose each other's count).
create or replace function public.ai_spend_add(p_owner uuid, p_day date, p_micro bigint)
returns bigint language sql security definer set search_path = public as $$
  insert into public.ai_spend as s (owner_id, day, micro, calls)
  values (p_owner, p_day, greatest(coalesce(p_micro, 0), 0), 1)
  on conflict (owner_id, day) do update set micro = s.micro + greatest(coalesce(p_micro, 0), 0), calls = s.calls + 1
  returning micro;
$$;
revoke all on function public.ai_spend_add(uuid, date, bigint) from public, anon, authenticated;
grant execute on function public.ai_spend_add(uuid, date, bigint) to service_role;

-- 2. mgr_memory: short notes about the OWNER themself (what to call them, routine, goals, likes and dislikes), written by the AI Manager
--    when it talks to them. Used only when it talks to the owner, never in an answer to a customer. The owner sees every note and can
--    delete one or all (AI Manager screen → "What I remember about you"). The owner may read and delete their own rows; only the server
--    (service role) writes them.
create table if not exists public.mgr_memory (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references auth.users (id) on delete cascade,
  text       text not null check (char_length(text) <= 200),
  kind       text not null default 'fact',
  created_at timestamptz not null default now()
);
create index if not exists mgr_memory_owner_idx on public.mgr_memory (owner_id, created_at);
alter table public.mgr_memory enable row level security;
revoke all on public.mgr_memory from public, anon, authenticated;
grant select, delete on public.mgr_memory to authenticated;
grant select, insert, update, delete on public.mgr_memory to service_role;
drop policy if exists mgr_memory_own_read on public.mgr_memory;
create policy mgr_memory_own_read on public.mgr_memory for select to authenticated using (owner_id = auth.uid());
drop policy if exists mgr_memory_own_delete on public.mgr_memory;
create policy mgr_memory_own_delete on public.mgr_memory for delete to authenticated using (owner_id = auth.uid());

select 'ai spend and manager memory ready' as done;
