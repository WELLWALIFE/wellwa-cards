// The owner's numbers (/poster/numbers; round 6 of docs/website-framework.md): GET (bearer) ?period=today|7d|30d&card=<id> →
// visits per day, where they came from, which buttons were tapped, bookings and new leads — for the caller's OWN card only, from at
// most the last 31 days. 60 reads an hour.
//
// Grouped in the database by public.owner_numbers (supabase/migrations/0105_owner_numbers.sql) when it is there; without it the rows
// are read in pages of 1000, at most 15 pages (newest first), and the totals and days are then counted exactly with count queries,
// so a busy site never pulls more than 15,000 rows into memory and the page says the split is from the latest visits only.
import { NextResponse } from "next/server";
import { rateLimited, sameOrigin } from "@/lib/api-security";
import { userFromRequest, restAsService } from "@/lib/poster-server";
import { SUPA_URL, serviceConfigured, serviceHeaders } from "@/lib/admin-guard";
import { aggregate, isPeriod, periodDays, type EventRow } from "@/lib/owner-numbers";

const PAGE = 1000, MAX_PAGES = 15;

/** An exact count, or null when the table cannot be read (not set up, or an error) — the page then leaves that number out. */
async function count(path: string): Promise<number | null> {
  try {
    const r = await fetch(`${SUPA_URL}/rest/v1/${path}&select=id&limit=1`, { headers: { ...serviceHeaders(), Prefer: "count=exact" }, cache: "no-store", signal: AbortSignal.timeout(15_000) });
    if (!r.ok) return null;
    const n = Number((r.headers.get("content-range") ?? "").split("/")[1]);
    return Number.isFinite(n) ? n : null;
  } catch { return null; }
}

/** A few at a time, so a 30-day month is not 30 requests at once. */
async function inBatches<T, R>(items: T[], size: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += size) out.push(...(await Promise.all(items.slice(i, i + size).map(fn))));
  return out;
}

type CardLite = { id: string; username: string; views: number | null; company: string | null; name: string | null };

export async function GET(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const user = await userFromRequest(req);
  if (!user) return NextResponse.json({ error: "sign in required" }, { status: 401 });
  if (rateLimited(`owner-numbers:${user.id}`, 60, 60 * 60_000)) return NextResponse.json({ error: "Too many refreshes. Please try in a while." }, { status: 429 });
  if (!serviceConfigured()) return NextResponse.json({ error: "not available" }, { status: 503 });

  const q = new URL(req.url).searchParams;
  const period = isPeriod(q.get("period")) ? q.get("period") as "today" | "7d" | "30d" : "7d";
  const cardsRes = await restAsService<CardLite[]>(`cards?owner_id=eq.${user.id}&select=id,username,views,company,name&order=created_at.desc&limit=20`);
  const cards = Array.isArray(cardsRes.data) ? cardsRes.data : [];
  if (!cardsRes.ok) return NextResponse.json({ error: "could not read your card" }, { status: 502 });
  if (!cards.length) return NextResponse.json({ period, cards: [], card: null });
  const card = cards.find((c) => c.id === q.get("card")) ?? cards[0];

  const { since, days } = periodDays(period);
  const u = encodeURIComponent(card.username);
  const ev = `card_events?username=eq.${u}&created_at=gte.${since}`;

  // 1. Grouped in the database (0105), else 2. the rows in pages.
  let rows: EventRow[] = [];
  let sampled = false, grouped = false;
  const rpc = await restAsService<EventRow[]>("rpc/owner_numbers", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ p_usernames: [card.username], p_since: since }) }).catch(() => null);
  if (rpc?.ok && Array.isArray(rpc.data)) {
    rows = rpc.data; grouped = true;
    sampled = rows.length >= 20000;
  } else {
    for (let p = 0; p < MAX_PAGES; p++) {
      const r = await restAsService<EventRow[]>(`${ev}&kind=in.(view,click)&select=kind,target,src,utm_source,utm_medium,utm_campaign,referrer,created_at&order=created_at.desc&limit=${PAGE}&offset=${p * PAGE}`).catch(() => null);
      if (!r?.ok || !Array.isArray(r.data)) {
        if (p === 0) return NextResponse.json({ error: "could not read the visits" }, { status: 502 });
        break;
      }
      rows.push(...r.data);
      if (r.data.length < PAGE) break;
      if (p === MAX_PAGES - 1) sampled = true;
    }
  }
  const numbers = aggregate(rows, days);

  // A capped read: the totals and each day's counts are made exact with count queries; the split by source / button stays the latest rows'.
  if (sampled) {
    const [views, taps] = await Promise.all([count(`${ev}&kind=eq.view`), count(`${ev}&kind=eq.click`)]);
    if (views !== null) numbers.views = views;
    if (taps !== null) numbers.taps = taps;
    const ms = (d: string) => Date.parse(`${d}T00:00:00+05:30`);
    const per = await inBatches(days, 6, async (d) => {
      const from = new Date(ms(d)).toISOString(), to = new Date(ms(d) + 86400_000).toISOString();
      const base = `card_events?username=eq.${u}&created_at=gte.${from}&created_at=lt.${to}`;
      const [v, t] = await Promise.all([count(`${base}&kind=eq.view`), count(`${base}&kind=eq.click`)]);
      return { day: d, views: v ?? 0, taps: t ?? 0 };
    });
    numbers.perDay = per;
  }

  // Bookings made in the period (cancelled ones left out) and new leads — the owner's, across their cards. Null = not set up.
  const [bookings, leads] = await Promise.all([
    count(`bookings?owner_id=eq.${user.id}&created_at=gte.${since}&status=neq.cancelled`),
    count(`leads?owner_id=eq.${user.id}&created_at=gte.${since}`),
  ]);

  return NextResponse.json({
    period, since, days,
    card: { id: card.id, username: card.username, name: card.company || card.name || card.username, allTime: typeof card.views === "number" ? card.views : null },
    cards: cards.map((c) => ({ id: c.id, username: c.username, name: c.company || c.name || c.username })),
    numbers, bookings, leads, sampled, grouped,
  });
}
