// Phase 7 round 3 (docs/kit-grows.md, "Monthly drafting"): "each month a few new styles are drafted from what is current".
// Called by cron (the owner adds the line — see docs/kit-grows.md; scripts/kit-monthly.sh is the caller):
//   curl -H "x-cron-key: $CRON_KEY" http://127.0.0.1:3001/api/cron/kit-monthly
// SWITCH: env KIT_MONTHLY_DRAFTS=1. OFF by default: the route then answers { ok: true, on: false } and does nothing.
// On: a few trade groups × needs where the kit is thin (src/lib/kit-monthly.ts) → one AI recipe each → filed as `new` in the Kit
// inbox, bench queued. At most KIT_MONTHLY_DRAFTS_MAX (default 6) in a calendar month, however often this is called.
// No card and no website is touched: a monthly draft reaches a shop only after the bench and Super Admin's ✓.
import { NextResponse } from "next/server";
import { serviceConfigured } from "@/lib/service";
import { kitMonthlyMax, kitMonthlyOn, runMonthlyDrafts } from "@/lib/kit-monthly-server";
import { watched } from "@/lib/job-runs";

export const maxDuration = 285;
export const dynamic = "force-dynamic";

export const GET = watched("kit-monthly", async function GET(request: Request) {
  if (!process.env.CRON_KEY || request.headers.get("x-cron-key") !== process.env.CRON_KEY) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!kitMonthlyOn()) return NextResponse.json({ ok: true, on: false, made: 0 });
  if (!serviceConfigured()) return NextResponse.json({ error: "service key missing" }, { status: 503 });
  const r = await runMonthlyDrafts({ perMonth: true });
  // "Not set up" (no AI key, no table) is an answer for the log, not a failure of the cron.
  if (!r.ok) return NextResponse.json({ ok: false, on: true, why: r.why, detail: r.detail });
  return NextResponse.json({ ok: true, on: true, max: kitMonthlyMax(), asked: r.asked, made: r.made, refused: r.refused, drafts: r.drafts.map((d) => `${d.group}:${d.recipeId}`), ...(r.note ? { note: r.note } : {}) });
});
