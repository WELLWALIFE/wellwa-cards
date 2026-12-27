// GET (bearer) → the website templates. POST { card_id?, key } → free: the website takes that template's pages and
// look; the owner's name, number, links and photo stay.
// GET ?key=… → what the "Use this website" page (/poster/template) needs: the template's name and picture, the person's card, and whether
// their package has a website.
import { NextResponse } from "next/server";
import { userFromRequest } from "@/lib/poster-server";
import { applySiteTemplate, myCard, siteStatus } from "@/lib/site-server";
import { hasPaidPlan, newWebsiteBlocked, WEBSITE_PLAN_MESSAGE } from "@/lib/site-access";
import { ALL_TEMPLATES } from "@/lib/template-catalog";
import { brandSlugOf, callerBrandSlug, canUseTemplate } from "@/lib/template-access";

export async function GET(request: Request) {
  const key = new URL(request.url).searchParams.get("key");
  if (key !== null) {
    const me = await userFromRequest(request);
    if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
    const t = ALL_TEMPLATES.find((x) => x.key === key && x.full && !x.draft && !x.brand);
    if (!t) return NextResponse.json({ error: "Template not found" }, { status: 404 });
    const row = await myCard(me.id), siteOn = !!row?.data.site?.enabled;
    return NextResponse.json({
      name: t.full, picture: t.data.coverUrl ?? "", can: siteOn || await hasPaidPlan(me.token, me.id),
      card: row ? { id: row.id, name: row.data.company || row.data.name || row.username, siteOn } : null,
    }, { headers: { "Cache-Control": "private, no-store" } });
  }
  const mine = await callerBrandSlug(request);   // company designs only for that company's people
  return NextResponse.json({
    templates: ALL_TEMPLATES.filter((t) => t.key !== "blank" && !t.draft && canUseTemplate(t.brand, mine)).map((t) => ({
      key: t.key, name: t.name, category: t.category, emoji: t.emoji, description: t.description,
      color: t.data.themeColor, pages: t.data.pages.length,
    })),
  });
}

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const b = await request.json().catch(() => ({}));
  const cardId = typeof b.card_id === "string" ? b.card_id : undefined;
  const tpl = ALL_TEMPLATES.find((t) => t.key === String(b.key ?? ""));
  if (tpl?.brand && !canUseTemplate(tpl.brand, await brandSlugOf(me.id))) return NextResponse.json({ error: "This design is only for that company's members." }, { status: 403 });
  // A website template switches the website on: a free account (card only) is sent to the plan first.
  if (await newWebsiteBlocked(me, cardId)) return NextResponse.json({ error: WEBSITE_PLAN_MESSAGE, plan: true }, { status: 402 });
  try {
    await applySiteTemplate(me.id, String(b.key ?? ""), cardId);
    return NextResponse.json({ ok: true, status: await siteStatus(me.id, cardId) });
  } catch (e) {
    const msg = (e as Error).message;
    return NextResponse.json({ error: msg === "NO_CARD" ? "Create your digital card first." : msg }, { status: 400 });
  }
}
