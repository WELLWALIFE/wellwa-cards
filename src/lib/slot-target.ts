// Where a slot's words live in the card, and how to write them back (on-page editor round 2, docs/on-page-editor.md): the owner taps a
// word on the page and types there; the page names the slot (lib/site-slots.ts), this finds the card field behind it. Only the owner's
// own words are written here (kind "text"); the shop's data (price, phone, address, a customer's review) opens its own field instead.
//
// The lists are read the way the website draws them (components/site-adv/content.ts buildContent): the visible pages' blocks, empty
// blocks left out, numbers from 1 by place in that list (site-slots.ts NUMBERS). A section the page draws from ONE block (data-blk,
// flow.tsx) counts within that block: "about.title" on the About page is that page's own About, not the Home page's (28 Dec 2026: a
// tap on "Our story" there showed and changed Home's "About us"). Pure module: the page, the editor and the tests use it.
import type { Card, CardBlock, CardPage } from "./types";
import { isEmptyBlock } from "./site-home";
import { slotDef } from "./site-slots";
import { draftWordsTarget } from "./site-drafts";
import { advancedItems, homeSlugOf } from "./site-advanced";
import { headsOf, isHeadPart, isOwnPart, withHead } from "./site-heads";
import { catalogOf, cleanCatalog } from "./site-catalog";
import { isPicPlace, picsOf, withPic } from "./site-pics";
import { ownDrawn } from "./home-parts";
import { portfolioPhotos } from "./module-portfolio";
import { cleanPoints } from "./site-points";
import { splitGlyph } from "./glyph";

export type SlotTarget = {
  /** The words in the card now (what the owner is changing). */
  value: string;
  /** The card with the new words written in. */
  write: (card: Card, words: string) => Card;
};

const visiblePages = (card: Card): CardPage[] => {
  const hidden = new Set(card.site?.hidden ?? []);
  return card.pages.filter((p) => !p.hidden && !hidden.has(p.slug));
};
const visibleBlocks = (card: Card): CardBlock[] => visiblePages(card).flatMap((p) => p.blocks).filter((b) => !isEmptyBlock(b));
const ofKind = <K extends CardBlock["kind"]>(card: Card, kind: K) => visibleBlocks(card).filter((b): b is Extract<CardBlock, { kind: K }> => b.kind === kind);
const isStepList = (b: Extract<CardBlock, { kind: "services" }>) => /^\s*1[.)]\s/.test(b.items[0]?.name ?? "");
/** The blocks of a kind the tapped section is drawn from: the one block it stands in (`blockId`), else the website's list — without
 *  Home's sections that stand by themselves (lib/home-parts.ts). */
function listOf<K extends CardBlock["kind"]>(card: Card, kind: K, blockId?: string, ok: (b: Extract<CardBlock, { kind: K }>) => boolean = () => true): Extract<CardBlock, { kind: K }>[] {
  const near = blockId ? visibleBlocks(card).find((b) => b.id === blockId) : undefined;
  if (near?.kind === kind && ok(near as Extract<CardBlock, { kind: K }>)) return [near as Extract<CardBlock, { kind: K }>];
  const alone = ownDrawn(card);
  return ofKind(card, kind).filter((b) => !alone.has(b.id) && ok(b));
}

/** The card with one block replaced (found by id on whichever page holds it). */
function withBlock(card: Card, id: string, next: (b: CardBlock) => CardBlock): Card {
  return { ...card, pages: card.pages.map((p) => (p.blocks.some((b) => b.id === id) ? { ...p, blocks: p.blocks.map((b) => (b.id === id ? next(b) : b)) } : p)) };
}

/** A steps list's entry keeps its "1. " (it is what makes a services list the steps). */
const stepPrefix = (s: string) => /^\s*\d+[.)]\s*/.exec(s)?.[0] ?? "";

