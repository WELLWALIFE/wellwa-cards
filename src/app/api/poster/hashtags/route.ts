// GET (bearer) ?poster_id=<id> → { sets: { main, short, occasion }, times: [{ platform, hours, from, posts }], line } (lib/hashtags.ts):
// the hashtag sets for this poster's trade, city and occasion, and the best hour to post on each platform — from the shop's own posts
// of the last 90 days where enough of them carry a reach, else the usual Indian hours. Nothing is written, nothing is posted.
import { NextResponse } from "next/server";
import { userFromRequest, restAsService } from "@/lib/poster-server";
import { bestTimes, bestTimesLine, hashtagSets } from "@/lib/hashtags";

type Row = { id: string; title: string | null; occasion_slug: string | null; poster_profiles: { user_id: string; category: string | null; city: string | null; lang: string | null } | null };

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const id = new URL(request.url).searchParams.get("poster_id") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Which poster?" }, { status: 400 });
  const r = await restAsService<Row[]>(`posters?id=eq.${id}&select=id,title,occasion_slug,poster_profiles(user_id,category,city,lang)`);
  const row = r.data?.[0];
  if (!row || row.poster_profiles?.user_id !== me.id) return NextResponse.json({ error: "not found" }, { status: 404 });
  const p = row.poster_profiles, hi = (p?.lang ?? "hi") !== "en";
  // The occasion as a word: the slug ("diwali-2026" → "diwali"); a product or offer day has none.
  const occasion = (row.occasion_slug ?? "").replace(/-\d{4}$/, "").replace(/-/g, " ").trim();
  const since = new Date(Date.now() - 90 * 86400_000).toISOString();
  const posts = await restAsService<{ provider: string; created_at: string }[]>(`social_posts?user_id=eq.${me.id}&status=eq.ok&created_at=gte.${since}&select=provider,created_at&limit=1000`);
  const times = bestTimes(posts.data ?? []);
  return NextResponse.json({ sets: hashtagSets(p?.category ?? "", p?.city ?? "", /^(product|offer|sunday|monday|tuesday|wednesday|thursday|friday|saturday|daily|tip)/.test(occasion) ? "" : occasion), times, line: bestTimesLine(times, hi) });
}
