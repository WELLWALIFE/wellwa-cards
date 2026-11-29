-- 0102 — Card versions: every earlier state of a card / website, kept by itself, so the owner can go back (owner, 29 Nov 2026:
-- "edit ke option perfect kaam karein" — round 1 of docs/website-framework.md). Safe to run more than once.
--
--   card_versions        one row per earlier state of cards.data (the whole card: words, photos, pages, website design).
--   cards_keep_version   BEFORE UPDATE trigger on cards: when `data` changes, the OLD data is stored first. It catches every writer
--                        at once — the app (publishCard), the website editor (/api/site/status), the AI, cron and admin routes —
--                        so no screen has to remember to do it.
--   A burst of saves (a tap saves at once on many screens) keeps ONE version: the state before the burst. A new version is
--   written only when the newest one for this card is older than 2 minutes.
--   At most 40 versions per card; the oldest go.
--
-- The owner reads their own card's versions (RLS); a restore goes through the server (src/app/api/card/versions/route.ts),
-- which writes the chosen data back — and so stores the state it replaces as a version too, so a restore can be undone.

create table if not exists public.card_versions (
  id        bigint generated always as identity primary key,
  card_id   uuid not null references public.cards(id) on delete cascade,
  owner_id  uuid not null,
  data      jsonb not null,
  saved_at  timestamptz not null default now()
);
create index if not exists card_versions_card_saved on public.card_versions (card_id, saved_at desc);

alter table public.card_versions enable row level security;
drop policy if exists card_versions_owner_read on public.card_versions;
create policy card_versions_owner_read on public.card_versions for select using (owner_id = auth.uid());
-- No insert / update / delete policy: only the trigger (security definer) and the service role write here.

create or replace function public.cards_keep_version()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  newest timestamptz;
begin
  if new.data is not distinct from old.data or old.data is null then return new; end if;
  select max(saved_at) into newest from public.card_versions where card_id = old.id;
  if newest is null or newest < now() - interval '2 minutes' then
    insert into public.card_versions (card_id, owner_id, data) values (old.id, old.owner_id, old.data);
    delete from public.card_versions
     where card_id = old.id
       and id not in (select id from public.card_versions where card_id = old.id order by saved_at desc limit 40);
  end if;
  return new;
end $$;

drop trigger if exists cards_keep_version on public.cards;
create trigger cards_keep_version before update of data on public.cards
  for each row execute function public.cards_keep_version();
