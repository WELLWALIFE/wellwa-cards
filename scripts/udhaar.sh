#!/usr/bin/env bash
# Udhaar collection, hourly: the owner's "collect today" push at the hour they picked, and at 11:00 IST the per-customer automatic
# reminders a shop switched on. Run by /etc/cron.d/shubhora-udhaar (deploy.sh writes it once).
# Reads CRON_KEY from the app's own .env.local and calls the route on the local app port.
set -euo pipefail
cd "$(dirname "$0")/.."
KEY="$(grep -E '^CRON_KEY=' .env.local | head -1 | cut -d= -f2- | tr -d "\"'\r")"
if [ -z "$KEY" ]; then echo "$(date -Is) CRON_KEY missing in .env.local"; exit 1; fi
echo "$(date -Is) $(curl -sS -m 1700 -H "x-cron-key: $KEY" http://127.0.0.1:3001/api/cron/udhaar)"
