// Payment sound (migration 0152, lib/payment-note.ts): what came in today and the shop's switches.
//   GET  ?since=<iso>   → { today: {paise,count}, events (newest first; after `since` only, for the speaker's poll), shop: {push, only},
//                          owner, ready (false until the migration has run), now }
//   POST { push?: boolean }          → the owner's switch for the push to their phones (the owner only)
//   POST { only?: string | "" }      → the one phone that alone speaks ("" = every phone), from any login of the shop
//   POST { hand: { paise, payer, mode } } → a payment that is on no bill (money on the QR): written and spoken like the rest
import { NextResponse } from "next/server";
import { msCtx } from "@/lib/mobile-server";
import { changeCrm } from "@/lib/shop-settings";
import { istDay } from "@/lib/jewellery-server";
import { eventsOf, notePayment, shopSound, todayIn } from "@/lib/payment-note";
import { cleanShopSound } from "@/lib/payment-sound";
import { rateLimited } from "@/lib/api-security";

const MODES = new Set(["cash", "upi", "card", "bank", "cheque", "other"]);

export async function GET(request: Request) {
  const sp = new URL(request.url).searchParams;
  const c = await msCtx(request, sp.get("as"));
  if (!c.ok) return c.res;
  const o = c.scope.ownerId, day = istDay(), since = sp.get("since") ?? "";
  const from = new Date(`${day}T00:00:00+05:30`).toISOString();
  const [today, events, shop] = await Promise.all([
    todayIn(o, day),
    eventsOf(o, since && !Number.isNaN(Date.parse(since)) ? { since: new Date(since).toISOString(), limit: 50 } : { from, limit: 100 }),
    shopSound(o),
  ]);
  return NextResponse.json({ ready: events !== null, today: today ?? { paise: 0, count: 0 }, events: events ?? [], shop: shop ?? cleanShopSound(undefined), owner: c.access.owner, day, now: new Date().toISOString() });
}

export async function POST(request: Request) {
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return NextResponse.json({ error: "Bad request." }, { status: 400 });
  const c = await msCtx(request, typeof b.as === "string" ? b.as : null);
  if (!c.ok) return c.res;
  const o = c.scope.ownerId;
  if (b.hand && typeof b.hand === "object") {
    const h = b.hand as Record<string, unknown>, paise = Math.round(Number(h.paise) || 0), mode = typeof h.mode === "string" && MODES.has(h.mode) ? h.mode : "upi";
    if (!(paise > 0) || paise > 1e10) return NextResponse.json({ error: "Type the amount.", hi: "रक़म लिखें।" }, { status: 400 });
    if (rateLimited(`pay-hand:${c.scope.userId}`, 30, 60_000)) return NextResponse.json({ error: "Too many at once. Please wait a minute.", hi: "एक साथ बहुत। एक मिनट रुकें।" }, { status: 429 });
    const ref = typeof h.key === "string" && /^[A-Za-z0-9_-]{6,60}$/.test(h.key) ? `hand:${h.key}` : `hand:${crypto.randomUUID()}`;
    const state = await notePayment({ ownerId: o, source: "hand", paise, payer: typeof h.payer === "string" ? h.payer : "", ref, mode, href: "/poster/mobile/sound", byName: c.access.name, push: c.scope.userId !== o });
    if (state === "off") return NextResponse.json({ error: "This page is being switched on. Please try later.", hi: "यह page चालू किया जा रहा है। बाद में कोशिश करें।" }, { status: 409 });
    if (state === "failed") return NextResponse.json({ error: "Could not save. Please try again.", hi: "Save नहीं हुआ। दोबारा कोशिश करें।" }, { status: 502 });
    return NextResponse.json({ ok: true, state });
  }
  if (typeof b.push === "boolean" && !c.access.owner) return NextResponse.json({ error: "Only the owner changes the push." }, { status: 403 });
  if (typeof b.push !== "boolean" && typeof b.only !== "string") return NextResponse.json({ error: "Nothing to change." }, { status: 400 });
  const kept = await changeCrm(o, (crm) => {
    const now = cleanShopSound(crm.paySound), next = { push: typeof b.push === "boolean" ? b.push : now.push, only: typeof b.only === "string" ? b.only.slice(0, 40) : now.only };
    return next.push === now.push && next.only === now.only ? crm : { ...crm, paySound: next };
  });
  if (!kept) return NextResponse.json({ error: "Could not save. Please try again.", hi: "Save नहीं हुआ। दोबारा कोशिश करें।" }, { status: 502 });
  return NextResponse.json({ ok: true, shop: cleanShopSound(kept.paySound) });
}
