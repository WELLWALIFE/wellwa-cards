-- 0105 — The owner's numbers, grouped in the database (round 6 of docs/website-framework.md; /poster/numbers, /api/poster/numbers).
--
-- One row per (India day, kind, raw button, raw source tags, referrer host) with its count, for the given cards, from at most the last
-- 31 days. The app turns the raw values into plain buckets (src/lib/owner-numbers.ts: sourceOf / buttonOf), so a new share tag or
-- button name needs no SQL change.
--
-- SECURITY INVOKER (the default): a signed-in owner sees only their own cards' rows through card_events' own RLS (0005); the
-- server calls it with the service key after checking the cards are the caller's. OPTIONAL: /api/poster/numbers works without it
-- (it then reads the rows in pages, capped, and says so).

create or replace function public.owner_numbers(p_usernames text[], p_since timestamptz)
returns table (
  day          date,
  kind         text,
  target       text,
  src          text,
  utm_source   text,
  utm_medium   text,
  has_campaign boolean,
  ref_host     text,
  n            bigint
)
language sql
stable
set search_path = public
as $$
  select
    (e.created_at at time zone 'Asia/Kolkata')::date                                              as day,
    e.kind,
    case when e.kind = 'click' then left(e.target, 80) else '' end                                 as target,
    case when e.kind = 'view' then left(coalesce(e.src, ''), 40) else '' end                        as src,
    case when e.kind = 'view' then left(coalesce(e.utm_source, ''), 80) else '' end                 as utm_source,
    case when e.kind = 'view' then left(coalesce(e.utm_medium, ''), 80) else '' end                 as utm_medium,
    e.kind = 'view' and coalesce(e.utm_campaign, '') <> ''                                         as has_campaign,
    case when e.kind = 'view'
         then lower(coalesce(substring(e.referrer from '^[A-Za-z][A-Za-z0-9+.-]*://([^/:?#]+)'), ''))
         else '' end                                                                                 as ref_host,
    count(*)                                                                                         as n
  from public.card_events e
  where e.username = any (p_usernames[1:5])
    and e.created_at >= greatest(p_since, now() - interval '31 days')
    and e.kind in ('view', 'click')
  group by 1, 2, 3, 4, 5, 6, 7, 8
  limit 20000;
$$;

revoke all on function public.owner_numbers(text[], timestamptz) from public, anon;
grant execute on function public.owner_numbers(text[], timestamptz) to authenticated, service_role;
