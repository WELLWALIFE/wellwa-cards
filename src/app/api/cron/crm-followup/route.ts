// CRM automatic follow-up (Part 4, 18 Dec 2026; lib/crm-followup.ts + lib/crm-followup-server.ts). deploy.sh writes one cron line
// → scripts/crm-followup.sh, every 15 minutes:
//   curl -H "x-cron-key: $CRON_KEY" http://127.0.0.1:3001/api/cron/crm-followup
// Only owners who switched it on (owner_prefs.crm.followup.on); sends only 10:00–19:00 IST, a few per owner per run.
// Before migration 0116 it answers { skipped: "migration 0116 not run" } and does nothing.
import { NextResponse } from "next/server";
import { serviceConfigured } from "@/lib/admin-guard";
import { runFollowupCron } from "@/lib/crm-followup-server";
import { watched } from "@/lib/job-runs";

export const maxDuration = 285;

export const GET = watched("crm-followup", async function GET(request: Request) {
  if (!process.env.CRON_KEY || request.headers.get("x-cron-key") !== process.env.CRON_KEY) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!serviceConfigured()) return NextResponse.json({ error: "service key missing" }, { status: 503 });
  return NextResponse.json(await runFollowupCron());
});
