#!/usr/bin/env bash
# Reminders that are due, every minute: /etc/cron.d/shubhora-reminders (deploy.sh writes it on every deploy).
# Reads CRON_KEY from the app's own .env.local. Quiet when all is well: a line is written to the log only when something is wrong.
# The route may not be on the server yet (404): that does no harm, and is noted in the log once an hour only.
set -uo pipefail
cd "$(dirname "$0")/.."
KEY="$(grep -E '^CRON_KEY=' .env.local | head -1 | cut -d= -f2- | tr -d "\"'\r")"
if [ -z "$KEY" ]; then echo "$(date -Is) CRON_KEY missing in .env.local"; exit 1; fi
OUT="$(curl -sS --max-time 50 -o /dev/null -w '%{http_code}' -H "x-cron-key: $KEY" http://127.0.0.1:3001/api/cron/reminders 2>&1)" || { echo "$(date -Is) not reached: $OUT"; exit 0; }
case "$OUT" in
  2*) ;;
  404) [ "$(date +%M)" = "00" ] && echo "$(date -Is) /api/cron/reminders is not on the server yet (404)" ;;
  *) echo "$(date -Is) answered $OUT" ;;
esac
exit 0
