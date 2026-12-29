// ===== Core domain types for the digital card platform =====
// These mirror the database schema in supabase/migrations/0001_init.sql

import type { AdvancedSpec } from "./site-advanced";

export type Plan = "free" | "pro" | "team";

// Visual template for the public card header/layout.
// Twelve looks — see src/lib/looks.ts for what each one changes (fonts, palette, header, corners).
export type CardTemplate = "classic" | "gradient" | "minimal" | "dark" | "photo" | "bold" | "royal" | "glass" | "corporate" | "earthy" | "neon" | "editorial";

export type LinkType =
  | "phone"
  | "email"
  | "whatsapp"
  | "website"
  | "instagram"
  | "facebook"
  | "linkedin"
  | "youtube"
  | "location"
  | "upi";

export interface CardLink {
  id: string;
  type: LinkType;
  label: string;
  value: string; // phone number, url, upi id, etc.
}

// ===== Multi-page mini-website card model =====
// A card has several PAGES (Home, About, Products, Gallery, Contact),
// each page is a stack of BLOCKS rendered top to bottom.

export interface GalleryImage {
  url?: string; // uploaded image (data URL) — falls back to color tile
  color: string; // placeholder tint until an image is uploaded
  label: string;
  /** The album heading this photo is grouped under ("Opening ceremony", "Seminar"…). */
  group?: string;
  /** A YouTube video in the gallery: its watch address. `url` is then the video's still picture; tapping it plays the video
   *  (src/lib/youtube.ts). Videos are never uploaded — a YouTube link only. */
  video?: string;
}

/** One album of the gallery — a program, an event, a project (owner, 21 Dec 2026: a politician's gallery "program wise state wise",
 *  with a search): its name is the `group` its photos carry; the place, state and date are what visitors search and filter by.
 *  Kept on the gallery block (`albums`); an album with no photo yet is shown only in the editor. lib/gallery-programs.ts. */
export interface GalleryAlbum {
  name: string;
  /** Town, city or venue ("Jammu", "Hotel Radisson, Rewari"). */
  place?: string;
  /** One of INDIAN_STATES (its English name), or "Outside India". */
  state?: string;
  /** "YYYY-MM-DD", "YYYY-MM" or "YYYY". */
  date?: string;
  /** One line about it. */
  note?: string;
  /** The photo shown on its card (one of its own photos); else its first. */
  cover?: string;
}

export interface CardImage {
  url: string; // uploaded image (data URL)
  caption?: string;
}

export interface ServiceItem {
  name: string;
  desc: string;
  /** A picture for this service (the Premium designs draw it on the service's tile); unset = none. */
  imageUrl?: string;
}

export interface TestimonialItem {
  name: string;
  text: string;
  rating: number; // 1..5
  /** Brought in from the owner's Google Business profile ("Sync from Google", lib/google-sync.ts); unset = written on the card. */
  source?: "google";
  /** Written in the app's Reviews screen (table poster_testimonials): the row's id, so an edit or a delete there is followed here
   *  (lib/review-sync.ts). Unset = typed on the card itself or brought from Google. */
  rid?: string;
  /** A placeholder that holds the reviews' place on a new website until real ones come: it says so in its own words, carries no
   *  invented customer, and is shown only to the owner (design preview, test links) — never to visitors (site-ready.ts publicCard). */
  sample?: boolean;
}

export interface FaqItem {
  q: string;
  a: string;
}

export interface HoursRow {
  day: string;
  time: string; // e.g. "10:00 – 19:00" or "Closed"
}

export interface SpecRow {
  label: string; // e.g. "Plates", "pH range", "Warranty"
  value: string; // e.g. "7", "8.5–10.5", "5 years"
}

/** One colour / size / model of an item (round 1 of docs/website-framework.md, 29 Nov 2026): its name, a colour swatch (#rrggbb) for
 *  a colour, and its own price when it costs differently. */
export interface ItemVariant {
  name: string;
  color?: string;
  price?: string;
  /** Which of the item's photos shows this colour (0-based); picking the colour on the website shows that photo (round 2). */
  photo?: number;
}

