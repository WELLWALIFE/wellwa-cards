-- Plan reminders that really arrive (owner, 24 Dec 2026). Safe to run twice; no customer's row is changed.

-- 1. The server could not write notification_log: 0048 gave no right on its id counter, so from the first day every insert failed without a
--    word, the table stayed empty, and "already sent" was never true (the same message could go again).
grant usage, select on sequence public.notification_log_id_seq to service_role;

-- 2. The company's WhatsApp: the account whose linked number sends plan, payment and alert messages (Super Admin → Notifications).
--    Empty = as before: each owner's own linked number, in their "message yourself" chat.
alter table public.notification_settings add column if not exists wa_sender uuid references public.profiles(id) on delete set null;

select '0127 plan reminders ready' as status;
