// The business's own details, ready to copy into a form on another site (/poster/outside, src/lib/outside-help.ts). Owner only; nothing
// is sent anywhere from here.  GET → { details: Record<ReadyField, string> }
import { NextResponse } from "next/server";
import { restAsService, userFromRequest } from "@/lib/poster-server";
import { accountFacts } from "@/lib/account-facts";
import { DETAILS_NOT_READ, loadSavedFacts } from "@/lib/card-inputs";
import { writeBiz } from "@/lib/web-biz";
import { myCard } from "@/lib/site-server";
import { SITE_URL } from "@/lib/social-server";
import type { ReadyField } from "@/lib/outside-help";

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  if (me.staff) return NextResponse.json({ error: "Only the owner can open this." }, { status: 403 });
  const [biz, known, saved, card, items] = await Promise.all([
    writeBiz(me.id, ""), accountFacts(me.id).catch(() => null), loadSavedFacts(me.id).catch(() => null), myCard(me.id).catch(() => null),
    restAsService<{ name: string }[]>(`poster_products?user_id=eq.${me.id}&active=eq.true&select=name&order=sort,created_at&limit=20`).then((r) => (Array.isArray(r.data) ? r.data : [])).catch(() => []),
  ]);
  // The page would call them "not filled in yet".
  if (!saved) return NextResponse.json({ error: DETAILS_NOT_READ }, { status: 503 });
  const S = (v: unknown) => (typeof v === "string" ? v.trim() : ""), all = known?.all;
  const details: Record<ReadyField, string> = {
    business: biz.name, owner: biz.owner && biz.owner !== biz.name ? biz.owner : "", phone: all?.phone ?? "", email: all?.email ?? "", address: all?.address ?? "", city: biz.city, gstin: all?.gstin ?? "", upi: all?.upi ?? "", trade: biz.trade,
    about: S(card?.data?.about) || S(card?.data?.tagline), hours: S(saved.facts.hours), since: S(saved.facts.since), website: card?.username ? `${SITE_URL}/c/${card.username}` : "", products: items.map((x) => x.name).filter(Boolean).join(", ").slice(0, 600),
  };
  return NextResponse.json({ details });
}