// A full product entry for a professional product page.
export interface ProductItem {
  name: string;
  imageUrl?: string;   // legacy single image — still honoured as the first image
  images?: string[];   // up to 6 product photos (gallery + tap to zoom)
  mrp?: string;        // original price (struck through)
  price?: string;      // offer / selling price
  badge?: string;      // e.g. "Bestseller", "20% OFF"
  desc?: string;       // short description
  features: string[];  // key selling points
  specs: SpecRow[];    // technical specification rows
  ctaLabel?: string;   // button text, e.g. "Book demo", "Order on WhatsApp"
  category?: string;   // the kind of thing it is ("Barfi", "Sofas") — the website's category tabs, from six products up
  /** Colours / sizes / models it comes in (up to 8), shown as chips on its page and as swatches on a model card. */
  variants?: ItemVariant[];
  /** A sample item put in by the build because the owner has no products yet (owner, 14 Nov 2026: "dummy lagao, user ko final website
   *  dikhni chahiye"): the trade's usual item with a stock photo of it and no price. It goes the moment the owner adds a product of their
   *  own (card-personalize.ts syncProductsToCard), and is never listed as a product for Google (lib/seo.ts). */
  sample?: boolean;
  /** Which product of the owner's list this is, and what the list said when it was last written here: a short mark, read and written only by
   *  lib/card-products.ts, never sent to visitors. */
  from?: string;
}

export type CardBlock =
  | { id: string; kind: "about"; title: string; body: string; imageUrl?: string }
  | { id: string; kind: "highlights"; title: string; items: string[] }
  | { id: string; kind: "services"; title: string; items: ServiceItem[] }
  | { id: string; kind: "product"; title: string; items: ProductItem[] }
  | { id: string; kind: "gallery"; title: string; images: GalleryImage[]; albums?: GalleryAlbum[];
      /** "old" = the album and the photo added first are shown first. Not set = the newest first (owner, 23 Dec 2026). */
      order?: "old" }
  | { id: string; kind: "image"; title: string; images: CardImage[] }
  | { id: string; kind: "carousel"; title: string; images: CardImage[] }
  | { id: string; kind: "video"; title: string; url: string; caption: string; posterUrl?: string }
  | { id: string; kind: "pdf"; title: string; fileLabel: string; fileUrl?: string; posterUrl?: string; hint?: string }
  | { id: string; kind: "testimonials"; title: string; items: TestimonialItem[] }
  | { id: string; kind: "faq"; title: string; items: FaqItem[] }
  | { id: string; kind: "hours"; title: string; rows: HoursRow[] }
  | { id: string; kind: "appointment"; title: string; url: string; note: string }
  | { id: string; kind: "location"; title: string; address: string; /** Exact Google Maps link, e.g. https://maps.google.com/?q=26.912434,75.787271 or a maps.app.goo.gl link. */ mapUrl?: string }
  | { id: string; kind: "offer"; title: string; text: string; code: string; expires: string }
  | { id: string; kind: "contact"; title: string; note?: string }
  | { id: string; kind: "cta"; title: string; body?: string; joinUrl: string; joinLabel: string; referralCode: string }
  | { id: string; kind: "compare"; title: string; leftLabel: string; rightLabel: string; rows: CompareRow[] }
  /** Wide picture tiles with a name and a line under each — templates, branches, brands, projects. A tile with a url opens it. */
  | { id: string; kind: "showcase"; title: string; items: ShowcaseItem[] }
  /** A price list / fee structure / tariff: columns and rows of text; `highlight` = the column shown bold (the price). */
  | { id: string; kind: "table"; title: string; columns: string[]; rows: string[][]; note?: string; highlight?: number }
  /** A designed story section (owner, 20 Nov 2026: "professional SaaS website"): "stats" = a strip of short facts, "bento" = picture
   *  tiles of different sizes, "flow" = connected steps one after another, "split" = the problem on one side and the answer on the other
   *  (the first item is the "before", the rest the "after"). Drawn by components/site-adv/page-more.tsx (Story). */
  | { id: string; kind: "story"; title: string; style: "stats" | "bento" | "flow" | "split"; lede?: string; items: StoryItem[] }
  /** An enquiry / admission / booking form of the owner's own fields; a submission is a lead. */
  | { id: string; kind: "form"; title: string; fields: FormField[]; button?: string; note?: string };

export interface StoryItem {
  title: string;
  text?: string;
  imageUrl?: string;
  /** A short label on the tile ("Website", "24×7") or, in "stats", the big figure. */
  tag?: string;
}

export interface FormField {
  key: string;
  label: string;
  type: "text" | "phone" | "email" | "select" | "date" | "textarea";
  options?: string[];
  required?: boolean;
}

