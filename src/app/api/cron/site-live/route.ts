// The website's waiting time (src/lib/site-ready.ts) — hourly from cron (deploy.sh writes /etc/cron.d/shubhora-site-live → scripts/site-live.sh):
//   curl -H "x-cron-key: $CRON_KEY" http://127.0.0.1:3001/api/cron/site-live
// A website (or a first Premium design) whose moment has come shows to visitors by itself — the public route reads the time, nothing has to
// flip. This job only tells the owner (push + WhatsApp, the link) and clears the field, so the message goes once. Nothing manual (owner, 31 Oct 2026);
// Super Admin → Websites can make one live at once or pause it (2 Nov 2026) — a paused one is skipped here.
import { NextResponse } from "next/server";
import { restAsService } from "@/lib/poster-server";
import { serviceConfigured } from "@/lib/admin-guard";
import { tellSiteLive } from "@/lib/site-live-server";
import { siteQa } from "@/lib/site-qa";
import { notify } from "@/lib/notify";
import { SITE_URL } from "@/lib/site-url";
import type { Card } from "@/lib/types";
import { watched } from "@/lib/job-runs";

type Site = { readyAt?: string; advancedReadyAt?: string; enabled?: boolean } & Record<string, unknown>;
type Row = { id: string; owner_id: string; username: string; site_paused?: boolean; data: { site?: Site; customDomain?: string } & Record<string, unknown> };

export const GET = watched("site-live", async function GET(request: Request) {
  if (!process.env.CRON_KEY || request.headers.get("x-cron-key") !== process.env.CRON_KEY) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!serviceConfigured()) return NextResponse.json({ error: "service key missing" }, { status: 503 });
  const now = new Date().toISOString();
  // ISO strings compare as text; a field that is absent never matches.
  // Paused ones (Super Admin → Websites; the cards.site_paused column, migration 0085) are left alone. Before 0085 the column does not
  // exist: the list is read without it.
  const due = `or=(data->site->>readyAt.lte.${now},data->site->>advancedReadyAt.lte.${now})&limit=500`;
  let r = await restAsService<Row[]>(`cards?select=id,owner_id,username,site_paused,data&site_paused=is.false&${due}`);
  if (!r.ok) r = await restAsService<Row[]>(`cards?select=id,owner_id,username,data&${due}`);
  if (!r.ok) return NextResponse.json({ error: "could not read cards" }, { status: 502 });
  let told = 0, cleared = 0, failed = 0;
  for (const c of r.data ?? []) {
    const site = c.data?.site ?? {};
    if (c.site_paused === true) continue;   // Super Admin paused it: held until Resume
    const dueSite = !!site.readyAt && site.readyAt <= now;
    const dueAdv = !!site.advancedReadyAt && site.advancedReadyAt <= now;
    if (!dueSite && !dueAdv) continue;
    const { readyAt: _r, advancedReadyAt: _a, ...rest } = site; void _r; void _a;
    const next = { ...c.data, site: { ...rest, ...(dueSite ? {} : { readyAt: site.readyAt }), ...(dueAdv ? {} : { advancedReadyAt: site.advancedReadyAt }), liveToldAt: now } };
    const w = await restAsService(`cards?id=eq.${c.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ data: next }) });
    if (!w.ok) { failed++; continue; }
    cleared++;
    // The field is cleared first, so a message that fails is not repeated every hour; the website is live either way.
    if (await tellSiteLive(c, dueAdv && !dueSite)) told++;
  }
  const qa = await checkWaiting(now).catch(() => ({ checked: 0, flagged: 0 }));
  return NextResponse.json({ ok: true, due: (r.data ?? []).length, cleared, told, failed, qa });
});

/** Websites still in their waiting time: the quality check (src/lib/site-qa.ts), and Super Admin told once per website and waiting
 *  time what would embarrass it, while there is still time to fix it. Nothing is written to the card (the owner may be editing it). */
async function checkWaiting(now: string): Promise<{ checked: number; flagged: number }> {
  const waiting = `or=(data->site->>readyAt.gt.${now},data->site->>advancedReadyAt.gt.${now})&order=created_at.desc&limit=20`;
  const r = await restAsService<Row[]>(`cards?select=id,owner_id,username,data&${waiting}`);
  if (!r.ok || !r.data?.length) return { checked: 0, flagged: 0 };
  const admins = ((await restAsService<{ id: string }[]>("admin_users?role=eq.super_admin&active=is.true&franchise_id=is.null&select=id&limit=10")).data ?? []);
  let flagged = 0;
  for (const c of r.data) {
    const issues = await siteQa(c.data as unknown as Card).catch(() => []);
    if (!issues.length) continue;
    flagged++;
    const site = c.data?.site ?? {};
    const when = site.readyAt ?? site.advancedReadyAt ?? "";
    const lines = issues.map((q) => `• ${q.text}`).join("\n");
    await Promise.all(admins.map((a) => notify(a.id, "system_alert", {
      title: `Fix before it goes live: /c/${c.username}`, body: issues.map((q) => q.text).join(" · ").slice(0, 180),
      path: "/admin/websites", ref: `site-qa:${c.id}:${when}`,
      whatsappText: `*Website check — fix before it goes live* 🔎\n${SITE_URL}/c/${c.username}?view=site\n${lines}\n\nLive at: ${when ? new Date(when).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) : "—"}\nAdmin → Websites`,
    }).catch(() => undefined)));
  }
  return { checked: r.data.length, flagged };
}
