// What the Home page is made of, in ONE list for every design (owner, 27 Dec 2026: "एडिट का ऑप्शन सभी का सिमिलर रहना चाहिए। डिजाइन कोई भी
// हो, एडिट कर पाए").
//
// * A whole-page design (Showroom, Kitchen …) draws its Home from the whole card: its own sections, in a list the owner moves and hides
//   (`site.advanced.parts.order / .hide`, site-advanced.ts wholeSections).
// * A design made of sections, on a website that came complete from its trade's template (template-fill.ts), does the same with nine
//   sections (HOME_SECTIONS), in the design's own order. So all twelve designs of a trade have the products, the photos and the address
//   on Home, and moving, hiding and adding work the same in every one of them.
// * What the owner adds to Home himself or herself is a section of its own in that list, in every design: "own-<the block's id>".
//
// Every other website keeps the Home it has today: a design made of sections draws the Home page's own blocks one after another (flow.tsx,
// `homeList` is null), and a whole-page design draws a block as a section of its own only when the owner asked for it.
// Pure: the renderer, the editor, the design chooser and the tests read this one file.
import type { Card, CardBlock } from "./types";
import {
  HOME_SECTIONS, SHOWROOM_SECTION_LABELS, advancedItems, homeSlugOf, isOwnKey, showroomOrder, wholeSections,
  type HomeKey, type OwnSection, type SectionKey, type ShowroomParts, type ShowroomSection,
} from "./site-advanced";
import { isEmptyBlock } from "./site-home";
import { partFor } from "./edit-status";
import { sellsMotors } from "./motor-trade";
import type { OwnPart } from "./site-heads";

type AnyCard = Pick<Card, "pages" | "site">;
type AnyDesign = { seed?: unknown; order?: unknown; parts?: unknown };

/** The complete websites written by hand (lib/template-sites.ts); the other trades' are "full-<trade>" (lib/template-full). */
const BY_HAND = new Set(["dentist-smile-studio", "political-jan-sevak", "doctor-family-clinic", "astro-tara-jyotish", "guru-prem-dham", "union-vyapar-mandal", "ngo-saathi-seva", "mobile-electronics-showroom"]);

/** The complete website this one was made from: its template's key, "" for any other website. Its blocks carry the key ("full-sweets-3");
 *  a website that only took a template's LOOK keeps its own blocks, so it is not one. */
export function filledKey(card: AnyCard): string {
  const key = card.site?.templateKey ?? "";
  if (!/^full-[a-z-]+$/.test(key) && !BY_HAND.has(key)) return "";
  return card.pages.some((p) => p.blocks.some((b) => b.id.startsWith(`${key}-`))) ? key : "";
}

/** The design on show (`site.advanced`), or null when the website wears none. */
const designOf = (card: AnyCard): AnyDesign | null => {
  const s = card.site as { advancedOn?: boolean; advanced?: AnyDesign } | undefined;
  return s?.advanced && s.advancedOn !== false ? s.advanced : null;
};
const partsOf = (d: AnyDesign | null): ShowroomParts => (d?.parts && typeof d.parts === "object" ? (d.parts as ShowroomParts) : {});

/* ================= the design's own sections ================= */

/** A made-of-sections design's section → its place in the Home list. */
const KEY_OF: Partial<Record<SectionKey, (typeof HOME_SECTIONS)[number]>> = {
  trust: "home-facts", about: "about", services: "home-list", gallery: "home-photos", process: "home-steps", proof: "reviews", faq: "faq", visit: "visit", cta: "talk",
};
/** …and back: which section of the design draws it. */
export const SECTION_OF_HOME: Record<(typeof HOME_SECTIONS)[number], SectionKey> = {
  "home-facts": "trust", about: "about", "home-list": "services", "home-photos": "gallery", "home-steps": "process", reviews: "proof", faq: "faq", visit: "visit", talk: "cta",
};
export const isHomeSection = (k: string): k is (typeof HOME_SECTIONS)[number] => (HOME_SECTIONS as readonly string[]).includes(k);