export interface ShowcaseItem {
  imageUrl: string;
  label: string;
  sub?: string;
  url?: string;
}

/** One row of a left-vs-right comparison. Marks default to "us ✓ / them ✗";
 *  set leftOk:false or rightOk:true to override for a neutral row. */
export interface CompareRow {
  feature: string;
  left: string;
  right: string;
  leftOk?: boolean;
  rightOk?: boolean;
}

export interface CardPage {
  id: string;
  slug: string; // home | about | products | gallery | contact
  label: string; // nav label
  blocks: CardBlock[];
  /** Kept off the card's tab row — the page is reachable only by its own address
   *  (/c/<user>/<slug>). The Shubhora page on a "both" card uses this, so a customer
   *  of the owner's own business never lands on it; the owner shares that one link
   *  only where it belongs. */
  hidden?: boolean;
  /** The top of this page on the Premium website (owner, 25 Nov 2026: "har page ka header banner — edit hona chahiye"). Unset = as
   *  before: the page's own first photo, else the home banner, in the shape the design gives. `photo`: the owner's own picture for
   *  this page; `noPhoto`: no picture at all; `line`: a short line under the page's name; `kind`: the shape (a photo band, a photo
   *  card beside the name, big letters, centred letters). The home page has its own banner (site.hero) and never reads this. */
  /** `focus`: which part of the photo stays in view when it is cropped (CSS object-position, "50% 15%" = the top). */
  /** `side` / `size` / `height` / `btn`: where the words sit, their size, the height and one button (lib/site-banner.ts PageHead). */
  head?: import("./site-banner").PageHead;
}

/** The hero's shape within a blueprint (docs/premium-look.md §3.7): board-* for bento, cover-* for cinematic,
 *  poster-* for the poster (key story). The renderer falls back to the blueprint's default when the card cannot fill the chosen one. */
export const HERO_VARIANTS = [
  "board", "board-statement", "board-photo-first", "board-ink", "board-still",
  "cover", "cover-ink", "cover-split", "cover-centre",
  "poster", "poster-ink",
  // Oct 2026 structures (docs/website-looks-v3.md): the oversized name, the shop shelf, the photo collage.
  "mark", "mark-ink", "shelf", "shelf-ink", "collage", "collage-ink",
] as const;
export type HeroVariant = (typeof HERO_VARIANTS)[number];

/** Website design choices (see src/lib/site-style.ts for the palettes, font sets and hero layouts). */
export interface SiteStyle {
  /** The page's structure (docs/website-looks-v2.md): bento = a tile board, cinematic = full-screen scenes,
   *  story = swipe slides. Unset = the classic page (hero + sections), as every site before October 2026. */
  blueprint?: "bento" | "cinematic" | "story" | "wordmark" | "shop" | "collage";
  /** Palette key ("midnight", "ocean", …) or "brand" — colours built from `color` / the card's theme colour. */
  palette?: string;
  /** A website-only brand colour (#rrggbb), e.g. read from the reference website; the card keeps its own. */
  color?: string;
  /** Font set key ("luxury", "elegant", …, FONT_SETS; "modern"/"friendly" still read); unset = the card look's fonts. */
  font?: string;
  /** The hero's shape within the blueprint (§3.7); unset = the blueprint's default. Classic sites ignore it. */
  heroVariant?: HeroVariant;
  /** grid = a mosaic of product photos beside the words (shops); person = the owner's portrait (professionals). */
  /** editorial = a full-bleed banner with the headline low and large (needs a banner); marquee = a centred headline
   *  over a slowly moving strip of photos (needs four). */
  hero?: "split" | "photo" | "stage" | "minimal" | "grid" | "person" | "editorial" | "marquee";
  radius?: "sharp" | "soft" | "round";
  /** Cinematic only: the whole page on the ink field (docs/website-looks-v3.md §4); unset = paper under the hero. */
  body?: "dark";
  /** How much the page moves: none (still), calm (sections rise in once), lively (floating pictures, moving strip). */
  motion?: "none" | "calm" | "lively";
  /** The hero's background pattern (src/lib/brand-identity.ts); unset = dots. */
  pattern?: "none" | "dots" | "waves" | "grid" | "diagonal" | "blobs" | "rings";
  /** How sections are laid out when the designer (site-designer.ts) or the owner chose; unset = decided from the
   *  content (site-layout.ts). A choice the content cannot carry is ignored by the renderer. */
  layouts?: SiteLayouts;
}

