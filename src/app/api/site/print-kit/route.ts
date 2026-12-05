// Print from the website (lib/print-kit.ts): the owner's brochure (2 pages, A4) and table standee (A5 / A4) as PDF.
// GET  (bearer) ?cardId= → { username, url, what, legal }           what the Share screen's "Print & policy" panel needs
// POST (bearer) { cardId?, kind: "brochure" | "standee", size?: "a5" | "a4" } → application/pdf
// Sign-in, same-origin, 10 new PDFs an hour per owner; a PDF already made for the same card facts is served from memory (it is made
// again only when what it prints — the card's words, photos, prices, address — changed).
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { rateLimited, sameOrigin } from "@/lib/api-security";
import { userFromRequest } from "@/lib/poster-server";
import { myCard } from "@/lib/site-server";
import { fetchCardDomain } from "@/lib/supabase/public";
import { SITE_URL } from "@/lib/site-url";
import { qrDataUrl } from "@/lib/qr";
import { browserAvailable, htmlToPdf } from "@/lib/render-page";
import { brochureHtml, printFacts, standeeHtml, type PrintKind, type StandeeSize } from "@/lib/print-kit";
import { legalPagesOn } from "@/lib/site-legal";
import type { Card } from "@/lib/types";

export const maxDuration = 60;

const made = new Map<string, Buffer>();
const MAX_MADE = 40;

async function siteUrl(username: string): Promise<string> {
  const own = await fetchCardDomain(username).catch(() => null);
  return own ? `https://${own}` : `${SITE_URL}/c/${username}`;
}

export async function GET(req: Request) {
  const user = await userFromRequest(req);
  if (!user) return NextResponse.json({ error: "sign in required" }, { status: 401 });
  const row = await myCard(user.id, new URL(req.url).searchParams.get("cardId") ?? undefined);
  if (!row) return NextResponse.json({ error: "no card" }, { status: 404 });
  const url = await siteUrl(row.username);
  return NextResponse.json({ username: row.username, url, what: printFacts(row.data as Card, url).what, legal: legalPagesOn() }, { headers: { "cache-control": "no-store" } });
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const user = await userFromRequest(req);
  if (!user) return NextResponse.json({ error: "sign in required" }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { cardId?: string; kind?: string; size?: string };
  const kind: PrintKind | null = b.kind === "brochure" || b.kind === "standee" ? b.kind : null;
  if (!kind) return NextResponse.json({ error: "kind" }, { status: 400 });
  const size: StandeeSize = b.size === "a4" ? "a4" : "a5";
  const row = await myCard(user.id, typeof b.cardId === "string" ? b.cardId : undefined);
  if (!row) return NextResponse.json({ error: "no card" }, { status: 404 });
  const url = await siteUrl(row.username);
  const facts = printFacts(row.data as Card, url);
  const key = `${row.id}:${kind}:${kind === "standee" ? size : "a4"}:${createHash("sha1").update(JSON.stringify(facts)).digest("hex")}`;
  const file = `${row.username}-${kind}${kind === "standee" ? `-${size}` : ""}.pdf`;
  const send = (pdf: Buffer) => new NextResponse(new Uint8Array(pdf), {
    headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="${file}"`, "cache-control": "private, no-store" },
  });
  const hit = made.get(key);
  if (hit) return send(hit);
  if (rateLimited(`print-kit:${user.id}`, 10, 60 * 60_000)) return NextResponse.json({ error: "Hourly limit reached. Please try later." }, { status: 429 });
  if (!browserAvailable()) return NextResponse.json({ error: "PDF maker not available here." }, { status: 503 });
  const qr = await qrDataUrl(url, "#131a22");
  const html = kind === "brochure" ? brochureHtml(facts, qr) : standeeHtml(facts, qr, size);
  const pdf = await htmlToPdf(html, { format: kind === "standee" && size === "a5" ? "A5" : "A4" });
  if (!pdf) return NextResponse.json({ error: "Could not make the PDF. Please try again." }, { status: 502 });
  if (made.size >= MAX_MADE) made.delete(made.keys().next().value as string);
  made.set(key, pdf);
  return send(pdf);
}
