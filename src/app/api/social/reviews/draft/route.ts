// POST (bearer) { provider, kind, author, text, rating } → { reply } — AI-drafted
// reply the user can edit before sending. Nothing is posted here.
import { NextResponse } from "next/server";
import { userFromRequest } from "@/lib/poster-server";
import { rateLimited, clientKey } from "@/lib/api-security";
import { businessContext, draftReply } from "@/lib/reviews-server";
import { googleRow } from "@/lib/google-server";
import { serviceExpiry } from "@/lib/single-services-server";

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  if (rateLimited(clientKey(request, `review-draft:${me.id}`), 60, 10 * 60_000)) return NextResponse.json({ error: "Please wait a moment and try again." }, { status: 429 });
  const b = await request.json().catch(() => ({}));
  // The AI reply to a Google review is a paid part (a running plan, or Google bought alone), as the auto-reply in the bridge.
  if (b.provider === "google" && !(await serviceExpiry(me.id, "google").catch(() => null))) return NextResponse.json({ error: "Google posts and review replies are part of the Standard plan, or of Google reviews taken alone (My plan).", code: "plan", plan: true }, { status: 402 });
  const ctx = await businessContext(me.id);
  // A Google review is answered with the number on the Google profile — the business's public / customer-care number (owner,
  // 26 Nov 2026: replies carried two different numbers; the Google one is the company's customer care).
  if (b.provider === "google") { const g = await googleRow(me.id).catch(() => null); if (g?.phone) ctx.phone = g.phone; }
  const reply = await draftReply(ctx, { provider: String(b.provider ?? "facebook"), kind: b.kind === "review" ? "review" : "comment", author: String(b.author ?? "").slice(0, 80), text: String(b.text ?? "").slice(0, 1000), rating: typeof b.rating === "number" ? b.rating : null });
  if (!reply) return NextResponse.json({ error: "The AI could not write a reply — please try again." }, { status: 502 });
  return NextResponse.json({ reply });
}