/** Words within the slot's limit (an owner typing past it on the page is stopped there, not cut later). */
function fit(name: string, words: string): string {
  const s = words.replace(/\s+/g, " ").trim();
  const max = slotDef(name)?.max;
  return max ? Array.from(s).slice(0, max).join("") : s;
}
/** Paragraphs kept: a long text slot (About) keeps its line breaks. */
function fitParas(name: string, words: string): string {
  const max = slotDef(name)?.max;
  const s = words.replace(/\r/g, "").split(/\n{2,}|\n/).map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n\n");
  return max ? Array.from(s).slice(0, max).join("") : s;
}

/** One field of the banner's settings (site.banner) changed; "" takes it away, and the setting itself when nothing is left. */
function withBanner(c: Card, field: "kicker" | "badge" | "phone", v: string): Card {
  const b: Record<string, unknown> = { ...((c.site as { banner?: Record<string, unknown> } | undefined)?.banner ?? {}) };
  if (v) b[field] = v; else delete b[field];
  return { ...c, site: { ...(c.site ?? { enabled: true }), banner: Object.keys(b).length ? b : undefined } as Card["site"] };
}

/**
 * The card field behind a TEXT slot, or null when the slot is not the owner's words or cannot be found (the page then keeps the ✏️ way:
 * the editor opens that section). `page` is the slug of the page on screen and `blockId` the block the tapped words sit in (data-blk /
 * data-hk), for `block.<n>.*`; without it, the n-th block of that page.
 */
