// On-page editor round 3 (docs/on-page-editor.md): three AI versions of ONE line of the owner's website.
// POST (bearer) { cardId?, slot, words, ask, lang } → { options: string[] }. Only text slots (lib/site-slots.ts); each version within
// the slot's limit; a version with a number the owner's own card does not have is dropped (lib/slot-ai.ts). 30 asks an hour.
// Nothing is saved here: the owner keeps one in the editor, and it goes live with Save.
import { NextResponse } from "next/server";
import { rateLimited, sameOrigin } from "@/lib/api-security";
import { userFromRequest } from "@/lib/poster-server";
import { myCard } from "@/lib/site-server";
import { geminiComplete } from "@/lib/gemini";
import { slotDef } from "@/lib/site-slots";
import { cleanSlotOptions, slotAiPrompt } from "@/lib/slot-ai";
import { tasteOf } from "@/lib/site-taste";
import type { Card } from "@/lib/types";

/** What the owner's card says, as one text: the only numbers a version may carry. */
function cardFacts(c: Card): string {
  const blocks = c.pages.flatMap((p) => p.blocks);
  const words = blocks.flatMap((b) => {
    const o = b as Record<string, unknown>;
    const items = Array.isArray(o.items) ? (o.items as Record<string, unknown>[]).flatMap((it) => [it.name, it.desc, it.q, it.a, it.price, it.mrp, it.text]) : [];
    const rows = Array.isArray(o.rows) ? (o.rows as Record<string, unknown>[]).flatMap((r) => [r.day, r.time]) : [];
    return [o.title, o.body, o.text, o.address, ...items, ...rows];
  });
  return [c.company, c.name, c.tagline, c.about, c.jobTitle, c.site?.hero?.headline, c.site?.hero?.sub, ...words].filter((x) => typeof x === "string" && x.trim()).join(" \n");
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const user = await userFromRequest(req);
  if (!user) return NextResponse.json({ error: "sign in required" }, { status: 401 });
  if (rateLimited(`slot-ai:${user.id}`, 30, 60 * 60_000)) return NextResponse.json({ error: "AI hourly limit reached. Please try later." }, { status: 429 });
  const b = (await req.json().catch(() => ({}))) as { cardId?: string; slot?: string; words?: string; ask?: string; lang?: string };
  const slot = String(b.slot ?? "").slice(0, 80);
  if (slotDef(slot)?.kind !== "text") return NextResponse.json({ error: "not a text slot" }, { status: 400 });
  const ask = String(b.ask ?? "").trim().slice(0, 300);
  if (!ask) return NextResponse.json({ error: "say what to change" }, { status: 400 });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return NextResponse.json({ error: "The AI is not available right now." }, { status: 503 });
  const row = await myCard(user.id, b.cardId);
  if (!row) return NextResponse.json({ error: "no card" }, { status: 404 });
  const card = row.data as Card;
  const words = String(b.words ?? "").slice(0, 2000);
  const p = slotAiPrompt({ slot, words, ask, lang: b.lang === "hi" ? "hi" : "en", company: card.company || card.name, trade: card.jobTitle, city: card.seo?.city, tone: tasteOf(card.site).tone });
  try {
    const { text, blocked } = await geminiComplete({ apiKey: key, system: p.system, contents: [{ role: "user", parts: [{ text: p.user }] }], maxOutputTokens: 600, temperature: 0.8, json: true, tag: "slot-ai" });
    if (blocked || !text) return NextResponse.json({ options: [] });
    let raw: unknown = null;
    try { raw = JSON.parse(text.replace(/^```(?:json)?|```$/g, "").trim()); } catch { raw = null; }
    const options = cleanSlotOptions(raw, { max: p.max, source: `${words}\n${cardFacts(card)}`, original: words });
    return NextResponse.json({ options });
  } catch {
    return NextResponse.json({ error: "The AI could not write it now." }, { status: 502 });
  }
}