/** The Home sections of the design on show, in the order that design gives them; null = Home draws its own blocks one by one. */
export function homeList(card: AnyCard): readonly ShowroomSection[] | null {
  const d = designOf(card);
  if (!d) return null;
  const whole = wholeSections(d.seed);
  // The Lookbook shows its collections only; on a website that came complete from its template the products stand on Home in every design
  // (owner, 27 Dec 2026), so there it has a row of them too. An older website keeps the list it has.
  if (whole) return filledKey(card) && /\|fix:bridal-lookbook\b/.test(String(d.seed)) ? whole.flatMap((k): ShowroomSection[] => (k === "cats" ? ["cats", "bestsellers"] : [k])) : whole;
  if (!filledKey(card)) return null;
  const own = (Array.isArray(d.order) ? d.order : []).flatMap((k) => KEY_OF[k as SectionKey] ?? []);
  return [...new Set<ShowroomSection>([...own, ...HOME_SECTIONS])];
}

/* ================= the owner's own sections ================= */

const ownKey = (id: string): OwnSection => `own-${id}`;
const homeBlocks = (card: AnyCard): CardBlock[] => (card.pages.find((p) => p.slug === homeSlugOf(card))?.blocks ?? []).filter((b) => !isEmptyBlock(b) && isOwnKey(ownKey(b.id)));

/** Home's blocks that can stand as a section of their own. A filled website: what the owner added (the template's own blocks are the
 *  design's sections). Any other website on a whole-page design: every block of Home. */
export function ownBlocks(card: AnyCard): CardBlock[] {
  const key = filledKey(card);
  return key ? homeBlocks(card).filter((b) => !b.id.startsWith(`${key}-`)) : homeBlocks(card);
}

/** The whole Home list, hidden sections included, top to bottom: the design's sections in the owner's order with the owner's own among
 *  them. One the owner gave a place stands after the section it was put after; on a filled website a new one stands above the last band.
 *  Empty when Home draws its own blocks one by one. */
export function homeKeys(card: AnyCard): HomeKey[] {
  const list = homeList(card);
  if (!list) return [];
  const parts = partsOf(designOf(card));
  const out: HomeKey[] = showroomOrder(parts, list);
  const mine = ownBlocks(card).map((b) => ownKey(b.id));
  const ask = parts.order ?? [];
  const placed = ask.filter((k): k is OwnSection => mine.includes(k as OwnSection));
  for (const k of placed) {
    let p = ask.indexOf(k) - 1;
    while (p >= 0 && !out.includes(ask[p])) p--;
    out.splice(p >= 0 ? out.indexOf(ask[p]) + 1 : 0, 0, k);
  }
  const rest = filledKey(card) ? mine.filter((k) => !placed.includes(k)) : [];
  if (rest.length) { const last = out.lastIndexOf("talk"); out.splice(last >= 0 ? last : out.length, 0, ...rest); }
  return out;
}

/** The ids of Home's blocks drawn as sections of their own: the design's lists (questions, photos, reviews …) leave them out, so that
 *  nothing is shown twice (content.ts, slot-target.ts). */
export function ownDrawn(card: AnyCard): Set<string> {
  return new Set(homeKeys(card).filter(isOwnKey).map((k) => k.slice(4)));
}

/** A section the owner has just added (its block's id), put right under the section where the "+" was pressed (`after`: its key in the
 *  list; "" = above the last band). Said before its words are written: an empty section is not drawn yet, its place is kept. Unchanged
 *  when Home draws its blocks one by one (their own order is the page's), or the block is not one of Home's. */
export function placeOwn<C extends AnyCard>(card: C, id: string, after = ""): C {
  const d = designOf(card), k = ownKey(id);
  if (!d || !homeList(card) || !isOwnKey(k)) return card;
  if (!(card.pages.find((p) => p.slug === homeSlugOf(card))?.blocks ?? []).some((b) => b.id === id)) return card;
  const asked = partsOf(d).order ?? [];
  // (own sections still empty have no place in homeKeys: the one they were given stays in the list)
  const keys = homeKeys(card).filter((x) => x !== k);
  for (const x of asked) if (isOwnKey(x) && x !== k && !keys.includes(x)) { let p = asked.indexOf(x) - 1; while (p >= 0 && !keys.includes(asked[p])) p--; keys.splice(p >= 0 ? keys.indexOf(asked[p]) + 1 : 0, 0, x); }
  const under = after === "hero" ? -1 : keys.indexOf(after as HomeKey), last = keys.lastIndexOf("talk");
  keys.splice(after === "hero" ? 0 : under >= 0 ? under + 1 : last >= 0 ? last : keys.length, 0, k);
  return { ...card, site: { ...card.site!, advanced: { ...d, parts: { ...partsOf(d), order: keys } } } } as unknown as C;
}

