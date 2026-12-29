#!/usr/bin/env bash
# Deploy Shubhora to the production VPS.
#
# IMPORTANT: .env.local is EXCLUDED. The server keeps its own production env
# (NEXT_PUBLIC_SITE_URL=https://shubhora.com, service-role key, …). Syncing the
# local dev env over it once broke live SEO by publishing a dead tunnel URL.
# (The server folder /opt/neuraledge and the pm2 names neuraledge-* are the old internal
# names: invisible to customers, and renaming them would mean downtime — so they stay.)
set -euo pipefail

SERVER="root@148.72.247.91"
# The platform address. Change this one line (and NEXT_PUBLIC_SITE_URL in the server's .env.local) to move domains.
SITE_URL="https://shubhora.com"
SITE_HOST="${SITE_URL#https://}"
KEY="$HOME/.ssh/neuraledge_vps"
APP="/opt/neuraledge/app"
# Keep-alives so a stalled connection fails in ~1 min instead of hanging the
# deploy for half an hour (the VPS drops SSH under load).
# One SSH connection for the whole deploy (owner, 2 Nov 2026: "restarting… ssh: connect to host … port 22: Operation timed out"
# twice in a row). The deploy opens ~20 connections one after another and the VPS starts refusing new ones (sshd limits /
# a firewall rate rule) — the restart then half-happened and pages showed a ChunkLoadError. Every ssh / rsync below now rides
# the first connection (ControlMaster), which stays open until the end of the script.
CTL="/tmp/shubhora-deploy-$$"
SSH="ssh -i $KEY -o IdentitiesOnly=yes -o ConnectTimeout=60 -o ServerAliveInterval=30 -o ServerAliveCountMax=10 -o ControlMaster=auto -o ControlPath=$CTL -o ControlPersist=600"
trap 'ssh -o ControlPath="$CTL" -O exit "$SERVER" >/dev/null 2>&1 || true' EXIT

# The build writes the settings of .env.local into the pages: without that file every page opens and nothing on it works (CLAUDE.md).
[ -s .env.local ] || { echo "✗ .env.local is not in this folder: the owner puts it here. Nothing was deployed."; exit 1; }

