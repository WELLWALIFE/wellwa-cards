"use client";

// A template is a design with sample content. When the owner picks one, their own details from the setup (name,
// photo, business, phone, city, address, "about") replace the sample ones, so the first thing they see is their card.
import { followers, type Look } from "@/lib/account-facts-calc";
import { SHUBHORA_PAGE_SLUG, isShubhoraSellerCard } from "@/lib/shubhora-page";
import { api, type Profile } from "@/lib/poster-client";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { categoryOf } from "@/lib/poster-categories";
import type { Business } from "@/lib/journey";
import type { FactsResponse } from "@/lib/card-facts";
import type { Card, CardBlock, CardLink } from "@/lib/types";
import { mapLink, socialUrl } from "@/lib/card-compose";

export { isThinCard } from "@/lib/card-facts";

/** A card made on /poster/card/build, handed to the editor for "Edit first". */
export const SEED_KEY = "card-seed";

export type OwnDetails = { name: string; business: string; type: string; photo: string; logo: string; phone: string; email: string; city: string; address: string; about: string };

export async function loadOwnDetails(): Promise<OwnDetails | null> {
  const sb = getBrowserSupabase();
  if (!sb) return null;
  const [{ data }, prof] = await Promise.all([
    sb.auth.getUser(),
    api<{ profiles?: Profile[] }>("/api/poster/profiles").catch(() => null),
  ]);
  const u = data.user;
  if (!u) return null;
  // A staff login edits the business's card: the business's profile speaks, never the staff member's own name or address.
  const staff = !!(u.app_metadata as { staff_owner?: string } | undefined)?.staff_owner;
  const meta = (staff ? {} : u.user_metadata ?? {}) as { display_name?: string; full_name?: string; phone?: string; contact_email?: string; business?: Business };
  const p = prof?.data.profiles?.find((x) => x.is_default) ?? prof?.data.profiles?.[0];
  const b = meta.business ?? {};
  const phone = (p?.phone || meta.phone || "").replace(/\D/g, "").slice(-10);
  const email = u.email && !staff && !/@phone\./.test(u.email) ? u.email : meta.contact_email ?? "";
  return {
    name: meta.display_name || meta.full_name || p?.name || "", business: b.name || "", type: categoryOf(b.category ?? p?.category ?? "")?.en ?? "",
    photo: p?.photo_url ?? "", logo: p?.logo_url ?? "", phone, email,
    city: b.city || p?.city || "", address: b.address || "", about: b.about || "",
  };
}

const uid = () => Math.random().toString(36).slice(2, 10);

/**
 * Template content with the owner's own details in place of the samples. Empty details keep the sample text.
 * Unless `keepSamples` (a brand's own design, e.g. Wellwa, whose prices and FAQ are real), everything that would
 * be untrue on the owner's card is taken out: sample reviews, prices and offer badges, FAQ, offers, captions on
 * our stock art, and the sample "about" text.
 */
