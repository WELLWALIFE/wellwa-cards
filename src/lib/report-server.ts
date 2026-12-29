// Marketing report for one user over the last N days (agency-style summary).
import { restAsService } from "@/lib/poster-server";
import { graph } from "@/lib/social-server";
import { googleLine } from "@/lib/google-insights";

export type Report = {
  days: number; since: string;
  posters: number; posts: { facebook: number; instagram: number; whatsapp: number; google: number }; reach: number | null;
  leads: number; leadsHot: number; videos: number; learned: number; calendarPlanned: number;
  /** The Google profile's week (lib/google-insights.ts), as /api/google/status last kept it; undefined = no profile connected or never read. */ google?: unknown;
};

export async function buildReport(userId: string, days = 30): Promise<Report> {
  const since = new Date(Date.now() - days * 86400_000).toISOString();
  const [posters, posts, leads, videos, learned, cal, accts, gb] = await Promise.all([
    restAsService<{ id: string }[]>(`posters?select=id,poster_profiles!inner(user_id)&poster_profiles.user_id=eq.${userId}&created_at=gte.${since}`),
    restAsService<{ provider: string; remote_id: string | null; status: string }[]>(`social_posts?user_id=eq.${userId}&status=eq.ok&created_at=gte.${since}&select=provider,remote_id,status`),
    restAsService<{ status: string; score: number | null }[]>(`leads?owner_id=eq.${userId}&created_at=gte.${since}&select=status,score`),
    restAsService<{ id: string }[]>(`media_jobs?owner_id=eq.${userId}&kind=eq.ad&status=eq.done&created_at=gte.${since}&select=id`),
    restAsService<{ id: string }[]>(`bot_learning?user_id=eq.${userId}&status=eq.approved&created_at=gte.${since}&select=id`),
    restAsService<{ id: string }[]>(`poster_calendar?user_id=eq.${userId}&for_date=gte.${new Date().toISOString().slice(0, 10)}&status=eq.planned&select=id`),
    restAsService<{ provider: string; access_token: string; is_active: boolean }[]>(`social_accounts?user_id=eq.${userId}&provider=eq.facebook&is_active=eq.true&select=provider,access_token,is_active`),
    restAsService<{ insights: unknown }[]>(`google_accounts?user_id=eq.${userId}&status=eq.ok&select=insights&limit=1`),
  ]);
  const p = { facebook: 0, instagram: 0, whatsapp: 0, google: 0 };
  for (const x of posts.data ?? []) if (x.provider in p) p[x.provider as keyof typeof p]++;
  // Facebook reach: how many different people saw each post we published, added up (best effort, capped). Meta ended
  // post_impressions_unique on every version in mid 2026; post_total_media_view_unique is its replacement.
  let reach: number | null = null;
  const fb = accts.data?.[0];
  if (fb) {
    const ids = (posts.data ?? []).filter((x) => x.provider === "facebook" && x.remote_id).map((x) => x.remote_id as string).slice(0, 40);
    if (ids.length) {
      reach = 0;
      for (const id of ids) {
        try { const r = await graph<{ data: { values: { value: number }[] }[] }>(`${id}/insights`, { metric: "post_total_media_view_unique", access_token: fb.access_token }); reach += Number(r.data?.[0]?.values?.[0]?.value ?? 0); } catch { /* skip */ }
      }
    }
  }
  const L = leads.data ?? [];
  return { days, since, posters: posters.data?.length ?? 0, posts: p, reach, leads: L.length, leadsHot: L.filter((l) => l.status === "hot" || l.status === "interested" || (l.score ?? 0) >= 70).length, videos: videos.data?.length ?? 0, learned: learned.data?.length ?? 0, calendarPlanned: cal.data?.length ?? 0, ...(gb.data?.[0]?.insights ? { google: gb.data[0].insights } : {}) };
}

export function reportText(r: Report, name: string, hi = true): string {
  const total = r.posts.facebook + r.posts.instagram + r.posts.whatsapp + (r.posts.google ?? 0);
  return hi
    ? `📊 *${name} — पिछले ${r.days} दिन की marketing report*\n\n🖼️ Posters बने: ${r.posters}\n📣 Posts हुईं: ${total} (Facebook ${r.posts.facebook} · Instagram ${r.posts.instagram} · Status ${r.posts.whatsapp} · Google ${r.posts.google ?? 0})${r.reach !== null ? `\n👀 Facebook reach: ${r.reach.toLocaleString("en-IN")}` : ""}\n${googleLine(r.google, true) ? `${googleLine(r.google, true)}\n` : ""}🎬 Video ads: ${r.videos}\n📥 नई leads: ${r.leads} (hot: ${r.leadsHot})\n🤖 Bot ने नया सीखा: ${r.learned}\n📅 आगे planned: ${r.calendarPlanned} दिन\n\nखर्च: ₹0 agency fee 😊 — Shubhora`
    : `📊 *${name} — last ${r.days} days marketing report*\n\n🖼️ Posters made: ${r.posters}\n📣 Posts published: ${total} (Facebook ${r.posts.facebook} · Instagram ${r.posts.instagram} · Status ${r.posts.whatsapp} · Google ${r.posts.google ?? 0})${r.reach !== null ? `\n👀 Facebook reach: ${r.reach.toLocaleString("en-IN")}` : ""}\n${googleLine(r.google, false) ? `${googleLine(r.google, false)}\n` : ""}🎬 Video ads: ${r.videos}\n📥 New leads: ${r.leads} (hot: ${r.leadsHot})\n🤖 Bot learned: ${r.learned}\n📅 Planned ahead: ${r.calendarPlanned} days\n\nAgency fee: ₹0 😊 — Shubhora`;
}
