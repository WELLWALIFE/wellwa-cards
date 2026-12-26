// AI Manager — every 15 minutes from cron (deploy.sh writes /etc/cron.d/shubhora-ai-manager → scripts/ai-manager.sh):
//   curl -H "x-cron-key: $CRON_KEY" http://127.0.0.1:3001/api/cron/ai-manager
// For every account that switched it on: send work not sent yet, read the team's WhatsApp replies, ask the evening question,
// remind once, chase late work, alert the owner when something needs them, and send the night report (src/lib/ai-manager.ts).
import { NextResponse } from "next/server";
import { serviceConfigured } from "@/lib/admin-guard";
import { runAll, runInbox } from "@/lib/ai-manager";
import { watched } from "@/lib/job-runs";

export const maxDuration = 240;

/** { owner }: a message has just come on that account's AI Manager number (bridge/manager-line.mjs) — answer it now. */
export async function POST(request: Request) {
  if (!process.env.CRON_KEY || request.headers.get("x-cron-key") !== process.env.CRON_KEY) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { owner } = (await request.json().catch(() => ({}))) as { owner?: string };
  if (!owner || !/^[0-9a-f-]{36}$/i.test(owner)) return NextResponse.json({ error: "owner missing" }, { status: 400 });
  return NextResponse.json({ ok: true, stats: await runInbox(owner) });
}

export const GET = watched("ai-manager", async function GET(request: Request) {
  if (!process.env.CRON_KEY || request.headers.get("x-cron-key") !== process.env.CRON_KEY) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!serviceConfigured()) return NextResponse.json({ error: "service key missing" }, { status: 503 });
  return NextResponse.json({ ok: true, owners: await runAll() });
});
