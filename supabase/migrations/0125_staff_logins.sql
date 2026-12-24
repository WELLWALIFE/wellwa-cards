-- Staff logins (owner, 24 Dec 2026: "ek hi screen se staff add karo, kaam par tick karo, mobile aur password do"). A staff login is a
-- row of the team table (crm_agents) with its ticks in `tasks`, and a login account of its own (app_metadata.staff_owner = the business).
-- tasks IS NULL = a person who joined the old way with a code: nothing changes for them.
alter table public.crm_agents add column if not exists designation text not null default '';
alter table public.crm_agents add column if not exists email       text not null default '';
alter table public.crm_agents add column if not exists tasks       text[];
alter table public.crm_agents add column if not exists must_change boolean not null default false;   -- the first password came from the owner
alter table public.crm_agents add column if not exists last_login  timestamptz;
create unique index if not exists crm_agents_staff_phone_idx on public.crm_agents(owner_id, phone) where tasks is not null;
create index if not exists crm_agents_staff_login_idx on public.crm_agents(phone) where tasks is not null;

-- A staff login's own profile row is not a customer: the admin counts leave it out.
alter table public.profiles add column if not exists staff_of uuid;

-- The CRM's rules ask this function: a staff login without the CRM tick gets nothing from the CRM tables.
create or replace function public.crm_agent_of(p_owner uuid) returns text
language sql stable security definer set search_path = public as $$
  select role from public.crm_agents
   where owner_id = p_owner and agent_user_id = auth.uid() and active and (tasks is null or 'crm' = any(tasks)) limit 1;
$$;
grant execute on function public.crm_agent_of(uuid) to authenticated;

-- May the caller do this kind of work for that business?
create or replace function public.staff_can(p_owner text, p_task text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.crm_agents
                  where owner_id::text = p_owner and agent_user_id = auth.uid() and active and tasks is not null and p_task = any(tasks));
$$;
revoke all on function public.staff_can(text, text) from public, anon;
grant execute on function public.staff_can(text, text) to authenticated;

-- The website tick: read and change the business's card / website, and put its photos in its folder. Never add or delete one.
drop policy if exists "website staff reads cards" on public.cards;
create policy "website staff reads cards" on public.cards for select to authenticated using (public.staff_can(owner_id::text, 'website'));
drop policy if exists "website staff updates cards" on public.cards;
create policy "website staff updates cards" on public.cards for update to authenticated
  using (public.staff_can(owner_id::text, 'website')) with check (public.staff_can(owner_id::text, 'website'));
drop policy if exists "website staff uploads media" on storage.objects;
create policy "website staff uploads media" on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and public.staff_can((storage.foldername(name))[1], 'website'));

-- The link, the owner and on/off stay the owner's, whatever a staff login sends.
create or replace function public.cards_staff_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and auth.uid() <> old.owner_id and coalesce(auth.role(), '') = 'authenticated'
     and public.staff_can(old.owner_id::text, 'website') then
    new.owner_id := old.owner_id; new.username := old.username; new.active := old.active;
  end if;
  return new;
end $$;
drop trigger if exists cards_staff_guard on public.cards;
create trigger cards_staff_guard before update on public.cards for each row execute function public.cards_staff_guard();

notify pgrst, 'reload schema';
select '0125 staff logins ready' as status;
