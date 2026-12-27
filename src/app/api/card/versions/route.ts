// The card's earlier versions (supabase/migrations/0102_card_versions.sql), for the website editor's "Earlier versions" sheet
// (round 1 of docs/website-framework.md, owner 29 Nov 2026: "edit ke option perfect kaam karein").
//
// GET  (bearer) ?cardId= → { versions: [{ id, savedAt, pages, items, design, headline }] } newest first, or { missing: true }
//                          before the migration has run.
// POST (bearer) { cardId?, restore: <version id> } → the card takes that version's data back. The state it replaces becomes a
//                          version itself (the trigger), so a restore can be undone. Server-owned fields stay as they are now
//                          (src/lib/card-versions.ts restoreData). Demo accounts are view-only.
import { NextResponse } from "next/server";
import { rateLimited } from "@/lib/api-security";
import { restAsService, userFromRequest } from "@/lib/poster-server";
import { myCard } from "@/lib/site-server";
import { isDemoAccount } from "@/lib/site-ready-server";
import { describeChanges, restoreData, versionSummary } from "@/lib/card-versions";
import { patchBusinessMeta } from "@/lib/card-inputs";
import type { Card } from "@/lib/types";

type Row = { id: number; saved_at: string; data: Card };

export async function GET(req: Request) {
  const user = await userFromRequest(req);
  if (!user) return NextResponse.json({ error: "sign in required" }, { status: 401 });
  const cardId = new URL(req.url).searchParams.get("cardId") ?? undefined;
  const card = await myCard(user.id, cardId);
  if (!card) return NextResponse.json({ versions: [] });
  const r = await restAsService<Row[]>(`card_versions?card_id=eq.${card.id}&order=saved_at.desc&limit=40&select=id,saved_at,data`);
  if (!r.ok) return NextResponse.json({ versions: [], missing: r.status === 404 || /card_versions/.test(r.text) });
  // Each version says what came after it: compared with the next newer state (the next version, or the card as it is now).
  const rows = r.data ?? [];
  return NextResponse.json({ versions: rows.map((v, i) => ({ id: v.id, savedAt: v.saved_at, ...versionSummary(v.data), changes: describeChanges(v.data, i === 0 ? (card.data as Card) : rows[i - 1].data) })) });
}

export async function POST(req: Request) {
  const user = await userFromRequest(req);
  if (!user) return NextResponse.json({ error: "sign in required" }, { status: 401 });
  if (rateLimited(`card-versions:${user.id}`, 20, 60 * 60_000)) return NextResponse.json({ error: "Too many restores — try again in a while." }, { status: 429 });
  const b = (await req.json().catch(() => ({}))) as { cardId?: string; restore?: unknown };
  const id = Number(b.restore);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: "which version?" }, { status: 400 });
  const card = await myCard(user.id, b.cardId);
  if (!card) return NextResponse.json({ error: "card not found" }, { status: 404 });
  if (await isDemoAccount(user.id)) return NextResponse.json({ error: "This is a view-only demo account." }, { status: 403 });
  const v = await restAsService<Row[]>(`card_versions?id=eq.${id}&card_id=eq.${card.id}&select=id,saved_at,data`);
  const row = v.data?.[0];
  if (!row) return NextResponse.json({ error: "version not found" }, { status: 404 });
  const data = restoreData(card.data, row.data);
  // The columns publishCard keeps beside `data` follow the restored card (the link and `active` stay as they are).
  const cols = {
    name: data.name ?? "", job_title: data.jobTitle ?? "", company: data.company ?? "", tagline: data.tagline ?? "",
    about: data.about ?? "", theme_color: data.themeColor ?? "#0d8f86", avatar_url: data.avatarUrl ?? null, cover_url: data.coverUrl ?? null,
  };
  const w = await restAsService(`cards?id=eq.${card.id}&owner_id=eq.${user.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ ...cols, data }) });
  if (!w.ok) return NextResponse.json({ error: "Could not restore — try again." }, { status: 502 });
  // The set-up form keeps its own copy of "About your business": left as it was, the next Save there put the taken-back words on the
  // website again (final test, 27 Dec 2026).
  const about = String(data.about ?? "").trim();
  if (about && about !== String((card.data as Card).about ?? "").trim()) await patchBusinessMeta(user.id, { about });
  return NextResponse.json({ ok: true, restoredFrom: row.saved_at });
}
