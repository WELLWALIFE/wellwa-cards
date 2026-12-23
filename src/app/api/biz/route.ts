// "More tools" (lib/biz.ts) — the owner's records of one tool (bearer):
//   GET    ?kind=&parent=       → { records, counts (answers per record), username }
//   POST   { kind, record, parent? }  → { record }
//   PATCH  { id, record } or { id, status } → { record }
//   DELETE ?id=                 → { ok }   (its answers go with it)
// Works on a running plan, like Bills & accounts. Everything through the service role with the owner's id in every query.
import { NextResponse } from "next/server";
import { restAsService, userFromRequest } from "@/lib/poster-server";
import { shopOpen } from "@/lib/mobile-server";
import { BIZ, cleanRecord, type BizRecord } from "@/lib/biz";

const COLS = "id,owner_id,kind,parent_id,title,person,phone,amount_paise,day,status,data,created_at,updated_at";
const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);
const notReady = (text: string) => /relation|does not exist|schema cache/i.test(text);

async function gate(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return { res: NextResponse.json({ error: "Please log in." }, { status: 401 }) };
  if (!(await shopOpen(me.id))) return { res: NextResponse.json({ error: "These tools work with a running plan (Standard or Premium). See More → Plan.", code: "plan_needed" }, { status: 403 }) };
  return { me };
}

export async function GET(request: Request) {
  const g = await gate(request); if (!g.me) return g.res;
  const sp = new URL(request.url).searchParams;
  const app = BIZ[sp.get("kind") ?? ""]; const parent = sp.get("parent");
  if (!app) return NextResponse.json({ error: "Unknown tool." }, { status: 400 });
  const o = g.me.id;
  const r = await restAsService<BizRecord[]>(`biz_records?owner_id=eq.${o}&kind=eq.${app.kind}${isId(parent) ? `&parent_id=eq.${parent}` : ""}&select=${COLS}&order=created_at.desc&limit=500`);
  if (!r.ok) return NextResponse.json(notReady(r.text) ? { records: [], counts: {}, username: "", ready: false } : { error: "Could not load." }, { status: notReady(r.text) ? 200 : 500 });
  const counts: Record<string, number> = {};
  if (app.child && !parent) {
    const kids = (await restAsService<{ parent_id: string | null }[]>(`biz_records?owner_id=eq.${o}&kind=eq.${app.child}&select=parent_id&limit=5000`)).data ?? [];
    for (const k of kids) if (k.parent_id) counts[k.parent_id] = (counts[k.parent_id] ?? 0) + 1;
  }
  const username = (await restAsService<{ username: string | null }[]>(`profiles?id=eq.${o}&select=username&limit=1`)).data?.[0]?.username ?? "";
  return NextResponse.json({ records: r.data ?? [], counts, username, ready: true });
}

export async function POST(request: Request) {
  const g = await gate(request); if (!g.me) return g.res;
  const b = (await request.json().catch(() => null)) as { kind?: string; record?: unknown; parent?: unknown } | null;
  const app = BIZ[b?.kind ?? ""];
  if (!app) return NextResponse.json({ error: "Unknown tool." }, { status: 400 });
  const c = cleanRecord(app, b?.record);
  if (!c.ok) return NextResponse.json({ error: c.error }, { status: 400 });
  const o = g.me.id;
  if (isId(b?.parent) && !(await restAsService<{ id: string }[]>(`biz_records?id=eq.${b.parent}&owner_id=eq.${o}&select=id&limit=1`)).data?.[0]) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const r = await restAsService<BizRecord[]>(`biz_records?select=${COLS}`, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...c.rec, owner_id: o, kind: app.kind, parent_id: isId(b?.parent) ? b.parent : null }) });
  if (!r.ok || !r.data?.[0]) return NextResponse.json({ error: notReady(r.text) ? "This tool is being set up. Please try again in a little while." : "Could not save. Please try again." }, { status: 500 });
  return NextResponse.json({ record: r.data[0] });
}

export async function PATCH(request: Request) {
  const g = await gate(request); if (!g.me) return g.res;
  const b = (await request.json().catch(() => null)) as { id?: unknown; record?: unknown; status?: unknown } | null;
  if (!isId(b?.id)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const o = g.me.id;
  const old = (await restAsService<BizRecord[]>(`biz_records?id=eq.${b.id}&owner_id=eq.${o}&select=${COLS}&limit=1`)).data?.[0];
  const app = old ? BIZ[old.kind] : undefined;
  if (!old || !app) return NextResponse.json({ error: "Not found." }, { status: 404 });
  let patch: Record<string, unknown>;
  if (b.record) { const c = cleanRecord(app, b.record); if (!c.ok) return NextResponse.json({ error: c.error }, { status: 400 }); patch = c.rec; }
  else if (app.statuses.some((s) => s[0] === b.status)) patch = { status: b.status };
  else return NextResponse.json({ error: "Nothing to save." }, { status: 400 });
  const r = await restAsService<BizRecord[]>(`biz_records?id=eq.${old.id}&owner_id=eq.${o}&select=${COLS}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...patch, updated_at: new Date().toISOString() }) });
  if (!r.ok || !r.data?.[0]) return NextResponse.json({ error: "Could not save. Please try again." }, { status: 500 });
  return NextResponse.json({ record: r.data[0] });
}

export async function DELETE(request: Request) {
  const g = await gate(request); if (!g.me) return g.res;
  const id = new URL(request.url).searchParams.get("id");
  if (!isId(id)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const r = await restAsService(`biz_records?id=eq.${id}&owner_id=eq.${g.me.id}`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
  return r.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Could not remove. Please try again." }, { status: 500 });
}
