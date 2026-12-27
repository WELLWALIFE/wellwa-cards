-- 0141 — Second security review before the launch (27 Dec 2026). Safe to run more than once.
-- RUN IT ONLY AFTER the app of the same commit is live: /api/domains now writes "verified" with the server's key.
--
-- Every signed-in account holds a key that can write to these tables directly, past the app. The rules checked only "is this row
-- mine?", not what stood in it. Closed here:
--   1. profiles       the free trial's end, the package note, the member's ID, the referral code and the franchise date
--   2. card_domains   a domain could be pointed at another member's website, or marked as checked by its owner
--   3. cards          a card could be put under any brand
--   4. poster_products a product could be given to any brand's members
--   5. leads and what hangs on them: could be moved to another account, or hung on another account's customer
--   6. effective_plan(uuid): any visitor could ask for any account's plan
--   7. a changed password now also ends the logins given to ChatGPT and Claude
-- The guards act only when the caller is authenticated or anon. The service role, security-definer functions and SQL here pass.
-- No screen writes any of this with the member's own key, except: a card's save, its link's new name, a product's save, a customer's
-- change and a timeline line. All of these keep working.

-- ---------- 1. profiles ----------
-- The whole function again, from the list of 0134, with five more. A later file must start from THIS list.
-- claim_username() is security definer, and profiles_referral_code runs after this trigger, so both still work.
create or replace function public.profiles_billing_guard()
returns trigger language plpgsql set search_path = public as $$
declare
  cols text[] := array['plan','plan_source','plan_expires_at','trial_started_at','saas_tier','saas_expires_at',
                       'saas_started_at','poster_plan','poster_plan_expires_at','card_expires_at',
                       'package','package_until',
                       'svc_wa_ai_until','svc_crm_until','svc_posters_until','svc_google_until',
                       'franchise_id','brand_id','referred_by','staff_of',
                       'package_note','status_trial_until','username','referral_code','franchise_joined_at'];
  o jsonb; n jsonb; c text; changed boolean := false;
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if tg_op = 'INSERT' then
    raise exception 'Profiles are created by the server';
  end if;
  o := to_jsonb(old); n := to_jsonb(new);
  foreach c in array cols loop
    if o ? c and (n -> c) is distinct from (o -> c) then
      n := jsonb_set(n, array[c], o -> c);
      changed := true;
    end if;
  end loop;
  if changed then new := jsonb_populate_record(new, n); end if;
  return new;
end $$;

-- ---------- 2. card_domains ----------
-- May this account claim this address? Not a brand's own addresses, unless it runs that brand or already holds the address.
create or replace function public.domain_free_for_me(p_domain text) returns boolean
language sql stable security definer set search_path = public as $$
  select p_domain ~ '^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z0-9-]{2,}$'
     and p_domain <> 'shubhora.com' and p_domain not like '%.shubhora.com'
     and (exists (select 1 from public.card_domains d where d.domain = p_domain and d.owner_id = auth.uid())
       or not exists (select 1 from public.brands b
                       where (p_domain = lower(b.base_domain) or p_domain like '%.' || lower(b.base_domain))
                         and not exists (select 1 from public.brand_admins a where a.brand_id = b.id and a.user_id = auth.uid())));
$$;
revoke all on function public.domain_free_for_me(text) from public, anon;
grant execute on function public.domain_free_for_me(text) to authenticated;

create or replace function public.card_domains_guard()
returns trigger language plpgsql set search_path = public as $$
declare v_name text; v_plan record;
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  select c.username into v_name from public.cards c where c.id = new.card_id and c.owner_id = auth.uid();
  if v_name is null then raise exception 'This card is not yours' using errcode = '42501'; end if;
  new.username := v_name;                      -- always the card's real link, whatever was sent
  if tg_op = 'INSERT' then
    new.domain := lower(trim(new.domain));
    if not public.domain_free_for_me(new.domain) then raise exception 'This domain cannot be used' using errcode = '42501'; end if;
    select p.plan, p.expired into v_plan from public.my_plan() p limit 1;
    if v_plan.plan is null or v_plan.plan = 'free' or coalesce(v_plan.expired, false) then
      raise exception 'Your own domain is part of the paid plan' using errcode = '42501';
    end if;
    new.verified := false; new.verified_at := null;
  else
    new.domain := old.domain; new.owner_id := old.owner_id;
    -- Only the server says "checked"; another card starts from "not checked" again.
    if new.card_id is distinct from old.card_id then new.verified := false; end if;
    new.verified := new.verified and old.verified;
    new.verified_at := case when new.verified then old.verified_at end;
  end if;
  return new;
