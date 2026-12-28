// The public card / website, shared by /c/<user> (home) and /c/<user>/<page> (every other page).
// Each page has its own address, title, description and structured data, so search engines index all of it.
// Canonical address: the owner's own domain when connected, else the white-label address, else Shubhora.
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { headers, cookies } from "next/headers";
import { getCardByUsername } from "@/lib/sample-data";
import { fetchCloudCard, cardUnknown, countCardView, getPublicSupabase, fetchCardExpired, fetchCardPaused, fetchCardTracking, fetchCardDomain, fetchCardOwnerUsername, findCardByLooseLink } from "@/lib/supabase/public";
import { CardPaused } from "@/components/card-paused";
import { CardPixels, PixelNotice } from "@/components/card-pixels";
import { CardAppBar } from "@/components/card-app-bar";
import { qrDataUrl } from "@/lib/qr";
import { CardView } from "@/components/card-view";
import { SiteView } from "@/components/site-view";
import { siteDesign } from "@/lib/site-style";
import { lookOf } from "@/lib/looks";
import { brandForHost } from "@/lib/brand";
import { soon } from "@/lib/last-good";
import { PLATFORM_HOSTS, SITE_URL } from "@/lib/site-url";
import { cut, productDescription, seoDescription, seoJsonLd, seoKeywords, seoTitle } from "@/lib/seo";
import { reviewMarkup, reviewStarsOn, type GoogleRating } from "@/lib/review-stars";
import type { Card, CardBlock, CardPage } from "@/lib/types";
import { isShubhoraCard } from "../../../../bridge/shubhora-kb.mjs";
import { recentUpdates } from "@/lib/site-server";
import { findProduct, isProductSlug, productPageOf } from "@/lib/product-page";
import { searchListed } from "@/lib/seo-urls";
import { shownCard } from "@/lib/site-catalog";
import { activeAdvanced, advancedItemStubs, findAdvancedItem, homeSlugOf, withAdvancedPages } from "@/lib/site-advanced";
import { publicCard, sitePending } from "@/lib/site-ready";
import { restAsService } from "@/lib/poster-server";
import { addonOn } from "@/lib/addons-server";
import { publicCatalogFor, publicRateFor } from "@/lib/jewellery-server";
import { packageOf, premiumTier } from "@/lib/site-tier";
import { withQuality } from "@/lib/site-quality";
import { legalPagesOn } from "@/lib/site-legal";
import { hasShubhoraPage, isShubhoraSellerCard, sellerDrawsPremium, shubhoraPage, withoutFreeCard, withoutShubhoraLeaks } from "@/lib/shubhora-page";

// The list each block kind is drawn from: an old or half-saved block without it would throw on `.map` in the renderers.
const BLOCK_LISTS: Partial<Record<CardBlock["kind"], string>> = {
  highlights: "items", services: "items", product: "items", testimonials: "items", faq: "items",
  gallery: "images", image: "images", carousel: "images", hours: "rows", compare: "rows",
};
const withLists = (b: CardBlock): CardBlock => {
  const key = BLOCK_LISTS[b.kind];
  return key && !Array.isArray((b as unknown as Record<string, unknown>)[key]) ? ({ ...b, [key]: [] } as CardBlock) : b;
};

