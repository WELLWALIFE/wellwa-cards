"use client";
// What every advanced-site variant shares: the props a variant receives, a few tiny building blocks (section wrapper,
// heading, eyebrow, button, stars, photo) that read the spec's shape and density through CSS tokens, and the base CSS.
// A variant file imports from here and from nothing else in site-adv, so variants can be written side by side.
//
// Tokens come from the root (`advancedVars`, src/lib/site-advanced.ts): --r-ctl/--r-card/--r-tile/--r-img (shape),
// --section-pad/--gap (density), --font-display/--font-text, and the OKLCH colour tokens (--paper, --paper-2, --ink,
// --muted, --line, --accent, --accent-soft, --hero-ink, ...). A variant never hard-codes a colour, radius or font.
import { createContext, useContext, useState, type ComponentProps, type HTMLAttributes, type ReactNode, type CSSProperties } from "react";
import type { SiteHeads } from "@/lib/site-heads";
import type { BannerCta, OwnBtn } from "@/lib/site-banner";
import type { Card, CardLink } from "@/lib/types";
import type { CardBrand } from "@/components/card-view";
import type { AdvancedSpec } from "@/lib/site-advanced";
import { Pic } from "@/components/pic";
import { Icon, type IconName } from "@/components/site-icons";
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
  /** The small label over the list ("What I do", "What we treat"), by the kind of work: a complete website from its trade's template keeps
   *  a leader's work and a doctor's treatments as items, and "PRODUCTS" stood over them (28 Dec 2026). Unset = Products / Services. */
  listWord?: string;
  /** One section the owner added to Home (lib/home-parts.ts): the photos and reviews are that section's own, by its block's id. */
  only?: string;
  /** …and the design's own lists leave those sections out. */
  skip?: ReadonlySet<string>;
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
  const own = useAboutKick(), words = (slot === "about.kicker" ? own : "") || children;
  if (!words) return null;
  return <p className={`kicker ${className}`} data-slot={slot}>{words}</p>;
}
/** The owner's own small label over the About, on Home (site.heads.about.kicker); "" = the design's own "Our story". */
export function useAboutKick(): string {
  const heads = useContext(HeadsCtx), home = useContext(HeadsHomeCtx), inOwn = useContext(OwnHeadCtx);
  return (home && !inOwn && heads?.about?.kicker) || "";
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
export function FootLine({ className, blurb, slot = "footer.lede" }: { className: string; blurb: string;
  /** "footer.line" where the design shows the banner's line there, not the tagline: typing on it gives the footer a line of its own. */
  slot?: "footer.lede" | "footer.line" }) {
  const own = useContext(HeadsCtx)?.footer?.line;
  return own || blurb ? <p className={className} data-slot={slot}>{own || blurb}</p> : null;
}
/** A section's own switch (the rating line off, the "ask us" button off): the same on every page of the website. */
export function useSectionSet(part: "proof" | "faq") { return useContext(HeadsCtx)?.[part]; }
/** Inside a section the owner added to Home: its heading is the one the owner gave it, with nothing of the design's around it ("Photo
 *  gallery" over the owner's "Festival photos", 28 Dec 2026). null = the design's own sections. */
export const OwnHeadCtx = createContext<{ title: string } | null>(null);
export function Head({ eyebrow: eyebrow0, title: title0, lede: lede0, className = "", align, split = false, part }: { eyebrow?: ReactNode; title: ReactNode; lede?: ReactNode; className?: string; align?: "center"; split?: boolean;
  /** The section's part (site-slots.ts PARTS): its three lines become the slots <part>.kicker / .title / .lede. */
  part?: string }) {
  const heads = useContext(HeadsCtx) as Record<string, { kicker?: string; title?: string; line?: string }> | null, home = useContext(HeadsHomeCtx);
  // (a plain block — a button band, a video, a table — writes the owner's own words anyway: all of them stay)
  const ownHead = useContext(OwnHeadCtx), mine = part?.startsWith("block.") ? null : ownHead;
  const own = home && !mine ? heads?.[part ?? ""] : undefined;
  const eyebrow = mine ? undefined : own?.kicker || eyebrow0, title = mine?.title || own?.title || title0, lede = mine ? undefined : own?.line || lede0;
  // A long heading (a program's full name, 77 letters on jaidevrajwal.com) reads across the page a size down (ADV_BASE_CSS .is-long).
  const long = typeof title === "string" && Array.from(title.trim()).length > 44;
  return <div className={`adv-head ${align === "center" ? "is-center" : ""} ${split && lede ? "is-split" : ""} ${long ? "is-long" : ""} ${className}`}><Eyebrow slot={part && `${part}.kicker`}>{eyebrow}</Eyebrow><H2 className={eyebrow ? "mt-3" : ""} slot={part && `${part}.title`}>{title}</H2><Lede slot={part && `${part}.lede`}>{lede}</Lede></div>;
}

/** The three lines over a section, for a design that draws its own headings (the whole-page designs, the bridal store): on Home the owner's
 *  own words for that section, else the design's. The same store and the same rules as Head above. */
export function useHeadWords(part: string, d: { kicker?: string; title?: string; line?: string } = {}): { kicker: string; title: string; line: string } {
  const heads = useContext(HeadsCtx) as Record<string, { kicker?: string; title?: string; line?: string }> | null, home = useContext(HeadsHomeCtx);
  const h = home ? heads?.[part] : undefined;
  return { kicker: h?.kicker || d.kicker || "", title: h?.title || d.title || "", line: h?.line || d.line || "" };
}
/** The owner's "good to know" points a design draws, each with its place in the owner's list (about.<n>.point), so a tap on the third point
 *  shown edits that point and not the third of the list. A mark in front ("✔ ") is the design's to draw. */
export function pointsOf(c: SiteContent, max: number, ok: (t: string) => boolean = () => true): { t: string; n: number }[] {
  return c.highlights.map((h, i) => ({ t: h.replace(/^[^\p{L}\p{N}]+/u, "").trim(), n: i + 1 })).filter((v) => v.t && ok(v.t)).slice(0, max);
}
/** The slot of a gallery photo (or its caption) by its place in the website's own list; undefined when the photo is not one of them. A
 *  design that leaves out the photos it has drawn elsewhere numbered them by what was left, and a tap changed another photo (28 Dec 2026). */
export function gallerySlot(c: SiteContent, url: string, f: "photo" | "caption" = "photo"): string | undefined {
  const n = c.gallery.findIndex((g) => g.url === url);
  return n >= 0 ? `gallery.${n + 1}.${f}` : undefined;
}

/* ---------- the banner of a design that draws its whole page ---------- */
/** Set by the sliding banners (hero-slides.tsx): `inSlides` = this hero is one of several banners; `rest` = it is not the first.
 *  A banner after the first has no page id, no h1 and no high-priority photo (the first banner is the page's title and LCP). */
export const HeroSlideCtx = createContext<{ inSlides: boolean; rest: boolean }>({ inSlides: false, rest: false });
/** The banner's big line: the page's h1, a plain line in a sliding banner after the first. */
export function HeroH(p: HTMLAttributes<HTMLElement> & { "data-slot"?: string }) {
  return useContext(HeroSlideCtx).rest ? <p {...p} /> : <h1 {...p} />;
}
/** The owner's offer tag over the banner's words (site.banner.badge); nothing when there is none. */
export function HeroBadge({ c, x }: { c: SiteContent; x: AdvCtx }) {
  return c.hm.badge ? <span className="bn-badge" lang={x.lang} data-slot="hero.badge">{x.t(c.hm.badge)}</span> : null;
}
/** The banner's photo, and under 700 px the owner's separate one for phones when there is one (site.banner.phone). */
export function BannerPic({ c, slot = "hero.photo", plain = false, keep, ...p }: ComponentProps<typeof Photo> & { c: SiteContent; /** Not the banner's own photo (another slide's): no phone photo with it. */ plain?: boolean; /** The part of that other photo its owner chose to keep in view. */ keep?: string }) {
  const { rest } = useContext(HeroSlideCtx), phone = plain ? undefined : c.hm.photo?.phone, more = rest ? { priority: false } : {};
  // "Keep in view" (28 Dec 2026): the owner's point crops the banner photo in every whole-page design, in every look (five of the seven ignored it).
  const at = keep ?? (!plain && p.src === c.hm.photo?.src ? c.hm.photo?.own : undefined), style = at ? ({ "--focus": at } as CSSProperties) : undefined;
  if (!phone) return <Photo {...p} style={style} slot={slot} {...more} />;
  return <><Photo {...p} style={style} slot={slot} {...more} className={`bn-wide ${p.className ?? ""}`} /><Photo {...p} src={phone} slot="hero.phone" {...more} className={`bn-phone ${p.className ?? ""}`} sizes="100vw" /></>;
}
/** One of the design's own banner buttons; `label` = the owner's words in place of the design's. */
type OwnDraw = (label?: string) => ReactNode;
const CTA_ICON: Partial<Record<BannerCta["kind"], IconName>> = { whatsapp: "whatsapp", call: "phone", map: "directions", link: "arrow-up-right" };
/** The banner's two buttons in the design's own style (`cls`: the filled one, the plain one). The one the owner changed (the Banner panel,
 *  site.banner) is theirs, the other stays the design's own; both taken off = nothing. */
export function HeroBtns({ c, x, cls, one, two, className }: { c: SiteContent; x: AdvCtx; cls: readonly [string, string]; one: OwnDraw | null; two: OwnDraw | null; className?: string }) {
  const draw = (own: OwnBtn | undefined, auto: OwnDraw | null, k: 0 | 1): ReactNode => {
    if (own?.none) return null;
    const b = own?.cta;
    if (!b) return auto ? auto(own?.label) : null;
    const slug = b.href.startsWith("#") ? b.href.slice(1) : "", out = b.kind === "whatsapp" || b.kind === "map" || b.kind === "link";
    return (
      <a key={k} className={cls[k]} data-slot={k ? "hero.cta2" : "hero.cta"} href={slug ? x.hrefFor(slug) : b.href} {...(out ? { target: "_blank", rel: "noreferrer" } : {})}
        onClick={(e) => { x.track(`hero-${b.kind}`); if (slug) { e.preventDefault(); (x.goto ?? x.jump)(slug); } }}>
        {CTA_ICON[b.kind] && <Icon name={CTA_ICON[b.kind]!} size={18} />}{b.label}
      </a>
    );
  };
  const a = draw(c.hm.btns?.one, one, 0), b = draw(c.hm.btns?.two, two, 1);
  return a || b ? <div className={className} data-slot="hero.cta">{a}{b}</div> : null;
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
export function Photo({ src, alt = "", className = "", eager = false, priority = false, sizes, fallback, onClick, slot, style }: {
  src?: string; alt?: string; className?: string; eager?: boolean; priority?: boolean; sizes?: string; fallback?: string; onClick?: () => void; slot?: string; style?: CSSProperties;
}) {
  if (!src) return <div className={`adv-tile ${className}`} aria-hidden="true" data-slot={slot}><span>{Array.from(fallback ?? "")[0] ?? ""}</span></div>;
  return <Pic src={src} alt={alt} className={`adv-photo ${className}`} style={style} eager={eager} priority={priority} sizes={sizes ?? "(min-width: 1024px) 50vw, 100vw"} onClick={onClick} slot={slot} />;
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
  const own = c.pics?.[`${role}.photo`];
  if (own) return own;
  const list = sparePhotos(c);
  return list.length ? list[SPARE_AT[role] % list.length] : c.photos[0];
}
/** The About pictures: the owner's own About photo first, then the spare photos from the About's place on, the banner's own last. The
 *  second and later ones are borrowed: the owner's pick for that place (about.2.photo, lib/site-pics.ts) stands in it when there is one. */
export function aboutPhotos(c: SiteContent, cover: string | undefined, max: number): string[] {
  const spare = sparePhotos(c);
  const from = spare.length > 1 ? SPARE_AT.about % spare.length : 0;
  const list = [c.about?.image, ...spare.slice(from), ...spare.slice(0, from), cover].filter((u): u is string => !!u);
  return list.filter((u, i) => list.indexOf(u) === i).slice(0, max).map((u, i) => (i && c.pics?.[`about.${i + 1}.photo`]) || u);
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
