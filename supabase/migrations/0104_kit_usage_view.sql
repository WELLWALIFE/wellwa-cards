-- 0104 — Usage teaches the kit, round 2 (docs/kit-grows.md): the look events counted in the database.
-- OPTIONAL. The app works without it: src/lib/kit-usage-server.ts asks for this view first and, when it is not there, reads the
-- newest 5,000 rows of kit_look_events itself. With it every event counts, however many there are (PostgREST gives 1,000 rows an ask).
-- Needs 0103 (the table). Safe to run more than once.
--
--   kit_look_counts   one row per look (section + variant), trade group, kind and month, with how many events (n).
--                     The month is kept so old taste can fade (a half-life, in the app).

create or replace view public.kit_look_counts
  with (security_invoker = true)        -- the table's row level security applies: only the service role sees anything
as
select kind, section, variant, trade_group, date_trunc('month', at) as month, count(*)::int as n
from public.kit_look_events
group by kind, section, variant, trade_group, date_trunc('month', at);

revoke all on public.kit_look_counts from anon, authenticated;
grant select on public.kit_look_counts to service_role;