export function personalize<T extends Partial<Card>>(data: T, own: OwnDetails | null, opts?: { keepSamples?: boolean; identityOnly?: boolean }): T {
  if (!own) return opts?.keepSamples ? data : withoutSamples(structuredClone(data), null) as T;
  const d: Partial<Card> = structuredClone(data);
  if (own.name) d.name = own.name;
  if (opts?.identityOnly) {
    // A brand card (the Shubhora seller card): the owner's face, name and number go in; the company, title,
    // tagline, about, prices and pages are the brand's and stay exactly as written.
    if (own.photo) d.avatarUrl = own.photo;
    const links: CardLink[] = [...(d.links ?? [])];
    const set = (type: CardLink["type"], label: string, value: string) => {
      if (!value) return;
      const i = links.findIndex((l) => l.type === type);
      if (i >= 0) links[i] = { ...links[i], value }; else links.push({ id: uid(), type, label, value });
    };
    if (own.phone) { set("whatsapp", "WhatsApp", `+91${own.phone}`); set("phone", "Call", `+91${own.phone}`); }
    set("email", "Email", own.email);
    d.links = links;
    const where = [own.address, own.city].filter(Boolean).join(", ");
    if (where) d.pages = (d.pages ?? []).map((pg) => ({ ...pg, blocks: pg.blocks.map((b): CardBlock => (b.kind === "location" ? { ...b, address: where } : b)) }));
    d.seo = { ...(d.seo ?? {}), ...(own.city ? { city: own.city } : {}) };
    return d as T;
  }
  if (own.business) d.company = own.business;
  if (own.type) d.jobTitle = own.type;
  if (own.photo) d.avatarUrl = own.photo;
  else if (own.logo) { d.avatarUrl = own.logo; d.avatarShape = "square"; }
  if (own.logo) d.site = { enabled: d.site?.enabled ?? false, ...d.site, logoUrl: own.logo };
  if (own.city) d.tagline = d.tagline ? d.tagline : own.city;

  // Contact buttons: the owner's number and email instead of the sample ones.
  const links: CardLink[] = [...(d.links ?? [])];
  const set = (type: CardLink["type"], label: string, value: string) => {
    if (!value) return;
    const i = links.findIndex((l) => l.type === type);
    if (i >= 0) links[i] = { ...links[i], value }; else links.push({ id: uid(), type, label, value });
  };
  if (own.phone) { set("whatsapp", "WhatsApp", `+91${own.phone}`); set("phone", "Call", `+91${own.phone}`); }
  set("email", "Email", own.email);
  d.links = links;

  // Their "about", address and city go into the matching blocks.
  const where = [own.address, own.city].filter(Boolean).join(", ");
  d.pages = (d.pages ?? []).map((pg) => ({
    ...pg,
    blocks: pg.blocks.map((b): CardBlock => {
      if (b.kind === "about" && own.about) return { ...b, body: own.about };
      if (b.kind === "location" && where) return { ...b, address: where };
      return b;
    }),
  }));
  d.seo = { ...(d.seo ?? {}), ...(own.city ? { city: own.city } : {}), ...(own.type ? { category: own.type } : {}) };
  return (opts?.keepSamples ? d : withoutSamples(d, own)) as T;
}

const isOurArt = (url?: string) => !!url && url.startsWith("/art/");

/** Takes the template's sample content off (see personalize). Works on `d` in place and returns it. */
function withoutSamples(d: Partial<Card>, own: OwnDetails | null): Partial<Card> {
  const who = own ? own.business || own.name : "";
  const neutral = own && who ? `${who}${own.type ? ` — ${own.type}` : ""}${own.city ? `, ${own.city}` : ""}.` : "";
  const about = own?.about || neutral;
  d.about = about;
  // The sample's face is an invented person's: an owner with no photo of their own yet starts with none, not with a stranger.
  if (isOurArt(d.avatarUrl)) { d.avatarUrl = ""; }
  d.pages = (d.pages ?? [])
    .map((pg) => ({
      ...pg,
      blocks: pg.blocks
        // "-demo" = only true of the sample (office bearers by name, a price list): lib/template-sites.ts.
        .filter((b) => b.kind !== "faq" && b.kind !== "offer" && !/-demo$/.test(b.id ?? ""))
        .map((b): CardBlock => {
          switch (b.kind) {
            case "testimonials": return { ...b, items: [] };
            case "product": return { ...b, items: b.items.map((it) => ({ ...it, price: undefined, mrp: undefined, badge: undefined })) };
            case "gallery": return { ...b, images: b.images.map((im) => (isOurArt(im.url) ? { ...im, label: "" } : im)) };
            case "image":
            case "carousel": return { ...b, images: b.images.map((im) => (isOurArt(im.url) ? { ...im, caption: "" } : im)) };
            case "about": return { ...b, body: about };
            default: return b;
          }
        }),
    }))
    .filter((pg, i) => i === 0 || pg.blocks.length > 0);
  return d;
}

/** The setup is the one place for "who you are": saving it also updates the published V-Card's name, business, photo,
 *  logo and number (never its other content). A changed photo/logo replaces the card photo; an untouched one only
 *  replaces a card photo that still shows the old setup photo.
 *  Only the owner's own card is touched: their primary card (the one made on "Make your V-Card"), or their only card.
 *  With several cards and no primary one, nothing is changed — a card made for someone else is never rewritten.
 *  When the cards cannot be loaded (no internet), nothing is changed either. */
/** The set-up's words and pictures that the live website shows: each one is written onto the card only when it
 *  CHANGED in this save (old → new), so a word the owner typed in the editor is never replaced by a stale set-up. */