export interface SiteLayouts {
  about?: "photo-left" | "photo-right" | "statement" | "columns";
  services?: "rows" | "cards" | "list";
  products?: "showcase" | "grid" | "dense";
  faq?: "open" | "accordion";
  reviews?: "quote" | "pair" | "cards";
  gallery?: "mosaic" | "masonry";
}

/** The composed website home page: which sections, in what order, and the trust facts under the hero. */
export interface SiteHome {
  order?: string[];
  hidden?: string[];
  /** The trust strip ("Since 2015", "4.8★ · 32 reviews"); unset = worked out from the card's own facts. */
  stats?: { value: string; label: string }[];
}

export interface Card {
  id: string;
  username: string; // public slug -> /c/<username>
  name: string;
  jobTitle: string;
  company: string;
  tagline: string;
  about: string;
  avatarColor: string; // placeholder tint if no avatar image
  avatarUrl?: string;  // uploaded profile photo (data URL)
  avatarShape?: "circle" | "square"; // square suits logos/product shots (circle clips them)
  coverUrl?: string;   // uploaded banner/cover photo (data URL)
  themeColor: string;
  template: CardTemplate;
  verified: boolean;
  links: CardLink[];
  pages: CardPage[];
  plan: Plan;
  active: boolean;
  views: number;
  createdAt: string;
  // ---- settings (optional; editable in the editor) ----
  customDomain?: string;
  seoTitle?: string;
  seoDescription?: string;
  /** Local search: where and what, so the card shows up for "<type> in <city>" and "<type> near me". */
  seo?: { city?: string; areas?: string[]; category?: string; /** The trade's key (poster-categories.ts), so search data can name the right schema.org type. */ categoryKey?: string; keywords?: string[]; googleVerify?: string };
  language?: string;
  /** The customers' language (src/lib/langs.ts, 29 Dec 2026): one code pins the public pages, the WhatsApp AI's replies, bills and
   *  messages to that language; unset or "auto" = the customer's own (the website's switcher, the script they write in), as before. */
  customerLang?: string;
  locked?: boolean;
  /** Header order: 'business' puts the business name first (shops); absent or
   *  'person' keeps the person-first layout, so older cards render unchanged. */
  lead?: "business" | "person";
  /** Business-first cards: the line under the business name. `ownerRole` follows the name ("Dr JS Yadav · Founder");
   *  `ownerLine: false` hides the line. Unset = the name alone (no "Owner:" word any more, 22 Nov 2026). */
  ownerRole?: string;
  ownerLine?: boolean;
  /** GST number as the owner typed it; shown in the footer and JSON-LD taxID. */
  gstin?: string;
  // ---- ads & measurement (Pro; read by card_tracking on the public page) ----
  fbPixelId?: string;      // 1234567890123456
  ga4Id?: string;          // G-XXXXXXX
  googleAdsId?: string;    // AW-123456789
  googleAdsLabel?: string; // conversion label from Google Ads
  // ---- AI bot training (used by on-card chat + WhatsApp auto-reply) ----
  botPersona?: string;   // tone/role, e.g. "Friendly water-ionizer expert"
  botKnowledge?: string; // product/business facts, FAQs, prices (manual + PDF-extracted)
  /** The owner's message plan (AI Training → "AI ke messages", 19 Nov 2026), read by the WhatsApp bridge. Every part optional:
   *  unset = the AI writes each message on the old days (1 → 3 → 6, then the end). */
  botFollow?: BotFollow;
  /** The owner's rules for the AI (AI Training → Jaldi setup / Aur settings, 20 Nov 2026), read by both assistants (bridge/ai-rules.mjs). */
  botRules?: BotRules;
  /** The owner's OWN website (owner's call, 10 Oct 2026: "bot meri website suggest kare, card nahi"): the assistant
   *  sends customers this link instead of the card's, and its knowledge is read from it (Train AI bot → Read website). */
  botSite?: string;
  /** Files the assistant may SEND a customer on request — brochure pages, spec sheets, a price list, a PDF — as
   *  "[MEDIA] url" lines (the chat shows them inline, WhatsApp sends them as a photo / document). Owner's call, 10 Oct 2026. */
  /** Files the bot may send (uploaded photo / PDF / video) and links it may share ("link": e.g. a YouTube demo video). */
  botFiles?: { label: string; url: string; kind: "image" | "pdf" | "video" | "link" }[];
  /** A Shubhora partner's own change to the menu their assistant sends (AI Training → "मेरा मेनू", 28 Nov 2026): per item
   *  title / reply in hi / en, and the PDF / video links. Wins over Super Admin's text for that item only; an empty value
   *  falls back (bridge/shubhora-menu.mjs resolveMenu). Since 29 Nov 2026 also: options taken out (hidden) or added (extra),
   *  their order, and links renamed (linkNames), switched off (linkOff) or added (extraLinks) — cleanMenuConfig keeps it safe. */
  botMenu?: {
    items?: Record<string, { title?: { hi?: string; en?: string }; reply?: { hi?: string; en?: string }; hidden?: boolean }>;
    extra?: { id: string; title: { hi?: string; en?: string }; reply: { hi?: string; en?: string } }[];
    order?: string[];
    links?: Record<string, string>;
    linkNames?: Record<string, string>;
    linkOff?: Record<string, boolean>;
    extraLinks?: { key: string; name: string; url: string }[];
    /** The first line of the menu ({seller} = the partner's first name) and the photo sent with it on a new chat. */
    welcome?: { hi?: string; en?: string };
    welcomeImage?: string;
  };
  /** What this card sells beyond its own content.
   *  "shubhora": the whole card is a Shubhora partner's — its assistant also gets Shubhora's own,
   *  always-current facts (bridge/shubhora-kb.mjs, or the Super Admin override). Set by the
   *  "Promote Shubhora" template.
   *  "both": the owner runs their own business AND promotes Shubhora. The card itself stays their
   *  business; Shubhora sits on its own hidden page (SHUBHORA_PAGE_SLUG in src/lib/shubhora-page.ts)
   *  with its own link, and only that page's chat answers as a Shubhora seller — the two are never
   *  mixed into one answer, and the daily posters stay the owner's own. */
  kb?: "shubhora" | "both";
  /** A Shubhora seller who switched the partner programme off (AI Training): the assistant sells software and websites only and never
   *  speaks of the income plan (bridge/shubhora-agent.mjs partnerOff). Unset = on. */
  partnerPlan?: boolean;
  /** Today's gold / silver rate of a Shubhora Jewellery shop (lib/jewellery-server.ts publicRateFor). Put on the card for each request
   *  only (c/[username]/render.tsx), never saved; drawn as the "Today's rate" strip on the V-Card and the website. */
  jewelRate?: { day: string; rows: { label: string; metal: string; paise: number; unit: string }[] } | null;
  /** A Jewellery shop's stock for its website (lib/jewellery-server.ts publicCatalogFor) — put on the card for each request only. */
  jewelCatalog?: { count: number; priced: boolean; items: { id: string; tag: string; type: string; name: string; purity: string; netMg: number; grossMg: number; huid: string; size: string; photo: string; fromPaise: number }[] } | null;
  /** Set by the builder when the card was written from the owner's OWN website: the site is the truth, so a
   *  merge into an older card must not keep that card's search title, website / email links or brand art. */
  builtFrom?: "own-site";
  /** Website mode: the same card served as a full website on desktop
   *  (/c/<user> picks by device; ?view=site|card forces). Generated by
   *  /api/site/generate from the Shubhora profile/products/reviews. */
  site?: {
    enabled: boolean;
    /** The word for the work on the inner pages, where the category's own first word does not fit ("Mobile" over an electronics showroom).
     *  Unset = the category's word (site-hero.ts tradeLabel). */
    tradeWord?: string;
    hero?: {
      headline: string; sub: string; imageUrl?: string; ctaLabel?: string;
      /** Where the banner's subject is, as CSS object-position ("62% 38%"), read from the photo at build time
       *  (src/lib/media/photo-focus.ts) so the crop keeps it in view on every screen. */
      focus?: string;
      /** The owner picked the focus ("Keep in view"); a new banner photo or "Automatic" reads it from the photo again. */
      focusOwn?: boolean;
      /** Which side the headline sits on in a photo hero: the side the subject leaves empty. */
      textSide?: "left" | "right" | "center";
      /** A 24 px WebP of the banner as a data: URL (≤ 600 bytes): painted under the photo until it loads. */
      lqip?: string;
      /** The banner is bright where the text sits (mean luminance of its bottom 45 % > 0.6): deeper scrim, no Ken Burns. */
      bright?: boolean;
      /** The small line above the headline ("JEWELLER · REWARI"); unset = trade · city from the card. */
      kicker?: string;
      /** Bento blueprint: which tiles the board shows, in order (src/lib/site-blueprints.ts); unset = the default set. */
      tiles?: string[];
      /** The hero shows the trade clip (Premium) rather than the photo; unset = the clip when there is one. */
      video?: boolean;
      /** Premium website: 2–3 banners that slide by themselves, each with its own big line, small line and picture (owner,
       *  23 Oct 2026). Drawn by components/site-adv/hero-slides.tsx; fewer than 2 = the one hero as before. */
      slides?: HeroSlide[];
      /** A second hero button that opens one of the card's pages ("Get a demo" -> the contact page), in place of "Call". */
      cta2?: { label: string; labelHi?: string; slug: string };
    };
    /** The header shows "Log in" and "Get started" (the joining link). Set at render time on a Shubhora partner's website only. */
    signupNav?: boolean;
    hidden?: string[];      // page slugs left out of the website nav
    hideProfile?: boolean;  // no photo+name chip under the hero headline
    showcase?: boolean;  // information website: products shown with no order / WhatsApp button of their own
    logoUrl?: string;       // website header/footer logo (the card avatar is usually a portrait)
    /** The website's OWN top banner (owner, 13 Nov 2026: "website ka alag aur V-Card ka alag banner"). Unset = the website shows the
     *  card's cover (`coverUrl`), as every website did before. Set when the banner is changed for the website only; the card's cover is
     *  then left alone, and changing the card's cover leaves the website alone. */
    bannerUrl?: string;
    generatedAt?: string;
    templateKey?: string;   // website template chosen (free)
    /** The website's own design (src/lib/site-style.ts): palette, fonts, hero layout, corners. Unset = derived from
     *  the card's colour and look, so older websites render as before. The phone card is never changed by it. */
    style?: SiteStyle;
    /** The composed home page (src/lib/site-home.ts): section order, hidden sections, the trust-strip facts. */
    home?: SiteHome;
    /** The website the owner gave as a reference ("make mine look like this") — its style was copied, never its facts. */
    /** `look` = what the browser measured on it, `plan` = what its pictures showed, in the renderer's words (lib/site-reference.ts). */
    reference?: import("./site-reference").SiteReference;
    /** Announcement bar over the header ("Diwali offer — 20% off till 5 Nov"); `until` (YYYY-MM-DD) hides it after that day. */
    bar?: { text: string; link?: string; until?: string };
    /** The floating button on the website (bottom-left on desktop, the sticky bar on phones); default WhatsApp. */
    float?: "whatsapp" | "call" | "none";
    /** The header as the owner set it in the editor (lib/site-header.ts): layout, menu order / names / dropdowns, button. Unset = as before. */
    header?: import("./site-header").SiteHeader;
    /** The home banner as the owner set it in the editor (lib/site-banner.ts): where the words sit, their size, the two buttons, the offer tag… Unset = as before. */
    banner?: import("./site-banner").SiteBanner;
    /** The Products / Services section's settings (lib/site-catalog.ts): its small label and the line under its heading. */
    catalog?: import("./site-catalog").SiteCatalog;
    /** The owner's own heading words for the gallery, reviews, how-it-works, questions and visit sections (lib/site-heads.ts). */
    heads?: import("./site-heads").SiteHeads;
    /** The owner's own photo in a place a design fills with a borrowed one (a banner's small picture, the second About picture …), by the
     *  place's slot name (lib/site-pics.ts); unset = borrowed from the website's photos, as before. */
    pics?: import("./site-pics").SitePics;
    /** The ADVANCED website (the Rs 5,999 segment, src/lib/site-advanced.ts): a per-business layout spec. When present and
     *  valid the public site draws it (src/components/site-adv) instead of a blueprint; the basic design stays stored. */
    advanced?: AdvancedSpec;
    /** The designs this website wore before, as the owner left each of them (lib/card-designs.ts): putting one on again finds its colours,
     *  letters and order as they were. */
    worn?: AdvancedSpec[];
    /** Products switched off on the Products page, as they stood on the website (b = the list, i = the place in it), `with` what went along:
     *  the row of a price list, the picture in a strip, the offer line. Switched on again they come back there with their words
     *  (lib/card-products.ts). Never sent to visitors. */
    shelved?: { b: string; i: number; it: ProductItem; with?: { b: string; i: number; row?: string[]; im?: CardImage; offer?: Extract<CardBlock, { kind: "offer" }> }[] }[];
    /** A clothes shop that said wedding wear in its own words when the website was made from the template (lib/template-fill.ts): it is
     *  offered the wedding designs. The template's sample products do not count (lib/site-advanced-archetypes.ts groupOfCard). */
    wedding?: boolean;
    /** The waiting time (src/lib/site-ready.ts): the website shows to visitors from this moment (set on the first build); the first
     *  Premium design shows from `advancedReadyAt`. Cleared by the hourly cron once it has told the owner. */
    readyAt?: string;
    advancedReadyAt?: string;
    /** Set by the cron when it sent the "your website is live" message, so it is sent once. */
    liveToldAt?: string;
    /** What each banner photo is (round 3 of docs/website-framework.md; src/lib/media/photo-kind.ts): a poster / flyer is kept out
     *  of the top banner. Filled by /api/site/photo-check, by photo URL; a cache — losing it only means a photo is looked at again. */
    photoKinds?: Record<string, "photo" | "poster" | "cutout">;
    /** The quality gate's last check (Phase 3 of docs/website-engine-roadmap.md; src/lib/site-quality-gate.ts): score out of 100,
     *  phone and computer, when, and the costliest issues. Written by the server after a build / first Premium design; a cache —
     *  losing it only means Super Admin sees "not checked" until the next check. */
    quality?: import("@/lib/site-quality-gate").SiteQuality;
    /** Drafted sections (Phase 7 of docs/website-engine-roadmap.md, docs/kit-grows.md): sections the kit did not have, each a RECIPE
     *  (data, never code — src/lib/kit-recipe.ts) drawn by the one generic renderer (components/site-adv/draft.tsx) before the home
     *  page's closing band. Checked again every time it is drawn; an entry that does not pass is not drawn. Nothing writes this yet. */
    drafts?: import("@/lib/kit-recipe").SiteDraft[];
    /** The first-time two questions (lib/site-taste.ts): how the website should look (orders the designs offered) and how its words
     *  should sound (one line in the AI prompts). `at` = asked (answered or skipped). Saved through api/site/status → cleanTaste. */
    taste?: import("@/lib/site-taste").SiteTaste;
    /** The owner's own booking hours (website editor → Settings → Booking hours; lib/site-booking.ts). None = the old fixed hours
     *  (9 am – 8 pm, every day, one booking an hour, seven days ahead). Saved through api/site/status → cleanBooking. */
    booking?: SiteBooking;
    /** Website modules B the owner switched on (editor → Settings → Website modules; lib/site-modules.ts): order cart, quote request,
     *  packages, team. None = none drawn (every website before round 7). Saved through api/site/status → cleanModules. */
    modules?: import("@/lib/site-modules").SiteModules;
    /** Never stored: the public read sets it from the cards.site_paused column (Super Admin → Websites → Pause; migration 0085). */
    paused?: boolean;
    /** Never stored either: "Pay online" in the order cart, from the cards.cart_pay column (the owner's switch; migration 0146). */
    cartPay?: boolean;
    /** Never stored either: coupon codes and delivery rules of the cart, from the cards.cart_rules column (migration 0155; lib/cart-rules.ts). */
    cartRules?: import("@/lib/cart-rules").CartRules | null;
    /** Kept out of search engines whatever the plan: a demo account's websites (set by the builder) are shown to people, never listed. */
    noindex?: boolean;
  };
  /** A notice — news, an offer, a closure — on the website and card (src/lib/notice.ts); `pastNotices` to re-use. */
  notice?: CardNotice;
  pastNotices?: CardNotice[];
  // ---- welcome popup (lead-capture modal, shown once per visit) ----
  popup?: {
    enabled: boolean;
    title: string;      // e.g. "Get 10% off your first purchase"
    subtitle?: string;  // e.g. "Sign up below!"
    ctaLabel: string;   // e.g. "Claim my discount"
    terms?: string;     // fine print under the button
  };
}

