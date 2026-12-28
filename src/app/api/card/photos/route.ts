// Every photograph on the owner's website, one by one (owner, 14 Oct 2026: "Photos & more me wo sab photo dikhane chahiye
// jo web site per hai — remove, replace, make by AI, add more"). The banner on top, the picture beside the About text, and
// the gallery's pictures: each can be replaced with the owner's own, taken off, or made again by AI for exactly that place.
//
// GET  (bearer) { cardId? }                          → { cardId, username, slots, max }
// POST (bearer) { action: "replace", slot, url }     → the owner's own picture (already uploaded) put in that place
//      (bearer) { action: "remove",  slot }          → a gallery or About picture taken off (the banner is replaced, never removed)
//      (bearer) { action: "add", url, group? }        → one more gallery picture, under an album heading when given
//      (bearer) { action: "video", url, group? }      → a YouTube video in the gallery (the link only — nothing is uploaded)
//      (bearer) { action: "ai", slot | kind:"gallery" } → one picture made for that place, one credit; `slot` omitted = a new gallery picture
// `slot` is the id GET gave: "banner", "about:<block>", "gallery:<block>:<index>".
// `scope` (GET ?scope=, POST { scope }): the card and the website each have their OWN banner (owner, 23 Oct 2026: "banner card me alag alag
// rahege"). scope "card" lists "cardbanner" (the phone card's cover only), scope "site" lists "sitebanner" (the website's top banner only);
// without a scope it is the old shared "banner" (both at once). Every other photo is one and the same on the card and the website.
// Every change lands on the live website at once and, for the banner and the gallery, in the card's facts, so a rebuild keeps it.
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { SUPA_URL } from "@/lib/admin-guard";
import { albumIdeas } from "@/lib/album-ideas";
import { rateLimited } from "@/lib/api-security";
import { restAsService, userFromRequest } from "@/lib/poster-server";
import { myCard } from "@/lib/site-server";
import { DETAILS_NOT_READ, changeFacts, loadCardInputs, loadSavedFacts } from "@/lib/card-inputs";
import { slotImage, IMG_MODEL } from "@/lib/media/ai-image";
import { logImages } from "@/lib/ai-usage";
import { bannerFocus } from "@/lib/media/photo-focus";
import { MAX_GALLERY_PHOTOS, MAX_GALLERY_VIDEOS, type CardFacts } from "@/lib/card-facts";
import { albumName, cleanAlbum, galleryInput, galleryOldFirst, sameAlbum } from "@/lib/gallery-programs";
import { SITE_PALETTES } from "@/lib/site-style";
import { SITE_BANNER_SIZE } from "@/lib/site-banner";
import { categoryOf } from "@/lib/poster-categories";
import type { Card, CardBlock, CardPage, GalleryAlbum } from "@/lib/types";
import { activeAdvanced } from "@/lib/site-advanced";
import { youtubeId, youtubeThumb, youtubeWatch } from "@/lib/youtube";

export const maxDuration = 120;

type Kind = "banner" | "about" | "gallery";
type Scope = "card" | "site" | "";
const BANNERS = new Set(["banner", "cardbanner", "sitebanner"]);
const isBanner = (slot: string) => BANNERS.has(slot) || /^slide:[0-2]$/.test(slot);
/** The Premium website's sliding banners (site.hero.slides, up to 3): each is its own banner place on the photos page (owner, 24 Oct 2026:
 *  "premium me banner add karte hai to ek hi dikhai deta hai — jaha multi add ka option ho waha multi dikhane chahiye"). */
const MAX_SLIDES = 3;
// Every website has them now, standard too (owner, 24 Oct 2026: "standard me bhi 3 banner"); the phone card keeps its one cover.
const slideMode = (card: Card, scope: Scope) => scope !== "card" && !!card.site && (card.site.enabled !== false || !!activeAdvanced(card.site));
const slideNo = (slot: string) => (/^slide:[0-2]$/.test(slot) ? Number(slot.slice(6)) : -1);
const scopeOf = (v: unknown): Scope => (v === "card" || v === "site" ? v : "");
type PhotoSlot = { id: string; kind: Kind; url: string; label: string; group: string; size: string; ours: boolean; stock: boolean; video?: string };

