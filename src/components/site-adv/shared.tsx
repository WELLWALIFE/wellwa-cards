"use client";
// What every advanced-site variant shares: the props a variant receives, a few tiny building blocks (section wrapper,
// heading, eyebrow, button, stars, photo) that read the spec's shape and density through CSS tokens, and the base CSS.
// A variant file imports from here and from nothing else in site-adv, so variants can be written side by side.
//
// Tokens come from the root (`advancedVars`, src/lib/site-advanced.ts): --r-ctl/--r-card/--r-tile/--r-img (shape),
// --section-pad/--gap (density), --font-display/--font-text, and the OKLCH colour tokens (--paper, --paper-2, --ink,
// --muted, --line, --accent, --accent-soft, --hero-ink, ...). A variant never hard-codes a colour, radius or font.
import { createContext, useContext, useState, type ReactNode, type CSSProperties } from "react";
import type { SiteHeads } from "@/lib/site-heads";
import type { Card, CardLink } from "@/lib/types";
import type { CardBrand } from "@/components/card-view";
import type { AdvancedSpec } from "@/lib/site-advanced";
import { Pic } from "@/components/pic";
import { Icon } from "@/components/site-icons";
import type { SiteContent, Offering } from "@/components/site-adv/content";
import { INDIC, THEME_CSS } from "@/components/site-adv/theme";

export type { SiteContent, Offering };

/** What the page gives every variant besides the content: language, links, tracking, the lightbox, navigation. */
export type AdvCtx = {
  card: Card;
  /** The visitor's language code ("en", "hi", ...). */
  lang: string;
  hi: boolean;
  /** Translate a string the owner wrote (the card's own words) into the visitor's language. */
  t: (s: string) => string;
  /** The owner's "how many photos at most" for the gallery section, on the Home page of a website (site.heads.gallery.count); unset = the design's own limit. */
  galleryMax?: number;
  /** A fixed interface string in both languages: `ui("Call", "कॉल")`. Never for the owner's words. */
  ui: (en: string, hi: string) => string;
  /** A wa.me link opening with the business name and "I saw your website"; `text` replaces the opening line. */
  waHref: (text?: string) => string;
  wa?: CardLink;
  phone?: CardLink;
  /** The "location" link of the card (Google Maps), when there is one. */
  mapLink?: CardLink;
  /** Count a click (`adv-<what>`). */
  track: (target: string) => void;
  /** Open the lightbox on `images` at `index`. */
  zoom: (images: string[], index: number, alt?: string) => void;
  /** Scroll to another section of this page. */
  jump: (key: string) => void;
  /** Open another page of the website (a product's own page); undefined in the editor preview of a single page. */
  goto?: (slug: string) => void;
  hrefFor: (slug: string) => string;
  qr: string;
  shareUrl?: string;
  brand?: CardBrand | null;
};

/** What a section component receives. `index` is its place among the sections that are drawn (0 = hero). */
export type VariantProps = { c: SiteContent; spec: AdvancedSpec; x: AdvCtx; index: number };
export type Variant = (p: VariantProps) => ReactNode;

/* ---------- building blocks ---------- */

export type Tone = "paper" | "alt" | "ink" | "accent";
/** A page section: anchor id (`adv-<key>`), reveal on scroll, tone (page / second paper / the ink field), the inner width.
 *  `tone="ink"` re-points the colour tokens at the hero's ink so every child written for paper reads right on it.
 *  `tone="accent"` is a section that paints its own field (a floating card, a wide band): drawn on paper, never in the same-tone gap rule. */
export function Sec({ k, tone = "paper", wide = false, className = "", children, label }: { k: string; tone?: Tone; wide?: boolean; className?: string; children: ReactNode; label?: string }) {
  return (
    <section id={`adv-${k}`} data-sec={k} data-tone={tone} data-reveal aria-label={label} className={`adv-sec ${tone === "ink" ? "hero-dark" : ""} ${className}`}>
      <div className={`adv-wrap ${wide ? "adv-wide" : ""}`}>{children}</div>
    </section>
  );
}

/** The story beside a photo (owner, 24 Nov 2026: "text bahut neeche tak aa raha hai, photo upar hi rah jata hai — barabar hona
 *  chahiye"). A story longer than `limit` letters is folded to about seven lines with "Read more", so the words end where the photo
 *  does; the whole story stays in the page (search engines and a print read all of it) and opens on a tap. A short story is drawn as it is. */
