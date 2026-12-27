// Phase 2 of docs/website-engine-roadmap.md: every word and photo a website draws has a SLOT — a stable name the page carries as
// `data-slot` ("hero.title", "about.photo", "item.3.price"), with what may go in it. The editor (docs/on-page-editor.md) selects a
// slot when the owner taps it, the AI fills one slot within its limits, and the bench checks that what a visitor sees has a slot.
//
// A name is `<part>.<field>` or `<part>.<n>.<field>` for a list (the n-th item, question, review…). The vocabulary below is keyed by
// the name without the number. Pure module: the renderer, the editor, the bench and the tests import it.
//
// NUMBERS (one rule for every design, so the editor can find the data behind a slot):
// * n counts from 1 and is the entry's place in its DATA list, never its place on screen: `faq.1.q` is the first question of the card,
//   `review.2.text` the second review as the content lists them, `trust.3.item` the third fact, `gallery.4.photo` the fourth photo.
// * A product / service is numbered by its place among ALL the website's items (site-advanced.ts advancedItems order, the same as the
//   card's product blocks): the same product carries the same number on the home page, the catalogue and its own page.
// * An entry inside an entry adds its own number from 1: `item.2.3.spec` is the third spec row of the second product.
// * `block.<n>` is the n-th block of the page (from 1), for the owner's own blocks drawn as they are.
//
// DESIGN WORDS: what the design itself writes and the owner never types ("Back to top", "Save contact", "Scan to open this site", a
// footer column label, "4 services", "Based on 3 reviews", the QR code) is marked `data-ui` instead: not a slot, not counted by the
// bench's "editable" share. A button that DOES something for the shop (Ask on WhatsApp, Directions, Call) is a slot (contact.*, visit.map,
// cta.action, hero.cta…), whatever its words.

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
  "about.text": T("text", "About text", "परिचय", 1200),   // about.text = the whole story, about.<n>.text = its n-th paragraph
  "about.photo": T("photo", "About photo", "परिचय की फ़ोटो"),
  // The owner's "good to know" list (the highlights block) as drawn by the About variants: `about.<n>.point`.
  "about.point": T("text", "Good-to-know point", "जानने लायक बात", 60),
  "item.name": T("data", "Product / service name", "प्रोडक्ट / सेवा का नाम"),
  "item.price": T("data", "Price", "दाम"),
  "item.photo": T("data", "Product photo", "प्रोडक्ट की फ़ोटो"),
  "item.button": T("data", "Button on each product", "हर प्रोडक्ट का बटन"),
  "item.line": T("text", "Product line", "प्रोडक्ट की लाइन", 120),
  // A product's own details (catalog.tsx, page-parts.tsx, product.tsx): `item.<n>.badge`, `item.<n>.<k>.feature`, `item.<n>.<k>.spec`.
  "item.badge": T("data", "Product label", "प्रोडक्ट का लेबल"),
  "item.category": T("data", "Product category", "प्रोडक्ट की श्रेणी"),
  "item.feature": T("data", "Product point", "प्रोडक्ट की खास बात"),
  "item.spec": T("data", "Product detail row", "प्रोडक्ट के विवरण की पंक्ति"),
  "item.variant": T("data", "Product option", "प्रोडक्ट का विकल्प"),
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
  // Headings only some designs have (lib/site-heads.ts MORE_PARTS): the same three lines as every other section's.
  ...Object.fromEntries(["quick", "order", "signature", "desk", "book", "quote", "areas", "news", "cats", "occasions", "budgets", "best"].flatMap((p) => [
    [`${p}.kicker`, T("text", "Small line above the heading", "हेडिंग के ऊपर की छोटी लाइन", 40)],
    [`${p}.title`, T("text", "Heading", "हेडिंग", 60)],
    [`${p}.lede`, T("text", "Line under the heading", "हेडिंग के नीचे की लाइन", 160)],
  ])),
  "order.action": T("action", "Order button", "ऑर्डर का बटन", 24),
  "desk.action": T("action", "Quick button", "जल्दी वाला बटन", 24),
  "quote.action": T("action", "Send button", "भेजने का बटन", 24),
  "find.city": T("data", "Area", "इलाका"),
  "find.action": T("action", "Search button", "खोजने का बटन", 24),
  "visit.area": T("data", "Area you serve", "जहाँ आप काम करते हैं"),
  "cta.photo": T("photo", "Photo", "फ़ोटो"),
  "process.photo": T("photo", "Photo", "फ़ोटो"),
  // The hand-made whole-page designs (showroom.tsx, store1.tsx, store.tsx): the header's own button, the Showroom's quick actions, the
  // booking band's button, the bridal store's category / occasion / budget tiles and the headings of its own sections.
  "header.cta": T("action", "Header button", "हेडर का बटन", 24),
  "quick.action": T("action", "Quick action", "जल्दी वाला बटन", 24),
  "process.action": T("action", "Button", "बटन", 24),
  "item.text": T("data", "Product description", "प्रोडक्ट का विवरण"),
  "cat.name": T("text", "Category name", "कैटेगरी का नाम", 40),
  "cat.photo": T("photo", "Category photo", "कैटेगरी की फ़ोटो", undefined, "4/5"),
  "occasion.name": T("text", "Occasion name", "मौके का नाम", 30),
  "occasion.photo": T("photo", "Occasion photo", "मौके की फ़ोटो", undefined, "4/5"),
  "budget.name": T("data", "Budget", "बजट"),
  "footer.link": T("data", "Footer link", "फ़ुटर का लिंक"),
  "footer.line": T("text", "The footer's line", "फ़ुटर की लाइन", 160),   // a design that shows the banner's line there (store1.tsx)
  "hero.trust": T("data", "Rating, since, open now", "रेटिंग, कब से, अभी खुला"),
  "hero.badge": T("text", "Offer tag", "Offer tag", 40),
  "hero.phone": T("photo", "Banner photo for phones", "Phone वाली बैनर फ़ोटो"),
  // The card's own blocks drawn in the plain block style (page-more.tsx Block): `block.<i>.title`, `block.<i>.<k>.item`, …
  "block.title": T("text", "Heading", "हेडिंग", 60),
  "block.kicker": T("text", "Small line above the heading", "हेडिंग के ऊपर की छोटी लाइन", 40),
  "block.lede": T("text", "Line under the heading", "हेडिंग के नीचे की लाइन", 300),
  "block.text": T("text", "Text", "टेक्स्ट", 1200),
  "block.item": T("text", "List entry", "सूची की लाइन", 160),
  "block.tag": T("text", "Small label", "छोटा लेबल", 30),
  "block.caption": T("text", "Caption", "कैप्शन", 120),
  "block.photo": T("photo", "Photo", "फ़ोटो"),
  "block.video": T("data", "Video", "वीडियो"),
  "block.hours": T("data", "Opening hours", "खुलने का समय"),
  "block.address": T("data", "Address", "पता"),
  "block.action": T("action", "Button", "बटन", 24),
  // Inner pages: the masthead, the owner's own card, the gallery page, updates, and the other ways to reach.
  "page.kicker": T("text", "Small line above the page name", "पेज के नाम के ऊपर की छोटी लाइन", 40),
  "page.title": T("text", "Page name", "पेज का नाम", 40),
  "page.lede": T("text", "Line under the page name", "पेज के नाम के नीचे की लाइन", 160),
  "page.photo": T("photo", "Page photo", "पेज की फ़ोटो"),
  "owner.photo": T("photo", "Owner's photo", "मालिक की फ़ोटो", undefined, "1/1"),
  "owner.name": T("data", "Owner's name", "मालिक का नाम"),
  "owner.role": T("data", "Owner's role", "मालिक का पद"),
  "gallery.caption": T("text", "Photo caption", "फ़ोटो का कैप्शन", 120),
  "update.photo": T("data", "Update photo", "अपडेट की फ़ोटो"),
  "update.title": T("data", "Update heading", "अपडेट की हेडिंग"),
  "update.text": T("data", "Update text", "अपडेट का टेक्स्ट"),
  "contact.email": T("data", "Email", "ईमेल"),
  "contact.website": T("data", "Website", "वेबसाइट"),
  "contact.link": T("data", "Other link", "दूसरा लिंक"),
  // A drafted section (Phase 7, lib/kit-recipe.ts): the recipe's own heading and line, `draft.<n>.title` — n = its place in site.drafts.
  // Everything else a drafted section draws sits in the slot of the data it reads (item.*, faq.*, about.photo…).
  "draft.title": T("text", "Heading", "हेडिंग", 60),
  "draft.lede": T("text", "Line under the heading", "हेडिंग के नीचे की लाइन", 160),
};

/** "item.3.price" → "item.price"; "faq.12.q" → "faq.q". */
export function slotKey(name: string): string {
  return name.replace(/\.\d+(?=\.)/g, "");
}

/** A sliding banner's words and photo are its own: inside the n-th banner of the owner's list "hero.title" is "hero.2.title". */
export const slideSlot = (name: string, n: number): string => (n > 0 && /^hero\.(?:title|sub|photo)$/.test(name) ? `hero.${n}.${name.slice(5)}` : name);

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
