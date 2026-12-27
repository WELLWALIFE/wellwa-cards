// The free website preview (Part 5, 18 Dec 2026 — lib/site-preview.ts, lib/site-preview-server.ts).
//   POST (bearer) { op: "start", lang? } → "See my website free (preview)": the limits are checked, the one preview row is kept and the
//                                         website is made at once from the template of their work, without AI. Then GET /api/site/order
//                                         shows stage "preview" with its private link. Never answers with the made website itself.
// One preview per browser: a long-lived httpOnly device cookie (sh_pvd) is set here and stored on the preview row.
import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { userFromRequest } from "@/lib/poster-server";
import { clientIp, rateLimited } from "@/lib/api-security";
import { anotherDesign, startPreview } from "@/lib/site-preview-server";

const DEVICE_COOKIE = "sh_pvd";

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const b = (await request.json().catch(() => ({}))) as { op?: string; lang?: string };
  // "See another design" / "I changed my details": the same free preview, made again by code (no AI, nothing is spent).
  if (b.op === "next" || b.op === "again") {
    if (rateLimited(`site-preview-next:${me.id}`, 60, 60 * 60_000)) return NextResponse.json({ error: b.lang === "hi" ? "थोड़ी देर बाद try करें।" : "Please wait a little and try again." }, { status: 429 });
    const ok = await anotherDesign(me, b.op === "next" ? 1 : 0).catch(() => false);
    return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: b.lang === "hi" ? "अभी नहीं बदला। दोबारा try करें।" : "Could not change it now. Please try again." }, { status: 400 });
  }
  if (b.op !== "start") return NextResponse.json({ error: "unknown op" }, { status: 400 });
  const hi = b.lang === "hi";
  if (rateLimited(`site-preview:${me.id}`, 5, 60 * 60_000)) return NextResponse.json({ error: hi ? "थोड़ी देर बाद try करें।" : "Please wait a little and try again." }, { status: 429 });
  const had = (await cookies()).get(DEVICE_COOKIE)?.value ?? "";
  const device = /^[A-Za-z0-9_-]{16,64}$/.test(had) ? had : randomBytes(16).toString("base64url");
  const r = await startPreview(me, clientIp(request), device, hi);
  const res = NextResponse.json(r, { status: r.ok ? 200 : r.reason === "failed" ? 502 : 400 });
  res.cookies.set(DEVICE_COOKIE, device, { path: "/", httpOnly: true, secure: true, sameSite: "lax", maxAge: 400 * 24 * 60 * 60 });
  return res;
}
