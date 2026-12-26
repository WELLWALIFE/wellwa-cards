-- 0131: the WhatsApp API connections are read and written by the server only (26 Dec 2026).
-- Until now a signed-in login could read and change its own row straight from the browser (0039): the access token was in reach,
-- and a row for somebody else's number could be put in by hand. The app never used that way in: every screen goes through
-- /api/wa-cloud/*, which checks each number with Meta and hides the secrets. Safe to run before or after the deploy, and again.
drop policy if exists "owner all wa_cloud_accounts" on public.wa_cloud_accounts;
revoke all on public.wa_cloud_accounts from anon, authenticated;
grant all on public.wa_cloud_accounts to service_role;
select 'wa cloud lock ready' as done;
