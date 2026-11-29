// Looks at the banner photos of the owner's website once each (round 3 of docs/website-framework.md): a printed poster / flyer / ad
// graphic is marked, so the banner prefers a clean photograph and the editor's health line says so (src/lib/site-quality.ts).
// POST (bearer) { cardId? } → { kinds: { [url]: "photo" | "poster" | "cutout" } }. At most 6 new photos a call, 10 calls an hour;
// the answers are kept on the card (site.photoKinds) and merged into what is there now.
import { NextResponse } from "next/server";
import { rateLimited } from "@/lib/api-security";
import { restAsService, userFromRequest } from "@/lib/poster-server";
import { myCard } from "@/lib/site-server";
import { photoKind, type PhotoKind } from "@/lib/media/photo-kind";
import { bannerPhotos } from "@/lib/site-quality";

export async function POST(req: Request) {
  const user = await userFromRequest(req);
  if (!user) return NextResponse.json({ error: "sign in required" }, { status: 401 });
  if (!process.env.GEMINI_API_KEY) return NextResponse.json({ kinds: {} });
  const b = (await req.json().catch(() => ({}))) as { cardId?: string };
  const card = await myCard(user.id, b.cardId);
  if (!card) return NextResponse.json({ kinds: {} });
  const known = { ...(card.data.site?.photoKinds ?? {}) };
  const todo = bannerPhotos(card.data).filter((u) => !known[u]).slice(0, 6);
  if (!todo.length) return NextResponse.json({ kinds: known });
  if (rateLimited(`photo-check:${user.id}`, 10, 60 * 60_000)) return NextResponse.json({ kinds: known });
  const found: Record<string, PhotoKind> = {};
  await Promise.all(todo.map(async (u) => { const k = await photoKind(u); if (k) found[u] = k; }));
  if (!Object.keys(found).length) return NextResponse.json({ kinds: known });
  // Merged into the card as it is NOW (it may have been saved meanwhile); only this one field changes. Old entries for photos no
  // longer on the website are dropped, so the cache stays small.
  const fresh = await myCard(user.id, card.id);
  if (!fresh) return NextResponse.json({ kinds: known });
  const live = new Set(bannerPhotos(fresh.data));
  const kinds = Object.fromEntries(Object.entries({ ...(fresh.data.site?.photoKinds ?? {}), ...found }).filter(([u]) => live.has(u)));
  const data = { ...fresh.data, site: { ...(fresh.data.site ?? { enabled: true }), photoKinds: kinds } };
  await restAsService(`cards?id=eq.${fresh.id}&owner_id=eq.${user.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ data }) });
  return NextResponse.json({ kinds });
}
