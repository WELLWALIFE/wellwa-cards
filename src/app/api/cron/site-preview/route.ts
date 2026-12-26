// The free website preview's reminders (Part 5, lib/site-preview.ts) — hourly from cron (deploy.sh writes
// /etc/cron.d/shubhora-site-preview → scripts/site-preview.sh):
//   curl -H "x-cron-key: $CRON_KEY" http://127.0.0.1:3001/api/cron/site-preview
// At most 3 per preview (~1 day, ~4 days, the day before it ends), 10:00–19:00 IST only, never after the payment; a preview paid meanwhile
// is made live instead. Before migration 0117 there is nothing to read and it answers { ok, checked: 0 }.
import { NextResponse } from "next/server";
import { serviceConfigured } from "@/lib/admin-guard";
import { inIstWindow } from "@/lib/site-preview";
import { previewReminders } from "@/lib/site-preview-server";
import { watched } from "@/lib/job-runs";

export const maxDuration = 230;

export const GET = watched("site-preview", async function GET(request: Request) {
  if (!process.env.CRON_KEY || request.headers.get("x-cron-key") !== process.env.CRON_KEY) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!serviceConfigured()) return NextResponse.json({ error: "service key missing" }, { status: 503 });
  if (!inIstWindow()) return NextResponse.json({ ok: true, outside: "10:00-19:00 IST" });
  return NextResponse.json({ ok: true, ...(await previewReminders()) });
});
