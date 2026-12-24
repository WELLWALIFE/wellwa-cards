-- 0123 — AI Manager: technicians by city (owner, 24 Dec 2026: "technician add ka option bana do jo auto us city ka service and
-- installation ja sake"). A person can cover cities; an installation / service job with a city goes to the technician of that
-- city by itself, and waits (person_id null) until one is added. Additive only.
alter table public.mgr_people add column if not exists cities text not null default '';                    -- "Jaipur, Ajmer"
alter table public.mgr_people add column if not exists jobs_only boolean not null default false;           -- outside technician: jobs only, no attendance or evening question
alter table public.mgr_tasks  add column if not exists city text not null default '';                      -- set = a job for that city's technician
alter table public.mgr_tasks  add column if not exists address text not null default '';
alter table public.mgr_tasks  add column if not exists tell_customer boolean not null default false;       -- tell the customer who is coming, once, when the technician gets it
-- mgr_tasks.kind (0111, plain text): 'work' | 'complaint' | 'install' | 'service'
