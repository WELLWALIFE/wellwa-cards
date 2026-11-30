// Phase 2 of docs/website-engine-roadmap.md: every word and photo a website draws has a SLOT — a stable name the page carries as
// `data-slot` ("hero.title", "about.photo", "item.3.price"), with what may go in it. The editor (docs/on-page-editor.md) selects a
// slot when the owner taps it, the AI fills one slot within its limits, and the bench checks that what a visitor sees has a slot.
//
// A name is `<part>.<field>` or `<part>.<n>.<field>` for a list (the n-th item, question, review…). The vocabulary below is keyed by
// the name without the number. Pure module: the renderer, the editor, the bench and the tests import it.

export type SlotKind =
  /** Words the owner may type on the page (a heading, a line, a paragraph). */
  | "text"
  /** A photo: replace / crop / remove. */
  | "photo"
  /** The shop's own data (price, phone, address, hours, a customer's review): never typed on the page, never made up — the editor
   *  opens that field in its own sheet. */
  | "data"
  /** A button: its words are text, where it goes is the shop's (call, WhatsApp, a page). */
  | "action";

export type SlotDef = {
  kind: SlotKind;
  /** Longest the words may be (characters), so a design never breaks on a long line. */
  max?: number;
  /** A photo's shape ("4/5", "16/9", "1/1") when the design fixes one. */
  ratio?: string;
  en: string;
  hi: string;
};

/** The parts a page is made of (each section's `data-sec`), in the words the editor shows. */
export const PARTS: Record<string, { en: string; hi: string }> = {
  header: { en: "Header", hi: "हेडर" },
  hero: { en: "Banner", hi: "बैनर" },
  trust: { en: "Trust strip", hi: "भरोसे की पट्टी" },
  about: { en: "About", hi: "हमारे बारे में" },
  services: { en: "Products & services", hi: "प्रोडक्ट और सेवाएँ" },
  gallery: { en: "Gallery", hi: "गैलरी" },
  proof: { en: "Reviews", hi: "रिव्यू" },
  process: { en: "How it works", hi: "कैसे काम करता है" },
  faq: { en: "Questions", hi: "सवाल-जवाब" },
  visit: { en: "Visit us", hi: "हमसे मिलें" },
  cta: { en: "Call to action", hi: "संपर्क का बुलावा" },
  footer: { en: "Footer", hi: "फ़ुटर" },
};

const T = (kind: SlotKind, en: string, hi: string, max?: number, ratio?: string): SlotDef => ({ kind, en, hi, ...(max ? { max } : {}), ...(ratio ? { ratio } : {}) });

/** Every slot a design may draw. A section's own heading words are `<part>.kicker / .title / .lede` for every part. */
export const SLOTS: Record<string, SlotDef> = {
  ...Object.fromEntries(Object.keys(PARTS).flatMap((p) => [
    [`${p}.kicker`, T("text", "Small line above the heading", "हेडिंग के ऊपर की छोटी लाइन", 40)],
    [`${p}.title`, T("text", "Heading", "हेडिंग", p === "hero" ? 70 : 60)],
    [`${p}.lede`, T("text", "Line under the heading", "हेडिंग के नीचे की लाइन", 160)],
  ])),
  "hero.sub": T("text", "Banner line", "बैनर की लाइन", 140),
  "hero.photo": T("photo", "Banner photo", "बैनर की फ़ोटो"),
  "hero.inset": T("photo", "Small banner photo", "बैनर की छोटी फ़ोटो"),
  "hero.cta": T("action", "Banner button", "बैनर का बटन", 24),
  "hero.cta2": T("action", "Second banner button", "बैनर का दूसरा बटन", 24),
  "header.name": T("data", "Business name", "बिज़नेस का नाम"),
  "header.logo": T("photo", "Logo", "लोगो", undefined, "1/1"),
  "trust.item": T("data", "Trust fact", "भरोसे की बात"),
  "about.text": T("text", "About text", "परिचय", 1200),
  "about.photo": T("photo", "About photo", "परिचय की फ़ोटो"),
  "item.name": T("data", "Product / service name", "प्रोडक्ट / सेवा का नाम"),
  "item.price": T("data", "Price", "दाम"),
  "item.photo": T("data", "Product photo", "प्रोडक्ट की फ़ोटो"),
  "item.line": T("text", "Product line", "प्रोडक्ट की लाइन", 120),
  "gallery.photo": T("photo", "Gallery photo", "गैलरी की फ़ोटो"),
  "review.text": T("data", "Customer review", "ग्राहक का रिव्यू"),
  "review.name": T("data", "Customer name", "ग्राहक का नाम"),
  "step.name": T("text", "Step", "कदम", 40),
  "step.text": T("text", "Step detail", "कदम का विवरण", 160),
  "faq.q": T("text", "Question", "सवाल", 120),
  "faq.a": T("text", "Answer", "जवाब", 600),
  "visit.address": T("data", "Address", "पता"),
  "visit.hours": T("data", "Opening hours", "खुलने का समय"),
  "visit.map": T("data", "Map", "नक्शा"),
  "contact.phone": T("data", "Phone", "फ़ोन"),
  "contact.whatsapp": T("data", "WhatsApp", "WhatsApp"),
  "cta.action": T("action", "Button", "बटन", 24),
  "cta.photo": T("photo", "Photo", "फ़ोटो"),
  "process.photo": T("photo", "Photo", "फ़ोटो"),
  "footer.link": T("data", "Footer link", "फ़ुटर का लिंक"),
};

/** "item.3.price" → "item.price"; "faq.12.q" → "faq.q". */
export function slotKey(name: string): string {
  return name.replace(/\.\d+(?=\.)/g, "");
}

/** The definition of a slot name, or null when the name is not in the vocabulary. */
export function slotDef(name: string): SlotDef | null {
  return SLOTS[slotKey(name)] ?? null;
}

/** The name for the n-th entry of a list part: slot("faq", 2, "q") → "faq.2.q". */
export function slot(part: string, field: string): string;
export function slot(part: string, n: number, field: string): string;
export function slot(part: string, a: string | number, b?: string): string {
  return typeof a === "number" ? `${part}.${a}.${b}` : `${part}.${a}`;
}

/** Words cut to a slot's limit at a word boundary, with "…" — for the AI and imported text, never the owner's own typing. */
export function fitSlot(name: string, words: string): string {
  const max = slotDef(name)?.max;
  const s = (words ?? "").trim();
  if (!max || Array.from(s).length <= max) return s;
  const cut = Array.from(s).slice(0, max - 1).join("");
  const at = cut.lastIndexOf(" ");
  return `${(at > max * 0.6 ? cut.slice(0, at) : cut).trimEnd()}…`;
}
