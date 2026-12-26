// Daily: the Google rating and review count of every connected business, kept for the review stars (lib/review-stars.ts) — and ONLY
// those two numbers (google_accounts.rating / review_count). Never the card: hours, photos and reviews come onto a card only when its
// owner taps "Sync from Google" in the editor and says yes. Behind GOOGLE_SYNC=1 (off by default: answers "off" and asks Google nothing).
// From cron, like the weekly google-health:
//   curl -H "x-cron-key: $CRON_KEY" http://127.0.0.1:3001/api/cron/google-rating
// Fails soft: a business whose Google APIs are not approved (or whose login expired) is counted in `failed` with the reason, and the
// rest go on.
import { NextResponse } from "next/server";
import { SUPA_URL, serviceConfigured, serviceHeaders } from "@/lib/admin-guard";
import { friendlyGoogleError, googleRow, googleToken, listReviews, patchRow } from "@/lib/google-server";
import { watched } from "@/lib/job-runs";

export const maxDuration = 1800;

export const GET = watched("google-rating", async function GET(request: Request) {
  if (!process.env.CRON_KEY || request.headers.get("x-cron-key") !== process.env.CRON_KEY) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (process.env.GOOGLE_SYNC !== "1") return NextResponse.json({ ok: true, off: true, note: "GOOGLE_SYNC is not 1" });
  if (!serviceConfigured()) return NextResponse.json({ error: "service key missing" }, { status: 503 });
  // A missing table (not set up) reads as no rows.
  const rows = await fetch(`${SUPA_URL}/rest/v1/google_accounts?status=eq.ok&refresh_token=neq.&location_name=neq.&select=user_id&limit=1000`, { headers: serviceHeaders(), cache: "no-store" })
    .then((r) => (r.ok ? r.json() : [])).catch(() => []) as { user_id: string }[];
  let updated = 0;
  const failed: { user: string; why: string }[] = [];
  for (const { user_id } of Array.isArray(rows) ? rows : []) {
    try {
      const g = await googleRow(user_id);
      if (!g?.refresh_token || !g.location_name) continue;
      const rv = await listReviews(await googleToken(g), g.location_name);
      await patchRow(user_id, { rating: rv.averageRating, review_count: rv.totalReviewCount });
      updated++;
    } catch (e) { failed.push({ user: user_id.slice(0, 8), why: friendlyGoogleError(e) }); }
  }
  return NextResponse.json({ ok: true, owners: rows.length, updated, failed: failed.length, reasons: [...new Set(failed.map((f) => f.why))].slice(0, 5) });
});
