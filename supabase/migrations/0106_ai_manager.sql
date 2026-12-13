-- 0106 — AI Manager (owner, 13 Dec 2026: "ek aisa super admin jo mere behalf pe sab kaam kare … follow up kare, report kare, emergency
-- me mujhe involve kare; SaaS ki tarah sab use kar saken"). Every row belongs to one account (owner_id), so any business can run its
-- own manager: its companies / units, its people, the work given to them, the evening check-in on WhatsApp and the night report.
-- The app and the cron read and write with the service key after checking the signed-in owner; RLS lets an owner read their own.

create table if not exists public.mgr_settings (
  owner_id       uuid primary key references public.profiles(id) on delete cascade,
  enabled        boolean not null default false,
  checkin_hour   int not null default 19 check (checkin_hour between 6 and 23),   -- India time: the evening question to everyone
  report_hour    int not null default 21 check (report_hour between 6 and 23),    -- India time: the owner's report
  approval_limit int not null default 10000,                                      -- ₹ above which the owner is asked at once
  owner_phone    text not null default '',                                        -- the owner's own WhatsApp ("+91…")
  lang           text not null default 'hi',
  updated_at     timestamptz not null default now()
);

create table if not exists public.mgr_units (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references public.profiles(id) on delete cascade,
  name       text not null,
  about      text not null default '',     -- what this company / unit does, in a line (the AI reads it)
  created_at timestamptz not null default now()
);
create index if not exists mgr_units_owner_idx on public.mgr_units(owner_id);

create table if not exists public.mgr_people (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references public.profiles(id) on delete cascade,
  unit_id    uuid references public.mgr_units(id) on delete set null,
  name       text not null,
  phone      text not null,                -- "+91…": the AI writes to them on WhatsApp and knows their replies by it
  role       text not null default '',     -- "Plant manager", "Sales"
  duties     text not null default '',     -- what they look after every day (the evening question asks about it)
  checkin    boolean not null default true,
  active     boolean not null default true,
  read_until timestamptz,                  -- their WhatsApp messages up to here are already read by the AI
  created_at timestamptz not null default now(),
  unique (owner_id, phone)
);
create index if not exists mgr_people_owner_idx on public.mgr_people(owner_id);

create table if not exists public.mgr_tasks (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references public.profiles(id) on delete cascade,
  person_id  uuid references public.mgr_people(id) on delete cascade,
  unit_id    uuid references public.mgr_units(id) on delete set null,
  title      text not null,
  details    text not null default '',
  due_at     timestamptz,
  status     text not null default 'open' check (status in ('open','done','stuck')),
  note       text not null default '',     -- the last thing the person said about it
  sent_at    timestamptz,                  -- told to the person on WhatsApp
  nudges     int not null default 0,       -- reminders after the due time (the owner hears after the second)
  nudged_at  timestamptz,
  done_at    timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists mgr_tasks_owner_idx on public.mgr_tasks(owner_id, status);

create table if not exists public.mgr_checkins (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references public.profiles(id) on delete cascade,
  person_id   uuid not null references public.mgr_people(id) on delete cascade,
  day         date not null,               -- India date
  asked_at    timestamptz not null default now(),
  nudged_at   timestamptz,
  answered_at timestamptz,
  answer      text not null default '',
  summary     jsonb not null default '{}', -- {done, sales, money_in, spent, stuck, tomorrow, urgent}
  unique (person_id, day)
);
create index if not exists mgr_checkins_owner_idx on public.mgr_checkins(owner_id, day);

create table if not exists public.mgr_reports (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references public.profiles(id) on delete cascade,
  day        date not null,
  text       text not null default '',
  sent       boolean not null default false,
  created_at timestamptz not null default now(),
  unique (owner_id, day)
);

create table if not exists public.mgr_alerts (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references public.profiles(id) on delete cascade,
  person_id  uuid references public.mgr_people(id) on delete set null,
  text       text not null,
  created_at timestamptz not null default now()
);
create index if not exists mgr_alerts_owner_idx on public.mgr_alerts(owner_id, created_at desc);

do $$
declare t text;
begin
  foreach t in array array['mgr_settings','mgr_units','mgr_people','mgr_tasks','mgr_checkins','mgr_reports','mgr_alerts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "owner reads %s" on public.%I', t, t);
    execute format('create policy "owner reads %s" on public.%I for select using (auth.uid() = owner_id)', t, t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;