/* ================= the same sheet for every section ================= */

/** Which three heading fields (lib/site-heads.ts; the small label, the heading, the line) are this section's: the part its words are kept
 *  under. "" = the section draws no heading of its own (a strip of buttons under the banner, the store's round categories). */
const HEAD_OF: Partial<Record<ShowroomSection, OwnPart | "services">> = {
  about: "about", "home-list": "services", "home-photos": "gallery", "home-steps": "process", reviews: "proof", faq: "faq", visit: "visit", talk: "cta",
  quick: "quick", why: "trust", gallery: "gallery",
  order: "order", signature: "signature", menu: "services", kitchen: "gallery",
  "care-desk": "desk", "care-treat": "services", "care-photos": "gallery",
  "campus-start": "quick", "campus-courses": "services", "campus-timings": "desk", "campus-join": "process", "campus-place": "gallery", "campus-results": "trust",
  "desk-services": "services", "desk-quote": "quote", "desk-areas": "areas", "desk-steps": "process", "desk-why": "trust", "desk-work": "gallery",
  "estate-listings": "services", "estate-amenities": "trust", "estate-gallery": "gallery", "estate-steps": "process", "estate-location": "visit",
  "profile-reach": "quick", "profile-work": "services", "profile-news": "news", "profile-moments": "gallery", "profile-points": "trust",
  occasions: "occasions", arrived: "cta", budgets: "budgets", trial: "process", bestsellers: "best", "studio-book": "visit",
};
/** A course's own row that says when it is held (campus.tsx draws the timetable from these). */
export const TIME_LABEL = /tim|batch|schedule|slot|shift|समय|बैच|टाइम|शिफ्ट/i;
const goods = (card: Card) => { const all = advancedItems(card).filter((i) => !i.twin); const p = all.filter((i) => i.kind === "product"); return p.length ? p : all; };
export function headPartOf(card: Card, key: HomeKey): OwnPart | "services" | "" {
  if (isOwnKey(key)) return "";
  if (key === "models") return sellsMotors(card.seo?.categoryKey ?? "", [...new Set(goods(card).map((i) => (i.item.name ?? "").trim()).filter(Boolean))]) ? "best" : "services";
  if (key === "cats") return /\|fix:bridal-lookbook\b/.test(String(designOf(card)?.seed ?? "")) ? "cats" : "";
  // The facts are a line of numbers in every look but one, which stands them beside a heading.
  if (key === "home-facts") return (designOf(card) as { sections?: Record<string, string> } | null)?.sections?.trust === "split-cards" ? "trust" : "";
  return HEAD_OF[key] ?? "";
}

const isSteps = (b: CardBlock): boolean => b.kind === "services" && /^\s*1[.)]\s/.test(b.items[0]?.name ?? "");
/** The editor's form that holds this section's words, photos or list — the same for a section in every design. `blockId` = the one block
 *  they stand in, where the form is the page's own text (the questions, the steps, a section the owner added). */
export function formOf(card: Card, key: HomeKey): { tab: string; blockId?: string } {
  if (isOwnKey(key)) { const p = partFor(card, { kind: "block", blockId: key.slice(4) }, true); return { tab: p.key, ...(p.blockId ? { blockId: p.blockId } : {}) }; }
  const all = card.pages.flatMap((p) => p.blocks), alone = ownDrawn(card);
  const tab = SHOWROOM_SECTION_LABELS[key]?.[2] ?? "text";
  // The timetable is the courses' own timings when two or more have one; else it is the opening hours.
  if (key === "campus-timings") return { tab: goods(card).filter((i) => (i.item.specs ?? []).some((r) => TIME_LABEL.test(r.label ?? "") && (r.value ?? "").trim())).length >= 2 ? "products" : "where" };
  if (tab !== "text") return { tab };
  const b = all.find((q) => !alone.has(q.id) && !isEmptyBlock(q) && (key === "faq" ? q.kind === "faq" : isSteps(q)));
  return { tab, ...(b ? { blockId: b.id } : {}) };
}

/* ================= another design, the same choices ================= */

/** What a section is FOR: the same role in two designs is the same section to the owner ("menu" in the Kitchen, "care-treat" in the
 *  Practice, "home-list" in the others). A key with no role here has no twin in another design. */