// One change at a time per owner: two taps (or two tabs) would both read the same card and the second save would undo the first.
const inFlight = new Set<string>();
const madeByUs = (u: string) => /\/ref-\d+(-\d+)?\.(png|jpe?g|webp)(\?|$)/i.test(u);
const isStock = (u: string) => /^\/(api\/stock|art)\//.test(u) || /\/api\/stock\//.test(u);
// The size each place is cut to (components/poster/site-photos.tsx fitTo): written under every photo, so the owner can make a picture of exactly that size.
// A website banner (the top banner of the website, each sliding banner) has its own, wider size: lib/site-banner.ts SITE_BANNER_SIZE.
const SIZE: Record<Kind, string> = { banner: "1600 × 900 px (wide, 16:9)", about: "1200 × 900 px (4:3)", gallery: "1200 × 900 px (4:3)" };
const visibleBlocks = (card: Card) => card.pages.filter((p) => !p.hidden).flatMap((p) => p.blocks);

/** The banner picture of one banner slot. */
/** What the WEBSITE really shows on top (src/components/site-view.tsx): with two or three sliding banners each banner's own picture;
 *  with one, the website's own banner (site.bannerUrl) and, when it has none, the card's cover. `hero.imageUrl` alone is never drawn. */
function siteTop(card: Card): string {
  const h = card.site?.hero;
  const many = (h?.slides ?? []).filter((x) => x && x.headline).length >= 2;
  return (many ? h?.slides?.[0]?.imageUrl || h?.imageUrl : "") || card.site?.bannerUrl || card.coverUrl || "";
}
function bannerOf(card: Card, slot: string): string {
  if (slot === "cardbanner") return card.coverUrl || "";
  const n = slideNo(slot);
  if (n === 0) return siteTop(card);
  if (n > 0) return card.site?.hero?.slides?.[n]?.imageUrl || "";
  return siteTop(card);
}
function slotsOf(card: Card, scope: Scope = ""): PhotoSlot[] {
  const out: PhotoSlot[] = [];
  const id = scope === "card" ? "cardbanner" : scope === "site" ? "sitebanner" : "banner";
  const banner = bannerOf(card, id);
  if (slideMode(card, scope)) {
    const n = Math.max(1, Math.min(MAX_SLIDES, (card.site?.hero?.slides ?? []).length));
    for (let i = 0; i < n; i++) { const u = bannerOf(card, `slide:${i}`); out.push({ id: `slide:${i}`, kind: "banner", url: u, label: `Banner ${i + 1}`, group: "", size: SITE_BANNER_SIZE, ours: madeByUs(u), stock: isStock(u) }); }
  }
  // A card or website without a banner yet still gets its place (empty), so one can be put there.
  else if (banner || scope) out.push({ id, kind: "banner", url: banner, label: id === "cardbanner" ? "Card banner" : "Top banner", group: "", size: id === "sitebanner" ? SITE_BANNER_SIZE : SIZE.banner, ours: madeByUs(banner), stock: isStock(banner) });
  for (const b of visibleBlocks(card)) {
    if (b.kind === "about" && b.imageUrl) out.push({ id: `about:${b.id}`, kind: "about", url: b.imageUrl, label: "About picture", group: "", size: SIZE.about, ours: madeByUs(b.imageUrl), stock: isStock(b.imageUrl) });
    if (b.kind === "gallery") b.images.forEach((g, i) => { if (g.url) out.push({ id: `gallery:${b.id}:${i}`, kind: "gallery", url: g.url, label: g.label || `Gallery photo ${out.filter((x) => x.kind === "gallery").length + 1}`, group: g.group ?? "", size: SIZE.gallery, ours: madeByUs(g.url), stock: isStock(g.url), ...(g.video ? { video: g.video } : {}) }); });
  }
  return out;
}

const mapBlock = (card: Card, id: string, f: (b: CardBlock) => CardBlock): Card => ({ ...card, pages: card.pages.map((p) => ({ ...p, blocks: p.blocks.map((b) => (b.id === id ? f(b) : b)) })) });

