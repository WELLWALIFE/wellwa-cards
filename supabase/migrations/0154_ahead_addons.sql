-- 0154: the add-ons that put the WhatsApp, CRM, lead, ad and staff rows ahead of Interakt, Wati, AiSensy, Privyr, Zoho, LeadSquared
-- (29 Dec 2026; the comparison with 22 apps). One file for all of them. Safe to run more than once. Until it is run every add-on stays
-- quiet: the code reads "no rows" or "column missing" as "not ready" and the screens say so; nothing is sent.
--
-- 1. CSAT on the official WhatsApp number (src/lib/wa-csat.ts): after a person closes a chat (gives it back to the AI), the customer gets one
--    tap — good / ok / bad. Off per shop (owner_prefs.crm.csat). Read by the owner (Reports), written by the server.
create table if not exists public.wa_csat (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references public.profiles(id) on delete cascade,
  lead_id     uuid,                                     -- no foreign key: the owner may delete the lead, the rating stays in the count
  phone       text not null,
  asked_by    uuid,                                     -- who closed the chat (the owner or a staff login's user)
  asked_at    timestamptz not null default now(),
  score       smallint check (score between 1 and 3),  -- 3 good, 2 ok, 1 bad; null = not answered (yet)
  answered_at timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists wa_csat_owner_idx on public.wa_csat (owner_id, asked_at desc);
create index if not exists wa_csat_pending_idx on public.wa_csat (owner_id, phone) where score is null;
alter table public.wa_csat enable row level security;
drop policy if exists "owner reads wa_csat" on public.wa_csat;
create policy "owner reads wa_csat" on public.wa_csat for select using (auth.uid() = owner_id);
grant select on public.wa_csat to authenticated;
comment on table public.wa_csat is 'One-tap rating after a human closed a WhatsApp chat on the official number; src/lib/wa-csat.ts';

-- 2. Speed to lead (src/lib/crm-speed.ts): when the first reply or call went out, per lead. Set by the server when the first outbound
--    message or call is written; read by the CRM (the timer on the card) and the nudge cron.
alter table public.leads add column if not exists first_response_at timestamptz;
comment on column public.leads.first_response_at is 'The first outbound message or call to this lead; null = nobody has answered yet; src/lib/crm-speed.ts';

-- 3. Two creatives in one ad (src/lib/ads-ab.ts): the second ad of the same ad set and its results, and the day the winner is picked.
alter table public.ad_campaigns add column if not exists ad_id_b text not null default '';
alter table public.ad_campaigns add column if not exists creative_id_b text not null default '';
alter table public.ad_campaigns add column if not exists creative_url_b text not null default '';
alter table public.ad_campaigns add column if not exists ab_days smallint not null default 0;          -- 0 = no A/B
alter table public.ad_campaigns add column if not exists ab_winner text not null default '';           -- '' | 'a' | 'b'
alter table public.ad_campaigns add column if not exists ab_results jsonb not null default '{}'::jsonb; -- { a: {spend_paise, results}, b: {...}, picked_at }
comment on column public.ad_campaigns.ad_id_b is 'The second ad (poster B) of an A/B ad; src/lib/ads-ab.ts';

-- 4. Per-staff limits (src/lib/staff-limits.ts): what one person may do beyond the ticks — the discount they may give, whether they see
--    the purchase cost. Null = the shop's own rule, as before.
alter table public.crm_agents add column if not exists limits jsonb;
comment on column public.crm_agents.limits is '{ discount_bp?: number, see_cost?: boolean }: this person''s own limits; null = the shop''s rule; src/lib/staff-limits.ts';

-- 5. Attendance by a tap (src/app/api/staff/attendance): in and out times beside the day's status the AI Manager already keeps.
alter table public.mgr_attendance add column if not exists in_at timestamptz;
alter table public.mgr_attendance add column if not exists out_at timestamptz;
comment on column public.mgr_attendance.in_at is 'The tap "I am in" with its place (lat, lng, dist_m already here); src/app/api/staff/attendance/route.ts';

select '0154 ahead add-ons ready' as status;