const ROLE: Partial<Record<ShowroomSection, string>> = {
  models: "list", menu: "list", signature: "list", "care-treat": "list", "estate-listings": "list", "campus-courses": "list", "desk-services": "list", "profile-work": "list", bestsellers: "list", cats: "list", "home-list": "list",
  gallery: "photos", kitchen: "photos", "care-photos": "photos", "estate-gallery": "photos", "campus-place": "photos", "desk-work": "photos", "profile-moments": "photos", "home-photos": "photos",
  "estate-steps": "steps", "campus-join": "steps", "desk-steps": "steps", "home-steps": "steps",
  why: "points", "estate-amenities": "points", "desk-why": "points", "profile-points": "points",
  quick: "reach", order: "reach", "estate-find": "reach", "campus-start": "reach", "desk-quote": "reach", "profile-reach": "reach",
  visit: "where", "estate-location": "where", "studio-book": "where",
};
const roleOf = (k: string): string => ROLE[k as ShowroomSection] ?? k;
/** The section that lists what is offered — the products, the menu, the courses — whatever a design calls it; not a strip of categories
 *  or of favourites taken from the same list. */
export const isMainList = (k: string): boolean => roleOf(k) === "list" && k !== "cats" && k !== "signature";

/** The kinds of block no design shows inside its own sections: on a whole-page design they would silently disappear from Home. */
const ALONE = new Set<CardBlock["kind"]>(["video", "cta", "form", "table", "pdf", "story", "compare", "showcase"]);

/** The parts a newly chosen design starts with: the sections the owner took off Home stay off (by what they are for), and the owner's own
 *  sections keep their place. The design's own order and looks stay the design's. Undefined = nothing to carry over. */
export function carryParts(card: AnyCard, to: AnyDesign): ShowroomParts | undefined {
  const next: AnyCard = { ...card, site: { ...(card.site ?? { enabled: true }), advancedOn: true, advanced: { ...to, parts: undefined } } as unknown as Card["site"] };
  const target = homeList(next);
  const own = partsOf(to);
  const plain = Object.keys(own).length ? own : undefined;
  if (!target) return plain;
  const was = homeList(card), from = partsOf(designOf(card));
  const hidden = from.hide ?? [];
  const there = new Set(target.map(roleOf));
  let hide: ShowroomSection[] = [];
  // A design put on again (the website wore it before, lib/card-designs.ts) opens in the order the owner had left it in.
  const left = (own.order ?? []).filter((k): k is ShowroomSection => !isOwnKey(k) && target.includes(k as ShowroomSection));
  const order: HomeKey[] = left.length ? [...left, ...target.filter((k) => !left.includes(k))] : [...target];
  if (was) {
    const off = new Set(was.map(roleOf).filter((r) => was.filter((k) => roleOf(k) === r).every((k) => hidden.includes(k))));
    // One that has no twin here is remembered: it is still off when the owner comes back to the design that has it.
    hide = [...new Set([...hidden.filter((k) => !was.includes(k) || !there.has(roleOf(k))), ...target.filter((k) => off.has(roleOf(k)))])];
  }
  // The owner's own sections, each after the section it stood after.
  const line: { key: OwnSection; before: string[] }[] = [];
  if (was) {
    const at = homeKeys(card);
    for (const k of (from.order ?? []).filter(isOwnKey)) if (at.includes(k)) line.push({ key: k, before: at.slice(0, at.indexOf(k)) });
  } else if (!filledKey(card)) {
    // From a Home drawn block by block: what the new design has no section for (a video, a form, a button …) is not lost.
    const bs = homeBlocks(card), off = new Set(card.site?.home?.hidden ?? []);
    bs.forEach((b, i) => { if (ALONE.has(b.kind) && !off.has(b.id)) line.push({ key: ownKey(b.id), before: bs.slice(0, i).map((x) => (ALONE.has(x.kind) ? ownKey(x.id) : BLOCK_ROLE[x.kind] ?? "")) }); });
  }
  for (const { key, before } of line) {
    let at = 0;
    for (let i = before.length - 1; i >= 0; i--) {
      const hit = order.lastIndexOf(before[i] as HomeKey);
      const twin = hit >= 0 ? hit : isOwnKey(before[i]) ? -1 : order.map(roleOf).lastIndexOf(roleOf(before[i]));
      if (twin >= 0) { at = twin + 1; break; }
    }
    order.splice(at, 0, key);
  }
  const out: ShowroomParts = { ...own, ...(hide.length ? { hide } : {}), ...(line.length || left.length ? { order } : {}) };
  return Object.keys(out).length ? out : undefined;
}
/** A block's kind → the role of the section that shows it. */
const BLOCK_ROLE: Partial<Record<CardBlock["kind"], string>> = { about: "about", highlights: "points", product: "list", services: "list", gallery: "photos", image: "photos", carousel: "photos", testimonials: "reviews", faq: "faq", hours: "where", location: "where" };