function setSlot(card: Card, slot: string, url: string, focus: { focus?: string; textSide?: "left" | "right" | "center" } | null, scope: Scope = ""): Card | null {
  const n = slideNo(slot);
  if (n >= 0) {
    if (!card.site) return null;
    const hero = card.site.hero ?? { headline: card.company || card.name, sub: "" };
    const head = (hero.headline || card.company || card.name || "").trim();
    // No slides yet: the one banner showing becomes the first; a place one past the end is a new banner (up to three).
    const slides = (hero.slides ?? []).length ? [...hero.slides!] : [{ headline: head, ...(hero.sub ? { sub: hero.sub } : {}), ...(hero.imageUrl || card.coverUrl ? { imageUrl: hero.imageUrl || card.coverUrl } : {}) }];
    if (n > slides.length || n >= MAX_SLIDES) return null;
    if (n === slides.length) slides.push({ headline: head || "Welcome" });
    // Each banner keeps its own subject in view (the old focus belonged to the old picture).
    const { focus: _old, focusOwn: _own, ...rest } = slides[n];
    void _old; void _own;
    slides[n] = { ...rest, imageUrl: url, focusOwn: undefined, ...(focus?.focus ? { focus: focus.focus } : {}) };
    // The first banner on a card whose cover was the same picture (one shared banner until now) keeps the card in step, as before.
    const shared = n === 0 && scope === "" && (!card.coverUrl || card.coverUrl === (hero.imageUrl || card.coverUrl));
    // The first banner changed for the website: it becomes the website's own banner, the card's cover stays.
    return { ...card, ...(shared ? { coverUrl: url } : {}), site: { ...card.site, ...(n === 0 && !shared ? { bannerUrl: url } : {}), hero: { ...hero, slides, ...(n === 0 ? { imageUrl: url, focusOwn: undefined, ...(focus?.focus ? { focus: focus.focus } : {}), ...(focus?.textSide ? { textSide: focus.textSide } : {}) } : {}) } } };
  }
  if (slot === "cardbanner") {
    // The card's own banner. A website that was still showing the card's picture keeps that picture (it is pinned to the website first).
    const pin = card.site && !card.site.hero?.imageUrl && card.coverUrl ? { ...card.site, hero: { ...(card.site.hero ?? { headline: card.company || card.name, sub: "" }), imageUrl: card.coverUrl } } : card.site;
    // …and as the website's own banner (site.bannerUrl is what the website draws), so the website does not change with the card.
    const keep = pin && !pin.bannerUrl && card.coverUrl ? { ...pin, bannerUrl: card.coverUrl } : pin;
    return { ...card, coverUrl: url, site: keep };
  }
  if (slot === "sitebanner" && card.site) {
    return { ...card, site: { ...card.site, bannerUrl: url, hero: { ...(card.site.hero ?? { headline: card.company || card.name, sub: "" }), imageUrl: url, focusOwn: undefined, ...(focus?.focus ? { focus: focus.focus } : {}), ...(focus?.textSide ? { textSide: focus.textSide } : {}) } } };
  }
  if (slot === "banner" || slot === "sitebanner") {
    // One shared banner: the card and the website show the same picture again.
    const site = card.site ? { ...card.site, bannerUrl: undefined, hero: { ...(card.site.hero ?? { headline: card.company || card.name, sub: "" }), imageUrl: url, focusOwn: undefined, ...(focus?.focus ? { focus: focus.focus } : {}), ...(focus?.textSide ? { textSide: focus.textSide } : {}) } } : card.site;
    return { ...card, coverUrl: url, site };
  }
  const [kind, blockId, idx] = slot.split(":");
  if (kind === "about" && blockId) return mapBlock(card, blockId, (b) => (b.kind === "about" ? { ...b, imageUrl: url } : b));
  if (kind === "gallery" && blockId && idx !== undefined) {
    const i = Number(idx);
    return mapBlock(card, blockId, (b) => (b.kind === "gallery" ? { ...b, images: b.images.map((g, k) => (k === i ? { ...g, url } : g)) } : b));
  }
  return null;
}
/** The album heading of one gallery photo ("" takes it out of its album). */
function setGroup(card: Card, slot: string, group: string): Card | null {
  const [kind, blockId, idx] = slot.split(":");
  if (kind !== "gallery" || !blockId || idx === undefined) return null;
  const i = Number(idx);
  return mapBlock(card, blockId, (b) => (b.kind === "gallery" ? { ...b, images: b.images.map((g, k) => { if (k !== i) return g; const { group: _o, ...rest } = g; void _o; return group ? { ...rest, group } : rest; }) } : b));
}
function removeSlot(card: Card, slot: string): Card | null {
  const n = slideNo(slot);
  if (n >= 0) {
    // One banner of several comes off; the last one always stays (replace it instead).
    const hero = card.site?.hero;
    const slides = hero?.slides ?? [];
    if (!card.site || !hero || slides.length < 2 || n >= slides.length) return null;
    const left = slides.filter((_, i) => i !== n);
    return { ...card, site: { ...card.site, hero: { ...hero, slides: left, ...(left[0]?.imageUrl ? { imageUrl: left[0].imageUrl } : {}) } } };
  }
  const [kind, blockId, idx] = slot.split(":");
  if (kind === "about" && blockId) return mapBlock(card, blockId, (b) => (b.kind === "about" ? { ...b, imageUrl: undefined } : b));
  if (kind === "gallery" && blockId && idx !== undefined) {
    const i = Number(idx);
    return mapBlock(card, blockId, (b) => (b.kind === "gallery" ? { ...b, images: b.images.filter((_, k) => k !== i) } : b));
  }
  return null;   // the banner is never taken off
}
/** The gallery new photos (and album details) go to: the Gallery page's own gallery when the website has one (its albums are shown
 *  there), else the first gallery — made when there is none. */
