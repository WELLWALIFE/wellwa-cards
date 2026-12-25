// The AI Manager's eyes on the rest of the business, the server part (phase 4): reads the other records (expenses, purchases, repairs,
// orders in work, complaints, follow-ups, website orders, bookings, the Google profile, posts, the team's work, the daily record) for
// src/lib/gm-eyes-calc.ts. It only reads. A read that fails, or comes back cut short, makes that source null: it is then left out,
// never counted as "nothing there". Server only.
import { svc as rest } from "@/lib/service";
import { goalFigure } from "@/lib/gm-calc";
import { gmState } from "@/lib/gm-server";
import { eyesFactsOf, eyesOf, type Eyes, type EyesRaw } from "@/lib/gm-eyes-calc";

const enc = encodeURIComponent, DAY = 86_400_000;
const istDay = (ms = Date.now()) => new Date(ms + 5.5 * 3600_000).toISOString().slice(0, 10);
/** Up to `max` thousand rows, or null when a read failed or there is more than that. */
async function pages<T>(path: string, max = 3): Promise<T[] | null> {
  const out: T[] = [];
  for (let i = 0; i < max; i += 1) {
    const r = await rest<T[]>(`${path}&limit=1000&offset=${i * 1000}`).catch(() => null);
    if (!r?.ok || !Array.isArray(r.data)) return null;
    out.push(...r.data);
    if (r.data.length < 1000) return out;
  }
  return null;
}
const one = async <T,>(path: string): Promise<T | null | undefined> => { const r = await rest<T[]>(path).catch(() => null); return r?.ok && Array.isArray(r.data) ? r.data[0] ?? null : undefined; };

