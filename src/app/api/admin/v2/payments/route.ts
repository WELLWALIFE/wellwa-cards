// Admin v2 → payment requests (src/lib/payments-server.ts). A franchise sees and makes requests for its own users only.
//   GET  ?status=open|paid|cancelled&user=<id>&q=  → the list (scope applied), each with the user's name
//   POST { user_id, kind, tier?, months?, amount_paise, title?, note?, expires_days? } → a new request and its link
//   PATCH { id, op: "cancel" }
import { NextResponse } from "next/server";
import { requireAdmin, audit, userInScope } from "@/lib/admin-v2";
import { svc } from "@/lib/service";
import { createRequest, cancelRequest, requestById, planListPrice, serviceListPrice } from "@/lib/payments-server";
import { payLink, requestTitle, rupeesOf, type PaymentRequest, type PayKind, type PayTier } from "@/lib/payments";
import { isServiceKey } from "@/lib/single-services";
import { memberById, sellerOfUser } from "@/lib/sales-team-server";

// Every column: `service` (single services) exists only after migration 0101.
const COLS = "*";

export async function GET(request: Request) {
  const g = await requireAdmin(request, "payments.request"); if (!g.ok) return g.res;
  const q = new URL(request.url).searchParams;
  const status = q.get("status") ?? "";
  const user = q.get("user") ?? "";
  const parts = [`select=${COLS}`, "order=created_at.desc", "limit=200"];
  if (["open", "paid", "cancelled"].includes(status)) parts.push(`status=eq.${status}`);
  if (/^[0-9a-f-]{36}$/i.test(user)) parts.push(`owner_id=eq.${user}`);
  let rows = (await svc<PaymentRequest[]>(`payment_requests?${parts.join("&")}`)).data ?? [];
  if (g.me.franchiseId) {
    const ids = !g.me.franchiseIds?.length ? [] : ((await svc<{ id: string }[]>(`profiles?franchise_id=in.(${g.me.franchiseIds.join(",")})&select=id&limit=5000`)).data ?? []).map((p) => p.id);
    const set = new Set(ids); rows = rows.filter((r) => set.has(r.owner_id));
  }
  const owners = [...new Set(rows.map((r) => r.owner_id))];
  const names = owners.length ? ((await svc<{ id: string; full_name: string | null; username: string | null }[]>(`profiles?id=in.(${owners.join(",")})&select=id,full_name,username`)).data ?? []) : [];
  const byId = new Map(names.map((n) => [n.id, n]));
  return NextResponse.json({ requests: rows.map((r) => ({ ...r, label: requestTitle(r, false), link: payLink(r.code), user: { name: byId.get(r.owner_id)?.full_name ?? "", username: byId.get(r.owner_id)?.username ?? "" } })) });
}

export async function POST(request: Request) {
  const g = await requireAdmin(request, "payments.request"); if (!g.ok) return g.res;
  const b = (await request.json().catch(() => ({}))) as { user_id?: string; kind?: PayKind; tier?: PayTier; service?: string; months?: number; amount_paise?: number; title?: string; note?: string; expires_days?: number; seller_id?: string };
  const userId = String(b.user_id ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(userId)) return NextResponse.json({ error: "Pick the user." }, { status: 400 });
  if (!(await userInScope(g.me, userId))) return NextResponse.json({ error: "That user is not in your franchise." }, { status: 403 });
  if (!b.kind || !["plan", "advance", "custom", "service"].includes(b.kind)) return NextResponse.json({ error: "Choose what the payment is for." }, { status: 400 });
  // The monthly Premium is no longer sold (owner, 26 Dec 2026); links made before still work.
  if (b.kind === "plan" && b.tier === "premium") return NextResponse.json({ error: "The monthly Premium is no longer sold. Use the website plan (Rs 5,999 a year) or the Growth Plan." }, { status: 400 });
  // A franchise sells a plan or a service at the list price, never below (owner, 26 Dec 2026: it could make a plan link from Rs 100).
  // The company's own admins may still type another amount.
  if (g.me.franchise && (b.kind === "plan" || b.kind === "service")) {
    const months = Math.max(1, Math.min(36, Math.round(Number(b.months) || 1)));
    if (b.kind === "plan" && b.tier !== "growth" && b.tier !== "premium") return NextResponse.json({ error: "Choose the plan." }, { status: 400 });
    if (b.kind === "service" && !isServiceKey(b.service)) return NextResponse.json({ error: "Choose the service." }, { status: 400 });
    const list = b.kind === "plan" ? planListPrice(b.tier as PayTier, months) : serviceListPrice(b.service as Parameters<typeof serviceListPrice>[0], months);
    if (Math.round(Number(b.amount_paise) || 0) < list) return NextResponse.json({ error: `The price of this is ${rupeesOf(list)}. A link cannot be made for less.` }, { status: 400 });
  }
  const made = await createRequest({ ownerId: userId, createdBy: g.me.id || null, createdRole: g.me.franchise ? "franchise" : "admin", kind: b.kind, tier: b.tier ?? null, service: isServiceKey(b.service) ? b.service : null, months: b.months, amountPaise: Number(b.amount_paise), title: b.title, note: b.note, expiresInDays: Math.max(1, Math.min(60, Math.round(Number(b.expires_days) || 14))) });
  if (!made.ok) return NextResponse.json({ error: made.error }, { status: 400 });
  // Sales team (owner, 18 Dec 2026): whose sale this is — the member picked in the form (one of the caller's own team), else the
  // member who signed this user up. Written after the request so a database without migration 0115 still makes the link.
  const picked = typeof b.seller_id === "string" ? await memberById(b.seller_id) : null;
  const callerTeam = g.me.franchise ? g.me.franchise.id : null;
  const seller = picked && !picked.removed_at && (picked.franchise_id ?? null) === callerTeam && (g.me.franchise || g.me.rights.includes("staff.manage")) ? picked.id : await sellerOfUser(userId).catch(() => null);
  if (seller) await svc(`payment_requests?id=eq.${made.request.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ seller_id: seller }) }).catch(() => undefined);
  await audit(g.me, "payment.request", { type: "user", id: userId, label: `${made.request.kind} ${made.request.amount_paise}`, after: { code: made.request.code, kind: b.kind, tier: b.tier ?? null, service: made.request.service ?? null, months: b.months ?? 1, amount_paise: made.request.amount_paise } }, request);
  return NextResponse.json({ ok: true, request: { ...made.request, label: requestTitle(made.request, false), link: payLink(made.request.code) } });
}

export async function PATCH(request: Request) {
  const g = await requireAdmin(request, "payments.request"); if (!g.ok) return g.res;
  const b = (await request.json().catch(() => ({}))) as { id?: string; op?: string };
  const r = b.id ? await requestById(b.id) : null;
  if (!r) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (!(await userInScope(g.me, r.owner_id))) return NextResponse.json({ error: "Not in your franchise." }, { status: 403 });
  if (b.op !== "cancel") return NextResponse.json({ error: "unknown op" }, { status: 400 });
  if (!(await cancelRequest(r.id))) return NextResponse.json({ error: "Could not cancel (already paid?)." }, { status: 400 });
  await audit(g.me, "payment.cancel", { type: "user", id: r.owner_id, label: r.code }, request);
  return NextResponse.json({ ok: true });
}
