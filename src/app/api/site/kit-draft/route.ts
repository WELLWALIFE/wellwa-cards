// Phase 7 round 2 (docs/kit-grows.md): "Ask AI to make one" in the editor's Add section → More sections. The owner says what the
// website needs that the kit lacks ("brands we stock", "our team") and gets ONE drafted section for it — a RECIPE (data, never code,
// src/lib/kit-recipe.ts), validated here and again wherever it is drawn or saved.
//   GET                          → { on }                 is the box switched on? (no AI call, nothing read)
//   POST (bearer) { card_id?, need, page_role? } → { recipe, draft? } the recipe, and the kit_drafts row it was filed in as "new" (when the table exists)
// SWITCH: env KIT_OWNER_DRAFTS=1 on the server. OFF by default: GET says { on: false } and POST refuses before anything else happens.
// Nothing is written to the card here: the editor shows the section in its window, and it reaches the website only with the owner's Save.
// The ask carries the card's facts only as COUNTS (which lists it has) and its trade — no word of the shop goes to the model, and the
// model's own words are refused when they hold a number, a price, a link or a claim. 10 asks an hour.
import { NextResponse } from "next/server";
import { rateLimited, sameOrigin } from "@/lib/api-security";
import { userFromRequest } from "@/lib/poster-server";
import { myCard } from "@/lib/site-server";
import { svc } from "@/lib/service";
import { geminiComplete } from "@/lib/gemini";
import { groupInfo, groupOfCard } from "@/lib/site-advanced-archetypes";
import { PLACES, cleanDraftOutput, draftPrompt, type Place } from "@/lib/kit-recipe";
import { cardHas, cleanNeed } from "@/lib/site-drafts";
import type { Card } from "@/lib/types";

export const maxDuration = 60;
// The switch is read on every request, never baked in at build time.
export const dynamic = "force-dynamic";

const switchedOn = () => process.env.KIT_OWNER_DRAFTS === "1" && !!process.env.GEMINI_API_KEY;

export async function GET() {
  return NextResponse.json({ on: switchedOn() });
}

export async function POST(req: Request) {
  if (process.env.KIT_OWNER_DRAFTS !== "1") return NextResponse.json({ error: "This is not switched on.", on: false }, { status: 404 });
  if (!sameOrigin(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const user = await userFromRequest(req);
  if (!user) return NextResponse.json({ error: "sign in required" }, { status: 401 });
  if (rateLimited(`kit-owner-draft:${user.id}`, 10, 60 * 60_000)) return NextResponse.json({ error: "AI hourly limit reached. Please try later." }, { status: 429 });
  const b = (await req.json().catch(() => ({}))) as { card_id?: string; need?: string; page_role?: string };
  const need = cleanNeed(b.need);
  if (!need) return NextResponse.json({ error: "Say what your website needs." }, { status: 400 });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return NextResponse.json({ error: "The AI is not available right now." }, { status: 503 });
  const row = await myCard(user.id, typeof b.card_id === "string" ? b.card_id : undefined);
  if (!row) return NextResponse.json({ error: "no card" }, { status: 404 });
  const card = row.data as Card;
  const group = groupInfo(groupOfCard(card));
  // Asked from a page's Add section: the section stands on that page (owner, 16 Dec 2026) — the editor sends the page's role when it
  // has one (about, faq…); anything else, and none, is said as the home page. The editor places it by its own `at`, not by this.
  const place: Place = (PLACES as readonly string[]).includes(String(b.page_role)) ? (b.page_role as Place) : "home";
  const p = draftPrompt({ need, place, group: group.key, groupAbout: group.about, trade: String(card.jobTitle ?? "").replace(/\s+/g, " ").trim().slice(0, 80) || group.label, has: cardHas(card) });
  try {
    const { text, blocked } = await geminiComplete({ apiKey: key, system: p.system, contents: [{ role: "user", parts: [{ text: p.user }] }], maxOutputTokens: 1500, temperature: 0.9, json: true, tag: "kit-owner-draft" });
    if (blocked || !text) return NextResponse.json({ error: "The AI gave no section. Try again." }, { status: 502 });
    const v = cleanDraftOutput(text);
    // A recipe that breaks a rule is thrown away: never repaired by hand, never stored, never shown.
    if (!v.ok) return NextResponse.json({ error: "The AI's section did not pass our rules. Try again in other words." }, { status: 422 });
    // Filed in the kit inbox as "new" with this card, so Super Admin sees what owners ask for. The table may not be there yet
    // (migration 0103): the owner still gets the section — only the filing is skipped.
    let draft: string | undefined;
    try {
      const ins = await svc<{ id: string }[]>("kit_drafts?select=id", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ recipe_id: v.recipe.id, recipe: v.recipe, need, trade_group: group.key, status: "new", card_id: row.id, created_by: "owner" }) });
      if (ins.ok && typeof ins.data?.[0]?.id === "string") draft = ins.data[0].id;
    } catch { /* not filed: never the owner's problem */ }
    return NextResponse.json({ recipe: v.recipe, ...(draft ? { draft } : {}) });
  } catch {
    return NextResponse.json({ error: "The AI could not make it now." }, { status: 502 });
  }
}
