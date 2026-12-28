import "server-only";
// What WhatsApp shows of a link before anybody taps it. Until 28 Dec 2026 every bill, quotation, repair and order link that a shop sent to its
// customer came with Shubhora's own title and picture ("Software that runs your business online"); they carry the shop's name and the picture
// of its card now. The title is also the name of the file when the paper is saved as a PDF.
import type { Metadata } from "next";
import { restAsService } from "@/lib/poster-server";
import { SITE_URL } from "@/lib/site-url";

/** Title, words and picture of a link a business sends out: the business's own. Kept out of Google. `username`: its card's address, "" = no picture. */
export function sharePreview(title: string, description: string, biz: string, username: string): Metadata {
  const images = username ? [{ url: `${SITE_URL}/c/${username}/opengraph-image`, width: 1200, height: 630, alt: biz || title }] : [];
  return {
    title: { absolute: title }, description, robots: { index: false, follow: false },
    openGraph: { title, description, type: "website", siteName: biz || "Shubhora", images },
    twitter: { card: images.length ? "summary_large_image" : "summary", title, description, images: images.map((i) => i.url) },
  };
}

/** A customer's paper: "Tax Invoice MB/2026-27/12 — Asha Silk". No amount and no customer's name in it: a link is passed on, a chat is looked at. */
export async function paperPreview(ownerId: string, what: string, shop: string, about: { en: string; hi: string } = { en: "Open it to see it or save it as a PDF.", hi: "खोलकर देखें या PDF save करें।" }): Promise<Metadata> {
  const card = (await restAsService<{ username: string; language: string | null }[]>(`cards?owner_id=eq.${ownerId}&active=eq.true&order=created_at.asc&limit=1&select=username,language:data->>language`).catch(() => null))?.data?.[0];
  return sharePreview([what.trim(), shop].filter(Boolean).join(" — "), card?.language === "en" ? about.en : about.hi, shop, card?.username ?? "");
}
/** A link that opens nothing says nothing about any shop. */
export const NO_PAPER: Metadata = { title: "Not found", robots: { index: false, follow: false } };
