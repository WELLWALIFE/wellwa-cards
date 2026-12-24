// The AI Manager's own WhatsApp number (bridge/manager-line.mjs, 24 Dec 2026). Bearer, the signed-in account's own only.
//   GET  ?link=1 (the linking step is open)  → { state, linked, phone, qr, pairPhone, pairCode, saved, clash }
//   POST { action: "pair", phone } | { action: "cancel" } | { action: "remove" }
// The moment a number is linked it is saved as settings.line_phone, and from then on the team and the owner hear only from it. The
// owner's own number and the business (customer) number are refused here: the report would go to nobody, or customers would be mixed in.
import { NextResponse } from "next/server";
import { restAsService, userFromRequest } from "@/lib/poster-server";
import { bridge } from "@/lib/crm-server";
import { serviceExpiry } from "@/lib/single-services-server";
import { normPhone, type MgrSettings } from "@/lib/ai-manager";

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const jidPhone = (me: unknown) => normPhone(String((me as { id?: string } | null)?.id ?? "").split("@")[0].split(":")[0]);
const settingsOf = async (id: string) => (await restAsService<MgrSettings[]>(`mgr_settings?owner_id=eq.${id}&limit=1`)).data?.[0];
const saveLine = (id: string, line_phone: string) => restAsService("mgr_settings?on_conflict=owner_id", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ owner_id: id, line_phone }) });
/** Why this number cannot be the AI Manager's: it is the owner's, or the one customers write to. */
async function refused(id: string, exp: string, phone: string): Promise<"owner" | "business" | ""> {
  if (phone && phone === (await settingsOf(id))?.owner_phone) return "owner";
  const main = await bridge(id, exp, "status");
  return main.ok && phone && jidPhone(main.data.me) === phone ? "business" : "";
}

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return bad("Please log in.", 401);
  const exp = await serviceExpiry(me.id, "crm").catch(() => null);
  if (!exp) return bad("plan", 402);
  const link = new URL(request.url).searchParams.get("link") === "1";
  const at = await bridge(me.id, exp, link ? "status?link=1" : "status", undefined, "manager");
  if (!at.ok) return bad(at.status === 503 && at.data.error === "busy" ? "busy" : "offline", 503);
  const state = String(at.data.state ?? "disconnected"), phone = state === "connected" ? jidPhone(at.data.me) : "";
  const set = await settingsOf(me.id);
  if (phone && phone !== set?.line_phone) {
    const why = await refused(me.id, exp, phone);
    if (why) { await bridge(me.id, exp, "logout", {}, "manager"); return NextResponse.json({ state: "disconnected", clash: why }); }
    if (!(await saveLine(me.id, phone)).ok) return bad("database", 503);
  }
  const qr = link && state === "awaiting_qr" ? (await bridge(me.id, exp, "qr", undefined, "manager")).data.qr ?? null : null;
  // A team member who has this same number cannot be written to: the screen asks for their other number.
  const own = phone || set?.line_phone || "";
  const same = own ? (await restAsService<{ id: string; name: string }[]>(`mgr_people?owner_id=eq.${me.id}&phone=eq.${encodeURIComponent(own)}&active=is.true&select=id,name`)).data?.[0] ?? null : null;
  return NextResponse.json({ state, phone, saved: own, qr, pairPhone: at.data.pairPhone ?? null, pairCode: at.data.pairCode ?? null, same });
}

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return bad("Please log in.", 401);
  const exp = await serviceExpiry(me.id, "crm").catch(() => null);
  if (!exp) return bad("plan", 402);
  const b = (await request.json().catch(() => ({}))) as { action?: string; phone?: string };
  if (b.action === "pair") {
    const phone = normPhone(String(b.phone ?? ""));
    if (!phone) return bad("phone");
    const why = await refused(me.id, exp, phone);
    if (why) return bad(why, 409);
    const r = await bridge(me.id, exp, "pair", { phone }, "manager");
    return r.ok ? NextResponse.json({ ok: true, code: r.data.code ?? null }) : bad(r.data.error === "already_connected" ? "already_connected" : "code", 502);
  }
  if (b.action === "cancel") { await bridge(me.id, exp, "pair", { cancel: true }, "manager"); return NextResponse.json({ ok: true }); }
  if (b.action === "remove") {
    await bridge(me.id, exp, "logout", {}, "manager");
    await saveLine(me.id, "");
    return NextResponse.json({ ok: true });
  }
  return bad("Not found.", 404);
}
