-- 0134 — Security review before the launch (26 Dec 2026). Safe to run more than once. Three closings, each on its own:
--
--   1. plan_rates          had no row level security: any signed-in account could change the prices of every partner.
--   2. profiles            the billing guard (0057, 0101) did not cover franchise_id, brand_id, referred_by, staff_of: an account
--                          could put itself under any franchise, brand or introducer, or mark itself as somebody's staff.
--   3. crm_join            a 6-letter team code could be tried without limit: now 10 wrong tries an hour for one account.
--
-- The app works the same before and after this file: it only takes away what no screen uses.
-- Staff rules as narrow as the ticks are NOT here: they are in 0134b_staff_rules.sql, to be run only after its test list.

-- ---------- 1. plan_rates: read-only for the apps ----------
-- Readers (all read only): activation_cost() (0011 / 0015, security definer), /api/partner (the partner's own token),
-- /api/admin/wallet (service role). Nobody writes it from an app: prices are changed here, in SQL.
alter table public.plan_rates enable row level security;
drop policy if exists "everyone reads plan_rates" on public.plan_rates;
create policy "everyone reads plan_rates" on public.plan_rates for select to anon, authenticated using (true);
revoke insert, update, delete, truncate, references, trigger on public.plan_rates from anon, authenticated;
grant select on public.plan_rates to anon, authenticated;
-- How to undo: alter table public.plan_rates disable row level security;
--              grant insert, update, delete on public.plan_rates to authenticated;      (not advised)

-- ---------- 2. profiles: who an account belongs to is set by the server only ----------
-- The same guard as 0101, with four more columns. For the roles `authenticated` and `anon` a change to a guarded column is
-- silently put back (the rest of the update goes through, so "save my name" keeps working). The service role, security-definer
-- functions and SQL here are not touched: inside them current_user is not `authenticated`.
--
-- Every honest path that sets these four columns, as read in the code on 26 Dec 2026:
--   franchise_id  src/lib/franchise-server.ts:31 (sign-up with a franchise link; service role)
--                 src/app/api/admin/v2/franchises/[id]/route.ts:142,171 (Admin moves / assigns a user; service role)
--   brand_id      src/app/api/join/route.ts:43 (joining a brand from its own address; service role)
--                 (the only writer in this app; cards.brand_id follows it through card_inherit_brand(), security definer)
--   referred_by   claim_username() (sql/2026-09-22-account-username.sql:41-57, security definer; called by /api/account)
--                 src/app/api/poster/profiles/route.ts:135 (referral reward; service role)
--   staff_of      src/lib/staff-server.ts:77 (the owner adds a staff login; service role)
-- No screen and no route writes any of them with the user's own token (searched: `.from("profiles")` writes in src/, every
-- `profiles?...PATCH`). NOT read: the partner panel app (another repository). If it changes these columns it must do so with
-- the service role, as its link route already does.
-- IMPORTANT: this replaces the whole function. If a later file (0135…) adds columns to the guard, it must start from THIS list.
create or replace function public.profiles_billing_guard()
returns trigger language plpgsql set search_path = public as $$
declare
  cols text[] := array['plan','plan_source','plan_expires_at','trial_started_at','saas_tier','saas_expires_at',
                       'saas_started_at','poster_plan','poster_plan_expires_at','card_expires_at',
                       'package','package_until',
                       'svc_wa_ai_until','svc_crm_until','svc_posters_until','svc_google_until',
                       'franchise_id','brand_id','referred_by','staff_of'];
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
-- The trigger itself is from 0057; made again here so this file also works on a database where it was dropped.
drop trigger if exists profiles_billing_guard on public.profiles;
create trigger profiles_billing_guard before insert or update on public.profiles
  for each row execute function public.profiles_billing_guard();
-- How to undo: run the "create or replace function public.profiles_billing_guard()" block of 0101_single_services.sql again.

-- ---------- 3. crm_join: a limit on wrong codes ----------
-- One row for each wrong code. Only crm_join() (security definer) reads and writes it.
create table if not exists public.crm_join_tries (
  id      bigint generated always as identity primary key,
  user_id uuid not null,
  at      timestamptz not null default now()
);
create index if not exists crm_join_tries_user_idx on public.crm_join_tries (user_id, at desc);
alter table public.crm_join_tries enable row level security;
revoke all on public.crm_join_tries from public, anon, authenticated;

-- Same name, same argument, same answer (the owner's id) for a right code. What changes:
--   - a wrong code is REMEMBERED. For that the function cannot raise an error any more (an error undoes the row that counts the
--     try): it answers null and tells the API to answer "400", so /api/crm/team shows "That code is not valid" exactly as before;
--   - after 10 wrong codes in an hour the account must wait (error TOO_MANY_TRIES; the app shows the same "not valid" line);
--   - tries of one account are taken one at a time, so a burst sent at once is counted too.
-- Old 6-letter codes keep working. New codes are 8 letters (src/lib/crm-server.ts newJoinCode).
create or replace function public.crm_join(p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_owner uuid;
  v_me    uuid := auth.uid();
  v_code  text := upper(trim(coalesce(p_code, '')));
  v_n     int;
begin
  if v_me is null then raise exception 'INVALID_CODE'; end if;
  perform pg_advisory_xact_lock(hashtextextended('crm_join:' || v_me::text, 0));
  select count(*) into v_n from public.crm_join_tries where user_id = v_me and at > now() - interval '1 hour';
  if v_n >= 10 then raise exception 'TOO_MANY_TRIES'; end if;
  if v_code <> '' then
    update public.crm_agents set agent_user_id = v_me, joined_at = now()
     where join_code = v_code and active and (agent_user_id is null or agent_user_id = v_me)
    returning owner_id into v_owner;
  end if;
  if v_owner is null then
    delete from public.crm_join_tries where user_id = v_me and at < now() - interval '1 day';
    insert into public.crm_join_tries (user_id) values (v_me);
    perform set_config('response.status', '400', true);
    return null;
  end if;
  return v_owner;
end $$;
revoke all on function public.crm_join(text) from public, anon;
grant execute on function public.crm_join(text) to authenticated;
-- How to undo: run the "create or replace function public.crm_join" block of 0035_crm_team.sql again;
--              drop table if exists public.crm_join_tries;

notify pgrst, 'reload schema';
select '0134 security ready' as status;
