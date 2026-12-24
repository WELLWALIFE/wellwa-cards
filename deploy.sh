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

# The gallery (owner, 21 Dec 2026: "aisa karo ki dobara miss na ho, hide na ho"): every website design, the phone card and the editors
# must keep THE gallery — search, state / year chips, albums, YouTube videos. A design that draws a gallery of its own stops the deploy.
echo "→ gallery check (search, albums and videos on every design)…"
node --test src/lib/gallery-programs.test.mjs > /tmp/shubhora-gallery-check.log 2>&1 || { tail -40 /tmp/shubhora-gallery-check.log; echo "✗ gallery check failed — nothing was deployed. Run: node --test src/lib/gallery-programs.test.mjs"; exit 1; }
echo "→ building production release locally…"
# NEXT_PUBLIC_DEPLOY_ID: this release's stamp — a browser tab left open from an older release sees it differ (api/health) and offers the refresh.
NEXT_PUBLIC_DEPLOY_ID="$(date +%s)" NEXT_PUBLIC_SITE_URL="$SITE_URL" npm run build

# Open the shared connection on its own, right before the uploads (owner moved to Windows/WSL, 27 Nov 2026): with the newer OpenSSH there, a
# master started by rsync's own ssh cut rsync off ("connection unexpectedly closed … code 255"). Every ssh / rsync below
# then rides this one connection, as before.
$SSH -fN "$SERVER"
echo "→ uploading source (env + runtime state preserved)…"
# Only what the server runs goes up: not the Mac's own work folders (work/ = old Wellwa deck and video files,
# ~25 MB; docs/; git history; editor files) — the server never uses them (owner's call, 27 Sep 2026).
# --chmod: from a Windows drive (WSL, /mnt/d) every file looks rwxrwxrwx; without it the server copy would be world-writable.
# Every server script is run as "bash script.sh", so no file needs the execute bit (owner moved to Windows, 27 Nov 2026).
rsync -az --chmod=D755,F644 --partial --timeout=120 -e "$SSH" \
  --exclude node_modules \
  --exclude .next \
  --exclude .env.local \
  --exclude /work \
  --exclude /docs \
  --exclude /.git \
  --exclude /.claude \
  --exclude '*.tsbuildinfo' \
  --exclude bridge/auth \
  --exclude bridge/tenants \
  --exclude bridge/config.json \
  --exclude bridge/followups.json \
  --exclude bridge/contacts.json \
  ./ "$SERVER:$APP/"

# Next.js 16 renamed middleware.ts to proxy.ts. rsync intentionally does not
# delete server-only state, so remove this one known retired source file.
$SSH "$SERVER" "rm -f $APP/src/middleware.ts"

echo "→ uploading compiled release…"
# NOTE: the two excludes below match a folder named "cache" or "dev" ANYWHERE in .next, not only .next/cache and .next/dev:
# never name a route folder dev or cache (src/app/api/dev/bench went live without its file and answered 500, 30 Nov 2026).
rsync -az --chmod=D755,F644 --delete --partial --timeout=120 \
  --exclude cache \
  --exclude dev \
  -e "$SSH" .next/ "$SERVER:$APP/.next/"

echo "→ verifying production env…"
$SSH "$SERVER" "grep -q 'NEXT_PUBLIC_SITE_URL=$SITE_URL' $APP/.env.local \
  || { echo '!! production SITE_URL is wrong'; exit 1; }"

echo "→ installing locked dependencies…"
$SSH "$SERVER" "cd $APP && npm ci --no-audit --no-fund"

