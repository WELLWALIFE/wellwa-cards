// The caring partner's reminders — every MINUTE from cron:
//   curl -H "x-cron-key: $CRON_KEY" http://127.0.0.1:3001/api/cron/reminders
// For every account: ring the owner's own reminders that are due this minute (WhatsApp when the account can, and always the phone
// notification), read a short answer ("done / in 10 minutes / not today"), nudge once, write down what was missed, and send the
// morning and the evening word to those who chose them (src/lib/partner-server.ts). It does not need AI Manager to be switched on.
// Before migration 0132 has run it answers { ready: false } and does nothing: reminders then still go by the hour from /api/cron/ai-manager.
import { NextResponse } from "next/server";
import { serviceConfigured } from "@/lib/admin-guard";
import { ringDue } from "@/lib/partner-server";
import { watched } from "@/lib/job-runs";
import { rulesDue } from "@/lib/gm-rules-server";
import { ordersDue } from "@/lib/shop-pay-server";

export const maxDuration = 55;

// One run at a time in this process: a slow minute is not overtaken by the next one (each row is claimed in the database as well).
let running = false;
async function run(request: Request) {
  if (!process.env.CRON_KEY || request.headers.get("x-cron-key") !== process.env.CRON_KEY) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!serviceConfigured()) return NextResponse.json({ error: "service key missing" }, { status: 503 });
  // Orders of a website's cart that a visitor began to pay: a phone closed right after paying (src/lib/shop-pay-server.ts). A minute with
  // none waiting asks the database nothing. It has its own lock, so slow reminders of the last minute do not hold it up.
  void ordersDue().catch((e) => console.error("[shop-pay]", (e as Error)?.message));
  if (running) return NextResponse.json({ ok: true, busy: true, due: 0, rung: 0, nudged: 0, missed: 0, words: 0 });
  running = true;
  // The owner's standing rules (src/lib/gm-rules-server.ts) start in the same minute but are not waited for: each asks the AI, which takes
  // seconds, and a reminder must never be late for it. It keeps itself from running twice.
  void rulesDue().catch((e) => console.error("[rules]", (e as Error)?.message));
  try {
    const { ready, due, rung, nudged, missed, words } = await ringDue();
    return NextResponse.json({ ok: true, ready, due, rung, nudged, missed, words });
  } finally { running = false; }
}

export const POST = (request: Request) => run(request);
export const GET = watched("reminders", run, { everyMinute: true });