# Where the release is built (28 Dec 2026). On the Windows drive (/mnt/c) the build took 11 to 40 minutes, because every file is fetched
# through WSL's bridge to Windows; on WSL's own disk it takes about four. So the project is copied first, into a folder that only the
# deploy uses, and everything below happens in that copy: the gallery check, the build and both uploads. What somebody changes in the
# project meanwhile waits for the next deploy (26 Dec 2026: half-done files of another window went live in the middle of one).
# On a Mac, or when the project lies on a Linux disk anyway, all of it happens in the folder itself, as before.
#   COMMITTED=1 bash deploy.sh   only what is committed goes live; files somebody is still working on stay out, and stay untouched.
case "$PWD" in /mnt/*)
  COPY="$HOME/wellwa-release"
  exec 9>"$COPY.lock"; flock -n 9 || { echo "✗ another deploy is running: nothing was done"; exit 1; }
  echo "→ copying the project to WSL's own disk…"
  MIRROR_SRC="$PWD" MIRROR_DST="$COPY" bash scripts/bench/mirror.sh
  if [ -n "${COMMITTED:-}" ]; then
    git diff --name-only --no-renames -z HEAD | while IFS= read -r -d '' f; do
      echo "   as it was committed: $f"
      if git cat-file -e "HEAD:$f" 2>/dev/null; then mkdir -p "$COPY/$(dirname "$f")" && git show "HEAD:$f" > "$COPY/$f"; else rm -f "$COPY/$f"; fi
    done
    git ls-files --others --exclude-standard -z | while IFS= read -r -d '' f; do echo "   left out, not committed: $f"; rm -f "$COPY/$f"; done
  fi
  cd "$COPY"
  rm -rf .next/dev ;;
esac

# The gallery (owner, 21 Dec 2026: "aisa karo ki dobara miss na ho, hide na ho"): every website design, the phone card and the editors
# must keep THE gallery — search, state / year chips, albums, YouTube videos. A design that draws a gallery of its own stops the deploy.
echo "→ gallery check (search, albums and videos on every design)…"
node --test src/lib/gallery-programs.test.mjs > /tmp/shubhora-gallery-check.log 2>&1 || { tail -40 /tmp/shubhora-gallery-check.log; echo "✗ gallery check failed — nothing was deployed. Run: node --test src/lib/gallery-programs.test.mjs"; exit 1; }
echo "→ building production release locally…"
# NEXT_PUBLIC_DEPLOY_ID: this release's stamp — a browser tab left open from an older release sees it differ (api/health) and offers the refresh.
NEXT_PUBLIC_DEPLOY_ID="$(date +%s)" NEXT_PUBLIC_SITE_URL="$SITE_URL" npm run build
grep -rqE 'https://[a-z0-9]+\.supabase\.co' .next/static || { echo "✗ the address of the database is not in the build: is .env.local complete? Nothing was deployed."; exit 1; }

# Open the shared connection on its own, right before the uploads (owner moved to Windows/WSL, 27 Nov 2026): with the newer OpenSSH there, a
# master started by rsync's own ssh cut rsync off ("connection unexpectedly closed … code 255"). Every ssh / rsync below
# then rides this one connection, as before.
#
# The hosting company takes no new connections for some minutes after it has seen many (28 Dec 2026: two finished builds were thrown away,
# because the one try made here timed out). So the line is tried again for up to about ten minutes, an upload that breaks off goes on from
# where it stopped, and the later steps look first whether the line still stands. Nothing here touches the live app.
# (ssh takes the FIRST value it is given for an option: the 20 s stand in front of the 60 s inside $SSH.)
line() {
  local i
  for i in $(seq 1 20); do
    ssh -o ConnectTimeout=20 ${SSH#ssh } -fN "$SERVER" && return 0
    echo "   the server did not take the connection (try $i of 20)…"; sleep "${LINE_WAIT:-15}"
  done
  return 1
}
still() { ssh -o ControlPath="$CTL" -O check "$SERVER" >/dev/null 2>&1 || line; }
up() { # up <rsync arguments>
  local n
  for n in 1 2 3 4 5; do
    rsync "$@" && return 0
    echo "   the upload broke off (try $n of 5), going on from there…"
    ssh -o ControlPath="$CTL" -O exit "$SERVER" >/dev/null 2>&1 || true
    sleep "${LINE_WAIT:-15}"; line || true
  done
  return 1
}
line || { echo "✗ no connection to the server: nothing was uploaded, the live app is as it was. Run the deploy again in a while."; exit 1; }
echo "→ uploading source (env + runtime state preserved)…"
# Only what the server runs goes up: not the Mac's own work folders (work/ = old Wellwa deck and video files,
# ~25 MB; docs/; git history; editor files) — the server never uses them (owner's call, 27 Sep 2026).
# --chmod: from a Windows drive (WSL, /mnt/d) every file looks rwxrwxrwx; without it the server copy would be world-writable.
# Every server script is run as "bash script.sh", so no file needs the execute bit (owner moved to Windows, 27 Nov 2026).
up -az --chmod=D755,F644 --partial --timeout=120 -e "$SSH" \
  --exclude node_modules \
  --exclude .next \
  --exclude .env.local \
  --exclude /work \
  --exclude /docs \
  --exclude /.git \
  --exclude /.claude \
  --exclude '*.tsbuildinfo' \
  --exclude /.lock-installed \
  --exclude bridge/auth \
  --exclude bridge/tenants \
  --exclude bridge/config.json \
  --exclude bridge/followups.json \
  --exclude bridge/contacts.json \
  ./ "$SERVER:$APP/"

# Next.js 16 renamed middleware.ts to proxy.ts. rsync intentionally does not
# delete server-only state, so remove this one known retired source file.
still
$SSH "$SERVER" "rm -f $APP/src/middleware.ts"

echo "→ uploading compiled release (beside the running one)…"
# 27 Dec 2026: this used to go straight into the live .next, so for some minutes the running app had old and new files mixed, and a page
# could ask for a file that was already gone. Now the new release is put together in .next.new, a copy of the live one made of hard
# links (almost no space; only changed files travel), and takes its place at the restart below. A broken upload leaves .next.new and the
# next try goes on from there; the live app is not touched.
$SSH "$SERVER" "cd $APP && rm -rf .next.bad && { [ -d .next.new ] || cp -al .next .next.new; }"
# NOTE: the two excludes below match a folder named "cache" or "dev" ANYWHERE in .next, not only .next/cache and .next/dev:
# never name a route folder dev or cache (src/app/api/dev/bench went live without its file and answered 500, 30 Nov 2026).
up -az --chmod=D755,F644 --delete --partial --timeout=120 \
  --exclude cache \
  --exclude dev \
  -e "$SSH" .next/ "$SERVER:$APP/.next.new/"

echo "→ verifying production env…"
still
$SSH "$SERVER" "grep -q 'NEXT_PUBLIC_SITE_URL=$SITE_URL' $APP/.env.local \
  || { echo '!! production SITE_URL is wrong'; exit 1; }"

echo "→ installing locked dependencies…"
# Only when the list of packages changed (27 Dec 2026): npm ci empties node_modules first, under the running app, for a minute or more.
$SSH "$SERVER" "cd $APP && new=\$(cat package.json package-lock.json | md5sum | cut -d' ' -f1); if [ -d node_modules/next ] && [ \"\$new\" = \"\$(cat .npm-lock.hash 2>/dev/null)\" ]; then echo '   the packages did not change: nothing to install'; else rm -f .npm-lock.hash; npm ci --no-audit --no-fund && echo \"\$new\" > .npm-lock.hash; fi"

# Poster fonts (bridge/fonts, Google Fonts OFL) registered system-wide for root's processes, so the app, the media
# worker and every cron render the Signature posters with the same faces. fontconfig reads its font list once per
# process, so this runs BEFORE the restarts below.
# /usr/local/share/fonts is on every fontconfig's default list and needs no HOME (pm2's processes have none set).
$SSH "$SERVER" "mkdir -p /usr/local/share/fonts && ln -sfn $APP/bridge/fonts /usr/local/share/fonts/shubhora && rm -f ~/.local/share/fonts/shubhora 2>/dev/null; (fc-cache -f >/dev/null 2>&1 || true) && echo \"   fonts: \$(fc-list 2>/dev/null | grep -c '/usr/local/share/fonts/shubhora/') faces registered\""

echo "→ switching to the new release…"
# The folders change places and the app starts again: a second or two instead of minutes. The release before stays as .next.old. When the
# new one does not answer within about two minutes, the old one comes back by itself and the deploy says so.
still
$SSH "$SERVER" "APP='$APP' bash -s" <<'SWAP'
cd "$APP" || exit 1
code() { curl -s -o /dev/null -w '%{http_code}' --max-time 10 "http://127.0.0.1:3001$1" </dev/null; }
answers() { for i in $(seq 1 40); do [ "$(code /api/health)" = 200 ] && [ "$(code /)" = 200 ] && return 0; sleep 3; done; return 1; }
[ -s .next.new/BUILD_ID ] || { echo "   !! the uploaded release is not complete (no BUILD_ID): nothing was changed"; exit 1; }
rm -rf .next.old
mv .next .next.old && mv .next.new .next || { [ -d .next ] || mv .next.old .next; echo "   !! the folders could not be changed: the old release goes on"; exit 1; }
# Who has the app open keeps the release they opened, and it asks for a part of itself when that is first needed: with the file gone they
# saw "Something went wrong here" (28 Dec 2026, on the page where a website is ordered). So the files of the last seven days stay beside
# the new ones, as hard links (no space). Before the start: the app lists its files once, when it starts.
( cd .next.old/static && find . -type f -mtime -7 -print0 | xargs -0 -r cp -al -n --parents -t ../../.next/static ) 2>/dev/null
echo "   script files: $(find .next/static -type f | wc -l), $(find .next.old/static -type f | wc -l) in the release before"
pm2 restart neuraledge-app >/dev/null 2>&1 </dev/null
if answers; then echo "   the new release answers"; exit 0; fi
echo "   !! the new release does not answer: the one before comes back (the new one is kept as .next.bad)"
rm -rf .next.bad; mv .next .next.bad && mv .next.old .next
pm2 restart neuraledge-app >/dev/null 2>&1 </dev/null
if answers; then echo "   the release before is live again"; else echo "   !! it does not answer either: look at  pm2 logs neuraledge-app  now"; fi
exit 1
SWAP

still || echo "   !! the line to the server is lost: the new release is live, the workers and the cron files below may not be. Run the deploy again."
# The media worker and WhatsApp manager are long-running bridge processes: restart them only when
# their code changed. On boot the worker gives an interrupted job ONE more try and then fails and
# refunds it — there is no clip cache on that path, so it never silently re-pays for the same clips.
#
# The hash covers EVERY bridge/*.mjs file plus the music beds, because the worker imports ad-v2,
# stock-reel, kling, prompt-builders, ad-rules and qc-judge too. Hashing only media-worker.mjs and
# the engines is how an engine fix used to ship a new UI against an old worker with nothing to show
# for it — the bug looked fixed in the code and was still live on the box.
$SSH "$SERVER" "cd $APP && new=\$( { find bridge -name '*.mjs' -not -path '*/node_modules/*' | sort | xargs cat; md5sum bridge/music/* 2>/dev/null; } | md5sum | cut -d' ' -f1); old=\$(cat .media-worker.hash 2>/dev/null); if [ \"\$new\" != \"\$old\" ]; then echo '   media worker code changed → restarting neuraledge-media'; pm2 restart neuraledge-media >/dev/null 2>&1; echo \$new > .media-worker.hash; else echo '   media worker unchanged'; fi"

# The WhatsApp manager (bridge/manager.mjs, started as `npm run wa` under pm2) is restarted only when its own
# code changed (the manager, the per-number worker index.mjs and the two files it imports). Its pm2 name is looked up from the script path, so a rename never leaves it running old code.
$SSH "$SERVER" "cd $APP && new=\$(cat bridge/manager.mjs bridge/index.mjs bridge/shubhora-kb.mjs bridge/shubhora-agent.mjs bridge/shop-desk.mjs bridge/card-digest.mjs bridge/ai-rules.mjs bridge/answer-mode.mjs bridge/url-guard.mjs bridge/fresh.mjs bridge/gone-files.mjs bridge/shubhora-menu.mjs bridge/followup-rules.mjs bridge/manager-line.mjs bridge/manager-line-rules.mjs | md5sum | cut -d' ' -f1); old=\$(cat .wa-manager.hash 2>/dev/null); if [ \"\$new\" != \"\$old\" ]; then id=\$(pm2 jlist 2>/dev/null | node -e 'let d=\"\";process.stdin.on(\"data\",c=>d+=c).on(\"end\",()=>{try{const p=JSON.parse(d.slice(d.indexOf(\"[\"))).find(x=>/manager\\.mjs$|bridge$/.test(String(x.pm2_env.pm_exec_path||\"\"))||/wa|whatsapp/i.test(x.name));if(p)console.log(p.pm_id)}catch{}})'); if [ -n \"\$id\" ]; then echo \"   WhatsApp manager code changed → restarting pm2 id \$id\"; pm2 restart \$id >/dev/null 2>&1 || true; else echo '   WhatsApp manager code changed but no pm2 process found — restart it by hand'; fi; echo \$new > .wa-manager.hash; else echo '   WhatsApp manager unchanged'; fi"

# The phone receptionist worker is restarted when its code changed (started once by hand: pm2 start ecosystem.config.cjs --only neuraledge-phone).
$SSH "$SERVER" "cd $APP && new=\$(cat bridge/phone-worker.mjs bridge/phone-audio.mjs | md5sum | cut -d' ' -f1); old=\$(cat .phone-worker.hash 2>/dev/null); if [ \"\$new\" != \"\$old\" ]; then pm2 restart neuraledge-phone >/dev/null 2>&1 && echo '   phone worker restarted' || echo '   phone worker not running (start it once: pm2 start ecosystem.config.cjs --only neuraledge-phone)'; echo \$new > .phone-worker.hash; fi"
# ---- scheduled jobs: every cron file is written again on EVERY deploy (26 Dec 2026) ----
# Until now a file was written only when it was missing, so a changed time never reached the server, and seven jobs had been added
# on the server by hand and were in no file here. One line per job below; times are the server's (UTC = India − 5:30).
#   job <name> '<when>' …   → /etc/cron.d/shubhora-<name>:  <when> root bash scripts/<name>.sh >> /var/log/shubhora-<name>.log
#                             ('<when>|<word>' gives the script that word: ads-sync hourly / daily)
# Nothing may run twice: when ANOTHER place on the server already starts the same job (root's own crontab, /etc/crontab, a cron file
# with another name: the ones added by hand), our file is NOT written, that place is left as it is, and the deploy says so.
# The watchman's table of periods (src/app/api/cron/watchman/route.ts) lists the same jobs: keep the two in step.
echo "→ scheduled jobs (cron files)…"
$SSH "$SERVER" "APP='$APP' bash -s" <<'CRON' || echo "   !! the cron files could not be written — look at /etc/cron.d on the server"
others() { { crontab -l 2>/dev/null; cat /etc/crontab 2>/dev/null; for f in /etc/cron.d/*; do [ "$f" = "/etc/cron.d/shubhora-$1" ] || cat "$f" 2>/dev/null; done; } | grep -v '^[[:space:]]*#' | grep -E "(scripts/|api/cron/)$1([^a-z0-9-]|\$)" | head -1; }
put() { # put <name> <cron line>…
  local name="$1" f="/etc/cron.d/shubhora-$1" dup; shift
  dup="$(others "$name")"
  if [ -n "$dup" ]; then echo "   !! $name is already started from another place, left as it is (our file not written): $dup"; return 0; fi
  { echo 'PATH=/usr/local/bin:/usr/bin:/bin'; printf '%s\n' "$@"; } > "/etc/cron.d/.shubhora-$name.new" && chmod 644 "/etc/cron.d/.shubhora-$name.new" && mv "/etc/cron.d/.shubhora-$name.new" "$f"
}
job() { local name="$1" lines=() e; shift; for e in "$@"; do lines+=("${e%%|*} root bash $APP/scripts/$name.sh$([ "$e" != "${e%%|*}" ] && echo " ${e#*|}") >> /var/log/shubhora-$name.log 2>&1"); done; put "$name" "${lines[@]}"; }

put cleanup "30 20 * * * root cd $APP && node scripts/cleanup-30d.mjs --apply >> /var/log/shubhora-cleanup.log 2>&1"   # generated files live 30 days
put db-backup "45 20 * * * root cd $APP && node scripts/db-backup.mjs >> /var/log/shubhora-db-backup.log 2>&1"   # copy of the database and the photos, 02:15 IST
job card-renewals     '15 5 * * *'                              # V-Card renewal reminders, 10:45 IST
job weekly-report     '0 4 * * 1'                               # weekly website report, Monday 9:30 IST
job google-health     '0 20 * * 0'                              # Google + website check, Monday 1:30 IST
job mobile-remind     '30 5 * * *'                              # mobile shop udhaar reminders, 11:00 IST
job udhaar            '2 * * * *'                               # udhaar: owner's collect-today push at their hour; per-customer auto reminders at 11:00 IST
job booking-reminders '*/15 * * * *'                            # booking reminders
job advanced-expiry   '30 5 * * *'                              # Premium website expiry, 11:00 IST
job site-live         '20 * * * *'                              # "your website is live"
job site-preview      '25 * * * *'                              # free website preview reminders (sends 10:00–19:00 IST only)
job ads-sync          '35 * * * *|hourly' '30 14 * * *|daily'   # ads status / spend hourly; 20:00 IST "today's ads"
job indexnow          '10 * * * *'                              # Premium websites tell the search engines
job ai-manager        '*/15 * * * *'                            # AI Manager
job crm-daily         '30 3 * * *|morning' '30 14 * * *|evening' '*/10 * * * *|speed' # CRM: 09:00 IST wishes + nudge, 20:00 IST summary, speed-to-lead pushes
job crm-followup      '7,22,37,52 * * * *'                      # CRM automatic follow-up (sends 10:00–19:00 IST only)
job festival-wishes   '30 3 * * *'                              # festival wishes, 09:00 IST (only on a festival day)
job lead-pull         '*/15 * * * *'                            # IndiaMART enquiries
# Added by hand on the server before 26 Dec 2026 (docs/HANDOFF.md), now here too, at the times they were given:
job trial-reminders   '30 4 * * *'                              # plan reminders, 10:00 IST (was in root's crontab)
job domains           '*/10 * * * *'                            # finishes own-domain setups
job daily-summary     '30 2 * * *'                              # morning summary, 08:00 IST
job site-alerts       '0 5 * * *'                               # website trouble, 10:30 IST (needs SITE_ALERTS=1)
job google-rating     '30 3 * * *'                              # Google rating refresh, 09:00 IST (needs GOOGLE_SYNC=1)
job kit-monthly       '30 4 2 * *'                              # monthly kit drafts, the 2nd 10:00 IST (needs KIT_MONTHLY_DRAFTS=1)
# New on 26 Dec 2026:
job watchman          '3,18,33,48 * * * *'                      # tells the platform owners when a job has stopped (migration 0133)
job reminders         '* * * * *'                               # every minute; quiet until its route exists (scripts/reminders.sh)
# The 07:30 IST "poster ready" phone notification runs under pm2 (bridge/push-daily.mjs), not cron: only looked at here, never started
# by a deploy (a pm2 start runs it at once, and every phone would ring).
pm2 jlist 2>/dev/null | grep -q 'push-daily.mjs' || echo "   !! push-daily (07:30 IST poster notification) is not in pm2's list. It is not in ecosystem.config.cjs: it was added by hand (docs/HANDOFF.md, neuraledge-push-daily, cron 0 2 * * *)."
true
CRON
echo "→ health check…"
# The app takes a little while to start after the restart: one 30 s try timed out on a healthy deploy (28 Nov 2026). Each check is
# asked up to 12 times, 10 s apart, each try waiting at most 10 s (about 4 minutes at worst); only then does the deploy fail.
check() {
  local label="$1" path="$2" code=""
  for i in $(seq 1 12); do
    code="$(curl --silent -o /dev/null -w "%{http_code}" --resolve $SITE_HOST:443:148.72.247.91 "$SITE_URL$path" --max-time 10 || true)"
    if [ "$code" = "200" ]; then echo "   $label 200"; return 0; fi
    echo "   $label not ready yet (${code:-no answer}), try $i of 12…"; sleep 10
  done
  echo "   $label FAILED (${code:-no answer}) after 12 tries"; return 1
}
check homepage /
check application /api/health
echo "✓ deployed"