# Poster fonts (bridge/fonts, Google Fonts OFL) registered system-wide for root's processes, so the app, the media
# worker and every cron render the Signature posters with the same faces. fontconfig reads its font list once per
# process, so this runs BEFORE the restarts below.
# /usr/local/share/fonts is on every fontconfig's default list and needs no HOME (pm2's processes have none set).
$SSH "$SERVER" "mkdir -p /usr/local/share/fonts && ln -sfn $APP/bridge/fonts /usr/local/share/fonts/shubhora && rm -f ~/.local/share/fonts/shubhora 2>/dev/null; (fc-cache -f >/dev/null 2>&1 || true) && echo \"   fonts: \$(fc-list 2>/dev/null | grep -c '/usr/local/share/fonts/shubhora/') faces registered\""

echo "→ restarting…"
$SSH "$SERVER" "pm2 restart neuraledge-app >/dev/null 2>&1 && sleep 6"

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
$SSH "$SERVER" "cd $APP && new=\$(cat bridge/manager.mjs bridge/index.mjs bridge/shubhora-kb.mjs bridge/shubhora-agent.mjs bridge/shop-desk.mjs bridge/card-digest.mjs bridge/ai-rules.mjs bridge/followup-rules.mjs bridge/manager-line.mjs bridge/manager-line-rules.mjs | md5sum | cut -d' ' -f1); old=\$(cat .wa-manager.hash 2>/dev/null); if [ \"\$new\" != \"\$old\" ]; then id=\$(pm2 jlist 2>/dev/null | node -e 'let d=\"\";process.stdin.on(\"data\",c=>d+=c).on(\"end\",()=>{try{const p=JSON.parse(d.slice(d.indexOf(\"[\"))).find(x=>/manager\\.mjs$|bridge$/.test(String(x.pm2_env.pm_exec_path||\"\"))||/wa|whatsapp/i.test(x.name));if(p)console.log(p.pm_id)}catch{}})'); if [ -n \"\$id\" ]; then echo \"   WhatsApp manager code changed → restarting pm2 id \$id\"; pm2 restart \$id >/dev/null 2>&1 || true; else echo '   WhatsApp manager code changed but no pm2 process found — restart it by hand'; fi; echo \$new > .wa-manager.hash; else echo '   WhatsApp manager unchanged'; fi"

