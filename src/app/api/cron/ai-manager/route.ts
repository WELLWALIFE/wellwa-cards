// AI Manager — every 15 minutes from cron (deploy.sh writes /etc/cron.d/shubhora-ai-manager → scripts/ai-manager.sh):
//   curl -H "x-cron-key: $CRON_KEY" http://127.0.0.1:3001/api/cron/ai-manager
// For every account that switched it on: send work not sent yet, read the team's WhatsApp replies, ask the evening question,
// remind once, chase late work, alert the owner when something needs them, and send the night report (src/lib/ai-manager.ts).
import { NextResponse } from "next/server";
import { serviceConfigured } from "@/lib/admin-guard";
import { runAll } from "@/lib/ai-manager";

export const maxDuration = 240;

export async function GET(request: Request) {
  if (!process.env.CRON_KEY || request.headers.get("x-cron-key") !== process.env.CRON_KEY) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!serviceConfigured()) return NextResponse.json({ error: "service key missing" }, { status: 503 });
  return NextResponse.json({ ok: true, owners: await runAll() });
}
