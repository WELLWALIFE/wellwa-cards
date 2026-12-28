// Website generator: the paid "Improve with AI" writes better words for the card the owner already has and
// MERGES them in — it never replaces pages. Prices, specs, photos, the gallery, hours, the offer and the full
// address stay exactly as the owner saved them; only empty text is filled, an About page is added and the hero
// wording is refreshed. One Gemini call for the copy; the page/block structure is the owner's.
import { aiImage, storeImage } from "@/lib/media/ai-image";
import { textSlotTarget, withPhotos } from "./slot-target";
import { picUrl } from "./pic-url";
import { withNewPage, NEW_PAGE_LINE, withPageOps } from "./site-header";
import { numberCheck } from "@/lib/card-ai";
import { findTemplate } from "@/lib/template-catalog";
import { readReference, type Reference } from "@/lib/reference-site";
import { cleanStyle, lookIsBlank, styleFromLook, styleFromReference } from "@/lib/site-style";
import { cleanHome } from "@/lib/site-home";
import type { SiteHome, SiteStyle } from "@/lib/types";
import { loadProducts } from "@/lib/card-inputs";
import { restAsService } from "@/lib/poster-server";
import { SITE_URL } from "@/lib/social-server";
import { syncCardDomain } from "@/lib/own-domain";
import type { SavedProduct } from "@/lib/card-facts";
import { currentNotes } from "../../bridge/card-digest.mjs";
import type { Card, CardBlock, CardPage, ProductItem } from "@/lib/types";
import { specFromRef } from "@/lib/site-reference";
import { cleanSeed, homeSlugOf } from "@/lib/site-advanced";
import { putOn } from "@/lib/card-designs";
import { cutSentence } from "@/lib/cut";
import { bannerFocus } from "@/lib/media/photo-focus";
import { draftsForSave } from "@/lib/site-drafts";
import { cleanTaste } from "@/lib/site-taste";
import { cleanBooking } from "@/lib/site-booking";
import { cleanModules } from "@/lib/site-modules";

const uid = () => Math.random().toString(36).slice(2, 10);
const abs = (u: string) => (u.startsWith("http") ? u : `${SITE_URL}${u}`);

export type CardRow = { id: string; username: string; owner_id: string; data: Card };
export async function myCards(userId: string): Promise<CardRow[]> {
  const d = (await restAsService<CardRow[]>(`cards?owner_id=eq.${userId}&order=created_at.desc&select=id,username,owner_id,data`)).data;
  return Array.isArray(d) ? d : [];
}
/** The chosen card (must be the caller's), else their newest one. */
export async function myCard(userId: string, cardId?: string): Promise<CardRow | null> {
  const all = await myCards(userId);
  return (cardId ? all.find((c) => c.id === cardId) : undefined) ?? all[0] ?? null;
}

type Profile = { id: string; name: string; tagline: string | null; phone: string | null; city: string | null; photo_url: string | null; logo_url: string | null; lang: string; persona: string };
type Review = { customer_name: string; text: string; rating: number; city: string };

async function gather(userId: string, trade?: string) {
  const list = <T,>(x: unknown): T[] => (Array.isArray(x) ? (x as T[]) : []);
  const profiles = list<Profile>((await restAsService(`poster_profiles?user_id=eq.${userId}&order=is_default.desc,created_at&select=id,name,tagline,phone,city,photo_url,logo_url,lang,persona`)).data);
  const profile = profiles[0] ?? null;
  // The same product rows the V-Card uses: price, MRP, brand and the photos in studio-first order.
  const own = await loadProducts(userId, trade);
  if (!own) throw new Error("the products could not be read");   // nothing written yet: the route gives the credits back
  const { products } = own;
  const reviews = list<Review>((await restAsService(`poster_testimonials?user_id=eq.${userId}&approved=eq.true&order=created_at.desc&limit=8&select=customer_name,text,rating,city`)).data);
  // Daily posters are dated and watermarked, so they are never put in the website gallery.
  return { profile, products, reviews };
}

type Copy = {
  hero: { headline: string; sub: string; cta: string };
  about: { title: string; body: string };
  products: { name: string; desc: string; features: string[]; badge?: string }[];
  services: { name: string; desc: string }[];
  faq: { q: string; a: string }[];
  seoTitle: string; seoDescription: string; contactNote: string;
};
const LANG: Record<string, string> = { en: "simple Indian English", hi: "Hindi (Devanagari)", hinglish: "Hinglish (Hindi in Roman letters)" };

