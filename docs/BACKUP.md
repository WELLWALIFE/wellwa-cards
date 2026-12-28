# Backup and restore (since 28 December 2026)

The database (Supabase, free plan) makes no backup. So our own server makes one every night at 02:15 IST: `scripts/db-backup.mjs`,
started by `/etc/cron.d/shubhora-db-backup` (deploy.sh writes it), log in `/var/log/shubhora-db-backup.log`. When a night fails, or much
is suddenly missing, the watchman tells the owners (job `db-backup`).

## What is in it, and what is not
- `/root/shubhora-backups/db/<day>/`: every table, one gzip file each, one row in a line; `_auth_users` = the logins; `_schema` = the names
  of all tables and columns; `_meta.json` = rows and check sums. A new table is in it by itself.
- `/root/shubhora-backups/files/`: the uploaded photos and papers (`media` without the app's own videos, `biz-docs`). At most 20 MB of new
  ones a night, the newest first. A photo that is gone from the storage stays here for 30 more days.
- Kept: 30 days, and never fewer than the last seven whole copies. The privacy page and /data-deletion promise these 30 days: change them together.
- NOT in it: **passwords** (the service hands them out to nobody; Supabase's own backup on the Pro plan has them), `franchise-kyc`
  (identity papers: the fewer copies the better), videos the app made, the server itself (code is in git; `.env.local` and the WhatsApp
  links stand only on the server).
- `/root/.shubhora-last-good/` is something else: the public pages as they were last read, shown while the database gives no answer (`src/lib/last-good.ts`). Also 30 days, also only on the server.
- Only root may open the folder: the copies hold customers' names and numbers and our keys.

## Look
```
cd /opt/neuraledge/app && node scripts/db-backup.mjs --look       # which copies there are; reads the newest one through
cd /opt/neuraledge/app && node scripts/db-backup.mjs              # make one now (before something dangerous)
cd /opt/neuraledge/app && node scripts/db-backup.mjs --accept     # it warned "only N rows now", and that is right (cleared on purpose)
```

## Bring one thing back (a card, a customer, a product)
```
node scripts/db-restore.mjs 2026-12-29 cards username=wellwalife          # what the copy has, and which columns are different today
node scripts/db-restore.mjs 2026-12-29 cards username=wellwalife --sql    # the SQL: read it, then run it in the Supabase SQL editor
node scripts/db-restore.mjs --photos media/poster/<account id>            # photos that are gone from the storage; --apply puts them back
```
The SQL puts the row of the copy over the one that stands there now. The script itself never writes a row.

## Everything is lost: a new project
1. A new Supabase project (region Mumbai). Structure: `node scripts/db-schema.mjs > schema.sql`, then `psql "<address>" -v ON_ERROR_STOP=1 -f schema.sql`.
2. Data: `node scripts/db-restore.mjs <day> --all --sql > all.sql`, then `psql "<address>" -v ON_ERROR_STOP=1 -f all.sql`. It refuses a
   database that already has accounts in it.
3. The new project's address and keys into the server's settings (the owner does that), then a deploy (the address is built into the app).
4. Storage: make the buckets `media` (public), `biz-docs`, `ad-work`, `franchise-kyc` (private) if the structure did not, then
   `node scripts/db-restore.mjs --photos media --all --apply` and the same with `biz-docs`.
5. Passwords: everybody makes a new one ("Forgot password": the link goes to the e-mail given at sign-up; without one support helps). Google logins work again when
   the Google client is entered in the new project.
6. Accounts that were deleted after that day (`audit_log`) have to be deleted once more.

## Has it been tried?
`node scripts/db-drill.mjs <folder with PGlite> [day]` builds the structure from our files in a throw-away Postgres in memory, plays a copy
into it and compares every row. The nine marks it prints must be those of `scripts/db-fingerprint.sql` on the live database; on 28 Dec 2026
seven of nine were equal, and the other two (functions, who may run them) differ only by two unused functions that live does not have
(`owner_numbers`, `set_plan`) and by comments inside four others. What was found by hand on live and stood in no file is now in
`0145_as_on_live.sql`. A new real Supabase project was never filled this way.
The first real copy (28 Dec 2026: 158 tables, 51,877 rows, 8.3 MB, three minutes) was played back the same day on the server itself: 214 of
214 logins, 51,659 rows compared, all the same (the four old `*_backup_2026…` tables are in the copy but no file makes them). 13 seconds,
less than 900 MB of memory. The library for it is not kept there: copy `node_modules/@electric-sql/pglite` to a folder on the server
first and remove it afterwards. Photos: 167 of 642 after the first night, the rest at 20 MB a night.
