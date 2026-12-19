// The time the daily post goes to Facebook / Instagram / Google (owner, 19 Dec 2026, after the Scalio review).
// GET → { slot }   POST { slot } → sets it on all of the user's Facebook / Instagram accounts and the Google profile.
// WhatsApp Status is not touched: it always goes at 4 AM. Runs: bridge/social-autopost.mjs --slot= (ecosystem.config.cjs).
import { NextResponse } from "next/server";
import { userFromRequest, restAsService } from "@/lib/poster-server";

const SLOTS = ["early", "morning", "afternoon", "evening"] as const;

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const [s, g] = await Promise.all([
    restAsService<{ post_slot?: string }[]>(`social_accounts?user_id=eq.${me.id}&provider=neq.whatsapp&select=post_slot&limit=1`),
    restAsService<{ post_slot?: string }[]>(`google_accounts?user_id=eq.${me.id}&select=post_slot&limit=1`),
  ]);
  const slot = (Array.isArray(s.data) && s.data[0]?.post_slot) || (Array.isArray(g.data) && g.data[0]?.post_slot) || "early";
  return NextResponse.json({ slot });
}

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const b = await request.json().catch(() => ({}));
  const slot = SLOTS.find((x) => x === b.slot);
  if (!slot) return NextResponse.json({ error: "bad slot" }, { status: 400 });
  const body = JSON.stringify({ post_slot: slot });
  const [s, g] = await Promise.all([
    restAsService(`social_accounts?user_id=eq.${me.id}&provider=neq.whatsapp`, { method: "PATCH", body }),
    restAsService(`google_accounts?user_id=eq.${me.id}`, { method: "PATCH", body }),
  ]);
  if (!s.ok || !g.ok) return NextResponse.json({ error: "Could not save. Please try again." }, { status: 500 });
  return NextResponse.json({ ok: true, slot });
}
