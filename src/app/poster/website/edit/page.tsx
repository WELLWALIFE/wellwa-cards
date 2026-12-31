"use client";
// Website editor: the look (palette, fonts, hero layout, corners), the hero (words, picture, logo), the home page's
// sections (order, show/hide, trust facts) and the pages shown — with a live desktop preview above the controls.
// Everything here changes card.site.* only; the phone card, the pages and their text are untouched (those are
// edited in the full editor). One Save writes it all through PATCH /api/site/status.
import { bannerPhotos, checkSite, siteDepth } from "@/lib/site-quality";
import { isShubhoraSellerCard, sellerBaked, withoutFreeCard } from "@/lib/shubhora-page";
import { Children, Fragment, isValidElement, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Images, Menu, LoaderCircle, Sparkles, ExternalLink, Eye, EyeOff, ChevronUp, ChevronDown, RefreshCw, Check, Palette, Type, LayoutTemplate, ListOrdered, Files, Link2, Image as ImageIcon, Sun, Moon, FileText, MousePointerClick, Package, BookUser, ListChecks, Star, User, Clock, Wallet, Megaphone, Globe, Search, Store, Camera, Paintbrush, Phone, Settings,  QrCode, Copy, MessageCircle, X, LayoutGrid, ChevronLeft, Undo2, Redo2, RotateCcw, Pencil, Plus, Maximize2, Minimize2, Info } from "lucide-react";
import QRCode from "qrcode";
import { api, isLoggedIn, uploadImage } from "@/lib/poster-client";
import { compressToFile } from "@/lib/image-utils";
import { useT } from "@/lib/poster-i18n";
import { useIsStaff } from "@/lib/staff-client";
import { goBack } from "@/lib/nav-back";
import { SITE_PHOTO_CREDITS } from "@/lib/site-pricing";
import { CreditPrice, UnlockDialog, useAiAccess } from "@/lib/ai-access";
import { SITE_PALETTES, FONT_PAIRS, HERO_LAYOUTS, RADII, brandPalette, type SitePalette } from "@/lib/site-style";
import { DESIGN_PARTS, DESIGN_PART_LABELS, designKey, headerButtonOf, partLook, partTone } from "@/lib/design-parts";
import { ownColours } from "@/lib/design-paint";
import { LookSketch } from "@/components/site-adv/look-sketch";
import { orderHomeLike, refPlanOf, specFromRef } from "@/lib/site-reference";
import { drawnAs, isRetired, pageRole } from "@/lib/site-advanced";
import { GALLERY_COUNTS, isOwnPart, withHead, type HeadSet } from "@/lib/site-heads";
import { HEAD_CAP, HEAD_GROUP, HeadFields, headChip } from "@/components/poster/head-fields";
import { ADV_HERO_NAMES, isRefSeed, HEADING_FONTS, HERO_IDS, SHAPES, wholeSections, type ShowroomParts, VARIANT_IDS, homeSlugOf, repairOrder, type SectionKey, type ShowroomPartKey, withAdvancedPages, livePages } from "@/lib/site-advanced";
import { variantName } from "@/lib/site-advanced-names";
import { LayoutThumb } from "@/components/site-adv/layout-thumb";
import { allowedByFit, fitOf, groupOfCard, tradeAllows } from "@/lib/site-advanced-archetypes";
import { buildContent, sectionHasContent } from "@/components/site-adv/content";
import { catalogLabel, recipeFor } from "@/lib/site-recipes";
import { flowParts } from "@/components/site-adv/flow";
import { SitePhotos } from "@/components/poster/site-photos";
import { SiteMakingNote, useSiteMaking } from "@/components/poster/site-making";
import { SiteStatusStrip } from "@/components/poster/site-status";
import { NoticeBox } from "@/components/poster/notice-box";
import { usePlan } from "@/lib/plan";
import { usePlanStatus } from "@/lib/plan-status-client";
import { EmbedPane } from "@/components/poster/embed-pane";
import { EditFocus } from "@/components/poster/edit-focus";
import { PART_NAME, completeness, partFor, partState, slotPart, youGap } from "@/lib/edit-status";
import { SECTION_OF_HOME, formOf, headPartOf, isHomeSection, isMainList, keyNow, keyOfBlock, leftOut, partOnShow, placeOwn } from "@/lib/home-parts";
import { hiddenAfter, homeKeyRows, movedKeys, ownName, rowOfForm, type HomeKeyRow } from "@/lib/home-rows";
import { isPicPlace } from "@/lib/site-pics";
import { picUrl } from "@/lib/pic-url";
import { editHref, partParam, rememberEdit } from "@/lib/edit-nav";
import { useEditHistory } from "@/lib/use-edit-history";
import { useLookEvents } from "@/lib/use-look-events";
import { VersionHistory } from "@/components/poster/version-history";
import { type Scope } from "@/components/poster/edit-parts";
import { AdvancedEntry } from "@/components/poster/advanced-entry";
import { homeSections, sectionLabel, trustFacts, isEmptyBlock } from "@/lib/site-home";
import { photoSlotTarget, textSlotTarget, withTyped, type TappedPhoto, type TypedWords } from "@/lib/slot-target";
import { HeaderPanel } from "@/components/poster/header-panel";
import { EditorStart, START_PARTS } from "@/components/poster/editor-start";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { BannerPageBar, BannerPanel, PageBannerPanel } from "@/components/poster/banner-panel";
import { CatalogPanel } from "@/components/poster/catalog-panel";
import { editorSearch } from "@/lib/editor-search";
import { BANNER_LIMITS, BANNER_PLACES, bannerCan, headKindDrawn, headLookDiffers, mapLinkOf, opensWithPhotos, spreadHeadLook, type BannerCan } from "@/lib/site-banner";
import { heroModel } from "@/lib/site-hero";
import { NEW_PAGE_LINE, cleanNewPage, menuDraft, menuOps, ownPage, withNewPage, withPageOps, type NewPageKind, type PageOps } from "@/lib/site-header";
import { chromeOf } from "@/components/site-adv/nav";
import { draftAct, draftBarRows, draftNsOn, draftsPatch } from "@/lib/site-drafts";
import { BookingHours } from "@/components/poster/booking-hours";
import { GoogleSync } from "@/components/poster/google-sync";
import { SiteModulesRow } from "@/components/poster/site-modules";
import { KitSections } from "@/components/poster/kit-sections";
import { slotDef } from "@/lib/site-slots";
import { SLOT_AI_QUICK } from "@/lib/slot-ai";
import type { Card, CardBlock, CardPage, HeroSlide, SiteStyle } from "@/lib/types";

const PREVIEW_KEY = "site-edit";
/** Tells the website window what each home section may do from its own bar (preview/site/view.tsx "preview-bar"). */
function sendBar(f: HTMLIFrameElement | null, sig: string) {
  try { f?.contentWindow?.postMessage({ type: "preview-bar", key: PREVIEW_KEY, items: JSON.parse(sig) }, window.location.origin); } catch { /* ignore */ }
}
type Hero = { headline?: string; sub?: string; ctaLabel?: string; imageUrl?: string; slides?: HeroSlide[]; focus?: string; focusOwn?: boolean };
/** "Keep in view": which part of a banner photo stays in the frame when it is cut to the banner's shape. */
const KEEP: readonly (readonly [string, string, string])[] = [["", "Automatic", "अपने-आप"], ["10% 40%", "Left", "बायाँ"], ["50% 40%", "Middle", "बीच"], ["90% 40%", "Right", "दायाँ"], ["50% 10%", "Top", "ऊपर"], ["50% 90%", "Bottom", "नीचे"]];
/** The screens that go with each screen (owner, 25 Nov 2026: "ek page pe gaye to usse related doosra link usi page pe dikh jaye"): shown under
 *  every screen's title, so the owner moves on from one to the next — banner words → banner photos → which part to keep, and back. */
const RELATED: Record<string, readonly string[]> = {
  hero: ["photos", "look", "offer", "home"],
  photos: ["hero", "gallery", "about"],
  gallery: ["photos", "text", "home"],
  products: ["photos", "details", "reviews"],
  about: ["photos", "you", "details"],
  details: ["products", "about", "text"],
  reviews: ["about", "links", "buttons"],
  you: ["where", "buttons", "links"],
  where: ["you", "buttons", "hero"],
  links: ["you", "buttons", "reviews"],
  buttons: ["you", "where", "links"],
  trade: ["you", "about", "seo"],
  text: ["hero", "about", "details", "pages"],
  look: ["hero", "home", "photos"],
  offer: ["hero", "buttons"],
  home: ["hero", "look", "text"],
  pages: ["text", "home"],
  seo: ["trade", "domain"],
  domain: ["seo", "website"],
  website: ["pages", "domain"],
};
/** The words on a related screen's button where its own name would not say why it is there. */
const RELATED_NAME: Record<string, Record<string, string>> = {
  photos: { hero: "Banner words & which part of the photo to keep" },
  hero: { photos: "Change banner photos" },
};
type Status = { hasCard: false } | { hasCard: true; cards: { id: string; username: string; name: string }[]; cardId: string; username: string; url: string; site: Card["site"] | null; pages: { slug: string; label: string; blocks: number }[]; images: { label: string; url: string }[]; defaults: { headline: string; sub: string; jobTitle: string }; card?: Card };
type Tab = "look" | "hero" | "home" | "pages" | "text" | "buttons" | "website" | "photos" | "gallery" | "products" | "about" | "details" | "reviews" | "you" | "where" | "links" | "offer" | "domain" | "seo" | "trade" | "header";
type Group = "design" | "content" | "photos" | "contact" | "settings";
/** "Contact" is ONE place with four steps (the owner's list, 22 Dec 2026: "ek kaam ek hi jagah"): each step is that part's own screen,
 *  unchanged — the phone, the address, the UPI id and the buttons were four separate entries a new owner had to find one by one. */
const CONTACT_STEPS: readonly { key: Tab; en: string; hi: string }[] = [
  { key: "you", en: "Phone & WhatsApp", hi: "Phone और WhatsApp" },
  { key: "where", en: "Address & hours", hi: "पता और समय" },
  { key: "links", en: "UPI & social", hi: "UPI और social" },
  { key: "buttons", en: "Buttons", hi: "बटन" },
];
/** "About us" is ONE place with two steps (the owner's list, 22 Dec 2026, name 4: "story, photo, why choose us"): the story and logo, then
 *  why people choose you — each its own screen, unchanged. They were two entries with unlike names ("About & logo", "What you offer"). */
const ABOUT_STEPS: readonly { key: Tab; en: string; hi: string }[] = [
  { key: "about", en: "Your story & logo", hi: "परिचय और logo" },
  { key: "details", en: "Why choose us", hi: "लोग आपको क्यों चुनें" },
];
/** The parts that are one place with steps: the name on top, and its steps in order. */
const STEP_SETS = [
  { en: "Contact", hi: "संपर्क", Icon: Phone, steps: CONTACT_STEPS },
  { en: "About us", hi: "हमारे बारे में", Icon: BookUser, steps: ABOUT_STEPS },
] as const;
const stepSetOf = (t: Tab) => STEP_SETS.find((s) => s.steps.some((x) => x.key === t));
/** The parts of the first screen's list in its order, each step of Contact and About us in its place: what "Next" walks through. */
const PART_FLOW: readonly Tab[] = ["header", "hero", "products", "about", "details", "gallery", "reviews", "you", "where", "links", "buttons"];
/** Off: nothing in the editor goes live by itself any more — Save puts it on the website (owner, 24 Nov 2026). */
const AUTO_SAVE = false as boolean;
/** What Undo / Redo step through: the website settings, each page's order of sections and each page's top. */
// photoKinds is a cache the photo check fills (round 3), not an owner's change: kept out, so it never lights up Undo.
const snapOf = (c: Card) => JSON.stringify({ site: c.site ? { ...c.site, photoKinds: undefined } : null, orders: Object.fromEntries(c.pages.map((p) => [p.slug, p.blocks.map((b) => b.id)])), heads: Object.fromEntries(c.pages.map((p) => [p.slug, { label: p.label, head: p.head ?? null }])) });
/** Which group each part sits in (the list's GROUPS, for a part opened from the preview). */
/** The editor's names (final review, 24 Nov 2026 — https://claude.ai/artifact/HkXgzpjpzf9AgS5oP1bp8h): short, in English, one name per thing. */
const LABEL: Record<string, [string, string]> = {
  hero: ["Home banner", "The big heading and banner photos at the top of your home page"],
  // One name for one thing, the same words as the first screen and the steps (owner's list, 22 Dec 2026, rule 2: "har naam saaf aur alag").
  header: ["Header & menu", "The strip on top: its design, logo, menu, dropdowns and button"],
  look: ["Colours & fonts", "Colour, font, background and corners"],
  text: ["All pages & text", "Every page's text; add, rename or remove a page"],
  photos: ["Banner photos & About picture", "The photos on the banner and the picture beside your story"],
  // Its own entry (owner, 21 Dec 2026: the albums and the videos must not be missed inside "Photos").
  gallery: ["Photos & videos", "Albums for each program or event — place, state, date — and YouTube videos"],
  products: ["Products", "Products, prices and their photos"],
  about: ["About us: your story & logo", "A few lines about you, and your logo"],
  details: ["About us: why choose us", "Your work and why people choose you"],
  reviews: ["Reviews", "Customer reviews and your Google review link"],
  you: ["Contact: phone & WhatsApp", "Your name, number and photo; also shown on your posters"],
  where: ["Contact: address & hours", "Address, map pin and opening hours"],
  links: ["Contact: UPI & social", "UPI and social media links"],
  buttons: ["Contact: buttons", "Call, WhatsApp, Email, Map — add, remove, reorder"],
  trade: ["Name & category", "Your business name and what you do"],
  offer: ["Offer / notice", "A line on top, a pop-up, the banner's offer tag"],
  website: ["Website on / off", "Show or hide the website; Premium features"],
  home: ["Key figures", "The trust numbers under the big line, and the section order"],
  pages: ["Show or hide pages", "Which pages appear in the website menu"],
  seo: ["Google search", "Be found on Google in your city"],
  domain: ["Your own domain", "Your own address, like www.yourshop.com"],
};
/** The same names in Hindi: a Hindi screen had every title in English over Hindi words (owner, 22 Dec 2026: "confusing na rakhein"). */
const LABEL_HI: Record<string, [string, string]> = {
  header: ["Header और menu", "ऊपर की पट्टी: design, logo, menu और बटन"],
  hero: ["Home banner", "Home page के ऊपर की बड़ी heading और banner की photos"],
  look: ["रंग और अक्षर", "रंग, अक्षर, background और कोने"],
  text: ["सारे pages और text", "हर page का text; page जोड़ें, नाम बदलें या हटाएँ"],
  photos: ["Banner की photos और परिचय की photo", "Banner की photos और आपके परिचय के बगल की photo"],
  gallery: ["Photos और videos", "हर program या event का album, और YouTube videos"],
  products: ["Products", "Products, दाम और उनकी photos"],
  about: ["हमारे बारे में: परिचय और logo", "आपके बारे में कुछ लाइनें, और आपका logo"],
  details: ["हमारे बारे में: लोग आपको क्यों चुनें", "आपका काम और लोग आपको क्यों चुनते हैं"],
  reviews: ["Reviews", "ग्राहकों के reviews और Google review का link"],
  you: ["संपर्क: Phone और WhatsApp", "आपका नाम, number और photo; poster पर भी दिखते हैं"],
  where: ["संपर्क: पता और समय", "पता, map pin और खुलने का समय"],
  links: ["संपर्क: UPI और social", "UPI और social media के links"],
  buttons: ["संपर्क: बटन", "Call, WhatsApp, Email, Map — जोड़ें, हटाएँ, क्रम बदलें"],
  trade: ["नाम और category", "आपके business का नाम और काम"],
  offer: ["Offer / सूचना", "ऊपर की लाइन, pop-up, banner का offer tag"],
  website: ["Website चालू / बंद", "Website दिखे या नहीं; Premium की सुविधाएँ"],
  home: ["खास आँकड़े", "बड़ी लाइन के नीचे के भरोसे के आँकड़े, और हिस्सों का क्रम"],
  pages: ["Pages दिखाएँ या छिपाएँ", "Website के menu में कौन से pages दिखें"],
  seo: ["Google search", "अपने शहर में Google पर मिलें"],
  domain: ["अपना domain", "आपका अपना address, जैसे www.yourshop.com"],
};
/** The four tabs of the editor: every job in exactly one of them. */
const RTABS = [["sections", "Sections", "हिस्से"], ["design", "Design", "Design"], ["info", "Business info", "जानकारी"], ["settings", "Settings", "Settings"]] as const;
type RTab = (typeof RTABS)[number][0];
/** The editor's search box (lib/editor-search.ts): type what you want to change — "logo", "colour", "pop-up", "phone" — and pick
 *  the part; it opens below. Arrow keys and Enter work; Esc clears. */
