#!/usr/bin/env bash
# The watchman, every 15 minutes: tells the platform owners when a scheduled job has stopped, the disk or memory is short, or the WhatsApp manager does not answer.
# /etc/cron.d/shubhora-watchman (deploy.sh writes it on every deploy). Reads CRON_KEY from the app's own .env.local.
set -euo pipefail
cd "$(dirname "$0")/.."
KEY="$(grep -E '^CRON_KEY=' .env.local | head -1 | cut -d= -f2- | tr -d "\"'\r")"
if [ -z "$KEY" ]; then echo "$(date -Is) CRON_KEY missing in .env.local"; exit 1; fi
echo "$(date -Is) $(curl -sS -m 55 -H "x-cron-key: $KEY" http://127.0.0.1:3001/api/cron/watchman)"