async function writeCopy(card: Card, g: Awaited<ReturnType<typeof gather>>, lang: string, ref?: Reference | null): Promise<Copy> {
  const key = process.env.GEMINI_API_KEY; if (!key) throw new Error("AI not configured");
  const p = g.profile;
  const biz = card.company || p?.tagline || card.name || p?.name || "the business";
  const prompt = `You are a web copywriter for small Indian businesses. Write the website copy for "${biz}" in ${LANG[lang] ?? LANG.hinglish}. Return ONLY JSON.

BUSINESS
Name: ${card.name || p?.name || ""} | Business/brand: ${biz} | Role/tagline: ${card.jobTitle || p?.tagline || ""} | City: ${p?.city || ""}
Existing about text: ${card.about || "(none)"}
Facts / FAQ / prices the owner wrote (use ONLY these facts, never invent prices, claims or numbers): ${currentNotes(card).slice(0, 2500) || "(none)"}
Products: ${g.products.length ? g.products.map((x) => `${x.name}${x.price ? ` (₹${x.price})` : ""}${x.offer ? ` (offer: ${x.offer})` : ""} — ${x.benefits.slice(0, 5).join("; ")}`).join("\n") : "(none)"}
Customer reviews: ${g.reviews.length ? g.reviews.map((r) => `${r.customer_name} (${r.rating}★): ${r.text}`).join("\n") : "(none)"}
${ref ? `
REFERENCE WEBSITE the owner likes (${ref.url}) — use it ONLY as inspiration for tone, the kind of sections and how headings are phrased.
Never copy its sentences, brand names, prices, numbers or claims; every fact must come from BUSINESS above.
${ref.summary}
` : ""}
JSON shape:
{"hero":{"headline":"<max 8 words, benefit-led>","sub":"<1-2 sentences, max 30 words>","cta":"<button text, max 4 words, e.g. WhatsApp par baat karein>"},
 "about":{"title":"<max 5 words>","body":"<2 short paragraphs, 60-110 words total, first person plural>"},
 "products":[{"name":"<EXACT product name from the list>","desc":"<max 25 words>","features":["<2-4 words>","...","..."],"badge":"<optional, e.g. Bestseller, or empty>"}],
 "services":[{"name":"","desc":"<max 20 words>"}],
 "faq":[{"q":"","a":"<max 35 words>"}],
 "seoTitle":"<max 60 chars>","seoDescription":"<max 155 chars>","contactNote":"<1 sentence inviting WhatsApp/call>"}
Rules: exactly one products entry per listed product (same name). services ONLY when there are no products AND the facts above name the services — otherwise []. faq: up to 5 questions that the facts above actually answer; if the facts answer none, return []. Never invent a question or an answer. Truthful — no medical/cure claims, no guaranteed income, no invented prices or discounts. Write any price the owner gave with the ₹ sign.`;
  const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent", { method: "POST", headers: { "x-goog-api-key": key, "Content-Type": "application/json" }, body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json", temperature: 0.6, maxOutputTokens: 2500 } }) });
  const j = await r.json().catch(() => ({}));
  const raw = JSON.parse(j.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}");
  const S = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
  const P = (v: unknown, n: number) => cutSentence(String(v ?? "").trim(), n);
  const strs = (a: unknown, n: number, len: number) => (Array.isArray(a) ? a.filter((x): x is string => typeof x === "string" && x.trim().length > 0).map((x) => x.trim().slice(0, len)).slice(0, n) : []);
  // The same number check the free V-Card uses: a year, a count, a price or a "since" the owner never gave is
  // an invented fact, and this is a real business's public website. Sentences carrying one are dropped.
  const { backed, keep } = numberCheck([
    card.name, p?.name, biz, card.jobTitle, p?.tagline, p?.city, card.about, currentNotes(card),
    ...g.products.map((x) => [x.name, x.price, x.mrp, x.offer, x.benefits.join(" ")].filter(Boolean).join(" ")),
    ...g.reviews.map((r) => `${r.customer_name} ${r.rating} ${r.text}`),
  ].filter(Boolean).join(" "));
  const headline = S(raw.hero?.headline, 80);
  const cta = S(raw.hero?.cta, 30);
  const aboutBody = P(raw.about?.body, 900);
  // An empty reply is still a failed call (the owner paid for this one). A reply whose headline or about text
  // was emptied by the number check is NOT: those two fall back to the owner's own words below.
  if (!headline || !aboutBody) throw new Error("AI copy incomplete");
  const copy: Copy = {
    hero: {
      headline: backed(headline) ? headline : S(card.tagline || card.company || card.name || biz, 80),
      sub: keep(P(raw.hero?.sub, 220)),
      cta: backed(cta) ? cta : "",
    },
    about: { title: S(raw.about?.title, 40) || "About", body: keep(aboutBody) || S(card.about, 900) },
    products: (Array.isArray(raw.products) ? raw.products : []).map((x: Record<string, unknown>) => {
      const badge = S(x.badge, 20);
      return { name: S(x.name, 60), desc: keep(P(x.desc, 200)), features: strs(x.features, 4, 40).filter(backed), badge: backed(badge) ? badge : "" };
    }).filter((x: { name: string }) => x.name),
    services: (Array.isArray(raw.services) ? raw.services : []).map((x: Record<string, unknown>) => ({ name: S(x.name, 60), desc: keep(P(x.desc, 160)) })).filter((x: { name: string }) => x.name && backed(x.name)).slice(0, 6),
    faq: (Array.isArray(raw.faq) ? raw.faq : []).map((x: Record<string, unknown>) => ({ q: S(x.q, 120), a: P(x.a, 300) })).filter((x: { q: string; a: string }) => x.q && x.a && backed(`${x.q} ${x.a}`)).slice(0, 5),
    seoTitle: backed(S(raw.seoTitle, 70)) ? S(raw.seoTitle, 70) : "", seoDescription: keep(P(raw.seoDescription, 160)), contactNote: keep(P(raw.contactNote, 160)),
  };
  // Last resort, so a number check never costs the owner a paid job: words built by code from the facts.
  if (!copy.hero.headline) copy.hero.headline = S(biz, 80);
  if (!copy.about.body) copy.about.body = `${[biz, card.jobTitle || p?.tagline, p?.city].filter(Boolean).join(" — ")}.`;
  return copy;
}

export type GenerateOptions = { photos?: number; reference?: Reference | null; details?: string };

/**
 * The only two AI photos the website uses. Both are deliberately impersonal: an invented "owner", "team" or
 * "the shop of <business>" would be a fake person and a fake place on a real business's website.
 */
const PHOTO_PROMPT = {
  hero: (job: string) => `Wide, softly blurred ambience photograph suggesting a ${job} in India — surfaces, light and colour only. No people, faces or hands, no text, no logos, no brand names, not a specific shop.`,
  about: (job: string) => `Close-up still-life photograph of everyday tools or materials of a ${job}, soft light. No people, no text, no logos, no brand names.`,
};
const jobOf = (card: Card, tagline?: string | null) => card.jobTitle || card.company || tagline || card.name || "small business";

/** AI photos for the website: the top banner and the About section. Nothing else. */
async function makePhotos(userId: string, count: number, card: Card, g: Awaited<ReturnType<typeof gather>>) {
  const job = jobOf(card, g.profile?.tagline);
  const slots = ([
    { key: "hero", ratio: "16:9", prompt: PHOTO_PROMPT.hero(job) },
    { key: "about", ratio: "4:3", prompt: PHOTO_PROMPT.about(job) },
  ] as const).slice(0, Math.max(0, count));
  const made = await Promise.all(slots.map(async (sl) => {
    const png = await aiImage(sl.prompt, sl.ratio);
    const url = png ? await storeImage(userId, `site-${sl.key}`, png) : null;
    return url ? { key: sl.key as string, url } : null;
  }));
  return { wanted: slots.length, photos: made.filter((x): x is { key: string; url: string } => !!x) };
}

type AboutBlock = Extract<CardBlock, { kind: "about" }>;
const isAbout = (b: CardBlock): b is AboutBlock => b.kind === "about";