/** The section of the Home list that shows this block (the About's text → "about", a product list → the design's own list …); "" = none, or
 *  Home draws its blocks one by one. */
export function keyOfBlock(card: Card, id: string): HomeKey | "" {
  const keys = homeKeys(card), b = card.pages.flatMap((p) => p.blocks).find((q) => q.id === id);
  if (!b || !keys.length) return "";
  if (keys.includes(ownKey(id))) return ownKey(id);
  const role = isSteps(b) ? "steps" : BLOCK_ROLE[b.kind] ?? "";
  return role ? keys.find((k) => !isOwnKey(k) && (role === "list" ? isMainList(k) : roleOf(k) === role)) ?? "" : "";
}
/** A section named earlier, perhaps while another design was on ("menu", "own-b3") → the one that stands for it in the design on show: the
 *  Kitchen's menu is the Practice's treatments. "" = this design has none (or Home draws its blocks one by one). */
export function keyNow(card: Card, name: string): HomeKey | "" {
  const keys = homeKeys(card);
  if (keys.includes(name as HomeKey)) return name as HomeKey;
  if (isOwnKey(name)) return keyOfBlock(card, name.slice(4));
  return keys.find((k) => !isOwnKey(k) && (isMainList(name) ? isMainList(k) : roleOf(k) === roleOf(name))) ?? "";
}
/** A menu line's part of Home ("sec:menu", "blk:<block id>") → where it stands in the design on show, in the same words; "" = it is not on
 *  the website now (taken off, removed, or this design has none), so the line is not drawn. A line made on one design leads to the right
 *  place in every other one. */
export function partOnShow(card: Card, sec: string): string {
  const kind = sec.slice(0, sec.indexOf(":")), name = sec.slice(kind.length + 1);
  const has = (q: string) => card.pages.some((p) => p.blocks.some((b) => b.id === q));
  const id = kind === "sec" ? (isOwnKey(name) ? name.slice(4) : "") : kind === "blk" || has(name) ? name : "";
  const off = card.site?.home?.hidden ?? [];
  if (off.includes(id || name) || (id && !has(id))) return "";
  if (kind === "hk" && !id) return sec;
  if (homeKeys(card).length) {
    const k = id ? keyOfBlock(card, id) : keyNow(card, name);
    return k && !(partsOf(designOf(card)).hide ?? []).includes(k as ShowroomSection) ? `sec:${k}` : "";
  }
  if (id) return `blk:${id}`;
  const b = homeBlocks(card).find((q) => !off.includes(q.id) && (isSteps(q) ? "steps" : BLOCK_ROLE[q.kind]) === roleOf(name));
  return b ? `blk:${b.id}` : "";
}
/** Does a section added from the page's own list (no place on Home said) stand by itself? On a website that came complete, always. On an
 *  older one a whole-page design first fills its own section with it: the first photos, the first list, the first questions. */
export function standsAlone(card: AnyCard, b: CardBlock): boolean {
  if (filledKey(card) || ALONE.has(b.kind)) return true;
  const role = BLOCK_ROLE[b.kind];
  return card.pages.some((p) => p.blocks.some((q) => q.id !== b.id && !isEmptyBlock(q) && (role ? BLOCK_ROLE[q.kind] === role : q.kind === b.kind)));
}
/** Sections the owner has on Home that the design on show has no place for (a video, a form, a button on an older website that took a
 *  whole-page design): the editor offers to show each as a section of its own. */
export function leftOut(card: AnyCard): CardBlock[] {
  const keys = homeKeys(card);
  return keys.length ? ownBlocks(card).filter((b) => ALONE.has(b.kind) && !keys.includes(ownKey(b.id))) : [];
}

/** A design as this website will wear it: the design itself with the owner's hidden and own sections carried over. */
export function wearDesign<D extends AnyDesign>(card: AnyCard, to: D): D {
  const parts = carryParts(card, to);
  const { parts: _was, ...rest } = to; void _was;
  return (parts ? { ...rest, parts } : rest) as D;
}
