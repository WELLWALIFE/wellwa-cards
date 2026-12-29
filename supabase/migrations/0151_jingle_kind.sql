-- 0151: the brand jingle (two lines spoken over a music bed, 10–20 s mp3) is a new kind of media job.
-- The app charges JINGLE_CREDITS (lib/jingle.ts), makes the sound with ffmpeg where it runs and writes a 'done' row for the
-- library and the ledger; with no ffmpeg on the app's machine it writes a 'queued' row for the media worker (bridge/jingle-job.mjs).
-- Until this runs the insert is refused by the check below: a directly made jingle still exists in storage (the screen lists the
-- files), and a worker-made one is refused with the credits returned — nothing is lost, nothing is charged twice.
-- Additive, safe to run twice: the constraint is dropped and re-made with one more value; no row changes, no RLS change.
alter table public.media_jobs drop constraint if exists media_jobs_kind_check;
alter table public.media_jobs add constraint media_jobs_kind_check check (kind in ('banner', 'reel', 'ad', 'explainer', 'jingle'));
select 'jingle kind ready' as status;