/** A saved product → a website product card, with the owner's own price, MRP and photos. */
function toItem(pr: SavedProduct, c: Copy["products"][number] | undefined, lang: string): ProductItem {
  const images = pr.images.map(abs);
  return {
    name: pr.name,
    imageUrl: images[0],
    images,
    price: pr.price || undefined,
    mrp: pr.mrp || undefined,
    desc: c?.desc || pr.benefits[0] || "",
    // The owner's own benefit lines always win; the AI's are only for a product they wrote nothing about.
    features: pr.benefits.length ? pr.benefits.slice(0, 4) : c?.features ?? [],
    specs: pr.brand ? [{ label: "Brand", value: pr.brand }] : [],
    badge: pr.offer ? pr.offer.slice(0, 20) : undefined,
    ctaLabel: lang === "en" ? "Order on WhatsApp" : lang === "hi" ? "WhatsApp पर ऑर्डर करें" : "WhatsApp par order karein",
    ...(pr.from ? { from: pr.from } : {}),
  };
}

/**
 * Paid "Improve with AI": better words merged into the card the owner already has.
 * What is NEVER touched: product prices, MRP, specs, images and badges; gallery, hours, location, offer, image,
 * carousel, video, pdf and cta blocks; site.logoUrl, hidden and templateKey.
 */
export async function generateSite(userId: string, langOverride?: string, cardId?: string, opts: GenerateOptions = {}): Promise<{ card: Card; photosWanted: number; photosMade: number }> {
  const row = await myCard(userId, cardId);
  if (!row) throw new Error("NO_CARD");
  // The owner's own description (from the form) becomes the card's business knowledge: the AI writes from it now,
  // and the card chat / WhatsApp assistant answer from it later.
  const card = opts.details && opts.details.trim() ? { ...row.data, botKnowledge: opts.details.trim().slice(0, 4000) } : row.data;
  const g = await gather(userId, card.seo?.categoryKey || undefined);
  const lang = langOverride && LANG[langOverride] ? langOverride : (card.language && LANG[card.language] ? card.language : g.profile?.lang === "en" ? "en" : g.profile?.lang === "hi" ? "hi" : "hinglish");
  const copy = await writeCopy(card, g, lang, opts.reference);
  const shots = opts.photos ? await makePhotos(userId, opts.photos, card, g) : { wanted: 0, photos: [] };
  const shot = (k: string) => shots.photos.find((x) => x.key === k)?.url;
  const p = g.profile;
  const copyFor = (name: string) => copy.products.find((x) => x.name.trim().toLowerCase() === name.trim().toLowerCase());

  // The owner's pages are the starting point — this is a merge, not a rebuild.
  const pages: CardPage[] = structuredClone(card.pages ?? []);

  // 1. Products already on the card: fill an empty description or feature list, nothing else.
  let hasProductBlock = false;
  for (const pg of pages) {
    for (const b of pg.blocks) {
      if (b.kind !== "product") continue;
      hasProductBlock = true;
      for (const it of b.items) {
        const c = copyFor(it.name);
        if (!c) continue;
        if (!(it.desc ?? "").trim() && c.desc) it.desc = c.desc;
        if (!(it.features ?? []).length && c.features.length) it.features = c.features;
      }
    }
  }

  // 2. No product block at all, but the owner has products: give the website a products page.
  if (!hasProductBlock && g.products.length) {
    const items = g.products.map((pr) => toItem(pr, copyFor(pr.name), lang));
    const homeAt = pages.findIndex((pg) => pg.slug === "home");
    pages.splice(homeAt < 0 ? pages.length : homeAt + 1, 0, {
      id: uid(), slug: "products", label: "Products",
      blocks: [{ id: uid(), kind: "product", title: lang === "en" ? "Our products" : "Hamare products", items }],
    });
  }

  // 3. Real customer reviews, only when the card does not show any yet.
  const home = pages.find((pg) => pg.slug === "home") ?? pages[0];
  const hasReviews = pages.some((pg) => pg.blocks.some((b) => b.kind === "testimonials" && b.items.length > 0));
  if (home && !hasReviews && g.reviews.length) {
    const block: CardBlock = {
      id: uid(), kind: "testimonials", title: lang === "en" ? "What customers say" : "Customers kya kehte hain",
      items: g.reviews.slice(0, 5).map((r) => ({ name: r.city ? `${r.customer_name}, ${r.city}` : r.customer_name, text: r.text, rating: r.rating })),
    };
    const at = home.blocks.findIndex((b) => b.kind === "contact" || b.kind === "appointment");
    home.blocks.splice(at < 0 ? home.blocks.length : at, 0, block);
  }

  // 4. The About story: update the About page if there is one, else add one.
  const aboutShot = shot("about");
  const aboutPage = pages.find((pg) => pg.slug === "about");
  if (aboutPage) {
    const b = aboutPage.blocks.find(isAbout);
    if (b) {
      b.title = copy.about.title || b.title;
      b.body = copy.about.body || b.body;
      if (aboutShot) b.imageUrl = aboutShot;
    } else {
      aboutPage.blocks.unshift({ id: uid(), kind: "about", title: copy.about.title, body: copy.about.body, ...(aboutShot ? { imageUrl: aboutShot } : {}) });
    }
  } else {
    const oldImage = pages.flatMap((pg) => pg.blocks).find(isAbout)?.imageUrl;
    const hasFaq = pages.some((pg) => pg.blocks.some((b) => b.kind === "faq"));
    const image = aboutShot ?? oldImage;
    const blocks: CardBlock[] = [
      { id: uid(), kind: "about", title: copy.about.title, body: copy.about.body, ...(image ? { imageUrl: image } : {}) },
      ...(copy.faq.length >= 2 && !hasFaq ? [{ id: uid(), kind: "faq" as const, title: "FAQ", items: copy.faq }] : []),
    ];
    let at = pages.findIndex((pg) => pg.slug === "home");
    at = at < 0 ? 0 : at + 1;
    const cat = pages.findIndex((pg) => pg.slug === "products" || pg.slug === "services");
    if (cat >= 0) at = Math.max(at, cat + 1);
    pages.splice(at, 0, { id: uid(), slug: "about", label: "About", blocks });
  }

  const heroImage = shot("hero") ?? card.site?.hero?.imageUrl ?? (g.products[0]?.images[0] ? abs(g.products[0].images[0]) : p?.logo_url ? abs(p.logo_url) : undefined);
  const next: Card = {
    ...card,
    id: row.id, username: row.username,
    about: card.about || copy.about.body,
    tagline: card.tagline || copy.hero.headline,
    seoTitle: copy.seoTitle || card.seoTitle, seoDescription: copy.seoDescription || card.seoDescription,
    language: lang,
    pages,
    site: {
      ...(card.site ?? {}),
      enabled: true,
      hero: {
        headline: card.site?.hero?.headline || card.company || card.name,
        sub: copy.hero.sub || card.site?.hero?.sub || "",
        ...(heroImage ? { imageUrl: heroImage } : {}),
        ...(copy.hero.cta || card.site?.hero?.ctaLabel ? { ctaLabel: copy.hero.cta || card.site?.hero?.ctaLabel } : {}),
      },
      generatedAt: new Date().toISOString(),
      // "Make it like this website": its colours, fonts and hero layout come along (never its words or facts).
      ...(opts.reference?.style ? { style: { ...(card.site?.style ?? {}), ...styleFromReference(opts.reference.style) }, reference: { url: opts.reference.url, at: new Date().toISOString() } } : {}),
    },
  };
  const r = await restAsService(`cards?id=eq.${row.id}&owner_id=eq.${userId}`, { method: "PATCH", body: JSON.stringify({ data: next, about: next.about, company: next.company, tagline: next.tagline }) });
  if (!r.ok) throw new Error(r.text.slice(0, 200) || "save failed");
  return { card: next, photosWanted: shots.wanted, photosMade: shots.photos.length };
}

