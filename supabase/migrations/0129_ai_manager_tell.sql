-- 0129 — AI Manager as the general manager, phase 2: "tell the manager, it does it" (owner, 24 Dec 2026: "app ke andar jo kuch
-- karna ho, karana ho — website edit, poster change — sirf manager ko bol ke kara paaye; manager karke dega"). One table of its
-- own; nothing that exists is changed. Safe to run more than once.
--   gm_commands   one row for each thing the owner told it to do: what was said, what it understood, the card the owner was shown,
--                 the owner's yes or no, what was done, and what is needed to take it back

create table if not exists public.gm_commands (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references public.profiles(id) on delete cascade,
  said       text not null default '',               -- the owner's own words
  source     text not null default 'app',            -- where it was said: 'app' (the screen)
  kind       text not null default '',               -- which action: site_edit | price | product_add | product_off | item_add | stock | poster_make |
                                                     -- poster_words | lead_add | lead_note | lead_stage | lead_task | bill | bill_pay | work | remind
  plan       jsonb not null default '{}'::jsonb,     -- everything a yes needs, with the records the app itself found (never an id from the AI)
  card       jsonb not null default '{}'::jsonb,     -- what the owner was shown before the yes: {"title":"…","lines":["…"],"cost":"…","warn":["…"],"undo":true}
  undo       jsonb,                                  -- what is needed to take it back (for a website change: the website as it was); null = cannot
  can_undo   boolean not null default false,
  status     text not null default 'waiting' check (status in ('waiting','doing','done','refused','failed','undone','expired')),
  result     jsonb not null default '{}'::jsonb,     -- what was done, in words for the owner: {"text":"…","link":{…},"image":"…"}
  created_at timestamptz not null default now(),
  decided_at timestamptz,                            -- when the owner said yes or no
  claimed_at timestamptz                             -- when it was last taken up (a yes, a take-back): work that never comes back is told apart by it
);
create index if not exists gm_commands_owner_idx on public.gm_commands(owner_id, created_at desc);

alter table public.gm_commands enable row level security;
drop policy if exists "owner reads gm_commands" on public.gm_commands;
create policy "owner reads gm_commands" on public.gm_commands for select using (auth.uid() = owner_id);