end $$;
drop trigger if exists card_domains_guard on public.card_domains;
create trigger card_domains_guard before insert or update on public.card_domains
  for each row execute function public.card_domains_guard();

-- ---------- 3. cards ----------
-- The name sorts before cards_inherit_brand on purpose: a new card is emptied here and then gets its owner's brand there.
create or replace function public.cards_brand_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if tg_op = 'INSERT' then new.brand_id := null; else new.brand_id := old.brand_id; new.owner_id := old.owner_id; end if;
  return new;
end $$;
drop trigger if exists cards_brand_guard on public.cards;
create trigger cards_brand_guard before insert or update on public.cards
  for each row execute function public.cards_brand_guard();

-- ---------- 4. poster_products ----------
create or replace function public.i_run_brand(p_brand uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.brand_admins where brand_id = p_brand and user_id = auth.uid());
$$;
revoke all on function public.i_run_brand(uuid) from public, anon;
grant execute on function public.i_run_brand(uuid) to authenticated;
drop policy if exists "own poster products" on public.poster_products;
create policy "own poster products" on public.poster_products for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id and (brand_id is null or public.i_run_brand(brand_id)));

-- ---------- 5. customers ----------
create or replace function public.lead_is_of(p_lead uuid, p_owner uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.leads where id = p_lead and owner_id = p_owner);
$$;
revoke all on function public.lead_is_of(uuid, uuid) from public, anon;
grant execute on function public.lead_is_of(uuid, uuid) to authenticated;

create or replace function public.leads_owner_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if tg_op = 'UPDATE' then new.owner_id := old.owner_id; new.card_id := old.card_id;
  elsif new.card_id is not null and not exists (select 1 from public.cards c where c.id = new.card_id and c.owner_id = new.owner_id) then
    raise exception 'This card is not yours' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists leads_owner_guard on public.leads;
create trigger leads_owner_guard before insert or update on public.leads
  for each row execute function public.leads_owner_guard();

create or replace function public.lead_child_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if tg_op = 'UPDATE' then new.owner_id := old.owner_id; end if;
  if new.lead_id is not null and not public.lead_is_of(new.lead_id, new.owner_id) then
    raise exception 'This customer is not yours' using errcode = '42501';
  end if;
  return new;
end $$;
do $$
declare t text;
begin
  foreach t in array array['lead_events','crm_tasks','crm_calls','crm_sales','crm_quotes'] loop
    execute format('drop trigger if exists aa_lead_child_guard on public.%I', t);
    execute format('create trigger aa_lead_child_guard before insert or update on public.%I for each row execute function public.lead_child_guard()', t);
  end loop;
end $$;

-- ---------- 6. effective_plan ----------
-- 0018 took it from anon and authenticated, but everybody still had it through "public". The functions that use it are security definer.
revoke execute on function public.effective_plan(uuid) from public, anon, authenticated;
grant execute on function public.effective_plan(uuid) to service_role;

-- ---------- 7. a new password ends the logins of ChatGPT and Claude ----------
-- On the login itself, so every way of changing a password counts. It must never stop the change of a password.
create or replace function public.app_logins_end_on_password()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  begin
    delete from public.app_codes where owner_id = new.id;
    delete from public.app_logins where owner_id = new.id;
  exception when others then null;
  end;
  return new;
end $$;
revoke all on function public.app_logins_end_on_password() from public, anon, authenticated;
drop trigger if exists app_logins_end_on_password on auth.users;
create trigger app_logins_end_on_password after update of encrypted_password on auth.users
  for each row when (old.encrypted_password is distinct from new.encrypted_password)
  execute function public.app_logins_end_on_password();

-- How to undo one part:
--   drop trigger if exists card_domains_guard on public.card_domains;       drop trigger if exists cards_brand_guard on public.cards;
--   drop trigger if exists leads_owner_guard on public.leads;               drop trigger if exists aa_lead_child_guard on public.<table>;
--   drop trigger if exists app_logins_end_on_password on auth.users;        profiles: run the function of 0134 again.
notify pgrst, 'reload schema';
select '0141 owner guards ready' as status;
