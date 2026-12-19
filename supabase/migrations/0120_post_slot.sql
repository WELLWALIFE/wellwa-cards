-- When the daily post goes to Facebook / Instagram / Google (owner, 19 Dec 2026, after the Scalio review: "best time").
-- early = 4 AM IST (as before, the default), morning = 9 AM, afternoon = 1 PM, evening = 7 PM. WhatsApp Status always goes at 4 AM.
alter table public.social_accounts add column if not exists post_slot text not null default 'early' check (post_slot in ('early', 'morning', 'afternoon', 'evening'));
alter table public.google_accounts add column if not exists post_slot text not null default 'early' check (post_slot in ('early', 'morning', 'afternoon', 'evening'));