export type SetupSync = { about?: string; oldAbout?: string; hours?: string; oldHours?: string; address?: string; oldAddress?: string; /** The map pin / Google Maps link. */ map?: string; /** UPI and social, as typed (undefined = leave as is, "" = take off). */ upi?: string; instagram?: string; facebook?: string; youtube?: string; banner?: string; oldBanner?: string; photos?: string[]; oldPhotos?: string[]; /** "Your role in the shop" (Owner, Founder…): shown under the name on the card. */ designation?: string; oldDesignation?: string };

/** "Mon–Sat 10 AM – 8 PM" → { day: "Mon–Sat", time: "10 AM – 8 PM" }; a line with no time keeps the whole line as the day. */
function hoursRows(text: string): { day: string; time: string }[] {
  return text.split(/\n|·|;/).map((x) => x.trim()).filter(Boolean).slice(0, 7).map((line) => {
    // Only a line that starts with a day word is split ("Mon–Sat 10 AM – 8 PM"); "10 AM – 8 PM" alone stays whole, as the build keeps it.
    const m = /^([A-Za-z\u0900-\u097F][^\d]*?)\s+(\d.*|[Cc]losed.*|बंद.*)$/.exec(line);
    return m ? { day: m[1].trim(), time: m[2].trim() } : { day: line, time: "" };
  });
}

/** What a focused edit (Card & Website → Edit → one screen) opened with, in the words Save sends. */
export type SetupWas = { name: string; business: string; gstin: string; phone: string; whatsapp: string; phone2: string; email: string; map: string; upi: string; instagram: string; facebook: string; youtube: string; photo: string | null; logo: string | null; /** the screen that is open */ screen: string };
export type SetupApply = { name: string; business: string; photo: string | null; logo: string | null; phone: string; /** The GST number (undefined = leave the card as it is; "" = take it off, focused edit only). */ gstin?: string; /** Given by a focused edit: only what was CHANGED in it goes onto the card. A website often has its own name, logo or address, and one word corrected in "About" laid the account's older ones over them (live test, 28 Dec 2026). */ was?: SetupWas; /** A separate WhatsApp number and an optional second number (undefined = leave the card as it is). */ whatsapp?: string; phone2?: string; /** The contact email, when one was typed: the card's Email button follows it. */ email?: string; oldPhoto?: string | null; oldLogo?: string | null; facts?: SetupSync };
/** What the setup's answers make of the card, without saving: the same change Save publishes, so a live window can show it while
 *  the owner types (owner, 24 Oct 2026: "jo change kar raha hai usko sath ke sath dikhana chahiye").
 *  The whole set-up (no `was`) writes everything it holds. A focused edit writes what was changed in it, and nothing else; saved
 *  without any change, it adds what its screen shows and the website has none of. */