/** Art we generated for a template — not a photo the owner uploaded. */
const isOurArt = (url: string) => /^(?:https?:\/\/[^/]+)?\/(?:art|wellwa)\//i.test(url);

/**
 * Free "Change the look": colours and layout only. The owner's pages, products, prices, photos and text stay.
 * A company's own design (e.g. Wellwa) is different: it ships that company's real pages, so it still replaces them.
 */
export async function applySiteTemplate(userId: string, key: string, cardId?: string): Promise<Card> {
  const row = await myCard(userId, cardId);
  if (!row) throw new Error("NO_CARD");
  const t = findTemplate(key);
  if (!t || key === "blank") throw new Error("Template not found");
  const cur = row.data; const tpl = t.data;
  // The owner's own cover photo always wins; a generated art cover may be swapped for the new look's cover.
  const ownCover = cur.coverUrl && !isOurArt(cur.coverUrl) ? cur.coverUrl : "";
  const next: Card = t.brand
    ? {
      ...cur,
      id: row.id, username: row.username,
      pages: tpl.pages.map((pg) => ({ ...pg, id: uid(), blocks: pg.blocks.map((b) => ({ ...b, id: uid() })) })),
      themeColor: tpl.themeColor || cur.themeColor,
      template: tpl.template ?? cur.template,
      coverUrl: cur.coverUrl || tpl.coverUrl,
      tagline: cur.tagline || tpl.tagline,
      about: cur.about || tpl.about,
      botPersona: cur.botPersona || tpl.botPersona,
      site: { ...(cur.site ?? {}), enabled: true, hero: { headline: cur.company || cur.name || tpl.company, sub: cur.tagline || tpl.tagline || "", imageUrl: cur.site?.hero?.imageUrl || tpl.coverUrl }, generatedAt: cur.site?.generatedAt, templateKey: key },
    }
    : {
      ...cur,
      id: row.id, username: row.username,
      themeColor: tpl.themeColor || cur.themeColor,
      avatarColor: tpl.avatarColor || cur.avatarColor,
      template: tpl.template ?? cur.template,
      coverUrl: ownCover || tpl.coverUrl || cur.coverUrl,
      site: {
        ...(cur.site ?? {}),
        enabled: true,
        hero: cur.site?.hero ?? { headline: cur.company || cur.name, sub: cur.tagline || "" },
        templateKey: key,
        // A template that carries its own design (blueprint, palette, fonts, hero, section order) brings it along;
        // the owner's words, photos and numbers stay.
        ...(tpl.site?.style ? { style: tpl.site.style } : {}),
        ...(tpl.site?.home ? { home: tpl.site.home } : {}),
        // A complete website (template-sites.ts) wears a whole-page design: the finished designs are open to every website package
        // (owner, 15 and 20 Nov 2026). The words, photos and prices stay the owner's.
        ...(t.full && tpl.site?.advanced ? { advanced: { ...tpl.site.advanced, seed: cleanSeed(`${cur.company || cur.name}|${cur.username ?? ""}|${tpl.site.advanced.seed.replace(/^.*\|(?=fix:)/, "")}`) }, advancedOn: true } : {}),
      } as Card["site"],
    };
  // Put on as any other design is: what the owner took off Home stays off, their own sections keep their place, the words stay, and the
  // design the website wore is remembered (lib/card-designs.ts).
  if (!t.brand && t.full && next.site?.advanced) {
    const now = (putOn(cur, next.site.advanced).site ?? {}) as Record<string, unknown>;
    next.site = { ...next.site, ...Object.fromEntries(["advanced", "worn", "advancedMeta", "advancedCopy", "advancedBackup"].map((k) => [k, now[k]])) } as Card["site"];
  }
  const r = await restAsService(`cards?id=eq.${row.id}&owner_id=eq.${userId}`, { method: "PATCH", body: JSON.stringify({ data: next, about: next.about, tagline: next.tagline }) });
  if (!r.ok) throw new Error(r.text.slice(0, 200) || "save failed");
  return next;
}

/** One new AI photo for the website hero or about section (charged by the caller). */
export async function newSitePhoto(userId: string, slot: "hero" | "about", cardId?: string): Promise<string | null> {
  const row = await myCard(userId, cardId);
  if (!row) throw new Error("NO_CARD");
  const c = row.data;
  const png = await aiImage(PHOTO_PROMPT[slot](jobOf(c)), slot === "hero" ? "16:9" : "4:3");
  const url = png ? await storeImage(userId, `site-${slot}`, png) : null;
  if (!url) return null;
  const data: Card = slot === "hero"
    ? { ...c, site: { ...(c.site ?? { enabled: true }), bannerUrl: url, hero: { headline: c.site?.hero?.headline ?? (c.company || c.name), sub: c.site?.hero?.sub ?? "", ...(c.site?.hero ?? {}), imageUrl: url } } }
    : { ...c, pages: c.pages.map((pg) => ({ ...pg, blocks: pg.blocks.map((b) => (b.kind === "about" ? { ...b, imageUrl: url } : b)) })) };
  const r = await restAsService(`cards?id=eq.${row.id}&owner_id=eq.${userId}`, { method: "PATCH", body: JSON.stringify({ data }) });
  return r.ok ? url : null;
}