function ensureGallery(card: Card): { card: Card; id: string } | null {
  const pageGallery = card.pages.find((p) => !p.hidden && p.slug === "gallery")?.blocks.find((b) => b.kind === "gallery");
  let g = pageGallery ?? card.pages.filter((p) => !p.hidden).flatMap((p) => p.blocks).find((b) => b.kind === "gallery");
  if (!g || g.kind !== "gallery") {
    // No gallery yet (owner, 24 Oct 2026: "gallery nahi hai ka warning sahi hai, par add gallery ka option bhi"): the first photo
    // makes one — on the website's Gallery page when it has one, else on the home page just above the closing contact / call-to-action.
    // Since 25 Nov 2026 (owner: "gallery ka page automatically site me lag jana chahiye") a website with no Gallery page gets one — in the
    // menu, before Contact — instead of the photos landing at the foot of the Home page. A card with no website keeps the old way.
    const hi = card.language === "hi";
    const block: CardBlock = { id: randomUUID().slice(0, 8), kind: "gallery", title: hi ? "गैलरी" : "Gallery", images: [] };
    const host = card.pages.find((p) => !p.hidden && p.slug === "gallery");
    if (host || !card.site) {
      const h = host ?? card.pages.find((p) => !p.hidden && p.slug === "home") ?? card.pages.find((p) => !p.hidden);
      if (!h) return null;
      let at = h.blocks.findIndex((b) => b.kind === "contact" || b.kind === "cta");
      if (at < 0) at = h.blocks.length;
      card = { ...card, pages: card.pages.map((p) => (p === h ? { ...p, blocks: [...p.blocks.slice(0, at), block, ...p.blocks.slice(at)] } : p)) };
    } else {
      const taken = new Set(card.pages.map((p) => p.slug));
      const slug = !taken.has("gallery") ? "gallery" : !taken.has("photos") ? "photos" : `gallery-${randomUUID().slice(0, 4)}`;
      const page: CardPage = { id: randomUUID().slice(0, 8), slug, label: hi ? "गैलरी" : "Gallery", blocks: [block] };
      const at = card.pages.findIndex((p) => p.slug === "contact");
      card = { ...card, pages: at < 0 ? [...card.pages, page] : [...card.pages.slice(0, at), page, ...card.pages.slice(at)] };
    }
    g = block;
  }
  return { card, id: g.id };
}
function addToGallery(card: Card, url: string, group = "", video = ""): Card | null {
  const g = ensureGallery(card);
  if (!g) return null;
  const colors = ["#e2e8f0", "#fde68a", "#bbf7d0", "#bfdbfe", "#fbcfe8", "#ddd6fe"];
  return mapBlock(g.card, g.id, (b) => (b.kind === "gallery" ? { ...b, images: [...b.images, { url, color: colors[b.images.length % colors.length], label: "", ...(group ? { group } : {}), ...(video ? { video } : {}) }] } : b));
}
/** Every album's details on the card (owner, 21 Dec 2026: program-wise, state-wise): renames the album `from` to `a.name` on all its
 *  photos and puts its details on the gallery that holds them; `a` null takes the album away (its photos stay, in no album). */