export function applySetup(c: Card, s: SetupApply): Card {
  const next = structuredClone(c), was = s.was;
  const moved = (now?: string | null, before?: string | null) => !was || (now ?? "").trim() !== (before ?? "").trim();
  const sameText = (a?: string, b?: string) => (a ?? "").trim().toLowerCase() === (b ?? "").trim().toLowerCase();
  if (s.name && moved(s.name, was?.name)) next.name = s.name;
  if (s.business && moved(s.business, was?.business)) next.company = s.business;
  if (s.gstin !== undefined && moved(s.gstin, was?.gstin)) { if (s.gstin) next.gstin = s.gstin; else if (was) delete next.gstin; }
  const photoChanged = !!s.photo && s.photo !== (was ? was.photo : s.oldPhoto);
  const logoChanged = !!s.logo && s.logo !== (was ? was.logo : s.oldLogo);
  if (was?.screen === "about" && !logoChanged && !moved(s.gstin, was.gstin) && !moved(s.facts?.about, s.facts?.oldAbout) && !moved(s.facts?.designation, s.facts?.oldDesignation)) {
    if (s.gstin && !next.gstin) next.gstin = s.gstin;
    if (s.logo && !next.site?.logoUrl) next.site = { enabled: next.site?.enabled ?? false, ...next.site, logoUrl: s.logo };
  }
  const showsOld = !c.avatarUrl || c.avatarUrl === s.oldPhoto || c.avatarUrl === s.oldLogo;
  // A shop's card shows its logo, not the owner's face: re-saving the setup must never swap the logo
  // for the personal photo. Only a NEW logo changes such a card's picture.
  const preferLogo = c.lead === "business" && !!s.logo;
  if (was) {
    // A new logo also goes where the card's picture is the old logo.
    if (photoChanged && !preferLogo) { next.avatarUrl = s.photo!; next.avatarShape = "circle"; }
    else if (logoChanged && (preferLogo || !s.photo || !c.avatarUrl || c.avatarUrl === s.oldLogo || c.avatarUrl === was.logo)) { next.avatarUrl = s.logo!; next.avatarShape = "square"; }
  }
  else if (!preferLogo && (photoChanged || (s.photo && showsOld))) { next.avatarUrl = s.photo!; next.avatarShape = "circle"; }
  else if ((preferLogo || !s.photo) && (logoChanged || (s.logo && showsOld))) { next.avatarUrl = s.logo!; next.avatarShape = "square"; }
  if (s.logo && (!was || logoChanged)) next.site = { enabled: next.site?.enabled ?? false, ...next.site, logoUrl: s.logo };
  // The WhatsApp number was not read (no internet for a moment): the separate one stays, one that is the mobile follows it.
  const waNow = (s.whatsapp === undefined ? was?.whatsapp : s.whatsapp) || s.phone;
  const callNew = moved(s.phone, was?.phone), waNew = moved(waNow, was && (was.whatsapp || was.phone)), secondNew = s.phone2 !== undefined && moved(s.phone2, was?.phone2);
  if (s.phone && (callNew || waNew || secondNew)) {
    // The first Call link is the mobile; the WhatsApp link is the separate WhatsApp number when there is one; any further Call link is
    // the optional second number — added, kept in step or removed to match what the owner typed (it was copied from the mobile before).
    let seen = 0;
    const links = next.links.flatMap((l) => {
      if (l.type === "whatsapp") return [waNew ? { ...l, value: `+91${waNow}` } : l];
      if (l.type !== "phone") return [l];
      seen += 1;
      if (seen === 1) return [callNew ? { ...l, value: `+91${s.phone}` } : l];
      return !secondNew ? [l] : s.phone2 ? [{ ...l, value: `+91${s.phone2}` }] : [];
    });
    if (s.phone2 && secondNew && seen < 2) {
      const at = links.findIndex((l) => l.type === "phone");
      if (at >= 0) links.splice(at + 1, 0, { id: uid(), type: "phone", label: "Call", value: `+91${s.phone2}` });
    }
    next.links = links;
  }
  if (s.email && moved(s.email, was?.email)) next.links = next.links.map((l) => (l.type === "email" ? { ...l, value: s.email! } : l));
  // The focused edits from Card & Website → Edit (owner's call, 7 Oct 2026): what was changed here lands on the live
  // website at once — before, a new timing or about waited for "Write again".
  const f = s.facts;
  if (f) {
    const changed = (a?: string, b?: string) => (a ?? "").trim() !== (b ?? "").trim() && !!(a ?? "").trim();
    const mapBlocks = (fn: (b: CardBlock) => CardBlock) => { next.pages = next.pages.map((p) => ({ ...p, blocks: p.blocks.map(fn) })); };
    // Written again on another screen (the AI does it for a new name or trade): it follows only where the website shows the old one.
    const aboutThere = next.pages.flatMap((p) => p.blocks).find((b) => b.kind === "about")?.body || next.about || "";
    if (changed(f.about, f.oldAbout) && (!was || was.screen === "about" || !aboutThere.trim() || sameText(aboutThere, f.oldAbout))) {
      next.about = f.about!.trim();
      let first = true;
      mapBlocks((b) => (b.kind === "about" && first ? (first = false, { ...b, body: f.about!.trim() }) : b));
    }
    // The role chosen in Edit → About & logo was kept on the account only; the card went on showing the old one (live walk, 19 Nov 2026).
    if (changed(f.designation, f.oldDesignation)) next.jobTitle = f.designation!.trim();
    if (changed(f.hours, f.oldHours)) mapBlocks((b) => (b.kind === "hours" ? { ...b, rows: hoursRows(f.hours!) } : b.kind === "appointment" ? { ...b, note: f.hours!.trim() } : b));
    // A FAQ answer that tells the old timings ("open Monday to Saturday between 10 AM and 8 PM") is rewritten with the new ones: after a
    // change of timings the website said two different things (found on the live walk, 19 Nov 2026). Only an answer about opening time is touched.
    if (changed(f.hours, f.oldHours)) {
      const line = f.hours!.split(/\n|·|;/).map((x) => x.trim()).filter(Boolean).join(", ");
      const isTime = (q: string, a: string) => /\b\d{1,2}(:\d{2})?\s?(am|pm)\b|\d{1,2}\s?बजे/i.test(a) && /open|timing|hours|close|खुल|समय|बंद/i.test(`${q} ${a}`);
      const hiFaq = next.language === "hi";
      mapBlocks((b) => (b.kind === "faq" ? { ...b, items: b.items.map((it) => (isTime(it.q ?? "", it.a ?? "") ? { ...it, a: hiFaq ? `हमारा समय: ${line}।` : `Our timings: ${line}.` } : it)) } : b));
    }
    // The address and the map pin are the business's own: another branch's address on the website keeps its words and its pin.
    const places = [...next.pages.filter((p) => !p.hidden), ...next.pages.filter((p) => p.hidden)].flatMap((p) => p.blocks).filter((b): b is Extract<CardBlock, { kind: "location" }> => b.kind === "location");
    const showsOldPlace = places.some((b) => sameText(b.address, f.oldAddress)), mainPlace = showsOldPlace ? f.oldAddress : places[0]?.address;
    const mainIds = new Set(places.filter((b) => sameText(b.address, mainPlace)).map((b) => b.id));
    // Only "Map & timings" shows the address; a city changed on another screen follows where the website has the old address.
    const onPlace = !was || was.screen === "where";
    if (changed(f.address, f.oldAddress) && (onPlace || showsOldPlace)) mapBlocks((b) => (b.kind === "location" && mainIds.has(b.id) ? { ...b, address: f.address!.trim() } : b));
    // A website made without a timings or address section (found on the live walk, 24 Oct 2026: the owner filled both and nothing showed,
    // and "Map & timings" never turned ✓) gets one, on its Contact page (else the first page) — the same blocks a fresh build makes.
    const shown = next.pages.filter((p) => !p.hidden);
    const hasKind = (k: CardBlock["kind"]) => shown.some((p) => p.blocks.some((b) => b.kind === k));
    const host = shown.find((p) => p.slug === "contact") ?? shown.find((p) => p.slug === "home") ?? shown[0];
    const hiCard = next.language === "hi";
    const map = (f.map ?? "").trim(), mapNew = !!map && moved(map, was?.map);
    // In a focused edit a missing section comes with its new answer, or when "Map & timings" is saved as it stands; never from another screen.
    const hoursNew = changed(f.hours, f.oldHours), placeNew = onPlace && (changed(f.address, f.oldAddress) || mapNew);
    const asItStands = !was || (onPlace && !hoursNew && !placeNew);
    if (host) {
      const at = () => { const i = host.blocks.findIndex((b) => b.kind === "contact"); return i < 0 ? host.blocks.length : i; };
      if ((f.hours ?? "").trim() && !hasKind("hours") && (asItStands || hoursNew)) host.blocks.splice(at(), 0, { id: uid(), kind: "hours", title: hiCard ? "खुलने का समय" : "Opening hours", rows: hoursRows(f.hours!) });
      if (((f.address ?? "").trim() || map) && !hasKind("location") && (asItStands || placeNew)) host.blocks.splice(at(), 0, { id: uid(), kind: "location", title: hiCard ? "पता" : "Find us", address: (f.address ?? "").trim(), ...(map ? { mapUrl: map } : {}) });
    }
    if (map) mapBlocks((b) => (b.kind === "location" && mainIds.has(b.id) && b.mapUrl !== map && (mapNew || (asItStands && !b.mapUrl)) ? { ...b, mapUrl: map } : b));
    // UPI and social links typed on "UPI & social" reach the card's buttons (they were only read at the first build; found on the live walk).
    const setLink = (type: CardLink["type"], label: string, value: string | undefined) => {
      if (value === undefined) return;
      const at = next.links.findIndex((l) => l.type === type);
      if (!value) { if (at >= 0) next.links = next.links.filter((_, i) => i !== at); return; }
      if (at >= 0) next.links = next.links.map((l, i) => (i === at ? { ...l, value } : l));
      else next.links = [...next.links, { id: uid(), type, label, value }];
    };
    if (map && (mapNew || (asItStands && !next.links.some((l) => l.type === "location")))) setLink("location", "Google Maps", mapLink(map) || undefined);
    const PAY = ["upi", "instagram", "facebook", "youtube"] as const;
    const payNew = PAY.filter((k) => f[k] !== undefined && moved(f[k], was?.[k]));
    const pay = (k: (typeof PAY)[number]): string | undefined => {
      const v = f[k];
      if (v === undefined || !(payNew.includes(k) || (!payNew.length && !!v.trim() && !next.links.some((l) => l.type === k)))) return undefined;
      return k === "upi" ? v.trim().toLowerCase() : socialUrl(k, v);
    };
    setLink("upi", "UPI", pay("upi"));
    setLink("instagram", "Instagram", pay("instagram"));
    setLink("facebook", "Facebook", pay("facebook"));
    setLink("youtube", "YouTube", pay("youtube"));
    if (changed(f.banner, f.oldBanner)) {
      next.coverUrl = f.banner!.trim();
      // The part to keep in view was chosen on the photo that is gone.
      if (next.site) next.site = { ...next.site, hero: { ...(next.site.hero ?? { headline: next.company || next.name, sub: "" }), imageUrl: f.banner!.trim(), ...(next.site.hero?.focusOwn ? { focus: undefined, focusOwn: undefined } : {}) } };
    }
    const fresh = (f.photos ?? []).filter((u) => u && !(f.oldPhotos ?? []).includes(u));
    if (fresh.length) {
      let first = true;
      mapBlocks((b) => (b.kind === "gallery" && first ? (first = false, { ...b, images: [...b.images, ...fresh.filter((u) => !b.images.some((i) => i.url === u)).map((u) => ({ url: u, color: next.themeColor, label: "" }))].slice(0, 12) }) : b));
    }
  }
  return next;
}