export async function siteStatus(userId: string, cardId?: string, opts: { full?: boolean } = {}) {
  const all = await myCards(userId);
  const row = (cardId ? all.find((c) => c.id === cardId) : undefined) ?? all[0];
  if (!row) return { hasCard: false as const };
  const c = row.data;
  // The own domain once it is verified (card_domains), kept in the card too; the app shows, copies and shares it everywhere.
  const own = await syncCardDomain(row.id, c.customDomain ?? "").catch(() => null);
  // Image choices for the desktop hero: brand logo, the card's own images, product photos.
  const prof = (await restAsService<{ logo_url: string | null }[]>(`poster_profiles?user_id=eq.${userId}&order=is_default.desc,created_at&limit=1&select=logo_url`)).data;
  const prods = (await restAsService<{ name: string; photo_url: string | null }[]>(`poster_products?user_id=eq.${userId}&active=eq.true&order=sort,created_at&limit=8&select=name,photo_url`)).data;
  const images: { label: string; url: string }[] = [];
  const logo = Array.isArray(prof) ? prof[0]?.logo_url : null; if (logo) images.push({ label: "Logo", url: abs(logo) });
  if (c.coverUrl?.startsWith("http")) images.push({ label: "Cover", url: c.coverUrl });
  for (const p of Array.isArray(prods) ? prods : []) if (p.photo_url) images.push({ label: p.name, url: abs(p.photo_url) });
  for (const pg of c.pages) if (!pg.hidden) for (const b of pg.blocks) if (b.kind === "product") for (const it of b.items) { const u = it.images?.[0] ?? it.imageUrl; if (u?.startsWith("http") && !images.some((x) => x.url === u)) images.push({ label: it.name, url: u }); }
  // Super Admin → Websites → Pause (cards.site_paused, migration 0085): the owner's screen says so (an error = no column yet = not paused).
  const paused = c.site ? ((await restAsService<{ site_paused?: boolean }[]>(`cards?id=eq.${row.id}&select=site_paused`)).data?.[0]?.site_paused === true) : false;
  return {
    hasCard: true as const, cards: all.map((x) => ({ id: x.id, username: x.username, name: x.data.company || x.data.name || x.username })), cardId: row.id, username: row.username, url: `${SITE_URL}/c/${row.username}`, customDomain: own ?? "", knowledge: c.botKnowledge ?? "", site: c.site ? { ...c.site, ...(paused ? { paused: true } : {}) } : null, pages: c.pages.map((p) => ({ slug: p.slug, label: p.label, blocks: p.blocks.length })), images: images.slice(0, 12), defaults: { headline: c.company || c.name, sub: (c.about || "").split(/\n+/)[0]?.slice(0, 220) || c.tagline || "", jobTitle: c.jobTitle },
    // The website editor renders a live preview from the whole card.
    ...(opts.full ? { card: { ...c, id: row.id, username: row.username } } : {}),
  };
}

export type SitePatch = {
  enabled?: boolean; hidden?: string[]; hideProfile?: boolean; logoUrl?: string;
  /** An information website: products shown with no order / WhatsApp button of their own (site-adv/shared.tsx isShowcase). */
  showcase?: boolean;
  hero?: { headline?: string; sub?: string; ctaLabel?: string; imageUrl?: string; tiles?: string[]; video?: boolean; focus?: string; focusOwn?: boolean; slides?: { headline: string; sub?: string; imageUrl?: string; focus?: string; focusOwn?: boolean; side?: "left" | "center" | "right"; place?: "top" | "middle" | "bottom" }[] };
  /** Design choices from the website editor (already cleaned, see cleanStyle). Replaces the stored style. */
  style?: SiteStyle;
  /** Home-page section order / hidden sections / trust facts (already cleaned, see cleanHome). */
  home?: SiteHome;
  /** "Make it look like this website": read once, its style copied onto the card (no AI, no credits). */
  referenceUrl?: string;
  /** Announcement bar; `null` removes it. */
  bar?: { text: string; link?: string; until?: string } | null;
  float?: "whatsapp" | "call" | "none";
  /** The Premium website's colour (owner, 23 Oct 2026: the colour row did nothing on a Premium site): a SITE_PALETTES key or "brand"
   *  with a #rrggbb colour. Applied to site.advanced.palette when the card has a Premium design. */
  advancedPalette?: { key: string; color?: string; /** Picked by the owner (see AdvancedSpec.palette.own); false = back to the design's own colours. */ own?: boolean; /** The same for a whole-page design (palette.paint). */ paint?: boolean };
  /** "Copy the look of a website" was saved: the Premium design becomes the one that follows the stored reference (lib/site-reference.ts
   *  specFromRef). Built HERE from the card's own reference — the phone only says "do it", it never sends a design. */
  advancedRef?: boolean;
  /** The Premium design's own letters, top and corners (website editor, 25 Oct 2026). Checked against the lists in lib/site-advanced.ts. */
  advancedLook?: { heading?: string; hero?: string; shape?: string; tone?: "light" | "dark"; corners?: boolean; order?: string[]; sections?: Record<string, string>; parts?: Record<string, unknown> };
  /** The ids of the Home page's sections in the order the owner wants; a section not named keeps its place. */
  homeBlocks?: string[];
  /** The header as set in the editor, already cleaned (lib/site-header.ts cleanHeader); null takes it off (the design's own header again). */
  header?: import("./site-header").SiteHeader | null;
  /** The home banner's settings, already cleaned (lib/site-banner.ts cleanBanner); null takes them off (the design's own banner again). */
  banner?: import("./site-banner").SiteBanner | null;
  /** The Products / Services section's settings, already cleaned (lib/site-catalog.ts); null takes them off. */
  catalog?: import("./site-catalog").SiteCatalog | null;
  /** The sections' own heading words, already cleaned (lib/site-heads.ts); null takes them off. */
  heads?: import("./site-heads").SiteHeads | null;
  /** The photos a section borrows from the page, changed by the owner, already cleaned (lib/site-pics.ts); null takes them off. */
  pics?: import("./site-pics").SitePics | null;
  /** A page made from the Header panel (lib/site-header.ts cleanNewPage): added at the end with its first line. */
  addPages?: import("./site-header").NewPage[];
  /** Pages renamed or removed from the Header panel (kept at once, like a new page). */
  pageOps?: import("./site-header").PageOps;
  /** Words typed on the page itself: each is written into the card field its slot stands for (lib/slot-target.ts — the same checked
   *  mapper the editor's window uses; a slot that is not the owner's words is skipped). */
  words?: { slot: string; text: string; page?: string; blockId?: string; hi?: boolean }[];
  /** Photos changed by a tap on the page (the About's, one of the gallery, a section's): each put in the place its slot stands for. `was` =
   *  the photo that stood there, to find it again when the sections changed places in the same Save. */
  photos?: { slot: string; url: string; was?: string; page?: string; blockId?: string }[];
  /** The other pages' sections in the order the owner wants, page by page (slug → ids). */
  pageOrders?: Record<string, string[]>;
  /** The top of a page, page by page (slug → its name, photo, line and shape): CardPage.label and CardPage.head. */
  pageHeads?: Record<string, import("./site-banner").PageHead & { label?: string }>;
  /** The drafted sections of this website (Phase 7, docs/kit-grows.md) as the editor holds them — NOT trusted: patchSite cleans them
   *  with validateRecipe (lib/site-drafts.ts draftsForSave: anything invalid dropped, at most three). An empty list removes them. */
  drafts?: unknown[];
  /** The first-time two questions (style, tone) as the screen sends them — NOT trusted: patchSite cleans them (lib/site-taste.ts cleanTaste). */
  taste?: unknown;
  /** The owner's booking hours as the editor sends them — NOT trusted: patchSite cleans them (lib/site-booking.ts cleanBooking).
   *  `null`, or nothing valid in it, removes the setting (back to the default hours). */
  booking?: unknown;
  /** Website modules B as the editor sends them — NOT trusted: patchSite cleans them (lib/site-modules.ts cleanModules). `null`, or
   *  nothing valid in it, removes them. */
  modules?: unknown;
};
/** May a save put a NEW drafted section on a website? Only while one of the kit's switches is on (all off by default): the owner's
 *  "Ask AI to make one" (KIT_OWNER_DRAFTS), approved kit sections the owner picks in "More sections" (KIT_SECTIONS) or the built-in examples
 *  (NEXT_PUBLIC_KIT_EXAMPLES). With all off, a save can only remove, move or retype the drafted sections a card already carries. */
