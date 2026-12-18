// Super Admin → Websites (owner, 2 Nov 2026: "auto after 24 hr live, sath me admin me live ka option; 24 hr se pehle live karna ho to
// Live dabao; pause karni ho to admin se pause"). The waiting time itself is lib/site-ready.ts + the hourly /api/cron/site-live.
//   GET  ?filter=waiting|paused|live|all → websites still waiting, paused, or made live in the last 7 days (scope applied)
//   GET  ?view=previews → the free website previews (Part 5, lib/site-preview.ts), same franchise scope, read-only
//   POST { id, action: "live" | "pause" | "resume" }
//   POST { id: <user id>, action: "paylink", plan } → a package payment link for a preview (payments.request right)
// "live" shows the website (and a first Premium design) to visitors now and sends the "your website is live" message; "pause" holds the
// website for visitors (the card shows) and stops the clock; "resume" lets it show again (its due time, if past, shows at once).
import { NextResponse } from "next/server";
import { requireAdmin, audit, userInScope } from "@/lib/admin-v2";
import { svc } from "@/lib/service";
import { tellSiteLive } from "@/lib/site-live-server";
import { PREVIEW_COLS, type PreviewRow } from "@/lib/site-preview-db";
import { previewPayUrl, previewUrl } from "@/lib/site-preview-server";
import { daysLeft, previewStatus } from "@/lib/site-preview";
import { createRequest } from "@/lib/payments-server";
import { payLink } from "@/lib/payments";
import { SITE_PKG, isSitePkg, pkgNote } from "@/lib/site-order";
import { sellerOfUser } from "@/lib/sales-team-server";

type Row = { id: string; owner_id: string; username: string; name: string | null; created_at: string; site_paused?: boolean; ready: string | null; adv: string | null; told: string | null; enabled: string | null; company: string | null };
const COLS = "id,owner_id,username,name,created_at,ready:data->site->>readyAt,adv:data->site->>advancedReadyAt,told:data->site->>liveToldAt,enabled:data->site->>enabled,company:data->>company";

type PvRow = PreviewRow & { company: string | null; pname: string | null };

/** Free website previews (Part 5, lib/site-preview.ts) — read-only for following up: who, mobile, plan, made, days left, reminders, paid. */
async function previews(g: { me: { franchiseId: string | null; franchiseIds: string[] | null } }) {
  const scope = g.me.franchiseId ? (!g.me.franchiseIds?.length ? [] : ((await svc<{ id: string }[]>(`profiles?franchise_id=in.(${g.me.franchiseIds.join(",")})&select=id&limit=5000`)).data ?? []).map((p) => p.id)) : null;
  if (scope && !scope.length) return NextResponse.json({ previewsReady: true, previews: [] });
  const chunks = scope ? Array.from({ length: Math.ceil(scope.length / 150) }, (_, i) => `&user_id=in.(${scope.slice(i * 150, i * 150 + 150).join(",")})`) : [""];
  let rows: PvRow[] = [];
  for (const own of chunks) {
    const r = await svc<PvRow[]>(`site_previews?select=${PREVIEW_COLS},company:data->card->>company,pname:data->card->>name${own}&order=created_at.desc&limit=300`);
    // Before migration 0117 the table is not there: the tab says so.
    if (!r.ok) return NextResponse.json({ previewsReady: false, previews: [] });
    rows = rows.concat(r.data ?? []);
  }
  const ids = [...new Set(rows.map((x) => x.user_id))];
  const names = ids.length ? ((await svc<{ id: string; full_name: string | null }[]>(`profiles?id=in.(${ids.join(",")})&select=id,full_name`)).data ?? []) : [];
  const byId = new Map(names.map((n) => [n.id, n.full_name ?? ""]));
  return NextResponse.json({
    previewsReady: true,
    previews: rows.map((x) => {
      const status = previewStatus({ ...x, has_data: !!x.built_at });
      return {
        userId: x.user_id, owner: byId.get(x.user_id) ?? "", business: x.company || x.pname || "", mobile: x.mobile || x.biz_phone, plan: x.plan,
        createdAt: x.created_at, madeAt: x.built_at, until: x.until, daysLeft: daysLeft(x.until), status, reminders: x.reminders, paidAt: x.paid_at,
        link: previewUrl(x.token), payLink: previewPayUrl(x.token),
      };
    }),
  });
}

export async function GET(request: Request) {
  const g = await requireAdmin(request, "users.view"); if (!g.ok) return g.res;
  if (new URL(request.url).searchParams.get("view") === "previews") return previews(g);
  const week = new Date(Date.now() - 7 * 86400e3).toISOString();
  const base = `or=(data->site->>readyAt.not.is.null,data->site->>advancedReadyAt.not.is.null,data->site->>liveToldAt.gte.${week}`;
  // A franchise login: its own users' cards are asked for directly (filtering a capped list afterwards could miss them).
  const scope = g.me.franchiseId ? (!g.me.franchiseIds?.length ? [] : ((await svc<{ id: string }[]>(`profiles?franchise_id=in.(${g.me.franchiseIds.join(",")})&select=id&limit=5000`)).data ?? []).map((p) => p.id)) : null;
  if (scope && !scope.length) return NextResponse.json({ pauseReady: true, websites: [] });
  const chunks = scope ? Array.from({ length: Math.ceil(scope.length / 150) }, (_, i) => `&owner_id=in.(${scope.slice(i * 150, i * 150 + 150).join(",")})`) : [""];
  // With migration 0085 the paused ones are listed too; without it the column does not exist and the list is read without it.
  let pauseReady = true;
  let rows: Row[] = [];
  for (const own of chunks) {
    let r = await svc<Row[]>(`cards?select=${COLS},site_paused&${base},site_paused.is.true)${own}&order=created_at.desc&limit=300`);
    if (!r.ok) { pauseReady = false; r = await svc<Row[]>(`cards?select=${COLS}&${base})${own}&order=created_at.desc&limit=300`); }
    rows = rows.concat(r.data ?? []);
  }
  const owners = [...new Set(rows.map((x) => x.owner_id))];
  const names = owners.length ? ((await svc<{ id: string; full_name: string | null }[]>(`profiles?id=in.(${owners.join(",")})&select=id,full_name`)).data ?? []) : [];
  const byId = new Map(names.map((n) => [n.id, n]));
  const now = new Date().toISOString();
  return NextResponse.json({
    pauseReady,
    websites: rows.map((x) => {
      const paused = x.site_paused === true;
      const waiting = !paused && ((!!x.ready && x.ready > now) || (!!x.adv && x.adv > now));
      return {
        id: x.id, username: x.username, business: x.company || x.name || x.username, owner: byId.get(x.owner_id)?.full_name ?? "", ownerId: x.owner_id,
        readyAt: x.ready, advancedReadyAt: x.adv, liveAt: x.told, premium: !!x.adv,
        status: paused ? "paused" : waiting ? "waiting" : "live",
      };
    }),
  });
}