/** The card the setup keeps in step (the only one, or the primary of several); null when there is none, or only an untouched draft. */
export async function setupCard(): Promise<Card | null> {
  const { fetchMyCardsStrict } = await import("@/lib/cloud");
  let cards: Card[];
  try { cards = await fetchMyCardsStrict(); } catch { return null; }
  if (!cards.length) return null;
  let c: Card | undefined;
  if (cards.length > 1) {
    const fr = await api<Partial<FactsResponse>>("/api/card/facts").catch(() => null);
    const primary = fr?.ok ? fr.data.facts?.primaryCardId : "";
    c = primary ? cards.find((x) => x.id === primary) : undefined;
  } else c = cards[0];
  return !c || /\byour name\b/i.test(c.name ?? "") ? null : c;
}

export async function syncCardFromSetup(s: SetupApply) {
  const { publishCard } = await import("@/lib/cloud");
  const c = await setupCard();
  if (!c) return;
  const next = applySetup(c, s);
  if (JSON.stringify(next) !== JSON.stringify(c)) await publishCard(next);
}

/** The card after the default profile was changed on "Logo and brand" or "Name and photo" (27 Dec 2026): it takes the new name and logo
 *  where it showed the old ones; what the owner had made different there stays. */
export function applyProfile(c: Card, was: Look, now: Look): Card {
  const f = followers(was, now, { name: c.company, logo: c.site?.logoUrl });
  if (!f.name && !f.logo) return c;
  const next = structuredClone(c);
  if (f.name) next.company = f.name;
  if (f.logo) {
    next.site = { enabled: next.site?.enabled ?? false, ...next.site, logoUrl: f.logo };
    if (was.logo_url && next.avatarUrl === was.logo_url) next.avatarUrl = f.logo;
  }
  return next;
}
export async function syncCardFromProfile(was: Look, now: Look): Promise<void> {
  if (!was.is_default) return;
  const c = await setupCard();
  if (!c) return;
  const next = applyProfile(c, was, now);
  if (next === c) return;
  const { publishCard } = await import("@/lib/cloud");
  await publishCard(next);
}

