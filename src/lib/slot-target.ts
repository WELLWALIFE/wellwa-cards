// Where a slot's words live in the card, and how to write them back (on-page editor round 2, docs/on-page-editor.md): the owner taps a
// word on the page and types there; the page names the slot (lib/site-slots.ts), this finds the card field behind it. Only the owner's
// own words are written here (kind "text"); the shop's data (price, phone, address, a customer's review) opens its own field instead.
//
// The lists are read the way the website draws them (components/site-adv/content.ts buildContent): the visible pages' blocks, empty
// blocks left out, numbers from 1 by place in that list (site-slots.ts NUMBERS). Pure module: the page, the editor and the tests use it.
import type { Card, CardBlock, CardPage } from "./types";
import { isEmptyBlock } from "./site-home";
import { slotDef } from "./site-slots";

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

/**
 * The card field behind a TEXT slot, or null when the slot is not the owner's words or cannot be found (the page then keeps the ✏️ way:
 * the editor opens that section). `page` is the slug of the page on screen and `blockId` the block the tapped words sit in (data-blk /
 * data-hk), for `block.<n>.*`; without it, the n-th block of that page.
 */
export function textSlotTarget(card: Card, name: string, page?: string, blockId?: string): SlotTarget | null {
  const def = slotDef(name);
  if (!def || def.kind !== "text") return null;
  const parts = name.split(".");

  // The banner: the owner's own words over the ones the build wrote.
  if (name === "hero.title" || name === "hero.sub" || name === "hero.kicker") {
    const field = name === "hero.title" ? "headline" : name === "hero.sub" ? "sub" : "kicker";
    const hero = card.site?.hero ?? { headline: "", sub: "" };
    return {
      value: String((hero as Record<string, unknown>)[field] ?? ""),
      write: (c, w) => ({ ...c, site: { ...(c.site ?? { enabled: true }), hero: { headline: "", sub: "", ...(c.site?.hero ?? {}), [field]: fit(name, w) } } as Card["site"] }),
    };
  }

  // About: the first About block of the website, else the card's own about.
  if (name === "about.title" || name === "about.text") {
    const ab = ofKind(card, "about")[0];
    if (name === "about.title") return ab ? { value: ab.title ?? "", write: (c, w) => withBlock(c, ab.id, (b) => ({ ...b, title: fit(name, w) }) as CardBlock) } : null;
    return ab
      ? { value: ab.body ?? "", write: (c, w) => withBlock(c, ab.id, (b) => ({ ...b, body: fitParas(name, w) }) as CardBlock) }
      : { value: card.about ?? "", write: (c, w) => ({ ...c, about: fitParas(name, w) }) };
  }

  // Questions: the n-th answered question across the website's FAQ blocks.
  if (parts[0] === "faq" && parts.length === 3 && (parts[2] === "q" || parts[2] === "a")) {
    const n = Number(parts[1]);
    const list = ofKind(card, "faq").flatMap((b) => b.items.map((it, i) => ({ b, i, it }))).filter((x) => (x.it.q ?? "").trim() && (x.it.a ?? "").trim());
    const hit = list[n - 1];
    if (!hit) return null;
    const f = parts[2] as "q" | "a";
    return { value: hit.it[f] ?? "", write: (c, w) => withBlock(c, hit.b.id, (b) => ({ ...b, items: (b as typeof hit.b).items.map((x, j) => (j === hit.i ? { ...x, [f]: fit(name, w) } : x)) }) as CardBlock) };
  }

  // Steps ("how it works"): the n-th entry of the services lists that number their entries.
  if (parts[0] === "step" && parts.length === 3 && (parts[2] === "name" || parts[2] === "text")) {
    const n = Number(parts[1]);
    const isSteps = (b: Extract<CardBlock, { kind: "services" }>) => /^\s*1[.)]\s/.test(b.items[0]?.name ?? "");
    const list = ofKind(card, "services").filter(isSteps).flatMap((b) => b.items.map((it, i) => ({ b, i, it }))).filter((x) => (x.it.name ?? "").trim());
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

  return null;
}