function EditorFind({ hi, parts, onPick }: { hi: boolean; parts: { key: string; label: string; sub: string; group: string; Icon: typeof Palette }[]; onPick: (key: string) => void }) {
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  const hits = q.trim() ? editorSearch(q, parts) : [];
  const go = (key: string) => { setQ(""); setAt(0); onPick(key); };
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
      <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setAt(0); }} enterKeyHint="search" autoComplete="off"
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setAt((i) => Math.min(hits.length - 1, i + 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setAt((i) => Math.max(0, i - 1)); }
          else if (e.key === "Enter" && hits[at]) { e.preventDefault(); go(hits[at].key); }
          else if (e.key === "Escape") { setQ(""); setAt(0); }
        }}
        role="combobox" aria-expanded={!!q.trim()} aria-controls="ed-find-list" aria-label={hi ? "Editor में खोजें" : "Search the editor"}
        placeholder={hi ? "खोजें: logo, रंग, banner, pop-up, phone…" : "Search to edit: logo, colour, banner, pop-up, phone…"}
        className="h-10 w-full rounded-xl border border-border bg-surface pl-9 pr-3 text-sm text-ink outline-none placeholder:text-muted focus:border-brand" />
      {q.trim() && (
        <div id="ed-find-list" role="listbox" className="absolute inset-x-0 top-full z-40 mt-1 max-h-80 overflow-y-auto rounded-xl border border-border bg-surface p-1 shadow-[0_12px_32px_-8px_rgba(16,24,40,0.3)]">
          {hits.length ? hits.map((h, i) => (
            <button key={h.key} type="button" role="option" aria-selected={i === at} onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setAt(i)} onClick={() => go(h.key)}
              className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left ${i === at ? "bg-brand-soft" : ""}`}>
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-surface2 text-brand-ink"><h.Icon className="h-4 w-4" /></span>
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-ink">{h.label}</span><span className="block truncate text-[12px] text-muted">{h.group} · {h.sub}</span></span>
            </button>
          )) : <p className="px-3 py-2.5 text-[13px] text-muted">{hi ? "कुछ नहीं मिला। दूसरा शब्द लिखें, जैसे logo, photo या phone।" : "Nothing found. Try another word, like logo, photo or phone."}</p>}
        </div>
      )}
    </div>
  );
}
/** A row of a list in the editor: a name, one line under it, and what can be done to it on the right. */
function EdRow({ Icon, title, sub, onClick, badge, children, dim = false }: { Icon?: typeof Palette; title: string; sub?: string; onClick?: () => void; badge?: React.ReactNode; children?: React.ReactNode; dim?: boolean }) {
  return (
    <div className={`${ROW} ${dim ? "opacity-60" : ""}`}>
      {Icon && <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand-ink"><Icon className="h-[18px] w-[18px]" /></span>}
      <button type="button" onClick={onClick} className="min-w-0 flex-1 text-left">
        <span className="block truncate text-sm font-semibold text-ink">{title}</span>
        {sub && <span className="block truncate text-[12px] text-muted">{sub}</span>}
      </button>
      {badge}
      {children}
    </div>
  );
}
/** Two or three choices side by side (Card | Website, Computer | Phone). */
function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; label: string }) {
  return (
    <span role="group" aria-label={label} className="inline-flex shrink-0 rounded-lg bg-surface2 p-0.5">
      {options.map(([v, l]) => <button key={v} type="button" aria-pressed={value === v} onClick={() => v !== value && onChange(v)} className={`h-8 rounded-md px-3 text-[12px] font-semibold transition ${value === v ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink"}`}>{l}</button>)}
    </span>
  );
}
/** "Saved" / an error under the top bar; "Saved" goes by itself after a moment, an error stays longer. */
function SaveToast({ note }: { note: { text: string; bad: boolean } | null }) {
  const [shown, setShown] = useState<{ text: string; bad: boolean } | null>(null);
  // Keyed on the words, not on the object: the caller hands a new object on every draw, so the note used to come back each time the
  // screen drew again and "Website saved" stayed up for minutes (review, 25 Nov 2026).
  const text = note?.text ?? "", bad = !!note?.bad;
  useEffect(() => {
    setShown(text ? { text, bad } : null);
    if (!text) return;
    const t = setTimeout(() => setShown(null), bad ? 7000 : 2800);
    return () => clearTimeout(t);
  }, [text, bad]);
  return shown ? <p role={shown.bad ? "alert" : "status"} className={`absolute inset-x-3 top-[calc(100%+6px)] z-40 rounded-lg px-3 py-1.5 text-center text-xs font-semibold text-white shadow-[0_1px_2px_rgba(16,24,40,0.06),0_12px_28px_-10px_rgba(16,24,40,0.18)] ${shown.bad ? "bg-danger/95" : "bg-good/95"}`}>{shown.text}</p> : null;
}
/** What a design that does not fit yet needs, and where to add it. */
function needOf(k: string, id: string): { text: string; part: string; btn: string } {
  if (k === "hero" && id === "product-spotlight") return { text: "This design needs at least 2 products with photos.", part: "products", btn: "Add products" };
  if (k === "hero") return { text: "This design needs a banner photo.", part: "photos", btn: "Add a photo" };
  if (id === "tiers") return { text: "This design needs at least 2 products or plans.", part: "products", btn: "Add products" };
  return { text: "This design needs products with photos.", part: "products", btn: "Add product photos" };
}
const TB = "grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-border bg-surface text-ink shadow-sm transition hover:-translate-y-px hover:shadow disabled:opacity-35 disabled:shadow-none";
const TBW = "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-[12px] font-semibold text-ink shadow-sm transition hover:-translate-y-px hover:shadow disabled:opacity-35 disabled:shadow-none";
const IB = "grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface2 hover:text-ink disabled:opacity-30";
/** A list in the editor: every row its own raised card (owner, 24 Nov 2026: "sab cheez page par ubhri hui dikhni chahiye"). */
const BOX = "space-y-2";
const ROW = "flex items-center gap-3 rounded-xl border border-border bg-surface px-3 py-2.5 shadow-[0_1px_2px_rgba(16,24,40,0.06),0_6px_16px_-8px_rgba(16,24,40,0.16)] transition hover:-translate-y-px hover:border-brand/40 hover:shadow-[0_2px_4px_rgba(16,24,40,0.08),0_12px_24px_-10px_rgba(16,24,40,0.22)]";
const TAB_GROUP: Record<string, Group> = {
  look: "design", header: "design", hero: "content", home: "content", text: "content", products: "content", gallery: "content", about: "content", details: "content", reviews: "content",
  photos: "content", you: "contact", where: "contact", links: "contact", buttons: "contact", trade: "contact",
  offer: "settings", website: "settings", pages: "settings", seo: "settings", domain: "settings",
};
/** Tabs whose own screen is shown inside this one (a frame): it saves by itself and tells this page (components/poster/embed-mode.tsx). */
const DONE = "/poster/embed-done";
const EMBED: Partial<Record<Tab, (cardId: string) => string>> = {
  text: (id) => `/poster/d/editor?id=${encodeURIComponent(id)}&only=pages&back=${DONE}`,
  buttons: (id) => `/poster/d/editor?id=${encodeURIComponent(id)}&focus=links&back=${DONE}`,
  products: () => `/poster/products?back=${DONE}`,
  about: () => `/poster/onboard?step=about&back=${DONE}`,
  details: () => `/poster/onboard?step=details&back=${DONE}`,
  reviews: () => `/poster/testimonials?back=${DONE}`,
  you: () => `/poster/onboard?step=you&back=${DONE}`,
  where: () => `/poster/onboard?step=where&back=${DONE}`,
  links: () => `/poster/onboard?step=extras&part=links&back=${DONE}`,
  seo: (id) => `/poster/site/seo?card=${encodeURIComponent(id)}&back=${DONE}`,
  trade: () => `/poster/onboard?step=trade&back=${DONE}`,
};

const field = "mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-sm outline-none focus:border-brand";
/** One part of a Premium home page as the website draws it: a section of the Home list (`ws`, lib/home-rows.ts — the same in every design
 *  that keeps Home in one list), or on any other website a design section (`sec`), one of the Home page's own sections (`blk`), or both. */
type HomeRow = { id: string; sec: SectionKey | null; blk?: string; ws?: HomeKeyRow["key"]; name: string; /** What the row is, for its icon. */ ic?: string; /** What kind of section it is, and how many items ("Photos · 9"). */ kind?: string };
/** Where the window stands: the top, or a section by its name in the Home list (`wsec`), its block, or its part. */
type Spot = { top?: boolean; sec?: string; blk?: string; wsec?: string };
type Sync = { text: string; page?: string; alt?: string[]; sec?: string; blk?: string; /** a section of the Home list by its own name (data-wsec) */ wsec?: string };
/** A section's kind in plain words, for the line under its name. */
const KIND_NAME: Record<string, string> = {
  about: "About", highlights: "Key points", services: "Services", product: "Products", gallery: "Photos", image: "Photo", carousel: "Photos",
  video: "Video", testimonials: "Reviews", faq: "Questions", hours: "Timings", location: "Address", contact: "Contact form", form: "Form",
  cta: "Button", story: "Story", table: "Price list", showcase: "Showcase", compare: "Comparison", offer: "Offer", appointment: "Booking", pdf: "PDF",
};
const ROW_ICON: Record<string, typeof Palette> = {
  hero: ImageIcon, masthead: Type, trust: ListOrdered, about: BookUser, highlights: ListChecks, services: ListChecks, product: Package, table: Package,
  gallery: Camera, image: Camera, carousel: Camera, video: Camera, testimonials: Star, faq: FileText, hours: Clock, location: Clock,
  contact: Phone, form: Phone, appointment: Clock, cta: MousePointerClick, offer: Megaphone, story: BookUser, showcase: LayoutGrid, footer: LayoutTemplate,
};
function kindLine(b: CardBlock): string {
  const n = "items" in b && Array.isArray(b.items) ? b.items.length : "images" in b && Array.isArray(b.images) ? b.images.length : 0;
  return `${KIND_NAME[b.kind] ?? b.kind}${n > 1 ? ` · ${n}` : ""}`;
}
const rowFocus = (r: HomeRow): Spot => (r.sec === "hero" ? { top: true } : r.ws ? { wsec: r.ws } : r.blk ? { blk: r.blk, ...(r.sec ? { sec: r.sec } : {}) } : { sec: r.sec ?? "" });
/** The home page's sections put in the order of `ids`; a section the list does not name keeps its place. */
function orderHome(pages: Card["pages"], slug: string, ids: string[]): Card["pages"] {
  const pos = new Map(ids.map((id, n) => [id, n]));
  return pages.map((p) => {
    if (p.slug !== slug) return p;
    const named = p.blocks.filter((b) => pos.has(b.id)).sort((x, y) => pos.get(x.id)! - pos.get(y.id)!);
    let n = 0;
    return { ...p, blocks: p.blocks.map((b) => (pos.has(b.id) ? named[n++] : b)) };
  });
}
const chip = (on: boolean) => `rounded-full border px-3 py-1.5 text-sm font-medium transition ${on ? "border-brand bg-brand-soft text-brand-ink" : "border-border bg-surface text-ink hover:bg-surface2"}`;

// eslint-disable-next-line @next/next/no-img-element
const Thumb = ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} className="h-full w-full object-contain" />;

/** A palette as a small gradient disc. */
/** The colours a design came in, as a swatch: a whole-page design's three, else its palette in the twelve of this work. */
const ownSwatch = (whole: [string, string, string] | null, pal: { key?: string; color?: string } | null, brand?: string): SitePalette => {
  const p = SITE_PALETTES.find((x) => x.key === pal?.key && x.key !== "brand") ?? brandPalette(pal?.color ?? brand ?? "#0e9e90");
  return whole ? { ...p, deep: whole[0], mid: whole[1], glow: whole[2], ink: "#ffffff" } : p;
};
function Swatch({ p, on, onClick, label }: { p: SitePalette; on: boolean; onClick: () => void; label: string }) {
  return (
    <button type="button" onClick={onClick} title={label} className="flex shrink-0 flex-col items-center gap-1 pt-1">
      <span className={`grid h-10 w-10 place-items-center rounded-full ring-2 ring-offset-2 ring-offset-[var(--surface)] ${on ? "ring-brand" : "ring-transparent"}`} style={{ background: `linear-gradient(135deg, ${p.deep} 0%, ${p.mid} 55%, ${p.glow} 100%)` }}>
        {on && <Check className="h-5 w-5" style={{ color: p.ink }} />}
      </span>
      <span className="text-[10px] text-muted">{label}</span>
    </button>
  );
}


export default function WebsiteEditPage() {
  const router = useRouter();
  const { lang } = useT(); const hi = lang !== "en"; const isStaff = useIsStaff();
  const [s, setS] = useState<Status | null>(null);
  const [card, setCard] = useState<Card | null>(null);
  const [tab, setTab] = useState<Tab>("look");
  const [group, setGroup] = useState<Group>("design");
  /** The list of parts (false) or one part open (true). */
  const [open, setOpen] = useState(false);
  /** Text & pages opened from a ✏️ on one section: the editor starts right at it. */
  const [atBlock, setAtBlock] = useState("");
  /** "All pages & text" opened for ONE page (Header → a page's "Change its text and photos"): its slug; "" = every page. */
  const [textPage, setTextPage] = useState("");
  /** A section picked from the "+" list in the window: the kind to add and the section it goes after (the pages editor adds it once, by `n`). */
  const [addReq, setAddReq] = useState<{ kind: string; after: string; n: number } | null>(null);
  /** The section the "+" in the window was under, also when "More…" was picked (no kind): a drafted section added now stands after it. "" = the page's end. */
  const [addAfter, setAddAfter] = useState("");
  /** The section the owner has scrolled to inside Text & pages: the window follows it (and opens its page). */
  const [sync, setSync] = useState<Sync | null>(null);
  /** The sections of the Home list the window really draws now (preview/site/view.tsx "preview-drawn"); null = not told yet. */
  const [drawnKeys, setDrawnKeys] = useState<ReadonlySet<string> | null>(null);
  // Opened from the Card editor's switch with a part open (?part=): that part opens here too.
  const partDone = useRef(false);
  useEffect(() => {
    if (!card || partDone.current) return;
    partDone.current = true; rememberEdit("site");
    const p = partParam();
    if (p && TAB_GROUP[p]) { setGroup(TAB_GROUP[p]); setTab(p as Tab); setOpen(true); }
  }, [card]);
  /** A screen in a tab (Products, Timings …) showing its unsaved change: the window shows that copy until it is saved. */
  const [embedView, setEmbedView] = useState<{ card: Card; page?: string; focus?: { top?: boolean; text?: string } } | null>(null);
  const [savedTab, setSavedTab] = useState("");
  /** The full editor in "Text & pages" has unsaved changes: this page's Save bar saves them (saveTick tells it). */
  const [embedDirty, setEmbedDirty] = useState(false);
  /** The website as it was before the last Save ("Undo"): stays until the next Save or leaving; the last saved one is kept to know it. */
  const [undo, setUndo] = useState<Card | null>(null);
  const lastSaved = useRef<Card | null>(null);
  const [saveTick, setSaveTick] = useState(0);
  /** An earlier version brought back: the part's own screen is opened afresh, else it still held the later words. */
  const [embedN, setEmbedN] = useState(0);
  /** This page's own changes wait for the editor's Save (it writes the whole card): they go right after it, on top. */
  const ownAfter = useRef(false);
  /** Which parts of the website this page changed and has not saved: kept when a tab's own Save brings the card back fresh. */
  const touched = useRef(new Set<string>());
  /** Words typed on the page itself that live in the card's own sections (About, a question, a list, a service's name…): sent with
   *  Save, where the server writes each into its field. The banner's and a drafted section's words go with their own part of the save. */
  const typed = useRef<TypedWords[]>([]);
  /** Photos changed by a tap on the page: the same, for the ones that live in the card's own sections (the About's, one of the gallery).
   *  Until 28 Dec 2026 they were shown in the window and never sent: after Save the website had the old photo again. */
  const tapped = useRef<TappedPhoto[]>([]);
  const { plan, loading: planLoading } = usePlan();
  const siteYear = usePlanStatus()?.site;
  const paid = planLoading || plan !== "free" || (!!siteYear && siteYear.state !== "ended");
  const [busy, setBusy] = useState("");
  // ONE message at a time, tagged with the control it belongs to and shown right under that control (never a line at the top of the
  // page): "save" = in the Save bar, "ref" = under Copy look, "hero" / "logo" = under that picture row, "ai" = under the AI-photo button.
  const [note, setNote] = useState<{ k: "save" | "ref" | "hero" | "logo" | "ai" | "phone"; text: string; bad: boolean } | null>(null);
  const say = (k: "save" | "ref" | "hero" | "logo" | "ai" | "phone", text: string, bad = true) => setNote({ k, text, bad });
  const line = (k: "save" | "ref" | "hero" | "logo" | "ai" | "phone", cls = "") => note?.k === k ? <p role={note.bad ? "alert" : "status"} className={`rounded-lg border px-3 py-2 text-xs font-semibold ${note.bad ? "border-danger/40 bg-danger/10 text-danger" : "border-good/40 bg-good/10 text-good"} ${cls}`}>{note.text}</p> : null;
  const [err, setErr] = useState("");
  const [dirty, setDirty] = useState(false);
  // A change taken back by hand (Large → Medium again, a word typed and deleted) leaves the card as it was saved: Save goes dark
  // again instead of staying lit for nothing (editor test, 20 Dec 2026). Compared a moment after the last change.
  useEffect(() => {
    if (!dirty || !card || !lastSaved.current) return;
    const t = setTimeout(() => { if (lastSaved.current && JSON.stringify(card) === JSON.stringify(lastSaved.current)) { setDirty(false); touched.current.clear(); typed.current = []; tapped.current = []; } }, 400);
    return () => clearTimeout(t);
  }, [card, dirty]);
  /** ↶ ↷ on the bar: each change on this screen is a step; loading or a Save starts afresh. */
  const [histReset, setHistReset] = useState(0);
  // Undo / Redo cover the website settings and the order of the Home page's sections (moved from the Sections tab).
  const histSnap = card ? snapOf(card) : null;
  const history = useEditHistory(histSnap, (v) => {
    const o = JSON.parse(v) as { site: Card["site"]; orders: Record<string, string[]>; heads?: Record<string, { label: string; head: CardPage["head"] | null }> };
    touched.current.add("homeBlocks");
    for (const sl of Object.keys(o.orders ?? {})) touched.current.add(`order:${sl}`);
    // The tops of the pages (Page heading) step back too: the name, the photo, the line and the shape as they were.
    const heads = o.heads ?? {};
    setCard((cur) => {
      if (!cur) return cur;
      const pages = Object.entries(o.orders ?? {}).reduce((pg, [sl, ids]) => orderHome(pg, sl, ids), cur.pages).map((p) => {
        const h = heads[p.slug];
        if (!h || (h.label === p.label && JSON.stringify(h.head ?? null) === JSON.stringify(p.head ?? null))) return p;
        touched.current.add(`head:${p.slug}`);
        const { head: _was, ...bare } = p; void _was;
        return { ...bare, label: h.label, ...(h.head ? { head: h.head } : {}) };
      });
      return { ...cur, site: o.site ? { ...o.site, ...(cur.site?.photoKinds ? { photoKinds: cur.site.photoKinds } : {}) } : o.site, pages };
    });
    // Back to exactly what is saved → nothing to save (owner, 25 Nov 2026: Undo to the start still said "Unsaved changes").
    const saved = lastSaved.current;
    setDirty(!saved || v !== snapOf(saved) || typed.current.length > 0 || tapped.current.length > 0);   // (words typed on a heading are not in the snapshot: still not saved)
  }, `${card?.id ?? ""}-${histReset}`);
  // Phase 7: what the owner does with a look (kept / undone / replaced) teaches the kit — fire-and-forget (lib/use-look-events.ts).
  const lookUse = useLookEvents(s?.hasCard ? s.cardId : undefined, card?.site, dirty);
  const [refUrl, setRefUrl] = useState("");
  const [unlock, setUnlock] = useState(false);
  const access = useAiAccess();
  const frame = useRef<HTMLIFrameElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.3);
  // The window on top stays put while the options under it scroll (owner, 24 Oct 2026); a tap makes it big or small again.
  const [big, setBig] = useState(false);
  /** Phone only: the window folded away, so the editing has the whole screen (owner, 25 Nov 2026: only ~200px was left to edit in). */
  const [pvHide, setPvHide] = useState(false);
  // One screen of the website, not the whole page (a one-screen-tall hero grew with a page-tall frame; 24 Oct 2026): it scrolls inside.
  const [boxH, setBoxH] = useState(230);
  // Phone / computer view of the preview (master list #13): the same page in a 390 px wide window.
  const [phoneView, setPhoneView] = useState(false);
  const [boxW, setBoxW] = useState(0);
  const focusAsk = useRef<(Spot & { text?: string }) | null>(null);
  // One part of the home page, tapped in the window (or reached by "check my website"): its own sheet with everything that can be
  // changed about it — layout, words, photo — in one place (owner, 24 Nov 2026: "kuch chhupa na rahe"; master list #6, #11).
  const [sheet, setSheet] = useState<{ id: string } | null>(null);
  const [rtab, setRtab] = useState<RTab>(() => (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("open") === "booking" ? "settings" : "sections"));
  /** The first screen: six big names (false), or everything — the four tabs and their lists (true). Kept while this browser tab lives,
   *  so somebody who works in the lists is not sent back to the short screen each time. */
  const [more, setMoreRaw] = useState(() => { try { return typeof window !== "undefined" && (sessionStorage.getItem("ed-more") === "1" || new URLSearchParams(window.location.search).get("open") === "booking"); } catch { return false; } });
  const setMore = (on: boolean) => { setMoreRaw(on); try { sessionStorage.setItem("ed-more", on ? "1" : "0"); } catch { /* private window */ } };
  /** Colours & fonts, or Section designs: two rows of the Design tab, one screen each. */
  const [lookMode, setLookMode] = useState<"style" | "sections">("style");
  const [healthOpen, setHealthOpen] = useState(false);
  // The top bar's height: the preview sits right under it while the page scrolls.
  const topBar = useRef<HTMLDivElement>(null);
  const [barH, setBarH] = useState(56);
  /** Where the window stays while a sheet is open (that part of the home page). */
  const sheetFocus = useRef<Spot | null>(null);
  /** A part opened from a section's sheet keeps the window on that section (sheetOpen): the screen inside reports where IT is scrolled
   *  while it opens (the page's first parts, then the block), and the window used to follow — up to the top, then to two other sections
   *  (final test, 25 Nov 2026). While pinned, only a different section the owner scrolls to himself, after the screen has settled, moves it. */
  const pin = useRef<{ sync: Sync; at: number } | null>(null);
  /** The Home page as ONE list — the same rows and the same buttons in every design that keeps it so (lib/home-rows.ts): the whole-page
   *  designs, and any design on a website that came complete from its trade's template. Empty = Home draws its own blocks one by one. */
  const keyRows = useMemo(() => (card ? homeKeyRows(card, hi) : []), [card, hi]);
  /** The step the products panel opens at ("buttons" after a tap on a product's button; "" = its list of steps). */
  const [catAt, setCatAt] = useState("");
  /** What a message from the window (a tap, a scroll) is answered with: the newest state, not the one of the day the listener was made. */
  const tapState = useRef<{ card: Card | null; embedDirty: boolean; hi: boolean; keyRows: HomeKeyRow[] }>({ card, embedDirty, hi, keyRows });
  useEffect(() => { tapState.current = { card, embedDirty, hi, keyRows }; });
  /** The screen inside has sent this website's own card (onLive below): until then its "not saved" is its blank start, not a change. */
  const embedReal = useRef(false);
  const onEmbedSync = useCallback((at: { text: string; page?: string; alt?: string[]; blk?: string }) => {
    const p = pin.current;
    if (p && (Date.now() - p.at < 4000 || !at.blk || at.blk === p.sync.blk)) { setSync(p.sync); return; }
    // On Home a block is shown inside a section of the design's own (the About's text in "About", a list in the products…): that section.
    const c = tapState.current.card, ws = c && at.blk && (!at.page || at.page === homeSlugOf(c)) ? keyOfBlock(c, at.blk) : "";
    pin.current = null; setSync(ws ? { ...at, wsec: ws } : at);
  }, []);
  const homeRowsRef = useRef<HomeRow[]>([]);
  /** Show this part in the window: the top of the website, or the section / line with this text. */
  const focus = (f: { top?: boolean; text?: string }) => { focusAsk.current = f; };

  const load = useCallback(async (id?: string) => {
    setErr("");
    try {
      let r = await api<Status & { error?: string }>(`/api/site/status?full=1${id ? `&card=${id}` : ""}`);
      if (!r.ok) { setErr(r.data?.error || "No internet — tap to try again"); return; }
      // A Shubhora partner's website is written into his card exactly as it shows (api/site/bake), once: then every section is his to
      // edit, like anyone's. The website does not change.
      if (r.data.hasCard && r.data.card && isShubhoraSellerCard(r.data.card) && !sellerBaked(r.data.card)) {
        const cid = (r.data as { cardId?: string }).cardId;
        const b = await api<{ ok?: boolean; baked?: boolean }>("/api/site/bake", { method: "POST", json: cid ? { card_id: cid } : {} }).catch(() => null);
        if (b?.ok && b.data.baked) {
          const r2 = await api<Status & { error?: string }>(`/api/site/status?full=1${id ? `&card=${id}` : ""}`);
          if (r2.ok) r = r2;
        }
      }
      setS(r.data);
      if (r.data.hasCard && r.data.card) { setCard(r.data.card); lastSaved.current = r.data.card; setDirty(false); touched.current.clear(); typed.current = []; tapped.current = []; setHistReset((n) => n + 1); }
      // The banner photos are looked at once each (round 3: a printed poster / flyer is kept out of the banner and named in the health
      // line). Only the answers come back into this copy — nothing the owner is editing changes, and no Save is needed.
      const c0 = r.data.hasCard ? r.data.card : null;
      if (c0 && bannerPhotos(c0).some((u) => !c0.site?.photoKinds?.[u])) {
        const cid = (r.data as { cardId?: string }).cardId;
        void api<{ kinds?: Record<string, "photo" | "poster" | "cutout"> }>("/api/site/photo-check", { method: "POST", json: cid ? { cardId: cid } : {} }).then((p) => {
          const kinds = p?.ok ? p.data.kinds : undefined;
          if (!kinds || !Object.keys(kinds).length) return;
          const withKinds = (c: Card | null) => (c ? { ...c, site: { ...(c.site ?? { enabled: true }), photoKinds: kinds } } : c);
          setCard((c) => withKinds(c));
          if (lastSaved.current) lastSaved.current = withKinds(lastSaved.current);
        }).catch(() => undefined);
      }
    } catch { setErr("No internet — tap to try again"); }
  }, []);
  // Replace, not push: Back from the login page must not land here again and bounce straight back to it.
  useEffect(() => { (async () => { if (!(await isLoggedIn())) { router.replace("/login?next=/poster/website/edit"); return; } load(); })(); }, [router, load]);
  // No card yet: the website may be being made right now (a paid order's build) — said so, not "Make your card first".
  const siteMaking = useSiteMaking(!!s && !s.hasCard, () => window.location.reload());

  // The live preview: the working copy goes to localStorage, the iframe (the real website renderer) re-reads it.
  // What the window shows: this page's working copy, or a tab screen's unsaved copy with this page's own unsaved changes on it.
  /** The last place asked of the window: asked again when the window loads afresh (another page of the website). */
  const lastFocus = useRef<Record<string, unknown> | null>(null);
  const syncRef = useRef(sync);
  useEffect(() => { syncRef.current = sync; });
  /** The page of the website the window shows while the list is open ("" = Home): the "Pages" chips set it (master list #8). */
  const [viewPage, setViewPage] = useState("");
  const viewPageRef = useRef("");
  useEffect(() => { viewPageRef.current = viewPage; });
  const shownRef = useRef("");
  const previewPage = sync && open ? (sync.page && sync.page !== "home" ? sync.page : "") : embedView?.page ?? (open ? "" : viewPage);
  useEffect(() => { shownRef.current = previewPage; });
  useEffect(() => {
    // (The Products / Services panel keeps the Products screen open inside it: that screen's copy of the card is shown only while it
    // holds typing not saved — else the heading, label and design changed in the panel's other steps never reached the window.)
    const shown = embedView && card && !(tab === "products" && !embedDirty) ? keepTouched(embedView.card, card, touched.current) : card;
    if (!shown) return;
    try { localStorage.setItem(PREVIEW_KEY, JSON.stringify(shown)); } catch { /* full or private */ }
    try { frame.current?.contentWindow?.postMessage(`preview:${PREVIEW_KEY}`, window.location.origin); } catch { /* ignore */ }
    // A part's screen that only says "the top" (most do) leaves the window on the section that part changes.
    const ef = open ? { ...(sync ? (sync.text || sync.alt?.length || sync.sec || sync.blk || sync.wsec ? { text: sync.text, alt: sync.alt, sec: sync.sec, blk: sync.blk, wsec: sync.wsec, quiet: true } : { top: true }) : embedView?.focus && !embedView.focus.top ? embedView.focus : {}), part: tab } : embedView?.focus ?? null;
    const f = focusAsk.current ?? ef ?? null; focusAsk.current = null;
    if (f) { lastFocus.current = f; try { frame.current?.contentWindow?.postMessage({ type: "preview-focus", key: PREVIEW_KEY, ...f }, window.location.origin); } catch { /* ignore */ } }
  }, [card, embedView, open, tab, sync, embedDirty]);

  // A part opened: the window goes to the section it changes (back to the top on the list).
  useEffect(() => {
    // With the place the part's content sits at (partPlace → sync): the part's name alone sent the window to whatever heading matched a word.
    const t = setTimeout(() => { const sy = syncRef.current; try { frame.current?.contentWindow?.postMessage({ type: "preview-focus", key: PREVIEW_KEY, ...(open ? (sy ? (sy.text || sy.alt?.length || sy.sec || sy.blk || sy.wsec ? { text: sy.text, alt: sy.alt, sec: sy.sec, blk: sy.blk, wsec: sy.wsec, part: tab } : { top: true }) : { part: tab }) : sheetFocus.current ?? { top: true }) }, window.location.origin); } catch { /* ignore */ } }, 350);
    return () => clearTimeout(t);
  }, [open, tab]);

  /** The card again from the server (a tab's own Save changed it), with this page's unsaved changes kept on top. */
  const refresh = useCallback(async () => {
    if (!s?.hasCard) return;
    try {
      const r = await api<Status & { error?: string }>(`/api/site/status?full=1&card=${encodeURIComponent(s.cardId)}`);
      if (!r.ok || !r.data.hasCard || !r.data.card) return;
      setS(r.data);
      const fresh = r.data.card;
      // What the server answers is what is saved. With nothing of this page's own waiting, ↶ starts afresh too: it used to light up after
      // a tab's Save and take back nothing (final test, 27 Dec 2026).
      lastSaved.current = fresh;
      if (!touched.current.size && !typed.current.length && !tapped.current.length) setHistReset((n) => n + 1);
      setCard((cur) => (cur ? withTyped(keepTouched(fresh, cur, touched.current), typed.current, tapped.current) : fresh));
    } catch { /* offline: the window keeps what it shows */ }
  }, [s]);
  useEffect(() => {
    const el = box.current;
    const fit = () => { if (!el) return; if (el.clientWidth) { setScale(Math.min(1, el.clientWidth / 1280)); setBoxW(el.clientWidth); } if (el.clientHeight) setBoxH(el.clientHeight); };
    fit();
    const ro = el && "ResizeObserver" in window ? new ResizeObserver(fit) : null;
    if (el) ro?.observe(el);
    window.addEventListener("resize", fit); return () => { ro?.disconnect(); window.removeEventListener("resize", fit); };
  }, [s]);
  const pvW = phoneView ? 390 : 1280;
  const pvScale = phoneView ? Math.min(1, (boxW || 390) / 390) : scale;
  const frameH = Math.round(boxH / pvScale);

  // Closing the tab or reloading with a change not saved: the browser asks first (owner, 26 Oct 2026: "bina save kiye kaam na khoye").
  useEffect(() => {
    if (!dirty && !embedDirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, embedDirty]);
  // A ✏️ tapped in the preview opens that part (owner, 25 Oct 2026: "preview par tap karke edit").

  useEffect(() => {
    const on = (e: MessageEvent) => {
      const d = e.data as { type?: string; key?: string; target?: { kind: string; blockId?: string; text?: string; sec?: string; wsec?: string; slot?: string } } | null;
      const now = tapState.current;
      if (e.origin !== window.location.origin || d?.type !== "preview-edit" || d.key !== PREVIEW_KEY || !d.target || !now.card) return;
      const t = d.target, c = now.card;
      // The page the window shows now ("" = Home). With a part open that is the page of that part's words, whatever page the list is on.
      const inner = shownRef.current && shownRef.current !== homeSlugOf(c) && c.pages.some((q) => q.slug === shownRef.current) ? shownRef.current : "";
      // A section of the Home list, by its own name (lib/home-rows.ts): the same in every design that keeps Home in one list.
      const key = !inner && t.wsec ? now.keyRows.find((r) => r.key === t.wsec)?.key : undefined;
      // Words not typed on the page itself (a price, a phone number, a review, a button) name the form that holds them.
      const slot = t.kind === "slot" ? slotPart(t.slot ?? "") : "";
      const p: { key: string; blockId?: string } = t.kind === "header" ? { key: "header" }
        : slot ? { key: slot, ...(slot === "text" ? { blockId: t.blockId ?? (key ? formOf(c, key).blockId : undefined) } : {}) }
        : key ? formOf(c, key).tab === "text" ? { key: "text", blockId: formOf(c, key).blockId } : { key: formOf(c, key).tab }
        : partFor(c, t, true);
      const part = p.key as Tab;
      if (now.embedDirty && !window.confirm(now.hi ? "बदलाव save नहीं हुआ। छोड़ दें?" : "Your change is not saved. Leave it?")) return;
      const openForm = (tab: Tab, sy: Sync | null) => {
        setCatAt(tab === "products" && /^item\.\d+\.button$/.test(t.slot ?? "") ? "buttons" : "");
        setEmbedDirty(false); setEmbedView(null); setSheet(null); setAtBlock(tab === "text" ? p.blockId ?? "" : ""); setTextPage(tab === "text" && !p.blockId && inner ? inner : "");
        setGroup(TAB_GROUP[tab] ?? "content"); setTab(tab); setOpen(true); window.scrollTo({ top: 0 });
        // The window stays on the section that was tapped (owner, 14 Dec 2026: "edit dabane par site bottom me chali jaati hai").
        if (sy) { pin.current = { sync: sy, at: Date.now() }; setSync(sy); }
      };
      const where: Sync = { text: "", page: inner || "home", ...(key ? { wsec: key } : {}), ...(p.blockId || t.blockId ? { blk: p.blockId ?? t.blockId } : {}), ...(t.sec ? { sec: t.sec } : {}) };
      // The top of a page: the Banner panel on the page the WINDOW shows (Home's banner, or that page's own), both kept in step.
      const ns = c.site as ({ advancedOn?: boolean; advanced?: { seed?: unknown } } | undefined);
      const wears = ns?.advancedOn !== false && !!ns?.advanced;
      const pagesOk = wears && !(wholeSections(ns!.advanced!.seed as Parameters<typeof wholeSections>[0]) && !designKey(ns!.advanced!.seed));
      if (part === "hero" && (pagesOk || (wears && !inner))) {
        pin.current = null; setSync({ text: "", page: inner || "home" }); focusAsk.current = { top: true }; setEmbedDirty(false); setEmbedView(null); setSheet(null); setAtBlock(""); setGroup("content"); setTab("hero"); setOpen(true); setViewPage(inner); window.scrollTo({ top: 0 });
        return;
      }
      if (slot) { openForm(part, part === "header" ? { text: "", page: inner || "home" } : where); return; }
      // The products / services section: its own panel (design, items, services, buttons in one place), the window staying on it. Every
      // other section: its sheet (words, photo, design, place) instead of going straight into one screen.
      const rows = homeRowsRef.current;
      if (key) {
        if (isMainList(key) || part === "products" && now.keyRows.find((r) => r.key === key)?.blockId) { openForm("products", where); return; }
        setEmbedDirty(false); setEmbedView(null); setOpen(false); pin.current = null;
        sheetFocus.current = { wsec: key }; setViewPage(""); setSheet({ id: `sec:${key}` }); window.scrollTo({ top: 0 });
        return;
      }
      // (only on the Home page: another page's "About" is not the Home page's part)
      const sec = t.sec ?? "";
      const row = inner || part === "header" ? undefined : (t.blockId ? rows.find((r) => r.blk === t.blockId) : undefined) ?? (sec ? rows.find((r) => r.sec === sec && !r.blk) ?? rows.find((r) => r.sec === sec) : undefined);
      if (row && row.id !== "hero") {
        if (part === "products" || (row.sec === "services" && !row.blk)) { openForm("products", where); return; }
        setEmbedDirty(false); setEmbedView(null); setOpen(false); pin.current = null;
        sheetFocus.current = rowFocus(row); setSheet({ id: row.id });
        window.scrollTo({ top: 0 });
        return;
      }
      openForm(part, null);
    };
    window.addEventListener("message", on);
    return () => window.removeEventListener("message", on);
  }, []);
  const site = card?.site ?? { enabled: true };
  const style: SiteStyle = site.style ?? {};
  const set = (patch: Partial<Card["site"] & object>) => { if (!card) return; Object.keys(patch).forEach((k) => touched.current.add(k)); setNote((n) => (n?.k === "save" ? null : n)); setCard({ ...card, site: { ...(card.site ?? { enabled: true }), ...patch } }); setDirty(true); };
  const setStyle = (patch: Partial<SiteStyle>) => { focus({ top: true }); set({ style: { ...style, ...patch } }); };
  // A picture chosen for the top of the website is the website's own banner (site.bannerUrl): the preview shows it at once, the card's cover stays.
  /** "Keep in view" on a banner (i = which sliding banner; -1 = the one banner): the owner's pick, or back to automatic (read again on Save). */
  const keepBanner = (i: number, f: string) => {
    const h = site.hero ?? { headline: "", sub: "" };
    if (i >= 0) { setHero({ slides: (h.slides ?? []).map((x, j) => (j !== i ? x : f ? { ...x, focus: f, focusOwn: true } : { ...x, focus: undefined, focusOwn: undefined })) }); return; }
    touched.current.add("heroFocus");
    setHero(f ? { focus: f, focusOwn: true } : { focusOwn: false });
  };
  // With sliding banners on (site.hero.slides with words), the website draws each banner's own words and never hero.headline / sub: the
  // "Big line" boxes changed nothing on the page (found 9 Dec 2026 on the demo shop). They now write the FIRST banner's words, and
  // hero.headline / sub with them (the page title, the card and a design without slides still read those).
  const slides0 = site.hero?.slides ?? [];
  const slideOn = slides0.length > 0 && slides0.some((sl) => sl && sl.headline);
  const setTop = (patch: { headline?: string; sub?: string }) => slideOn ? setHero({ ...patch, slides: slides0.map((sl, k) => (k === 0 ? { ...sl, ...patch } : sl)) }) : setHero(patch);
  const setHero = (patch: Partial<Hero>) => { focus({ top: true }); set({ hero: { headline: "", sub: "", ...(site.hero ?? {}), ...patch }, ...(typeof patch.imageUrl === "string" ? { bannerUrl: patch.imageUrl || undefined } : {}) }); };
  const setHome = (patch: Partial<NonNullable<Card["site"]>["home"] & object>) => set({ home: { ...(site.home ?? {}), ...patch } });
  /** The home banner's settings (Banner panel, lib/site-banner.ts): undefined = nothing stored, the design's own banner. */
  const setBanner = (b: NonNullable<Card["site"]>["banner"]) => { focus({ top: true }); set({ banner: b }); };

  const visiblePages = useMemo(() => card ? card.pages.filter((p) => !(card.site?.hidden ?? []).includes(p.slug) && (p.slug === "home" || p.blocks.some((b) => !isEmptyBlock(b)))) : [], [card]);
  const sections = useMemo(() => card ? homeSections(card, visiblePages, { all: true }) : [], [card, visiblePages]);
  const hiddenSections = new Set(site.home?.hidden ?? []);
  const autoFacts = useMemo(() => card ? trustFacts({ ...card, site: { ...(card.site ?? { enabled: true }), home: { ...(card.site?.home ?? {}), stats: undefined } } }) : [], [card]);
  const stats = site.home?.stats ?? autoFacts;
  const brand = brandPalette(style.color || card?.themeColor || "#0e9e90");
  // A Premium design carries its own colours (site.advanced.palette): the colour row changes THOSE when it is the design on show
  // (owner, 23 Oct 2026: tapping a colour did nothing on a Premium site), and the basic site's colour along with it.
  const adv = (site as { advancedOn?: boolean }).advancedOn !== false && site.advanced ? site.advanced as { palette?: { key?: string; color?: string } } & Record<string, unknown> : null;
  // The whole-page designs (bridal store1.tsx, the Showroom showroom.tsx, the Kitchen food.tsx) draw their own home page.
  const storeDesign = !!adv && !!wholeSections(adv.seed);
  /** The Showroom: a whole-page design with its own header / banner / models looks (lib/site-advanced.ts SHOWROOM_PARTS). */
  const showroomDesign = !!adv && typeof adv.seed === "string" && /\|fix:[a-z]+-showroom\b/.test(adv.seed);
  /** Every whole-page design with looks of its own (lib/design-parts.ts: the Showroom, the Kitchen, the Practice, the Campus, the Desk,
   *  the Address, the Profile): its parts and their look ids, its words for them. Null for a library design and the bridal store. */
  const lookDesign = adv ? designKey(adv.seed) : null;
  const lookParts: Record<string, readonly string[]> = lookDesign ? DESIGN_PARTS[lookDesign] : {};
  const partsDesign = !!lookDesign;
  /** What draws the home banner: a Premium design made of sections, a whole-page design, or the simple website (lib/site-banner.ts bannerCan). */
  /** The two bridal stores: their inner pages are their own (site-adv/store2.tsx, store3.tsx), with no page top to set. */
  const bridal = storeDesign && !partsDesign;
  /** The other pages have a banner of their own to edit (CardPage.head): every other Premium design draws it (page-parts.tsx Masthead). */
  const canPages = !!adv && !bridal;

  const bKind = !adv ? "basic" as const : storeDesign || partsDesign ? "whole" as const : "adv" as const;
  /** The banner as the website writes it with no banner setting stored: the small line and the two buttons the panel calls "automatic". */
  const bCan0 = bannerCan(bKind, String(adv?.hero ?? ""));
  const autoHero = useMemo(() => (card ? heroModel({ ...card, site: { ...(card.site ?? { enabled: true }), banner: undefined } }, hi ? "hi" : "en") : null), [card, hi]);
  /** What this design can draw of the banner settings; the phone photo only where a banner photo is really shown. */
  const bCan = { ...bCan0, phone: bCan0.phone && !!autoHero?.photo && !(String(adv?.hero ?? "") === "video-first" && !!autoHero?.clip) };
  /** The design a section shows now: the stored one, else what the website draws with nothing stored (drawnAs of its default, so
   *  never a retired id: the footer's first id "columns" is drawn as "mega"). One rule for the sheet, the pickers and the arrows. */
  const defOf = (k: SectionKey) => drawnAs(k, VARIANT_IDS[k]?.[0] ?? "");
  const curOf = (k: SectionKey): string => (k === "hero" ? String(adv?.hero ?? "") : (adv?.sections as Record<string, string> | undefined)?.[k] ?? defOf(k));
  /** A design the pickers offer: not retired, and no "video-first" on a site with no clip (it is drawn as editorial-marquee there). */
  const offered = (k: string, id: string) => !isRetired(k, id) && !(k === "hero" && id === "video-first" && !autoHero?.clip);
  // The Premium home page, top to bottom, as the website draws it (its design owns the order — the sections of "Text & pages" feed it but do
  // not order it; owner, 19 Nov 2026: "right side ka sequence screen jaisa nahi hai"). Only the sections that have something to show.
  // Where each design section is REALLY drawn — the first page that draws it, Home first, read with the renderer's own rule (flowParts:
  // a hidden section, an empty one, a gallery of more than nine photos or more than eight questions is NOT a design section). The list
  // of "Section designs" shows exactly these (owner, 25 Nov 2026: "aisa na ho ki section page par na ho tab bhi dikh raha ho, aur aisa
  // na ho ki section ho aur dikh hi na raha ho"): before this it listed every kind the card had words for, drawn or not.
  const drawnAt = useMemo(() => {
    const m = new Map<SectionKey, { slug: string; blk: string; wsec?: string; name: string; on: string[]; list: boolean }>();
    if (!adv || storeDesign || !card) return m;
    const lang = card.language === "hi" ? "hi" : "en";
    const dc = isShubhoraSellerCard(card) ? withoutFreeCard(card, true) : card;
    const c = buildContent(dc, lang);
    const hasContact = card.links.some((l) => l.type === "phone" || l.type === "whatsapp");
    const homeSl = homeSlugOf(dc), off = new Set(dc.site?.hidden ?? []);
    const live = dc.pages.filter((p) => !p.hidden && !off.has(p.slug));
    // Home kept in one list: its sections are the design's own, whatever blocks they are made from.
    for (const r of keyRows) if (!r.hidden && isHomeSection(r.key)) m.set(SECTION_OF_HOME[r.key], { slug: homeSl, blk: "", wsec: r.key, name: r.name, on: ["Home"], list: false });
    for (const p of [...(keyRows.length ? [] : live.filter((x) => x.slug === homeSl)), ...live.filter((x) => x.slug !== homeSl)]) {
      for (const part of flowParts(dc, p, c, lang, hasContact)) {
        if (!part.key) continue;
        // Every page that draws it is named under it ("On: Home · Photos"): one design, all its places. A product or service list on
        // a page of its own is drawn as that page's catalogue (flow.tsx), which takes only the broad look of the design (page-parts layoutFor).
        const label = p.slug === homeSl ? "Home" : (p.label || p.slug);
        const list = p.slug !== homeSl && (part.b.kind === "product" || (part.b.kind === "services" && part.key === "services"));
        const had = m.get(part.key);
        if (had) { if (!had.on.includes(label)) had.on.push(label); continue; }
        m.set(part.key, { slug: p.slug, blk: part.b.id, name: "title" in part.b ? (part.b.title ?? "").trim() : "", on: [label], list });
      }
    }
    return m;
  }, [adv, storeDesign, card, keyRows]);
  const advRows = useMemo(() => {
    if (!adv || storeDesign || !card) return [] as { key: SectionKey; name: string; fixed: boolean }[];
    const c = buildContent(card, card.language === "hi" ? "hi" : "en");
    const hasContact = card.links.some((l) => l.type === "phone" || l.type === "whatsapp");
    const blocks = card.pages.filter((p) => !p.hidden).flatMap((p) => p.blocks);
    const titleOf = (...kinds: string[]) => (blocks.find((b) => kinds.includes(b.kind) && (b.title ?? "").trim())?.title ?? "").trim();
    const names: Record<string, [string, string]> = {
      hero: ["Home banner", "Home banner"], trust: ["Key points strip", "खास बातों की पट्टी"],
      about: [titleOf("about") || "About", titleOf("about") || "हमारे बारे में"], services: [titleOf("services", "product") || "Services / products", titleOf("services", "product") || "Services / products"],
      gallery: [titleOf("gallery", "image", "carousel") || "Photos", titleOf("gallery", "image", "carousel") || "Photos"], proof: [titleOf("testimonials") || "Customer reviews", titleOf("testimonials") || "Customer reviews"],
      process: ["Step by step", "Step by step"], faq: [titleOf("faq") || "Questions", titleOf("faq") || "सवाल-जवाब"],
      visit: ["Visit us (address, map, timings)", "पता, map और समय"], cta: ["Contact strip", "Contact पट्टी (WhatsApp / Call)"], footer: ["Footer", "सबसे नीचे"],
    };
    const always = new Set<SectionKey>(["hero", "trust", "cta", "footer"]);
    if (keyRows.length) return [{ key: "hero" as SectionKey, name: names.hero[hi ? 1 : 0], fixed: true }, ...keyRows.flatMap((r) => (!r.hidden && isHomeSection(r.key) ? [{ key: SECTION_OF_HOME[r.key], name: r.name, fixed: false }] : [])), { key: "footer" as SectionKey, name: names.footer[hi ? 1 : 0], fixed: true }];
    return repairOrder(adv.order).filter((k) => (always.has(k) ? sectionHasContent(k, c, hasContact) : drawnAt.has(k)))
      .map((k) => ({ key: k, name: (!always.has(k) && k !== "visit" && k !== "process" && drawnAt.get(k)?.name) || (names[k] ?? [k, k])[hi ? 1 : 0], fixed: k === "hero" || k === "footer" }));
  }, [adv, storeDesign, card, hi, drawnAt, keyRows]);
  // "Build your own design" (owner, 24 Nov 2026): each part of the home page can wear any of its layouts, so the owner can take the
  // top of one design, the About of another, the footer of a third. The designs of the "choose" screen are read once, only to
  // say which design uses which layout ("Design 2").
  // The home page exactly as the website draws it (site-adv/index.tsx): the top, the key points, the Home page's own sections in the
  // owner's order, the contact strip, the bottom. The sheet and "check my website" walk these.
  const homeRows = useMemo(() => {
    if (!adv || !card) return [] as HomeRow[];
    const lang = card.language === "hi" ? "hi" : "en";
    // A Shubhora partner's home is drawn with the company's sections, headings and order (lib/shubhora-page.ts): the list shows that.
    const dc = isShubhoraSellerCard(card) ? withoutFreeCard(card, true) : card;
    const c = buildContent(dc, lang);
    const hasContact = card.links.some((l) => l.type === "phone" || l.type === "whatsapp");
    const nm = (k: SectionKey) => advRows.find((r) => r.key === k)?.name ?? k;
    // The page picked above the preview (owner, 24 Nov 2026: "section sirf home ka hai ya sabhi pages ka?" — every page's).
    const homeSl = homeSlugOf(dc);
    const slug = viewPage && dc.pages.some((p) => p.slug === viewPage) ? viewPage : homeSl;
    const onHome = slug === homeSl;
    const hp = dc.pages.find((p) => p.slug === slug);
    const top: HomeRow = { id: "hero", sec: "hero", ic: "hero", name: "Home banner", kind: hi ? "Heading और photos · हमेशा सबसे ऊपर" : "Heading and photos · always on top" };
    const foot: HomeRow = { id: "footer", sec: "footer", ic: "footer", name: hi ? "सबसे नीचे (footer)" : "Footer", kind: hi ? "पता और links · हमेशा सबसे नीचे" : "Address and links · always at the bottom" };
    if (onHome && keyRows.length) {
      const own = new Map(hp?.blocks.map((b) => [b.id, b]) ?? []);
      return [top, ...keyRows.filter((r) => !r.hidden).map((r): HomeRow => { const b = r.blockId ? own.get(r.blockId) : undefined; return { id: r.id, ws: r.key, sec: isHomeSection(r.key) && !storeDesign ? SECTION_OF_HOME[r.key] : null, ...(r.blockId ? { blk: r.blockId } : {}), name: r.name, ic: r.icon, ...(b ? { kind: kindLine(b) } : {}) }; }), foot];
    }
    if (bridal) return [];   // the bridal pair's own Collection / About / Contact pages: the plain list of what is written on them
    const rows: HomeRow[] = onHome
      ? [top]
      : [{ id: "masthead", sec: null, ic: "masthead", name: hi ? "Page की heading" : "Page heading", kind: hi ? "Page का नाम और photo · हमेशा सबसे ऊपर" : "Page name and photo · always on top" }];
    if (onHome && sectionHasContent("trust", c, hasContact)) rows.push({ id: "trust", sec: "trust", ic: "trust", name: nm("trust"), kind: hi ? "खास आँकड़े · जगह तय है" : "Key figures · fixed position" });
    // A section the website adds by itself (the plans copy, the Google check) is not one of the owner's: fixed, no Move or Hide.
    const stored = new Set((card.pages.find((p) => p.slug === slug)?.blocks ?? []).map((b) => b.id));
    // On Home every photo-gallery design draws its own heading ("A look inside", "Work we have done"…) and never the block's stored
    // title, so the list named it by words a visitor never sees ("Our range" — editor test, 20 Dec 2026): it says the owner's own
    // heading when one is set, else "Photo gallery".
    const galleryName = (card.site?.heads?.gallery?.title ?? "").trim() || (hi ? "फ़ोटो gallery" : "Photo gallery");
    if (hp) for (const p of flowParts(dc, hp, c, lang, hasContact)) rows.push({ id: p.b.id, sec: p.key, ic: p.b.kind, kind: kindLine(p.b), ...(stored.has(p.b.id) ? { blk: p.b.id } : {}), name: onHome && p.key === "gallery" ? galleryName : ("title" in p.b ? (p.b.title ?? "").trim() : "") || (p.b.kind === "story" && p.b.style === "stats" ? "Key figures" : "") || (p.b.kind === "cta" && (p.b.joinLabel ?? "").trim() ? `${hi ? "बटन" : "Button"}: ${p.b.joinLabel.trim()}` : "") || (p.key ? nm(p.key) : sectionLabel({ key: p.b.id, kind: "block", block: p.b } as Parameters<typeof sectionLabel>[0], card.language)) });
    if (sectionHasContent("cta", c, hasContact)) rows.push({ id: "cta", sec: "cta", ic: "cta", name: nm("cta"), kind: hi ? "WhatsApp और Call · जगह तय है" : "WhatsApp and Call · fixed position" });
    rows.push({ ...foot, name: onHome && !storeDesign ? nm("footer") : foot.name });
    return rows;
  }, [adv, storeDesign, bridal, card, advRows, hi, viewPage, keyRows]);
  /** The section whose sheet is open, while it is still on the page (hidden or taken away meanwhile: the list shows again). */
  const sheetOn = !!sheet && homeRows.some((r) => r.id === sheet.id);
  /** The page whose sections the list shows, and its name. */
  const curSlug = card ? (viewPage && card.pages.some((p) => p.slug === viewPage) ? viewPage : homeSlugOf(card)) : "home";
  const curName = card?.pages.find((p) => p.slug === curSlug)?.label || "Home";
  /** Where a section from "More sections" goes (owner, 16 Dec 2026: on the page where Add was pressed, at that place): this page, after
   *  the section the "+" was under while it is still on this page ("" = above the closing strip), and that section's name. */
  // Where a section added now stands, read in one memo (calls that take the card stay inside memos, so the React Compiler keeps them).
  const { kitAfter, kitAfterName, kitLive, kitRole, liveSlugs } = useMemo(() => {
    const page = card?.pages.find((p) => p.slug === curSlug);
    // (Home kept in one list: the "+" says which of its sections it hangs under, not a block)
    const listed = !!card && keyRows.length > 0 && curSlug === homeSlugOf(card);
    const after = !addAfter || !card ? "" : listed ? (addAfter === "hero" ? "hero" : keyNow(card, addAfter)) : page?.blocks.some((b) => b.id === addAfter) ? addAfter : "";
    // A page with nothing on it yet (or hidden) is not on the website: a section added there is drawn on home until it is.
    const slugs = new Set(card ? livePages(card).map((p) => p.slug) : []);
    return { kitAfter: after, kitAfterName: !after ? "" : (listed ? homeRows.find((r) => (after === "hero" ? r.id === "hero" : r.ws === after)) : homeRows.find((r) => r.blk === after))?.name ?? "", kitLive: slugs.has(curSlug), kitRole: card && page ? pageRole(card, page) : "home", liveSlugs: slugs };
  }, [card, curSlug, addAfter, homeRows, keyRows]);
  useEffect(() => { homeRowsRef.current = homeRows; }, [homeRows]);
  const haveCard = !!card;
  useEffect(() => {
    const el = topBar.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBarH(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, [haveCard]);
  /** The Home page's sections the owner hid: listed so each can be shown again. */
  const hiddenHome = useMemo(() => {
    if (!adv || !card) return [] as { id: string; name: string }[];
    const hid = new Set(card.site?.home?.hidden ?? []);
    const sl = viewPage && card.pages.some((p) => p.slug === viewPage) ? viewPage : homeSlugOf(card);
    if (sl === homeSlugOf(card) && keyRows.length) return keyRows.filter((r) => r.hidden).map((r) => ({ id: r.id, name: r.name }));
    if (bridal) return [];
    const hp = card.pages.find((p) => p.slug === sl);
    return (hp?.blocks ?? []).filter((b) => hid.has(b.id) && !isEmptyBlock(b)).map((b) => ({ id: b.id, name: ("title" in b ? (b.title ?? "").trim() : "") || sectionLabel({ key: b.id, kind: "block", block: b } as Parameters<typeof sectionLabel>[0], card.language) }));
  }, [adv, bridal, card, viewPage, keyRows]);
  /** What is written on Home and the design on show has no place for (a video, a form, a button of an older website): offered to be shown. */
  const homeLeft = useMemo(() => (adv && card && (!viewPage || viewPage === homeSlugOf(card)) ? leftOut(card).map((b) => ({ id: b.id, name: ownName(b, hi) })) : []), [adv, card, viewPage, hi]);
  /** The twelve designs of the owner's work: which layouts suit this business (the layout picker), and the colours each came in (the first
   *  swatch of the colour row). `whole`: it draws its sections itself and says nothing about layouts. */
  const [mixDesigns, setMixDesigns] = useState<{ seed: string; whole: boolean; palette?: { key?: string; color?: string }; hero?: string; sections?: Record<string, string> }[] | null>(null);
  const mixCardId = s?.hasCard ? s.cardId : undefined;
  useEffect(() => {
    if ((tab !== "look" && (!sheet || storeDesign)) || !adv || mixDesigns || !mixCardId) return;
    let live = true;
    void api<{ designs?: { group?: string; palette?: { key?: string; color?: string }; spec?: { seed?: string; hero?: string; sections?: Record<string, string> } }[] }>("/api/card/advanced", { method: "POST", json: { cardId: mixCardId, more: true } }).then((r) => {
      if (!live) return;
      // The twelve of the work, as the "choose a design" screen numbers them; `palette` = the colours a design came in.
      setMixDesigns((r.ok && Array.isArray(r.data.designs) ? r.data.designs : []).filter((d) => d.group !== "own")
        .map((d) => ({ seed: String(d.spec?.seed ?? ""), whole: !!wholeSections(d.spec?.seed), palette: d.palette, hero: d.spec?.hero, sections: d.spec?.sections ?? {} })));
    }).catch(() => { if (live) setMixDesigns([]); });
    return () => { live = false; };
  }, [tab, sheet, adv, storeDesign, mixDesigns, mixCardId]);
  // A layout tried in "build your own" is only shown in the window: it goes live when the owner presses Save (owner, 24 Nov 2026:
  // "save ka button laga do"), so trying ten layouts does not change the live website ten times. Everything else on this screen
  // still saves by itself.
  const [mixHeld, setMixHeld] = useState(false);

  /** The moon tapped in a design that has no dark page: why, in one line. */
  const [darkWhy, setDarkWhy] = useState(false);
  // A layout a part wore once (the saved one, or one tried) stays a choice when another is tried (owner, 24 Nov 2026: the first one
  // went grey after picking a second, and there was no way back to it).
  const [mixSeen, setMixSeen] = useState<Set<string>>(() => new Set());
  const [moreOpen, setMoreOpen] = useState<Record<string, boolean>>({});
  const [need, setNeed] = useState<{ k: string; id: string } | null>(null);
  const remember = (k: string, id: string) => { if (id) setMixSeen((s0) => (s0.has(`${k}:${id}`) ? s0 : new Set(s0).add(`${k}:${id}`))); };
  // After a Save: "your website is live" with its link, a QR and a WhatsApp share (master list #14).
  const [liveBox, setLiveBox] = useState(false);
  const [liveQr, setLiveQr] = useState("");
  const [liveCopied, setLiveCopied] = useState(false);
  const mixBox = useRef<HTMLDivElement>(null);
  const [mixJump, setMixJump] = useState(false);
  useEffect(() => { if (!mixJump || tab !== "look" || !open) return; const t = setTimeout(() => { mixBox.current?.scrollIntoView({ behavior: "smooth", block: "start" }); setMixJump(false); }, 500); return () => clearTimeout(t); }, [mixJump, tab, open]);
  const mixHold = useRef(false);
  const mixAllow = useMemo(() => (card ? allowedByFit(fitOf(card)) : () => true), [card]);
  const [advDrag, setAdvDrag] = useState("");
  const [advOver, setAdvOver] = useState("");
  /** Moves one Premium section to another's place; shown in the window at once and saved by itself a moment later. */
  function moveAdv(from: SectionKey, to: SectionKey) {
    if (!adv || from === to) return;
    const all: SectionKey[] = repairOrder(adv.order).filter((k) => k !== "hero" && k !== "footer");
    const i = all.indexOf(from), j = all.indexOf(to);
    if (i < 0 || j < 0) return;
    all.splice(i, 1); all.splice(j, 0, from);
    advOrderTouched.current = true;
    setAdv({ order: ["hero", ...all, "footer"] });
    focusAsk.current = { sec: from };   // the window follows the section that was moved
    setSync({ text: "", page: "home" });
  }
  /** A row tapped: the window above shows that part of the website (owner, 19 Nov 2026). */
  // The window may be on another page (About, Plans…): it comes back to Home first, then goes to the part.
  /** Show a section in the window, on the page where the website really draws it (drawnAt): the gallery on its own page, the address
   *  on Contact, the questions on FAQ. Asked for on Home, the window found nothing there and jumped to the top or did not move at all
   *  (owner, 25 Nov 2026: "Real screens par click karne se screen top me chali jaati hai… ye kaam nahi kar raha"). */
  const showAdv = (k: SectionKey) => {
    const at = drawnAt.get(k);
    const f: Spot = k === "hero" ? { top: true } : at?.wsec ? { wsec: at.wsec, sec: k } : at ? { blk: at.blk, sec: k } : { sec: k };
    const page = card && at && at.slug !== homeSlugOf(card) ? at.slug : "home";
    focusAsk.current = f; lastFocus.current = f; setSync({ text: "", page });
  };
  // The order of the home page is now the Home page's own sections (Text & pages → Home): this panel is not drawn any more.
  void showAdv;
  const advOrderPanel = advRows.length > 2 && (
    <section className="rounded-2xl border border-border bg-surface p-3.5 shadow-[0_1px_2px_rgba(16,24,40,0.06),0_12px_28px_-10px_rgba(16,24,40,0.18)]">
      <p className="text-sm font-semibold">{hi ? "Home page का क्रम — जैसा website पर है" : "Order of your home page — as it is on the website"}</p>
      <p className="mt-0.5 text-[11px] text-muted">{hi ? "नाम पर tap करें तो website का वही हिस्सा दिखेगा। खींचकर या तीर से ऊपर-नीचे करें — अपने-आप save होता है।" : "Tap a name to see that part on the website. Drag a row, or use the arrows, to move it — it saves by itself."}</p>
      <ul className="mt-2 space-y-1.5">
        {advRows.map((r, i) => {
          const prev = advRows[i - 1], next = advRows[i + 1];
          return (
            <li key={r.key} data-advk={r.key} draggable={!r.fixed}
              onDragStart={(e) => { setAdvDrag(r.key); try { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", r.key); } catch { /* ignore */ } }}
              onDragOver={(e) => { if (advDrag && !r.fixed && advDrag !== r.key) { e.preventDefault(); setAdvOver(r.key); } }}
              onDragEnd={() => { setAdvDrag(""); setAdvOver(""); }}
              onDrop={(e) => { e.preventDefault(); const f = advDrag as SectionKey; setAdvDrag(""); setAdvOver(""); if (f && !r.fixed) moveAdv(f, r.key); }}
              className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 ${r.fixed ? "border-border bg-surface2 text-muted" : "cursor-grab border-border bg-surface active:cursor-grabbing"} ${advDrag === r.key ? "opacity-40" : ""} ${advOver === r.key ? "ring-2 ring-brand/40" : ""}`}>
              {/* A finger on the number moves the row on a phone (there is no mouse drag there): the row under the finger is where it lands. */}
              <span className={`min-w-6 shrink-0 select-none rounded text-center text-[11px] font-bold text-muted ${r.fixed ? "" : "bg-surface2 px-0.5 py-1"}`} style={r.fixed ? undefined : { touchAction: "none" }}
                onTouchStart={() => { if (!r.fixed) setAdvDrag(r.key); }}
                onTouchMove={(e) => { const t = e.touches[0]; if (!t || !advDrag) return; const row = (document.elementFromPoint(t.clientX, t.clientY) as HTMLElement | null)?.closest<HTMLElement>("[data-advk]"); const k = row?.dataset.advk ?? ""; if (k && k !== "hero" && k !== "footer") setAdvOver(k); }}
                onTouchEnd={() => { const f = advDrag as SectionKey, to = advOver as SectionKey; setAdvDrag(""); setAdvOver(""); if (f && to) moveAdv(f, to); }}>{r.fixed ? i + 1 : `⇅ ${i + 1}`}</span>
              <button type="button" onClick={() => showAdv(r.key)} title={hi ? "Website पर यह हिस्सा दिखाएँ" : "Show this part on the website"} className="min-w-0 flex-1 truncate text-left text-sm font-medium hover:text-brand-ink">{r.name}</button>
              {r.fixed ? <span className="shrink-0 rounded-full bg-surface px-2 py-0.5 text-[10px] font-semibold text-muted">{hi ? "🔒 यहीं रहता है" : "🔒 stays here"}</span> : (<>
                <button type="button" onClick={() => prev && !prev.fixed && moveAdv(r.key, prev.key)} disabled={!prev || prev.fixed} className="rounded p-1 text-muted disabled:opacity-30" aria-label="Up"><ChevronUp className="h-4 w-4" /></button>
                <button type="button" onClick={() => next && !next.fixed && moveAdv(r.key, next.key)} disabled={!next || next.fixed} className="rounded p-1 text-muted disabled:opacity-30" aria-label="Down"><ChevronDown className="h-4 w-4" /></button>
              </>)}
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-[11px] text-muted">{hi ? "शब्द और photo बदलने के लिए नीचे उस हिस्से को खोलें।" : "To change the words and photos, open that section below."}</p>
    </section>
  );
  void advOrderPanel;
  /** The colours a design came in ("" = none kept for it): a whole-page design's or a bridal store's own, else the ones it has in the
   *  twelve of this work. The first swatch of the row goes back to them, in every design. */
  const wholeOwn = adv ? ownColours(adv.seed) : null;
  const setPal = (adv && mixDesigns?.find((d) => d.seed && d.seed === adv.seed)?.palette) || null;
  const palNow = (adv?.palette ?? {}) as { key?: string; color?: string; own?: boolean; paint?: boolean; corners?: boolean; tone?: string };
  const onOwnColour = !adv ? false : wholeOwn ? !(palNow.paint || (palNow.own && !lookDesign)) : !!setPal && !palNow.own;
  const paletteKey = onOwnColour ? "" : adv ? (adv.palette?.key && (adv.palette.key === "brand" || SITE_PALETTES.some((p) => p.key === adv.palette?.key)) ? adv.palette.key : "brand")
    : style.palette && SITE_PALETTES.some((p) => p.key === style.palette) ? style.palette : "brand";
  /** A change to the Premium design itself (fonts, the top, corners): shown in the window at once, saved with Save like the rest. */
  const setAdv = (patch: Record<string, unknown>) => { if (!adv) return; focus({ top: true }); set({ advanced: { ...adv, ...patch } as NonNullable<Card["site"]>["advanced"] }); };
  /** The pages exactly as the website's menu lists them (site-adv/nav.tsx buildPages), for the Header panel: every page other than
   *  home by CardPage.id. A page hidden for now keeps its line (its name, its dropdown) for the day it is shown again. */
  const menuPagesOf = (c: Card) => {
    const shown = adv ? withAdvancedPages(c) : c;
    const homeSlug = homeSlugOf(shown);
    const liveIds = new Set(livePages(shown).map((p) => p.id));
    const off = new Set(c.site?.hidden ?? []);
    return [
      ...shown.pages.filter((p) => p.slug !== homeSlug && !p.hidden).map((p) => ({
        id: p.id,
        label: p.id === "adv-about" ? (hi ? "हमारे बारे में" : "About") : p.id === "adv-gallery" ? (hi ? "फ़ोटो" : "Gallery") : p.label,
        ...(c.pages.some((q) => q.id === p.id) && ownPage(p, homeSlugOf(c)) ? { own: true } : {}),
        ...(liveIds.has(p.id) ? {} : { state: off.has(p.slug) ? "hidden" as const : "empty" as const }),
      })),
      ...(!off.has("updates") ? [{ id: "updates", label: hi ? "अपडेट (रोज़ के poster)" : "Updates (daily posters)", state: "updates" as const }] : []),
    ];
  };
  /** A page made from the Header panel (owner, 15 Dec 2026: "page add ka option bhi yahin — ek kaam ek jagah"). A page is not a setting
   *  to try out, so it is kept at once (the embedded pages screen reads the stored card); where it sits in the menu — in a dropdown —
   *  (under a page) is a header setting like the rest and goes with Save. Returns the words of what went wrong, or "". */
  async function addMenuPage(label: string, under: string, kind: NewPageKind = "text"): Promise<string> {
    if (!card || !s?.hasCard) return "";
    const rid = () => `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    const np = cleanNewPage({ id: rid(), blockId: rid(), label, body: "", kind });
    if (!np) return hi ? "Page का नाम लिखें।" : "Type a name for the page.";
    if (card.pages.length >= 30) return hi ? "Website पर 30 pages हो चुके हैं।" : "The website already has its 30 pages.";
    const r = await api<{ ok?: boolean; error?: string }>("/api/site/status", { method: "PATCH", json: { card_id: s.cardId, addPages: [np] } });
    if (!r.ok) return r.data?.error ?? (hi ? "Page नहीं जुड़ा। दोबारा कोशिश करें।" : "Could not add the page. Try again.");
    if (lastSaved.current) lastSaved.current = { ...lastSaved.current, pages: withNewPage(lastSaved.current.pages, np, NEW_PAGE_LINE) };
    if (under) { touched.current.add("header"); setDirty(true); }
    // from the card as it is now: a change made while the page was being kept stays
    setCard((c0) => {
      if (!c0) return c0;
      let next: Card = { ...c0, pages: withNewPage(c0.pages, np, NEW_PAGE_LINE) };
      if (under) {
        const cur = next.site ?? { enabled: true };
        const menu = menuOps.under(menuDraft(menuPagesOf(next), cur.header), np.id, under);
        next = { ...next, site: { ...cur, header: { ...(cur.header ?? {}), menu } } };
      }
      return next;
    });
    return "";
  }
  /** A page renamed or removed from the Header panel: kept at once (like a new page), in the window and in what Save compares with. */
  async function pageOp(ops: PageOps): Promise<string> {
    if (!card || !s?.hasCard) return "";
    const r = await api<{ ok?: boolean; error?: string }>("/api/site/status", { method: "PATCH", json: { card_id: s.cardId, pageOps: ops } });
    if (!r.ok) return r.data?.error ?? (hi ? "नहीं हुआ। दोबारा कोशिश करें।" : "That did not work. Try again.");
    const apply = (c: Card): Card => {
      const pages = withPageOps(c.pages, ops, homeSlugOf(c));
      const left = new Set(pages.map((p) => p.slug));
      const hidden = c.site?.hidden?.filter((x) => left.has(x) || !c.pages.some((p) => p.slug === x));
      return { ...c, pages, ...(c.site && hidden && hidden.length !== c.site.hidden?.length ? { site: { ...c.site, hidden } } : {}) };
    };
    if (lastSaved.current) lastSaved.current = apply(lastSaved.current);
    setCard((cur) => (cur ? apply(cur) : cur));
    return "";
  }
  const renameMenuPage = (id: string, label: string) => pageOp({ rename: [{ id, label }] });
  const deleteMenuPage = (id: string) => pageOp({ drop: [id] });
  /** From the Header panel: a page's own words and photos; a page switched off for the website, on again; the announcement line kept. */
  const editMenuPage = (id: string) => { const pg = card?.pages.find((p) => p.id === id); if (!pg) return; if (!openPart("text")) return; setTextPage(pg.slug); setSync({ text: "", page: pg.slug }); };
  const showMenuPage = (id: string) => { const pg = card?.pages.find((p) => p.id === id); if (pg) set({ hidden: (card?.site?.hidden ?? []).filter((x) => x !== pg.slug) }); };
  const noticeChanged = (c: Card) => setCard((cur) => (cur ? keepTouched(c, cur, touched.current) : c));
  /** The Header panel's change (components/poster/header-panel.tsx): the window goes to the top, where the header is. */
  const setHeader = (h: NonNullable<Card["site"]>["header"]) => { focus({ top: true }); set({ header: h }); };
  /** The Showroom's own parts: header, banner, models — each a few looks, drawn as a small sketch. Shown at once, saved with Save. */
  const setShowroomPart = (k: string, id: string) => {
    if (!adv) return; focus({ top: k === "header" || k === "hero" });
    set({ advanced: { ...adv, parts: { ...((adv.parts as ShowroomParts | undefined) ?? {}), [k]: id } } as unknown as NonNullable<Card["site"]>["advanced"] });
  };
  /** The Showroom's home sections: its own order and hidden ones (site-advanced.ts SHOWROOM_SECTIONS), shown in the preview at once and
   *  saved with Save like every other change (owner, 30 Nov 2026: "edit options proper kaam karein jaise doosri sites par"). */
  const srParts = ((adv?.parts as ShowroomParts | undefined) ?? {});
  const setSr = (patch: Partial<ShowroomParts>) => { if (!adv) return; set({ advanced: { ...adv, parts: { ...srParts, ...patch } } as unknown as NonNullable<Card["site"]>["advanced"] }); };
  /** A section of the Home list moved past its neighbour, taken off the website or shown again — one way for every design (lib/home-rows.ts);
   *  it goes to the website with Save. The window follows the section. */
  function moveKey(key: string, dir: -1 | 1) {
    const l = movedKeys(keyRows, key, dir); if (!l) return;
    const f: Spot = { wsec: key }; focusAsk.current = f; lastFocus.current = f; if (sheet) sheetFocus.current = f;
    setSr({ order: l });
  }
  function hideKey(key: string, hide: boolean) {
    if (!card) return;
    if (hide && sheet) {
      // Hidden from its sheet: the sheet goes on to the section that takes its place. From the list, the list stays as it is.
      const i = homeRows.findIndex((r) => r.id === `sec:${key}`), next = homeRows[i + 1] ?? homeRows[i - 1], f: Spot = next ? rowFocus(next) : { top: true };
      sheetFocus.current = next ? f : null; focusAsk.current = f; lastFocus.current = f; setSheet(next ? { id: next.id } : null);
    } else if (!hide) { const f: Spot = { wsec: key }; focusAsk.current = f; lastFocus.current = f; }
    const n = hiddenAfter(card, key, hide);
    if ("home" in n) setHome({ hidden: n.home }); else setSr({ hide: n.parts });
  }
  /** One row of the Home list: where it can go (null = it has a fixed place). */
  function rowMoves(r: HomeRow): { up: boolean; down: boolean } | null {
    const list = r.ws ? keyRows.filter((x) => !x.hidden) : r.blk ? homeRows.filter((x) => x.blk) : null;
    if (!list) return null;
    const at = r.ws ? list.findIndex((x) => "key" in x && x.key === r.ws) : list.findIndex((x) => x.id === r.id);
    return { up: at > 0, down: at >= 0 && at < list.length - 1 };
  }
  /** … and the way there: a section of the list by its name, one of Home's own blocks on any other website. */
  const rowGo = (r: HomeRow, dir: -1 | 1) => { if (r.ws) moveKey(r.ws, dir); else if (r.blk) moveHomeBlock(r.blk, dir); };
  const rowHide = (r: HomeRow) => { if (r.ws) hideKey(r.ws, true); else if (r.blk) hideHomeBlock(r.blk, true); };
  /** Something written on Home that this design has no place for is given one, above the last band. */
  const showLeft = (id: string) => { if (!card) return; const site2 = placeOwn(card, id).site; if (!site2?.advanced) return; const f: Spot = { wsec: `own-${id}` }; focusAsk.current = f; lastFocus.current = f; set({ advanced: site2.advanced }); };
  /** The main list of a whole-page design that has looks of its own (the menu, the models …): its key. */
  const listLook = storeDesign ? keyRows.find((r) => isMainList(r.key) && lookParts[r.key])?.key ?? "" : "";
  /** The looks one part of a whole-page design can take, drawn as small sketches. */
  const partPicker = (k: string) => {
    if (!lookDesign || !lookParts[k]) return null;
    const cur = partLook(lookDesign, adv?.parts, k), L = DESIGN_PART_LABELS[lookDesign][k];
    return (
      <div className="grid grid-cols-3 gap-2">
        {lookParts[k].map((id) => (
          <button key={id} type="button" onClick={() => setShowroomPart(k, id)} aria-pressed={cur === id}
            className={`rounded-xl border p-1.5 text-left transition ${cur === id ? "border-brand bg-brand-soft/50 ring-2 ring-brand/30" : "border-border bg-surface hover:border-brand/50"}`}>
            {showroomDesign ? <ShowroomSketch part={k as ShowroomPartKey} id={id} /> : <LookSketch part={k} id={id} />}
            <span className="mt-1 block text-[11px] font-semibold leading-tight">{hi ? L.opts[id][1] : L.opts[id][0]}</span>
          </button>
        ))}
      </div>
    );
  };
  const showroomPicker = () => (
    <div className="space-y-4">
      <p className="text-[11px] text-muted">{hi ? "हर हिस्से का रूप चुनें — preview तुरंत बदलेगा। रंग, अक्षर, शब्द और फ़ोटो वही रहेंगे। Save दबाकर website पर लगाएँ।" : "Pick a look for each part — the preview changes at once. Colours, letters, words and photos stay. Press Save to put it on the website."}</p>
      {lookDesign && Object.keys(lookParts).map((k) => {
        const L = DESIGN_PART_LABELS[lookDesign][k];
        return (
          <div key={k}>
            <p className="mb-2 text-sm font-semibold">{hi ? L.name[1] : L.name[0]}</p>
            {partPicker(k)}
          </div>
        );
      })}
    </div>
  );
  /** One part of the home page takes another layout; the window moves to that part so the change is seen. */
  const setAdvSection = (k: SectionKey, id: string) => { if (!adv || k === "hero") return; remember(k, curOf(k)); mixHold.current = true; setMixHeld(true); set({ advanced: { ...adv, sections: { ...((adv.sections as Record<string, string> | undefined) ?? {}), [k]: id } } as NonNullable<Card["site"]>["advanced"] }); showAdv(k); };
  /** Which screen holds the words of a part of the home page (and the section inside "Text & pages", when it is one of those). */
  const sheetWords = (sec: SectionKey): { key: string; blockId?: string } => {
    const all = card ? card.pages.filter((p) => !p.hidden).flatMap((p) => p.blocks).filter((b) => !isEmptyBlock(b)) : [];
    const blk = (...kinds: string[]) => all.find((b) => kinds.includes(b.kind));
    if (sec === "hero") return { key: "hero" };
    if (sec === "about") return { key: "about" };
    if (sec === "services") return { key: "products" };   // the Products / Services panel holds both (catalog-panel.tsx)
    if (sec === "gallery") return { key: "gallery" };
    if (sec === "proof") return { key: "reviews" };
    if (sec === "visit" || sec === "footer") return { key: "where" };
    if (sec === "cta") return { key: "buttons" };
    if (sec === "trust") return { key: "home" };
    const b = sec === "faq" ? blk("faq") : undefined;
    return { key: "text", ...(b ? { blockId: b.id } : {}) };
  };
  /** Which screen holds the photo of a part (none: the part has no photo of its own). */
  const SHEET_PHOTO: Partial<Record<SectionKey, string>> = { hero: "photos", about: "about", gallery: "gallery", services: "products" };
  const sheetGo = (i: number) => { const r = homeRows[i]; if (!r) return; if (r.id === "masthead") { openBanner(curSlug); return; } const f = rowFocus(r); sheetFocus.current = f; setSheet({ id: r.id }); focusAsk.current = f; lastFocus.current = f; setSync({ text: "", page: "home" }); window.scrollTo({ top: 0 }); };
  /** Hides one of the Home page's sections (it stays stored) or shows it again; goes to the website with Save. */
  function hideHomeBlock(id: string, hide: boolean) {
    const h = new Set(site.home?.hidden ?? []);
    if (hide) h.add(id); else h.delete(id);
    if (hide && sheet) {
      // Hidden from a section's sheet: the sheet goes on to the section that takes its place. From the list, the list stays as it is.
      const i = homeRows.findIndex((r) => r.id === id), next = homeRows[i + 1] ?? homeRows[i - 1];
      const f = next ? rowFocus(next) : { top: true };
      sheetFocus.current = next ? f : null; focusAsk.current = f; lastFocus.current = f; setSheet(next ? { id: next.id } : null);
    } else if (!hide) { const f = { blk: id }; focusAsk.current = f; lastFocus.current = f; }
    setHome({ hidden: [...h] });
  }
  const sheetClose = () => { sheetFocus.current = null; setSheet(null); focus({ top: true }); setSync({ text: "", page: "home" }); };
  /** One of the Home page's own sections changes place with the one above / below it; goes to the website with Save. */
  /** The top of a page other than Home (its name, photo, line and shape): changed in the "Page heading" sheet, shown in the window at
   *  once, kept by the one Save (owner, 25 Nov 2026: the Edit on this row used to open the list of all pages and nothing for the photo). */
  function setHead(slug: string, patch: Partial<NonNullable<CardPage["head"]>> & { label?: string }) {
    if (!card) return;
    const { label, ...h } = patch;
    touched.current.add(`head:${slug}`); setNote((n) => (n?.k === "save" ? null : n));
    // (on the card as it is NOW: a photo upload ends after other changes may have been made)
    setCard((now) => (now ? { ...now, pages: now.pages.map((p) => (p.slug === slug ? { ...p, ...(label !== undefined ? { label } : {}), head: { ...(p.head ?? {}), ...h } } : p)) } : now)); setDirty(true);
  }
  function moveHomeBlock(id: string, dir: -1 | 1) {
    if (!card) return;
    const slug = curSlug, hp = card.pages.find((p) => p.slug === slug);
    const onHome = slug === homeSlugOf(card);
    const own = homeRows.filter((r) => r.blk), i = own.findIndex((r) => r.blk === id), other = own[i + dir];
    if (!hp || i < 0 || !other) return;
    // The order as the website draws it, with the two swapped, becomes the page's order (a partner's home was re-sorted when drawn).
    const ids = own.map((r) => r.blk!); [ids[i], ids[i + dir]] = [ids[i + dir], ids[i]];
    const pos = new Map(ids.map((x, n) => [x, n]));
    const named = hp.blocks.filter((b) => pos.has(b.id)).sort((x, y) => pos.get(x.id)! - pos.get(y.id)!);
    const rest = hp.blocks.filter((b) => !pos.has(b.id));
    const blocks = [...named, ...rest];
    touched.current.add(onHome ? "homeBlocks" : `order:${slug}`); setNote((n) => (n?.k === "save" ? null : n));
    const f = { blk: id }; sheetFocus.current = f; focusAsk.current = f; lastFocus.current = f;
    // Asked again once the window has drawn the new order (the first ask can land before it).
    setTimeout(() => { try { frame.current?.contentWindow?.postMessage({ type: "preview-focus", key: PREVIEW_KEY, ...f }, window.location.origin); } catch { /* ignore */ } }, 700);
    setCard({ ...card, ...(onHome ? { site: { ...(card.site ?? { enabled: true }), homeOwnOrder: true } as Card["site"] } : {}), pages: card.pages.map((p) => (p === hp ? { ...hp, blocks } : p)) }); setDirty(true);
  }
  const pickHero = (id: string) => { remember("hero", String(adv?.hero ?? "")); setAdv({ hero: id }); };
  /** The looks a section may take, in the order the picker offers them (round 4: ‹ 🎨 › on the page goes through these): the same
   *  rule as the picker — what this business can show, not another trade's layouts. */
  const looksFor = (k: SectionKey, cur: string): string[] => {
    // retired designs (drawn as another, lib/site-advanced.ts drawnAs) are offered only to the site still storing one
    const all: readonly string[] = (k === "hero" ? HERO_IDS : (VARIANT_IDS as Record<string, readonly string[]>)[k] ?? []).filter((id) => id === cur || offered(k, id));
    const trade = card ? groupOfCard(card) : "general";
    return all.filter((id) => id === cur || ((mixAllow(k, id) || mixSeen.has(`${k}:${id}`)) && tradeAllows(trade, k, id)));
  };
  /** The designs of one section, the way a professional editor offers them (owner, 24 Nov 2026: "har category me alag ho sakti hai"):
   *  first the ones the business's own 12 designs use ("Recommended for your business"), the rest folded under "More designs", and the
   *  few made for another kind of business (a menu, a rate list, plans) left out unless one is in use. A design that needs more (a banner
   *  photo, product photos) says what and opens the place to add it, instead of sitting greyed out. */
  const layoutPicker = (k: SectionKey, cur: string, onPick: (id: string) => void) => {
    // retired designs (drawn as another, lib/site-advanced.ts drawnAs) are offered only to the site still storing one
    const all: readonly string[] = (k === "hero" ? HERO_IDS : (VARIANT_IDS as Record<string, readonly string[]>)[k] ?? []).filter((id) => id === cur || offered(k, id));
    const rec = new Set((mixDesigns ?? []).filter((d) => !d.whole).map((d) => (k === "hero" ? d.hero : d.sections?.[k] ?? defOf(k))).filter((x): x is string => !!x));
    const okOf = (id: string) => mixAllow(k, id) || cur === id || mixSeen.has(`${k}:${id}`);
    // A menu, a rate list or plans side by side belong to their own trades — even when one of this trade's 12 designs happens to use
    // one (a mobile shop was offered "Plans side by side" and "Trader's rate list", 24 Nov 2026).
    const trade = card ? groupOfCard(card) : "general";
    const otherTrade = (id: string) => !tradeAllows(trade, k, id) && cur !== id;
    const main = rec.size ? all.filter((id) => (rec.has(id) && !otherTrade(id)) || id === cur) : all.filter((id) => !otherTrade(id));
    const more = rec.size ? all.filter((id) => !main.includes(id) && !otherTrade(id)) : [];
    const open = !!moreOpen[k];
    const name = (id: string) => (k === "hero" ? (ADV_HERO_NAMES[id] ?? [id, id])[0] : variantName(k, id, false));
    const btn = (id: string) => {
      const ok = okOf(id);
      // A sketch of the layout with its name under it (owner, 24 Nov 2026: a picture instead of a name).
      return <button key={id} type="button" aria-pressed={cur === id} title={ok ? name(id) : "Needs a little more — tap to see"} onClick={() => { if (ok) { setNeed(null); onPick(id); } else setNeed({ k, id }); }}
        className={`relative flex flex-col overflow-hidden rounded-xl border bg-surface text-left shadow-[0_1px_2px_rgba(16,24,40,0.06),0_6px_14px_-8px_rgba(16,24,40,0.18)] transition ${cur === id ? "border-brand ring-2 ring-brand/30" : ok ? "border-border hover:border-brand/50" : "border-dashed border-border opacity-60 hover:opacity-100"}`}>
        <LayoutThumb k={k} id={id} />
        {cur === id && <span className="absolute right-1 top-1 grid h-4 w-4 place-items-center rounded-full bg-brand text-white"><Check className="h-3 w-3" /></span>}
        {!ok && <span className="absolute right-1 top-1 grid h-4 w-4 place-items-center rounded-full border border-border bg-surface text-muted"><Plus className="h-3 w-3" /></span>}
        <span className={`line-clamp-2 px-1.5 py-1 text-[10.5px] font-medium leading-tight ${cur === id ? "text-brand-ink" : "text-ink"}`}>{name(id)}</span></button>;
    };
    const nd = need && need.k === k ? needOf(k, need.id) : null;
    return (
      <div className="space-y-2">
        {rec.size > 0 && <p className="text-[11px] font-semibold text-muted">Recommended for your business</p>}
        <div className="grid grid-cols-3 gap-2">{main.map(btn)}</div>
        {nd && <div className="flex items-center gap-2 rounded-lg border border-border bg-surface2 px-3 py-2"><span className="min-w-0 flex-1 text-[12px] text-muted">{nd.text}</span><button type="button" onClick={() => { setNeed(null); openPart(nd.part); }} className={TBW}><Plus className="h-3.5 w-3.5" /> {nd.btn}</button></div>}
        {more.length > 0 && <button type="button" onClick={() => setMoreOpen((m) => ({ ...m, [k]: !m[k] }))} className="inline-flex items-center gap-1 text-[12px] font-semibold text-brand-ink"><ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} /> {open ? "Fewer designs" : `More designs (${more.length})`}</button>}
        {open && <div className="grid grid-cols-3 gap-2">{more.map(btn)}</div>}
      </div>
    );
  };
  const sheetLayout = (k: SectionKey, id: string) => { if (k === "hero") pickHero(id); else setAdvSection(k, id); };
  const sheetOpen = (key: string, blockId?: string) => {
    openPart(key); if (blockId) setAtBlock(blockId);
    if (key === "text" && blockId === "__add") { setSync({ text: "", page: curSlug }); return; }
    // Opened from a section's sheet: the window stays on THAT section, on its page (owner, 25 Nov 2026: Contact strip → Edit, and the
    // window jumped to the Home banner because the part's own rule looked for a heading of its kind on Home).
    const f = sheetFocus.current;
    if (sheet && f && !f.top && (f.sec || f.blk || f.wsec)) {
      const sy: Sync = { text: "", page: curSlug, ...(f.wsec ? { wsec: f.wsec } : {}), ...(f.sec ? { sec: f.sec } : {}), ...(f.blk || (f.wsec && blockId) ? { blk: f.blk ?? blockId } : {}) };
      // eslint-disable-next-line react-hooks/purity -- runs on the tap (sheetOpen is a handler), never while drawing
      pin.current = { sync: sy, at: Date.now() }; setSync(sy);
    } else pin.current = null;
  };
  /** The Premium page's background: light paper or dark (a dark page drops the ivory-paper "luxe" flag). */
  function setTone(t: "light" | "dark") {
    if (!adv) return;
    // The Practice has a night of its own (design-parts.ts DESIGN_TONES).
    if (lookDesign === "care") { setSr({ tone: t === "dark" ? "night" : "auto" }); return; }
    const { luxe: _l, ...rest } = (adv.palette ?? {}) as { luxe?: boolean } & Record<string, unknown>; void _l;
    setAdv({ palette: t === "dark" ? { ...rest, tone: "dark" } : { ...(adv.palette ?? {}), tone: "light" } });
  }
  /** Back to the colours the design came in. */
  const ownColour = () => {
    if (!adv) return;
    focus({ top: true });
    const { own: _o, paint: _p, color: _c, ...rest } = palNow; void _o; void _p; void _c;
    set({ advanced: { ...adv, palette: { ...rest, ...(setPal ?? {}), ...(palNow.corners ? { corners: true } : {}) } } as NonNullable<Card["site"]>["advanced"] });
  };
  const pickColour = (key: string, color?: string) => {
    focus({ top: true });
    const nextStyle = { ...style, palette: key, ...(color !== undefined ? { color } : {}) };
    // (a design that draws its whole page in colours of its own wears the owner's with a mark: lib/design-paint.ts)
    if (adv) set({ style: nextStyle, advanced: { ...adv, palette: { ...(adv.palette ?? {}), own: true, ...(lookDesign ? { paint: true } : {}), key, ...(key === "brand" ? { color: color ?? style.color ?? card?.themeColor } : {}) } } as NonNullable<Card["site"]>["advanced"] });
    else set({ style: nextStyle });
  };

  /** The words a section shows as its heading, to find it in the window. */
  const secText = (key: string) => {
    const sec = sections.find((x) => x.key === key);
    if (!sec) return "";
    if (sec.kind === "block") return "title" in sec.block ? (sec.block.title ?? "").trim() : "";
    return sec.title;
  };
  function move(key: string, dir: -1 | 1) {
    focus({ text: secText(key) });
    const keys = sections.map((x) => x.key);
    const i = keys.indexOf(key); const j = i + dir;
    if (i < 0 || j < 0 || j >= keys.length) return;
    [keys[i], keys[j]] = [keys[j], keys[i]];
    setHome({ order: keys });
  }
  function toggleSection(key: string) {
    const h = new Set(hiddenSections);
    // Shown again: that section; hidden: the one now in its place.
    const at = sections.findIndex((x) => x.key === key);
    const near = sections.slice(at + 1).find((x) => !h.has(x.key)) ?? sections.slice(0, at).reverse().find((x) => !h.has(x.key));
    focus(h.has(key) ? { text: secText(key) } : near ? { text: secText(near.key) } : { top: true });
    if (h.has(key)) h.delete(key); else h.add(key);
    setHome({ hidden: [...h] });
  }
  function setStat(i: number, patch: Partial<{ value: string; label: string }>) {
    const next = stats.map((x, j) => (j === i ? { ...x, ...patch } : x));
    focus(next[i]?.value?.trim() ? { text: next[i].value.trim() } : { top: true });
    setHome({ stats: next });
  }

  /* ---- The bar on the page itself (Phase 4 round 1, docs/on-page-editor.md; owner, 30 Nov 2026: "jahan edit karna hai wahin edit ka
     button, upar le jana, neeche le jana"): the window shows ✏️ ⬆️ ⬇️ 👁️ on each home section. What each may do comes from the same
     lists as the right side's "top to bottom", and a tap there changes the same order / hidden list here (Undo, Draft, Save as always). */
  const barOnHome = !!card && curSlug === homeSlugOf(card);
  // The drafted sections of the page on screen (lib/site-drafts.ts draftNsOn): each page's bar lists its own, ↑ ↓ among them.
  const draftNs = useMemo(() => (card && site.drafts?.length ? draftNsOn(site.drafts, curSlug, homeSlugOf(card), liveSlugs) : []), [card, site.drafts, curSlug, liveSlugs]);
  type BarRow = { id: string; label: string; up: boolean; down: boolean; hide: boolean; hidden?: boolean; /** ‹ 🎨 › other looks (round 4). */ looks?: boolean };
  const visibleMoves = <T,>(list: T[], off: (x: T) => boolean, idOf: (x: T) => string, labelOf: (x: T) => string): BarRow[] => {
    const vis = list.filter((x) => !off(x));
    return list.map((x) => { const v = vis.indexOf(x); return { id: idOf(x), label: labelOf(x), up: v > 0, down: v >= 0 && v < vis.length - 1, hide: true, ...(off(x) ? { hidden: true } : {}) }; });
  };
  const barRows: BarRow[] = !card || !barOnHome ? []
    : keyRows.length > 0 ? visibleMoves(keyRows, (r) => r.hidden, (r) => r.id, (r) => r.name)
    : homeRows.length > 0 ? (() => {
      const own = homeRows.filter((r) => r.blk);
      return [...own.map((r, i) => ({ id: `blk:${r.blk}`, label: r.name, up: i > 0, down: i < own.length - 1, hide: true })), ...hiddenHome.map((x) => ({ id: `blk:${x.id}`, label: x.name, up: false, down: false, hide: false, hidden: true }))];
    })()
    : visibleMoves(sections, (s) => hiddenSections.has(s.key), (s) => `hk:${s.key}`, (s) => sectionLabel(s, hi ? "hi" : "en"));
  // Round 4: the parts that can take another look from the page (‹ 🎨 ›): a Premium home's design sections, the Showroom's header,
  // banner and models. Sent with the moves; the window joins them to the section by its part (data-sec).
  const lookRows: BarRow[] = !card || !barOnHome || !adv ? []
    : partsDesign ? Object.keys(lookParts).map((k) => ({ id: `part:${k}`, label: k, up: false, down: false, hide: false, looks: true }))
    : storeDesign ? []
    : advRows.filter((r) => looksFor(r.key, curOf(r.key)).length > 1)
      .map((r) => ({ id: `part:${r.key}`, label: r.name, up: false, down: false, hide: false, looks: true }));
  /** A key moved past its visible neighbour (hidden ones in between do not take a tap each). */
  const moveVisible = <T,>(list: T[], item: T, dir: -1 | 1, off: (x: T) => boolean): T[] | null => {
    const vis = list.filter((x) => !off(x) || x === item); const a = vis.indexOf(item), b = a + dir;
    if (a < 0 || b < 0 || b >= vis.length) return null;
    const rest = list.filter((x) => x !== item); rest.splice(rest.indexOf(vis[b]) + (dir < 0 ? 0 : 1), 0, item);
    return rest;
  };
  function barAct(id: string, act: "up" | "down" | "hide" | "show" | "look+" | "look-") {
    if (!card) return;
    const at = id.indexOf(":"), kind = id.slice(0, at), k = id.slice(at + 1);
    // A drafted section (Phase 7, lib/site-drafts.ts): ↑ ↓ among the drafted ones, 👁 takes it out of site.drafts — through set(), so Undo / Save work.
    if (kind === "draft") { const next = draftAct(site.drafts, Number(k), act, draftNs); if (next) set({ drafts: next }); return; }
    // Round 4: the next / previous look of a part, the way the picker would set it (Undo brings the old one back).
    if (kind === "part" && (act === "look+" || act === "look-") && adv) {
      const step = act === "look+" ? 1 : -1;
      if (lookDesign) {
        // A whole-page design's own part (lib/design-parts.ts): the next / previous of ITS looks; another key is not a part of it.
        const list = lookParts[k];
        if (!list?.length) return;
        setShowroomPart(k, list[(list.indexOf(partLook(lookDesign, srParts, k)) + step + list.length) % list.length]);
        return;
      }
      const sk = k as SectionKey;
      const cur = curOf(sk);
      const list = looksFor(sk, cur);
      if (list.length < 2) return;
      const next = list[(list.indexOf(cur) + step + list.length) % list.length];
      if (sk === "hero") pickHero(next); else setAdvSection(sk, next);
      return;
    }
    if (act === "look+" || act === "look-") return;
    const dir = act === "up" ? -1 : 1;
    if (kind === "sec") {
      const r = keyRows.find((x) => x.key === k); if (!r) return;
      if (act === "hide" || act === "show") { if (r.hidden === (act === "show")) hideKey(k, act === "hide"); return; }
      moveKey(k, dir);
    } else if (kind === "blk") {
      if (act === "hide" || act === "show") hideHomeBlock(k, act === "hide"); else moveHomeBlock(k, dir);
    } else if (kind === "hk") {
      if (act === "hide" || act === "show") { if (hiddenSections.has(k) === (act === "show")) toggleSection(k); return; }
      const l = moveVisible(sections.map((s) => s.key), k, dir, (x) => hiddenSections.has(x));
      if (l) { focus({ text: secText(k) }); setHome({ order: l }); }
    }
  }
  const barSig = JSON.stringify([...barRows, ...lookRows, ...(draftNs.length ? draftBarRows(site.drafts, hi, draftNs) : [])]);
  const barSent = useRef(barSig);
  useEffect(() => { barSent.current = barSig; sendBar(frame.current, barSig); }, [barSig]);
  const barActRef = useRef(barAct);
  useEffect(() => { barActRef.current = barAct; });
  /** Round 2: words typed on the page itself ("preview-text"), written into the card where that slot's words live (lib/slot-target.ts). */
  /** The language the window showed at the last tap on a line (a drafted section's own words are kept per language). */
  const pvHi = useRef(false);
  function slotText(slotName: string, words: string, page?: string, blockId?: string) {
    if (!card) return;
    const t = textSlotTarget(card, slotName, page || undefined, blockId, { hi: pvHi.current });
    if (!t) return;
    const next = t.write(card, words);
    if (next === card) return;
    // (the banner's small line and its offer tag are the Banner panel's own settings, site.banner; the rest of the banner is site.hero)
    if (slotName.startsWith("hero.")) touched.current.add(slotName === "hero.kicker" || slotName === "hero.badge" ? "banner" : "hero");
    if (slotName.startsWith("draft.")) touched.current.add("drafts");
    if (!slotName.startsWith("hero.") && !slotName.startsWith("draft.")) {
      const same = (w: TypedWords) => w.slot === slotName && (w.page ?? "") === (page ?? "") && (w.blockId ?? "") === (blockId ?? "");
      typed.current = [...typed.current.filter((w) => !same(w)), { slot: slotName, text: words, was: typed.current.find(same)?.was ?? t.value, ...(page ? { page } : {}), ...(blockId ? { blockId } : {}), ...(pvHi.current ? { hi: true } : {}) }];
    }
    setNote((n) => (n?.k === "save" ? null : n));
    setCard(next); setDirty(true);
  }
  const slotTextRef = useRef(slotText);
  useEffect(() => { slotTextRef.current = slotText; });
  /** Round 2: a photo tapped on the page → the phone's photos / camera → uploaded → put in that photo's own place (lib/slot-target.ts). */
  const slotPhotoInput = useRef<HTMLInputElement>(null);
  const slotPhotoAt = useRef<{ slot: string; page?: string; blockId?: string } | null>(null);
  async function slotPhotoFile(file: File | null) {
    const at = slotPhotoAt.current; slotPhotoAt.current = null;
    if (!file || !at || !card) return;
    setBusy("hero"); setNote(null);
    try {
      const u = await uploadImage(await compressToFile(file, "photo.png", 1400, 0.9, "png"), "logo");
      if (!u) { say("hero", hi ? "Photo upload नहीं हुई। दोबारा try करें।" : "Could not upload the photo. Please try again."); return; }
      const stood = photoSlotTarget(tapState.current.card ?? card, at.slot, at.page || undefined, at.blockId)?.value ?? "";
      setCard((now) => {
        const t = now ? photoSlotTarget(now, at.slot, at.page || undefined, at.blockId) : null;
        return now && t ? t.write(now, u) : now;
      });
      // Which part of the Save carries it: the banner, the logo, the top of a page, the borrowed photos — or its own place in the card.
      touched.current.add(isPicPlace(at.slot) ? "pics" : at.slot === "hero.phone" ? "banner" : at.slot === "header.logo" ? "logoUrl" : at.slot === "page.photo" ? `head:${at.page || homeSlugOf(card)}` : at.slot.startsWith("hero.") ? "hero" : "tap:photo");
      const same = (w: TappedPhoto) => w.slot === at.slot && (w.page ?? "") === (at.page ?? "") && (w.blockId ?? "") === (at.blockId ?? "");
      tapped.current = [...tapped.current.filter((w) => !same(w)), { slot: at.slot, url: u, was: tapped.current.find(same)?.was ?? stood, ...(at.page ? { page: at.page } : {}), ...(at.blockId ? { blockId: at.blockId } : {}) }];
      setNote((n) => (n?.k === "save" ? null : n)); setDirty(true);
    } catch { say("hero", hi ? "Photo upload नहीं हुई। दोबारा try करें।" : "Could not upload the photo. Please try again."); }
    finally { setBusy(""); }
  }
  const slotPhotoAsk = (slot: string, page?: string, blockId?: string) => {
    if (!card || !photoSlotTarget(card, slot, page || undefined, blockId)) return;
    slotPhotoAt.current = { slot, page, blockId };
    slotPhotoInput.current?.click();
  };
  const slotPhotoRef = useRef(slotPhotoAsk);
  useEffect(() => { slotPhotoRef.current = slotPhotoAsk; });
  /** Round 3: 🪄 on a line of the page — three AI versions of that line only (api/site/slot-ai), the owner keeps one with ✓. */
  const [slotAi, setSlotAi] = useState<{ slot: string; words: string; page?: string; blockId?: string; busy?: boolean; options?: string[]; err?: string; ask?: string } | null>(null);
  const slotAiOpen = (slot: string, shown: string, page?: string, blockId?: string) => {
    if (!card) return;
    const t = textSlotTarget(card, slot, page || undefined, blockId, { hi: pvHi.current });
    if (!t) return;
    setSlotAi({ slot, words: t.value.trim() || shown.trim(), page, blockId });
  };
  const slotAiOpenRef = useRef(slotAiOpen);
  useEffect(() => { slotAiOpenRef.current = slotAiOpen; });
  /** Round 5: what ➕ and the window's pages strip do here. */
  const pageAct = {
    // The "+" in the window: the list to add from opens on the right — and is brought into view, or the tap looks like it did nothing
    // (owner, 16 Dec 2026: "is par click karne se to kuch hota hi nahi").
    add: (kind?: string, after?: string) => {
      // eslint-disable-next-line react-hooks/purity -- runs on the tap (a handler), never while drawing
      setAddReq(kind ? { kind, after: after ?? "", n: Date.now() } : null);
      setAddAfter(after ?? "");
      setRtab("sections"); sheetOpen("text", "__add"); [150, 700].forEach((ms) => setTimeout(() => document.getElementById("add-here")?.scrollIntoView({ behavior: "smooth", block: "start" }), ms));
    },
    // (with the Banner panel open, the panel and the window both go to that page's banner)
    page: (slug: string) => { const ok = !slug || (card?.pages ?? []).some((p) => p.slug === slug); if (!ok) return; if (open && tab === "hero" && canPages && card) openBanner(slug || homeSlugOf(card)); else setViewPage(slug); },
    /** A page that is not on the website (the strip under the window marks it): empty = open it to write on it, hidden = the Header panel. */
    offPage: (slug: string, state: "empty" | "hidden") => { const pg = card?.pages.find((p) => p.slug === slug); if (!pg) return; if (state === "empty") editMenuPage(pg.id); else openPart("header"); },
    /** The banner's words dropped at a place in the window (preview/site/banner-move.ts): kept as that sliding banner's own side /
     *  place (`slide` counts the banners drawn — those with a big line), or the one banner's. Only what this design can draw. */
    spot: (slide: number, side: string, place: string) => {
      const sd = bCan.side.find((v) => v === side);
      const pl = bCan.place ? BANNER_PLACES.find((v) => v === place) : undefined;
      if (!sd && !pl) return;
      const patch = { ...(sd ? { side: sd } : {}), ...(pl ? { place: pl } : {}) };
      const drawn = slides0.map((sl, j) => (sl && sl.headline ? j : -1)).filter((j) => j >= 0).slice(0, 3);
      if (drawn.length >= 2 && drawn[slide] !== undefined) setHero({ slides: slides0.map((sl, j) => (j === drawn[slide] ? { ...sl, ...patch } : sl)) });
      else setBanner({ ...(site.banner ?? {}), ...patch });
      say("save", hi ? "शब्द नई जगह पर हैं। रखने के लिए Save दबाएँ।" : "The words are in their new place. Press Save to keep it.", false);
    },
  };
  const pageActRef = useRef(pageAct);
  useEffect(() => { pageActRef.current = pageAct; });
  async function slotAiRun(ask: string) {
    const at = slotAi;
    if (!at || !ask.trim()) return;
    setSlotAi({ ...at, busy: true, options: undefined, err: undefined, ask });
    const r = await api<{ options?: string[]; error?: string }>("/api/site/slot-ai", { method: "POST", json: { cardId: s && s.hasCard ? s.cardId : undefined, slot: at.slot, words: at.words, ask, lang: card?.language === "hi" ? "hi" : "en" } }).catch(() => null);
    const opts = r?.ok ? r.data.options ?? [] : [];
    const err = !r?.ok ? (r?.data?.error ?? (hi ? "AI अभी नहीं चल पाया।" : "The AI could not answer now.")) : opts.length ? undefined : (hi ? "इस बार कोई नया version नहीं बना — दूसरे शब्द आज़माएँ।" : "No new version this time — try other words.");
    setSlotAi((cur) => (cur && cur.slot === at.slot ? { ...cur, busy: false, options: opts, err } : cur));
  }
  useEffect(() => {
    const on = (e: MessageEvent) => {
      const d = e.data as { type?: string; key?: string; id?: string; act?: string; slot?: string; text?: string; page?: string; blockId?: string } | null;
      if (e.origin !== window.location.origin || !d || d.key !== PREVIEW_KEY) return;
      if (d.type === "preview-bar-ask") { sendBar(frame.current, barSent.current); return; }
      if (d.type === "preview-drawn") { const l = (d as { list?: unknown }).list; if (Array.isArray(l)) setDrawnKeys(new Set(l.filter((x): x is string => typeof x === "string"))); return; }
      if (d.type === "preview-text" || d.type === "preview-ai") pvHi.current = (d as { lang?: unknown }).lang === "hi";
      if (d.type === "preview-text" && typeof d.slot === "string" && typeof d.text === "string") { slotTextRef.current(d.slot, d.text.slice(0, 4000), d.page, d.blockId); return; }
      if (d.type === "preview-photo" && typeof d.slot === "string") { slotPhotoRef.current(d.slot, d.page, d.blockId); return; }
      // Round 5: ➕ under a section → the editor's own "Add section"; a page in the window's strip → the editor shows that page too.
      if (d.type === "preview-add") { const a = d as { kind?: unknown; after?: unknown }; pageActRef.current.add(typeof a.kind === "string" && /^[a-z]{2,20}$/.test(a.kind) ? a.kind : undefined, typeof a.after === "string" ? a.after.slice(0, 80) : ""); return; }
      if (d.type === "preview-page" && typeof (d as { slug?: unknown }).slug === "string") {
        // a page the strip marks as not on the website: an empty one opens to be filled, a hidden one opens the Header panel (its eye)
        const st = (d as { state?: unknown }).state;
        if (st === "empty" || st === "hidden") { pageActRef.current.offPage(String((d as { slug?: string }).slug), st); return; }
        pageActRef.current.page(String((d as { slug?: string }).slug)); return;
      }
      if (d.type === "preview-banner-spot") { const b = d as { slide?: unknown; side?: unknown; place?: unknown }; pageActRef.current.spot(typeof b.slide === "number" ? b.slide : -1, typeof b.side === "string" ? b.side : "", typeof b.place === "string" ? b.place : ""); return; }
      if (d.type === "preview-ai" && typeof d.slot === "string") { slotAiOpenRef.current(d.slot, typeof d.text === "string" ? d.text.slice(0, 2000) : "", d.page, d.blockId); return; }
      if (d.type === "preview-act" && typeof d.id === "string" && (d.act === "up" || d.act === "down" || d.act === "hide" || d.act === "show" || d.act === "look+" || d.act === "look-")) barActRef.current(d.id, d.act);
    };
    window.addEventListener("message", on);
    return () => window.removeEventListener("message", on);
  }, []);

  async function save(from?: Card) {
    if (!card || !s?.hasCard) return;
    const c = from ? { ...card, site: from.site } : card;
    const site = c.site ?? { enabled: true };
    const adv = (site as { advancedOn?: boolean }).advancedOn !== false && site.advanced ? site.advanced as { palette?: { key?: string; color?: string } } & Record<string, unknown> : null;
    const before = lastSaved.current;
    setBusy("save"); setNote(null); setUndo(null);
    try {
      const r = await api<{ ok?: boolean; error?: string }>("/api/site/status", { method: "PATCH", json: {
        card_id: s.cardId,
        // The design that follows a reference website replaces the whole design: the server builds it from the stored reference.
        ...(isRefSeed((site.advanced as { seed?: unknown } | undefined)?.seed) && !isRefSeed((before?.site?.advanced as { seed?: unknown } | undefined)?.seed) ? { advancedRef: true } : {}),
        style: site.style ?? {},
        home: { order: site.home?.order ?? [], hidden: site.home?.hidden ?? [], ...(site.home?.stats ? { stats: site.home.stats } : {}) },
        hero: { headline: site.hero?.headline ?? "", sub: site.hero?.sub ?? "", ctaLabel: site.hero?.ctaLabel ?? "", ...(site.hero?.imageUrl !== undefined ? { imageUrl: site.hero.imageUrl } : {}), ...(site.hero?.slides ? { slides: site.hero.slides.filter((x) => x.headline.trim()) } : {}), ...(touched.current.has("heroFocus") ? (site.hero?.focusOwn ? { focus: site.hero.focus ?? "", focusOwn: true } : { focusOwn: false }) : {}) },
        hideProfile: !!site.hideProfile,
        showcase: (site as { showcase?: boolean }).showcase === true,
        logoUrl: site.logoUrl ?? "",
        hidden: site.hidden ?? [],
        bar: site.bar?.text?.trim() ? { text: site.bar.text.trim(), link: site.bar.link ?? "", until: site.bar.until ?? "" } : null,
        float: site.float ?? "whatsapp",
        // The header (Header panel): sent only when it differs from what is saved; null = the design's own header again (an Undo too).
        ...(JSON.stringify(site.header ?? null) !== JSON.stringify(before?.site?.header ?? null) ? { header: site.header ?? null } : {}),
        // The home banner's settings (Banner panel): the same rule — sent only on a difference; null = the design's own banner again.
        ...(JSON.stringify(site.banner ?? null) !== JSON.stringify(before?.site?.banner ?? null) ? { banner: site.banner ?? null } : {}),
        // The Products / Services section's label and line (Products / Services panel): the same rule.
        ...(JSON.stringify(site.catalog ?? null) !== JSON.stringify(before?.site?.catalog ?? null) ? { catalog: site.catalog ?? null } : {}),
        // The sections' own heading words (a section's sheet): the same rule.
        ...(JSON.stringify(site.heads ?? null) !== JSON.stringify(before?.site?.heads ?? null) ? { heads: site.heads ?? null } : {}),
        // The photos a section borrows from the page, changed by a tap (lib/site-pics.ts): the same rule.
        ...(JSON.stringify(site.pics ?? null) !== JSON.stringify(before?.site?.pics ?? null) ? { pics: site.pics ?? null } : {}),
        // Drafted sections (Phase 7): sent only when they differ from what is saved — a card with none sends nothing, as before.
        ...draftsPatch(site.drafts, before?.site?.drafts),
        // Booking hours (Settings → Booking hours): sent only when they differ from what is saved; null = back to the default hours.
        ...(JSON.stringify(site.booking ?? null) !== JSON.stringify(before?.site?.booking ?? null) ? { booking: site.booking ?? null } : {}),
        // Website modules B (Settings → Website modules): sent only when they differ from what is saved; null = none.
        ...(JSON.stringify(site.modules ?? null) !== JSON.stringify(before?.site?.modules ?? null) ? { modules: site.modules ?? null } : {}),
        // The order of the Home page's own sections (moved from a part's sheet); an Undo sends the earlier order back.
        ...(() => {
          const src = from ?? card;
          const sl = from ? src.pages.map((p) => p.slug) : [...touched.current].filter((k) => k.startsWith("order:")).map((k) => k.slice(6));
          const po = Object.fromEntries(sl.filter((x) => x !== homeSlugOf(src)).map((x) => [x, (src.pages.find((p) => p.slug === x)?.blocks ?? []).map((b) => b.id)]));
          return Object.keys(po).length ? { pageOrders: po } : {};
        })(),
        // The tops of the pages that were changed (Page heading): name, photo, line and shape, page by page.
        ...(() => {
          if (from) return {};
          const sl = [...touched.current].filter((k) => k.startsWith("head:")).map((k) => k.slice(5));
          const ph = Object.fromEntries(sl.map((x) => { const p = card.pages.find((q) => q.slug === x); return [x, { ...(p?.label?.trim() ? { label: p.label.trim() } : {}), ...(p?.head ?? {}) }]; }));
          return sl.length ? { pageHeads: ph } : {};
        })(),
        // Words typed on the page (see `typed`): only those the window still shows — one taken back with Undo is not sent.
        ...(() => {
          if (from) return {};
          const kept = typed.current.filter((w) => { const a = textSlotTarget(card, w.slot, w.page, w.blockId, { hi: w.hi }); if (!a) return false; const b = textSlotTarget(a.write(card, w.text), w.slot, w.page, w.blockId, { hi: w.hi }); return !!b && b.value === a.value; });
          return kept.length ? { words: kept.slice(-60) } : {};
        })(),
        // Photos changed by a tap (see `tapped`), where they are still on the card; the banner's, the logo, a page's top and the borrowed
        // ones go with their own part above.
        ...(() => {
          if (from) return {};
          const all = JSON.stringify(card);
          const kept = tapped.current.filter((w) => !/^(?:hero\.|header\.logo$|page\.photo$)/.test(w.slot) && !isPicPlace(w.slot) && all.includes(JSON.stringify(w.url)));
          return kept.length ? { photos: kept.slice(-60) } : {};
        })(),
        ...(from || touched.current.has("homeBlocks") ? { homeBlocks: ((from ?? card).pages.find((p) => p.slug === homeSlugOf(from ?? card))?.blocks ?? []).map((b) => b.id) } : {}),
        ...(adv?.palette?.key ? { advancedPalette: { key: adv.palette.key, ...(adv.palette.color ? { color: adv.palette.color } : {}), own: palNow.own === true, paint: palNow.paint === true } } : {}),
        ...(adv ? { advancedLook: { heading: (adv.fonts as { heading?: string } | undefined)?.heading, hero: adv.hero, shape: adv.shape, tone: (adv.palette as { tone?: string } | undefined)?.tone, ...((adv.palette as { corners?: boolean } | undefined)?.corners ? { corners: true } : {}), ...(Array.isArray(adv.order) ? { order: adv.order as string[] } : {}), ...(adv.sections && typeof adv.sections === "object" ? { sections: adv.sections as Record<string, string> } : {}), ...(adv.parts && typeof adv.parts === "object" ? { parts: adv.parts as Record<string, string> } : {}) } } : {}),
      } });
      if (!r.ok) { say("save", r.data.error ?? (hi ? "Save नहीं हुआ। दोबारा try करें।" : "Could not save.")); return; }
      setDirty(false); touched.current.clear(); typed.current = []; tapped.current = []; lastSaved.current = c; setHistReset((n) => n + 1); mixHold.current = false; setMixHeld(false);
      lookUse.saved(c.site, !!from);
      if (from) { setCard((cur) => (cur ? { ...cur, site: from.site, pages: orderHome(cur.pages, homeSlugOf(cur), (from.pages.find((p) => p.slug === homeSlugOf(from))?.blocks ?? []).map((b) => b.id)) } : from)); say("save", hi ? "↩️ पहले जैसा कर दिया।" : "↩️ Put back as it was.", false); }
      else { say("save", hi ? "✅ वेबसाइट सेव हो गई — लाइव लिंक पर दिखेगी।" : "✅ Website saved — it is live on your link.", false); if (before) setUndo(before); setLiveBox(true); setLiveQr(""); setLiveCopied(false); }
    } catch { say("save", hi ? "Internet नहीं है — दोबारा try करें।" : "No internet — please try again."); }
    finally { setBusy(""); }
  }
  // Letters & look and Top of page save by themselves a moment after a change (owner, 19 Nov 2026: "jo bhi edit kare saath ke saath save
  // kar de"); Undo on the bar puts the last one back. One try per change: a save that failed waits for the Save button, it is not hammered.
  // Which heading of a long part is open ("hero:2"); nothing chosen yet = the first one.
  const [foldAt, setFoldAt] = useState("");
  const foldIs = (id: string, first: boolean) => foldAt === id || (first && !foldAt.startsWith(`${id.split(":")[0]}:`));
  const foldTap = (id: string, first: boolean) => setFoldAt(foldIs(id, first) ? `${id.split(":")[0]}:none` : id);
  // One rule for the whole editor (master list #12, owner 24 Nov 2026 "do it"): a change shows in the window first and goes to
  // the real website only when Save is pressed. The two "save by itself" timers below stay in the code, switched off.
  const autoTried = useRef<Card | null>(null);
  const advOrderTouched = useRef(false);
  const saveRef = useRef(save);
  useEffect(() => { saveRef.current = save; });
  useEffect(() => {
    if (!AUTO_SAVE || !dirty || !open || busy || !card || mixHold.current || (tab !== "look" && tab !== "hero" && !(advOrderTouched.current && (tab === "text" || tab === "home"))) || autoTried.current === card) return;
    const t = setTimeout(() => { autoTried.current = card; void saveRef.current(); }, tab === "hero" ? 1800 : 900);
    return () => clearTimeout(t);
  }, [dirty, open, busy, card, tab]);

  // Text & pages and Buttons (the full editor, shown inside this page) go live by themselves as well, a moment after the last change
  // (owner, 19 Nov 2026: "jo bhi changes karte hain site par live dikhne chahiye"). The forms with their own Save button are left alone.
  useEffect(() => {
    if (!AUTO_SAVE || !embedDirty || !open || (tab !== "text" && tab !== "buttons" && tab !== "pages")) return;
    const t = setTimeout(() => { setNote(null); ownAfter.current = dirty; setSaveTick((n) => n + 1); }, 2500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one try per change: only a new "unsaved" from the editor starts it
  }, [embedDirty, open, tab]);

  async function copyLook() {
    if (!s?.hasCard || !refUrl.trim()) return;
    setBusy("ref"); setNote(null);
    try {
      const r = await api<{ ok?: boolean; site?: Card["site"]; error?: string }>("/api/site/status", { method: "PATCH", json: { card_id: s.cardId, reference: refUrl.trim() } });
      if (!r.ok || !r.data.site) { say("ref", r.data.error ?? (hi ? "वो website पढ़ी नहीं जा सकी।" : "Could not read that website.")); return; }
      if (card) setCard({ ...card, site: { ...(card.site ?? { enabled: true }), style: r.data.site.style, reference: r.data.site.reference } });
      // A Premium website wears its own design: the copied colours, letters and corners go onto it too (owner, 25 Oct 2026: "Copy the look
      // bhi kaam nahi kar raha" — it only changed the basic site). Saved with Save, like the rest.
      const st = r.data.site.style ?? {};
      // The website was LOOKED at (lib/site-reference.ts): the whole design follows it — its top, its sections and their order, its
      // colour, letters and corners (owner, 14 Dec 2026: "reference do to us tarah ki bane"). Shown in the preview; kept only on Save.
      const refCard = card ? { ...card, site: { ...(card.site ?? { enabled: true }), style: st, reference: r.data.site.reference } } : null;
      const refSpec = adv && refCard ? specFromRef(refCard) : null;
      if (refSpec && refCard) {
        const laid = orderHomeLike(refCard, refPlanOf(refCard)?.order ?? []);
        setCard({ ...laid, site: { ...laid.site!, advanced: refSpec as NonNullable<Card["site"]>["advanced"] } });
        touched.current.add("style"); touched.current.add("advanced");
        if (laid !== refCard) touched.current.add("homeBlocks");
        setDirty(true);
        say("ref", hi ? "✅ आपकी website उस website जैसी बना दी — ऊपर, sections का क्रम, रंग और अक्षर। Preview देखें; पसंद हो तो Save दबाएँ।" : "✅ Your website now follows that one — its top, the order of sections, colour and letters. See the preview; press Save to keep it.", false);
        return;
      }
      if (adv && card) {
        const head = FONT_PAIRS.find((f) => f.key === st.font)?.head;
        const shape = st.radius === "round" ? "pill" : st.radius === "sharp" ? "sharp" : st.radius === "soft" ? "soft" : undefined;
        const nextAdv = {
          ...adv,
          ...(st.palette ? { palette: { ...(adv.palette ?? {}), key: st.palette, ...(st.palette === "brand" && st.color ? { color: st.color } : {}) } } : {}),
          ...(head && (HEADING_FONTS as string[]).includes(head) ? { fonts: { ...((adv.fonts as object) ?? {}), heading: head } } : {}),
          ...(shape ? { shape } : {}),
        };
        setCard({ ...card, site: { ...(card.site ?? { enabled: true }), style: st, reference: r.data.site.reference, advanced: nextAdv as NonNullable<Card["site"]>["advanced"] } });
        touched.current.add("style"); touched.current.add("advanced");
        setDirty(true);
      }
      say("ref", hi ? "✅ उस वेबसाइट का लुक कॉपी हो गया — ऊपर preview देखें।" : "✅ Copied that website's look — see the preview above.", false);
    } catch { say("ref", hi ? "Internet नहीं है — दोबारा try करें।" : "No internet — please try again."); }
    finally { setBusy(""); }
  }
  /** A banner photo, kept wide. The editor used to send every banner as a "logo" (600 px at most), which looked blurred on a full-width
   *  banner (found while building the Banner panel, 15 Dec 2026). A PNG keeps its see-through parts; anything else becomes a JPEG. */
  async function bannerUpload(file: File): Promise<string | null> {
    return /png|gif|svg|webp/i.test(file.type)
      ? uploadImage(await compressToFile(file, "banner.png", 1600, 0.9, "png"), "banner")
      : uploadImage(await compressToFile(file, "banner.jpg", 1600, 0.9, "jpeg"), "wide");
  }
  /** The photo's width in pixels, 0 when the browser cannot read it. */
  async function widthOf(file: File): Promise<number> {
    try { const b = await createImageBitmap(file); const w = b.width; b.close(); return w; } catch { return 0; }
  }
  const SMALL = (w: number) => (hi ? `यह photo छोटी है (${w} px चौड़ी) — बड़े banner पर धुँधली दिख सकती है। 1600 px या ज़्यादा चौड़ी photo सबसे अच्छी।` : `This photo is small (${w} px wide) — it may look blurred on a big banner. 1600 px or wider is best.`);
  async function upload(file: File | null, kind: "hero" | "logo" | "head" | "phone") {
    if (!file) return; setBusy(kind); setNote(null);
    const failed = hi ? "Photo upload नहीं हुई। दोबारा try करें।" : "Could not upload the photo. Please try again.";
    const at = kind === "head" ? "save" : kind;
    try {
      const w = kind === "logo" ? 0 : await widthOf(file);
      const u = kind === "logo" ? await uploadImage(await compressToFile(file, "logo.png", 800, 1, "png"), "logo") : await bannerUpload(file);
      if (!u) { say(at, failed); return; }
      // (the part to keep in view was chosen on the photo that is gone; the server reads the new one on Save)
      if (kind === "hero") setHero({ imageUrl: u, focus: undefined, focusOwn: undefined }); else if (kind === "head") setHead(curSlug, { photo: u, noPhoto: false }); else if (kind === "phone") { touched.current.add("banner"); setCard((now) => (now ? { ...now, site: { ...(now.site ?? { enabled: true }), banner: { ...(now.site?.banner ?? {}), phone: u } } } : now)); setDirty(true); focus({ top: true }); } else set({ logoUrl: u });
      if (w > 0 && w < (kind === "phone" ? 700 : 1000)) say(at, SMALL(w), false);
    } catch { say(at, failed); }
    finally { setBusy(""); }
  }
  /** "Replace" beside a banner's "which part to keep" (owner, 15 Dec 2026: "left/right kar sakte hain, par replace ke liye doosri jagah
   *  jaana padta hai"): a new photo for THAT banner, from the phone — the Change photos screen stays as the other way. */
  async function replaceBanner(i: number, file: File | null) {
    if (!file) return; setBusy("hero"); setNote(null);
    const failed = hi ? "Photo upload नहीं हुई। दोबारा try करें।" : "Could not upload the photo. Please try again.";
    try {
      const w = await widthOf(file);
      const u = await bannerUpload(file);
      if (!u) { say("hero", failed); return; }
      const h = site.hero ?? { headline: "", sub: "" };
      if (i >= 0) setHero({ slides: (h.slides ?? []).map((x, j) => (j !== i ? x : { ...x, imageUrl: u, focus: undefined, focusOwn: undefined })) });
      else setHero({ imageUrl: u, focus: undefined, focusOwn: undefined });
      if (w > 0 && w < 1000) say("hero", SMALL(w), false);
    } catch { say("hero", failed); }
    finally { setBusy(""); }
  }
  async function aiHeroPhoto() {
    if (!s?.hasCard) return;
    if (!access.active) { setUnlock(true); return; }
    if (!(await confirmSheet({ title: hi ? `Website के ऊपर की नई AI photo बनाएँ? ${SITE_PHOTO_CREDITS} credits लगेंगे` : `Make a new AI photo for the top of your website for ${SITE_PHOTO_CREDITS} credits?`, ok: hi ? "बनाएँ" : "Make it", hi }))) return;
    setBusy("aiphoto"); setNote(null);
    try {
      const r = await api<{ ok?: boolean; url?: string; error?: string }>("/api/site/photo", { method: "POST", json: { card_id: s.cardId, slot: "hero" } });
      if (!r.ok || !r.data.url) { say("ai", r.data.error ?? (hi ? "Photo नहीं बन पाई। दोबारा try करें।" : "Could not make the photo.")); return; }
      setHero({ imageUrl: r.data.url }); say("ai", hi ? "✅ वेबसाइट के ऊपर नई AI photo लग गई।" : "✅ New AI photo added to the top of your website.", false);
    } catch { say("ai", hi ? "Internet नहीं है — दोबारा try करें।" : "No internet — please try again."); }
    finally { setBusy(""); }
  }

  if (!s || !card) return err ? (
    <div className="py-20 grid place-items-center gap-3 text-center">
      <p className="font-semibold">{err}</p>
      <button type="button" onClick={() => load()} className="inline-flex items-center gap-2 rounded-xl grad-brand px-5 py-3 text-base font-semibold text-white"><RefreshCw className="h-5 w-5" /> Try again</button>
    </div>
  ) : s && !s.hasCard && siteMaking ? (
    <div className="mx-auto max-w-md py-12"><SiteMakingNote hi={hi} /></div>
  ) : s && !s.hasCard && siteMaking === false ? (
    <div className="py-20 grid place-items-center gap-3 text-center">
      {/* The same words as Card & Website: the website is made first and the card from it. */}
      <p className="text-sm text-muted">{hi ? "पहले अपनी website बनाएँ। card उसी से बन जाता है।" : "Make your website first. Your card is made from it."}</p>
      <Link href="/poster/card/build?make=1" className="inline-block rounded-xl grad-brand px-4 py-2.5 text-sm font-semibold text-white">{hi ? "मेरी website बनाएँ →" : "Make my website →"}</Link>
    </div>
  ) : <div className="py-24 grid place-items-center"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
  if (!s.hasCard) return null;

  // Everything about the website on this one page (owner, 25 Oct 2026: "saari cheez yahi par"), in four groups.
  // Everything about the website on this one page (owner, 25 Oct 2026: "saari cheez yahi par"), in four groups. Each part says
  // what it changes and where it shows (card + website, or the website only).
  type TabDef = { key: Tab; label: string; Icon: typeof Palette; sub: string; scope: Scope };
  const RAW_GROUPS: { key: string; label: string; Icon: typeof Palette; tabs: TabDef[] }[] = [
    { key: "design", label: hi ? "डिज़ाइन" : "Design", Icon: Paintbrush, tabs: [
      { key: "look", label: hi ? "अक्षर और look" : "Letters & look", Icon: Palette, sub: hi ? "अक्षर, background, कोने — और पसंद की site का look" : "Letters, background, corners — and copy a look you like", scope: "site" },
      { key: "header", label: "Header & menu", Icon: Menu, sub: "The strip on top: its design, logo, menu, dropdowns and button", scope: "site" },
      { key: "hero", label: hi ? "ऊपर का हिस्सा" : "Top of page", Icon: ImageIcon, sub: hi ? "बड़ी heading, banners और ऊपर की photo" : "The big heading, the banners and the top photo", scope: "site" },
    ] },
    { key: "content", label: hi ? "सामग्री" : "Content", Icon: Camera, tabs: [
      { key: "text", label: hi ? "Text और pages" : "Text & pages", Icon: FileText, sub: hi ? "किसी भी page के शब्द बदलें, नया page जोड़ें" : "Change any page's words, add a new page", scope: "both" },
      { key: "gallery", label: hi ? "Gallery: photos और videos" : "Gallery: photos & videos", Icon: Images, sub: hi ? "हर program / event का album: जगह, State, तारीख, और YouTube videos" : "Albums for each program or event — place, state, date — and YouTube videos", scope: "both" },
      { key: "photos", label: hi ? "Banners और photos" : "Banners & photos", Icon: Camera, sub: hi ? "ऊपर के banners और परिचय की photo" : "Banners on top and the About picture", scope: "both" },
      { key: "products", label: hi ? "Products और दाम" : "Products & prices", Icon: Package, sub: hi ? "Products जोड़ें, दाम बदलें, photo लगाएँ" : "Add products, change prices, add photos", scope: "both" },
      { key: "about", label: hi ? "परिचय और logo" : "About & logo", Icon: BookUser, sub: hi ? "आपके बारे में कुछ लाइनें, logo" : "A few lines about you, your logo", scope: "both" },
      { key: "details", label: hi ? "आप क्या देते हैं" : "What you offer", Icon: ListChecks, sub: hi ? "आपका काम और लोग आपको क्यों चुनते हैं" : "Your work and why people choose you", scope: "both" },
      { key: "reviews", label: hi ? "Reviews" : "Reviews", Icon: Star, sub: hi ? "ग्राहकों के reviews और Google review link" : "Customer reviews and the Google review link", scope: "both" },
    ] },
    { key: "contact", label: hi ? "संपर्क" : "Contact", Icon: Phone, tabs: [
      { key: "you", label: hi ? "नाम, number, photo" : "Name, number, photo", Icon: User, sub: hi ? "Poster पर भी बदलेगा" : "Also changes on your posters", scope: "both" },
      { key: "where", label: hi ? "समय और पता" : "Timings & address", Icon: Clock, sub: hi ? "शहर, पता, map pin, खुलने का समय" : "City, address, map pin, opening hours", scope: "both" },
      { key: "links", label: hi ? "UPI और social" : "UPI & social", Icon: Wallet, sub: hi ? "ताकि लोग pay और follow कर सकें" : "So people can pay you and follow you", scope: "both" },
      { key: "buttons", label: hi ? "Buttons (जोड़ें / हटाएँ)" : "Buttons (add / remove)", Icon: MousePointerClick, sub: hi ? "Call, WhatsApp, Email, Map … जोड़ें, हटाएँ, क्रम बदलें" : "Call, WhatsApp, Email, Map … add, remove, reorder", scope: "both" },
    ] },
    { key: "settings", label: hi ? "Settings" : "Settings", Icon: Settings, tabs: [
      { key: "offer", label: hi ? "Offer / pop-up" : "Offer / pop-up", Icon: Megaphone, sub: hi ? "ऊपर की लाइन, pop-up, banner का offer tag" : "A line on top, a pop-up, the banner's offer tag", scope: "both" },
      { key: "website", label: hi ? "Website ON/OFF और Premium" : "Website on/off & Premium", Icon: Sparkles, sub: hi ? "Computer पर website दिखे या नहीं; Premium design" : "Show the website on computers; the Premium design", scope: "site" },
      { key: "trade", label: hi ? "Business का नाम और काम" : "Business name & type", Icon: Store, sub: hi ? "आपके business का नाम और काम" : "Your business name and what you do", scope: "both" },
    ] },
    { key: "more", label: hi ? "और" : "More", Icon: Settings, tabs: [
      { key: "home", label: hi ? "हिस्से" : "Sections", Icon: ListOrdered, sub: hi ? "Home page के हिस्सों का क्रम — दिखाएँ या छुपाएँ" : "Order of the home page parts — show or hide each", scope: "site" },
      { key: "pages", label: hi ? "Pages" : "Pages", Icon: Files, sub: hi ? "Website पर कौन से pages दिखें" : "Which pages show on the website", scope: "site" },
      { key: "seo", label: hi ? "Google SEO" : "Google SEO", Icon: Search, sub: hi ? "अपने शहर में Google पर मिलें" : "Be found on Google in your city", scope: "site" },
      { key: "domain", label: hi ? "अपना web address" : "Own web address", Icon: Globe, sub: hi ? "www.yourshop.com" : "www.yourshop.com", scope: "site" },
    ] },
  ];
  // Five plain groups (master list #29, 24 Nov 2026 — https://claude.ai/artifact/UJXzJBJjKAssCmCsQGGB3u): the parts are the same,
  // only sorted by what a shop owner looks for: the design, the sections and their words, the photos, the shop's details, settings.
  // The business's own word for what it sells ("Menu", "Treatments", "Products"), as its website says it.
  const tradeWord = catalogLabel(recipeFor(card.seo?.categoryKey ?? "").catalog, "en");
  // The Products / Services panel (catalog-panel.tsx): what the card holds, and the window brought to that section.
  const catBlocks = card.pages.filter((p) => !p.hidden).flatMap((p) => p.blocks.map((b) => ({ b, page: p.label })));
  const catServices = catBlocks.flatMap(({ b, page }) => (b.kind === "services" ? [{ id: b.id, title: (b.title ?? "").trim(), n: b.items.length, page }] : []));
  const catCount = { products: catBlocks.reduce((n, { b }) => n + (b.kind === "product" ? b.items.length : 0), 0), services: catServices.reduce((n, b) => n + b.n, 0) };
  const catTitle = textSlotTarget(card, "services.title");
  /** The page that lists everything (the "full list page"): a shown page, not Home, holding the products or services. */
  const catListPage = card.pages.find((p) => !p.hidden && !(card.site?.hidden ?? []).includes(p.slug) && p.slug !== homeSlugOf(card) && pageRole(card, p) === "catalogue");
  const showCatalog = () => {
    // The place already chosen (a tap on that section, or the part's own place) stays; only with none, the Home page's section.
    const sy = pin.current?.sync ?? partPlace("products") ?? { text: "", page: "home", sec: "services" };
    // eslint-disable-next-line react-hooks/purity -- runs on a tap (a step of the guide), never while drawing
    pin.current = { sync: sy, at: Date.now() }; setSync({ ...sy });
  };
  /** A part's name and line in the screen's language. */
  const lab = (k: string): [string, string] => (hi ? LABEL_HI[k] ?? LABEL[k] : LABEL[k]);
  const allTabs = RAW_GROUPS.flatMap((g) => g.tabs).map((t) => (LABEL[t.key] ? { ...t, label: t.key === "products" && tradeWord ? tradeWord.charAt(0).toUpperCase() + tradeWord.slice(1) : lab(t.key)[0], sub: t.key === "products" ? (hi ? "चीज़ें, दाम और उनकी photos" : "Items, prices and their photos") : lab(t.key)[1] } : t));
  const tabsOf = (...ks: Tab[]) => ks.map((k) => allTabs.find((t) => t.key === k)).filter((t): t is TabDef => !!t);
  const GROUPS: { key: Group; label: string; Icon: typeof Palette; tabs: TabDef[] }[] = [
    { key: "content", label: "Sections", Icon: ListOrdered, tabs: tabsOf("hero", "text", "products", "gallery", "about", "details", "reviews", "photos", "home") },
    { key: "design", label: "Design", Icon: Paintbrush, tabs: tabsOf("look", "header") },
    { key: "contact", label: "Business info", Icon: Store, tabs: tabsOf("you", "where", "links", "buttons") },
    { key: "settings", label: "Settings", Icon: Settings, tabs: tabsOf("trade", "offer", "pages", "seo", "domain", "website") },
  ];
  const TABS = GROUPS.find((g) => g.key === group)!.tabs;
  /** What the search box on top can open: every part of the four tabs. */
  const findParts = GROUPS.flatMap((g) => g.tabs.map((t) => ({ key: t.key as string, label: t.label, sub: t.sub, group: g.label, Icon: t.Icon })));
  /** The one page "All pages & text" is open for, while it is still on the card. */
  const soloText = tab === "text" && textPage ? card.pages.find((p) => p.slug === textPage) : undefined;
  const pick = (t: Tab) => { setNote((n) => (n?.k === "save" ? n : null)); setEmbedView(null); setSync(null); setTextPage(""); setTab(t); };
  // "+ Add section": the page editor opens with its "Add section" list already open (atBlock "__add").
  const embedSrc = tab === "text" && atBlock === "__page" ? `${EMBED.text!(s.cardId)}&addpage=1` : tab === "text" && atBlock === "__add" ? `${EMBED.text!(s.cardId)}&add=${encodeURIComponent(curSlug)}${addReq ? `&addkind=${addReq.kind}&after=${encodeURIComponent(addReq.after)}&n=${addReq.n}` : ""}` : tab === "text" && atBlock ? `${EMBED.text!(s.cardId)}&block=${encodeURIComponent(atBlock)}` : tab === "text" && soloText ? `${EMBED.text!(s.cardId)}&page=${encodeURIComponent(soloText.slug)}` : EMBED[tab]?.(s.cardId);
  // A screen of its own (Products, Timings & address …), shown inside this page: below the part's heading, or inside the Products /
  // Services panel's second step.
  // A staff login: the set-up screens fill themselves from the owner's own account, which a staff login does not have; saving one there
  // would write empty words over the website. They stay the owner's.
  const embedPane = isStaff && embedSrc?.startsWith("/poster/onboard") ? (
    <p className="rounded-xl bg-surface2 p-4 text-sm text-muted">{hi ? "ये जानकारी सिर्फ़ मालिक अपने login से बदल सकते हैं।" : "Only the owner can change this, from their own login."}</p>
  ) : embedSrc ? (
    <EmbedPane key={embedN} src={embedSrc} title={TABS.find((t) => t.key === tab)?.label ?? ""} saveTick={saveTick} onSync={onEmbedSync}
          // The full editor inside ("All pages & text", "Contact buttons") posts its card from its first moment — a blank "Your Name /
          // Good work, done properly" card while it is still loading — and "not saved" with it: the window showed that blank site and the
          // bar said "Unsaved changes" every time the screen opened (owner, 25 Nov 2026: "ye page beech beech me kaise aa jata hai?").
          // Only this website's own card is shown, and "not saved" counts only once it has arrived.
          onLive={(v) => { if (!card || v.card?.id !== card.id) return; embedReal.current = true; setEmbedView(v); }}
          onDirty={(d) => { if (d && (tab === "text" || tab === "buttons") && !embedReal.current) return; setEmbedDirty(d); }}
          onSaved={() => { setEmbedDirty(false); setEmbedView(null); if (ownAfter.current) { ownAfter.current = false; void save().then(() => refresh()); } else void refresh(); say("save", hi ? "✅ Save हो गया — website पर live है।" : "✅ Saved — it is live on your website.", false); }}
          onError={(t) => { ownAfter.current = false; say("save", t); }}
          onDone={(saved) => { setEmbedView(null); if (saved) { setSavedTab(tab); void refresh(); setTimeout(() => setSavedTab(""), 4000); } }} />
  ) : null;
  const siteOn = !!(s.site?.enabled ?? card.site?.enabled);
  async function setEnabled(on: boolean) {
    if (!s?.hasCard) return;
    setBusy("enabled"); setNote(null);
    try {
      const r = await api<{ error?: string }>("/api/site/status", { method: "PATCH", json: { card_id: s.cardId, enabled: on } });
      if (!r.ok) { say("ref", r.data?.error || (hi ? "Save नहीं हुआ — दोबारा try करें।" : "Could not save. Try again.")); return; }
      await refresh();
    } catch { say("ref", hi ? "Internet नहीं है — दोबारा try करें।" : "No internet — please try again."); }
    finally { setBusy(""); }
  }
  const customDomain = (s as { customDomain?: string }).customDomain ?? "";

  /** Back to the list of parts (asks first when the open part has a change not saved). */
  /** Open one part (from the list or a ✏️ in the preview). */
  const openPart = (key: string) => {
    embedReal.current = false;
    pin.current = null;   // sheetOpen pins again right after, when the part is opened from a section's sheet
    const g = GROUPS.find((x) => x.tabs.some((t) => t.key === key));
    if (!g) return false;
    if (embedDirty && key !== tab && !window.confirm(hi ? "बदलाव save नहीं हुआ। छोड़ दें?" : "Your change is not saved. Leave it?")) return false;
    setEmbedDirty(false); setAtBlock(""); setCatAt(""); setGroup(g.key); pick(key as Tab); setOpen(true); window.scrollTo({ top: 0 });
    // "Home banner" opened from anywhere is the Home page's; another page's banner is opened with openBanner (which sets the page after this).
    if (key === "hero") setViewPage("");
    // The window goes to what this part changes, on whichever page it lives (owner, 19 Nov 2026: Products opened and the window showed
    // another section): the first section of that kind on the card — its page, its heading, else its first line.
    const at = partPlace(key);
    if (at) setSync(at);
    return true;
  };
  /** The Banner panel on one page's banner (Home, or the top of another page): the panel and the window both go to that page. */
  const openBanner = (slug: string) => {
    if (!openPart("hero")) return;
    const home = !card || !canPages || slug === homeSlugOf(card);
    sheetFocus.current = null; setSheet(null); pin.current = null;
    setViewPage(home ? "" : slug); setSync({ text: "", page: home ? "home" : slug }); focusAsk.current = { top: true };
  };
  /** The window goes to the top of the page it shows (the header, the banner): asked by a panel's guide on every step. */
  const previewTop = () => { const f = { top: true }; lastFocus.current = f; try { frame.current?.contentWindow?.postMessage({ type: "preview-focus", key: PREVIEW_KEY, ...f }, window.location.origin); } catch { /* ignore */ } };
  /** The window brings up one of the sliding banners (the one being edited) and stays on it; asked again once the change is drawn. */
  const showSlide = (i: number) => { const go = () => { try { frame.current?.contentWindow?.postMessage({ type: "preview-slide", key: PREVIEW_KEY, i }, window.location.origin); } catch { /* ignore */ } }; go(); setTimeout(go, 500); setTimeout(go, 1200); };
  /** The row of pages on top of the Banner panel (Home · About · …): one panel for every page's banner. */
  const pageBar = canPages && card ? <BannerPageBar hi={hi} pages={visiblePages.map((p) => ({ slug: p.slug, label: p.label || p.slug }))} current={curSlug} onPick={openBanner} /> : undefined;
  /** "Use this look on all pages": every other page takes this page's shape, position, size and height (lib/site-banner.ts). */
  const lookOnAll = async () => {
    if (!card) return;
    if (!(await confirmSheet({ title: hi ? "बाकी सभी pages को इस page जैसा करें?" : "Make every other page look like this one?", body: hi ? "बाकी सभी pages इस page का रूप, शब्दों की जगह, size और ऊँचाई ले लेंगे। उनके नाम, photo और बटन वैसे ही रहेंगे। करें?" : "Every other page takes this page's shape, word position, size and height. Their names, photos and buttons stay. Go ahead?", hi }))) return;
    const next = spreadHeadLook(card.pages, curSlug, homeSlugOf(card));
    next.forEach((p, i) => { if (p !== card.pages[i]) touched.current.add(`head:${p.slug}`); });
    setNote((n) => (n?.k === "save" ? null : n)); setCard({ ...card, pages: next }); setDirty(true);
  };

  /** Where a part's content sits on the website: { page, text (the section's heading), alt (its first lines) }; null = leave it to the part's own rule. */
  function partPlace(key: string): Sync | null {
    if (!card) return null;
    // Home kept in one list (every design of a new website): the section of that list this part fills.
    const own = keyRows.length ? rowOfForm(card, keyRows, key === "photos" ? "gallery" : key) : undefined;
    if (own && !["hero", "home", "text", "pages", "buttons"].includes(key)) return { text: "", page: "home", wsec: own.key };
    const KINDS: Record<string, string[][]> = {
      products: [["product"], ["table"], ["services"]], reviews: [["testimonials"]], about: [["about"]], details: [["services"], ["highlights"]],
      where: [["hours", "location"]], photos: [["gallery", "image", "carousel"]], gallery: [["gallery"], ["image", "carousel"]],
    };
    if (["you", "trade", "look", "hero", "offer", "website"].includes(key)) return { text: "", page: "home" };
    const tries = KINDS[key];
    if (!tries) return null;
    // A Premium home page has its own section for each of these (data-sec): the surest place when the page shown is Home.
    const SEC: Record<string, string> = { products: "services", details: "services", reviews: "proof", about: "about", where: "visit", photos: "gallery", gallery: "gallery" };
    const pages = card.pages.filter((p) => !p.hidden && !(card.site?.hidden ?? []).includes(p.slug));
    for (const kinds of tries) for (const pg of pages) for (const b of pg.blocks) {
      if (!kinds.includes(b.kind) || isEmptyBlock(b)) continue;
      const alt: string[] = [];
      const first = "items" in b && Array.isArray(b.items) ? (b.items[0] as unknown) : null;
      if (typeof first === "string") alt.push(first);
      else if (first && typeof first === "object") { const o = first as { name?: string; q?: string; title?: string; text?: string }; for (const v of [o.name, o.q, o.title, o.text]) if (v && v.trim()) alt.push(v.trim()); }
      if (b.kind === "about" && (b.body ?? "").trim()) alt.push((b.body ?? "").trim().split(/[.\n]/)[0].slice(0, 60));
      return { blk: b.id, ...(pg.slug === "home" || !pg.slug ? { sec: SEC[key] } : {}), text: ("title" in b ? b.title ?? "" : "").trim(), page: pg.slug, alt: alt.map((x) => x.replace(/^[^\p{L}\p{N}]+/u, "").slice(0, 60)).filter(Boolean).slice(0, 3) };
    }
    return null;
  }
  const toList = async () => {
    if (embedDirty && !(await confirmSheet({ title: hi ? "बदलाव save नहीं हुआ" : "Your change is not saved", body: hi ? "बिना save किए वापस जाएँ?" : "Go back without saving?", ok: hi ? "बिना save छोड़ें" : "Leave without saving", cancel: hi ? "यहीं रहें" : "Stay here", hi }))) return;
    setEmbedDirty(false); setEmbedView(null); setOpen(false); pin.current = null; window.scrollTo({ top: 0 });
  };
  /** A step of "Contact" (CONTACT_STEPS), or back to the list after the last one. */
  const contactGo = (k?: Tab) => { if (k) openPart(k); else void toList(); };
  const unsaved = dirty || embedDirty;
  /** The tab that holds what is open (a part's own screen, a section's sheet), else the one picked. */
  const curTab: RTab = open ? ({ content: "sections", design: "design", contact: "info", settings: "settings" } as Record<string, RTab>)[group] ?? rtab : sheetOn ? "sections" : rtab;
  const goTab = async (k: RTab) => {
    if (open) {
      if (embedDirty && !(await confirmSheet({ title: hi ? "बदलाव save नहीं हुआ" : "Your change is not saved", body: hi ? "बिना save किए वापस जाएँ?" : "Go back without saving?", ok: hi ? "बिना save छोड़ें" : "Leave without saving", cancel: hi ? "यहीं रहें" : "Stay here", hi }))) return;
      setEmbedDirty(false); setEmbedView(null); setOpen(false); pin.current = null;
    }
    if (sheet) { sheetFocus.current = null; setSheet(null); }
    setMore(true); setRtab(k); window.scrollTo({ top: 0 });
  };
  /** The short first screen is showing: no part or section open, "More options" not picked. */
  const simple = !open && !sheetOn && !more;
  const liveUrl = `${s.url}?view=site`;
  const doSave = () => { if (embedDirty) { setNote(null); ownAfter.current = dirty; setSaveTick((n) => n + 1); } else if (dirty) void save(); };
  const doBack = async () => {
    if (open) { void toList(); return; }
    if (sheetOn) { sheetClose(); return; }
    if (unsaved && !(await confirmSheet({ title: hi ? "बदलाव save नहीं हुआ" : "Your change is not saved", body: hi ? "बिना save किए यहाँ से जाएँ?" : "Leave without saving?", ok: hi ? "बिना save छोड़ें" : "Leave without saving", cancel: hi ? "यहीं रहें" : "Stay here", hi }))) return;
    goBack(router, "/poster/site");
  };
  const doSwitch = async (to: "card" | "site") => {
    if (to === "site") return;
    if (unsaved && !(await confirmSheet({ title: hi ? "बदलाव save नहीं हुआ" : "Your change is not saved", body: hi ? "बिना save किए Card पर जाएँ?" : "Go to the Card without saving?", ok: hi ? "बिना save छोड़ें" : "Leave without saving", cancel: hi ? "यहीं रहें" : "Stay here", hi }))) return;
    rememberEdit(to); router.replace(editHref(to, open ? tab : ""));
  };
  return (
    // Computer (lg): the live preview stays on the left, tall and sticky; the controls on the right (app shell, 1 Nov 2026).
    <div className="space-y-3 pb-4 lg:grid lg:grid-cols-[minmax(0,1fr)_420px] lg:items-start lg:gap-6 lg:space-y-0">
      <EditFocus />
      {/* Paused / being made / Premium being prepared — said here since the Card & Website page became a door (29 Dec 2026). */}
      <SiteStatusStrip site={s.site} hi={hi} className="lg:col-span-2" />
      {/* A photo tapped in the website window is replaced from here (round 2: the phone's photos or camera). */}
      <input ref={slotPhotoInput} type="file" accept="image/*" hidden aria-hidden tabIndex={-1} onChange={(e) => { void slotPhotoFile(e.target.files?.[0] ?? null); e.target.value = ""; }} />
      {/* 🪄 for one line of the page (round 3): quick asks or the owner's own words → three versions → ✓ keeps one. */}
      {slotAi && (
        <div className="fixed inset-x-0 bottom-0 z-[80] mx-auto max-w-lg rounded-t-2xl border border-border bg-surface p-4 shadow-2xl" role="dialog" aria-label={hi ? "AI से बदलें" : "Change with AI"}>
          <div className="mb-2 flex items-center gap-2">
            <p className="flex-1 text-sm font-semibold text-ink">✨ {hi ? "AI से बदलें" : "Change with AI"} · <span className="text-muted">{(() => { const d0 = slotDef(slotAi.slot); return d0 ? (hi ? d0.hi : d0.en) : slotAi.slot; })()}</span></p>
            <button type="button" onClick={() => setSlotAi(null)} aria-label={hi ? "बंद करें" : "Close"} className={IB}><X className="h-4 w-4" /></button>
          </div>
          <p className="mb-3 line-clamp-3 rounded-lg bg-surface2 px-3 py-2 text-[13px] text-muted">{slotAi.words || (hi ? "(अभी खाली)" : "(empty now)")}</p>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {SLOT_AI_QUICK.map((q) => <button key={q.en} type="button" disabled={slotAi.busy} onClick={() => void slotAiRun(q.ask)} className="rounded-full border border-border px-3 py-1.5 text-[12px] font-semibold text-ink hover:bg-surface2 disabled:opacity-50">{hi ? q.hi : q.en}</button>)}
          </div>
          <form className="mb-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); const v = new FormData(e.currentTarget).get("ask"); void slotAiRun(String(v ?? "")); }}>
            <input name="ask" placeholder={hi ? "अपने शब्दों में बताइए क्या बदलना है" : "Say in your words what to change"} className="min-w-0 flex-1 rounded-xl border border-border bg-surface px-3 py-2 text-sm" />
            <button type="submit" disabled={slotAi.busy} className="shrink-0 rounded-xl grad-brand px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{hi ? "बनाएँ" : "Write"}</button>
          </form>
          {slotAi.busy && <p className="flex items-center gap-2 text-sm text-muted"><LoaderCircle className="h-4 w-4 animate-spin" /> {hi ? "तीन version बन रहे हैं…" : "Writing three versions…"}</p>}
          {slotAi.err && <p className="text-sm text-danger">{slotAi.err}</p>}
          {!!slotAi.options?.length && (
            <ul className="space-y-2">
              {slotAi.options.map((o, i) => (
                <li key={i} className="flex items-start gap-2 rounded-xl border border-border p-2.5">
                  <p className="min-w-0 flex-1 text-sm text-ink">{o}</p>
                  <button type="button" onClick={() => { slotText(slotAi.slot, o, slotAi.page, slotAi.blockId); setSlotAi(null); }} className="shrink-0 rounded-lg grad-brand px-2.5 py-1.5 text-xs font-semibold text-white">✓ {hi ? "यही रखें" : "Use this"}</button>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-[11px] text-muted">{hi ? "AI सिर्फ़ यही लाइन बदलता है; नंबर, दाम, फ़ोन कभी नहीं बनाता। Save से website पर जाएगा।" : "The AI changes only this line and never makes up numbers, prices or phones. It goes live with Save."}</p>
        </div>
      )}
      {/* ---- Top bar (final review, 24 Nov 2026): where you are, whether it is live, the view, Undo / Redo and one Save — always here.
          On a laptop (1280px, the app menu at the side) the bar is one row: "Undo save" and "View site" are icons there, their words
          come at 1536px — Save had dropped alone onto a second row (seen in the live editor, 23 Dec 2026). ---- */}
      <div ref={topBar} className="sticky z-30 -mx-4 border-b border-border bg-surface/95 px-3 py-2 backdrop-blur lg:col-span-2 lg:mx-0 lg:rounded-2xl lg:border lg:px-4 lg:shadow-[0_1px_2px_rgba(16,24,40,0.06),0_12px_28px_-10px_rgba(16,24,40,0.18)]" style={{ top: "calc(env(safe-area-inset-top) + var(--help-banner, 0px))" }}>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={doBack} aria-label={open ? "Back to the list" : "Back"} title={open ? "Back to the list" : "Back"} className={TB}><ChevronLeft className="h-5 w-5" /></button>
          <div className="min-w-[72px] flex-1 sm:min-w-[100px] lg:pr-2">
            <p className="text-sm font-bold leading-tight text-ink">Website</p>
            <a href={liveUrl} target="_blank" rel="noreferrer" className={`flex min-w-0 items-center gap-1 text-[11px] font-semibold ${siteOn ? "text-good" : "text-muted"}`}><span className={`h-1.5 w-1.5 shrink-0 rounded-full ${siteOn ? "bg-good" : "bg-muted"}`} /><span className="truncate">{siteOn ? "Live" : "Off"} · {liveUrl.replace(/^https?:\/\//, "").replace(/\?view=site$/, "")}</span></a>
          </div>
          <div className="order-last flex w-full items-center gap-2 overflow-x-auto sm:order-none sm:w-auto">
            <Seg value={"site" as "card" | "site"} options={[["card", "Card"], ["site", "Website"]] as const} onChange={doSwitch} label="Card or website" />
            <Seg value={phoneView ? "phone" : "computer"} options={[["computer", "Computer"], ["phone", "Phone"]] as const} onChange={(v) => setPhoneView(v === "phone")} label="Preview size" />
            <a href={unsaved ? `/preview/site?k=${PREVIEW_KEY}` : liveUrl} target="_blank" rel="noreferrer" className={`${TBW} sm:hidden`}><ExternalLink className="h-3.5 w-3.5" /> View site</a>
          </div>
          <button type="button" onClick={() => { lookUse.mark("undo"); history.undo(); }} disabled={!history.canUndo} aria-label="Undo" title="Undo" className={TB}><Undo2 className="h-4 w-4" /></button>
          <button type="button" onClick={() => { lookUse.mark("redo"); history.redo(); }} disabled={!history.canRedo} aria-label="Redo" title="Redo" className={TB}><Redo2 className="h-4 w-4" /></button>
          <span className={`hidden whitespace-nowrap text-[12px] font-medium xl:inline ${unsaved ? "text-[#b45309]" : "text-muted"}`}>{busy === "save" ? "Saving…" : unsaved ? (hi ? "Draft · अभी website पर नहीं" : "Draft · not on the website yet") : (hi ? "Website पर live ✓" : "Live on the website ✓")}</span>
          {/* Every earlier version of the card and website, kept by the database (0102) — the undo that outlives this page. */}
          {s.hasCard && <VersionHistory cardId={s.cardId} hi={hi} disabled={unsaved || busy === "save"} onRestored={() => { setUndo(null); setEmbedView(null); setEmbedDirty(false); setEmbedN((n) => n + 1); void load(s.cardId).then(() => say("save", hi ? "✅ पुराना version वापस आ गया — आज वाला भी “पुराने versions” में रखा है।" : "✅ The earlier version is back — today's is kept under Earlier versions.", false)); }} className={TB} />}
          {undo && !unsaved && <button type="button" onClick={() => void save(undo)} className={TBW.replace("inline-flex", "hidden sm:inline-flex")} title="Put back the website as it was before the last Save"><RotateCcw className="h-3.5 w-3.5" /> <span className="hidden 2xl:inline">Undo save</span></button>}
          <a href={unsaved ? `/preview/site?k=${PREVIEW_KEY}` : liveUrl} target="_blank" rel="noreferrer" className={TBW.replace("inline-flex", "hidden sm:inline-flex")} title="View site"><ExternalLink className="h-3.5 w-3.5" /> <span className="hidden 2xl:inline">View site</span></a>
          <button type="button" onClick={doSave} disabled={!unsaved || busy === "save"} className="h-9 shrink-0 rounded-lg bg-brand px-4 text-sm font-bold text-white shadow-sm transition hover:brightness-110 shadow-[0_2px_6px_rgba(16,24,40,0.25)] disabled:opacity-40 disabled:shadow-none">{busy === "save" ? "Saving…" : "Save"}</button>
        </div>
        <SaveToast note={note?.k === "save" ? { text: note.text, bad: note.bad } : null} />
      </div>

      {/* ---- Preview: the page chips above it, the real website renderer scaled to fit ---- */}
      <div className="sticky z-10 -mx-4 bg-surface px-4 pb-2 pt-2 lg:col-start-1 lg:row-span-[40] lg:mx-0 lg:bg-transparent lg:px-0 lg:pb-0 lg:pt-0" style={{ top: `calc(env(safe-area-inset-top) + var(--help-banner, 0px) + ${barH + 8}px)` }}>
        {!open && visiblePages.length > 1 && (
          <div className="mb-2 flex gap-1.5 overflow-x-auto pb-0.5" role="tablist" aria-label="Pages">
            {visiblePages.map((p) => { const home = p.slug === "home"; const on = home ? !viewPage : viewPage === p.slug; return <button key={p.slug} type="button" role="tab" aria-selected={on} onClick={() => { sheetFocus.current = null; setSheet(null); setViewPage(home ? "" : p.slug); }} className={`h-8 shrink-0 rounded-full border px-3 text-[12px] font-semibold shadow-sm transition ${on ? "border-brand bg-brand text-white" : "border-border bg-surface text-muted hover:text-ink"}`}>{p.label || p.slug}</button>; })}
            <button type="button" title="Add a new page" onClick={() => sheetOpen("text", "__page")} className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-dashed border-border px-3 text-[12px] font-semibold text-brand-ink"><Plus className="h-3.5 w-3.5" /> Page</button>
          </div>
        )}
        <div className="relative overflow-clip rounded-2xl border border-border bg-surface shadow-[0_1px_2px_rgba(16,24,40,0.06),0_12px_28px_-10px_rgba(16,24,40,0.18)]">
          <div ref={box} className={`pv-box overflow-hidden ${phoneView ? "bg-surface2" : "bg-white"} transition-[height] duration-300`} style={{ height: `var(--pv-h, ${pvHide ? "0px" : big ? "68svh" : "32svh"})` }}>
            <div className="relative mx-auto" style={{ width: Math.round(pvW * pvScale), height: boxH }}>
              <iframe ref={frame} title="Website preview" onLoad={() => { const f = lastFocus.current; if (f) setTimeout(() => { try { frame.current?.contentWindow?.postMessage({ type: "preview-focus", key: PREVIEW_KEY, ...f }, window.location.origin); } catch { /* ignore */ } }, 600); }} src={`/preview/site?k=${PREVIEW_KEY}&tap=1${previewPage ? `&page=${encodeURIComponent(previewPage)}` : ""}`} className="absolute left-0 top-0 origin-top-left" style={{ width: pvW, height: frameH, border: 0, transform: `scale(${pvScale})` }} />
            </div>
          </div>
          {pvHide
            ? <button type="button" onClick={() => setPvHide(false)} className="flex h-9 w-full items-center justify-center gap-1.5 text-[12px] font-semibold text-brand-ink lg:hidden"><Eye className="h-3.5 w-3.5" /> Show the preview</button>
            : <button type="button" onClick={() => { setBig(false); setPvHide(true); }} className="absolute bottom-2 left-2 z-10 inline-flex h-8 items-center gap-1 rounded-lg bg-black/60 px-2.5 text-[11px] font-semibold text-white backdrop-blur lg:hidden"><EyeOff className="h-3.5 w-3.5" /> Hide</button>}
          <button type="button" style={pvHide ? { display: "none" } : undefined} onClick={() => setBig((b) => !b)} className="absolute bottom-2 right-2 z-10 inline-flex h-8 items-center gap-1 rounded-lg bg-black/60 px-2.5 text-[11px] font-semibold text-white backdrop-blur lg:hidden">{big ? <><Minimize2 className="h-3.5 w-3.5" /> Smaller</> : <><Maximize2 className="h-3.5 w-3.5" /> Full screen</>}</button>
        </div>
      </div>

      <div className="space-y-3 pb-20 lg:col-start-2 lg:min-w-0 lg:pb-0">
      <div className="lg:hidden"><EditorFind hi={hi} parts={findParts} onPick={(k) => { openPart(k); }} /></div>
      {/* ---- The four tabs, always there whatever is open (owner, 24 Nov 2026); Back, Undo, Redo and Save are on the one top bar. On a
          computer the tabs stay at the top of this column while it scrolls; on a phone they sit at the foot of the screen. ---- */}
      <div className={`${simple ? "hidden lg:block" : ""} fixed bottom-0 left-1/2 z-30 w-full max-w-md -translate-x-1/2 border-t border-border bg-surface/95 px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur lg:sticky lg:bottom-auto lg:left-auto lg:top-[var(--bar-top)] lg:z-20 lg:max-w-none lg:translate-x-0 lg:rounded-2xl lg:border lg:p-2 lg:shadow-[0_1px_2px_rgba(16,24,40,0.06),0_12px_28px_-10px_rgba(16,24,40,0.18)]`} style={{ ["--bar-top" as string]: `${barH + 8}px` }}>
        {/* Search on top (owner, 21 Dec 2026): on a computer it stays with the tabs; on a phone the tabs are at the foot, so the box is the
            first thing of this column instead. */}
        <div className={`${simple ? "" : "mb-2"} hidden lg:block`}><EditorFind hi={hi} parts={findParts} onPick={(k) => { openPart(k); }} /></div>
        {!simple && <div role="tablist" aria-label="Editor" className="flex rounded-xl bg-surface2 p-1">
          {RTABS.map(([k, en, hin]) => { const l = hi ? hin : en; return <button key={k} type="button" role="tab" aria-selected={curTab === k} onClick={() => { void goTab(k); }} className={`flex-1 rounded-lg px-1 py-2 text-[12.5px] font-semibold transition ${curTab === k ? "bg-brand text-white shadow-[0_2px_6px_rgba(16,24,40,0.25)]" : "text-muted hover:text-ink"}`}>{k === "info" && !hi ? <><span className="sm:hidden">Info</span><span className="hidden sm:inline">{l}</span></> : l}</button>; })}
        </div>}
      </div>
      {s.cards.length > 1 && (
        <div className="space-y-1.5">
          <select value={s.cardId} onChange={(e) => { setNote(null); void load(e.target.value); }} className="w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-sm">
            {s.cards.map((c) => <option key={c.id} value={c.id}>{c.name} — /c/{c.username}</option>)}
          </select>
          {err && <p className="text-xs font-semibold text-danger">{err.startsWith("No internet") ? (hi ? "Internet नहीं है — दोबारा try करें।" : "No internet — please try again.") : err}</p>}
        </div>
      )}

      {liveBox && !dirty && !embedDirty && (() => { const link = `${s.url}?view=site`; return (
        <section className="space-y-2 rounded-2xl border border-good/40 bg-good/10 p-3">
          <div className="flex items-start justify-between gap-2"><p className="text-sm font-bold text-good"><span className="inline-flex items-center gap-1.5"><Check className="h-4 w-4" /> Your website is live</span></p><button type="button" aria-label={hi ? "बंद" : "Close"} onClick={() => setLiveBox(false)} className="-m-3 grid h-10 w-10 shrink-0 place-items-center text-muted"><X className="h-4 w-4" /></button></div>
          <p className="break-all rounded-lg bg-surface px-2.5 py-1.5 font-mono text-[12px]">{link.replace(/^https?:\/\//, "")}</p>
          <div className="flex flex-wrap gap-2">
            <a href={link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-xl grad-brand px-3 py-2 text-xs font-semibold text-white"><ExternalLink className="h-3.5 w-3.5" /> {hi ? "Website देखें" : "See the website"}</a>
            <button type="button" onClick={() => { void navigator.clipboard?.writeText(link).then(() => setLiveCopied(true)).catch(() => {}); }} className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2 text-xs font-semibold"><Copy className="h-3.5 w-3.5" /> {liveCopied ? (hi ? "कॉपी हो गया" : "Copied") : (hi ? "लिंक कॉपी" : "Copy link")}</button>
            <a href={`https://wa.me/?text=${encodeURIComponent(link)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-xl border border-[#25D366] bg-surface px-3 py-2 text-xs font-semibold text-[#128C7E]"><MessageCircle className="h-3.5 w-3.5" /> {hi ? "WhatsApp पर भेजें" : "Share on WhatsApp"}</a>
            <button type="button" onClick={() => { if (liveQr) { setLiveQr(""); return; } QRCode.toDataURL(link, { width: 320, margin: 1 }).then(setLiveQr).catch(() => setLiveQr("")); }} className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2 text-xs font-semibold"><QrCode className="h-3.5 w-3.5" /> QR</button>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element -- a data: URL made on this phone */}
          {liveQr && <img src={liveQr} alt="QR" className="h-40 w-40 rounded-lg border border-border bg-white p-1" />}
        </section>); })()}

      {/* ---- One section of the home page: edit its text and photo, pick its layout, move or hide it ---- */}
      {/* eslint-disable-next-line react-hooks/refs -- the picks and moves run on the tap, never while drawing */}
      {!open && sheet && adv && card && (() => {
        const i = homeRows.findIndex((r) => r.id === sheet.id); const row = homeRows[i]; if (!row) return null;
        if (row.id === "masthead") return null;   // the Banner panel edits a page's top (openBanner)
        const sec = row.sec;
        // The form that holds this section's words, photos or list: by what the section is, the same in every design (lib/home-parts.ts).
        const form = row.ws ? formOf(card, row.ws) : null;
        const w: { key: string; blockId?: string } = form ? { key: form.tab, blockId: form.blockId } : row.blk ? partFor(card, { kind: "block", blockId: row.blk }, true) : sheetWords(sec ?? "hero");
        // The photo button only where that screen edits THIS section: the About screen edits the first About only, Products edits the
        // products (not a list of services), Photo library the first gallery. A second About ("Our craft & service" on Contact) or a
        // services list opened the Home page's About / the products instead (final test, 25 Nov 2026): their photos are in their own text.
        const ph = sec && !row.ws && !(row.blk && w.key === "text") ? SHEET_PHOTO[sec] : undefined;
        const bk = row.blk ? card.pages.flatMap((p) => p.blocks).find((b) => b.id === row.blk) : undefined;
        const withPics = !!bk && ["about", "services", "product", "gallery", "image", "carousel", "story", "showcase"].includes(bk.kind);
        const isHero = sec === "hero";
        const stored = isHero ? String(adv.hero ?? "") : sec ? (adv.sections as Record<string, string> | undefined)?.[sec] : undefined;
        // The looks this section can take: one of the section designs, or the looks a whole-page design has for it.
        const ids: readonly string[] = (!sec || storeDesign ? [] : isHero ? HERO_IDS : (VARIANT_IDS as Record<string, readonly string[]>)[sec] ?? []).filter((id) => id === stored || offered(sec ?? "", id));
        const cur = sec ? curOf(sec) : "";
        const lookKey = isHero ? "hero" : row.ws ?? "";
        const moves = rowMoves(row);
        const onHomePage = curSlug === homeSlugOf(card);
        // Whose words stand over it (lib/site-heads.ts): the design's section by its own part; one the owner added by its own title.
        const headPart = row.ws ? headPartOf(card, row.ws) : sec === "footer" ? "footer"
          : !onHomePage || !canPages || !sec ? "" : sec === "services" ? "services" : sec === "trust" ? (!row.blk && cur === "split-cards" ? "trust" : "") : isOwnPart(sec) ? sec : "";
        const ownTitle = row.blk && (row.ws || !onHomePage) ? textSlotTarget(card, "block.1.title", curSlug, row.blk) : null;
        const aboutPhoto = (row.ws === "about" || (sec === "about" && bk?.kind === "about")) && !!photoSlotTarget(card, "about.photo", undefined, row.blk);
        const BIG = "flex items-center justify-center gap-2 rounded-xl border border-border bg-surface px-3 py-3 text-sm font-semibold text-ink hover:bg-surface2";
        const MAIN = "flex items-center justify-center gap-2 rounded-xl grad-brand px-3 py-3 text-sm font-semibold text-white shadow-[0_6px_14px_-6px_rgba(47,91,245,0.7)] hover:brightness-[0.97]";
        return (
        <section className="overflow-hidden rounded-2xl border border-border bg-surface shadow-[0_1px_2px_rgba(16,24,40,0.06),0_12px_28px_-10px_rgba(16,24,40,0.18)]">
          <div className="flex items-center gap-2 border-b border-border px-2.5 py-2">
            <div className="min-w-0 flex-1 pl-1"><p className="text-[11px] text-muted">{hi ? `${curName} page का हिस्सा ${i + 1} / ${homeRows.length}` : `${curName} page · section ${i + 1} of ${homeRows.length}`}</p><p className="truncate text-sm font-bold text-ink">{row.name}</p></div>
            <button type="button" disabled={i === 0 || homeRows[i - 1]?.id === "masthead"} onClick={() => sheetGo(i - 1)} className={TBW}>{hi ? "पिछला" : "Previous"}</button>
            {i < homeRows.length - 1
              ? <button type="button" onClick={() => sheetGo(i + 1)} className={TBW}>{hi ? "अगला" : "Next"}</button>
              : <button type="button" onClick={sheetClose} className={TBW}><Check className="h-3.5 w-3.5" /> {hi ? "हो गया" : "Done"}</button>}
          </div>
          <div className="space-y-4 p-3">
            {/* What this small screen is, in one line (owner, 22 Dec 2026: "pencil dikha rakhi hai par samajh nahi aa raha what it is"). */}
            <p className="text-[12.5px] leading-snug text-muted">{hi ? `यह आपके ${curName} page का एक हिस्सा है — ऊपर की खिड़की में यही दिख रहा है। नीचे से इसे बदलें, ऊपर-नीचे करें या छिपाएँ।` : `This is one part of your ${curName} page — the window shows it now. Below you can change it, move it or hide it.`}</p>
            {row.ws && drawnKeys && !drawnKeys.has(row.ws) && <p className="flex items-start gap-2 rounded-xl bg-[#fff7ed] px-3 py-2 text-[12.5px] text-[#9a3412]"><Info className="mt-0.5 h-4 w-4 shrink-0" /> {hi ? "इस हिस्से में अभी दिखाने लायक कुछ नहीं है, इसलिए website पर नहीं दिख रहा। नीचे वाले बटन से भरें — भरते ही दिखने लगेगा।" : "There is nothing to show in this section yet, so the website leaves it out. Fill it with the button below — it appears at once."}</p>}
            <div className={`grid gap-2 ${(ph && ph !== w.key) || aboutPhoto ? "grid-cols-2" : ""}`}>
              <button type="button" onClick={() => sheetOpen(w.key, w.blockId)} className={MAIN}><Pencil className="h-4 w-4" /> {w.key === "products" || w.key === "gallery" || w.key === "about" || ph === w.key ? (w.key === "products" ? (hi ? "Products / services बदलें" : "Edit products / services") : w.key === "gallery" ? (hi ? "Albums, photos और videos" : "Albums, photos & videos") : w.key === "photos" ? (sec === "hero" ? "Change banner photos" : "Change photos") : w.key === "about" ? (hi ? "आपकी कहानी (About की लिखाई) और logo" : "Your story (the About words) & logo") : (hi ? "इस हिस्से के शब्द और photo बदलें" : "Change this section's words & photo")) : w.key === "text" ? (withPics ? (hi ? "इस हिस्से के शब्द और photos बदलें" : "Change this section's words & photos") : bk?.kind === "cta" ? (hi ? "बाकी लिखाई (heading, line)" : "More words (heading, line)") : (hi ? "इस हिस्से के शब्द बदलें" : "Change this section's words")) : (hi ? `बदलें: ${lab(w.key)?.[0] ?? "text"}` : `Change: ${lab(w.key)?.[0] ?? "text"}`)}</button>
              {ph && ph !== w.key && <button type="button" onClick={() => sheetOpen(ph)} className={BIG}><Camera className="h-4 w-4" /> {hi ? "Photo बदलें" : "Change photo"}</button>}
              {aboutPhoto && <button type="button" onClick={() => slotPhotoAsk("about.photo", "", row.blk)} className={BIG}><Camera className="h-4 w-4" /> {hi ? "Photo बदलें" : "Change photo"}</button>}
            </div>
            <p className="-mt-2 text-[11.5px] text-muted">{hi ? "दबाने पर इस हिस्से का अपना form खुलता है। वहाँ बदलकर ऊपर Save दबाएँ।" : "A tap opens this section's own form. Change it there, then press Save on top."}</p>
            {/* The words over the section, the same three fields in every design: the small label, the heading, the line under it. */}
            {ownTitle && <HeadFields hi={hi} value={{ title: ownTitle.value }} noKicker noLine onChange={(p) => { if (p.title !== undefined) slotText("block.1.title", p.title, "", row.blk); }} note={hi ? "Preview में तुरंत दिखता है; रखने के लिए ऊपर Save दबाएँ।" : "Shows in the preview at once; press Save on top to keep it."} />}
            {headPart === "services" && <HeadFields hi={hi} value={{ kicker: site.catalog?.kicker, title: textSlotTarget(card, "services.title", undefined, row.blk)?.value, line: site.catalog?.line }} noTitle={!textSlotTarget(card, "services.title", undefined, row.blk)}
              onChange={(p) => { if (p.kicker !== undefined) slotText("services.kicker", p.kicker); if (p.title !== undefined) slotText("services.title", p.title, "", row.blk); if (p.line !== undefined) slotText("services.lede", p.line); }} />}
            {headPart === "about" && <HeadFields hi={hi} value={{ kicker: site.heads?.about?.kicker, title: textSlotTarget(card, "about.title", undefined, row.blk)?.value }} noTitle={!textSlotTarget(card, "about.title", undefined, row.blk)} noLine
              onChange={(p) => { if (p.kicker !== undefined) set({ heads: withHead(site.heads, "about", { kicker: p.kicker }) ?? undefined }); if (p.title !== undefined) slotText("about.title", p.title, "", row.blk); }} />}
            {isOwnPart(headPart) && headPart !== "about" && (() => {
              const part = headPart, hs = site.heads?.[part]; const put = (patch: HeadSet) => set({ heads: withHead(site.heads, part, patch) ?? undefined });
              const two = (name: string, on: boolean, flip: (on: boolean) => void) => (
                <div className={HEAD_GROUP}><p className={HEAD_CAP}>{name}</p><div className="mt-2 grid grid-cols-2 gap-2">
                  <button type="button" aria-pressed={on} onClick={() => flip(true)} className={headChip(on)}>{hi ? "दिखाएँ" : "Show"}</button>
                  <button type="button" aria-pressed={!on} onClick={() => flip(false)} className={headChip(!on)}>{hi ? "छिपाएँ" : "Hide"}</button>
                </div></div>);
              const extra = part === "gallery" ? (
                <div className={HEAD_GROUP}><p className={HEAD_CAP}>{hi ? "ज़्यादा से ज़्यादा कितनी photos" : "How many photos at most"}</p><div className="mt-2 grid grid-cols-5 gap-2">
                  {GALLERY_COUNTS.map((n) => <button key={n} type="button" aria-pressed={hs?.count === n} onClick={() => put({ count: n })} className={headChip(hs?.count === n)}>{n}</button>)}
                  <button type="button" aria-pressed={!hs?.count} onClick={() => put({ count: undefined })} className={headChip(!hs?.count)}>{hi ? "अपने आप" : "Auto"}</button>
                </div><p className="mt-1 text-[11.5px] text-muted">{hi ? "Design अपनी बनावट के हिसाब से इससे कम भी दिखा सकता है।" : "A design may draw fewer than this to keep its shape."}</p></div>)
                : part === "proof" && !bridal && lookDesign !== "profile" ? two(hi ? "Rating की line (4.8 ★ · 120 reviews)" : "The rating line (4.8 ★ · 120 reviews)", hs?.avg !== "off", (on) => put({ avg: on ? undefined : "off" }))
                : part === "faq" && !storeDesign ? two(hi ? "“कोई और सवाल है?” का बटन" : "The “Still have a question?” button", hs?.ask !== "off", (on) => put({ ask: on ? undefined : "off" })) : null;
              return part === "footer"
                ? <HeadFields hi={hi} value={hs} onChange={put} lineOnly lineName={hi ? "Footer की line (नाम के नीचे)" : "The footer's line (under your name)"} note={hi ? "खाली = आपकी tagline, जैसा अभी है। हर page के footer में यही दिखती है।" : "Empty = your tagline (or the start of your About), as now. It shows in the footer of every page. The smallest footer design has no line."} />
                : <HeadFields hi={hi} value={hs} onChange={put} extra={extra} />;
            })()}
            {/* A products / services list of the owner's own (a block): the whole Products / Services panel is one tap away — from this
                sheet it was only reachable from the Library (editor test, 20 Dec 2026). */}
            {row.blk && (bk?.kind === "services" || bk?.kind === "product") && (
              <button type="button" onClick={() => {
                const sy: Sync = { text: "", page: onHomePage ? "home" : curSlug, blk: row.blk, ...(row.ws ? { wsec: row.ws } : {}), ...(row.sec ? { sec: row.sec } : {}) };
                pin.current = { sync: sy, at: Date.now() }; setSync(sy);
                setEmbedDirty(false); setEmbedView(null); setSheet(null); setAtBlock(""); setGroup("content"); setTab("products"); setOpen(true); window.scrollTo({ top: 0 });
              }} className="flex w-full items-center gap-3 rounded-xl border border-brand/40 bg-brand-soft px-3 py-3 text-left">
                <Package className="h-5 w-5 shrink-0 text-brand" />
                <span className="min-w-0 flex-1"><span className="block text-sm font-bold text-brand-ink">{hi ? "Products और services — पूरा panel" : "Products & services — the full panel"}</span>
                  <span className="block text-[11.5px] text-muted">{hi ? "Heading, items, दाम, order buttons, पूरी list वाला page — 6 आसान steps" : "Heading, items, prices, order buttons, the full list page — 6 easy steps"}</span></span>
                <span className="text-brand">→</span>
              </button>
            )}
            {/* A button section: its words and where it goes, right here (editor test, 20 Dec 2026: "Edit text" took the owner to the
                list of every page's text, with a "#products" box to fill). */}
            {bk?.kind === "cta" && (() => {
              const putCta = (patch: { joinLabel?: string; joinUrl?: string }) => {
                setCard((now) => (now ? { ...now, pages: now.pages.map((p) => ({ ...p, blocks: p.blocks.map((b) => (b.id === bk.id && b.kind === "cta" ? { ...b, ...patch } : b)) })) } : now));
                setDirty(true);
              };
              const url = (bk.joinUrl ?? "").trim();
              const pageOpts = card.pages.filter((p) => p.slug !== homeSlugOf(card)).map((p) => ({ v: `#${p.slug}`, name: p.label || p.slug }));
              const known = pageOpts.some((o) => o.v === url);
              const own = !known && url !== "";
              return (
                <div className={HEAD_GROUP}>
                  <p className={HEAD_CAP}>{hi ? "बटन पर क्या लिखा हो" : "Words on the button"}</p>
                  <input value={bk.joinLabel ?? ""} maxLength={40} onChange={(e) => putCta({ joinLabel: e.target.value })} placeholder={hi ? "जैसे: सभी models देखें" : "e.g. View all models"} className="mt-2 w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm" />
                  <p className={`${HEAD_CAP} mt-3`}>{hi ? "दबाने पर कहाँ जाए" : "Where it takes the visitor"}</p>
                  <select value={known ? url : own ? "own" : ""} onChange={(e) => putCta({ joinUrl: e.target.value === "own" ? (own ? url : "https://") : e.target.value })} className="mt-2 w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm">
                    <option value="">{hi ? "— चुनें —" : "— choose —"}</option>
                    {pageOpts.map((o) => <option key={o.v} value={o.v}>{hi ? `Page: ${o.name}` : `Page: ${o.name}`}</option>)}
                    <option value="own">{hi ? "कोई और link (web address)" : "Another link (web address)"}</option>
                  </select>
                  {own && <input value={url} onChange={(e) => putCta({ joinUrl: e.target.value.trim() })} placeholder="https://" className="mt-2 w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm" />}
                  <p className="mt-1 text-[11.5px] text-muted">{hi ? "Preview में तुरंत दिखता है; रखने के लिए ऊपर Save दबाएँ।" : "Shows in the preview at once; press Save on top to keep it."}</p>
                </div>
              );
            })()}

            {isHero && <BannerKeep hi={hi} card={card} onKeep={keepBanner} onReplace={replaceBanner} replacing={busy === "hero"} onPhotos={() => sheetOpen("photos")} />}
            {sec && ids.length > 1 && <div>
              <p className="text-[13px] font-bold text-ink">{hi ? "इस हिस्से का design" : "Design of this section"}</p><p className="text-[12px] text-muted">{hi ? "कोई design दबाएँ — खिड़की में तुरंत बदलता है; रखने के लिए Save दबाएँ।" : "Tap a design — the window changes at once; press Save to keep it."}</p>
              <div className="mt-2">
                {layoutPicker(sec, cur, (id) => sheetLayout(sec, id))}
              </div>
            </div>}
            {storeDesign && !row.blk && (lookParts[lookKey] ? <div>
              <p className="text-[13px] font-bold text-ink">{hi ? "इस हिस्से का design" : "Design of this section"}</p><p className="mb-2 text-[12px] text-muted">{hi ? "कोई design दबाएँ — खिड़की में तुरंत बदलता है; रखने के लिए Save दबाएँ।" : "Tap a design — the window changes at once; press Save to keep it."}</p>
              {partPicker(lookKey)}
            </div> : <p className="flex items-start gap-1.5 text-[12px] text-muted"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" /> <span>{hi ? "इस हिस्से की बनावट इस design की अपनी है। दूसरी बनावट चाहिए तो " : "How this section is laid out belongs to this design. For another layout, pick "}<Link href="/poster/site/choose?all=1" className="font-semibold text-brand-ink hover:underline">{hi ? "अपने 12 designs में से दूसरा चुनें" : "another of your 12 designs"}</Link>{hi ? " — शब्द और photos वही रहेंगे।" : " — your words and photos stay."}</span></p>)}
            {moves
              ? <div>
                  <p className="text-[13px] font-bold text-ink">{hi ? "ऊपर-नीचे करें या छिपाएँ" : "Move or hide this section"}</p>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    <button type="button" disabled={!moves.up} onClick={() => rowGo(row, -1)} className={TBW}><ChevronUp className="h-4 w-4" /> {hi ? "ऊपर करें" : "Move up"}</button>
                    <button type="button" disabled={!moves.down} onClick={() => rowGo(row, 1)} className={TBW}><ChevronDown className="h-4 w-4" /> {hi ? "नीचे करें" : "Move down"}</button>
                    <button type="button" onClick={() => rowHide(row)} className={TBW}><EyeOff className="h-4 w-4" /> {hi ? "छिपाएँ" : "Hide"}</button>
                  </div>
                </div>
              : <p className="flex items-center gap-1.5 text-[12px] text-muted"><Info className="h-3.5 w-3.5" /> {hi ? "इस हिस्से की जगह हर website पर तय है; इसे ऊपर-नीचे नहीं किया जाता।" : "This section has a fixed place on every website; it cannot be moved."}</p>}
            <button type="button" onClick={sheetClose} className="flex items-center gap-1 text-[13px] font-semibold text-brand-ink hover:underline"><ChevronLeft className="h-4 w-4" /> {hi ? "Home page के सारे हिस्सों पर वापस" : "Back to all the sections"}</button>
          </div>
        </section>); })()}

      {/* ---- The first screen: the ten names of the owner's list (22 Dec 2026); the full list below is behind "Add a section" and "Settings" ---- */}
      {simple && <EditorStart hi={hi} names={{ products: allTabs.find((t) => t.key === "products")?.label }} state={(k) => (k === "you" ? (CONTACT_STEPS.slice(0, 2).some((x) => partState(card, x.key) === "empty") ? "empty" : "ok") : k === "about" ? (ABOUT_STEPS.some((x) => partState(card, x.key) === "empty") ? "empty" : "ok") : partState(card, k as Tab))} onPick={(k) => { if (openPart(k) && k === "look") setLookMode("style"); }} onSections={() => { void goTab("sections"); }} onPages={() => { openPart("pages"); }} onSettings={() => { void goTab("settings"); }} />}
      {/* ---- The list: the health line, then four tabs — every job in exactly one of them ---- */}
      {!open && !sheetOn && (<>
        {more && <button type="button" onClick={() => { setMore(false); window.scrollTo({ top: 0 }); }} className="flex items-center gap-1 px-1 text-[13px] font-semibold text-brand-ink hover:underline"><ChevronLeft className="h-4 w-4" /> {hi ? "छोटी screen पर वापस" : "Back to the short screen"}</button>}
        {(() => {
          const comp = completeness(card, true);
          const todo = checkSite(isShubhoraSellerCard(card) ? withoutFreeCard(card, true) : card).filter((n) => n.level === "todo");
          // A section of products or services on the home page with no photo at all: the design shows letters instead (seen on a demo,
          // 24 Nov 2026) — the thing that makes a website look unfinished, so it is counted.
          const hidH = new Set(card.site?.home?.hidden ?? []);
          const bare = (card.pages.find((p) => p.slug === homeSlugOf(card))?.blocks ?? []).filter((b) => !hidH.has(b.id) && (
            (b.kind === "product" && b.items.length > 0 && !b.items.some((x) => x.imageUrl || x.images?.length)) ||
            // only a section the design draws as tiles: numbered steps ("How to shop") need no photo
            (!!adv && b.kind === "services" && homeRows.find((r) => r.blk === b.id)?.sec === "services" && b.items.length > 0 && !b.items.some((x) => x.imageUrl))));
          // What a complete business website has and this one lacks (prices, a map, reviews, photos, hours, about) — the part already
          // counted as empty above is not said twice. Round 1 of docs/website-framework.md.
          const depth = siteDepth(card).filter((n) => !n.part || !comp.empty.includes(n.part));
          const toFix = comp.empty.length + todo.length + bare.length + depth.length;
          // The single most useful next step, said on the closed line (owner, 29 Nov 2026: "site score — agla kya bharna hai").
          const next: { text: string; part?: string; blockId?: string } | null = comp.empty[0] ? { text: comp.empty[0] === "you" && youGap(card) ? youGap(card)![hi ? 1 : 0] : hi ? `${PART_NAME[comp.empty[0]]?.[1] ?? comp.empty[0]} खाली है` : `${PART_NAME[comp.empty[0]]?.[0] ?? comp.empty[0]} is empty`, part: comp.empty[0] }
            : depth[0] ? { text: hi ? depth[0].hi : depth[0].en, part: depth[0].part }
            : todo[0] ? { text: hi ? todo[0].hi : todo[0].en, part: todo[0].part, blockId: todo[0].blockId }
            : null;
          const FIX = "shrink-0 rounded-lg border border-border px-2.5 py-1 text-[12px] font-semibold text-brand-ink hover:bg-surface2";
          return (
            <section className="rounded-2xl border border-border bg-surface shadow-[0_1px_2px_rgba(16,24,40,0.06),0_12px_28px_-10px_rgba(16,24,40,0.18)]">
              <button type="button" onClick={() => toFix && setHealthOpen((o) => !o)} aria-expanded={healthOpen} className="flex w-full items-center gap-3 px-3.5 py-3 text-left">
                <span className="text-sm font-bold text-ink">{hi ? `${comp.pct}% तैयार` : `${comp.pct}% ready`}</span>
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface2"><span className="block h-full rounded-full bg-brand" style={{ width: `${comp.pct}%` }} /></span>
                <span className={`whitespace-nowrap text-[12px] font-semibold ${toFix ? "text-[#b45309]" : "text-good"}`}>{toFix ? (hi ? `${toFix} चीज़ें बाकी` : `${toFix} to fix`) : (hi ? "सब ठीक" : "All good")}</span>
                {toFix > 0 && <ChevronDown className={`h-4 w-4 text-muted transition-transform ${healthOpen ? "rotate-180" : ""}`} />}
              </button>
              {next && !healthOpen && (
                <div className="flex items-center gap-2 border-t border-border px-3.5 py-2 text-[12.5px]">
                  <span className="shrink-0 font-bold text-brand-ink">{hi ? "अगला:" : "Next:"}</span>
                  <span className="min-w-0 flex-1 truncate text-ink">{next.text}</span>
                  <button type="button" onClick={() => { if (next.blockId) sheetOpen("text", next.blockId); else if (next.part) openPart(next.part); }} className={FIX}>{hi ? "भरें" : "Fix"}</button>
                </div>
              )}
              {healthOpen && toFix > 0 && (
                <ul className="space-y-2 border-t border-border px-3.5 py-3">
                  {comp.empty.map((k) => <li key={k} className="flex items-center gap-2 text-[13px]"><span className="min-w-0 flex-1">{k === "you" && youGap(card) ? <span className="font-semibold">{youGap(card)![hi ? 1 : 0]}</span> : <><span className="font-semibold">{lab(k)?.[0] ?? k}</span> {hi ? "खाली है" : "is empty"}</>}</span><button type="button" onClick={() => openPart(k)} className={FIX}>Fix</button></li>)}
                  {bare.map((b) => <li key={b.id} className="flex items-center gap-2 text-[13px]"><span className="min-w-0 flex-1"><span className="font-semibold">{("title" in b && b.title?.trim()) || KIND_NAME[b.kind]}</span> has no photos — the website shows letters instead</span><button type="button" onClick={() => { if (b.kind === "product") openPart("products"); else sheetOpen("text", b.id); }} className={FIX}>Add photos</button></li>)}
                  {depth.map((n, j) => <li key={`d${j}`} className="flex items-start gap-2 text-[13px]"><span className="min-w-0 flex-1">{hi ? n.hi : n.en}</span>{n.part && <button type="button" onClick={() => openPart(n.part!)} className={FIX}>Fix</button>}</li>)}
                  {todo.map((n, j) => <li key={j} className="flex items-start gap-2 text-[13px]"><span className="min-w-0 flex-1"><span className="font-semibold">{n.page}:</span> {n.en}</span>{(n.blockId || n.part) && <button type="button" onClick={() => { if (n.blockId) sheetOpen("text", n.blockId); else if (n.part) openPart(n.part); }} className={FIX}>Fix</button>}</li>)}
                </ul>
              )}
            </section>
          );
        })()}

        {more && <>
        {/* A website still on one of the older looks (no Premium design): the same editor, but the section designs come with the new
            designs — said plainly, with the way there (owner, 24 Nov 2026: "Haryana wali id me kuch aur dikhta hai, Sunita wali me kuch aur"). */}
        {!adv && (rtab === "sections" || rtab === "design") && (
          <div className="flex items-start gap-3 rounded-2xl border border-brand/30 bg-brand-soft/40 px-3.5 py-3">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-ink" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink">Your website uses an older design</p>
              <p className="mt-0.5 text-[12px] text-muted">Pick one of the 12 new designs to change the design of each section, like every new website. Your text and photos stay.</p>
            </div>
            <Link href="/poster/site/choose?all=1" className="shrink-0 rounded-lg bg-brand px-3 py-2 text-[12px] font-bold text-white">Choose a design</Link>
          </div>
        )}
        {/* The page's sections, top to bottom: the same rows and the same buttons whichever design is on show (owner, 27 Dec 2026:
            "एडिट का ऑप्शन सभी का सिमिलर रहना चाहिए"). */}
        {rtab === "sections" && (homeRows.length > 0 ? <>
          <div className="flex items-center justify-between px-1">
            <p className="text-[13px] font-semibold text-ink">{hi ? `${curName} page — ऊपर से नीचे` : `${curName} page — top to bottom`}</p>
            <button type="button" onClick={() => sheetGo(homeRows[0]?.id === "masthead" ? 1 : 0)} className="text-[12px] font-semibold text-brand-ink hover:underline">{hi ? "एक-एक करके देखें" : "Review one by one"}</button>
          </div>
          <div className={BOX}>
            <EdRow Icon={Menu} title={lab("header")[0]} sub={lab("header")[1]} onClick={() => openPart("header")} />
            {homeRows.map((r, i) => {
              const mv = rowMoves(r), none = !!r.ws && !!drawnKeys && !drawnKeys.has(r.ws);
              return (
              <EdRow key={r.id} Icon={ROW_ICON[r.ic ?? ""] ?? FileText} title={r.name} dim={none} sub={none ? (hi ? "अभी खाली — ✏️ से भरें" : "Empty for now — fill it with ✏️") : r.kind && !r.name.toLowerCase().startsWith((r.kind.split(" · ")[0] ?? "").toLowerCase()) ? r.kind : r.kind?.includes(" · ") ? r.kind : undefined} onClick={() => (r.id === "hero" ? openPart("hero") : sheetGo(i))}>
                <span className="flex shrink-0 items-center">
                  {mv && <>
                    <button type="button" aria-label="Move up" title={hi ? "ऊपर करें" : "Move up"} disabled={!mv.up} onClick={() => rowGo(r, -1)} className={IB}><ChevronUp className="h-4 w-4" /></button>
                    <button type="button" aria-label="Move down" title={hi ? "नीचे करें" : "Move down"} disabled={!mv.down} onClick={() => rowGo(r, 1)} className={IB}><ChevronDown className="h-4 w-4" /></button>
                    <button type="button" aria-label="Hide this section" title={hi ? "Website पर दिख रहा है — छिपाने के लिए दबाएँ" : "Shown on the website — tap to hide"} onClick={() => rowHide(r)} className={IB}><Eye className="h-4 w-4" /></button>
                  </>}
                  <button type="button" aria-label="Edit" title={hi ? "शब्द, photo, design और जगह बदलें" : "Edit text, photo, design and position"} onClick={() => (r.id === "hero" ? openPart("hero") : sheetGo(i))} className={IB}><Pencil className="h-4 w-4" /></button>
                </span>
              </EdRow>); })}
          </div>
          {hiddenHome.length > 0 && <>
            <p className="px-1 pt-1 text-[11px] font-semibold uppercase tracking-wide text-muted">{hi ? "छिपे हुए हिस्से" : "Hidden sections"}</p>
            <div className={BOX}>

              {hiddenHome.map((x) => <EdRow key={x.id} title={x.name} sub={hi ? "छिपा है — website पर नहीं" : "Hidden — not on the website"} dim><button type="button" onClick={() => (x.id.startsWith("sec:") ? hideKey(x.id.slice(4), false) : hideHomeBlock(x.id, false))} className={TBW}><Eye className="h-3.5 w-3.5" /> {hi ? "फिर दिखाएँ" : "Show again"}</button></EdRow>)}
            </div>
          </>}
          {homeLeft.length > 0 && <>
            <p className="px-1 pt-1 text-[11px] font-semibold uppercase tracking-wide text-muted">{hi ? "लिखा है, पर इस design में नहीं दिख रहा" : "Written, but not shown in this design"}</p>
            <div className={BOX}>

              {homeLeft.map((x) => <EdRow key={x.id} title={x.name} sub={hi ? "दबाकर Home page पर लगाएँ" : "Tap to put it on the Home page"} dim><button type="button" onClick={() => showLeft(x.id)} className={TBW}><Plus className="h-3.5 w-3.5" /> {hi ? "दिखाएँ" : "Show"}</button></EdRow>)}
            </div>
          </>}
          <button type="button" onClick={() => { setAddAfter(""); sheetOpen("text", "__add"); }} className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-border py-3 text-sm font-semibold text-brand-ink hover:bg-surface2"><Plus className="h-4 w-4" /> {hi ? "नया हिस्सा जोड़ें" : "Add section"}</button>
        </> : <>
          <p className="px-1 text-[13px] font-semibold text-ink">{hi ? `${curName} page — ऊपर से नीचे` : `${curName} page — top to bottom`}</p>
          {curSlug !== homeSlugOf(card) ? <div className={BOX}>
            {/* Another page of an older-design website: its sections, each opening in the page editor. */}
            {(card.pages.find((p) => p.slug === curSlug)?.blocks ?? []).filter((b) => !isEmptyBlock(b)).map((b) => <EdRow key={b.id} title={("title" in b ? (b.title ?? "").trim() : "") || KIND_NAME[b.kind] || b.kind} sub={kindLine(b)} onClick={() => sheetOpen("text", b.id)}><button type="button" aria-label="Edit" onClick={() => sheetOpen("text", b.id)} className={IB}><Pencil className="h-4 w-4" /></button></EdRow>)}
          </div> : <div className={BOX}>
            <EdRow Icon={ImageIcon} title="Home banner" sub={hi ? "Heading और photos · हमेशा सबसे ऊपर" : "Heading and photos · always on top"} onClick={() => openPart("hero")}><button type="button" aria-label="Edit" onClick={() => openPart("hero")} className={IB}><Pencil className="h-4 w-4" /></button></EdRow>
            {sections.map((sec, i) => {
              const off = hiddenSections.has(sec.key);
              const edit = () => { const p = sec.kind === "block" ? partFor(card, { kind: "block", blockId: sec.key }, true) : partFor(card, { kind: "text", text: secText(sec.key) }, true); sheetOpen(p.key, p.blockId); };
              return (
                <EdRow key={sec.key} title={sectionLabel(sec, "en")} dim={off} sub={off ? "Hidden" : undefined} onClick={edit}>
                  <button type="button" aria-label="Move up" disabled={i === 0} onClick={() => move(sec.key, -1)} className={IB}><ChevronUp className="h-4 w-4" /></button>
                  <button type="button" aria-label="Move down" disabled={i === sections.length - 1} onClick={() => move(sec.key, 1)} className={IB}><ChevronDown className="h-4 w-4" /></button>
                  <button type="button" aria-label={off ? "Show this section" : "Hide this section"} title={off ? "Hidden — tap to show" : "Shown on the website — tap to hide"} onClick={() => toggleSection(sec.key)} className={IB}>{off ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
                  <button type="button" aria-label="Edit" onClick={edit} className={IB}><Pencil className="h-4 w-4" /></button>
                </EdRow>
              );
            })}
          </div>}
          <button type="button" onClick={() => { setAddAfter(""); sheetOpen("text", "__add"); }} className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-border py-3 text-sm font-semibold text-brand-ink hover:bg-surface2"><Plus className="h-4 w-4" /> Add section</button>
        </>)}
        {rtab === "sections" && <>
          <p className="px-1 pt-1 text-[11px] font-semibold uppercase tracking-wide text-muted">{hi ? "और जगहें" : "More places"}</p>
          <div className={BOX}>
            {((adv ? ["products", "gallery", "photos", "reviews", "text"] : ["products", "gallery", "photos", "reviews", "text", "home"]) as Tab[]).map((k) => { const t = allTabs.find((x) => x.key === k); return <EdRow key={k} Icon={t?.Icon} title={t?.label ?? k} sub={t?.sub} onClick={() => { openPart(k); if (k === "text") setSync({ text: "", page: curSlug }); }} badge={partState(card, k) === "empty" ? <span className="rounded-full bg-[#fff7ed] px-2 py-0.5 text-[11px] font-semibold text-[#b45309]">{hi ? "खाली" : "Empty"}</span> : undefined} />; })}
          </div>
        </>}

        {rtab === "design" && <div className={BOX}>
          <Link href="/poster/site/choose?all=1" className={ROW}><span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand-ink"><LayoutGrid className="h-4 w-4" /></span><span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-ink">{hi ? "पूरा layout बदलें" : "Change the whole layout"}</span><span className="block truncate text-[12px] text-muted">{hi ? "दूसरे तैयार designs देखें — हर design के sections भी बदल सकते हैं" : "See the other ready designs — each one's sections can be changed too"}</span></span><ChevronLeft className="h-4 w-4 rotate-180 text-muted" /></Link>
          {/* The first-time two questions, reopened (lib/site-taste.ts): re-orders the designs offered on the choose screen; never changes the design on the website by itself. */}
          <EdRow Icon={MessageCircle} title={hi ? "Style और अंदाज़" : "Style & tone"} sub={hi ? "दो छोटे सवाल — आपकी पसंद के designs पहले दिखेंगे" : "Two quick questions — designs that suit you are shown first"} onClick={() => router.push("/poster/site/choose?all=1&taste=1")} />
          <EdRow Icon={Palette} title={lab("look")[0]} sub={lab("look")[1]} onClick={() => { openPart("look"); setLookMode("style"); }} />
          <EdRow Icon={Menu} title={lab("header")[0]} sub={lab("header")[1]} onClick={() => openPart("header")} />
          {adv && (!storeDesign || partsDesign) && <EdRow Icon={LayoutTemplate} title={hi ? "हिस्सों के design" : "Section designs"} sub={showroomDesign ? "The design of the header, the home banner and the models" : lookDesign ? `The design of the home banner and of “${DESIGN_PART_LABELS[lookDesign][Object.keys(lookParts)[1] ?? "hero"].name[0]}”` : hi ? "Home banner और हर हिस्से का design" : "The design of the home banner and of each section"} onClick={() => { openPart("look"); setLookMode("sections"); }} />}
        </div>}

        {(rtab === "info" || rtab === "settings") && <div className={BOX}>
          {(rtab === "info" ? (["you", "where", "links", "buttons"] as const) : (["trade", "offer", "pages", "seo", "domain", "website"] as const)).map((k) => {
            const t = allTabs.find((x) => x.key === k);
            return <EdRow key={k} Icon={t?.Icon} title={lab(k)[0]} sub={lab(k)[1]} onClick={() => openPart(k)} badge={partState(card, k) === "empty" ? <span className="rounded-full bg-[#fff7ed] px-2 py-0.5 text-[11px] font-semibold text-[#b45309]">{hi ? "खाली" : "Empty"}</span> : undefined} />;
          })}
          {/* The owner's own booking hours (components/poster/booking-hours.tsx): through set(), so Undo / Draft / Save work as always. */}
          {rtab === "settings" && <BookingHours hi={hi} value={site.booking} shop={card?.pages.flatMap((p) => p.blocks).find((b) => b.kind === "hours")?.rows} onChange={(booking) => set({ booking })} />}
          {/* Sync from Google (components/poster/google-sync.tsx): shows what would change and saves only on the owner's yes. */}
          {rtab === "settings" && <GoogleSync hi={hi} card={card} onChanged={(c) => setCard((cur) => (cur ? keepTouched(c, cur, touched.current) : c))} />}
          {/* Website modules B (components/poster/site-modules.tsx): cart, quote, packages, team — through set(), like Booking hours. */}
          {rtab === "settings" && adv && card && <SiteModulesRow hi={hi} card={card} value={site.modules} onChange={(modules) => set({ modules })} />}
        </div>}
        </>}
      </>)}
      {/* The open part's name and what it changes; Back is on the top bar (final review: no second Back, no "Website only" tag). */}
      {open && (() => { const d = TABS.find((x) => x.key === tab); if (!d) return null; const I = d.Icon;
        // A step of "Contact" or "About us": the name says so, and the steps are under it.
        const SS = stepSetOf(tab), CONTACT_STEPS = SS?.steps ?? [], cAt = CONTACT_STEPS.findIndex((x) => x.key === tab);
        if (SS && cAt >= 0) return (
          <div className="space-y-2.5 px-1">
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-surface2 text-muted"><SS.Icon className="h-[18px] w-[18px]" /></span>
              <div className="min-w-0"><p className="text-base font-bold leading-tight text-ink">{hi ? SS.hi : SS.en}</p><p className="truncate text-[12px] text-muted">{hi ? `चरण ${cAt + 1} / ${CONTACT_STEPS.length} · ${CONTACT_STEPS[cAt].hi}` : `Step ${cAt + 1} of ${CONTACT_STEPS.length} · ${CONTACT_STEPS[cAt].en}`}</p></div>
            </div>
            <div className="grid grid-cols-2 gap-1.5" role="tablist" aria-label={hi ? `${SS.hi} के चरण` : `${SS.en} steps`}>
              {CONTACT_STEPS.map((x, i) => { const on = i === cAt, st = partState(card, x.key); return (
                // eslint-disable-next-line react-hooks/refs -- the step opens on the tap, never while drawing
                <button key={x.key} type="button" role="tab" aria-selected={on} onClick={() => { if (!on) contactGo(x.key); }}
                  className={`flex min-h-[44px] items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left text-[12.5px] font-semibold ${on ? "border-brand bg-brand-soft/50 text-brand-ink" : "border-border bg-surface text-ink hover:border-brand/60"}`}>
                  <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-bold ${on ? "bg-brand text-white" : "bg-surface2 text-muted"}`}>{i + 1}</span>
                  <span className="min-w-0 flex-1 leading-tight">{hi ? x.hi : x.en}</span>
                  {st === "empty" && <span className="shrink-0 rounded-full bg-[#fff7ed] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#b45309]">{hi ? "खाली" : "Empty"}</span>}
                </button>); })}
            </div>
          </div>);
        // The Banner panel on another page's banner: the title names that page, not Home.
        const pgBn = tab === "hero" && canPages && !!card && curSlug !== homeSlugOf(card);
        return (
        <div className="flex items-center gap-2.5 px-1">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-surface2 text-muted"><I className="h-[18px] w-[18px]" /></span>
          <div className="min-w-0"><p className="text-base font-bold leading-tight text-ink">{tab === "look" && lookMode === "sections" ? (hi ? "हिस्सों के design" : "Section designs") : pgBn ? (hi ? `“${curName}” page का banner` : `Banner of the “${curName}” page`) : soloText && !atBlock ? (hi ? `“${soloText.label}” page` : `“${soloText.label}” page`) : d.label}</p><p className="truncate text-[12px] text-muted">{tab === "look" && lookMode === "sections" ? (hi ? "Home banner और हर हिस्से का design" : "The design of the home banner and of each section") : pgBn ? (hi ? "इस page का ऊपरी हिस्सा: नाम, line, photo, रूप और बटन" : "The top of this page: its name, line, photo, shape and button") : soloText && !atBlock ? (hi ? "इस page का text और photo" : "This page's text and photos") : d.sub}</p></div>
        </div>); })()}
      {/* Not on the parts of the first screen's list (PART_FLOW): each has "Next" at its end, and a row of other screens' buttons over
          it only hid what the screen is for (owner, 22 Dec 2026: "bada confusing hai"). The whole-website parts keep them. */}
      {open && !PART_FLOW.includes(tab) && !stepSetOf(tab) && !(soloText && !atBlock) && (RELATED[tab] ?? []).length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 px-1" aria-label="Related">
          <span className="text-[11px] font-semibold text-muted">{hi ? "साथ में:" : "Related:"}</span>
          {(RELATED[tab] ?? []).filter((k) => LABEL[k] && GROUPS.some((g) => g.tabs.some((t) => t.key === k))).map((k) => (
            <button key={k} type="button" onClick={() => openPart(k)} className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-2.5 py-1 text-[12px] font-semibold text-ink hover:border-brand/60 hover:text-brand-ink">
              {(hi ? undefined : RELATED_NAME[tab]?.[k]) ?? lab(k)[0]} <ChevronLeft className="h-3 w-3 rotate-180" />
            </button>
          ))}
        </div>
      )}
      {open && (<>
      {tab === "look" && lookMode === "style" && <div className="overflow-hidden rounded-2xl border border-border">
        <div className="border-t border-border bg-surface px-2 pb-1.5 pt-2">
          <div className="flex items-center justify-between gap-2 px-1">
            <p className="flex items-center gap-1 text-[11px] font-semibold text-muted"><Palette className="h-3.5 w-3.5 text-brand" /> {hi ? "रंग चुनें" : "Colour"}</p>
            {/* Background light / dark, right next to the colours (owner, 25 Oct 2026): a small two-part switch. Premium designs only. */}
            {adv && (() => {
              const pal = (adv.palette ?? {}) as { key?: string; tone?: string; luxe?: boolean };
              const cur = lookDesign === "care" ? (partTone("care", adv.parts) ? "dark" : "light") : !storeDesign && pal.tone === "dark" ? "dark" : "light";
              // (a whole-page design is drawn on its own light paper; the Practice has a night of its own)
              const lightOnly = storeDesign && lookDesign !== "care", noDark = lightOnly || (!storeDesign && (pal.key === "ivory" || pal.key === "pearl"));
              return (
                <div className="inline-flex rounded-full border border-border bg-surface2 p-0.5" role="group" aria-label={hi ? "Background" : "Background"}>
                  <button type="button" onClick={() => setTone("light")} aria-pressed={cur === "light"} title={hi ? "हल्का background" : "Light background"}
                    className={`grid h-7 w-7 place-items-center rounded-full transition ${cur === "light" ? "bg-white text-[#d97706] shadow-sm" : "text-muted"}`}><Sun className="h-4 w-4" /></button>
                  <button type="button" onClick={() => (lightOnly ? setDarkWhy((v) => !v) : setTone("dark"))} disabled={noDark && !lightOnly} aria-pressed={cur === "dark"} title={hi ? "गहरा background" : "Dark background"}
                    className={`grid h-7 w-7 place-items-center rounded-full transition disabled:opacity-30 ${cur === "dark" ? "bg-[#15171c] text-white shadow-sm" : "text-muted"}`}><Moon className="h-4 w-4" /></button>
                </div>
              );
            })()}
          </div>
          {darkWhy && storeDesign && <p role="note" className="mt-1.5 rounded-lg bg-brand-soft/40 px-3 py-2 text-[12px] leading-snug text-ink">{hi ? "इस design का background हल्का ही रहता है। गहरी website चाहिए तो अपने 12 designs में से गहरा वाला चुनें; शब्द और photos वही रहेंगे।" : "This design keeps a light background. For a dark website, pick a dark one of your 12 designs; your words and photos stay."}</p>}
          <div className="mt-1.5 flex gap-2.5 overflow-x-auto pb-1">
            {adv && (wholeOwn || setPal) && <Swatch p={ownSwatch(wholeOwn, setPal, palNow.color ?? card.themeColor)} on={onOwnColour} onClick={ownColour} label={hi ? "Design का" : "Design's"} />}
            <Swatch p={brand} on={paletteKey === "brand"} onClick={() => pickColour("brand")} label={hi ? "आपका" : "Yours"} />
            {SITE_PALETTES.filter((p) => p.key !== "brand").map((p) => <Swatch key={p.key} p={p} on={paletteKey === p.key} onClick={() => pickColour(p.key)} label={hi ? p.hi : p.name} />)}
          </div>
          {paletteKey === "brand" && (
            <label className="mt-0.5 inline-flex items-center gap-2 px-1 text-[11px] text-muted">
              <input type="color" value={style.color || card.themeColor || "#0e9e90"} onChange={(e) => pickColour("brand", e.target.value)} className="h-6 w-9 rounded border border-border bg-surface p-0.5" />
              {hi ? "अपना रंग" : "Your own colour"}
              {/* Copies the card's colour once; the two stay separate after (owner, 25 Oct 2026). */}
              {card.themeColor && (style.color || "").toLowerCase() !== card.themeColor.toLowerCase() && <button type="button" onClick={() => pickColour("brand", card.themeColor)} className="underline">{hi ? "कार्ड वाला रंग लें" : "Use the card's colour"}</button>}
            </label>
          )}
        </div>
      </div>}
      {savedTab && savedTab === tab && <p role="status" className="flex items-center gap-2 rounded-xl border border-good/40 bg-good/10 px-3 py-2 text-sm font-semibold text-good"><Check className="h-4 w-4" /> {hi ? "Save हो गया — website पर live है" : "Saved — it is live on your website"}</p>}

      {/* A screen of its own (Products, Timings & address …), shown right here: it saves by itself, the window above shows its change. */}
      {/* Add section → "More sections" (Phase 7 round 2): the kit's extra sections and "Ask AI to make one" — nothing is drawn while there is none to offer. Only where drafted sections are drawn: any page of a Premium design that is not a whole-page one. */}
      {tab === "text" && atBlock === "__add" && (
        // The whole card is a button (owner, 16 Dec 2026: a tap on the + did nothing): it opens the page's "Add section" list below.
        <button type="button" id="add-here" onClick={() => { for (const f of document.querySelectorAll("iframe")) { if (/[?&]add=/.test(f.getAttribute("src") ?? "")) try { f.contentWindow?.postMessage({ type: "embed-add-open" }, window.location.origin); } catch { /* ignore */ } } }}
          className="flex w-full scroll-mt-52 items-center gap-3 rounded-xl border-2 border-brand bg-brand-soft px-3 py-2.5 text-left shadow-[0_6px_16px_-8px_rgba(47,91,245,0.55)] hover:bg-brand-soft/70">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full grad-brand text-white"><Plus className="h-5 w-5" /></span>
          <span className="min-w-0"><span className="block text-[14px] font-bold text-brand-ink">{addReq ? (hi ? "नया हिस्सा जुड़ गया" : "New section added") : (hi ? "यहाँ नया हिस्सा जोड़ें" : "Add a new section")}</span><span className="block text-[12px] text-ink">{addReq ? (hi ? "नीचे इसे भरें, फिर ऊपर Save दबाएँ।" : "Fill it in below, then press Save on top.") : (hi ? "यहाँ tap करें और सूची से चुनें — जो चुनेंगे वह इस page पर जुड़ जाएगा।" : "Tap here and pick one from the list — it is added to this page.")}</span></span>
        </button>
      )}
      {/* Any page of a Premium design (16 Dec 2026; it was the home page only): the section stands on this page; a whole-page design draws
          them in its own style (site-adv/draft-host.tsx). */}
      {tab === "text" && atBlock === "__add" && card && adv && <KitSections card={card} cardId={s.cardId} hi={hi} onDrafts={(d) => set({ drafts: d })}
        at={{ page: curSlug, ...(kitAfter ? { after: kitAfter } : {}) }} pageName={barOnHome || !kitLive ? "" : curName} afterName={kitLive ? kitAfterName : ""} role={kitRole} />}
      {tab !== "products" && embedPane}
      {tab === "products" && card && (
        <CatalogPanel key={catAt} openAt={catAt} hi={hi} word={tradeWord ? tradeWord.charAt(0).toUpperCase() + tradeWord.slice(1) : ""} products={catCount.products} services={catCount.services}
          phoneView={phoneView} onPhoneView={setPhoneView} unsaved={dirty} itemsDirty={embedDirty} onStep={showCatalog}
          // (the heading, label and line, how many and the button's words: every Premium design draws them, the bridal pair its own way)
          premium={!!adv} sections={canPages} made={canPages} hasListPage={!!catListPage}
          onListPage={() => { if (catListPage) { pin.current = null; setSync({ text: "", page: catListPage.slug }); } }}
          {...(adv ? { heading: catTitle?.value, onHeading: (v: string) => slotText("services.title", v) } : {})}
          {...(adv ? { catalog: site.catalog ?? null, onCatalog: (c: NonNullable<Card["site"]>["catalog"] | null) => { showCatalog(); set({ catalog: c ?? undefined }); }, autoKicker: catCount.products ? (hi ? "प्रोडक्ट" : "Products") : (hi ? "सेवाएँ" : "Services") } : {})}
          designSlot={listLook ? <div><p className="mb-2 text-[12px] text-muted">{hi ? "कोई design दबाएँ — preview तुरंत बदलता है; रखने के लिए ऊपर Save दबाएँ।" : "Tap a design — the preview changes at once; press Save on top to keep it."}</p>{partPicker(listLook)}</div>
            : adv && !storeDesign && VARIANT_IDS.services.length > 1
            // eslint-disable-next-line react-hooks/refs -- the design chooser reads its refs on a tap, as in the section sheet
            ? <div><p className="mb-2 text-[12px] text-muted">{hi ? "कोई design दबाएँ — preview तुरंत बदलता है; रखने के लिए ऊपर Save दबाएँ।" : "Tap a design — the preview changes at once; press Save on top to keep it."}</p>{layoutPicker("services", curOf("services"),(id) => setAdvSection("services", id))}</div>
            : <p className="rounded-lg bg-brand-soft/40 px-3 py-2 text-[12px] leading-snug text-ink">{adv ? (hi ? "इस हिस्से की बनावट इस design की अपनी है। दूसरी बनावट के लिए अपने 12 designs में से दूसरा चुनें।" : "How this section is laid out belongs to this design. For another layout, pick another of your 12 designs.") : (hi ? "साधारण website यह हिस्सा खुद सजाती है। Premium design में इसका रूप चुना जा सकता है।" : "The simple website lays this section out itself. A Premium design lets you pick its look.")}</p>}
          itemsSlot={embedPane}
          servicesSlot={<div className="space-y-2">
            {catServices.length === 0 && <p className="text-[12.5px] text-muted">{hi ? "अभी ऐसी कोई सूची नहीं है।" : "There is no such list yet."}</p>}
            {catServices.map((b) => (
              <div key={b.id} className="flex items-center gap-2 rounded-xl border border-border bg-surface2/70 px-3 py-2.5">
                <span className="min-w-0 flex-1"><span className="block truncate text-[13.5px] font-semibold text-ink">{b.title || (hi ? "Services" : "Services")}</span><span className="block truncate text-[11.5px] text-muted">{b.page} · {b.n} {hi ? "चीज़ें" : b.n === 1 ? "item" : "items"}</span></span>
                <button type="button" onClick={() => sheetOpen("text", b.id)} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-[13px] font-semibold text-ink hover:bg-brand-soft/40"><Pencil className="h-3.5 w-3.5" /> {hi ? "बदलें" : "Edit"}</button>
              </div>
            ))}
            <button type="button" onClick={() => pageActRef.current.add("services", "")} className="flex w-full items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-border py-2.5 text-[13px] font-semibold text-brand-ink hover:bg-brand-soft/40"><Plus className="h-4 w-4" /> {hi ? "नई सूची जोड़ें" : "Add a new list"}</button>
            <p className="text-[11.5px] text-muted">{hi ? "“बदलें” दबाने पर उस सूची का नाम और lines भरने की जगह खुलती है।" : "“Edit” opens that list, where you type each service and its line."}</p>
          </div>}
          buttonsSlot={<><label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-border bg-surface p-3.5">
          <input type="checkbox" className="mt-0.5 h-[18px] w-[18px] accent-[var(--color-brand)]" checked={(card.site as { showcase?: boolean } | undefined)?.showcase === true}
            onChange={(e) => set({ showcase: e.target.checked } as Partial<Card["site"] & object>)} />
          <span className="min-w-0">
            <span className="block text-sm font-semibold">{hi ? "सिर्फ़ जानकारी वाली website (online बिक्री नहीं)" : "Information website (no online selling)"}</span>
            <span className="block text-xs text-muted">{hi ? "Products दिखेंगे, पर हर product पर WhatsApp / Order का button नहीं। Website का अपना WhatsApp और Call बना रहेगा। बदलाव के बाद Save दबाएँ।" : "Products are shown, but with no WhatsApp / Order button on each one. The website's own WhatsApp and Call stay. Tap Save after changing it."}</span>
          </span>
        </label></>} />
      )}
      {tab === "photos" && (
        <section className="rounded-2xl border border-border bg-surface p-3.5 shadow-[0_1px_2px_rgba(16,24,40,0.06),0_12px_28px_-10px_rgba(16,24,40,0.18)]">
          <SitePhotos hi={hi} cardId={s.cardId} scope="site" part="banners" onChanged={() => void refresh()} />
        </section>
      )}
      {tab === "gallery" && (
        <section className="rounded-2xl border border-border bg-surface p-3.5 shadow-[0_1px_2px_rgba(16,24,40,0.06),0_12px_28px_-10px_rgba(16,24,40,0.18)]">
          <SitePhotos hi={hi} cardId={s.cardId} scope="site" part="gallery" onChanged={() => void refresh()} />
        </section>
      )}
      {/* "Offer / notice" is ONE place (the owner's list, 22 Dec 2026, name 8: "top line, pop-up, banner offer tag"): the line on top and
          the pop-up are the notice box as before; the banner's small offer tag (Banner panel → Offer tag) can be written here too. */}
      {tab === "offer" && (
        <section className="space-y-3 rounded-2xl border border-border bg-surface p-3.5 shadow-[0_1px_2px_rgba(16,24,40,0.06),0_12px_28px_-10px_rgba(16,24,40,0.18)]">
          <p className="px-1 text-[13px] font-bold text-ink">1. {hi ? "ऊपर की लाइन या pop-up" : "A line on top, or a pop-up"}</p>
          <NoticeBox card={card} url={s.url} locked={!paid} onChanged={(c) => setCard((cur) => (cur ? keepTouched(c, cur, touched.current) : c))} />
          <div className="space-y-1.5 rounded-2xl border border-border bg-surface p-3">
            <p className="text-[13px] font-bold text-ink">2. {hi ? "Banner पर छोटा offer tag" : "A small offer tag on the banner"}</p>
            {bCan0.badge ? (<>
              <input className={field} maxLength={BANNER_LIMITS.badge} value={site.banner?.badge ?? ""} placeholder={hi ? "इस हफ़्ते 20% छूट" : "20% off this week"} aria-label={hi ? "Banner का offer tag" : "Offer tag on the banner"}
                onChange={(e) => setBanner({ ...(site.banner ?? {}), badge: e.target.value })} />
              <p className="text-[12px] text-muted">{hi ? "Banner के शब्दों के ऊपर छोटा रंगीन tag। ख़ाली = tag नहीं। लिखकर ऊपर Save दबाएँ।" : "A small coloured tag over the banner's words. Empty = no tag. Write it, then press Save on top."}</p>
            </>) : <p className="text-[12px] text-muted">{hi ? "यह design banner पर offer tag नहीं दिखाता।" : "This design does not draw an offer tag on the banner."}</p>}
          </div>
        </section>
      )}
      {tab === "website" && (
        <section className="space-y-3 rounded-2xl border border-border bg-surface p-3 shadow-[0_1px_2px_rgba(16,24,40,0.06),0_12px_28px_-10px_rgba(16,24,40,0.18)]">
          <label className="flex items-center justify-between gap-3 rounded-xl bg-surface2 px-3 py-2.5">
            <span><span className="block text-sm font-semibold">{hi ? "Computer पर website" : "Website on computers"}</span>
              <span className="text-[11px] text-muted">{siteOn ? (adv ? (hi ? "ON — computer और phone दोनों पर website" : "ON — the website shows on computers and phones") : hi ? "ON — computer पर website, phone पर card" : "ON — website on computers, card on phones") : (hi ? "OFF — हर जगह card दिखता है" : "OFF — the card shows everywhere")}</span></span>
            <input type="checkbox" className="h-5 w-5" checked={siteOn} disabled={busy === "enabled"} onChange={(e) => void setEnabled(e.target.checked)} />
          </label>
          {line("ref")}
          <AdvancedEntry cardId={s.cardId} fetchState />
        </section>
      )}
      {tab === "domain" && (
        <section className="rounded-2xl border border-border bg-surface p-3.5 shadow-[0_1px_2px_rgba(16,24,40,0.06),0_12px_28px_-10px_rgba(16,24,40,0.18)]">
          {/* ONE own-domain screen now: "Your web address" (/poster/site/link). This part only says what is set and opens it. */}
          <p className="text-sm text-muted">{customDomain ? (hi ? `आपका web address: ${customDomain}` : `Your web address: ${customDomain}`) : (hi ? "अपना web address (www.yourshop.com) जोड़ना या बदलना एक ही जगह है।" : "Adding or changing your own web address (www.yourshop.com) has one place.")}</p>
          <Link href="/poster/site/link?open=domain" className="mt-2 inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-brand px-4 text-sm font-semibold text-brand-ink">{hi ? "“आपका web address” में बदलें →" : "Change this in “Your web address” →"}</Link>
        </section>
      )}

      {tab === "look" && (
        <section className="space-y-2.5 rounded-2xl border border-border bg-surface p-3.5 shadow-[0_1px_2px_rgba(16,24,40,0.06),0_12px_28px_-10px_rgba(16,24,40,0.18)]">
          <FoldGroups prefix="look" is={foldIs} tap={foldTap}>
          {/* A Premium website's own design lives on the Premium page (owner, 25 Oct 2026: "premium hai to premium design par jaana chahiye"). */}
          <p className={`text-[11px] text-muted ${lookMode === "style" ? "" : "hidden"}`}>{hi ? "Design बदलना हो तो " : "To change the design, go to "}<Link href="/poster/site/choose?all=1" className="font-semibold text-brand-ink">{hi ? "Website का design (12 में से चुनें)" : "Ready designs"}</Link>.</p>
          {/* Premium: the letters, the top and the corners are the Premium design's own (spec.fonts / spec.hero / spec.shape) — the basic
              site's choices below never reached it, so a tap changed nothing (owner, 25 Oct 2026). */}
          {adv ? (<>
            <div className={lookMode === "style" ? "" : "hidden"}>
              <p className="text-sm font-semibold flex items-center gap-1.5"><Type className="h-4 w-4 text-brand" /> {hi ? "अक्षर (font)" : "Font"}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {HEADING_FONTS.map((f) => <button key={f} type="button" onClick={() => setAdv({ fonts: { ...((adv.fonts as { heading?: string; body?: string }) ?? {}), heading: f } })} className={chip((adv.fonts as { heading?: string } | undefined)?.heading === f)} style={{ fontFamily: `"${f}", Inter, sans-serif` }}>{f}</button>)}
              </div>
            </div>
            {/* The two whole-store designs have one top of their own: the list changed nothing there (owner, 19 Nov 2026), so it is not offered. */}
            {/* A section's layout is picked on that section (Sections tab), the top section included: one job, one place (final review, 24 Nov 2026). */}
            {lookMode !== "sections" ? null : partsDesign ? showroomPicker() : storeDesign ? <p className="rounded-xl bg-surface2 px-3 py-2 text-xs text-muted">{hi ? "इस design के हिस्सों की बनावट इसकी अपनी है। दूसरी बनावट के लिए अपने 12 designs में से दूसरा चुनें; शब्द और photos वही रहेंगे।" : "How the sections are laid out belongs to this design. For another layout, pick another of your 12 designs; your words and photos stay."}</p> : <div>
              <p className="text-sm font-semibold flex items-center gap-1.5"><LayoutTemplate className="h-4 w-4 text-brand" /> {hi ? "ऊपर का हिस्सा कैसा सजे" : "Home banner design"}</p>
              <div className="mt-2">
                {/* eslint-disable-next-line react-hooks/refs -- the pick runs on the tap, never while drawing */}
                {layoutPicker("hero", String(adv.hero ?? ""), pickHero)}
              </div>
            </div>}
            {lookMode === "sections" && !storeDesign && advRows.some((r) => r.key !== "hero") && <div ref={mixBox} className="scroll-mt-24 rounded-xl border border-brand/30 bg-brand-soft/40 p-3">
              <p className="text-sm font-bold">{hi ? "हर हिस्सा" : "Each section"}</p>
              <p className="mt-0.5 text-[11px] text-muted">{hi ? "आपके Home page का हर हिस्सा; आपके business के लिए सुझाए design पहले हैं। कोई एक दबाएँ — खिड़की में तुरंत बदलता है। रंग और अक्षर वही रहते हैं। Website पर लगाने के लिए Save दबाएँ।" : "Each section of your home page, with the designs recommended for your business first. Tap one — the preview changes at once. Colours and letters stay the same, so everything matches. Press Save to put it on the website."}</p>
              <div className="mt-2 space-y-3">
                {/* eslint-disable-next-line react-hooks/refs -- the picks and moves run on the tap, never while drawing */}
                {advRows.filter((r) => r.key !== "hero").map((r) => { const cur = curOf(r.key); return (
                  <div key={r.key}>
                    <button type="button" onClick={() => showAdv(r.key)} className="text-left text-[13px] font-semibold underline decoration-dotted underline-offset-2">{r.name}</button>
                    {(() => { const at = drawnAt.get(r.key); if (!at) return null; return <p className="text-[11px] text-muted">On: {at.on.join(" · ")}{at.list ? " — the products page takes the broad look of this design" : ""}</p>; })()}
                    <div className="mt-1.5">
                      {layoutPicker(r.key, cur, (id) => setAdvSection(r.key, id))}
                    </div>
                  </div>); })}
              </div>
              {mixHeld && dirty && <div className="sticky bottom-2 z-10 mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-brand bg-surface p-2.5 shadow-[0_1px_2px_rgba(16,24,40,0.06),0_12px_28px_-10px_rgba(16,24,40,0.18)]">
                <p className="min-w-0 flex-1 text-[12px] font-semibold">{hi ? "नया design अभी save नहीं हुआ है।" : "Your new design is not saved yet."}</p>
                <button type="button" disabled={busy === "save"} onClick={() => { const back = lastSaved.current; if (!back) return; mixHold.current = false; setMixHeld(false); touched.current.clear(); typed.current = []; tapped.current = []; setCard(back); setDirty(false); focus({ top: true }); }} className="rounded-lg border border-border px-3 py-2 text-xs font-semibold disabled:opacity-50">{hi ? "छोड़ दें (पुराना रखें)" : "Discard (keep the old one)"}</button>
                <button type="button" disabled={busy === "save"} onClick={() => void save()} className="inline-flex items-center gap-1.5 rounded-lg grad-brand px-4 py-2 text-sm font-bold text-white disabled:opacity-60">{busy === "save" && <LoaderCircle className="h-4 w-4 animate-spin" />} {hi ? "Save करें — website पर लगाएँ" : "Save — put it on the website"}</button>
              </div>}
              <p className="mt-2 text-[11px] text-muted">{hi ? "धुँधले रूप आपकी website पर अभी नहीं बन सकते (जैसे फ़ोटो कम हैं)। जो हिस्सा यहाँ नहीं दिख रहा, उसमें अभी कुछ भरा नहीं है — पहले “Text & pages” में भरें।" : "Faded layouts cannot be drawn on your website yet (for example, too few photos). A part that is missing here has nothing in it yet — fill it in “Text & pages” first."}</p>
            </div>}
            <div className={lookMode === "style" ? "" : "hidden"}>
              <p className="text-sm font-semibold">{hi ? "कोने (गोल या सीधे)" : "Corners"}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {SHAPES.map((sh) => <button key={sh} type="button" onClick={() => setAdv({ shape: sh, palette: { ...(adv.palette ?? {}), corners: true } })} className={chip(adv.shape === sh && (!storeDesign || !!palNow.corners))}>{sh === "sharp" ? (hi ? "शार्प" : "Sharp") : sh === "soft" ? (hi ? "सॉफ्ट" : "Soft") : (hi ? "राउंड" : "Round")}</button>)}
              </div>
            </div>
          </>) : (<>
          <div>
            <p className="text-sm font-semibold flex items-center gap-1.5"><Type className="h-4 w-4 text-brand" /> {hi ? "अक्षर (font)" : "Font"}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {FONT_PAIRS.map((f) => <button key={f.key} type="button" onClick={() => setStyle({ font: f.key === "look" ? undefined : f.key })} className={chip((style.font ?? "look") === f.key)} title={f.blurb}>{hi ? f.hi : f.name}</button>)}
            </div>
            <p className="text-[11px] text-muted mt-1">{FONT_PAIRS.find((f) => f.key === (style.font ?? "look"))?.blurb}</p>
          </div>
          <div>
            <p className="text-sm font-semibold flex items-center gap-1.5"><LayoutTemplate className="h-4 w-4 text-brand" /> {hi ? "ऊपर का हिस्सा कैसा सजे" : "Home banner design"}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" onClick={() => setStyle({ hero: undefined })} className={chip(!style.hero)}>{hi ? "अपने-आप" : "Automatic"}</button>
              {HERO_LAYOUTS.map((h) => <button key={h.key} type="button" onClick={() => setStyle({ hero: h.key, blueprint: undefined })} className={chip(style.hero === h.key)} title={h.blurb}>{hi ? h.hi : h.name}</button>)}
            </div>
            <p className="text-[11px] text-muted mt-1">{style.hero ? HERO_LAYOUTS.find((h) => h.key === style.hero)?.blurb : (hi ? "अपने-आप: product की photo हो तो शब्द + picture, banner हो तो बड़ी photo।" : "Automatic: words + picture when you have a product photo, a big photo when you have a banner.")}</p>
          </div>
          <div>
            <p className="text-sm font-semibold">{hi ? "कोने (गोल या सीधे)" : "Corners"}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" onClick={() => setStyle({ radius: undefined })} className={chip(!style.radius)}>{hi ? "कार्ड जैसा" : "Same as the card"}</button>
              {RADII.map((r) => <button key={r.key} type="button" onClick={() => setStyle({ radius: r.key })} className={chip(style.radius === r.key)}>{hi ? r.hi : r.name}</button>)}
            </div>
          </div>
          </>)}
          <div className="rounded-lg bg-surface2 p-3">
            <p className="text-sm font-semibold flex items-center gap-1.5"><Link2 className="h-4 w-4 text-brand" /> {hi ? "किसी वेबसाइट जैसा लुक" : "Copy the look of a website you like"}</p>
            <p className="text-[11px] text-muted mt-0.5">{hi ? "आपकी website उसी तरह की बनेगी: ऊपर का हिस्सा, sections का क्रम, रंग और अक्षर। उसके शब्द, photo या product कभी नहीं। 1–2 मिनट लगते हैं।" : "Yours is made in that style: its top, the order of sections, colour and letters. Never its words, photos or products. Takes 1–2 minutes."}</p>
            <div className="mt-2 flex gap-2">
              <input value={refUrl} onChange={(e) => setRefUrl(e.target.value)} inputMode="url" autoCapitalize="none" spellCheck={false} placeholder="e.g. somebrand.com" className={`${field} mt-0 flex-1`} />
              <button type="button" onClick={copyLook} disabled={busy === "ref" || !refUrl.trim()} className="rounded-lg grad-brand px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">{busy === "ref" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : (hi ? "Copy" : "Copy look")}</button>
            </div>
            {line("ref", "mt-2")}
            {site.reference?.url && <p className="text-[11px] text-muted mt-1.5">{hi ? "अभी का लुक इस वेबसाइट से:" : "Your look is copied from:"} {site.reference.url.replace(/^https?:\/\//, "")}</p>}
          </div>
          </FoldGroups>
        </section>
      )}

      {/* The Banner panel: everything about the home banner in one place. What the design cannot draw is not offered (bannerCan). */}
      {/* The banner of another page (its name, line, photo, shape, position, size, height, one button): the same panel, the row of pages on top. */}
      {tab === "hero" && canPages && card && curSlug !== homeSlugOf(card) && (() => {
        const pg = card.pages.find((p) => p.slug === curSlug); if (!pg) return null;
        const hd = pg.head ?? {};
        const mode = hd.noPhoto ? "none" : hd.photo ? "own" : "auto";
        // The website's own pictures to pick from: the gallery, the product photos, the story's photo.
        const picks = [...new Set(card.pages.flatMap((p) => p.blocks).flatMap((b) => b.kind === "gallery" ? b.images.map((q) => q.url ?? "") : b.kind === "image" || b.kind === "carousel" ? b.images.map((q) => q.url) : b.kind === "product" ? b.items.flatMap((it) => [it.imageUrl ?? "", ...(it.images ?? [])]) : b.kind === "about" ? [b.imageUrl ?? ""] : []).filter((u) => /^(https:\/\/|\/)/.test(u)))].slice(0, 10);
        const CH = (on: boolean) => `rounded-lg border px-3 py-2 text-[13px] font-semibold transition ${on ? "border-brand bg-brand-soft text-brand-ink" : "border-border bg-surface text-ink hover:bg-brand-soft/40"}`;
        const CAP = "text-xs font-semibold text-muted";
        const mast = chromeOf(adv as unknown as Parameters<typeof chromeOf>[0]).mast;
        // The same rule the website draws by (lib/site-banner.ts headKindDrawn); "has a picture" = one of its own, or any the page could take.
        const hasPic = !hd.noPhoto && (!!hd.photo || picks.length > 0 || !!site.hero?.imageUrl || !!site.bannerUrl || !!card.coverUrl || s.images.length > 0);
        const photoPage = opensWithPhotos(pg.blocks);
        const autoKind = headKindDrawn({ ...hd, kind: undefined }, mast, hasPic, photoPage);
        const homeSl = homeSlugOf(card);
        return (
          // eslint-disable-next-line react-hooks/refs -- the changes and uploads run on the tap, never while drawing
          <PageBannerPanel key={curSlug} hi={hi} label={pg.label} head={pg.head} onHead={(patch) => setHead(curSlug, patch)} autoKind={autoKind} drawn={headKindDrawn(hd, mast, hasPic, photoPage)}
            pages={menuPagesOf(card).filter((x) => !x.state && x.id !== pg.id).map((x) => ({ id: x.id, label: x.label }))}
            hasWa={card.links.some((l) => l.type === "whatsapp" && !!l.value)} hasPhone={card.links.some((l) => l.type === "phone" && !!l.value)} hasMap={!!mapLinkOf(card)} onNumbers={() => openPart("you")}
            others={visiblePages.filter((p) => p.slug !== curSlug && p.slug !== homeSl).length} differs={headLookDiffers([...visiblePages, pg], curSlug, homeSl)} onAll={lookOnAll}
            phoneView={phoneView} onPhoneView={setPhoneView} unsaved={dirty} pageBar={pageBar} onStep={previewTop}
            photoSlot={<>
              <div>
                <p className={CAP}>{hi ? "ऊपर की photo" : "Photo on top"}</p>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  <button type="button" aria-pressed={mode === "auto"} onClick={() => setHead(curSlug, { photo: "", noPhoto: false })} className={CH(mode === "auto")}>{hi ? "अपने-आप" : "Automatic"}</button>
                  <label className={`${CH(mode === "own")} inline-flex cursor-pointer items-center gap-1.5`}>{busy === "head" ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />} {hi ? "Photo upload करें" : "Upload a photo"}<input type="file" accept="image/*" className="hidden" onChange={(e) => { void upload(e.target.files?.[0] ?? null, "head"); e.target.value = ""; }} /></label>
                  <button type="button" aria-pressed={mode === "none"} onClick={() => setHead(curSlug, { noPhoto: true })} className={CH(mode === "none")}>{hi ? "कोई photo नहीं" : "No photo"}</button>
                </div>
                <p className="mt-1.5 text-[12px] text-muted">{mode === "auto" ? (hi ? "अपने-आप: इस page की अपनी पहली photo, नहीं तो Home का banner।" : "Automatic: this page’s own first photo, or the Home banner.") : mode === "own" ? (hi ? "इस page पर आपकी चुनी photo दिखती है।" : "This page shows the photo you chose.") : (hi ? "इस page के ऊपर सिर्फ़ शब्द हैं।" : "This page’s top is words only.")}</p>
                {line("save", "mt-2")}
                {picks.length > 0 && <>
                  <p className="mt-2 text-[12px] text-muted">{hi ? "या अपनी photos में से एक चुनें:" : "Or pick one of your photos:"}</p>
                  <div className="mt-1.5 grid grid-cols-5 gap-1.5">
                    {picks.map((u) => (
                      // eslint-disable-next-line @next/next/no-img-element -- a small tile of the owner's own photo to pick from
                      <button key={u} type="button" aria-pressed={hd.photo === u && !hd.noPhoto} onClick={() => setHead(curSlug, { photo: u, noPhoto: false })} className={`overflow-hidden rounded-lg border-2 ${hd.photo === u && !hd.noPhoto ? "border-brand" : "border-transparent"}`}><img src={u} alt="" loading="lazy" className="aspect-square w-full object-cover" /></button>
                    ))}
                  </div>
                </>}
              </div>
              {mode !== "none" && <div>
                <p className={CAP}>{hi ? "Photo का कौन-सा हिस्सा दिखे" : "Which part of the photo to keep"}</p>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {([["", hi ? "अपने-आप" : "Automatic"], ["50% 12%", hi ? "ऊपर" : "Top"], ["50% 50%", hi ? "बीच" : "Middle"], ["50% 88%", hi ? "नीचे" : "Bottom"], ["12% 40%", hi ? "बायाँ" : "Left"], ["88% 40%", hi ? "दायाँ" : "Right"]] as const).map(([fc, name]) => <button key={fc} type="button" aria-pressed={(hd.focus ?? "") === fc} onClick={() => setHead(curSlug, { focus: fc })} className={CH((hd.focus ?? "") === fc)}>{name}</button>)}
                </div>
                <p className="mt-1.5 text-[12px] text-muted">{hi ? "छोटा photo card चौड़ी photo का सिर्फ़ एक हिस्सा दिखाता है। कोई कट रहा हो तो वह तरफ़ चुनें जहाँ वह खड़ा है।" : "A small photo card shows only a part of a wide photo. If someone is cut off, pick the side they stand on."}</p>
              </div>}
            </>} />
        );
      })()}
      {tab === "hero" && autoHero && !(canPages && card && curSlug !== homeSlugOf(card)) && (
          <BannerPanel pageBar={pageBar} onStep={previewTop} onShowSlide={showSlide}
            slideSpots={slideOn ? slides0.filter((sl) => sl && sl.headline).length === slides0.length ? slides0.map((sl) => ({ name: sl.headline, side: sl.side, place: sl.place })) : undefined : undefined}
            onSlideSpot={(i, patch) => setHero({ slides: slides0.map((sl, j) => (j === i ? { ...sl, ...patch } : sl)) })} hi={hi} banner={site.banner} onChange={setBanner} can={bCan} kind={bKind} unsaved={dirty} fullName={ADV_HERO_NAMES["full-bleed"][hi ? 1 : 0]}
            headline={slideOn ? slides0[0].headline : site.hero?.headline ?? ""} sub={slideOn ? slides0[0].sub ?? "" : site.hero?.sub ?? ""}
            headlineHint={s.defaults.headline} subHint={s.defaults.sub} onWords={setTop} slideOn={slideOn} slidesCount={slides0.filter((sl) => sl && sl.headline).length}
            autoKicker={autoHero.kicker} autoBtns={{ primary: autoHero.primary.label, ...(autoHero.secondary ? { secondary: autoHero.secondary.label } : {}) }}
            pages={menuPagesOf(card).filter((x) => !x.state).map((x) => ({ id: x.id, label: x.label }))}
            hasWa={card.links.some((l) => l.type === "whatsapp" && !!l.value)} hasPhone={card.links.some((l) => l.type === "phone" && !!l.value)} hasMap={!!mapLinkOf(card)} onNumbers={() => openPart("you")}
            stats={site.home?.stats} autoStats={autoFacts} onStats={(st) => setHome({ stats: st })}
            phoneView={phoneView} onPhoneView={setPhoneView} onPhonePhoto={(file) => void upload(file, "phone")} phoneBusy={busy === "phone"} phoneNote={line("phone", "mt-2")}
            designSlot={bKind === "adv"
              // eslint-disable-next-line react-hooks/refs -- the pick runs on the tap, never while drawing
              ? <div><p className="text-xs font-semibold text-muted">{hi ? "Banner का design" : "Banner design"}</p><p className="mb-2 text-[12px] text-muted">{hi ? "कोई design दबाएँ — preview तुरंत बदलता है।" : "Tap a design — the preview changes at once."}</p>{layoutPicker("hero", String(adv?.hero ?? ""), (id) => sheetLayout("hero", id))}</div>
              : bKind === "whole" ? (lookParts.hero
                ? <div><p className="text-xs font-semibold text-muted">{hi ? "Banner का design" : "Banner design"}</p><p className="mb-2 text-[12px] text-muted">{hi ? "कोई design दबाएँ — preview तुरंत बदलता है।" : "Tap a design — the preview changes at once."}</p>{partPicker("hero")}</div>
                : <p className="rounded-lg bg-brand-soft/40 px-3 py-2 text-[12px] leading-snug text-ink">{hi ? "इस banner की बनावट इस design की अपनी है। दूसरी बनावट के लिए अपने 12 designs में से दूसरा चुनें; शब्द और photos वही रहेंगे।" : "How this banner is laid out belongs to this design. For another layout, pick another of your 12 designs; your words and photos stay."}</p>)
              : <button type="button" onClick={() => openPart("look")} className="flex w-full items-center justify-between gap-2 rounded-xl border border-border px-3 py-2.5 text-left text-sm font-semibold">{hi ? "Banner का design बदलना है? “Design” खोलें" : "Want another banner design? Open “Design”"}<span className="text-brand-ink">→</span></button>}
            wordsSlot={<label className="flex items-center justify-between rounded-lg bg-surface2 px-3 py-2.5"><span className="text-sm font-medium">{hi ? "बड़ी लाइन के नीचे मेरी फ़ोटो + नाम" : "My photo + name under the big line"}</span><input type="checkbox" className="h-5 w-5" checked={!site.hideProfile} onChange={(e) => set({ hideProfile: !e.target.checked })} /></label>}
            photoSlot={<>
              <BannerKeep hi={hi} card={card} onKeep={keepBanner} onReplace={replaceBanner} replacing={busy === "hero"} onPhotos={() => openPart("photos")} />
          <div>
            <p className="text-xs font-semibold text-muted mb-1.5">{hi ? "ऊपर की इमेज (प्रोडक्ट या लोगो)" : "Picture at the top (a product or your logo)"}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setHero({ imageUrl: "" })} className={`h-16 w-16 rounded-xl border-2 grid place-items-center text-[11px] ${site.hero?.imageUrl === "" ? "border-brand bg-brand-soft" : "border-border"}`}>{hi ? "कोई नहीं" : "None"}</button>
              {s.images.map((im) => <button key={im.url} type="button" title={im.label} onClick={() => setHero({ imageUrl: im.url })} className={`h-16 w-16 rounded-xl border-2 overflow-hidden bg-white ${site.hero?.imageUrl === im.url ? "border-brand" : "border-border"}`}><Thumb src={im.url} alt={im.label} /></button>)}
              {site.hero?.imageUrl && !s.images.some((im) => im.url === site.hero?.imageUrl) && <span className="h-16 w-16 rounded-xl border-2 border-brand overflow-hidden bg-white"><Thumb src={site.hero.imageUrl} alt="" /></span>}
              <label className="h-16 w-16 rounded-xl border-2 border-dashed border-border grid place-items-center text-[11px] cursor-pointer">{busy === "hero" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : (hi ? "+ जोड़ें" : "+ Add")}<input type="file" accept="image/*" className="hidden" onChange={(e) => upload(e.target.files?.[0] ?? null, "hero")} /></label>
            </div>
            {line("hero", "mt-2")}
            <button type="button" onClick={aiHeroPhoto} disabled={busy === "aiphoto"} className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-brand/40 bg-brand-soft px-3 py-2 text-xs font-semibold text-brand-ink disabled:opacity-60">
              {busy === "aiphoto" ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />} Make a new AI photo<CreditPrice credits={SITE_PHOTO_CREDITS} />
            </button>
            {line("ai", "mt-2")}
            <p className="text-[11px] text-muted mt-1">{hi ? "कुछ न चुनें तो पहले product की photo लग जाती है। अपनी खुद की फ़ोटो यहाँ न लगाएँ।" : "If you choose nothing, your first product photo is used. Do not put a photo of your own face here."}</p>
          </div>
            </>}
            slidesSlot={<SlidesEditor hi={hi} card={card} images={s.images} slides={site.hero?.slides ?? []} onChange={(slides) => setHero({ slides })} cardId={s.cardId} can={bCan} all={{ side: site.banner?.side, place: site.banner?.place }} onShow={showSlide} />}
            buttonsSlot={<div className="space-y-3 rounded-xl border border-border p-3">
              <label className="block"><span className="text-xs font-semibold text-muted">{hi ? "WhatsApp बटन के शब्द (पूरी website पर)" : "Words on the WhatsApp button (all over the website)"}</span><input value={site.hero?.ctaLabel ?? ""} onChange={(e) => setHero({ ctaLabel: e.target.value })} placeholder="WhatsApp" maxLength={30} className={field} /><span className="mt-1 block text-[11px] text-muted">{hi ? "यह banner के अपने-आप वाले WhatsApp बटन और page के नीचे वाले WhatsApp बटन पर लिखा आता है।" : "Shown on the banner's automatic WhatsApp button and on the WhatsApp button at the foot of the page."}</span></label>
          <div>
            <p className="text-sm font-semibold">{hi ? "गोल बटन (वेबसाइट पर)" : "Round button on the website"}</p>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {([["whatsapp", "WhatsApp"], ["call", hi ? "Call" : "Call"], ["none", hi ? "कोई नहीं" : "None"]] as const).map(([k, l]) => <button key={k} type="button" onClick={() => set({ float: k })} className={chip((site.float ?? "whatsapp") === k)}>{l}</button>)}
            </div>
            <p className="text-[11px] text-muted">{hi ? "कंप्यूटर पर यह गोल बटन नीचे-बाएँ रहता है। फ़ोन पर नीचे Call · WhatsApp · Directions की पट्टी हमेशा रहती है।" : "On a computer the round button sits at the bottom left. On a phone, a Call · WhatsApp · Directions bar is always at the bottom."}</p>
          </div>
            </div>}
            offerSlot={<button type="button" onClick={() => openPart("offer")} className="flex w-full items-center justify-between gap-2 rounded-xl border border-border px-3 py-2.5 text-left text-sm font-semibold">📣 {hi ? "Offer की पट्टी या pop-up लगाना है? “Offer / pop-up” खोलें" : "Want an offer bar or a pop-up? Open “Offer / pop-up”"}<span className="text-brand-ink">→</span></button>}
          />
      )}

      {tab === "home" && (
        <section className="space-y-4 rounded-2xl border border-border bg-surface p-3.5 shadow-[0_1px_2px_rgba(16,24,40,0.06),0_12px_28px_-10px_rgba(16,24,40,0.18)]">
          {/* (a Premium website's sections are moved and hidden in "Sections"; this older list never reached one) */}
          {!adv && <div>
            <p className="text-sm font-semibold">{hi ? "पहले पेज के हिस्से" : "Sections of the first page"}</p>
            <p className="text-[11px] text-muted mt-0.5">{hi ? "ऊपर-नीचे करें या छुपाएँ। शब्द बदलने के लिए पूरा editor खोलें।" : "Move up or down, or hide. To change the words, open the full editor."}</p>
            <ul className="mt-2 space-y-1.5">
              {sections.map((sec, i) => {
                const off = hiddenSections.has(sec.key);
                return (
                  <li key={sec.key} className={`flex items-center gap-2 rounded-lg border border-border px-2.5 py-2 ${off ? "opacity-50" : ""}`}>
                    <span className="flex-1 truncate text-sm">{sectionLabel(sec, card.language)}{sec.kind !== "block" && <span className="ml-1.5 rounded-full bg-brand-soft px-1.5 py-0.5 text-[10px] font-semibold text-brand-ink">{hi ? "preview" : "preview"}</span>}</span>
                    <button type="button" onClick={() => move(sec.key, -1)} disabled={i === 0} className="rounded p-1 text-muted disabled:opacity-30" aria-label="Up"><ChevronUp className="h-4 w-4" /></button>
                    <button type="button" onClick={() => move(sec.key, 1)} disabled={i === sections.length - 1} className="rounded p-1 text-muted disabled:opacity-30" aria-label="Down"><ChevronDown className="h-4 w-4" /></button>
                    <button type="button" onClick={() => toggleSection(sec.key)} className="rounded p-1 text-muted" aria-label={off ? "Show" : "Hide"}>{off ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
                  </li>
                );
              })}
            </ul>
            {(site.home?.order?.length || site.home?.hidden?.length) ? <button type="button" onClick={() => setHome({ order: undefined, hidden: undefined })} className="mt-2 text-xs font-semibold text-brand-ink">{hi ? "पहले वाले क्रम पर वापस" : "Back to the original order"}</button> : null}
          </div>}
          <div>
            <p className="text-sm font-semibold">{hi ? "भरोसे के नंबर (बड़ी लाइन के नीचे)" : "Numbers that make people trust you (under the big line)"}</p>
            <p className="text-[11px] text-muted mt-0.5">{hi ? "कार्ड की जानकारी से अपने-आप बनते हैं। 3 से कम हों तो पट्टी नहीं दिखती। आप अपने भी लिख सकते हैं, पर सच ही लिखें।" : "Made from the details on your card. The strip shows only if there are 3 or more. You can write your own, but only true ones."}</p>
            <div className="mt-2 grid gap-2">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="grid grid-cols-[1fr_2fr] gap-2">
                  <input value={stats[i]?.value ?? ""} onChange={(e) => setStat(i, { value: e.target.value })} placeholder={["4.8★", "Since 2015", "12+", "7 days"][i]} maxLength={24} className={`${field} mt-0`} />
                  <input value={stats[i]?.label ?? ""} onChange={(e) => setStat(i, { label: e.target.value })} placeholder={["customer reviews", "years of trust", "products", "open every day"][i]} maxLength={40} className={`${field} mt-0`} />
                </div>
              ))}
            </div>
            {site.home?.stats && <button type="button" onClick={() => setHome({ stats: undefined })} className="mt-2 text-xs font-semibold text-brand-ink">{hi ? "अपने-आप वाले पर वापस" : "Back to automatic"}</button>}
          </div>
        </section>
      )}

      {tab === "header" && (() => {
        const menuPages = menuPagesOf(card);
        const full = !!adv && !storeDesign && !partsDesign;
        // The parts of the home page a menu line can lead to, named as the page's own bar names them (barRows).
        const homeOff = new Set(site.home?.hidden ?? []);
        const homeParts = keyRows.length ? keyRows.filter((r) => !r.hidden).map((r) => ({ id: r.id, label: r.name }))
          : adv ? (card.pages.find((p) => p.slug === homeSlugOf(card))?.blocks ?? []).filter((b) => !homeOff.has(b.id) && !isEmptyBlock(b)).map((b) => ({ id: `blk:${b.id}`, label: homeRows.find((r) => r.blk === b.id)?.name || ("title" in b ? (b.title ?? "").trim() : "") || sectionLabel({ key: b.id, kind: "block", block: b }, hi ? "hi" : "en") }))
          : sections.filter((x) => !homeOff.has(x.key)).map((x) => ({ id: `hk:${x.key}`, label: sectionLabel(x, hi ? "hi" : "en") }));
        // What the "phone and address" design writes in its line (site-adv/nav.tsx: the first address, else the city; the first phone).
        const addr = card.pages.flatMap((p) => p.blocks).map((b) => (b.kind === "location" ? (b.address ?? "").trim() : "")).find(Boolean) ?? card.seo?.city ?? "";
        const phone = card.links.find((l) => l.type === "phone" && !!l.value)?.value ?? "";
        return (
          <HeaderPanel onStep={previewTop} hi={hi} header={site.header} onChange={setHeader} pages={menuPages} homeParts={homeParts} partNow={adv ? (sec) => partOnShow(card, sec) : undefined} full={full} unsaved={dirty}
            onAddPage={addMenuPage} onEditPage={editMenuPage}
            onShowPage={showMenuPage}
            premium={!!adv} autoCta={adv ? headerButtonOf(adv.seed) : ""} dropdowns={!!adv} logoShown={!(adv && typeof adv.seed === "string" && adv.seed.includes("|fix:bridal-lookbook"))}
            autoLayout={full ? chromeOf(adv as unknown as Parameters<typeof chromeOf>[0]).header : undefined}
            name={card.company ?? ""} onName={(v) => slotText("header.name", v)}
            logoUrl={site.logoUrl || undefined} onLogo={(file) => upload(file, "logo")} onLogoClear={() => set({ logoUrl: "" })} logoBusy={busy === "logo"} logoNote={line("logo")}
            lineSlot={<NoticeBox card={card} url={s.url} locked={!paid} onChanged={noticeChanged} />}
            stripText={[addr, phone].filter(Boolean).join(" · ")} onNumbers={() => openPart("you")}
            hasWa={card.links.some((l) => l.type === "whatsapp" && !!l.value)} hasPhone={!!phone}
            onRenamePage={renameMenuPage} onDeletePage={deleteMenuPage}
            hasMap={card.links.some((l) => l.type === "location" && /^https?:\/\//i.test(l.value.trim())) || card.pages.some((p) => p.blocks.some((b) => b.kind === "location" && (!!(b.address ?? "").trim() || /^https?:\/\//i.test((b.mapUrl ?? "").trim()))))} />
        );
      })()}

      {tab === "pages" && (
        <section className="space-y-2 rounded-2xl border border-border bg-surface p-3.5 shadow-[0_1px_2px_rgba(16,24,40,0.06),0_12px_28px_-10px_rgba(16,24,40,0.18)]">
          <p className="text-sm font-semibold">{hi ? "वेबसाइट पर कौन से pages दिखें" : "Pages shown on the website"}</p>
          {s.pages.map((p) => {
            const h = new Set(site.hidden ?? []);
            return (
              <label key={p.slug} className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
                <span className="text-sm">{p.label} <span className="text-[11px] text-muted">· {p.blocks} {hi ? "हिस्से" : "sections"}</span></span>
                <input type="checkbox" className="h-5 w-5" checked={!h.has(p.slug)} onChange={(e) => { if (e.target.checked) h.delete(p.slug); else h.add(p.slug); set({ hidden: [...h] }); }} />
              </label>
            );
          })}
          {(() => { const h = new Set(site.hidden ?? []); const on = !h.has("updates"); return (
            <label className="flex items-center justify-between rounded-lg border border-brand/40 bg-brand-soft/30 px-3 py-2">
              <span className="text-sm">{hi ? "Updates" : "Updates"} <span className="text-[11px] text-muted">· {hi ? "आपके रोज़ के पोस्टर का पेज (अपने-आप)" : "your daily posters as a page (automatic)"}</span></span>
              <input type="checkbox" className="h-5 w-5" checked={on} onChange={(e) => { if (e.target.checked) h.delete("updates"); else h.add("updates"); set({ hidden: [...h] }); }} />
            </label>
          ); })()}
          <button type="button" onClick={() => { setGroup("content"); pick("text"); }} className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-brand-ink">{hi ? "हर page का text बदलें, नया page जोड़ें" : "Change any page's text, add a page"} →</button>
        </section>
      )}

      {/* "Next" under every part of the first screen's list, in its order (the owner's list, 22 Dec 2026, rule 4: "har hissa ek jaisa chale —
          chhote kadam, Next"): a step of Contact / About us goes to its next step, a part to the next part; after the last, back to the list. */}
      {(() => { const at = PART_FLOW.indexOf(tab); if (at < 0 || (tab === "hero" && canPages && !!card && curSlug !== homeSlugOf(card))) return null;
        const nx = PART_FLOW[at + 1] as Tab | undefined, set = nx ? stepSetOf(nx) : undefined, st = set?.steps.find((x) => x.key === nx);
        // the next step of the same place by its own name; another place, or a plain part, by the name the first screen gives it
        const sp = nx ? START_PARTS.find((x) => x.key === (set ? set.steps[0].key : nx)) : undefined;
        const name = !nx ? "" : set && st && set === stepSetOf(tab) ? (hi ? st.hi : st.en) : nx === "products" ? (allTabs.find((t) => t.key === "products")?.label ?? "Products") : sp ? (hi ? sp.hi : sp.en) : lab(nx)[0];
        return (
          <div className="space-y-1.5 px-1">
            {embedDirty && <p className="text-[12px] font-semibold text-[#b45309]">{hi ? "पहले ऊपर Save दबाएँ, फिर आगे बढ़ें।" : "Press Save on top first, then go on."}</p>}
            <button type="button" onClick={() => contactGo(nx)} className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-border bg-surface py-3 text-sm font-semibold text-brand-ink hover:bg-surface2">
              {nx ? (hi ? `अगला: ${name}` : `Next: ${name}`) : (hi ? "हो गया — list पर वापस" : "Done — back to the list")} <ChevronLeft className="h-4 w-4 rotate-180" />
            </button>
          </div>); })()}
      </>)}
      </div>
      {unlock && <UnlockDialog reason="Make good-looking AI photos for your website." onClose={() => { setUnlock(false); access.refresh(); }} />}
    </div>
  );
}

/** The Premium website's sliding banners (owner, 23 Oct 2026): up to 3, each its own big line, small line and picture. "AI से लिखें"
 *  fills three different big lines from the card's facts (/api/site/slides); the owner changes anything, then Save. */
/** The banner photos and, under each, which part of it stays in view (owner, 25 Nov 2026: "banner ko edit kar rahe hain to usi page pe
 *  saath me banner ke next option bhi de do"): first on the banner's screen and on its section card, with the way to change the photos. */
function BannerKeep({ hi, card, onKeep, onPhotos, onReplace, replacing }: { hi: boolean; card: Card; onKeep: (i: number, f: string) => void; onPhotos: () => void; onReplace: (i: number, file: File | null) => void; replacing: boolean }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const h = card.site?.hero;
  const all = h?.slides ?? [];
  // As the website draws it (photos/route.ts siteTop): two or more banners with a big line slide, each its own picture; else one banner.
  const many = all.filter((x) => x && x.headline).length >= 2;
  const one = card.site?.bannerUrl || card.coverUrl || "";
  const rows = many
    ? all.map((x, i) => ({ i, url: x.imageUrl || (i === 0 ? one : ""), own: x.focusOwn ? x.focus ?? "" : "" })).filter((r) => r.url)
    : one ? [{ i: -1, url: one, own: h?.focusOwn ? h.focus ?? "" : "" }] : [];
  return (
    <div className="space-y-2 rounded-xl border border-border bg-surface2/50 p-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-bold text-ink">{T("Banner photo — which part to keep", "Banner photo — कौन सा हिस्सा दिखे")}</p>
        <button type="button" onClick={onPhotos} className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-border bg-surface px-2 py-1 text-[11px] font-semibold text-ink hover:border-brand/60"><Camera className="h-3.5 w-3.5" /> {T("Change photos", "Photo बदलें")}</button>
      </div>
      {rows.length === 0 && <p className="text-[11px] text-muted">{T("No banner photo yet — tap Change photos.", "अभी banner photo नहीं है — Photo बदलें दबाएँ।")}</p>}
      {rows.map((r) => (
        <div key={r.i} className="flex items-center gap-2">
          <span className="h-10 w-16 shrink-0 overflow-hidden rounded-md border border-border bg-white"><Thumb src={r.url} alt="" /></span>
          <div className="min-w-0 flex-1">
            {many && <p className="text-[11px] font-semibold text-muted">{T(`Banner ${r.i + 1}`, `Banner ${r.i + 1}`)}</p>}
            <div className="flex flex-wrap gap-1">
              {KEEP.map(([f, en, hn]) => {
                const on = r.own === f;
                return <button key={f || "auto"} type="button" aria-pressed={on} onClick={() => onKeep(r.i, f)} className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${on ? "border-brand bg-brand-soft text-brand-ink" : "border-border bg-surface text-ink"}`}>{T(en, hn)}</button>;
              })}
              <label className={`inline-flex cursor-pointer items-center gap-1 rounded-md border border-brand/50 bg-surface px-2 py-0.5 text-[11px] font-semibold text-brand-ink hover:bg-brand-soft ${replacing ? "pointer-events-none opacity-60" : ""}`}>
                <Camera className="h-3 w-3" /> {replacing ? T("Uploading…", "Upload हो रही है…") : T("Replace photo", "Photo बदलें")}
                <input type="file" accept="image/*" className="sr-only" disabled={replacing} onChange={(e) => { const file = e.target.files?.[0] ?? null; e.target.value = ""; onReplace(r.i, file); }} />
              </label>
            </div>
          </div>
        </div>
      ))}
      <p className="text-[11px] text-muted">{T("If a person is cut off in the banner, pick the side they stand on. The window shows it at once; press Save to keep it.", "Banner में कोई कट रहा हो तो वो जिस तरफ़ है वो चुनें। ऊपर तुरंत दिखेगा; रखने के लिए Save दबाएँ।")}</p>
    </div>
  );
}
function SlidesEditor({ hi, card, images, slides, onChange, cardId, can, all, onShow }: { hi: boolean; card: Card; images: { label: string; url: string }[]; slides: HeroSlide[]; onChange: (s: HeroSlide[]) => void; cardId: string;
  /** What this banner design can draw, and the place set for all banners (site.banner): each banner may have its own place for its words. */
  can?: BannerCan; all?: { side?: string; place?: string }; onShow?: (i: number) => void }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const photos = useMemo(() => {
    const gallery = card.pages.flatMap((p) => p.blocks).flatMap((b) => (b.kind === "gallery" ? b.images.map((g) => g.url) : []));
    const all = [card.site?.hero?.imageUrl, card.coverUrl, ...gallery, ...images.filter((im) => im.label !== "Logo").map((im) => im.url)];
    // (the photos a ready website came with stand on our own address: "/art/…")
    return [...new Set(all.filter((u): u is string => !!u && !!picUrl(u)))].slice(0, 14);
  }, [card, images]);
  const setOne = (i: number, patch: Partial<HeroSlide>) => { onChange(slides.map((x, j) => (j === i ? { ...x, ...patch } : x))); if ("side" in patch || "place" in patch || "imageUrl" in patch) onShow?.(i); };
  async function write() {
    setBusy(true); setErr("");
    const r = await api<{ slides?: { headline: string; sub: string }[]; error?: string }>("/api/site/slides", { method: "POST", json: { card_id: cardId } }).catch(() => null);
    setBusy(false);
    if (!r?.ok || !r.data.slides) { setErr(r?.data.error || T("Could not write them. Try again.", "नहीं लिख पाए। दोबारा try करें।")); return; }
    onChange(r.data.slides.map((x, i) => ({ headline: x.headline, sub: x.sub, ...(slides[i]?.imageUrl || photos[i] ? { imageUrl: slides[i]?.imageUrl || photos[i] } : {}), ...(slides[i]?.side ? { side: slides[i].side } : {}), ...(slides[i]?.place ? { place: slides[i].place } : {}) })));
  }
  const SIDE: Record<string, string> = { left: T("Left", "बाएँ"), center: T("Centre", "बीच में"), right: T("Right", "दाएँ") };
  const PLACE: Record<string, string> = { top: T("Top", "ऊपर"), middle: T("Middle", "बीच"), bottom: T("Bottom", "नीचे") };
  const sc = (on: boolean) => `rounded-md border px-2 py-1 text-[11.5px] font-semibold ${on ? "border-brand bg-brand text-white" : "border-border bg-surface text-ink hover:bg-brand-soft/40"}`;
  return (
    <div className="space-y-2.5 rounded-xl border-2 border-ai/30 bg-ai-soft/20 p-3">
      <div className="flex items-start justify-between gap-2">
        <div><p className="text-sm font-bold">🎞️ {T("Sliding banners", "बदलते banner")} <span className="ml-1 rounded-full bg-ai-soft px-1.5 py-0.5 text-[10px] font-bold uppercase text-ai">Premium</span></p>
          <p className="text-[11px] text-muted">{T("2–3 banners at the top that change by themselves, each with its own heading.", "ऊपर 2–3 banner जो अपने-आप बदलते हैं, हर एक की अपनी heading।")}</p></div>
        <button type="button" onClick={() => void write()} disabled={busy} className="inline-flex shrink-0 items-center gap-1 rounded-lg grad-brand px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-60">{busy ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />} {T("Write with AI", "AI से लिखें")}</button>
      </div>
      {err && <p className="text-xs text-danger">{err}</p>}
      {slides.map((sl, i) => (
        <div key={i} className="space-y-1.5 rounded-lg border border-border bg-surface p-2">
          <div className="flex items-center gap-2"><span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-ai text-[10px] font-bold text-white">{i + 1}</span>
            <input value={sl.headline} onChange={(e) => setOne(i, { headline: e.target.value.slice(0, 90) })} placeholder={T("Big line", "बड़ी लाइन")} className={`${field} mt-0`} />
            <button type="button" disabled={i === 0} aria-label={T("Move up", "ऊपर करें")} title={T("Move up", "ऊपर करें")} onClick={() => onChange(slides.map((x, j) => (j === i - 1 ? slides[i] : j === i ? slides[i - 1] : x)))} className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-border disabled:opacity-30"><ChevronUp className="h-4 w-4" /></button>
            <button type="button" disabled={i === slides.length - 1} aria-label={T("Move down", "नीचे करें")} title={T("Move down", "नीचे करें")} onClick={() => onChange(slides.map((x, j) => (j === i + 1 ? slides[i] : j === i ? slides[i + 1] : x)))} className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-border disabled:opacity-30"><ChevronDown className="h-4 w-4" /></button>
            <button type="button" onClick={() => onChange(slides.filter((_, j) => j !== i))} className="shrink-0 text-xs text-muted underline">{T("Remove", "हटाएँ")}</button></div>
          <input value={sl.sub ?? ""} onChange={(e) => setOne(i, { sub: e.target.value.slice(0, 240) })} placeholder={T("Small line (optional)", "छोटी लाइन (optional)")} className={`${field} mt-0`} />
          {photos.length > 0 && (
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {photos.map((u) => <button key={u} type="button" onClick={() => setOne(i, { imageUrl: u, focus: undefined, focusOwn: undefined })} className={`h-11 w-16 shrink-0 overflow-hidden rounded-md border-2 bg-white ${sl.imageUrl === u ? "border-brand" : "border-transparent"}`}><Thumb src={u} alt="" /></button>)}
            </div>
          )}
          {/* This banner's own place for its words (owner, 15 Dec 2026: one banner left, the next right). Unset = as set for all banners. */}
          {can && (can.side.length > 0 || can.place) && (
            <div className="space-y-1 rounded-md bg-surface2 px-2 py-1.5">
              <p className="text-[11px] font-semibold text-muted">{T("Words on this banner", "इस banner पर शब्द कहाँ")}</p>
              {/* Six buttons, the place in use shown picked; a pick equal to the one for all banners is stored as nothing. */}
              {can.side.length > 0 && <div className={`grid gap-1 ${can.side.length === 2 ? "grid-cols-2" : "grid-cols-3"}`}>
                {can.side.map((k) => { const allS = all?.side ?? can.home.side, now = sl.side ?? allS; return <button key={k} type="button" aria-pressed={now === k} onClick={() => setOne(i, { side: k === allS ? undefined : k })} className={sc(now === k)}>{SIDE[k]}</button>; })}
              </div>}
              {can.place && <div className="grid grid-cols-3 gap-1">
                {(["top", "middle", "bottom"] as const).map((k) => { const allP = all?.place ?? can.home.place, now = sl.place ?? allP; return <button key={k} type="button" aria-pressed={now === k} onClick={() => setOne(i, { place: k === allP ? undefined : k })} className={sc(now === k)}>{PLACE[k]}</button>; })}
              </div>}
            </div>
          )}
        </div>
      ))}
      {slides.length < 3 && <button type="button" onClick={() => onChange([...slides, { headline: "", imageUrl: photos[slides.length] }])} className="w-full rounded-lg border-2 border-dashed border-border py-2 text-xs font-semibold text-muted">+ {T("Add a banner", "banner जोड़ें")}</button>}
      {slides.length === 1 && <p className="text-[11px] text-muted">{T("Add at least 2 to make them slide.", "बदलने के लिए कम से कम 2 banner चाहिए।")}</p>}
    </div>
  );
}

/** `fresh` (a card just saved elsewhere, or a tab's unsaved copy) with the parts of the website this page changed and has not saved
 *  taken from `mine`. The top's words stay mine; its pictures and banners' pictures come from `fresh` (the Photos tab sets those). */
function keepTouched(fresh: Card, mine: Card, touched: Set<string>): Card {
  if (!touched.size) return fresh;
  const a = (fresh.site ?? { enabled: true }) as Record<string, unknown>;
  const b = (mine.site ?? { enabled: true }) as Record<string, unknown>;
  const site: Record<string, unknown> = { ...a };
  for (const k of touched) {
    if (k === "hero") {
      const fh = (a.hero ?? {}) as Hero, mh = (b.hero ?? {}) as Hero;
      const fs = fh.slides ?? [], ms = mh.slides ?? [];
      const n = Math.max(fs.length, ms.length);
      const slides = n ? Array.from({ length: n }, (_, i) => ({ ...(fs[i] ?? {}), ...(ms[i] ?? {}), ...(fs[i]?.imageUrl ? { imageUrl: fs[i].imageUrl } : {}) }) as HeroSlide).filter((x) => x.headline !== undefined) : undefined;
      site.hero = { ...fh, headline: mh.headline, sub: mh.sub, ctaLabel: mh.ctaLabel, ...(slides ? { slides } : {}) };
    } else if (!k.includes(":")) site[k] = b[k];
  }
  // A page's top changed here and not saved yet ("head:<slug>"): its name and top stay mine; the rest of the page is the fresh one.
  const pages = fresh.pages.map((p) => { const m = touched.has(`head:${p.slug}`) ? mine.pages.find((q) => q.slug === p.slug) : undefined; if (!m) return p; const { head: _h, ...bare } = p; void _h; return { ...bare, label: m.label, ...(m.head ? { head: m.head } : {}) }; });
  return { ...fresh, pages, site: site as Card["site"] };
}

/** One heading of a long part: a bar, and its boxes under it when open. */
function Fold({ title, open, onToggle, children }: { title: React.ReactNode; open: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <div className={`rounded-xl border ${open ? "border-brand/40" : "border-border"}`}>
      <button type="button" onClick={onToggle} aria-expanded={open} className={`flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm font-semibold ${open ? "rounded-t-xl bg-brand-soft/50" : "rounded-xl"}`}>
        <ChevronDown className={`h-4 w-4 shrink-0 text-brand transition-transform ${open ? "" : "-rotate-90"}`} /><span className="min-w-0 flex-1">{title}</span>
      </button>
      {open && <div className="space-y-3 p-3">{children}</div>}
    </div>
  );
}
/** Folds the groups of a part by themselves: every <div> that starts with its heading line becomes a bar with the rest under it. */
function FoldGroups({ prefix, is, tap, children }: { prefix: string; is: (id: string, first: boolean) => boolean; tap: (id: string, first: boolean) => void; children: React.ReactNode }) {
  const flat: React.ReactNode[] = [];
  const walk = (n: React.ReactNode) => Children.forEach(n, (c) => { if (isValidElement(c) && c.type === Fragment) walk((c.props as { children?: React.ReactNode }).children); else flat.push(c); });
  walk(children);
  let n = 0;
  return <>{flat.map((c, i) => {
    if (!isValidElement(c) || c.type !== "div") return <Fragment key={i}>{c}</Fragment>;
    // A group switched off for this screen (className "hidden") is not drawn at all.
    if (/(^|\s)hidden(\s|$)/.test(String((c.props as { className?: string }).className ?? ""))) return null;
    const kids = Children.toArray((c.props as { children?: React.ReactNode }).children);
    const head = kids[0];
    if (!isValidElement(head) || head.type !== "p" || !/font-semibold/.test(String((head.props as { className?: string }).className ?? ""))) return <Fragment key={i}>{c}</Fragment>;
    const id = `${prefix}:${n}`, first = n === 0; n += 1;
    return <Fold key={i} title={(head.props as { children?: React.ReactNode }).children} open={is(id, first)} onToggle={() => tap(id, first)}>{kids.slice(1)}</Fold>;
  })}</>;
}

/** A small drawing of one Showroom look (editor → Section designs): grey blocks for photos, dark for words and buttons. */
function ShowroomSketch({ part, id }: { part: ShowroomPartKey; id: string }) {
  const P = "#cfd3d8", D = "#1f2328", L = "#9aa1a9", B = "#f4f5f6";
  const body = (() => {
    if (part === "header") {
      if (id === "float") return (<><rect x="0" y="0" width="96" height="56" fill={B} /><rect x="6" y="6" width="84" height="12" rx="4" fill="#fff" stroke={P} /><rect x="10" y="10" width="14" height="4" rx="1" fill={D} /><rect x="58" y="10" width="14" height="4" rx="2" fill={D} /><circle cx="80" cy="12" r="3" fill={L} /><rect x="6" y="24" width="84" height="28" rx="4" fill={P} /></>);
      if (id === "bar") return (<><rect x="0" y="0" width="96" height="56" fill={B} /><rect x="0" y="0" width="96" height="16" fill="#fff" /><line x1="0" y1="16" x2="96" y2="16" stroke={P} /><rect x="6" y="6" width="14" height="4" rx="1" fill={D} /><rect x="38" y="7" width="22" height="2" fill={L} /><rect x="68" y="5" width="14" height="5" rx="2.5" fill={D} /><circle cx="88" cy="8" r="3" fill={L} /><rect x="6" y="22" width="84" height="30" rx="4" fill={P} /></>);
      return (<><rect x="0" y="0" width="96" height="56" fill={B} /><rect x="0" y="0" width="96" height="22" fill="#fff" /><line x1="0" y1="22" x2="96" y2="22" stroke={P} /><rect x="38" y="4" width="20" height="6" rx="1" fill={D} /><circle cx="88" cy="7" r="3" fill={L} /><rect x="22" y="15" width="52" height="2" fill={L} /><rect x="6" y="27" width="84" height="25" rx="4" fill={P} /></>);
    }
    if (part === "hero") {
      if (id === "stage") return (<><rect x="0" y="0" width="96" height="56" fill={B} /><rect x="26" y="5" width="44" height="6" rx="1" fill={D} /><rect x="32" y="13" width="32" height="2" fill={L} /><rect x="6" y="20" width="84" height="32" rx="4" fill={P} /><rect x="30" y="42" width="16" height="5" rx="2.5" fill={D} /><rect x="50" y="42" width="16" height="5" rx="2.5" fill="#fff" /></>);
      if (id === "cover") return (<><rect x="0" y="0" width="96" height="56" fill="#8b929a" /><rect x="0" y="30" width="96" height="26" fill="#4b5157" /><rect x="8" y="30" width="40" height="6" rx="1" fill="#fff" /><rect x="8" y="38" width="30" height="2" fill="#dfe2e5" /><rect x="8" y="44" width="16" height="5" rx="2.5" fill="#fff" /><rect x="27" y="44" width="16" height="5" rx="2.5" fill="none" stroke="#fff" /></>);
      return (<><rect x="0" y="0" width="96" height="56" fill={B} /><rect x="6" y="16" width="30" height="6" rx="1" fill={D} /><rect x="6" y="25" width="24" height="2" fill={L} /><rect x="6" y="32" width="14" height="5" rx="2.5" fill={D} /><rect x="22" y="32" width="14" height="5" rx="2.5" fill="#fff" stroke={P} /><rect x="42" y="8" width="48" height="40" rx="4" fill={P} /></>);
    }
    if (id === "feature") return (<><rect x="0" y="0" width="96" height="56" fill={B} /><rect x="6" y="4" width="84" height="22" rx="3" fill="#fff" stroke={P} /><rect x="10" y="8" width="44" height="14" rx="2" fill={P} /><rect x="60" y="12" width="24" height="5" rx="2.5" fill={D} /><rect x="6" y="30" width="41" height="22" rx="3" fill={P} /><rect x="49" y="30" width="41" height="22" rx="3" fill={P} /></>);
    if (id === "grid") return (<><rect x="0" y="0" width="96" height="56" fill={B} />{[6, 35, 64].map((x) => <rect key={`a${x}`} x={x} y="4" width="26" height="22" rx="3" fill={P} />)}{[6, 35, 64].map((x) => <rect key={`b${x}`} x={x} y="30" width="26" height="22" rx="3" fill={P} />)}</>);
    return (<><rect x="0" y="0" width="96" height="56" fill={B} /><rect x="6" y="5" width="30" height="5" rx="1" fill={D} /><circle cx="78" cy="8" r="3" fill={L} /><circle cx="87" cy="8" r="3" fill={L} />{[6, 38, 70].map((x) => <rect key={x} x={x} y="16" width="30" height="36" rx="3" fill={P} />)}</>);
  })();
  return <svg viewBox="0 0 96 56" className="block w-full overflow-hidden rounded-lg" aria-hidden>{body}</svg>;
}
