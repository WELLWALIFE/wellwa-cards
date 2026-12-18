-- Website preview first, payment later (Part 5, 18 Dec 2026). Safe to run again. Until this runs nothing changes: the
-- "See my website free (preview)" button stays hidden and the order flow is exactly as before (every read degrades silently).
--
--   site_previews   one row per account that made its ONE free preview (lib/site-preview.ts): the made website itself (`data` — the
--                   build's card and looks, NOT in cards, so /c/<user>, custom domains, the sitemap, OG images, vcf, manifest and
--                   IndexNow never see it), the secret `token` of /preview/<token>, the mobile LOGIN (one preview per mobile; the metadata and
--                   business phones only block), the device cookie (one per browser), the franchise and IP (daily caps), when it ends (`until`, 7 days after it was made;
--                   the made website is kept 30 days more so a late payment still makes it live), when it was paid (then it became
--                   the live website), and the reminders sent (3 at most).
-- Read and written by the server only (service role), like 0115 / 0116: RLS on, no policy = no access from the app or the anon key.

create table if not exists public.site_previews (
  user_id          uuid primary key references public.profiles(id) on delete cascade,
  token            text not null unique,
  mobile           text not null default '',          -- 10 digits: ONLY the mobile login (p91…@phone); one preview per mobile
  device           text not null default '',          -- the httpOnly device cookie (sh_pvd): one preview per browser
  biz_phone        text not null default '',          -- 10 digits: the business phone on the set-up (an extra "already used" blocker)
  franchise_id     uuid,
  ip               text not null default '',
  plan             text not null default 'site_standard' check (plan in ('site_standard', 'site_premium')),
  data             jsonb,                             -- { card, looks } from the build; null while it is being made
  tries            int not null default 0,            -- build starts (at most 3)
  created_at       timestamptz not null default now(),
  built_at         timestamptz,
  until            timestamptz,
  paid_at          timestamptz,
  reminders        int not null default 0,
  last_reminded_at timestamptz,
  last_error       text not null default ''
);
-- One preview per mobile even when two accounts of one number tap at the same moment: the second insert gets 409 ("mobile used").
create unique index if not exists site_previews_mobile_uniq on public.site_previews (mobile) where mobile <> '';
create index if not exists site_previews_device_idx on public.site_previews (device) where device <> '';
create index if not exists site_previews_biz_idx on public.site_previews (biz_phone) where biz_phone <> '';
create index if not exists site_previews_created_idx on public.site_previews (created_at);
create index if not exists site_previews_due_idx on public.site_previews (until) where paid_at is null;

alter table public.site_previews enable row level security;   -- service role only
grant all on public.site_previews to service_role;

select 'site previews ready' as status;