export const kitDraftsMayGrow = () => process.env.KIT_OWNER_DRAFTS === "1" || process.env.KIT_SECTIONS === "1" || process.env.NEXT_PUBLIC_KIT_EXAMPLES === "1";
/** Every sliding banner keeps its subject in view (owner, 25 Nov 2026: "banner ki image sahi set nahi hui"): only the first banner had a
 *  focal point, so the second and third were cut at the middle — a person standing at the side of a wide photo fell off a tall frame.
 *  The editor sends the banners back without their focus, so a banner whose picture did not change keeps the one it had (and its
 *  chips); a picture with none is read once (photo-focus.ts) on this save. */
async function slidesWithFocus<S extends { imageUrl?: string; focus?: string; focusOwn?: boolean }>(next: S[], old: (S | { imageUrl?: string; focus?: string; focusOwn?: boolean })[], hero: { imageUrl?: string; focus?: string }): Promise<S[]> {
  const kept = next.map((s) => {
    if (!s.imageUrl || s.focus) return s;
    // The owner's own pick was taken back ("Automatic"): a fresh automatic one, not the old pick.
    const was = old.find((o) => o && o.imageUrl === s.imageUrl);
    const auto = was && !was.focusOwn ? was.focus : undefined;
    const focus = auto || (hero.imageUrl === s.imageUrl && !was?.focusOwn ? hero.focus : undefined);
    // (the banner's own place for its words is the editor's to send: one taken back must not return from the old copy)
    const { focus: _f, focusOwn: _o, side: _s, place: _p, ...rest } = (was ?? {}) as { focus?: string; focusOwn?: boolean; side?: string; place?: string };
    void _f; void _o; void _s; void _p;
    return { ...rest, ...s, ...(focus ? { focus } : {}) } as S;
  });
  return Promise.all(kept.map(async (s) => {
    if (!s.imageUrl || s.focus) return s;
    const f = await bannerFocus(s.imageUrl).catch(() => null);
    return f ? { ...s, focus: f.focus } : s;
  }));
}
export async function patchSite(userId: string, patch: SitePatch, cardId?: string) {
  const row = await myCard(userId, cardId);
  if (!row) throw new Error("NO_CARD");
  const prev = row.data.site ?? { enabled: false };
  const hero0 = patch.hero ? { headline: "", sub: "", ...(prev.hero ?? {}), ...patch.hero } : prev.hero;
  // A NEW photo in the one banner (28 Dec 2026): the part to keep in view belonged to the photo that is gone, also the one a template
  // brought, so the owner's own photo was cut at the old photo's place. Read from the new one, unless the owner picked it with this save.
  const newPic = typeof patch.hero?.imageUrl === "string" && patch.hero.imageUrl !== (prev.hero?.imageUrl ?? "") && patch.hero.focusOwn !== true;
  // "Automatic" again on the one banner: its focal point read from the banner as it is now (the owner's pick is dropped).
  const autoFocus = newPic || (patch.hero?.focusOwn === false && prev.hero?.focusOwn) ? await bannerFocus((newPic ? patch.hero?.imageUrl : prev.bannerUrl) || row.data.coverUrl).catch(() => null) : null;
  const hero1 = hero0 && (newPic || patch.hero?.focusOwn === false) ? (() => {
    const { focusOwn: _o, focus: was, textSide: side, ...rest } = hero0; void _o;
    const focus = autoFocus?.focus ?? (newPic ? undefined : was), textSide = (newPic ? autoFocus?.textSide : undefined) ?? side;
    return { ...rest, ...(focus ? { focus } : {}), ...(textSide ? { textSide } : {}) };
  })() : hero0;
  const hero = hero1 ? { ...hero1, ...(hero1.slides ? { slides: await slidesWithFocus(hero1.slides, prev.hero?.slides ?? [], hero1) } : {}) } : hero1;
  let style = patch.style ?? prev.style;
  let reference = prev.reference;
  if (patch.referenceUrl) {
    // Read in the browser and LOOKED at (lib/reference-plan.ts), the same as a first build: the editor's "Copy look" used to get only
    // what the raw HTML hinted at — no corners, no order, no layout (owner, 14 Dec 2026).
    const ref = await readReference(patch.referenceUrl, { look: true });
    if (!ref) throw new Error("REFERENCE_UNREADABLE");
    const look = ref.look && !lookIsBlank(ref.look) ? ref.look : undefined;
    if (look) style = { ...(style ?? {}), ...styleFromLook(look) };
    else if (ref.style) style = { ...(style ?? {}), ...styleFromReference(ref.style) };
    reference = { url: ref.url, at: new Date().toISOString(), ...(look ? { look } : {}), ...(ref.plan ? { plan: ref.plan } : {}) };
  }
  const site = {
    ...prev,
    enabled: patch.enabled ?? prev.enabled ?? false,
    ...(patch.hidden ? { hidden: patch.hidden } : {}),
    ...(patch.hideProfile !== undefined ? { hideProfile: patch.hideProfile } : {}),
    ...(patch.showcase !== undefined ? { showcase: patch.showcase } : {}),
    ...(patch.logoUrl !== undefined ? { logoUrl: patch.logoUrl } : {}),
    ...(hero ? { hero } : {}),
    // "Top of page" picture chosen for the website: it is the website's own banner ("" = back to the card's cover).
    // Only when the picture was really CHANGED (the editor's Save sends the old one back every time, and that must not flip the banner).
    ...(patch.hero && typeof patch.hero.imageUrl === "string" && patch.hero.imageUrl !== (prev.hero?.imageUrl ?? "") && (patch.hero.imageUrl || picUrl(prev.hero?.imageUrl))
      ? { bannerUrl: patch.hero.imageUrl || undefined } : {}),
    ...(style ? { style } : {}),
    ...(patch.home ? { home: patch.home } : {}),
    ...(reference ? { reference } : {}),
    ...(patch.bar === null ? { bar: undefined } : patch.bar ? { bar: patch.bar } : {}),
    ...(patch.float ? { float: patch.float } : {}),
    ...(patch.header !== undefined ? { header: patch.header ?? undefined } : {}),
    ...(patch.banner !== undefined ? { banner: patch.banner ?? undefined } : {}),
    ...(patch.catalog !== undefined ? { catalog: patch.catalog ?? undefined } : {}),
    ...(patch.heads !== undefined ? { heads: patch.heads ?? undefined } : {}),
    ...(patch.pics !== undefined ? { pics: patch.pics ?? undefined } : {}),
  };
  // Drafted sections: only when the editor sent them, and only what passes the recipe rules; none left = no `drafts` key at all.
  if (patch.drafts) {
    const drafts = draftsForSave(patch.drafts, prev.drafts, kitDraftsMayGrow());
    if (drafts.length) (site as Record<string, unknown>).drafts = drafts; else delete (site as Record<string, unknown>).drafts;
  }
  // The two questions (style, tone): only the listed answers, stamped with the server's time. Changes no design and no words by itself.
  if (patch.taste !== undefined) { const taste = cleanTaste(patch.taste, prev.taste); if (taste) (site as Record<string, unknown>).taste = taste; }
  // Booking hours: only the listed keys, in range, past closed dates dropped; nothing left = no `booking` key (the default hours).
  if (patch.booking !== undefined) { const booking = cleanBooking(patch.booking); if (booking) (site as Record<string, unknown>).booking = booking; else delete (site as Record<string, unknown>).booking; }
  // Website modules B: only the four listed modules, cleaned; nothing left = no `modules` key (nothing drawn, as before).
  if (patch.modules !== undefined) { const modules = cleanModules(patch.modules); if (modules) (site as Record<string, unknown>).modules = modules; else delete (site as Record<string, unknown>).modules; }
  // The whole design, not only its colour and letters (first live test, 14 Dec 2026: the save kept the old design's seed, so a
  // "Campus" website went on drawing the Campus in the reference's colours). Before the look patches below, which then apply on top.
  if (patch.advancedRef && (site as { advanced?: unknown }).advanced) {
    const spec = specFromRef({ ...row.data, site } as Card);
    if (spec) (site as Record<string, unknown>).advanced = spec;
  }
  const adv =(site as { advanced?: { palette?: Record<string, unknown> } & Record<string, unknown> }).advanced;
  if (patch.advancedPalette && adv && typeof adv === "object") {
    const pal = { ...(adv.palette ?? {}), key: patch.advancedPalette.key } as Record<string, unknown>;
    if (patch.advancedPalette.key === "brand" && patch.advancedPalette.color) pal.color = patch.advancedPalette.color; else delete pal.color;
    for (const k of ["own", "paint"] as const) { if (patch.advancedPalette[k]) pal[k] = true; else if (patch.advancedPalette[k] === false) delete pal[k]; }
    (site as Record<string, unknown>).advanced = { ...adv, palette: pal };
  }
  const adv2 = (site as { advanced?: Record<string, unknown> }).advanced;
  if (patch.advancedLook && adv2 && typeof adv2 === "object") {
    const L = patch.advancedLook;
    (site as Record<string, unknown>).advanced = {
      ...adv2,
      ...(L.heading ? { fonts: { ...((adv2.fonts as Record<string, unknown>) ?? {}), heading: L.heading } } : {}),
      ...(L.hero ? { hero: L.hero } : {}),
      ...(L.shape ? { shape: L.shape } : {}),
      ...(L.order ? { order: L.order } : {}),
      ...(L.sections ? { sections: { ...((adv2.sections as Record<string, unknown>) ?? {}), ...L.sections } } : {}),
      ...(L.parts ? { parts: { ...((adv2.parts as Record<string, unknown>) ?? {}), ...L.parts } } : {}),
    };
    // Background light / dark (palette.tone). Ivory and pearl stay light; a dark page drops the luxe (ivory-paper) flag.
    const a3 = (site as { advanced: { palette?: Record<string, unknown> } & Record<string, unknown> }).advanced;
    if (L.tone && a3.palette) {
      const pal = { ...a3.palette } as Record<string, unknown>;
      const tone = L.tone === "dark" && !["ivory", "pearl"].includes(String(pal.key)) ? "dark" : "light";
      pal.tone = tone; if (tone === "dark") delete pal.luxe;
      (site as Record<string, unknown>).advanced = { ...a3, palette: pal };
    }
    const a4 = (site as { advanced: { palette?: Record<string, unknown> } & Record<string, unknown> }).advanced;
    if (L.corners && a4.palette) (site as Record<string, unknown>).advanced = { ...a4, palette: { ...a4.palette, corners: true } };
  }
  let pages = row.data.pages;
  if (patch.pageOrders && Array.isArray(pages)) {
    for (const [sl, ids] of Object.entries(patch.pageOrders)) {
      const pos = new Map(ids.map((id, n) => [id, n]));
      pages = pages.map((p) => {
        if (p.slug !== sl) return p;
        const named = p.blocks.filter((b) => pos.has(b.id)).sort((x, y) => pos.get(x.id)! - pos.get(y.id)!);
        let n = 0;
        return { ...p, blocks: p.blocks.map((b) => (pos.has(b.id) ? named[n++] : b)) };
      });
    }
  }
  if (patch.homeBlocks?.length && Array.isArray(pages)) {
    const slug = homeSlugOf(row.data), pos = new Map(patch.homeBlocks.map((id, n) => [id, n]));
    pages = pages.map((p) => {
      if (p.slug !== slug) return p;
      const named = p.blocks.filter((b) => pos.has(b.id)).sort((x, y) => pos.get(x.id)! - pos.get(y.id)!);
      let n = 0;
      return { ...p, blocks: p.blocks.map((b) => (pos.has(b.id) ? named[n++] : b)) };
    });
  }
  if (patch.pageHeads && Array.isArray(pages)) {
    pages = pages.map((p) => {
      const h = patch.pageHeads![p.slug];
      if (!h) return p;
      const { label, ...rest } = h;
      // Only what is set is kept; a page put back to "automatic" carries no `head` at all, exactly as before this existed.
      const head = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined && v !== "" && v !== false)) as NonNullable<typeof p.head>;
      const { head: _was, ...bare } = p; void _was;
      return { ...bare, ...(label ? { label } : {}), ...(Object.keys(head).length ? { head } : {}) };
    });
  }
  // Sections moved by the owner: his order is the page's from now on (a partner's home is no longer re-sorted when drawn).
  if (patch.homeBlocks?.length) (site as Record<string, unknown>).homeOwnOrder = true;
  for (const np of patch.addPages ?? []) if (Array.isArray(pages)) pages = withNewPage(pages, np, NEW_PAGE_LINE);
  if (patch.pageOps && Array.isArray(pages)) {
    pages = withPageOps(pages, patch.pageOps, homeSlugOf(row.data));
    // a removed page's address leaves "Pages shown" too: a new page given that address later must not start switched off
    const left = new Set(pages.map((p) => p.slug));
    const gone = new Set(row.data.pages.filter((p) => !left.has(p.slug)).map((p) => p.slug));
    if (gone.size && site.hidden?.length) site.hidden = site.hidden.filter((s) => !gone.has(s));
  }
  let data: Card = { ...row.data, site, pages } as Card;
  // Until 15 Dec 2026 these were never sent: a line typed on the page showed in the window, Save said "saved", and the website kept
  // the old words (only the banner's were saved). The banner's and drafted sections' words keep their own part of the patch.
  for (const w of patch.words ?? []) {
    if (w.slot.startsWith("hero.") || w.slot.startsWith("draft.")) continue;
    const target = textSlotTarget(data, w.slot, w.page || undefined, w.blockId, { hi: w.hi === true });
    if (target) data = target.write(data, w.text);
  }
  // Until 28 Dec 2026 a photo changed by a tap on the page was never sent: the window showed the new one, Save said "saved", and the
  // website kept the old photo (only the banner's and the logo were saved).
  data = withPhotos(data, patch.photos ?? []);
  // What other screens read from the card's own columns (the lists, the message texts) follows the words and the photo changed here.
  const col = { ...(data.company !== row.data.company ? { company: data.company } : {}), ...(data.tagline !== row.data.tagline ? { tagline: data.tagline } : {}), ...(data.about !== row.data.about ? { about: data.about } : {}), ...(data.avatarUrl !== row.data.avatarUrl ? { avatar_url: data.avatarUrl ?? null } : {}) };
  const r = await restAsService(`cards?id=eq.${row.id}&owner_id=eq.${userId}`, { method: "PATCH", body: JSON.stringify({ data, ...col }) });
  if (!r.ok) throw new Error(r.text.slice(0, 200) || "save failed");
  return site;
}
export { cleanStyle, cleanHome };

