// Super Admin → Website quality (Phase 3 of docs/website-engine-roadmap.md): every website that is on, with the quality gate's last
// score (site.quality, src/lib/site-quality-gate.ts), worst first, and what pulled it down.
//   GET               → { gate, websites: [{ id, username, business, owner, ownerId, status, premium, quality }] } (scope applied)
//   POST { id }       → checks that website now (about a minute: home and three pages, phone and computer) and keeps the score
import { NextResponse } from "next/server";
import { requireAdmin, audit, userInScope } from "@/lib/admin-v2";
import { svc } from "@/lib/service";
import { browserAvailable } from "@/lib/render-page";
import { readQuality, worstFirst } from "@/lib/site-quality-gate";
import { runQualityGate } from "@/lib/site-quality-gate-server";

// A check opens up to eight pages one after another in the shared browser.
export const maxDuration = 285;

type Row = { id: string; owner_id: string; username: string; name: string | null; company: string | null; quality: unknown; ready: string | null; adv: string | null; paused?: boolean };
const COLS = "id,owner_id,username,name,company:data->>company,quality:data->site->quality,ready:data->site->>readyAt,adv:data->site->advanced->>archetype";

export async function GET(request: Request) {
  const g = await requireAdmin(request, "users.view"); if (!g.ok) return g.res;
  // A franchise login sees its own users' websites only (asked for directly, as Websites does).
  const scope = g.me.franchiseId ? (!g.me.franchiseIds?.length ? [] : ((await svc<{ id: string }[]>(`profiles?franchise_id=in.(${g.me.franchiseIds.join(",")})&select=id&limit=5000`)).data ?? []).map((p) => p.id)) : null;
  if (scope && !scope.length) return NextResponse.json({ gate: browserAvailable(), websites: [] });
  const chunks = scope ? Array.from({ length: Math.ceil(scope.length / 150) }, (_, i) => `&owner_id=in.(${scope.slice(i * 150, i * 150 + 150).join(",")})`) : [""];
  let rows: Row[] = [];
  for (const own of chunks) {
    const r = await svc<Row[]>(`cards?select=${COLS}&data->site->>enabled=eq.true${own}&order=created_at.desc&limit=1000`);
    if (!r.ok) return NextResponse.json({ error: "Could not read the websites." }, { status: 500 });
    rows = rows.concat(r.data ?? []);
  }
  const owners = [...new Set(rows.map((x) => x.owner_id))];
  const names: { id: string; full_name: string | null }[] = [];
  for (let i = 0; i < owners.length; i += 150) names.push(...(((await svc<typeof names>(`profiles?id=in.(${owners.slice(i, i + 150).join(",")})&select=id,full_name`)).data) ?? []));
  const byId = new Map(names.map((n) => [n.id, n.full_name]));
  const now = new Date().toISOString();
  const websites = worstFirst(rows.map((x) => ({
    id: x.id, username: x.username, business: x.company || x.name || x.username, owner: byId.get(x.owner_id) ?? "", ownerId: x.owner_id,
    status: x.ready && x.ready > now ? "waiting" as const : "live" as const, premium: !!x.adv,
    quality: readQuality(x.quality),
  })));
  return NextResponse.json({ gate: browserAvailable(), websites });
}

export async function POST(request: Request) {
  const g = await requireAdmin(request, "users.edit", { sensitive: false }); if (!g.ok) return g.res;
  const b = (await request.json().catch(() => ({}))) as { id?: string };
  const id = String(b.id ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Pick the website." }, { status: 400 });
  if (!browserAvailable()) return NextResponse.json({ error: "This server has no browser to check with (CHROME_PATH)." }, { status: 503 });
  const cur = (await svc<{ id: string; owner_id: string; username: string }[]>(`cards?id=eq.${id}&select=id,owner_id,username&limit=1`)).data?.[0];
  if (!cur) return NextResponse.json({ error: "Website not found." }, { status: 404 });
  if (!(await userInScope(g.me, cur.owner_id))) return NextResponse.json({ error: "That user is not in your franchise." }, { status: 403 });
  const q = await runQualityGate(id);
  if (!q) return NextResponse.json({ error: "The website could not be checked (is it on?). Try again in a minute." }, { status: 502 });
  await audit(g.me, "website.quality_check", { type: "card", id, label: `${cur.username}: ${q.score}` }, request);
  return NextResponse.json({ quality: q });
}