export function textSlotTarget(card: Card, name: string, page?: string, blockId?: string, opts?: { /** The page is shown in Hindi (a drafted section's own words are kept per language). */ hi?: boolean }): SlotTarget | null {
  const def = slotDef(name);
  const parts = name.split(".");
  // A SERVICE the owner lists (a course, a treatment — the services block's own entry) is typed in place like any other words: its name
  // and its line (owner, 15 Dec 2026: "text jahan website hai wahin pe likh sakein"). A PRODUCT stays shop data (its sheet, ✏️).
  if (parts[0] === "item" && parts.length === 3 && (parts[2] === "name" || parts[2] === "line")) {
    // The website numbers every item (products, then services) as advancedItems() lists them; that list holds copies, so the entry is
    // found again in the card: the same place among the services, checked by its name.
    const all = advancedItems(card);
    const n = Number(parts[1]);
    const a = all[n - 1];
    if (!a || a.kind !== "service") return null;
    const ord = all.slice(0, n).filter((x) => x.kind === "service").length - 1;
    const list = ofKind(card, "services").filter((b) => !/^\s*1[.)]\s/.test(b.items[0]?.name ?? "")).flatMap((b) => b.items.map((it, i) => ({ b, i, it }))).filter((x) => (x.it.name ?? "").trim());
    const same = (x: (typeof list)[number]) => (x.it.name ?? "").trim() === a.item.name;
    const hit = list[ord] && same(list[ord]) ? list[ord] : list.find(same);
    if (!hit) return null;
    const field = parts[2] === "name" ? "name" : "desc";
    const cut = (w: string) => w.replace(/\s+/g, " ").trim().slice(0, field === "name" ? 80 : 200);
    return {
      value: String((hit.b.items[hit.i] as unknown as Record<string, unknown>)[field] ?? ""),
      write: (c, w) => (field === "name" && !cut(w) ? c : withBlock(c, hit.b.id, (b) => ({ ...b, items: (b as typeof hit.b).items.map((x, j) => (j === hit.i ? { ...x, [field]: cut(w) } : x)) }) as CardBlock)),
    };
  }
  // The business's name where the page shows it (header, footer, the About's plate): typed there, it is the name everywhere.
  if (name === "header.name") {
    const cut = (w: string) => Array.from(w.replace(/\s+/g, " ").trim()).slice(0, 60).join("");
    return { value: card.company ?? "", write: (c, w) => (cut(w) ? { ...c, company: cut(w) } : c) };
  }
  if (!def || def.kind !== "text") return null;

  // The footer's line: the business's own tagline (with none, the footer shows the start of the About — typing here gives it one).
  // The owner's own footer line (site.heads.footer.line) is the one drawn when set: typing on it writes there, not the tagline.
  // (`footer.line`: the design draws the banner's line there; typing on it gives the footer its own line and leaves the banner alone.)
  const ownFoot = headsOf(card)?.footer?.line;
  if (name === "footer.line" || (name === "footer.lede" && ownFoot)) return { value: ownFoot || (card.site?.hero?.sub ?? ""), write: (c, w) => ({ ...c, site: { ...(c.site ?? { enabled: true }), heads: withHead(headsOf(c), "footer", { line: Array.from(w.replace(/\s+/g, " ").trim()).slice(0, 160).join("") }) ?? undefined } as Card["site"] }) };
  if (name === "footer.lede") return { value: card.tagline ?? "", write: (c, w) => ({ ...c, tagline: Array.from(w.replace(/\s+/g, " ").trim()).slice(0, 160).join("") }) };
  // The About's opening line is the first sentence of the About itself: a tap there types the About.
  if (name === "about.lede") return textSlotTarget(card, "about.text", page, blockId, opts);

  // The heading of a section the owner added to Home (lib/home-parts.ts): that section's own title, never the design's section of its kind.
  if (parts.length === 2 && parts[1] === "title" && isHeadPart(parts[0]) && blockId && ownDrawn(card).has(blockId)) {
    const b = visibleBlocks(card).find((q) => q.id === blockId);
    return b ? { value: "title" in b && typeof b.title === "string" ? b.title : "", write: (c, w) => withBlock(c, b.id, (q) => ({ ...q, title: fit(name, w) }) as CardBlock) } : null;
  }

  // The heading over the offerings: the title of the block they come from (the products block, else the services list that is not steps).
  if (name === "services.title") {
    const near = blockId ? visibleBlocks(card).find((b) => b.id === blockId) : undefined;
    const pb = near?.kind === "services" ? undefined : listOf(card, "product", blockId).find((b) => b.items.some((p) => (p.name ?? "").trim()));
    const blk = pb ?? listOf(card, "services", blockId, (b) => !isStepList(b)).find((b) => b.items.some((s) => (s.name ?? "").trim()));
    return blk ? { value: blk.title ?? "", write: (c, w) => withBlock(c, blk.id, (b) => ({ ...b, title: fit(name, w) }) as CardBlock) } : null;
  }

  // "Good to know" points (about.<n>.point): the n-th point of the list the website reads them into (content.ts highlights): filler, near
  // repeats and a point cut in the middle of a word are left out there, so they are not counted here either (28 Dec 2026: with a filler
  // point above it, a tap changed the point before the one shown). A mark in front ("🎓 ") stays.
  if (parts[0] === "about" && parts.length === 3 && parts[2] === "point") {
    const hl = listOf(card, "highlights").find((b) => !b.items.some((x) => (x ?? "").startsWith("✅")));
    if (!hl) return null;
    const read = hl.items.map((s, i) => ({ i, full: (s ?? "").trim(), t: splitGlyph((s ?? "").trim()).text.trim() })).filter((x) => x.t && !(x.t.length === 40 && /[a-z]$/i.test(x.t) && !/\s/.test(x.t.slice(-1))));
    const shown = cleanPoints(read.map((x) => x.t));
    const hit = read.find((x) => x.t === shown[Number(parts[1]) - 1]);
    if (!hit) return null;
    const mark = hit.full.slice(0, Math.max(0, hit.full.lastIndexOf(hit.t)));
    return { value: hit.t, write: (c, w) => (fit(name, w) ? withBlock(c, hl.id, (b) => ({ ...b, items: (b as typeof hl).items.map((x, j) => (j === hit.i ? `${mark}${fit(name, w)}` : x)) }) as CardBlock) : c) };
  }
  // One paragraph of the About (about.<n>.text), where a design draws each paragraph by itself; emptied, the paragraph goes.
  if (parts[0] === "about" && parts.length === 3 && parts[2] === "text") {
    const whole = textSlotTarget(card, "about.text", page, blockId, opts);
    const n = Number(parts[1]) - 1;
    const at = (s: string) => s.split(/\n+/).map((x) => x.trim()).filter(Boolean);
    const paras = at(whole?.value ?? "");
    if (!whole || !paras[n]) return null;
    return { value: paras[n], write: (c, w) => {
      const now = textSlotTarget(c, "about.text", page, blockId, opts); if (!now) return c;
      const list = at(now.value); list.splice(n, 1, ...at(w));
      return list.length ? now.write(c, list.join("\n\n")) : c;
    } };
  }
  // The small label and the line of the products / services section (site.catalog), the same on Home and on the list's own page.
  if (name === "services.kicker" || name === "services.lede") {
    const f = name === "services.kicker" ? "kicker" : "line";
    return { value: catalogOf(card)?.[f] ?? "", write: (c, w) => ({ ...c, site: { ...(c.site ?? { enabled: true }), catalog: cleanCatalog({ ...(catalogOf(c) ?? {}), [f]: fit(name, w) }) ?? undefined } as Card["site"] }) };
  }

  // A drafted section's own heading / line (Phase 7, lib/site-drafts.ts): the recipe's words in the language on show, within the recipe's
  // rules. Words a recipe takes `from` a shop slot are drawn in that slot's name and land in the cases below, as before.
  if (parts[0] === "draft") return draftWordsTarget(card, name, !!opts?.hi);

  // The banner: the owner's own words over the ones the build wrote.
  // The small line over them is the Banner panel's own field (site.banner.kicker), drawn as typed in every design; emptied, the line the
  // design makes is back (the kind of work and the city). Until 28 Dec 2026 a first tap wrote the trade's word instead: "Fresh every day"
  // came out as "Fresh every day · Hisar".
  const ownBanner = (card.site as { banner?: { kicker?: string; badge?: string } } | undefined)?.banner;
  if (name === "hero.kicker") return { value: ownBanner?.kicker ?? "", write: (c, w) => withBanner(c, "kicker", fit(name, w)) };
  // The offer tag over the banner's words (Banner panel → Offer tag); emptied, the tag is gone.
  if (name === "hero.badge") return { value: ownBanner?.badge ?? "", write: (c, w) => withBanner(c, "badge", fit(name, w)) };
  if (name === "hero.title" || name === "hero.sub") {
    const field = name === "hero.title" ? "headline" : "sub";
    const hero = card.site?.hero ?? { headline: "", sub: "" };
    return {
      value: String((hero as Record<string, unknown>)[field] ?? ""),
      write: (c, w) => ({ ...c, site: { ...(c.site ?? { enabled: true }), hero: { headline: "", sub: "", ...(c.site?.hero ?? {}), [field]: fit(name, w) } } as Card["site"] }),
    };
  }

  // One of the owner's own banners (site.hero.slides): hero.<n>.title / hero.<n>.sub.
  if (parts[0] === "hero" && parts.length === 3 && (parts[2] === "title" || parts[2] === "sub")) {
    const i = Number(parts[1]) - 1;
    const sl = card.site?.hero?.slides?.[i];
    if (!sl) return null;
    const field = parts[2] === "title" ? "headline" : "sub";
    return {
      value: String((sl as Record<string, unknown>)[field] ?? ""),
      write: (c, w) => ({ ...c, site: { ...(c.site ?? { enabled: true }), hero: { headline: "", sub: "", ...(c.site?.hero ?? {}), slides: (c.site?.hero?.slides ?? []).map((x, j) => (j === i ? { ...x, [field]: fit(`hero.${parts[2]}`, w) } : x)) } } as Card["site"] }),
    };
  }

  // The top of a page other than Home: its name (the menu says the same word) and the line under it (CardPage.label / .head.line).
  if ((name === "page.title" || name === "page.lede") && page && page !== homeSlugOf(card)) {
    const pg = card.pages.find((p) => p.slug === page);
    if (!pg) return null;
    const put = (c: Card, f: (p: Card["pages"][number]) => Card["pages"][number]): Card => ({ ...c, pages: c.pages.map((p) => (p.slug === page ? f(p) : p)) });
    if (name === "page.title") return { value: pg.label ?? "", write: (c, w) => (fit(name, w) ? put(c, (p) => ({ ...p, label: fit(name, w) })) : c) };
    return { value: pg.head?.line ?? "", write: (c, w) => put(c, (p) => { const { line: _was, ...rest } = p.head ?? {}; void _was; const line = fit(name, w); return { ...p, head: line ? { ...rest, line } : rest }; }) };
  }

  // About: the first About block of the website, else the card's own about.
  if (name === "about.title" || name === "about.text") {
    const ab = listOf(card, "about", blockId)[0];
    if (name === "about.title") return ab ? { value: ab.title ?? "", write: (c, w) => withBlock(c, ab.id, (b) => ({ ...b, title: fit(name, w) }) as CardBlock) } : null;
    return ab
      ? { value: ab.body ?? "", write: (c, w) => withBlock(c, ab.id, (b) => ({ ...b, body: fitParas(name, w) }) as CardBlock) }
      : { value: card.about ?? "", write: (c, w) => ({ ...c, about: fitParas(name, w) }) };
  }

  // Questions: the n-th answered question across the website's FAQ blocks.
  if (parts[0] === "faq" && parts.length === 3 && (parts[2] === "q" || parts[2] === "a")) {
    const n = Number(parts[1]);
    const list = listOf(card, "faq", blockId).flatMap((b) => b.items.map((it, i) => ({ b, i, it }))).filter((x) => (x.it.q ?? "").trim() && (x.it.a ?? "").trim());
    const hit = list[n - 1];
    if (!hit) return null;
    const f = parts[2] as "q" | "a";
    return { value: hit.it[f] ?? "", write: (c, w) => withBlock(c, hit.b.id, (b) => ({ ...b, items: (b as typeof hit.b).items.map((x, j) => (j === hit.i ? { ...x, [f]: fit(name, w) } : x)) }) as CardBlock) };
  }

  // Steps ("how it works"): the n-th entry of the services lists that number their entries.
  if (parts[0] === "step" && parts.length === 3 && (parts[2] === "name" || parts[2] === "text")) {
    const n = Number(parts[1]);
    const list = listOf(card, "services", blockId, isStepList).flatMap((b) => b.items.map((it, i) => ({ b, i, it }))).filter((x) => (x.it.name ?? "").trim());
    const hit = list[n - 1];
    if (!hit) return null;
    if (parts[2] === "name") {
      const pre = stepPrefix(hit.it.name);
      return { value: hit.it.name.slice(pre.length), write: (c, w) => withBlock(c, hit.b.id, (b) => ({ ...b, items: (b as typeof hit.b).items.map((x, j) => (j === hit.i ? { ...x, name: `${pre}${fit(name, w)}` } : x)) }) as CardBlock) };
    }
    return { value: hit.it.desc ?? "", write: (c, w) => withBlock(c, hit.b.id, (b) => ({ ...b, items: (b as typeof hit.b).items.map((x, j) => (j === hit.i ? { ...x, desc: fit(name, w) } : x)) }) as CardBlock) };
  }

  // The owner's own blocks drawn as they are: block.<n>.title / .text on the page on screen.
  if (parts[0] === "block" && parts.length === 3 && (parts[2] === "title" || parts[2] === "text")) {
    // By the block's own id when the page gives it (data-blk / data-hk): the surest; else the n-th block of the page on screen.
    const pg = card.pages.find((p) => p.slug === (page || "home")) ?? card.pages[0];
    const blk = (blockId ? card.pages.flatMap((p) => p.blocks).find((b) => b.id === blockId) : undefined) ?? (pg?.blocks ?? [])[Number(parts[1]) - 1];
    if (!blk) return null;
    if (parts[2] === "title") return "title" in blk ? { value: (blk as { title?: string }).title ?? "", write: (c, w) => withBlock(c, blk.id, (b) => ({ ...b, title: fit(name, w) }) as CardBlock) } : null;
    const key = "body" in blk ? "body" : "text" in blk ? "text" : null;
    if (!key) return null;
    return { value: String((blk as Record<string, unknown>)[key] ?? ""), write: (c, w) => withBlock(c, blk.id, (b) => ({ ...b, [key]: key === "body" ? fitParas(name, w) : fit(name, w) }) as CardBlock) };
  }

  // A line of the owner's own list drawn as it is: block.<n>.<k>.item — a highlights point (its ✅ / emoji mark stays) or a service's name.
  if (parts[0] === "block" && parts.length === 4 && parts[3] === "item") {
    const pg = card.pages.find((p) => p.slug === (page || "home")) ?? card.pages[0];
    const blk = (blockId ? card.pages.flatMap((p) => p.blocks).find((b) => b.id === blockId) : undefined) ?? (pg?.blocks ?? [])[Number(parts[1]) - 1];
    const k = Number(parts[2]) - 1;
    if (!blk || !(k >= 0)) return null;
    if (blk.kind === "highlights" && typeof blk.items[k] === "string") {
      const full = blk.items[k] ?? "";
      const mark = /^\s*(?:✅|✔️?|[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]\uFE0F?)\s*/u.exec(full)?.[0] ?? "";
      return { value: full.slice(mark.length), write: (c, w) => (fit(name, w) ? withBlock(c, blk.id, (b) => ({ ...b, items: (b as typeof blk).items.map((x, j) => (j === k ? `${mark}${fit(name, w)}` : x)) }) as CardBlock) : c) };
    }
    if (blk.kind === "services" && blk.items[k]) {
      const pre = stepPrefix(blk.items[k].name ?? "");
      return { value: (blk.items[k].name ?? "").slice(pre.length), write: (c, w) => (fit(name, w) ? withBlock(c, blk.id, (b) => ({ ...b, items: (b as typeof blk).items.map((x, j) => (j === k ? { ...x, name: `${pre}${fit(name, w)}` } : x)) }) as CardBlock) : c) };
    }
    return null;
  }

  // Every other heading of Home: the owner's own small label, heading and line for that section (site.heads). Nothing of the owner's yet:
  // the value is "" and the page starts from the design's words; emptied again, the design's words are back.
  if (parts.length === 2 && isOwnPart(parts[0]) && parts[0] !== "footer" && (parts[1] === "kicker" || parts[1] === "title" || parts[1] === "lede") && (!page || page === homeSlugOf(card))) {
    const part = parts[0], f = parts[1] === "lede" ? "line" : parts[1];
    if (part === "about" && f !== "kicker") return null;
    return { value: headsOf(card)?.[part]?.[f] ?? "", write: (c, w) => ({ ...c, site: { ...(c.site ?? { enabled: true }), heads: withHead(headsOf(c), part, { [f]: fit(name, w) }) ?? undefined } as Card["site"] }) };
  }

  return null;
}

