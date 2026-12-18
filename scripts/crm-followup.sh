#!/usr/bin/env bash
# CRM automatic follow-up (lib/crm-followup-server.ts): every 15 minutes, sends what is due 10:00-19:00 IST for owners who switched
# it on, and stops sequences on a reply. Run by /etc/cron.d/shubhora-crm-followup (deploy.sh writes it once).
set -euo pipefail
cd "$(dirname "$0")/.."
KEY="$(grep -E '^CRON_KEY=' .env.local | head -1 | cut -d= -f2- | tr -d "\"'\r")"
if [ -z "$KEY" ]; then echo "$(date -Is) CRON_KEY missing in .env.local"; exit 1; fi
echo "$(date -Is) $(curl -sS -m 290 -H "x-cron-key: $KEY" "http://127.0.0.1:3001/api/cron/crm-followup")"
