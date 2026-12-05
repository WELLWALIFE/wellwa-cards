// "Sync from Google" (docs/website-framework.md, round 6): GET (bearer) → what the owner's connected Google Business profile says now —
// opening hours, up to 10 photos, the recent reviews with words, the rating. Reads Google only; NOTHING is saved here: the editor shows
// what would change (lib/google-sync.ts syncPlan) and saves the owner's picks through the usual publish, after they say yes.
// Fails soft: not connected → { connected: false }; Google APIs not approved for the project (or any other Google error) → the
// friendly reason (lib/google-server.ts friendlyGoogleError) in `error`, with whatever parts did come back.
import { NextResponse } from "next/server";
import { rateLimited, sameOrigin } from "@/lib/api-security";
import { userFromRequest } from "@/lib/poster-server";
import { friendlyGoogleError, getProfile, googleRow, googleToken, listPhotos, listReviews, starsOf } from "@/lib/google-server";
import type { GoogleSnapshot } from "@/lib/google-sync";

export async function GET(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const user = await userFromRequest(req);
  if (!user) return NextResponse.json({ error: "sign in required" }, { status: 401 });
  if (rateLimited(`google-sync:${user.id}`, 12, 60 * 60_000)) return NextResponse.json({ error: "Too many tries. Please try again in an hour." }, { status: 429 });
  const g = await googleRow(user.id).catch(() => null);
  if (!g?.refresh_token || !g.location_name) return NextResponse.json({ connected: false });
  if (g.status !== "ok") return NextResponse.json({ connected: true, error: "Google needs to be reconnected (Connections → Google)." });
  let token: string;
  try { token = await googleToken(g); } catch (e) { return NextResponse.json({ connected: true, error: friendlyGoogleError(e) }); }
  const [prof, pics, revs] = await Promise.allSettled([getProfile(token, g.location_name), listPhotos(token, g.location_name, 10), listReviews(token, g.location_name)]);
  const snap: GoogleSnapshot = {
    periods: prof.status === "fulfilled" ? prof.value.periods : null,
    photos: pics.status === "fulfilled" ? pics.value : null,
    reviews: revs.status === "fulfilled"
      ? revs.value.reviews.filter((r) => r.comment && starsOf(r.starRating)).slice(0, 15)
        .map((r) => ({ id: r.reviewId || r.name, name: r.reviewer?.displayName ?? "", text: r.comment ?? "", rating: starsOf(r.starRating)!, when: r.createTime }))
      : null,
    rating: revs.status === "fulfilled" ? revs.value.averageRating : null,
    count: revs.status === "fulfilled" ? revs.value.totalReviewCount : 0,
  };
  const failed = [prof, pics, revs].find((x): x is PromiseRejectedResult => x.status === "rejected");
  return NextResponse.json({ connected: true, title: g.location_title, snapshot: snap, ...(failed ? { error: friendlyGoogleError(failed.reason) } : {}) });
}