function putAlbum(card: Card, from: string, a: GalleryAlbum | null): Card | null {
  const old = galleryInput(visibleBlocks(card)).albums.find((x) => (from && sameAlbum(x.name, from)) || (a && sameAlbum(x.name, a.name)));
  const to = a?.name ?? "";
  let next: Card = { ...card, pages: card.pages.map((p) => ({ ...p, blocks: p.blocks.map((b) => {
    if (b.kind !== "gallery") return b;
    const images = from ? b.images.map((g) => {
      if (!g.group || !sameAlbum(g.group, from)) return g;
      if (a) return { ...g, group: to };
      const { group: _o, ...rest } = g; void _o; return rest;
    }) : b.images;
    const albums = (b.albums ?? []).filter((x) => !(from && sameAlbum(x.name, from)) && !(a && sameAlbum(x.name, to)));
    const { albums: _a, ...rest } = b; void _a;
    return { ...rest, images, ...(albums.length ? { albums } : {}) };
  }) })) };
  if (!a) return next;
  const keep: GalleryAlbum = { ...a, ...(a.cover ? {} : old?.cover ? { cover: old.cover } : {}) };
  const holder = next.pages.filter((p) => !p.hidden).flatMap((p) => p.blocks).find((b) => b.kind === "gallery" && b.images.some((g) => g.group && sameAlbum(g.group, to)));
  let id = holder?.id;
  if (!id) { const made = ensureGallery(next); if (!made) return null; next = made.card; id = made.id; }
  return mapBlock(next, id, (b) => (b.kind === "gallery" ? { ...b, albums: [...(b.albums ?? []), keep] } : b));
}
/** The albums the editor lists: their details as stored (an album with no photo yet is listed too). */
const albumsOf = (card: Card) => galleryInput(visibleBlocks(card)).albums;
/** The gallery's order switch (owner, 23 Dec 2026): the newest album and photo first unless the owner asked for the oldest first. */
const oldFirstOf = (card: Card) => galleryOldFirst(visibleBlocks(card));
/** The switch is written on every gallery of the website, so all of them read the same way. */
const setOrder = (card: Card, old: boolean): Card => ({ ...card, pages: card.pages.map((p) => ({ ...p, blocks: p.blocks.map((b) => {
  if (b.kind !== "gallery") return b;
  const { order: _o, ...rest } = b; void _o;
  return old ? { ...rest, order: "old" as const } : rest;
}) })) });
const urlOf = (card: Card, slot: string) => (isBanner(slot) ? bannerOf(card, slot) : slotsOf(card).find((s) => s.id === slot)?.url ?? "");

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const q = new URL(request.url).searchParams;
  const cardId = q.get("cardId") ?? undefined;
  const row = await myCard(me.id, cardId);
  if (!row) return NextResponse.json({ error: "Create your website first." }, { status: 404 });
  const card = row.data as Card;
  return NextResponse.json({ cardId: row.id, username: card.username, slots: slotsOf(card, scopeOf(q.get("scope"))), albums: albumsOf(card), oldFirst: oldFirstOf(card), max: MAX_GALLERY_PHOTOS, maxVideos: MAX_GALLERY_VIDEOS, ideas: albumIdeas(card.seo?.categoryKey || card.jobTitle || "") });
}

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  if (rateLimited(`card-photos:${me.id}`, 400, 60 * 60_000)) return NextResponse.json({ error: "Too many changes in an hour. Please wait a little." }, { status: 429 });
  const b = (await request.json().catch(() => ({}))) as { action?: string; slot?: string; url?: string; cardId?: string; expect?: string; group?: string; scope?: string; from?: string; album?: Record<string, unknown>; oldFirst?: boolean };
  if (b.action === "ai" && rateLimited(`card-photos-ai:${me.id}`, 15, 60 * 60_000)) return NextResponse.json({ error: "That is enough pictures for this hour. Please try again a little later." }, { status: 429 });
  const row = await myCard(me.id, typeof b.cardId === "string" ? b.cardId : undefined);
  if (!row) return NextResponse.json({ error: "Create your website first." }, { status: 404 });
  const card = row.data as Card;
  const action = b.action;
  const slot = typeof b.slot === "string" ? b.slot : "";
  const scope = scopeOf(b.scope);
  const url = typeof b.url === "string" ? b.url.trim() : "";
  const group = albumName(b.group);
  // Photos and YouTube videos are counted apart (owner, 21 Dec 2026): a video is only a link, a photo is a file we keep.
  const galleryCount = slotsOf(card).filter((s) => s.kind === "gallery" && !s.video).length;
  const videoCount = slotsOf(card).filter((s) => s.kind === "gallery" && s.video).length;
  // A picture the owner sends is one that THIS app stored for them (/api/poster/upload writes to exactly this folder): never an outside
  // address, a data: or javascript: URL — it goes into the live website and is fetched server-side for the banner's focus point.
  const OWN = `${SUPA_URL}/storage/v1/object/public/media/poster/${me.id}/`;
  if ((action === "replace" || action === "add") && (!url.startsWith(OWN) || url.includes("..") || url.includes("?") || url.length > 400)) return NextResponse.json({ error: "Upload the photo first." }, { status: 400 });
  // The place must still hold the picture the owner was looking at (the gallery's numbering shifts when a photo is removed elsewhere).
  if ((action === "replace" || action === "remove" || action === "group" || action === "cover" || (action === "ai" && slot)) && !isBanner(slot)) {
    const now = urlOf(card, slot);
    if (!now) return NextResponse.json({ error: "That picture is no longer there. Reload the page.", stale: true }, { status: 409 });
    if (typeof b.expect === "string" && b.expect && b.expect !== now) return NextResponse.json({ error: "The photos changed meanwhile. Reload the page.", stale: true }, { status: 409 });
  }
  if (inFlight.has(me.id)) return NextResponse.json({ error: "One change is still being made. Please wait a moment." }, { status: 409 });
  inFlight.add(me.id);
  let refund: null | (() => Promise<unknown>) = null;   // set once the credit is taken; the catch below gives it back
  try {

  let next: Card | null = null;
  let newUrl = "";

  if (action === "replace") {
    if (!url || !slot) return NextResponse.json({ error: "Nothing to put there." }, { status: 400 });
    if (slotsOf(card).find((x) => x.id === slot)?.video) return NextResponse.json({ error: "This is a video. Remove it and add a photo instead." }, { status: 400 });
    newUrl = url;
    next = setSlot(card, slot, url, isBanner(slot) ? await bannerFocus(url).catch(() => null) : null, scope);
  } else if (action === "group") {
    next = setGroup(card, slot, group);
    if (!next) return NextResponse.json({ error: "Only gallery photos can have a heading." }, { status: 400 });
  } else if (action === "album") {
    // An album's details (owner, 21 Dec 2026): a new album (no photo yet), or one renamed or given its place, state, date and line.
    const a = cleanAlbum(b.album ?? {});
    if (!a) return NextResponse.json({ error: "Write the album's name." }, { status: 400 });
    const from = albumName(b.from);
    if (from && !slotsOf(card).some((s) => s.group && sameAlbum(s.group, from)) && !albumsOf(card).some((x) => sameAlbum(x.name, from))) return NextResponse.json({ error: "That album is no longer there. Reload the page.", stale: true }, { status: 409 });
    next = putAlbum(card, from, a);
  } else if (action === "order") {
    // Which comes first on the website: the newest album and photo (the default) or the oldest.
    if (!visibleBlocks(card).some((x) => x.kind === "gallery")) return NextResponse.json({ error: "Add a photo to the gallery first." }, { status: 400 });
    next = setOrder(card, b.oldFirst === true);
  } else if (action === "album-remove") {
    // The album goes; its photos and videos stay on the website, in no album.
    const from = albumName(b.from);
    if (!from) return NextResponse.json({ error: "Which album?" }, { status: 400 });
    next = putAlbum(card, from, null);
  } else if (action === "cover") {
    const s = slotsOf(card).find((x) => x.id === slot);
    if (!s || s.kind !== "gallery" || !s.group) return NextResponse.json({ error: "Only a photo in an album can be its cover." }, { status: 400 });
    const old = albumsOf(card).find((x) => sameAlbum(x.name, s.group));
    next = putAlbum(card, s.group, { ...(old ?? {}), name: s.group, cover: s.url });
  } else if (action === "remove") {
    next = removeSlot(card, slot);
    if (!next) return NextResponse.json({ error: "The banner stays — replace it instead." }, { status: 400 });
  } else if (action === "add") {
    if (!url) return NextResponse.json({ error: "Nothing to add." }, { status: 400 });
    if (galleryCount >= MAX_GALLERY_PHOTOS) return NextResponse.json({ error: `The gallery holds ${MAX_GALLERY_PHOTOS} photos.` }, { status: 400 });
    newUrl = url;
    next = addToGallery(card, url, group);
    if (!next) return NextResponse.json({ error: "This website has no gallery yet." }, { status: 400 });
  } else if (action === "video") {
    // A YouTube link only: its still picture is the tile, the link is what plays. Nothing is uploaded, nothing goes into the facts.
    const id = youtubeId(url);
    if (!id) return NextResponse.json({ error: "Paste a YouTube link, like https://youtu.be/…" }, { status: 400 });
    if (videoCount >= MAX_GALLERY_VIDEOS) return NextResponse.json({ error: `The gallery holds ${MAX_GALLERY_VIDEOS} videos.` }, { status: 400 });
    if (slotsOf(card).some((x) => x.video && youtubeId(x.video) === id)) return NextResponse.json({ error: "That video is already in the gallery." }, { status: 400 });
    next = addToGallery(card, youtubeThumb(id), group, youtubeWatch(id));
    if (!next) return NextResponse.json({ error: "This website has no gallery yet." }, { status: 400 });
  } else if (action === "ai") {
    const kind: Kind = isBanner(slot) ? "banner" : slot.startsWith("about:") ? "about" : "gallery";
    if (!slot && galleryCount >= MAX_GALLERY_PHOTOS) return NextResponse.json({ error: `The gallery holds ${MAX_GALLERY_PHOTOS} photos.` }, { status: 400 });
    if (slot && !isBanner(slot) && !urlOf(card, slot)) return NextResponse.json({ error: "That picture is not on the website." }, { status: 400 });
    if (slot && slotsOf(card).find((x) => x.id === slot)?.video) return NextResponse.json({ error: "A video cannot be made by AI. Remove it and add a photo." }, { status: 400 });
    const inputs = await loadCardInputs(me);
    if (!inputs) return NextResponse.json({ error: DETAILS_NOT_READ }, { status: 503 });
    // One credit a picture (owner's call, 4 Oct 2026), taken before anything runs and given back when nothing comes out.
    const ref = `photo-${me.id.slice(0, 8)}-${randomUUID()}`;
    const spend = await restAsService("rpc/spend_credits", { method: "POST", body: JSON.stringify({ p_user: me.id, p_amount: 1, p_reason: "site-photo-ai", p_ref: ref }) });
    if (!spend.ok) return spend.status >= 500 ? NextResponse.json({ error: "Could not start just now. Nothing was charged. Please try again." }, { status: 503 }) : NextResponse.json({ error: "A picture made by AI uses 1 credit. Add credits and try again.", needCredits: 1 }, { status: 402 });
    refund = () => restAsService("rpc/grant_credits", { method: "POST", body: JSON.stringify({ p_user: me.id, p_amount: 1, p_reason: "site-photo-ai-refund", p_ref: ref }) });
    const st = card.site?.style ?? {};
    const pal = SITE_PALETTES.find((p) => p.key === st.palette && p.key !== "brand");
    const color = st.palette === "brand" && st.color ? st.color : pal?.mid ?? categoryOf(inputs.setup.category)?.accent;
    const label = kind === "gallery" && slot ? slotsOf(card).find((s) => s.id === slot)?.label ?? "" : "";
    // A dealer's pictures show the brand's real models (the first photo of the first two products), as the build does.
    const dealerRefs = inputs.facts.websiteRole === "dealer" ? inputs.products.map((p) => p.photo || p.images?.[0] || "").filter(Boolean).slice(0, 2) : [];
    const made = await slotImage(me.id, { kind, trade: inputs.setup.categoryLabel || inputs.setup.category || "", tradeKey: inputs.setup.category || "", city: inputs.setup.city || "", label: /^Gallery photo \d+$/.test(label) ? "" : label, dark: pal ? pal.tone === "dark" : false, color, products: dealerRefs }).catch(() => null);
    logImages("site-photo", IMG_MODEL, made ? 1 : 0);
    if (!made) { await refund().catch(() => undefined); return NextResponse.json({ error: "The picture could not be made. Nothing was charged." }, { status: 502 }); }
    newUrl = made;
    next = slot ? setSlot(card, slot, made, kind === "banner" ? await bannerFocus(made).catch(() => null) : null, scope) : addToGallery(card, made, group);
    if (!next) { await refund().catch(() => undefined); return NextResponse.json({ error: "This website has no gallery yet. Nothing was charged." }, { status: 400 }); }
  } else {
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  }
  if (!next) return NextResponse.json({ error: "That picture is not on the website." }, { status: 400 });

  // The facts keep what the website shows, so the next build starts from it.
  // The card's own banner is not a website fact (a rebuild keeps an owner's own card cover by itself, lib/card-facts.ts), nor is the About picture.
  const isFact = action !== "group" && action !== "video" && action !== "album" && action !== "album-remove" && action !== "order" && action !== "cover" && slot !== "cardbanner" && !(slideNo(slot) > 0) && !slot.startsWith("about:");
  // Read before the website is changed: a photo taken off the website but not out of the facts comes back with the next build, a new one is
  // gone with it. (The AI's picture is paid by now, and the facts were read before it.)
  if (isFact && action !== "ai" && !(await loadSavedFacts(me.id))) return NextResponse.json({ error: DETAILS_NOT_READ }, { status: 503 });

  const r = await restAsService(`cards?id=eq.${row.id}&owner_id=eq.${me.id}`, { method: "PATCH", body: JSON.stringify({ data: next }) });
  if (!r.ok) { await refund?.().catch(() => undefined); return NextResponse.json({ error: "Could not save the change. Please try again." }, { status: 500 }); }

  if (isFact) {
    const old = slot ? urlOf(card, slot) : "";
    const put = (f: CardFacts): CardFacts => slot === "banner" || slot === "sitebanner" || slot === "slide:0"
      ? { ...f, bannerUrl: newUrl || f.bannerUrl }
      : action === "remove" ? { ...f, photos: f.photos.filter((u) => u !== old) }
      : action === "replace" || (action === "ai" && slot) ? { ...f, photos: f.photos.includes(old) ? f.photos.map((u) => (u === old ? newUrl : u)) : [...f.photos, newUrl].slice(0, MAX_GALLERY_PHOTOS) }
      : { ...f, photos: [...f.photos, newUrl].slice(0, MAX_GALLERY_PHOTOS) };
    await changeFacts(me.id, put).catch(() => undefined);
  }
  return NextResponse.json({ ok: true, url: newUrl, slots: slotsOf(next, scope), albums: albumsOf(next), oldFirst: oldFirstOf(next) });
  } catch {
    await refund?.().catch(() => undefined);
    return NextResponse.json({ error: "Something went wrong. If a credit was taken it has been given back. Please try again." }, { status: 500 });
  } finally {
    inFlight.delete(me.id);
  }
}
