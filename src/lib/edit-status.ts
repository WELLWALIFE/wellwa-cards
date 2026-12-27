// Is each part of the card filled in? (owner, 25 Oct 2026: "har line par bhara hai / khali hai"). Pure: the edit screens' list
// shows ✓ or an orange "Empty" from this, and the top line counts them. A part with no "filled" idea (look, text, pages …) has none.
import type { Card, CardBlock } from "./types";

export type PartState = "ok" | "empty";
type Kind = CardBlock["kind"];

const blocks = (c: Card): CardBlock[] => (c.pages ?? []).flatMap((p) => p.blocks ?? []);
const has = (c: Card, kinds: Kind[], full: (b: CardBlock) => boolean = () => true) => blocks(c).some((b) => kinds.includes(b.kind) && full(b));
const items = (b: CardBlock): number => ("items" in b && Array.isArray(b.items) ? b.items.length : "images" in b && Array.isArray(b.images) ? b.images.length : "rows" in b && Array.isArray(b.rows) ? b.rows.length : 0);
const link = (c: Card, types: string[]) => (c.links ?? []).some((l) => types.includes(l.type) && l.value?.trim());

export function partState(c: Card, key: string): PartState | undefined {
  const s = (ok: boolean): PartState => (ok ? "ok" : "empty");
  switch (key) {
    case "photos": return s(!!c.coverUrl || has(c, ["gallery", "image", "carousel"], (b) => items(b) > 0));
    case "products": return s(has(c, ["product", "services", "showcase"], (b) => items(b) > 0));
    case "about": return s(!!c.about?.trim() || has(c, ["about"], (b) => "body" in b && !!b.body?.trim()));
    case "details": return s(has(c, ["highlights", "services"], (b) => items(b) > 0));
    case "reviews": return s(has(c, ["testimonials"], (b) => items(b) > 0));
    case "you": return s(!!c.name?.trim() && !!c.avatarUrl && link(c, ["phone", "whatsapp"]));
    case "where": return s(has(c, ["location"], (b) => "address" in b && !!b.address?.trim()) || has(c, ["hours"], (b) => items(b) > 0) || link(c, ["location"]));
    case "links": return s(link(c, ["upi", "instagram", "facebook", "youtube", "linkedin"]));
    case "buttons": return s((c.links ?? []).some((l) => l.value?.trim()));
    case "trade": return s(!!c.company?.trim() && !!(c.seo?.category || c.jobTitle?.trim()));
    case "seo": return s(!!c.seo?.city?.trim());
    default: return undefined;
  }
}

/** What exactly is missing in "Name, number, photo", for the "to fix" lines: the part is empty when ANY of the three is, and it said
 *  "Name, number, photo is empty" for an owner whose name and number were there and only the photo was not (demo shop, 9 Dec 2026). */
