// The daily website alert (round 6 of docs/website-framework.md — owner: "speed aur error alerts"). Once a day from cron:
//   curl -H "x-cron-key: $CRON_KEY" http://127.0.0.1:3001/api/cron/site-alerts
// For every live website: is anything WRONG? (src/lib/owner-numbers.ts siteAlerts) — the quality gate's last score (site.quality,
// src/lib/site-quality-gate*.ts) is under 75, or the public address (and the owner's own domain) answered an error. Only then the
// card's OWNER — nobody else — hears it on WhatsApp (notify type "site_alert", which also respects the Super Admin switches and never
// messages a test "(ignore)" account). A fine website sends nothing. The same alert is sent once (quality: once per check; an error:
// once per India day).
//
// OFF unless the server has SITE_ALERTS=1. If most websites fail at once the trouble is the platform, not the owners: nobody is told
// about errors that run (the answer says so), the quality alerts still go.
import { NextResponse } from "next/server";
import { restAsService } from "@/lib/poster-server";
import { serviceConfigured } from "@/lib/admin-guard";
import { notify } from "@/lib/notify";
import { SITE_URL } from "@/lib/site-url";
import { siteAlerts } from "@/lib/owner-numbers";
import { watched } from "@/lib/job-runs";

type Row = { id: string; owner_id: string; username: string; site_paused?: boolean; quality: { score?: number; at?: string } | null; site_on: boolean | null; domain: string | null; language: string | null };

async function opens(url: string): Promise<{ url: string; ok: boolean | null; status?: number }> {
  try {
    const r = await fetch(url, { method: "GET", redirect: "follow", cache: "no-store", signal: AbortSignal.timeout(15_000), headers: { "User-Agent": "Mozilla/5.0 (compatible; ShubhoraCheck/1.0)" } });
    return { url, ok: r.status < 400, status: r.status };
  } catch { return { url, ok: false }; }
}

export const GET = watched("site-alerts", async function GET(request: Request) {
  if (!process.env.CRON_KEY || request.headers.get("x-cron-key") !== process.env.CRON_KEY) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (process.env.SITE_ALERTS !== "1") return NextResponse.json({ ok: true, skipped: "SITE_ALERTS off" });
  if (!serviceConfigured()) return NextResponse.json({ error: "service key missing" }, { status: 503 });

  const cols = "id,owner_id,username,quality:data->site->quality,site_on:data->site->enabled,domain:data->>customDomain,language:data->>language";
  // site_paused (0085) may not exist on an older database: read without it then.
  let r = await restAsService<Row[]>(`cards?active=eq.true&select=${cols},site_paused&order=created_at.asc&limit=2000`);
  if (!r.ok) r = await restAsService<Row[]>(`cards?active=eq.true&select=${cols}&order=created_at.asc&limit=2000`);
  if (!r.ok || !Array.isArray(r.data)) return NextResponse.json({ error: "could not read cards" }, { status: 502 });
  const sites = r.data.filter((c) => c.site_on === true && c.site_paused !== true && /^[0-9a-f-]{36}$/i.test(c.owner_id));

  // Every public address, a few at a time.
  const checks = new Map<string, Awaited<ReturnType<typeof opens>>[]>();
  for (let i = 0; i < sites.length; i += 4) {
    await Promise.all(sites.slice(i, i + 4).map(async (c) => {
      const urls = [`${SITE_URL}/c/${encodeURIComponent(c.username)}`];
      const own = (c.domain ?? "").trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
      if (own && /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(own)) urls.push(`https://${own}`);
      checks.set(c.id, await Promise.all(urls.map(opens)));
    }));
  }
  const failing = [...checks.values()].filter((l) => l.some((o) => o.ok === false)).length;
  const platformDown = sites.length >= 4 && failing > sites.length / 2;

  let told = 0, fine = 0, failed = 0;
  for (const c of sites) {
    const alerts = siteAlerts({ quality: c.quality, opens: platformDown ? [] : checks.get(c.id) ?? [] });
    if (!alerts.length) { fine++; continue; }
    const hindi = c.language !== "en";
    const title = hindi ? "⚠️ आपकी website में दिक्कत" : "⚠️ Something is wrong with your website";
    // One message per alert, so each keeps its own once-only key (a low score is not repeated on the day the site also errs).
    // Only the card's owner: notify() looks up THIS user's own number.
    for (const a of alerts) {
      const line = hindi ? a.hi : a.en;
      const res = await notify(c.owner_id, "site_alert", { title, body: line, path: "/poster/website/edit", ref: `${c.id}:${a.ref}`, whatsappText: `*${title}*\n\n${line}\n\n${SITE_URL}/poster/website/edit\n\n— Shubhora`, channels: ["whatsapp"] });
      if (res.whatsapp?.ok) told++; else failed++;
    }
  }
  return NextResponse.json({ ok: true, sites: sites.length, fine, told, notSent: failed, platformDown, failing });
});