/** `more`: what only the screen's own request can read (the business file needs the owner's login). */
export async function eyesRaw(ownerId: string, more: { fileMust?: number | null; papersLate?: number } = {}): Promise<EyesRaw> {
  const now = Date.now(), today = istDay(now), own = `owner_id=eq.${ownerId}`, ago = (d: number) => enc(new Date(now - d * DAY).toISOString()), dayAgo = (d: number) => istDay(now - d * DAY);
  const [expenses, purchases, jobs, orders, tickets, followups, webOrders, bookings, google, posts, fb, work, days, gm] = await Promise.all([
    pages<EyesRaw["expenses"] extends (infer X)[] | null ? X : never>(`ms_expenses?${own}&day=gte.${dayAgo(70)}&order=day.desc,id&select=day,category,amount_paise`),
    pages<{ status: string; total_paise: number; paid_paise: number }>(`ms_purchases?${own}&status=in.(received,ordered)&created_at=gte.${ago(365)}&order=created_at.desc,id&select=status,total_paise,paid_paise`),
    pages<{ status: string; due_date: string | null; updated_at: string }>(`ms_jobs?${own}&status=in.(received,repairing,waiting,ready)&order=created_at.desc,id&select=status,due_date,updated_at`),
    pages<{ status: string; due_date: string | null }>(`job_orders?${own}&status=not.in.(delivered,cancelled)&order=created_at.desc,id&select=status,due_date`),
    pages<{ day: string | null; data: { priority?: string } | null; created_at: string }>(`biz_records?${own}&kind=eq.ticket&status=neq.done&order=created_at.desc,id&select=day,data,created_at`),
    pages<{ due_at: string }>(`crm_tasks?${own}&done_at=is.null&due_at=lt.${enc(new Date(now).toISOString())}&due_at=gte.${ago(60)}&order=due_at.asc,id&select=due_at`),
    pages<{ value_paise: number | null; created_at: string }>(`leads?${own}&tags=cs.%7Border%7D&status=eq.new&created_at=gte.${ago(14)}&order=created_at.desc,id&select=value_paise,created_at`),
    pages<{ starts_at: string; status: string }>(`bookings?${own}&starts_at=gte.${ago(7)}&starts_at=lt.${enc(new Date(now + 2 * DAY).toISOString())}&order=starts_at.asc,id&select=starts_at,status`),
    one<{ status: string; refresh_token: string | null; rating: number | null; review_count: number | null; insights: { replies?: { of?: number; answered?: number } } | null; insights_at: string | null }>(`google_accounts?user_id=eq.${ownerId}&select=status,refresh_token,rating,review_count,insights,insights_at&limit=1`),
    pages<{ status: string; created_at: string }>(`social_posts?user_id=eq.${ownerId}&created_at=gte.${ago(14)}&order=created_at.desc,id&select=status,created_at`),
    pages<{ provider: string; status: string; is_active: boolean | null }>(`social_accounts?user_id=eq.${ownerId}&provider=in.(facebook,instagram)&order=id&select=provider,status,is_active`),
    pages<{ status: string; due_at: string | null; done_at: string | null; created_at: string }>(`mgr_tasks?${own}&or=(status.in.(open,stuck),created_at.gte.${ago(15)},done_at.gte.${ago(15)})&order=created_at.desc,id&select=status,due_at,done_at,created_at`),
    pages<{ day: string; books: { sale?: number; orders?: number; profit?: number; leads?: number } | null }>(`gm_days?${own}&day=gte.${dayAgo(15)}&order=day.asc&select=day,books`),
    gmState(ownerId).catch(() => null),
  ]);
  const g = google && google.refresh_token ? google : null, rep = g?.insights?.replies;
  // How many of the latest reviews have no reply is kept from the last look at the Google screen: used only while it is under a week old.
  const fresh = !!g?.insights_at && now - Date.parse(g.insights_at) < 7 * DAY;
  const live = gm && !gm.missing ? gm : null, M = live?.insight?.money, L = live?.insight?.leads;
  const active = (fb ?? []).filter((a) => a.is_active !== false);
  return {
    today, now, expenses, purchases, jobs, orders,
    tickets: tickets ? tickets.map((t) => ({ day: t.day, urgent: t.data?.priority === "urgent", created_at: t.created_at })) : null,
    followups, webOrders: webOrders ? webOrders.map((o) => ({ value_paise: Number(o.value_paise) || 0, created_at: o.created_at })) : null, bookings,
    google: g ? { status: g.status, rating: g.rating === null ? null : Number(g.rating), reviews: Number(g.review_count) || 0, unanswered: fresh && rep && Number.isFinite(rep.of) && Number.isFinite(rep.answered) ? Math.max(0, Number(rep.of) - Number(rep.answered)) : null } : null,
    posts, accounts: fb === null && google === undefined ? null : { any: active.length > 0 || !!g, reconnect: active.some((a) => a.status !== "ok") },
    work, days: (days ?? []).map((d) => ({ day: d.day, sale: Number(d.books?.sale) || 0, orders: Number(d.books?.orders) || 0, profit: Number(d.books?.profit) || 0, leads: Number(d.books?.leads) || 0 })),
    advice: live ? live.proposals.filter((p) => p.status === "pending").length : 0, untouched: Number(L?.untouched) || 0, oldOwed: Number(M?.oldOwed) || 0, oldBills: Number(M?.oldBills) || 0,
    goalsBehind: live ? live.goals.filter((x) => x.kind !== "other" && !x.done_at && x.pace.behind && !x.pace.over && !x.pace.reached).map((x) => ({ title: x.title, perDay: goalFigure(x.kind, x.pace.perDay), daysLeft: x.pace.daysLeft })) : [],
    fileMust: more.fileMust ?? null, papersLate: more.papersLate ?? 0,
  };
}
export async function eyesFor(ownerId: string, more?: Parameters<typeof eyesRaw>[1]): Promise<Eyes> { return eyesOf(await eyesRaw(ownerId, more)); }
/** For the AI that answers the owner's questions. {} when it cannot be read. */
export async function eyesFacts(ownerId: string): Promise<Record<string, unknown>> { try { return eyesFactsOf(await eyesFor(ownerId)); } catch { return {}; } }
