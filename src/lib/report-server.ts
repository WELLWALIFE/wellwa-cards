// Marketing report for one user over the last N days (agency-style summary).
import { restAsService } from "@/lib/poster-server";
import { graph } from "@/lib/social-server";
import { googleLine } from "@/lib/google-insights";
import { didLines, notInUse, type Did } from "@/lib/report-did";
import { staffLines, staffText, type StaffLine } from "@/lib/crm-report";

/** The report as lib/report-did.ts reads it; an old report without the new figures counts as nothing idle. */
export const didOf = (r: Report): Did => ({ aiReplies: r.aiReplies ?? 0, aiRepliesMore: r.aiRepliesMore, bills: r.bills ?? 0, fbOn: r.fbOn ?? true, googleOn: r.googleOn ?? true, posts: r.posts.facebook + r.posts.instagram + r.posts.whatsapp + (r.posts.google ?? 0), posters: r.posters, calendarPlanned: r.calendarPlanned });

export type Report = {
  days: number; since: string;
  posters: number; posts: { facebook: number; instagram: number; whatsapp: number; google: number }; reach: number | null;
  leads: number; leadsHot: number; videos: number; learned: number; calendarPlanned: number;
  /** What the app did by itself, and what stood idle (lib/report-did.ts). Missing on a report built before 30 Dec 2026. */ aiReplies?: number; aiRepliesMore?: boolean; bills?: number; /** paise, on the bills made in these days */ sale?: number; received?: number; fbOn?: boolean; googleOn?: boolean;
  /** New customers of these days that are already won; and, when the account has a team, each person's new customers and bills (lib/crm-report.ts). Missing on a report built before 31 Dec 2026. */ leadsWon?: number; staff?: StaffLine[];
  /** The Google profile's week (lib/google-insights.ts), as /api/google/status last kept it; undefined = no profile connected or never read. */ google?: unknown;
};