export function StoryMore({ paras, x, className = "", limit = 560, slot }: { paras: string[]; x: AdvCtx; className?: string; limit?: number; slot?: string }) {
  const [open, setOpen] = useState(false);
  if (!paras.length) return null;
  const long = paras.join(" ").length > limit;
  return (
    <>
      <div className={`adv-body ${className} ${long && !open ? "adv-fold" : ""}`} data-slot={slot}>{paras.map((p, i) => <p key={i}>{p}</p>)}</div>
      {long && <button type="button" className="adv-more" aria-expanded={open} onClick={() => setOpen((o) => !o)}>{open ? x.ui("Show less", "कम दिखाएँ") : x.ui("Read more", "पूरा पढ़ें")}</button>}
    </>
  );
}

/** The small line above a section title. */
export function Eyebrow({ children, className = "", slot }: { children: ReactNode; className?: string; slot?: string }) {
  if (!children) return null;
  return <p className={`kicker ${className}`} data-slot={slot}>{children}</p>;
}
/** A section title (display face). */
export function H2({ children, className = "", as: Tag = "h2", slot }: { children: ReactNode; className?: string; as?: "h2" | "h3" | "p"; slot?: string }) {
  return <Tag className={`adv-h2 ${className}`} data-slot={slot}>{children}</Tag>;
}
export function Lede({ children, className = "", slot }: { children: ReactNode; className?: string; slot?: string }) {
  if (!children) return null;
  return <p className={`adv-lede ${className}`} data-slot={slot}>{children}</p>;
}
/** Eyebrow + title + lede, stacked: the head most sections open with. `align="center"` centres all three; `split` sets the lede
 *  beside the title on a wide screen (title left, lede right, bottoms aligned) - the editorial head of a section that has room. */
/** The owner's own heading words per section (site.heads, lib/site-heads.ts), already in the page's language: given by AdvancedSite
 *  to a website made of sections, read by Head below. None given (every other place a Head is drawn) = the design's own words. */
export const HeadsCtx = createContext<SiteHeads | null>(null);
/** The Home page is on screen: a section's own heading words are for Home only (an inner page keeps the design's). */
export const HeadsHomeCtx = createContext(false);
/** One line of a section that does not use Head (the closing strip, the footer): the owner's own words, else what the design wrote.
 *  The footer is the same on every page; the closing strip's words are for Home. */
export function Own({ part, f, children }: { part: "cta" | "footer"; f: "kicker" | "title" | "line"; children: ReactNode }) {
  const h = useContext(HeadsCtx), home = useContext(HeadsHomeCtx);
  const v = part === "footer" || home ? h?.[part]?.[f] : undefined;
  return <>{v || children}</>;
}
/** The footer's line under the name: the owner's own (site.heads.footer.line), else the tagline / start of the About the footer
 *  always drew; nothing when there is neither. */
export function FootLine({ className, blurb }: { className: string; blurb: string }) {
  const own = useContext(HeadsCtx)?.footer?.line;
  return own || blurb ? <p className={className} data-slot="footer.lede">{own || blurb}</p> : null;
}
/** A section's own switch (the rating line off, the "ask us" button off): the same on every page of the website. */
export function useSectionSet(part: "proof" | "faq") { return useContext(HeadsCtx)?.[part]; }
export function Head({ eyebrow: eyebrow0, title: title0, lede: lede0, className = "", align, split = false, part }: { eyebrow?: ReactNode; title: ReactNode; lede?: ReactNode; className?: string; align?: "center"; split?: boolean;
  /** The section's part (site-slots.ts PARTS): its three lines become the slots <part>.kicker / .title / .lede. */
  part?: string }) {
  const heads = useContext(HeadsCtx) as Record<string, { kicker?: string; title?: string; line?: string }> | null, home = useContext(HeadsHomeCtx);
  const own = home ? heads?.[part ?? ""] : undefined;
  const eyebrow = own?.kicker || eyebrow0, title = own?.title || title0, lede = own?.line || lede0;
  // A long heading (a program's full name, 77 letters on jaidevrajwal.com) reads across the page a size down (ADV_BASE_CSS .is-long).
  const long = typeof title === "string" && Array.from(title.trim()).length > 44;
  return <div className={`adv-head ${align === "center" ? "is-center" : ""} ${split && lede ? "is-split" : ""} ${long ? "is-long" : ""} ${className}`}><Eyebrow slot={part && `${part}.kicker`}>{eyebrow}</Eyebrow><H2 className={eyebrow ? "mt-3" : ""} slot={part && `${part}.title`}>{title}</H2><Lede slot={part && `${part}.lede`}>{lede}</Lede></div>;
}