/**
 * The card field behind a PHOTO slot (round 2: tap a photo → Replace), or null when the photo is not stored in a place of its own —
 * a product's photo (shop data: its product sheet). A picture a section borrows from the page's photos (a banner's small picture, the
 * photo behind a band) keeps the owner's pick under that place's own name (lib/site-pics.ts).
 */
export function photoSlotTarget(card: Card, name: string, page?: string, blockId?: string): SlotTarget | null {
  // The part to keep in view was chosen on the photo that goes: the new one starts without (the server reads it on Save).
  const NO_FOCUS = { focus: undefined, focusOwn: undefined };
  const parts = name.split(".");
  if (isPicPlace(name)) return { value: picsOf(card)?.[name] ?? "", write: (c, u) => ({ ...c, site: { ...(c.site ?? { enabled: true }), pics: withPic(picsOf(c), name, u) } as Card["site"] }) };
  // The owner's own photo (a person's website: the portrait in the banner and the About).
  if (name === "owner.photo") return { value: card.avatarUrl ?? "", write: (c, u) => ({ ...c, avatarUrl: u }) };
  // One of the owner's own banners (site.hero.slides): hero.<n>.photo. A banner the design builds from the page's photos has no place.
  if (parts[0] === "hero" && parts.length === 3 && parts[2] === "photo") {
    const i = Number(parts[1]) - 1;
    const sl = card.site?.hero?.slides?.[i];
    if (!sl) return null;
    return { value: sl.imageUrl ?? "", write: (c, u) => ({ ...c, site: { ...(c.site ?? { enabled: true }), hero: { headline: "", sub: "", ...(c.site?.hero ?? {}), slides: (c.site?.hero?.slides ?? []).map((x, j) => (j === i ? { ...x, imageUrl: u, ...NO_FOCUS } : x)) } } as Card["site"] }) };
  }
  // The banner's separate photo for phones (Banner panel → Photo).
  if (name === "hero.phone") return { value: (card.site as { banner?: { phone?: string } } | undefined)?.banner?.phone ?? "", write: (c, u) => withBanner(c, "phone", u) };
  // The banner's own photo.
  if (name === "hero.photo") {
    return { value: card.site?.hero?.imageUrl ?? "", write: (c, u) => ({ ...c, site: { ...(c.site ?? { enabled: true }), hero: { headline: "", sub: "", ...(c.site?.hero ?? {}), imageUrl: u, ...NO_FOCUS } } as Card["site"] }) };
  }
  // The logo in the header and footer.
  if (name === "header.logo") return { value: card.site?.logoUrl ?? "", write: (c, u) => ({ ...c, site: { ...(c.site ?? { enabled: true }), logoUrl: u } as Card["site"] }) };
  // About: the first About block's photo (a card with no About block has nowhere to keep one).
  if (name === "about.photo") {
    const ab = listOf(card, "about", blockId)[0];
    return ab ? { value: ab.imageUrl ?? "", write: (c, u) => withBlock(c, ab.id, (b) => ({ ...b, imageUrl: u }) as CardBlock) } : null;
  }
  // An inner page's own top photo.
  if (name === "page.photo") {
    const slug = page || "home";
    const pg = card.pages.find((p) => p.slug === slug);
    if (!pg) return null;
    return { value: pg.head?.photo ?? "", write: (c, u) => ({ ...c, pages: c.pages.map((p) => (p.slug === slug ? { ...p, head: { ...(p.head ?? {}), photo: u, noPhoto: false } } : p)) }) };
  }
  // The n-th photo of the website's gallery: the gallery blocks' photos in page order (content.ts draws them first), each photo once and
  // without the albums the Portfolio draws; after them the owner's photo strips. Inside one section: that section's own photos.
  if (parts[0] === "gallery" && parts.length === 3 && parts[2] === "photo") {
    const near = blockId ? visibleBlocks(card).find((b) => b.id === blockId) : undefined;
    const pf = portfolioPhotos(card);
    const goods = new Set(ofKind(card, "product").flatMap((b) => b.items).flatMap((p) => [...(p.images ?? []), p.imageUrl ?? ""]));
    const strips = near?.kind === "carousel" || near?.kind === "image" ? [near] : near?.kind === "gallery" ? [] : [...listOf(card, "carousel"), ...listOf(card, "image")];
    const list = [
      ...(near?.kind === "carousel" || near?.kind === "image" ? [] : listOf(card, "gallery", blockId)).flatMap((b) => b.images.map((im, i) => ({ b, i, url: im.url ?? "" }))),
      ...strips.flatMap((b) => b.images.map((im, i) => ({ b, i, url: im.url ?? "" }))).filter((x) => near || !goods.has(x.url)),
    ].filter((x, i, a) => x.url && !pf.has(x.url) && a.findIndex((y) => y.url === x.url) === i);
    const hit = list[Number(parts[1]) - 1];
    if (!hit) return null;
    return { value: hit.url, write: (c, u) => withBlock(c, hit.b.id, (b) => ({ ...b, images: (b as typeof hit.b).images.map((im, j) => (j === hit.i ? { ...im, url: u } : im)) }) as CardBlock) };
  }
  // A photo of the owner's own block (gallery / image / carousel / about): block.<n>.<k>.photo, or block.<n>.photo for its one photo.
  if (parts[0] === "block" && parts[parts.length - 1] === "photo" && (parts.length === 3 || parts.length === 4)) {
    const pg = card.pages.find((p) => p.slug === (page || "home")) ?? card.pages[0];
    const blk = (blockId ? card.pages.flatMap((p) => p.blocks).find((b) => b.id === blockId) : undefined) ?? (pg?.blocks ?? [])[Number(parts[1]) - 1];
    if (!blk) return null;
    if (blk.kind === "about" && parts.length === 3) return { value: blk.imageUrl ?? "", write: (c, u) => withBlock(c, blk.id, (b) => ({ ...b, imageUrl: u }) as CardBlock) };
    if ((blk.kind === "gallery" || blk.kind === "image" || blk.kind === "carousel") && parts.length === 4) {
      const k = Number(parts[2]) - 1;
      const im = blk.images[k];
      if (!im) return null;
      return { value: im.url ?? "", write: (c, u) => withBlock(c, blk.id, (b) => ({ ...b, images: (b as typeof blk).images.map((x, j) => (j === k ? { ...x, url: u } : x)) }) as CardBlock) };
    }
    return null;
  }
  return null;
}