# The phone receptionist worker is restarted when its code changed (started once by hand: pm2 start ecosystem.config.cjs --only neuraledge-phone).
$SSH "$SERVER" "cd $APP && new=\$(cat bridge/phone-worker.mjs bridge/phone-audio.mjs | md5sum | cut -d' ' -f1); old=\$(cat .phone-worker.hash 2>/dev/null); if [ \"\$new\" != \"\$old\" ]; then pm2 restart neuraledge-phone >/dev/null 2>&1 && echo '   phone worker restarted' || echo '   phone worker not running (start it once: pm2 start ecosystem.config.cjs --only neuraledge-phone)'; echo \$new > .phone-worker.hash; fi"
# Generated files live 30 days (posters on disk, videos in the media bucket). One cron file, written once.
$SSH "$SERVER" "test -f /etc/cron.d/shubhora-cleanup || printf '%s\n' 'PATH=/usr/local/bin:/usr/bin:/bin' '30 20 * * * root cd $APP && node scripts/cleanup-30d.mjs --apply >> /var/log/shubhora-cleanup.log 2>&1' > /etc/cron.d/shubhora-cleanup"
# V-Card renewal reminders (the card's year: 30 / 7 / 1 days before it ends, the end day, 2 days before the pause, the
# pause), every day at 10:45 IST. One cron file, written once.
$SSH "$SERVER" "test -f /etc/cron.d/shubhora-card-renewals || printf '%s\n' 'PATH=/usr/local/bin:/usr/bin:/bin' '15 5 * * * root bash $APP/scripts/card-renewals.sh >> /var/log/shubhora-card-renewals.log 2>&1' > /etc/cron.d/shubhora-card-renewals"
# Weekly website report (views, WhatsApp taps, enquiries, orders) to every owner, Monday 9:30 IST. One cron file, written once.
$SSH "$SERVER" "test -f /etc/cron.d/shubhora-weekly-report || printf '%s\n' 'PATH=/usr/local/bin:/usr/bin:/bin' '0 4 * * 1 root bash $APP/scripts/weekly-report.sh >> /var/log/shubhora-weekly-report.log 2>&1' > /etc/cron.d/shubhora-weekly-report"
# Google + website check of every connected business, Monday 1:30 IST (before the 9:30 weekly report). One cron file, written once.
$SSH "$SERVER" "test -f /etc/cron.d/shubhora-google-health || printf '%s\n' 'PATH=/usr/local/bin:/usr/bin:/bin' '0 20 * * 0 root bash $APP/scripts/google-health.sh >> /var/log/shubhora-google-health.log 2>&1' > /etc/cron.d/shubhora-google-health && chmod 644 /etc/cron.d/shubhora-google-health"
# Mobile shop udhaar reminders, every day 11:00 IST (only shops that switched them on). One cron file, written once.
$SSH "$SERVER" "test -f /etc/cron.d/shubhora-mobile-remind || printf '%s\n' 'PATH=/usr/local/bin:/usr/bin:/bin' '30 5 * * * root bash $APP/scripts/mobile-remind.sh >> /var/log/shubhora-mobile-remind.log 2>&1' > /etc/cron.d/shubhora-mobile-remind && chmod 644 /etc/cron.d/shubhora-mobile-remind"
# Booking reminders (customer a day and two hours before, owner two hours before), every 15 minutes. One cron file, written once.
$SSH "$SERVER" "test -f /etc/cron.d/shubhora-booking-reminders || printf '%s\n' 'PATH=/usr/local/bin:/usr/bin:/bin' '*/15 * * * * root bash $APP/scripts/booking-reminders.sh >> /var/log/shubhora-booking-reminders.log 2>&1' > /etc/cron.d/shubhora-booking-reminders"
# Premium website expiry: one year after the Premium payment (or while Standard runs); then the basic website and card carry on. Daily 11:00 IST. One cron file, written once.
$SSH "$SERVER" "test -f /etc/cron.d/shubhora-advanced-expiry || printf '%s\n' 'PATH=/usr/local/bin:/usr/bin:/bin' '30 5 * * * root bash $APP/scripts/advanced-expiry.sh >> /var/log/shubhora-advanced-expiry.log 2>&1' > /etc/cron.d/shubhora-advanced-expiry && chmod 644 /etc/cron.d/shubhora-advanced-expiry"
# Website waiting time (lib/site-ready.ts): the "your website is live" message, hourly at :20. One cron file, written once.
$SSH "$SERVER" "test -f /etc/cron.d/shubhora-site-live || printf '%s\n' 'PATH=/usr/local/bin:/usr/bin:/bin' '20 * * * * root bash $APP/scripts/site-live.sh >> /var/log/shubhora-site-live.log 2>&1' > /etc/cron.d/shubhora-site-live && chmod 644 /etc/cron.d/shubhora-site-live"
# Free website preview (lib/site-preview.ts): its reminders to pay and go live, hourly at :25 (sends only 10:00-19:00 IST, 3 per
# preview at most, never after the payment). One cron file, written once.
$SSH "$SERVER" "test -f /etc/cron.d/shubhora-site-preview || printf '%s\n' 'PATH=/usr/local/bin:/usr/bin:/bin' '25 * * * * root bash $APP/scripts/site-preview.sh >> /var/log/shubhora-site-preview.log 2>&1' > /etc/cron.d/shubhora-site-preview && chmod 644 /etc/cron.d/shubhora-site-preview"
# Ads v2 (1 Nov 2026): every hour at :35 the campaigns' status / spend from Meta + the owner's live / rejected / ending / ended messages;
# 20:00 IST (14:30 UTC) the "today's ads" line. One cron file, written once.
$SSH "$SERVER" "test -f /etc/cron.d/shubhora-ads-sync || printf '%s\n' 'PATH=/usr/local/bin:/usr/bin:/bin' '35 * * * * root bash $APP/scripts/ads-sync.sh hourly >> /var/log/shubhora-ads-sync.log 2>&1' '30 14 * * * root bash $APP/scripts/ads-sync.sh daily >> /var/log/shubhora-ads-sync.log 2>&1' > /etc/cron.d/shubhora-ads-sync && chmod 644 /etc/cron.d/shubhora-ads-sync"
# Premium websites tell the search engines (IndexNow) when their pages change, hourly. One cron file, written once.
$SSH "$SERVER" "test -f /etc/cron.d/shubhora-indexnow || printf '%s\n' 'PATH=/usr/local/bin:/usr/bin:/bin' '10 * * * * root bash $APP/scripts/indexnow.sh >> /var/log/shubhora-indexnow.log 2>&1' > /etc/cron.d/shubhora-indexnow && chmod 644 /etc/cron.d/shubhora-indexnow"
# AI Manager (src/lib/ai-manager.ts): evening check-ins, replies, late work, the night report — every 15 minutes. One cron file, written once.
$SSH "$SERVER" "test -f /etc/cron.d/shubhora-ai-manager || printf '%s\n' 'PATH=/usr/local/bin:/usr/bin:/bin' '*/15 * * * * root bash $APP/scripts/ai-manager.sh >> /var/log/shubhora-ai-manager.log 2>&1' > /etc/cron.d/shubhora-ai-manager && chmod 644 /etc/cron.d/shubhora-ai-manager"
# CRM Pro automations (docs/crm-pro.md): 09:00 IST birthday wishes + "going cold" nudge, 20:00 IST daily summary. Written once.
$SSH "$SERVER" "test -f /etc/cron.d/shubhora-crm-daily || printf '%s\n' 'PATH=/usr/local/bin:/usr/bin:/bin' '30 3 * * * root bash $APP/scripts/crm-daily.sh morning >> /var/log/shubhora-crm-daily.log 2>&1' '30 14 * * * root bash $APP/scripts/crm-daily.sh evening >> /var/log/shubhora-crm-daily.log 2>&1' > /etc/cron.d/shubhora-crm-daily && chmod 644 /etc/cron.d/shubhora-crm-daily"
# CRM automatic follow-up (lib/crm-followup-server.ts): every 15 minutes (at :07/:22/:37/:52, off the other quarter-hour jobs);
# sends only 10:00-19:00 IST and only for owners who switched it on. One cron file, written once.
$SSH "$SERVER" "test -f /etc/cron.d/shubhora-crm-followup || printf '%s\n' 'PATH=/usr/local/bin:/usr/bin:/bin' '7,22,37,52 * * * * root bash $APP/scripts/crm-followup.sh >> /var/log/shubhora-crm-followup.log 2>&1' > /etc/cron.d/shubhora-crm-followup && chmod 644 /etc/cron.d/shubhora-crm-followup"
# Festival wishes to every owner's customers, 9:00 IST daily (sends only on a festival day). One cron file, written once.
$SSH "$SERVER" "test -f /etc/cron.d/shubhora-festival-wishes || printf '%s\n' 'PATH=/usr/local/bin:/usr/bin:/bin' '30 3 * * * root bash $APP/scripts/festival-wishes.sh >> /var/log/shubhora-festival-wishes.log 2>&1' > /etc/cron.d/shubhora-festival-wishes"
# CRM → Lead sources: new IndiaMART enquiries every 15 minutes for the owners who saved a key. One cron file, written once.
$SSH "$SERVER" "test -f /etc/cron.d/shubhora-lead-pull || printf '%s\n' 'PATH=/usr/local/bin:/usr/bin:/bin' '*/15 * * * * root bash $APP/scripts/lead-pull.sh >> /var/log/shubhora-lead-pull.log 2>&1' > /etc/cron.d/shubhora-lead-pull && chmod 644 /etc/cron.d/shubhora-lead-pull"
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