/** The three control shapes of the shared design system (filled, ghost, plain link); the corners follow the spec's shape. */
export function Btn({ href, kind = "primary", children, onClick, external = false, className = "", slot, ...rest }: {
  href: string; kind?: "primary" | "ghost" | "link"; children: ReactNode; onClick?: () => void; external?: boolean; className?: string; "data-kind"?: string; slot?: string;
}) {
  return (
    <a href={href} onClick={onClick} {...(external ? { target: "_blank", rel: "noreferrer" } : {})} className={`btn-${kind} ${className}`} data-slot={slot} {...rest}>{children}</a>
  );
}

/** Five stars, `n` filled. */
export function Stars({ n, size = 14 }: { n: number; size?: number }) {
  return (
    <span className="adv-stars" role="img" aria-label={`${Math.round(n)} / 5`}>
      {[1, 2, 3, 4, 5].map((i) => <span key={i} data-off={i > Math.round(n) ? "" : undefined}><Icon name="star" size={size} fill /></span>)}
    </span>
  );
}

/** A photo that fills its box (the box sets the aspect ratio); no photo -> a quiet tile with the first letter of `fallback`. */
export function Photo({ src, alt = "", className = "", eager = false, priority = false, sizes, fallback, onClick, slot }: {
  src?: string; alt?: string; className?: string; eager?: boolean; priority?: boolean; sizes?: string; fallback?: string; onClick?: () => void; slot?: string;
}) {
  if (!src) return <div className={`adv-tile ${className}`} aria-hidden="true" data-slot={slot}><span>{Array.from(fallback ?? "")[0] ?? ""}</span></div>;
  return <Pic src={src} alt={alt} className={`adv-photo ${className}`} eager={eager} priority={priority} sizes={sizes ?? "(min-width: 1024px) 50vw, 100vw"} onClick={onClick} slot={slot} />;
}

/** The part of the banner photo the owner chose to keep in view (site.hero.focus with focusOwn), as the variable .adv-photo crops by.
 *  A point nobody chose is not used here: the whole-page designs crop as they always did. */
export function ownFocus(card: { coverUrl?: string; site?: { hero?: { imageUrl?: string; focus?: string; focusOwn?: boolean } } }): CSSProperties | undefined {
  const h = card.site?.hero;
  return h?.focusOwn && (!h.imageUrl || h.imageUrl === card.coverUrl) && /^\d{1,3}% \d{1,3}%$/.test(h.focus ?? "") ? ({ "--focus": h.focus } as CSSProperties) : undefined;
}

