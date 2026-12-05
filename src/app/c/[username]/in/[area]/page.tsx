// An area landing page: /c/<user>/in/<area> (and /in/<area> on the owner's own domain or a white-label address — proxy.ts).
// Only for a place the owner listed (lib/area-pages.ts); its own title, description, heading and canonical address; the band on top
// (components/area-band.tsx) and the website's own home page under it. Behind AREA_PAGES=1 (off: 404).
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CardPageView, addresses, cardMetadata, loadCard, ownerIdOf, premiumOf } from "../../render";
import { AreaBand } from "@/components/area-band";
import { areaDescription, areaEnough, areaList, areaPagesOn, areaTitle, areaUrl, findArea } from "@/lib/area-pages";
import { restAsService } from "@/lib/poster-server";
import { fetchCardPaused } from "@/lib/supabase/public";
import type { GoogleRating } from "@/lib/review-stars";
import type { Card } from "@/lib/types";

type Params = { params: Promise<{ username: string; area: string }>; searchParams: Promise<{ view?: string }> };

async function areaOf(username: string, slug: string) {
  if (!areaPagesOn()) return null;
  const card = (await loadCard(username)) as Card | null;
  const area = card ? findArea(card, slug) : null;
  // A paused website (its year not renewed) shows only the renew page — no area page over it.
  return card && area && !(await fetchCardPaused(card.username)) ? { card, area } : null;
}

/** The connected Google profile's rating, as the daily refresh keeps it (api/cron/google-rating). Null when not connected / not set up. */
async function googleRatingOf(username: string): Promise<GoogleRating | null> {
  try {
    const owner = await ownerIdOf(username);
    if (!owner) return null;
    const r = await restAsService<{ rating: number | null; review_count: number | null }[]>(`google_accounts?user_id=eq.${owner}&status=eq.ok&select=rating,review_count&limit=1`);
    const row = Array.isArray(r.data) ? r.data[0] : null;
    return row && typeof row.rating === "number" ? { rating: row.rating, count: Number(row.review_count) || 0 } : null;
  } catch { return null; }
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { username, area: slug } = await params;
  const got = await areaOf(username, slug);
  if (!got) return { title: "Page not found", robots: { index: false, follow: false } };
  const { card, area } = got;
  const base = await cardMetadata(username);
  const { home } = await addresses(card);
  const url = areaUrl(home, area);
  const title = areaTitle(card, area), description = areaDescription(card, area);
  const baseIndex = typeof base.robots === "object" && base.robots !== null && (base.robots as { index?: boolean }).index === true;
  // On Google only when the home page is, the website is Premium (full SEO, like a product's own page) and the card says enough.
  const index = baseIndex && areaEnough(card).ok && (await premiumOf(card.username, card.site));
  return {
    ...base,
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: { ...(base.openGraph ?? {}), title, description, url },
    twitter: { ...(base.twitter ?? {}), title, description },
    robots: { index, follow: true, "max-image-preview": "large", "max-snippet": -1 },
  };
}

export default async function AreaPage({ params, searchParams }: Params) {
  const { username, area: slug } = await params;
  const got = await areaOf(username, slug);
  if (!got) notFound();
  const { card, area } = got;
  const [{ linkBase }, google] = await Promise.all([addresses(card), googleRatingOf(card.username)]);
  const others = areaList(card).filter((a) => a.slug !== area.slug);
  const shown = google && typeof google.rating === "number" && google.count >= 2 ? google : null;
  return (
    <>
      <AreaBand card={card} area={area} others={others} linkBase={linkBase} google={shown} />
      <CardPageView username={username} viewParam={(await searchParams).view} googleShown={shown} />
    </>
  );
}