/** A product row as the Products page keeps it (the fields the live card shows). */
export type ProductSync = { name: string; price?: string | null; mrp?: string | null; photo_url?: string | null; photos?: { url: string }[] | null; benefits?: unknown; offer?: string | null; active?: boolean; category?: string | null; cta_label?: string | null; variants?: unknown };

/** The Products page's rows onto the live website (audit, 7 Oct 2026: a changed price or photo waited for "Write
 *  again"). Every product block on the card: an item whose product still exists takes its current price, MRP, photos
 *  and points; an item whose product was switched off or deleted goes; an active product on no block yet joins the
 *  first product block. Words the AI wrote (desc) stay. Nothing happens without a live card. */
/** The product's own button words and the colours / sizes it comes in (Products screen, migration 0114): written onto the website's
 *  item only when the product has them — an item whose product has none keeps what it had. A variant already on the item keeps its
 *  colour, price and photo (set in the pages editor); only the list of names follows the product. */
export function syncExtras(r: Pick<ProductSync, "cta_label" | "variants">, it: { variants?: { name: string }[] }): { ctaLabel?: string; variants?: { name: string }[] } {
  const cta = (r.cta_label ?? "").trim().slice(0, 24);
  const names = Array.isArray(r.variants) ? [...new Set((r.variants as unknown[]).map((x) => String(x ?? "").trim()).filter(Boolean))].slice(0, 8) : [];
  const key = (n: string) => n.trim().toLowerCase();
  return { ...(cta ? { ctaLabel: cta } : {}), ...(names.length ? { variants: names.map((n) => (it.variants ?? []).find((v) => key(v.name) === key(n)) ?? { name: n }) } : {}) };
}