/* ================= several at once: a Save, and a card that came back fresh ================= */

export type TypedWords = { slot: string; text: string; /** the words that stood there */ was?: string; page?: string; blockId?: string; hi?: boolean };
export type TappedPhoto = { slot: string; url: string; /** the photo that stood there */ was?: string; page?: string; blockId?: string };

/** The photos an owner changed by a tap, put in their places. A photo of the gallery is known by its number; when the sections changed
 *  places in between, another photo has that number now — the one that stood there (`was`) is looked for among them instead.
 *  `untouched` = only where that photo still stands: one changed on another screen meanwhile is the newer choice and stays. */
export function withPhotos<C extends Card>(card: C, photos: readonly TappedPhoto[], untouched = false): C {
  let out: Card = card;
  for (const p of photos) {
    const at = (slot: string) => photoSlotTarget(out, slot, p.page || undefined, p.blockId);
    let t = at(p.slot);
    if (t && t.value === p.url) continue;
    if (untouched && t && p.was !== undefined && t.value !== p.was && !/^gallery\.\d+\.photo$/.test(p.slot)) continue;
    if (p.was && t?.value !== p.was && /^gallery\.\d+\.photo$/.test(p.slot)) {
      let hit: SlotTarget | null = null;
      for (let n = 1; n <= 200 && !hit; n++) { const g = at(`gallery.${n}.photo`); if (!g) break; if (g.value === p.was) hit = g; }
      t = hit;
    }
    if (t) out = t.write(out, p.url);
  }
  return out as C;
}

/** Words typed and photos changed on the page that are not saved yet, on a card that came back fresh from the server (another screen's
 *  own Save): without this they were gone from the window, and from the next Save. What that other screen changed itself is newer, and stays. */
export function withTyped<C extends Card>(card: C, words: readonly TypedWords[], photos: readonly TappedPhoto[] = []): C {
  let out: Card = card;
  for (const w of words) { const t = textSlotTarget(out, w.slot, w.page || undefined, w.blockId, { hi: w.hi }); if (t && (w.was === undefined || t.value === w.was)) out = t.write(out, w.text); }
  return withPhotos(out, photos, true) as C;
}
