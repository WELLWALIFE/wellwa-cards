-- A paid website package keeps the website on for its whole year (owner, 24 Dec 2026: Rajwal's website opened as the card).
-- The public page asked only effective_plan(), the Growth plan. Website Premium gives one month of that free, so one month after the
-- purchase the website turned into the digital card, though package_until (0087) was a year ahead; a Website Standard, which gets no
-- free month, never showed its website at all. The package now counts here too, and so does a paid month of the Growth plan. effective_plan() and my_plan() are NOT changed: the
-- Growth features (daily posters, WhatsApp AI, CRM) still end with the Growth plan.
-- Only functions; no row is changed. Safe to run twice.

-- 1. The public page, the website's AI chat, the sitemap and IndexNow: "has this owner's paid time ended?"
create or replace function public.card_owner_state(p_username text)
returns table (plan text, expired bool)
language sql stable security definer set search_path = public as $$
  select
    public.effective_plan(c.owner_id),
    (public.effective_plan(c.owner_id) = 'free' and not exists (
      select 1 from public.profiles p
       where p.id = c.owner_id
         and p.package in ('site_standard', 'site_premium', 'custom')
         and p.package_until > now())
      -- A website made on a paid month of the Growth plan: 12 months from the last payment (owner, 24 Dec 2026: "एक बार बन गई तो 12 महीने").
      and not exists (
      select 1 from public.subscriptions s
       where s.owner_id = c.owner_id and s.status = 'active' and s.plan in ('pro', 'team')
         and s.created_at > now() - interval '12 months'))
  from public.cards c
  where lower(c.username) = lower(trim(p_username))
  limit 1;
$$;
grant execute on function public.card_owner_state(text) to anon, authenticated;

-- 2. "Card renew karein": the card's own year may end before the package's year does. As in 0057, plus the package's date.
create or replace function public.card_paid_until(p_user uuid)
returns timestamptz language sql stable security definer set search_path = public as $$
  select case
    when p.plan in ('pro','team') and p.plan_expires_at is null then 'infinity'::timestamptz
    when p.card_expires_at is null then 'infinity'::timestamptz
    else greatest(p.card_expires_at,
      case when p.plan in ('pro','team') then p.plan_expires_at end,
      case when p.package in ('site_standard', 'site_premium', 'custom') then p.package_until end)
  end
  from public.profiles p where p.id = p_user;
$$;
revoke all on function public.card_paid_until(uuid) from public, anon, authenticated;

select '0126 a package keeps the website on' as status;