/** The page's photos other than the banner's own, in page order (products, gallery, about). */
export function sparePhotos(c: SiteContent): string[] {
  const cover = (c.hm.photo?.src ?? "").trim();
  return c.photos.map((u) => u.trim()).filter((u) => !!u && u !== cover && !u.startsWith("/api/monogram/") && !/\.svg(?:[?#]|$)/i.test(u) && !u.startsWith("data:image/svg"));
}
/** Where each section's own picture starts in that list, so one photo is not drawn by every section: the banners borrow up to the
 *  first four (heroes.tsx extraPhotos), the About pictures the two after, the booking band and the closing card the ones after that
 *  (engine test bench, 30 Nov 2026: the dental page showed one photo in the banner, the About, the booking band and the closing card;
 *  then a mosaic banner's second inset and the About shared one). Few photos: the list wraps. */
const SPARE_AT = { about: 4, process: 6, cta: 7 } as const;
export function sparePhoto(c: SiteContent, role: keyof typeof SPARE_AT): string | undefined {
  const list = sparePhotos(c);
  return list.length ? list[SPARE_AT[role] % list.length] : c.photos[0];
}
/** The About pictures: the owner's own About photo first, then the spare photos from the About's place on, the banner's own last. */
export function aboutPhotos(c: SiteContent, cover: string | undefined, max: number): string[] {
  const spare = sparePhotos(c);
  const from = spare.length > 1 ? SPARE_AT.about % spare.length : 0;
  const list = [c.about?.image, ...spare.slice(from), ...spare.slice(0, from), cover].filter((u): u is string => !!u);
  return list.filter((u, i) => list.indexOf(u) === i).slice(0, max);
}

/* ---------- the base CSS: rides in the page's one inline <style>, after the shared design-system CSS ---------- */
/** "₹2,200 / month" -> figure "₹2,200" and unit "/ month" (null when there is no unit). Set at headline size the whole string wrapped, a "/"
 *  stranded at a line end in the tier columns and on the item page (16 Oct 2026 QA); the unit is drawn small beside the figure. */
export function splitUnit(price: string): { fig: string; unit: string } | null {
  const m = /^(.{1,24}?)\s*(\/\s*[A-Za-z\u0900-\u097F].*|per\s+\S.*)$/i.exec((price ?? "").trim());
  return m ? { fig: m[1], unit: m[2] } : null;
}

export const ADV_BASE_CSS = `
.site[data-adv]{background:var(--paper);color:var(--ink);font-family:var(--font-text);font-weight:var(--text-w,400);-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}
.site[data-adv] h1,.site[data-adv] h2,.site[data-adv] h3{font-family:var(--font-display);font-weight:var(--display-w);margin:0}
.site[data-adv] :focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.adv-wrap{width:100%;max-width:1200px;margin-inline:auto;padding-inline:var(--gutter)}
.adv-wrap.adv-wide{max-width:1400px}
.adv-sec{position:relative;padding-block:var(--section-pad);background:var(--paper);scroll-margin-top:72px}
.adv-sec[data-tone=alt]{background:var(--paper-2)}
.adv-sec[data-tone=ink]{--ink:var(--hero-text);--muted:var(--hero-muted);--line:var(--hero-line);--paper:var(--hero-ink);--paper-2:color-mix(in srgb,var(--hero-ink) 86%,#fff);background:var(--hero-ink);color:var(--hero-text)}
.site[data-adv] .hero-dark .btn-primary{background:var(--hero-text);color:var(--hero-ink)}
.adv-display{font-size:clamp(2.1rem,8.4vw,6.4rem);line-height:var(--display-lh);letter-spacing:var(--display-tr);text-wrap:balance;margin:0}
/* Hindi and the other Indian scripts: room for the vowel marks, no negative tracking (Tamil and Malayalam need a little more) */
.site${INDIC} .adv-h2,.site${INDIC} .adv-display{line-height:1.28;letter-spacing:0;font-weight:var(--display-w-hi)}
.site:is(:lang(ta),:lang(ml)) .adv-h2,.site:is(:lang(ta),:lang(ml)) .adv-display{line-height:1.34}
.adv-lede{margin:var(--s4) 0 0;font-size:var(--t-sub);line-height:1.5;color:var(--muted);max-width:54ch;text-wrap:pretty}
.adv-head{max-width:46rem}
/* Owner, 21 Dec 2026: "text sahi se nahi likha, half screen me hi hai" — a long heading was five lines of display letters in half the page. */
.adv-head.is-long{max-width:66rem}
.adv-head.is-long .adv-h2{font-size:min(var(--adv-h2),clamp(1.55rem,3vw,2.6rem))}
.adv-body{font-size:var(--t-body);line-height:var(--body-lh);color:var(--muted)}
.adv-body p{margin:0 0 1em}
/* StoryMore: a long story beside a photo, folded to about seven lines so the words and the photo end together */
.adv-fold{max-height:11.6em;overflow:hidden;-webkit-mask-image:linear-gradient(#000 58%,transparent);mask-image:linear-gradient(#000 58%,transparent)}
.adv-more{display:inline-flex;align-items:center;gap:.35em;min-height:44px;margin:.2em 0 0;padding:.45em 0;border:0;background:none;font:600 var(--t-meta)/1.2 var(--font-text);color:var(--ink);cursor:pointer;text-decoration:underline;text-decoration-color:var(--accent);text-decoration-thickness:2px;text-underline-offset:.3em}
.adv-more:hover{color:var(--accent)}
@media print{.adv-fold{max-height:none;-webkit-mask-image:none;mask-image:none}.adv-more{display:none}}
.adv-photo{display:block;width:100%;height:100%;object-fit:cover;object-position:var(--focus,50% 22%)}
.adv-tile{display:grid;place-items:center;background:var(--accent-soft);color:var(--accent);font-family:var(--font-display);font-size:clamp(2rem,6vw,4rem);width:100%;height:100%}
.adv-card{background:var(--paper);border:1px solid var(--line);border-radius:var(--r-card);overflow:hidden}
.adv-sec[data-tone=alt] .adv-card{background:var(--paper)}
.adv-stars{display:inline-flex;gap:2px;color:var(--star)}.adv-stars [data-off]{color:var(--line)}
/* Readable on a phone (engine test bench, 30 Nov 2026): no text under 11px, links and buttons a thumb can hit (40px) */
@media (max-width:640px){
.site[data-adv] .mo-stamp-core small,.site[data-adv] .s1-cat span,.site[data-adv] .s2-form label,.site[data-adv] .s2-stats span{font-size:11px}
.site[data-adv] .aft-list small,.site[data-adv] .ft-list small,.site[data-adv] .s1-ib,.site[data-adv] .s2-btn{font-size:11.5px}
.site[data-adv] .s1-crumb a,.site[data-adv] .s2-ft-cols a{display:inline-flex;align-items:center;min-height:40px}
.site[data-adv] .adv-unit{font-size:max(11px,.46em)}
.site[data-adv] .sr-ft-nav a,.site[data-adv] .s1-nav a,.site[data-adv] .s2-nav a{display:inline-flex;align-items:center;min-height:40px}
.site[data-adv] .s1-ib{min-width:40px;min-height:40px;justify-content:center}
.site[data-adv] .s1-dots{gap:0;bottom:2px}
.site[data-adv] .s1-dots button,.site[data-adv] .s1-dots button[data-on]{width:36px;height:32px;background:none;position:relative}
.site[data-adv] .s1-dots button::before{content:"";position:absolute;left:4px;right:4px;top:50%;height:3px;margin-top:-1.5px;border-radius:2px;background:rgba(255,255,255,.5)}
.site[data-adv] .s1-dots button[data-on]::before{background:#fff}
}
.adv-unit{font-family:var(--font-text);font-size:.46em;font-weight:500;letter-spacing:0;color:var(--muted);margin-left:.4em;white-space:nowrap}
[data-unit]{white-space:nowrap}
.adv-chip{display:inline-flex;align-items:center;gap:.4em;padding:.35em .8em;border:1px solid var(--line);border-radius:var(--r-pill);font-size:var(--t-meta);font-weight:500;color:var(--muted);background:var(--paper)}
.adv-rule{display:block;width:44px;height:2px;background:var(--accent);border:0;margin:0}
.adv-btn-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--s3) var(--s4)}
.adv-nav a.adv-navlink{position:relative;padding:.5rem .8rem;font-size:14px;font-weight:500;color:var(--muted);text-decoration:none;border-radius:var(--r-ctl);transition:color .15s}
.adv-nav a.adv-navlink:hover{color:var(--ink)}
.site .site-bar{transform:translateY(110%);transition:transform .25s ease}.site .site-bar[data-shown]{transform:none}
.adv-scrolled{box-shadow:0 1px 0 var(--line)}
/* Motion: the spec's own dial. subtle = a short rise, rich = a longer rise with a little scale and staggered children, none = still. */
.site[data-adv][data-motion=subtle].js [data-reveal]{transform:translateY(12px);transition-duration:.55s}
.site[data-adv][data-motion=rich].js [data-reveal]{transform:translateY(34px) scale(.985);transition-duration:.9s}
.site[data-adv][data-motion=subtle].js [data-reveal].in,.site[data-adv][data-motion=rich].js [data-reveal].in{opacity:1;transform:none}
.site[data-adv][data-motion=rich] .adv-lift{transition:transform .35s cubic-bezier(.2,.7,.2,1),box-shadow .35s}
.site[data-adv][data-motion=rich] .adv-lift:hover{transform:translateY(-6px);box-shadow:var(--e-1)}
.site[data-adv][data-motion=none] *,.site[data-adv][data-motion=none] *::before,.site[data-adv][data-motion=none] *::after{animation:none!important;transition:none!important}
.site[data-adv][data-motion=none] [data-reveal]{opacity:1!important;transform:none!important}
@media (prefers-reduced-motion:reduce){.site[data-adv] *,.site[data-adv] *::before,.site[data-adv] *::after{animation:none!important;transition:none!important}.site[data-adv].js [data-reveal]{opacity:1!important;transform:none!important}}
@media print{.site[data-adv] [data-reveal]{opacity:1!important;transform:none!important}}
${THEME_CSS}`;

/** An information website, not a shop (owner, 14 Nov 2026 — Mamta's Wedding Zone: "site e-commerce nahi hai, informative hai; har product se
 *  WhatsApp ka link nahi chahiye"): products are shown, with no order / enquiry button of their own. The website's own WhatsApp, call
 *  and contact stay. Set in Website edit → Products & prices (site.showcase). */
export const isShowcase = (x: { card: Card }): boolean => (x.card.site as { showcase?: boolean } | undefined)?.showcase === true;
/** The context for an item's own page on an information website: no WhatsApp or call buttons there. */
export const itemCtx = <T extends { card: Card; wa?: unknown; phone?: unknown }>(x: T): T => (isShowcase(x) ? { ...x, wa: undefined, phone: undefined } : x);
