-- 0157: the shop's own phone AI (29 Dec 2026). A shop adds ITS OWN number and ITS OWN provider account (Twilio or Exotel) in
-- CRM → Phone AI; then the AI answers calls on that number and makes calls for the CRM, and Shubhora pays nothing for the line.
-- Everything is OFF until the owner switches it on (enabled = false), nothing is recorded until "record calls" is on, and the AI
-- never answers outside the hours the shop sets.
--  · phone_ai_settings: one row per shop. The provider's secrets are sealed (aes-256-gcm, lib/merchant-pay.ts seal/unseal with the
--    use "phone-ai") and the table has NO policy for signed-in users: only the service role reads or writes it (src/lib/phone-ai.ts).
--  · crm_calls gets the words of an AI call: transcript (who said what), summary (one line for the owner), purpose (why the AI
--    called) and how many times the AI tried this customer for that purpose. The row is the same one the call list already shows.
-- Safe to run more than once. Until it is run: the settings screen says "being switched on", the webhooks answer the caller with one
-- polite line and hang up, and "AI calls this customer" says the phone AI is off.

create table if not exists public.phone_ai_settings (
  owner_id         uuid primary key references public.profiles(id) on delete cascade,
  provider         text not null default 'twilio' check (provider in ('twilio','exotel')),
  enabled          boolean not null default false,                 -- the AI answers and calls only when true
  record_calls     boolean not null default false,                 -- recording on; the greeting then says the call is recorded
  own_number       text not null default '',                       -- the shop's number at the provider, digits with country code
  account_sid_sealed text not null default '',                     -- Twilio Account SID / Exotel account SID (sealed)
  api_key_sealed   text not null default '',                       -- Twilio Auth Token / Exotel API key (sealed)
  api_token_sealed text not null default '',                       -- Exotel API token (sealed); empty for Twilio
  exotel_subdomain text not null default '',                       -- api.exotel.com | api.in.exotel.com
  exotel_app_id    text not null default '',                       -- the Exotel flow the AI's outgoing call runs
  webhook_token    text not null default replace(gen_random_uuid()::text, '-', ''),   -- Exotel has no signature: this proves the call-back
  hours_from       int  not null default 9  check (hours_from between 0 and 23),      -- IST, whole hours
  hours_to         int  not null default 21 check (hours_to between 0 and 24),
  language         text not null default 'hi' check (language in ('hi','en')),
  greeting         text not null default '',                       -- empty = the standard greeting with the shop's name
  handover_number  text not null default '',                       -- "talk to a person" rings this number
  max_attempts     int  not null default 3 check (max_attempts between 1 and 3),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
comment on table public.phone_ai_settings is 'A shop''s own phone AI: number, provider keys (sealed), hours, switches. Service role only; src/lib/phone-ai.ts';
alter table public.phone_ai_settings enable row level security;
revoke all on public.phone_ai_settings from anon, authenticated;

alter table public.crm_calls add column if not exists transcript jsonb;                        -- [{ role: 'caller'|'ai', text }]
alter table public.crm_calls add column if not exists summary    text not null default '';
alter table public.crm_calls add column if not exists purpose    text not null default '';     -- outgoing AI call: why
alter table public.crm_calls add column if not exists attempt    int  not null default 1;      -- 1..3 for that purpose
comment on column public.crm_calls.transcript is 'The AI call''s words, caller and AI turn by turn (phone AI, 0157)';
create index if not exists crm_calls_ai_out_idx on public.crm_calls (lead_id, purpose, started_at desc) where channel = 'ai' and direction = 'out';
