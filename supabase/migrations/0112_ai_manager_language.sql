-- 0112 — AI Manager: the language of the WhatsApp messages (owner, 13 Dec 2026: "haan, bhasha jodo"). The business's language is
-- mgr_settings.lang (there since 0106, now used); a person can have their own. '' = the business's language. Additive only.
alter table public.mgr_people add column if not exists lang text not null default '';
