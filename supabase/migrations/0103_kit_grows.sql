-- 0103 — The kit grows by itself (Phase 7 of docs/website-engine-roadmap.md, round 1: docs/kit-grows.md).
-- Two tables, both read and written by the server only (service role). Safe to run more than once. Nothing in the app needs them
-- to exist: Super Admin → Kit inbox shows "not set up yet" until this is applied.
--
--   kit_drafts        a section the kit did not have, drafted by the AI as a RECIPE (data, never code — src/lib/kit-recipe.ts).
--                     status: new → (benched) → approved | rejected. Super Admin decides in /admin/kit-drafts.
--   kit_look_events   what owners do with a look in the on-page editor: kept / undone / replaced, with the section, the look and the
--                     shop's trade group. src/lib/kit-usage.ts turns them into a score per look. Nothing writes here yet (round 2).

create table if not exists public.kit_drafts (
  id           uuid primary key default gen_random_uuid(),
  recipe_id    text not null,                      -- recipe.id ("brands-we-stock"), for reading the list without opening the JSON
  recipe       jsonb not null,                     -- the recipe as validateRecipe() returned it
  need         text not null default '',           -- what the shop needed that the kit lacked, in plain words
  trade_group  text not null default 'general',    -- site-advanced-archetypes.ts GROUPS key
  status       text not null default 'new' check (status in ('new', 'benched', 'approved', 'rejected')),
  bench        jsonb,                              -- the bench's result for it (score, issues) once round 2 runs it
  card_id      uuid references public.cards(id) on delete set null,  -- the website it was drafted for, if any
  created_by   text not null default 'ai',         -- 'ai' (drafted during a build) or the admin who asked for it
  created_at   timestamptz not null default now(),
  decided_by   text,
  decided_at   timestamptz,
  note         text
);
create index if not exists kit_drafts_status_created on public.kit_drafts (status, created_at desc);
create index if not exists kit_drafts_recipe_id on public.kit_drafts (recipe_id);

alter table public.kit_drafts enable row level security;
-- No policy: only the service role (the admin API) reads or writes.

create table if not exists public.kit_look_events (
  id           bigint generated always as identity primary key,
  kind         text not null check (kind in ('kept', 'undone', 'replaced')),
  section      text not null,                      -- a section key ("services"), a whole-page design's part ("hero") or "draft"
  variant      text not null,                      -- the look's id ("price-list"), or a drafted section's recipe id
  trade_group  text not null default 'general',
  design       text not null default '',           -- the whole-page design's mark or the archetype the site wears, for later study
  card_id      uuid references public.cards(id) on delete set null,
  owner_id     uuid,
  at           timestamptz not null default now()
);
create index if not exists kit_look_events_look on public.kit_look_events (section, variant);
create index if not exists kit_look_events_at on public.kit_look_events (at desc);

alter table public.kit_look_events enable row level security;
-- No policy: only the service role writes (the events API of round 2) and reads (the scores).