/** The owner's recent daily posters for the website's Updates page (today and earlier — never tomorrow's preview). The last 4 only
 *  (owner, 9 Dec 2026: "roz ka dikhayenge to page bahut bada ho jayega — last 4 hi dikhaiye").
 *  Public pictures the owner already posts on WhatsApp / Facebook; nothing private. */
export async function recentUpdates(username: string, limit = 4, ownerId?: string | null): Promise<{ date: string; url: string; title: string; caption?: string | null }[]> {
  try {
    const owner = ownerId ?? (await restAsService<{ owner_id: string }[]>(`cards?username=eq.${encodeURIComponent(username)}&select=owner_id&limit=1`)).data?.[0]?.owner_id;
    if (!owner) return [];
    const profs = (await restAsService<{ id: string }[]>(`poster_profiles?user_id=eq.${owner}&select=id`)).data ?? [];
    if (!profs.length) return [];
    const today = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
    const rows = (await restAsService<{ for_date: string; title: string; url: string; caption: string | null }[]>(`posters?profile_id=in.(${profs.map((p) => p.id).join(",")})&for_date=lte.${today}&url=neq.&order=for_date.desc&limit=${limit * 3}&select=for_date,title,url,caption`)).data ?? [];
    const seen = new Set<string>();
    return rows.filter((r) => r.url && !seen.has(r.for_date) && seen.add(r.for_date)).slice(0, limit).map((r) => ({ date: r.for_date, url: abs(String(r.url).split("?")[0]), title: r.title || "", caption: r.caption }));
  } catch { return []; }
}