export async function buildReport(userId: string, days = 30): Promise<Report> {
  const since = new Date(Date.now() - days * 86400_000).toISOString();
  const [posters, posts, leads, videos, learned, cal, accts, gb, ai, bills, team] = await Promise.all([
    restAsService<{ id: string }[]>(`posters?select=id,poster_profiles!inner(user_id)&poster_profiles.user_id=eq.${userId}&created_at=gte.${since}`),
    restAsService<{ provider: string; remote_id: string | null; status: string }[]>(`social_posts?user_id=eq.${userId}&status=eq.ok&created_at=gte.${since}&select=provider,remote_id,status`),
    restAsService<{ status: string; score: number | null; assigned_to: string | null }[]>(`leads?owner_id=eq.${userId}&created_at=gte.${since}&select=status,score,assigned_to`),
    restAsService<{ id: string }[]>(`media_jobs?owner_id=eq.${userId}&kind=eq.ad&status=eq.done&created_at=gte.${since}&select=id`),
    restAsService<{ id: string }[]>(`bot_learning?user_id=eq.${userId}&status=eq.approved&created_at=gte.${since}&select=id`),
    restAsService<{ id: string }[]>(`poster_calendar?user_id=eq.${userId}&for_date=gte.${new Date().toISOString().slice(0, 10)}&status=eq.planned&select=id`),
    restAsService<{ provider: string; access_token: string; is_active: boolean }[]>(`social_accounts?user_id=eq.${userId}&provider=eq.facebook&is_active=eq.true&select=provider,access_token,is_active`),
    restAsService<{ insights: unknown }[]>(`google_accounts?user_id=eq.${userId}&status=eq.ok&select=insights&limit=1`),
    restAsService<{ id: string }[]>(`wa_messages?owner_id=eq.${userId}&sender=eq.bot&sent_at=gte.${since}&select=id&limit=1000`),
    restAsService<{ id: string; total_paise: number | null; balance_paise: number | null; created_by: string | null }[]>(`ms_bills?owner_id=eq.${userId}&kind=eq.sale&status=neq.cancelled&created_at=gte.${since}&select=id,total_paise,balance_paise,created_by&limit=1000`),
    // The team (people who joined, still active): their part of the month. No team = no lines.
    restAsService<{ agent_user_id: string | null; name: string | null; phone: string | null }[]>(`crm_agents?owner_id=eq.${userId}&active=is.true&agent_user_id=not.is.null&select=agent_user_id,name,phone&order=created_at&limit=50`),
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
  const L = leads.data ?? [], staff = staffLines(Array.isArray(team.data) ? team.data : [], L, bills.data ?? []);
  return { days, since, posters: posters.data?.length ?? 0, posts: p, reach, leads: L.length, leadsHot: L.filter((l) => l.status === "hot" || l.status === "interested" || (l.score ?? 0) >= 70).length, leadsWon: L.filter((l) => l.status === "converted" || l.status === "won").length, ...(staff.length ? { staff } : {}), videos: videos.data?.length ?? 0, learned: learned.data?.length ?? 0, calendarPlanned: cal.data?.length ?? 0, aiReplies: ai.data?.length ?? 0, aiRepliesMore: (ai.data?.length ?? 0) >= 1000, bills: bills.data?.length ?? 0, sale: (bills.data ?? []).reduce((a, b) => a + Math.max(0, b.total_paise ?? 0), 0), received: (bills.data ?? []).reduce((a, b) => a + Math.max(0, (b.total_paise ?? 0) - Math.max(0, b.balance_paise ?? 0)), 0), fbOn: !!fb, googleOn: !!gb.data?.length, ...(gb.data?.[0]?.insights ? { google: gb.data[0].insights } : {}) };
}

export function reportText(r: Report, name: string, hi = true): string {
  const total = r.posts.facebook + r.posts.instagram + r.posts.whatsapp + (r.posts.google ?? 0);
  const ai = (r.aiReplies ?? 0) > 0 ? `\n💬 ${didLines(didOf(r), hi)[0]}` : "", rs = (p: number) => `₹${Math.round(p / 100).toLocaleString("en-IN")}`, bills = (r.bills ?? 0) > 0 ? `\n🧾 ${hi ? "बिल बने" : "Bills made"}: ${r.bills}${r.sale ? (hi ? ` · बिक्री ${rs(r.sale)} · मिले ${rs(r.received ?? 0)}` : ` · sale ${rs(r.sale)} · received ${rs(r.received ?? 0)}`) : ""}` : "";
  const team = staffText(r.staff, hi), teamLine = team ? `\n👥 ${hi ? "टीम" : "Team"}: ${team}` : "";
  const idle = r.aiReplies === undefined ? [] : notInUse(didOf(r), hi), left = idle.length ? `\n\n${hi ? "यह आपके पास है, पर इन दिनों काम में नहीं आया:" : "You have these, but they stood idle in these days:"}\n${idle.map((x) => `• ${x.text}`).join("\n")}` : "";
  return hi
    ? `📊 *${name} — पिछले ${r.days} दिन की marketing report*\n\n🖼️ Posters बने: ${r.posters}\n📣 Posts हुईं: ${total} (Facebook ${r.posts.facebook} · Instagram ${r.posts.instagram} · Status ${r.posts.whatsapp} · Google ${r.posts.google ?? 0})${r.reach !== null ? `\n👀 Facebook reach: ${r.reach.toLocaleString("en-IN")}` : ""}\n${googleLine(r.google, true) ? `${googleLine(r.google, true)}\n` : ""}🎬 Video ads: ${r.videos}\n📥 नई leads: ${r.leads} (hot: ${r.leadsHot})\n🤖 Bot ने नया सीखा: ${r.learned}${ai}${bills}${teamLine}\n📅 आगे planned: ${r.calendarPlanned} दिन${left}\n\nखर्च: ₹0 agency fee 😊 — Shubhora`
    : `📊 *${name} — last ${r.days} days marketing report*\n\n🖼️ Posters made: ${r.posters}\n📣 Posts published: ${total} (Facebook ${r.posts.facebook} · Instagram ${r.posts.instagram} · Status ${r.posts.whatsapp} · Google ${r.posts.google ?? 0})${r.reach !== null ? `\n👀 Facebook reach: ${r.reach.toLocaleString("en-IN")}` : ""}\n${googleLine(r.google, false) ? `${googleLine(r.google, false)}\n` : ""}🎬 Video ads: ${r.videos}\n📥 New leads: ${r.leads} (hot: ${r.leadsHot})\n🤖 Bot learned: ${r.learned}${ai}${bills}${teamLine}\n📅 Planned ahead: ${r.calendarPlanned} days${left}\n\nAgency fee: ₹0 😊 — Shubhora`;
}