export async function syncProductsToCard(rows: ProductSync[]) {
  const { fetchMyCardsStrict, publishCard } = await import("@/lib/cloud");
  let cards: Card[];
  try { cards = await fetchMyCardsStrict(); } catch { return; }
  if (!cards.length) return;
  let c: Card | undefined;
  if (cards.length > 1) {
    const fr = await api<Partial<FactsResponse>>("/api/card/facts").catch(() => null);
    const primary = fr?.ok ? fr.data.facts?.primaryCardId : "";
    c = primary ? cards.find((x) => x.id === primary) : undefined;
  } else c = cards[0];
  if (!c || /\byour name\b/i.test(c.name ?? "")) return;
  const imagesOf = (r: ProductSync) => { const list = [...(r.photos ?? []).map((p) => p?.url).filter((u): u is string => !!u), ...(r.photo_url ? [r.photo_url] : [])]; return [...new Set(list)].slice(0, 6); };
  // A partner's own Shubhora card (owner, 19 Oct 2026: "product photos AI se banwaye, site par update nahi hue"): its "Plans and prices"
  // items are the company's — words and prices stay as written — but the PHOTOS the partner put on the Shubhora products follow.
  // Plans and products are matched by plan name (Free / Standard / Premium / Custom), the two are never named alike.
  if (c.kb === "shubhora" || isShubhoraSellerCard(c)) {
    // The packages since 4 Nov 2026: Website Standard, Website Premium, the Growth Plan (monthly), Free, Custom Solutions.
    const plan = (n: string) => (/premium/i.test(n) ? "premium" : /standard/i.test(n) ? "standard" : /growth/i.test(n) ? "growth" : /custom/i.test(n) ? "custom" : /free/i.test(n) ? "free" : "");
    const shots = new Map<string, string[]>();
    for (const r of rows) {
      if (r.active === false || !/shubhora/i.test(`${r.name} ${r.category ?? ""}`)) continue;
      const k = plan(r.name ?? ""), imgs = imagesOf(r).filter((u) => /^https?:\/\//.test(u));   // only the partner's own uploads / AI photos, never our stock art back
      if (k && imgs.length && !shots.has(k)) shots.set(k, imgs);
    }
    if (shots.size) {
      const next = structuredClone(c);
      for (const pg of next.pages) for (const b of pg.blocks) if (b.kind === "product") b.items = b.items.map((it) => { const imgs = shots.get(plan(it.name)); return imgs ? { ...it, images: imgs, imageUrl: imgs[0] } : it; });
      if (JSON.stringify(next) !== JSON.stringify(c)) { await publishCard(next); c = next; }   // the own-products pass below builds on this, not on the stale card
    }
  }
  const own = rows.filter((r) => (r.name ?? "").trim() && !/shubhora/i.test(`${r.name} ${r.category ?? ""}`));
  if (!own.length) return;
  const key = (n: string) => n.trim().toLowerCase().replace(/\s+/g, " ");
  const byName = new Map(own.map((r) => [key(r.name), r]));
  const price = (v?: string | null) => (v ?? "").trim() ? ((/^(₹|rs)/i.test(v!.trim()) ? v!.trim() : `₹${v!.trim()}`)) : "";
  const next = structuredClone(c);
  const seen = new Set<string>();
  let firstBlock: Extract<CardBlock, { kind: "product" }> | null = null;
  for (const pg of next.pages) {
    for (let i = 0; i < pg.blocks.length; i++) {
      const b = pg.blocks[i];
      if (b.kind !== "product") continue;
      // The hidden Shubhora page holds Shubhora's own plans only: owner products that an earlier sync put there are taken off it (they were never shown),
      // and nothing of the owner's is matched or added on it.
      if (pg.hidden || pg.slug === SHUBHORA_PAGE_SLUG) {
        if (pg.slug === SHUBHORA_PAGE_SLUG) b.items = b.items.filter((it) => !byName.has(key(it.name)));
        continue;
      }
      // New products go on a page the visitor can see: never on the hidden Shubhora page (it carries Shubhora's own plans) or any other hidden page
      // (owner, 16 Oct 2026: 12 bulk-added products "did not come on the site" - they had landed on that hidden page).
      if (!pg.hidden && pg.slug !== SHUBHORA_PAGE_SLUG && (!firstBlock || pg.slug === "products")) firstBlock = firstBlock && pg.slug !== "products" ? firstBlock : b;
      b.items = b.items.flatMap((it) => {
        const r = byName.get(key(it.name));
        // A sample item (the build's stand-in while the owner had no products) goes now that there is a product of their own.
        if (!r) return it.sample ? [] : [it];      // not from the Products page (the AI's own or a service) — untouched
        if (r.active === false) return [];          // switched off / deleted → off the website
        seen.add(key(it.name));
        const imgs = imagesOf(r);
        const benefits = Array.isArray(r.benefits) ? (r.benefits as unknown[]).map((x) => String(x ?? "").trim()).filter(Boolean).slice(0, 6) : it.features;
        return [{ ...it, ...(price(r.price) ? { price: price(r.price) } : {}), ...(price(r.mrp) ? { mrp: price(r.mrp) } : {}), ...(imgs.length ? { images: imgs, imageUrl: imgs[0] } : {}), ...(r.offer?.trim() ? { badge: r.offer.trim().slice(0, 30) } : {}), ...syncExtras(r, it), features: benefits.length ? benefits : it.features }];
      });
    }
  }
  const fresh = own.filter((r) => r.active !== false && !seen.has(key(r.name)));
  // A card written without any product block (services only) still gets its first product on the website: a block is made.
  if (fresh.length && !firstBlock) {
    const host = next.pages.find((pg) => pg.slug === "products") ?? next.pages[0];
    if (host) {
      const nb: Extract<CardBlock, { kind: "product" }> = { id: Math.random().toString(36).slice(2, 10), kind: "product", title: "Products", items: [] };
      host.blocks.push(nb);
      firstBlock = nb;
    }
  }
  if (fresh.length && firstBlock) {
    for (const r of fresh.slice(0, 12)) {
      const imgs = imagesOf(r);
      firstBlock.items.push({ name: r.name.trim().slice(0, 60), ...(price(r.price) ? { price: price(r.price) } : {}), ...(price(r.mrp) ? { mrp: price(r.mrp) } : {}), ...(imgs.length ? { images: imgs, imageUrl: imgs[0] } : {}), ...(r.offer?.trim() ? { badge: r.offer.trim().slice(0, 30) } : {}), features: Array.isArray(r.benefits) ? (r.benefits as unknown[]).map((x) => String(x ?? "").trim()).filter(Boolean).slice(0, 6) : [], specs: [] });
    }
  }
  // The products have a page of their own, as they did when the card was built with products (owner, 14 Oct 2026): a card
  // written without any gets a "Products" page in the menu the first time products are added, and the block moves there.
  if (!next.pages.some((pg) => pg.slug === "products")) {
    // The block may sit on the home page or on the Services page (a trade whose catalogue is services lists its products there).
    const from = next.pages.find((pg) => !pg.hidden && (pg.slug === "home" || pg.slug === "services" || pg === next.pages[0]) && pg.blocks.some((b) => b.kind === "product" && b.items.length));
    const bi = from ? from.blocks.findIndex((b) => b.kind === "product" && b.items.length) : -1;
    if (from && bi >= 0) {
      const block = from.blocks[bi] as Extract<CardBlock, { kind: "product" }>;
      from.blocks.splice(bi, 1);
      next.pages.splice(1, 0, { id: Math.random().toString(36).slice(2, 10), slug: "products", label: next.language === "hi" ? "प्रोडक्ट" : "Products", blocks: [{ ...block, title: block.title || (next.language === "hi" ? "हमारे प्रोडक्ट" : "Products") }] });
    }
  }
  if (JSON.stringify(next) !== JSON.stringify(c)) await publishCard(next);
}
