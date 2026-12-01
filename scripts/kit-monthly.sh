#!/usr/bin/env bash
# The kit's monthly drafting (docs/kit-grows.md, round 3): a few new section styles for the trades where the kit is thin, filed in
# Super Admin -> Kit inbox as "new". Does nothing unless KIT_MONTHLY_DRAFTS=1 is in the app's .env.local.
# NOT installed by deploy.sh: the owner adds the cron line (docs/kit-grows.md) when they want it, e.g. the 2nd of each month 10:00 IST:
#   30 4 2 * * root bash /path/to/app/scripts/kit-monthly.sh >> /var/log/shubhora-kit-monthly.log 2>&1
# Reads CRON_KEY from the app's own .env.local and calls the route on the local app port.
set -euo pipefail
cd "$(dirname "$0")/.."
KEY="$(grep -E '^CRON_KEY=' .env.local | head -1 | cut -d= -f2- | tr -d "\"'\r")"
if [ -z "$KEY" ]; then echo "$(date -Is) CRON_KEY missing in .env.local"; exit 1; fi
echo "$(date -Is) $(curl -sS -m 300 -H "x-cron-key: $KEY" http://127.0.0.1:3001/api/cron/kit-monthly)"
