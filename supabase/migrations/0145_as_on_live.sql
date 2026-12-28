-- 0145: four things that stand on the live database but stood in no file (28 Dec 2026). They were made by hand in the SQL editor in autumn
-- 2026. NOT needed on the live database (it changes nothing there): it is here so that a database built again from this folder is the same.
-- Found by comparing the live structure with one built from the files: all tables, columns, keys, indexes, row rules, triggers and rights
-- are equal with it (docs/BACKUP.md says how to compare again). Only 0003 set_plan and 0105 owner_numbers stand here and not there: unused.

-- 1. The words of a card in another language, once for each card and language (src/app/api/translate/[username]/route.ts).
create table if not exists public.card_translations (
  username   text not null,
  lang       text not null,
  strings    jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (username, lang)
);
alter table public.card_translations enable row level security;
drop policy if exists card_translations_read on public.card_translations;
create policy card_translations_read on public.card_translations for select using (true);

-- 2. What the WhatsApp assistant knows of a partner's brand: 0017's function with the brand's own domain for its links (bridge/index.mjs).
do $$ begin
  if (select pg_get_function_result(oid) from pg_proc where oid = 'public.card_ai_context(text)'::regprocedure) not like '%brand_domain%' then
    drop function public.card_ai_context(text);
  end if;
end $$;
create or replace function public.card_ai_context(p_username text)
returns table (
  brand_name text, brand_persona text, brand_knowledge text, brand_faq text, brand_domain text
)
language sql stable security definer set search_path = public as $$
  select b.name, b.bot_persona, b.bot_knowledge, b.bot_faq, b.base_domain
  from public.cards c
  join public.brands b on b.id = c.brand_id and b.active = true
  where lower(c.username) = lower(trim(p_username))
  limit 1;
$$;
grant execute on function public.card_ai_context(text) to anon, authenticated;

-- 3. A partner (white-label brand) sees the accounts under its brand.
drop policy if exists "partner reads members" on public.profiles;
create policy "partner reads members" on public.profiles for select using (brand_id is not null and brand_id = public.my_brand());

-- 4. A visitor without a login has no right at all on the customers' names and the accounts (the row rules show them nothing anyway).
revoke select on public.leads, public.profiles from anon;