// With a real database connected, the cloud is the only source of truth — a
// card that was deleted must 404, not silently fall back to built-in demo data.
export async function loadCard(username: string) {
  const cloud = await fetchCloudCard(username);
  // No answer from the database and no earlier copy of this card: "try again" (500), never "there is no such card" (404), which would also
  // take the website out of Google.
  if (!cloud && await cardUnknown(username)) throw new Error("The database gives no answer; this card could not be read.");
  const raw = cloud ?? (getPublicSupabase() ? null : getCardByUsername(username));
  // The stored JSON is read as it is: a row saved half-way (no pages, a page with no blocks, no links) must still open,
  // not answer 500 on `card.pages.find` / `card.links.find` further down.
  // The waiting time (src/lib/site-ready.ts): until the website's moment, visitors get the card; until the Premium design's, the basic website.
  const card: Card | null = raw ? publicCard({
    ...raw,
    pages: (Array.isArray(raw.pages) ? raw.pages : []).filter((p) => p && typeof p.slug === "string").map((p) => ({ ...p, blocks: (Array.isArray(p.blocks) ? p.blocks : []).filter(Boolean).map(withLists) })),
    links: Array.isArray(raw.links) ? raw.links : [],
    ...Object.fromEntries((["name", "company", "jobTitle", "tagline", "about"] as const).map((k) => [k, typeof raw[k] === "string" ? raw[k] : ""])),
  }) : null;
  // A Shubhora seller card does not draw a Premium spec left over from the business the card was before (31 Oct 2026: the Shubhora
  // posters drawn as a tailor's gallery) — but it does draw one made for the Shubhora card itself (sellerDrawsPremium, 12 Nov 2026).
  // A spec not drawn stays stored.
  const shown = card && card.site?.advanced && isShubhoraSellerCard(card) && !sellerDrawsPremium(card.site) ? { ...card, site: { ...card.site, advancedOn: false } } : card;
  // The ADVANCED website is a whole website: it adds the About and Gallery pages the card has the material for but no page of
  // (src/lib/site-advanced.ts), so each has its own address, title and description like any other page.
  return shown && activeAdvanced(shown.site, shown.username) ? withAdvancedPages(shown) : shown;
}

/** The product or service at this address: a product's own page, and on an advanced website a service's as well. */
const itemAt = (card: Card, slug?: string | null) => findProduct(card, slug) ?? (activeAdvanced(card.site, card.username) ? findAdvancedItem(card, slug) : null);

const pageOf = (card: Card, slug?: string | null): CardPage | null =>
  (slug ? card.pages.find((p) => p.slug === slug) : null) ?? null;

/** Where this card lives: the canonical origin+path of its home, and the base for page links on this host. */
/** The owner's id (service read; a failed lookup is null). Asked once per request: the title and the page both need it. */
export const ownerIdOf = cache((username: string): Promise<string | null> => soon(
  restAsService<{ owner_id: string }[]>(`cards?username=eq.${encodeURIComponent(username)}&select=owner_id&limit=1`).then((r) => r.data?.[0]?.owner_id ?? null), null));
const ownerPackageOf = cache((username: string) => soon(ownerIdOf(username).then(packageOf), null));
const ordersOnFor = cache((username: string): Promise<boolean> => soon(ownerIdOf(username).then((id) => (id ? addonOn(id, "orders") : false)), false));
const updatesOf = cache((username: string) => soon(ownerIdOf(username).then((id) => recentUpdates(username, 4, id)), []));

/**
 * Starts every database read a card page needs at the same time as the card itself (22 Dec 2026). The database is about 0.2 s away and
 * the reads used to wait for one another, 6–7 trips in a row (1.3–2 s before the first byte). Every one of these is kept for THIS request only
 * (React cache), so the code below asks as before and gets the answer already on its way: nothing is remembered between two
 * visits, and an owner's Save shows on the next one. None of them throws. A new read that needs only the username belongs here.
 */
const startReads = cache((username: string): void => {
  void fetchCloudCard(username);
  void fetchCardPaused(username);
  void fetchCardExpired(username);
  void fetchCardTracking(username);
  void fetchCardOwnerUsername(username);
  void fetchCardDomain(username);
  void ownerPackageOf(username);
  void ordersOnFor(username);
});

/** Premium features for this website (on Google and the AI search engines, installable as an app): the owner's package, lib/site-tier.ts. */
export async function premiumOf(username: string, site: unknown): Promise<boolean> {
  return premiumTier(site, username, await ownerPackageOf(username));
}

export async function addresses(card: Card) {
  const host = ((await headers()).get("host") ?? "").toLowerCase().split(":")[0];
  const onPlatform = !host || PLATFORM_HOSTS.has(host) || host.startsWith("localhost") || host === "127.0.0.1";
  const [brand, own] = await Promise.all([soon(brandForHost(host), null), fetchCardDomain(card.username)]);
  const home = own ? `https://${own}` : brand ? `https://${card.username}.${brand.baseDomain}` : `${SITE_URL}/c/${card.username}`;
  // Links between pages stay on the host the visitor is on.
  const linkBase = onPlatform ? `/c/${card.username}` : "";
  return { brand, home, linkBase };
}
const urlFor = (home: string, card: Card, page: CardPage | null) => (page && page.slug !== homeSlugOf(card) ? `${home}/${page.slug}` : home);

