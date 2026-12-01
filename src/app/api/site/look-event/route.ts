// Phase 7 round 2 (docs/kit-grows.md) — usage teaches the kit: the on-page editor reports what the owner did with a look.
// POST (bearer) { cardId?, events: [{ kind: "kept" | "undone" | "replaced", section, variant }] } → { ok: true, stored, ready? }
//   * section = a section key ("services"), "hero", or a Showroom part ("showroom.header"); variant = the look's id. Anything the kit
//     does not have (lib/look-events.ts knownLook) is dropped; at most 24 events an ask.
//   * the trade group and the design mark are worked out HERE from the owner's own card — never taken from the request.
//   * written to kit_look_events (migration 0103) with the service role. No table yet → { ok: true, stored: 0, ready: false }.
// Recording changes nothing an owner or a visitor sees, so it has no switch; it only ever answers 200 (or 401 / 403 / 429), and the
// editor does not wait for it (lib/use-look-events.ts: fire-and-forget, keepalive).
import { NextResponse } from "next/server";
import { rateLimited, sameOrigin } from "@/lib/api-security";
import { userFromRequest } from "@/lib/poster-server";
import { myCard } from "@/lib/site-server";
import { svc } from "@/lib/service";
import { cleanLookEvent } from "@/lib/kit-usage";
import { kitTableMissing } from "@/lib/kit-usage-server";
import { designMark, knownLook, looksOf } from "@/lib/look-events";
import { groupOfCard } from "@/lib/site-advanced-archetypes";
import type { Card } from "@/lib/types";

const MAX = 24;

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const user = await userFromRequest(req);
  if (!user) return NextResponse.json({ error: "sign in required" }, { status: 401 });
  // An editor sends one ask per Save or Undo: 60 in ten minutes is far above a real visit.
  if (rateLimited(`look-event:${user.id}`, 60, 10 * 60_000)) return NextResponse.json({ error: "too many" }, { status: 429 });
  try {
    const b = (await req.json().catch(() => ({}))) as { cardId?: unknown; events?: unknown };
    const raw = Array.isArray(b.events) ? b.events.slice(0, MAX) : [];
    const seen = new Set<string>();
    const events = raw.map(cleanLookEvent).filter((e): e is NonNullable<typeof e> => {
      if (!e || !knownLook(e.section, e.variant)) return false;
      const k = `${e.kind}:${e.section}:${e.variant}`;
      if (seen.has(k)) return false;
      seen.add(k); return true;
    });
    if (!events.length) return NextResponse.json({ ok: true, stored: 0 });
    const row = await myCard(user.id, typeof b.cardId === "string" ? b.cardId.slice(0, 60) : undefined);
    if (!row) return NextResponse.json({ ok: true, stored: 0 });
    const card = row.data as Card;
    // Only a website that wears a design has looks to learn from.
    const worn = looksOf(card.site);
    if (!worn) return NextResponse.json({ ok: true, stored: 0 });
    const trade_group = groupOfCard(card) || "general", design = designMark(card.site?.advanced);
    // …and only the parts THIS design has (a Showroom has no "services" look, a library design no "showroom.header").
    const rows = events.filter((e) => Object.prototype.hasOwnProperty.call(worn.looks, e.section)).map((e) => ({ kind: e.kind, section: e.section, variant: e.variant, trade_group, design, card_id: row.id, owner_id: user.id }));
    if (!rows.length) return NextResponse.json({ ok: true, stored: 0 });
    const ins = await svc("kit_look_events", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify(rows) });
    if (!ins.ok) {
      if (kitTableMissing(ins)) return NextResponse.json({ ok: true, stored: 0, ready: false });
      console.log("[look-event] not stored:", ins.status);
      return NextResponse.json({ ok: true, stored: 0 });
    }
    return NextResponse.json({ ok: true, stored: rows.length });
  } catch (e) {
    console.log("[look-event] failed:", e instanceof Error ? e.message : e);
    return NextResponse.json({ ok: true, stored: 0 });
  }
}