/** When the website's Book button takes bookings (India time). Every key is optional: a missing one follows the default. */
export type SiteBooking = {
  /** false = no bookings on the website (the button opens WhatsApp / a call instead). */
  on?: boolean;
  /** The week days bookings are taken: 0 = Sunday … 6 = Saturday. */
  days?: number[];
  /** Whole hours, 0–23, `from` before `to`: the first booking starts at `from`, the last one at `to`. */
  from?: number;
  to?: number;
  /** Minutes per booking (default 60). */
  every?: 30 | 60;
  /** How many days ahead a visitor may book, 1–30 (default 7). */
  ahead?: number;
  /** Dates off (YYYY-MM-DD), at most 30. */
  closed?: string[];
};

/** One banner of the Premium website's sliding top (site.hero.slides). */
export type HeroSlide = { headline: string; sub?: string; imageUrl?: string; /** Small cards that float over the picture, as the app would show them ("New lead saved"). */ chips?: { icon: string; title: string; sub?: string }[]; /** Which part of the picture stays in view when it is cropped ("78% 50%"); unset = the middle. */ focus?: string; /** The owner picked the focus (Keep in view); an automatic one is read again when the picture changes. */ focusOwn?: boolean; /** Where the words sit on THIS banner (lib/site-banner.ts SlideSpot); unset = as set for all banners. */ side?: "left" | "center" | "right"; place?: "top" | "middle" | "bottom" };