export async function cardMetadata(username: string, slug?: string | null): Promise<Metadata> {
  startReads(username);
  const card0 = await loadCard(username);
  // A Shubhora partner's title and description are the company's current words ("Website, Digital Card & AI"), as drawn on the page.
  // "Show prices: off" (site.catalog): the prices leave the card here, so the page's title, description and Google data carry none either.
  const card1 = card0 && isShubhoraSellerCard(card0) ? withoutFreeCard(card0, true) : card0;
  const card = card1 ? shownCard(card1) : card1;
  if (!card) {
    // A guessed link opens the one card it clearly means (also for the WhatsApp preview, which follows the redirect).
    const alt = await findCardByLooseLink(username);
    if (alt) redirect(`/c/${alt}${slug ? `/${slug}` : ""}`);
    return { title: "Card not found" };
  }
  // Paused (its year ended and was not renewed): kept out of search results until it is renewed.
  if (await fetchCardPaused(card.username)) {
    return { title: { absolute: `${card.lead === "business" && card.company ? card.company : card.name} — card paused` }, robots: { index: false, follow: false } };
  }
  // One product at its own address: its own title, its own description, its own picture in a share preview.
  const product = itemAt(card, slug);
  const page = product ? productPageOf(card, product) : pageOf(card, slug);
  const { brand, home } = await addresses(card);
  const updates = slug === "updates" && !page;
  const premium = await premiumOf(card.username, card.site);
  const business = (card.lead === "business" && card.company ? card.company : card.name).trim();
  // "Kaju Katli — ₹325 | Haldiram's, Dharuhera": the thing, the price, who sells it and where. The city is
  // dropped before the price, and the price before the name, when there is no room for all of it.
  const seller = [business, card.seo?.city].filter(Boolean).join(", ");
  const productTitle = () => {
    const name = product!.item.name.trim(), p = product!.item.price?.trim();
    for (const t of [`${name}${p ? ` — ${p}` : ""} | ${seller}`, `${name}${p ? ` — ${p}` : ""} | ${business}`, `${name} | ${business}`]) if (t.length <= 70) return t;
    return cut(`${name} | ${business}`, 70);
  };
  const title = product ? productTitle() : updates ? `Updates — ${business}` : seoTitle(card, page);
  const description = product
    ? productDescription(product.item, seller)
    : seoDescription(card, page);
  const url = product ? `${home}/${product.slug}` : urlFor(home, card, page);
  const productPic = product?.item.images?.[0] || product?.item.imageUrl;
  const ogImage = productPic && /^https?:\/\//.test(productPic)
    ? productPic
    : `${home.replace(/\/c\/[^/]+$/, "")}/c/${card.username}/opengraph-image`;
  return {
    title: { absolute: title },
    description,
    keywords: seoKeywords(card),
    alternates: { canonical: url },
    openGraph: {
      title, description, url, siteName: seoTitle(card).split(" – ")[0] || brand?.name || "Shubhora", type: "website", locale: "en_IN",
      images: [{ url: ogImage, width: 1200, height: 630, alt: card.company || card.name }],
    },
    twitter: { card: "summary_large_image", title, description, images: [ogImage] },
    // On Google: the Standard and the Premium website, once live (owner, 12 Nov 2026; lib/seo-urls.ts searchListed). A free card, a lapsed plan,
    // a website still in its first-day wait, a paused one and a demo account's stay out of search.
    robots: { index: card.active !== false && searchListed({ username: card.username, pages: card.pages, site: card.site }) && (premium || !product) && (!slug || !!page || updates) && !(await fetchCardExpired(card.username)), follow: true, "max-image-preview": "large", "max-snippet": -1 },
    // The business's own logo (or photo) as the tab icon of its card and website.
    ...((card.site?.logoUrl || card.avatarUrl || "").startsWith("https://") ? { icons: { icon: card.site?.logoUrl || card.avatarUrl! } } : {}),
    // The Premium website is installable as the business's own app (owner, 31 Oct 2026): its manifest and Apple's home-screen icon.
    // Now for every Premium website, whichever design it wears (owner, 15 Nov 2026: "premium progressive rahegi, app download ka option").
    ...(premium ? {
      manifest: `/c/${card.username}/manifest.webmanifest`,
      appleWebApp: { capable: true, title: (card.company || card.name || "").slice(0, 30), statusBarStyle: "default" as const },
      icons: { ...((card.site?.logoUrl || card.avatarUrl || "").startsWith("https://") ? { icon: card.site?.logoUrl || card.avatarUrl! } : {}), apple: `/c/${card.username}/app-icon?s=180` },
    } : {}),
    ...(card.seo?.googleVerify ? { verification: { google: card.seo.googleVerify.replace(/^.*content="([^"]+)".*$/, "$1").trim() } } : {}),
  };
}

export async function CardPageView({ username, slug, viewParam, googleShown }: { username: string; slug?: string | null; viewParam?: string; /** The page shows the Google rating (an area page, lib/area-pages.ts): its stars may then carry it. */ googleShown?: GoogleRating | null }) {
  startReads(username);
  // The website's recent posters (two reads after the owner's id), unless the card itself is asked for. A phone too: a Premium website opens on it.
  if (viewParam !== "card") void updatesOf(username);
  const stored0 = await loadCard(username);
  if (!stored0) {
    const alt = await findCardByLooseLink(username);
    if (alt) redirect(`/c/${alt}${slug ? `/${slug}` : ""}`);
    notFound();
  }
  // A shop with Orders · Silai switched on (owner, 14 Nov 2026): its website's footer carries "Staff login" for the job cards. Read for this
  // request only (never stored on the card); a failed lookup simply leaves the link out.
  const ownerId = await ownerIdOf(username);
  const ordersOn = await ordersOnFor(username);
  // A Premium website (lib/site-tier.ts) carries its Premium features (Get our app, the AI chat) whichever design it wears; for this request only, like staffLogin.
  const appOn = premiumTier(stored0.site, username, await ownerPackageOf(username));
  // Always written here (true or false), so a value saved on the card itself is never what decides.
  // A shop with Shubhora Jewellery shows today's rate (Jewellery → Settings → "Show today's rate"); for this request only, like staffLogin.
  // …but only on a jeweller's own card (owner, 25 Nov 2026: "koi site mix nahi honi chahiye"): one account can run Shubhora Jewellery and
  // also a card for another business (a saree shop showed 24K / silver rates under its banner). A card whose trade is not jewellery, and
  // whose name and title say nothing of gold, shows neither the rate nor the jewellery stock.
  const jewelCard = (() => {
    const k = (stored0.seo?.categoryKey ?? "").trim().toLowerCase();
    if (k === "jewellery") return true;
    const words = [stored0.company, stored0.jobTitle, stored0.name, stored0.seo?.category].filter(Boolean).join(" ");
    return /jewel|gold|silver|sonar|sunar|सुनार|ज्वेल|सोना|चाँदी|चांदी/i.test(words) && (!k || !/garments|textile|tailor|boutique|saree/.test(k));
  })();
  const jewelRate = await (async () => {
    try { return jewelCard && ownerId && (await addonOn(ownerId, "jewellery")) ? await publicRateFor(ownerId) : null; } catch { return null; }
  })();
  const stored1: Card = stored0.site ? { ...stored0, site: { ...stored0.site, staffLogin: ordersOn, premiumOn: appOn, legalOn: legalPagesOn() } as Card["site"] } : stored0;
  const jewelCatalog = await (async () => {
    try { return jewelCard && ownerId && (await addonOn(ownerId, "jewellery")) ? await publicCatalogFor(ownerId, 12) : null; } catch { return null; }
  })();
  const stored: Card = { ...stored1, jewelRate, jewelCatalog };
  // The Shubhora strip's "Know more" opens the owner's Shubhora page: a "Both" card carries it already; every other
  // card gets it here, for this request only, hidden from the tab row (owner's call, 2 Oct 2026).
  const shPage = hasShubhoraPage(stored) ? null : shubhoraPage({ visible: false });
  // Every card that is the owner's own business ("both" included) shows Shubhora on the bottom strip only; the
  // cleanup takes any Shubhora material off its visible pages (owner's call, 2 Oct 2026). A partner's card whose
  // whole business IS Shubhora is left as it is.
  const withPage: Card = shPage ? { ...stored, pages: [...stored.pages, shPage] } : stored;
  const seller = isShubhoraSellerCard(stored);
  // The website check's safe fixes (lib/site-quality.ts): e.g. no map for an "All India" address. Drawing only, nothing saved changes.
  // ("Show prices: off", site.catalog: the prices leave the card here too, so the page's Google data carries none.)
  const card: Card = shownCard(withQuality(withoutFreeCard(seller ? withPage : withoutShubhoraLeaks(withPage), seller)));
  // The V-Card's year ended more than 7 days ago with no renewal and no paid plan: "Card renew karein" instead of the
  // card, on every page and view of it (owner's call, 27 Sep 2026). Renewing brings everything back at once.
  // Everything the page needs from the database is asked at once (it used to be asked one after another — about 4 seconds a visit).
  const pausedP = fetchCardPaused(card.username);
  const addrP = addresses(card);
  const expiredP = fetchCardExpired(card.username);
  const trackingP = fetchCardTracking(card.username);
  const ownerP = fetchCardOwnerUsername(card.username);
  if (await pausedP) {
    const { brand } = await addrP;
    const joinHandle = brand ? null : await ownerP;
    const business = card.lead === "business" && !!card.company;
    return (
      <CardPaused
        name={business ? card.company : card.name}
        subtitle={business ? card.jobTitle : [card.jobTitle, card.company].filter(Boolean).join(" · ")}
        avatarUrl={card.avatarUrl || undefined} square={card.avatarShape === "square"}
        renewUrl={`${SITE_URL}/poster/plan?renew=card`}
        joinHref={joinHandle ? `/signup?by=${encodeURIComponent(joinHandle)}` : null}
      />
    );
  }
  const product = itemAt(card, slug);
  const page = product ? productPageOf(card, product) : pageOf(card, slug);
  const adv = !!activeAdvanced(card.site, card.username);

  void Promise.resolve(countCardView(username)).catch(() => undefined);   // counted, not waited for

  const hdrs = await headers();
  const { brand, home, linkBase } = await addrP;
  // Website mode: one link, two looks — phones get the card, desktops the full
  // website; ?view=site|card forces either (used by previews and the footer link).
  const mobile = /Mobi|Android|iPhone|iPad|iPod/i.test(hdrs.get("user-agent") ?? "");
  // Free plan (or lapsed): the card stays online (its first year free, then ₹1,499 a year — see fetchCardPaused above);
  // the full website and the AI chat need the plan.
  const expired = await expiredP;
  // Free or paid, one link, two looks: phones get the card, computers the website (owner's call, 3 Oct 2026: the
  // free website is a real website — it wears a FREE strip on top and bottom, Premium wears none).
  // The Story look is built for phones (docs/website-looks-v2.md §3.3; owner's call, 5 Oct 2026: "phone par story
  // website khule"): a phone gets the website itself then, not the card. ?view=card still opens the card.
  const story = card.site?.style?.blueprint === "story";
  // An ADVANCED website (Rs 5,999) is built for the phone as much as the desktop (owner, 16 Oct 2026): a phone gets it too.
  // The free plan is the digital card only — for EVERY account, partners' Shubhora pages and websites made before included (owner,
  // 2 Nov 2026: "free me website nahi banegi, kisi ki bhi"). A paid plan (or a white-label brand) shows the website.
  const siteAllowed = (!expired || !!brand) && !sitePending(stored.site);
  // On the member's own domain (proxy.ts sets x-own-domain) the plain address is the website on every screen, a phone too;
  // ?view=card (kept for the visit in the "sv" cookie) is the card (owner, 23 Oct 2026).
  const ownDomain = hdrs.get("x-own-domain") === "1";
  // The kept choice only for the pages inside (a card's tabs carry no ?view); the plain home address is always the website.
  const kept = ownDomain && slug ? (await cookies()).get("sv")?.value : undefined;
  const asked = viewParam === "card" || viewParam === "site" ? viewParam : kept === "card" || kept === "site" ? kept : undefined;
  const view = asked === "card" ? "card" : asked === "site" ? (siteAllowed ? "site" : "card") : siteAllowed && card.site?.enabled && (!mobile || story || adv || ownDomain) ? "site" : "card";
  const freeSite = view === "site" && expired && !brand;
  const tracking = await trackingP;
  const joinHandle = brand ? null : await ownerP;
  const tracked = Boolean(tracking && Object.values(tracking).some(Boolean));
  // "Aapko ye V-Card kaisa laga?" strip → the same joining link: Shubhora partner cards only (owner's call, 27 Sep 2026).
  const nudge = !!joinHandle && isShubhoraCard(card);
  // The Shubhora strip: on every free card, and on a paid card whose owner also sells Shubhora ("Both" — the card
  // carries the Shubhora page). Never on a white-label partner's card.
  // A "Both" card always carries it, with the owner's own handle when the partner link cannot be looked up.
  const both = hasShubhoraPage(stored) && !seller;
  const by = joinHandle ?? (both ? card.username : null);
  const shubhora = by && !brand && (expired || both)
    ? { joinHref: `/signup?by=${encodeURIComponent(by)}`, moreHref: `${linkBase}/shubhora`, free: expired }
    : null;

  const shareUrl = home;
  const qr = await qrDataUrl(shareUrl, card.themeColor);
  // The AI assistant's instructions stay on the server (the chat route reads them itself).
  // A product's page is added to the card for this request only, and kept out of the menu — the visitor came
  // to it from a product card or from search, and the rest of the site stays where it was.
  // The advanced website holds a hidden stub page per item instead, so every item opens without a reload (advancedItemStubs).
  const itemStubs = adv ? advancedItemStubs(card) : [];
  const pub = adv
    ? { ...card, botPersona: undefined, botKnowledge: undefined, botFollow: undefined, botRules: undefined, pages: [...card.pages, ...itemStubs] }
    : product
      ? { ...card, botPersona: undefined, botKnowledge: undefined, botFollow: undefined, botRules: undefined, pages: [...card.pages, page!] }
      : { ...card, botPersona: undefined, botKnowledge: undefined, botFollow: undefined, botRules: undefined };
  const ld = <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(seoJsonLd(card, { url: product ? `${home}/${product.slug}` : urlFor(home, card, page), homeUrl: home, page, product: product?.item, stars: reviewStarsOn() ? reviewMarkup(card, { google: googleShown, googleShown: !!googleShown }) : null })).replace(/</g, "\\u003c") }} />;
  // "updates" is the website's own page (recent posters), not one of the card's pages.
  const initialPage = page?.slug ?? (slug === "updates" ? "updates" : undefined);
  // A product page only exists on the website; a phone visitor is shown the products page of the card.
  if (product && view !== "site") return <CardPageView username={username} slug={product.page} viewParam={viewParam} />;

  if (view === "site") {
    // The two first-paint fonts (docs/premium-look.md §2.1): the display face and the text file of the site's set.
    // React hoists these <link>s into <head>. The preview iframe renders from localStorage and keeps its in-body faces.
    const preload = siteDesign(card, lookOf(card.template)).fonts.preload;
    return (
      <>
        {preload.map((href) => <link key={href} rel="preload" as="font" type="font/woff2" href={href} crossOrigin="anonymous" />)}
        {ld}
        <CardAppBar />
        {tracking && <CardPixels {...tracking} />}
        {freeSite && (
          <a href={joinHandle ? `/signup?by=${encodeURIComponent(joinHandle)}` : "/signup"} className="sticky top-0 z-50 flex items-center justify-center gap-2 bg-[#12144a] px-4 py-1.5 text-center text-[12px] text-white">
            <span>Website + digital card by <b>Shubhora</b> · make yours →</span>
          </a>
        )}
        {freeSite && story && <style>{`.site{--site-top:30px}`}</style>}
        <SiteView card={pub} qr={qr} brand={brand} shareUrl={shareUrl} free={expired} initialPage={initialPage} linkBase={linkBase} joinHandle={joinHandle} nudge={nudge} shubhora={shubhora} updates={card.site?.hidden?.includes("updates") ? [] : await updatesOf(card.username)} unlisted={adv ? itemStubs.map((p) => p.slug) : product ? [page!.slug] : []} />
        <PixelNotice active={tracked} />
      </>
    );
  }

  return (
    // Mobile: full-bleed so the banner starts at the very top edge; the
    // comfortable frame returns from the sm breakpoint up.
    <div className="flex-1 pt-0 px-0 pb-8 sm:pt-8 sm:px-4" style={{ background: "var(--bg)" }}>
      {ld}
      <CardAppBar />
      {tracking && <CardPixels {...tracking} />}
      <CardView card={pub} qr={qr} brand={brand} expired={expired} shareUrl={shareUrl} initialPage={initialPage} linkBase={linkBase} joinHandle={joinHandle} nudge={nudge} shubhora={shubhora} />
      <PixelNotice active={tracked} />
    </div>
  );
}