export async function POST(request: Request) {
  const b = (await request.json().catch(() => ({}))) as { id?: string; action?: string; plan?: string };
  // A preview's payment link (Part 5): the package at its list price, made by Shubhora / the franchise (created_role admin / franchise),
  // so a sales executive can collect it on the customer's phone; settleRequest applies it like the owner's own order and the preview
  // goes live. The member who signed the user up is kept as the seller (incentive).
  if (b.action === "paylink") {
    const g = await requireAdmin(request, "payments.request"); if (!g.ok) return g.res;
    const uid = String(b.id ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(uid)) return NextResponse.json({ error: "Pick the preview." }, { status: 400 });
    if (!isSitePkg(b.plan)) return NextResponse.json({ error: "Standard or Premium." }, { status: 400 });
    if (!(await userInScope(g.me, uid))) return NextResponse.json({ error: "That user is not in your franchise." }, { status: 403 });
    const made = await createRequest({ ownerId: uid, createdBy: g.me.id || null, createdRole: g.me.franchise ? "franchise" : "admin", kind: "custom", amountPaise: SITE_PKG[b.plan].amount, title: SITE_PKG[b.plan].title, note: pkgNote(b.plan), expiresInDays: 14 });
    if (!made.ok) return NextResponse.json({ error: made.error }, { status: 400 });
    const seller = await sellerOfUser(uid).catch(() => null);
    if (seller) await svc(`payment_requests?id=eq.${made.request.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ seller_id: seller }) }).catch(() => undefined);
    await audit(g.me, "payment.request", { type: "user", id: uid, label: `preview ${b.plan} ${made.request.amount_paise}`, after: { code: made.request.code, kind: "custom", note: pkgNote(b.plan), amount_paise: made.request.amount_paise } }, request);
    return NextResponse.json({ ok: true, link: payLink(made.request.code) });
  }
  const g = await requireAdmin(request, "users.edit", { sensitive: false }); if (!g.ok) return g.res;
  const id = String(b.id ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Pick the website." }, { status: 400 });
  if (!["live", "pause", "resume"].includes(String(b.action))) return NextResponse.json({ error: "Live, Pause or Resume." }, { status: 400 });
  const cur = (await svc<{ id: string; owner_id: string; username: string; data: Record<string, unknown> & { site?: Record<string, unknown>; customDomain?: string } }[]>(`cards?id=eq.${id}&select=id,owner_id,username,data&limit=1`)).data?.[0];
  if (!cur) return NextResponse.json({ error: "Website not found." }, { status: 404 });
  if (!(await userInScope(g.me, cur.owner_id))) return NextResponse.json({ error: "That user is not in your franchise." }, { status: 403 });
  const patch = (body: Record<string, unknown>) => svc(`cards?id=eq.${id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(body) });

  if (b.action === "pause" || b.action === "resume") {
    const w = await patch({ site_paused: b.action === "pause" });
    if (!w.ok) return NextResponse.json({ error: /site_paused/.test(w.text) ? "Run migration 0085 in Supabase first (Pause needs it)." : "Could not save. Please try again." }, { status: 502 });
    await audit(g.me, b.action === "pause" ? "website.pause" : "website.resume", { type: "card", id, label: cur.username }, request);
    return NextResponse.json({ ok: true, status: b.action === "pause" ? "paused" : "resumed" });
  }

  // Live now: the waiting fields go, the website (and a first Premium design) shows at once, the owner is told once.
  const site = { ...(cur.data?.site ?? {}) };
  const hadSite = !!site.readyAt, hadAdv = !!site.advancedReadyAt;
  delete site.readyAt; delete site.advancedReadyAt;
  const now = new Date().toISOString();
  const data = { ...cur.data, site: { ...site, liveToldAt: now } };
  let w = await patch({ data, site_paused: false });
  if (!w.ok && /site_paused/.test(w.text)) w = await patch({ data });
  if (!w.ok) return NextResponse.json({ error: "Could not save. Please try again." }, { status: 502 });
  const told = await tellSiteLive({ id, owner_id: cur.owner_id, username: cur.username, data: { customDomain: cur.data?.customDomain } }, hadAdv && !hadSite).catch(() => false);
  await audit(g.me, "website.live", { type: "card", id, label: cur.username, note: told ? "owner told" : "message not sent" }, request);
  return NextResponse.json({ ok: true, status: "live", told });
}