export function youGap(c: Card): [string, string] | undefined {
  const en: string[] = [], hi: string[] = [];
  if (!c.name?.trim()) { en.push("your name"); hi.push("आपका नाम"); }
  if (!link(c, ["phone", "whatsapp"])) { en.push("your number"); hi.push("आपका number"); }
  if (!c.avatarUrl) { en.push("your photo"); hi.push("आपकी photo"); }
  if (!en.length) return undefined;
  const join = (xs: string[], and: string) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} ${and} ${xs[xs.length - 1]}` : xs[0]);
  const e = join(en, "and"), h = join(hi, "और");
  return [`${e[0].toUpperCase()}${e.slice(1)} ${en.length > 1 ? "are" : "is"} missing`, `${h} नहीं है`];
}

/** Blocks with a screen of their own that edits exactly that block; every other block opens the full editor right at it. */
const BY_KIND: Partial<Record<Kind, string>> = {
  about: "about", product: "products", testimonials: "reviews", gallery: "gallery", hours: "where", location: "where",
};
/** A website section the site draws by itself (not one of the card's blocks): known by the words of its heading. */
const WORDS: [RegExp, string][] = [
  [/visit|find us|locat|address|direction|map|timing|hours|open|पता|समय|मिलें/i, "where"],
  [/review|tell others|testimonial|customers say|rating|feedback|राय|समीक्षा/i, "reviews"],
  [/photo|gallery|तस्वीर|फ़ोटो/i, "gallery"],
  [/product|price|menu|shop|catalog|दाम|सामान/i, "products"],
  [/about|story|who we are|परिचय|हमारे बारे/i, "about"],
  [/talk|contact|call|reach|get in touch|whatsapp|enquir|बात|संपर्क/i, "you"],
];
const byWords = (text: string) => WORDS.find(([re]) => re.test(text))?.[1];

export type PartTarget = { key: string; blockId?: string };
/** A part of a whole-page design (the Showroom, round 4 of docs/website-framework.md) tapped in the preview: its section key
 *  (data-sec) names the screen, whatever its heading says ("The Chitraka EV range" is the products). */
const SEC_PART: Record<string, string> = { services: "products", trust: "details", gallery: "gallery", proof: "reviews", visit: "where", about: "about", cta: "buttons", faq: "text" };
/** The part to open for a ✏️ tapped in the preview: a card part (profile, buttons, a block) or a website section by its heading.
 *  A block without its own screen ("Our promise", "How to order" …) opens Text & pages scrolled to that very block. */
export function partFor(c: Card, t: { kind: string; blockId?: string; text?: string; sec?: string }, site: boolean): PartTarget {
  if (t.kind === "profile") return { key: "you" };
  if (t.kind !== "block" && t.kind !== "hero" && t.kind !== "footer" && t.sec && SEC_PART[t.sec]) return { key: SEC_PART[t.sec] };
  if (t.kind === "links") return { key: "buttons" };
  if (t.kind === "hero") return { key: site ? "hero" : "photos" };
  if (t.kind === "footer") return { key: "where" };
  const all = blocks(c);
  const norm = (x: string) => x.toLowerCase().replace(/\s+/g, " ").trim();
  const b = t.kind === "block" ? all.find((x) => x.id === t.blockId)
    : t.text ? all.find((x) => norm(x.title ?? "") === norm(t.text!)) ?? all.find((x) => x.title && norm(t.text!).includes(norm(x.title))) : undefined;
  if (!b) return { key: (t.text && byWords(t.text)) || "text" };
  // Several blocks of one kind (two "highlights" lists): only the first is the one the own screen edits.
  const own = BY_KIND[b.kind];
  const first = all.find((x) => x.kind === b.kind);
  return own && first?.id === b.id ? { key: own } : { key: "text", blockId: b.id };
}

/** The form behind a word that is not typed on the page itself (lib/site-slots.ts names): a price, a phone number, a review, the hours.
 *  A tap on it opens this form, so that no word of the page is dead in any design. "" = words nobody edits (a post's own title). */
export function slotPart(name: string): string {
  const [part, field = ""] = name.replace(/\.\d+(?=\.)/g, "").split(".");
  if (part === "hero") return field === "trust" ? "home" : "hero";
  if (part === "header") return "header";
  if (part === "footer") return field === "link" ? "" : "where";   // (a page's name in the footer opens that page, as in the menu)
  if (part === "trust") return "home";
  if (part === "page") return "hero";
  if (field === "action") return part === "block" ? "text" : "buttons";
  if (part === "visit" || part === "find" || part === "areas") return "where";
  if (part === "contact") return field === "phone" || field === "whatsapp" ? "you" : "buttons";
  if (part === "owner") return "you";
  if (part === "review" || part === "proof") return "reviews";
  if (["item", "cat", "cats", "budget", "budgets", "occasion", "occasions", "services", "best", "signature"].includes(part)) return "products";
  if (part === "gallery" || part === "about") return part;
  if (["cta", "quick", "order", "desk", "book", "quote"].includes(part)) return "buttons";
  if (part === "update" || part === "news") return "pages";
  return "text";
}

/** The parts that count towards "how complete" — the same list on the Card & Website page and in both editors. */
export const COUNTED_PARTS = ["photos", "products", "about", "details", "reviews", "you", "where", "links", "buttons", "trade"];
export function completeness(c: Card, site: boolean): { done: number; total: number; pct: number; empty: string[] } {
  const keys = site ? [...COUNTED_PARTS, "seo"] : COUNTED_PARTS;
  const empty = keys.filter((k) => partState(c, k) === "empty");
  const total = keys.length, done = total - empty.length;
  return { done, total, pct: Math.round((done / total) * 100), empty };
}

/** A part's name for "Next: …" lines (the same words as the editor's list). */
export const PART_NAME: Record<string, [string, string]> = {
  photos: ["Banner photos & About picture", "Banner की photos और परिचय की photo"], products: ["Products", "Products"], about: ["About us: your story & logo", "हमारे बारे में: परिचय और logo"],
  details: ["About us: why choose us", "हमारे बारे में: लोग आपको क्यों चुनें"], reviews: ["Reviews", "Reviews"], you: ["Contact: phone & WhatsApp", "संपर्क: Phone और WhatsApp"],
  where: ["Contact: address & hours", "संपर्क: पता और समय"], links: ["Contact: UPI & social", "संपर्क: UPI और social"], buttons: ["Contact: buttons", "संपर्क: बटन"],
  trade: ["Name & category", "नाम और category"], seo: ["Google search", "Google search"],
};