export interface CardNotice {
  text: string;        // one or two lines
  sub?: string;        // a second line
  label?: string;      // button text
  url?: string;        // button link (https://…, /page, #section)
  imageUrl?: string;   // a poster / photo in the pop-up
  mode: "bar" | "popup" | "both";
  until?: string;      // YYYY-MM-DD, gone after this day
  form?: boolean;      // pop-up asks for name and number (a lead)
  at: string;          // ISO time it was set (pop-up shows once per visit per notice)
}

export type LeadStatus = "new" | "hot" | "warm" | "cold" | "won";
export type LeadSource = "form" | "whatsapp" | "vcard" | "qr" | "popup";

export interface Lead {
  id: string;
  cardId: string;
  name: string;
  phone: string;
  email: string;
  message: string;
  source: LeadSource;
  status: LeadStatus;
  score: number; // 0-100, AI lead score
  createdAt: string;
}

/** One message of the owner's plan: on/off, the AI's words or the owner's own ({naam} = the customer's first name), days after the
 *  previous message, an optional picture. */
export type BotFollowStep = { on: boolean; mode: "ai" | "own"; text?: string; after: number; imageUrl?: string };
export type BotFollow = {
  /** The first message to a new customer: the AI's own greeting, or the owner's words sent before the AI answers. */
  welcome?: { mode: "ai" | "own"; text?: string; imageUrl?: string };
  /** Messages 2, 3 and 4. */
  steps?: BotFollowStep[];
  /** The weekly check-in after the last step: only when true, 4 times (bridge/followup-rules.mjs; unset = off since 24 Dec 2026). */
  weekly?: boolean;
  /** Hours (IST, 0–24) messages may go out. */
  start?: number; end?: number;
  /** The AI answers only numbers with no chat from before WhatsApp was linked (family, friends and old customers stay the owner's). */
  onlyNew?: boolean;
  /** Shop closed / on leave: this line goes once in 12 hours, the enquiry is saved, the AI waits. `until` = last day (YYYY-MM-DD). */
  away?: { on: boolean; text: string; until?: string };
};

/** See bridge/ai-rules.mjs. Every field optional; unset = the assistant's own default. */
export type BotRules = {
  lang?: "hi" | "mirror" | "en" | "hinglish";
  tasks?: { order?: boolean; booking?: boolean; callback?: boolean };
  price?: "tell" | "call";
  name?: string;
  ask?: ("name" | "city" | "budget" | "when")[];
  askOwn?: string;
  alertOn?: ("big" | "every")[];
  discount?: number;
  pay?: ("upi" | "cod" | "shop" | "card")[];
  never?: string;
  /** Outside the message hours: answer with this one line instead of the AI (WhatsApp). */
  night?: { on: boolean; text: string };
  /** After the work is handed over: ask "how was it, 1–5?" first; only 4–5 get the Google review link, 1–3 alert the owner (WhatsApp). */
  rateFirst?: boolean;
  /** Tag a lead by the customer's own words: each rule's words (comma separated) give its tag (WhatsApp). */
  tags?: { tag: string; words: string }[];
};
