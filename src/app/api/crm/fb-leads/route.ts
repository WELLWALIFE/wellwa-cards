// CRM → Lead sources → Facebook lead forms (Part 6, 18 Dec 2026). Dormant: `show` is false (and every action refused) unless
// META_LEADS_ENABLED=1, or the caller is the Super Admin (testing with Meta app-role users before App Review), and migration 0118 ran.
// GET  (bearer) → { show, pages, candidates, problems, failed, noPhone }
// POST (bearer) { action: "connect" }               → { url } — the SEPARATE lead-forms Facebook login (lib/fb-leads-server.ts)
//               { action: "pick", page_ids: [] }    → subscribe the ticked Pages to leadgen; one owner per Page
//               { action: "disconnect", page_id }   → unsubscribe + forget the Page
//               { action: "retry" }                 → fetch the failed leads again
import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { userFromRequest } from "@/lib/poster-server";
import { rateLimited } from "@/lib/api-security";
import { metaConfigured, signState } from "@/lib/social-server";
import { FB_LEADS_COOKIE, disconnectPage, fbLeadsAllowed, fbLeadsMigrated, leadsCard, leadsDialogUrl, pickPages, retryFailed } from "@/lib/fb-leads-server";

export const maxDuration = 120;

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  // `why` (no secrets): which check hid the card — "meta" (app keys missing), "account" (not allowed yet), "table" (migration 0118).
  if (!metaConfigured()) return NextResponse.json({ show: false, why: "meta" });
  if (!(await fbLeadsAllowed(me))) return NextResponse.json({ show: false, why: "account" });
  if (!(await fbLeadsMigrated())) return NextResponse.json({ show: false, why: "table" });
  return NextResponse.json({ show: true, ...(await leadsCard(me.id)) });
}

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  if (!(await fbLeadsAllowed(me)) || !(await fbLeadsMigrated())) return NextResponse.json({ error: "Not available yet." }, { status: 403 });
  if (rateLimited(`fb-leads:${me.id}`, 30, 10 * 60_000)) return NextResponse.json({ error: "Too many tries. Please wait a few minutes." }, { status: 429 });
  const b = await request.json().catch(() => ({}));
  const action = String(b.action ?? "");
  if (action === "connect") {
    // Back to CRM → Settings with Lead sources open; the callback knows this login by its state ("fbleads:<nonce>"). The nonce is also
    // an httpOnly cookie of THIS browser, so a dialog link sent to someone else (a Page admin) cannot land their Pages in this account.
    const nonce = crypto.randomBytes(18).toString("base64url");
    const res = NextResponse.json({ url: leadsDialogUrl(signState(me.id, "/poster/crm", `fbleads:${nonce}`)) });
    res.cookies.set(FB_LEADS_COOKIE, nonce, { httpOnly: true, secure: true, sameSite: "lax", path: "/api/social/callback", maxAge: 15 * 60 });
    return res;
  }
  if (action === "pick") {
    const ids = Array.isArray(b.page_ids) ? b.page_ids.map(String) : [];
    if (!ids.length) return NextResponse.json({ error: "Tick at least one Page." }, { status: 400 });
    const results = await pickPages(me.id, ids);
    return NextResponse.json({ ok: results.some((r) => r.ok), results, ...(await leadsCard(me.id)) });
  }
  if (action === "disconnect") {
    const ok = await disconnectPage(me.id, String(b.page_id ?? ""));
    if (!ok) return NextResponse.json({ error: "Could not disconnect. Please try again." }, { status: 400 });
    return NextResponse.json({ ok: true, ...(await leadsCard(me.id)) });
  }
  if (action === "retry") {
    const r = await retryFailed({ ownerId: me.id, limit: 20 });
    return NextResponse.json({ ok: true, tried: r.tried, fetched: r.ok, ...(await leadsCard(me.id)) });
  }
  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
