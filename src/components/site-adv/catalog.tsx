"use client";
// Advanced-site SERVICES / PRODUCTS (offerings) variants - the catalog (owner's Rs 5,999 segment, 15-16 Oct 2026):
//   feature-cards   large cards, photo over words, the first one a wide lead when the count is odd
//   price-list      a compact ruled list: a small photo, name + line, price, a round ask button; the title sticks beside it
//   magazine        a four-column editorial grid, one 2x2 lead tile, captions over the photos
//   scroller        a horizontal, scroll-snapping shelf with arrows and a progress hairline
//   category-tabs   tabs built from what the card has (the owner's badges, else price bands, else "on offer")
//   menu-leaders    a printed menu: name ....... price with dotted leaders, in columns
//   tiers           comparison columns: price large, the description as ticks, one lifted tier when the owner badged it
// All seven draw the same `c.offerings` (photo, name, line, price, MRP, badge, own page) and give every item its own
// WhatsApp enquiry (a call link when the card has no WhatsApp). No offerings -> nothing is drawn (the renderer hides the
// section). An item without a photo is drawn without one - never a grey placeholder.
import { catalogLabel, recipeFor } from "@/lib/site-recipes";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Check, Search, Share2 } from "lucide-react";
import { Icon } from "@/components/site-icons";
import { linkHref } from "@/components/link-icon";
import { CartAdd } from "@/components/site-adv/cart";
import { Head, Photo, Sec, splitUnit, type AdvCtx, type Offering, type SiteContent, type VariantProps, isShowcase } from "@/components/site-adv/shared";
import { INDIC } from "@/components/site-adv/theme";
import { homeItems, itemButtonLabel } from "@/lib/site-catalog";

type Off = NonNullable<SiteContent["offerings"]>;

/* ---------- small shared pieces ---------- */

/** The first number in a price string ("₹1,299 onwards" -> 1299); null when there is none. */
function amount(s?: string): number | null {
  const m = /\d[\d,]*(?:\.\d+)?/.exec(s ?? "");
  if (!m) return null;
  const n = Number(m[0].replace(/,/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
}
/** Percent off when both figures are numbers and the MRP is the higher one; else 0. */
function offPct(it: Offering): number {
  const p = amount(it.price), m = amount(it.mrp);
  return p && m && m > p ? Math.round((1 - p / m) * 100) : 0;
}
/** An MRP is shown when it is above the price, or when it cannot be compared (the owner wrote it, so it stays). */
function showMrp(it: Offering): boolean {
  if (!it.price || !it.mrp) return false;
  const p = amount(it.price), m = amount(it.mrp);
  return !(p && m && m <= p);
}
/** 1234567 -> "12,34,567" (the Indian grouping, no Intl so the server and the browser always agree). */
function inr(n: number): string {
  const s = String(Math.round(n));
  return s.length <= 3 ? s : `${s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${s.slice(-3)}`;
}
const kindLabel = (o: Off, x: AdvCtx) => (o.kicker ? x.t(o.kicker) : x.listWord ? x.listWord : o.kind === "products" ? x.ui("Products", "प्रोडक्ट") : x.ui("Services", "सेवाएँ"));
const pad2 = (i: number) => String(i + 1).padStart(2, "0");
/** The slot name of an item's field (site-slots.ts): "item.3.price", numbered by its place among ALL the items (Offering.no). */
const sl = (it: Offering, f: "name" | "price" | "photo" | "line" | "badge") => `item.${it.no}.${f}`;

function Price({ it, x, className = "", n }: { it: Offering; x: AdvCtx; className?: string; n?: number }) {
  if (!it.price) return null;
  const pc = offPct(it);
  const unit = splitUnit(it.price);
  return (
    <p className={`cz-price ${className}`} data-slot={n === undefined ? undefined : sl(it, "price")}>
      <span className="cz-now" data-unit={unit ? "" : undefined}>{unit ? unit.fig : it.price}{unit && <small className="adv-unit">{unit.unit}</small>}</span>
      {showMrp(it) && <s className="cz-mrp"><span className="sr-only">{x.ui("Original price", "असली दाम")} </span>{it.mrp}</s>}
      {pc >= 5 && <span className="cz-off">{x.hi ? `${pc}% की छूट` : `${pc}% off`}</span>}
    </p>
  );
}

/** The item's own WhatsApp enquiry; a call link when the card has no WhatsApp; nothing when it has neither. `icon` = a round
 *  icon-only button (the label stays for screen readers). */
function Ask({ it, c, x, kind = "ghost", icon = false, label, className = "" }: {
  it: Offering; c: SiteContent; x: AdvCtx; kind?: "primary" | "ghost" | "link"; icon?: boolean; label?: string; className?: string;
}) {
  const wa = !!x.wa;
  if ((!wa && !x.phone) || isShowcase(x)) return null;
  const href = wa
    ? x.waHref(x.hi ? `नमस्ते ${c.name}, मुझे "${it.name}" के बारे में जानना है` : `Hi ${c.name}, I'd like to know about "${it.name}"`)
    : linkHref(x.phone!.type, x.phone!.value);
  // The item's own words (ProductItem.ctaLabel), else the owner's for every item (site.catalog.btnLabel), come before the website's
  // "Ask" / "Call". Words that name WhatsApp are not put on a call button.
  const own = itemButtonLabel(x.card, wa || !/whatsapp/i.test(it.cta ?? "") ? it.cta : undefined, "");
  const text = own.own ? x.t(own.text) : label ?? (wa ? x.ui("Ask", "पूछें") : x.ui("Call", "कॉल करें"));
  const cls = icon ? "cz-iconbtn" : kind === "primary" ? "btn-primary cz-sm" : kind === "link" ? "btn-link" : "btn-ghost cz-sm";
  // Modules B: "+ Add" to the order beside the ask, when the owner switched the order cart on (cart.tsx; nothing otherwise).
  return (<><CartAdd x={x} name={it.name} price={it.price} round={icon} />
    <a href={href} {...(wa ? { target: "_blank", rel: "noreferrer" } : {})} className={`${cls} ${className}`} aria-label={`${text}: ${x.t(it.name)}`} data-slot={wa ? "contact.whatsapp" : "contact.phone"}
      onClick={() => x.track(wa ? "product-ask" : "product-call")}>
      <Icon name={wa ? "whatsapp" : "phone"} size={icon ? 18 : 16} />{!icon && text}
    </a></>
  );
}

/** The item's own page, when the website has one. */
function Details({ it, x, className = "" }: { it: Offering; x: AdvCtx; className?: string }) {
  const go = x.goto, slug = it.slug;
  if (!slug || !go) return null;
  return (
    <a href={x.hrefFor(slug)} className={`btn-link ${className}`} data-ui="" aria-label={`${x.ui("Details", "डिटेल")}: ${x.t(it.name)}`} onClick={(e) => { e.preventDefault(); go(slug); }}>
      {x.ui("Details", "डिटेल")} <Icon name="arrow-right" size={16} />
    </a>
  );
}

/** The cover photo as a button that opens the item's photos in the lightbox; nothing when the item has no photo. The box that
 *  holds it (a class from the variant) sets the size, so the page never shifts when the picture arrives. */
function Cover({ it, x, className = "", eager = false, sizes, badge = true, n }: {
  it: Offering; x: AdvCtx; className?: string; eager?: boolean; sizes: string; badge?: boolean; n?: number;
}) {
  if (!it.images[0]) return null;
  // A drawn plan card (public/art/shubhora/plan-*.jpg, 1000×1000 with its own words) is shown whole: square, never cropped,
  // and with no badge laid over its title (jaidevrajwal.com, 12 Nov 2026: "Premium website + SEO" sat under "Most popular").
  const art = /\/art\/shubhora\/plan-/.test(it.images[0]);
  return (
    <button type="button" className={`cz-cover ${className}`} data-art={art ? "" : undefined} onClick={() => x.zoom(it.images, 0, x.t(it.name))} aria-label={`${x.ui("View photo", "फ़ोटो देखें")}: ${x.t(it.name)}`}>
      <Photo src={it.images[0]} alt="" sizes={sizes} eager={eager} slot={n === undefined ? undefined : sl(it, "photo")} />
      {badge && it.badge && !art && <span className="cz-badge" data-slot={n === undefined ? undefined : sl(it, "badge")}>{x.t(it.badge)}</span>}
    </button>
  );
}

/** The website's list page (x.pages is there on the live site and the preview; AdvCtx does not name it). */
const listPage = (x: AdvCtx) => (x as { pages?: { byRole?: (role: string) => unknown } }).pages?.byRole?.("catalogue");
/** Home draws only part of the list, and a "Browse all" band follows the section (index.tsx seeMore): the same rule it uses. */
const bandFollows = (c: SiteContent, x: AdvCtx) => !!(c.offerings && listPage(x) && c.offerings.total > homeItems(c.offerings).items.length);

/** "12 more - ask us" under the list, when the card has more than the page draws - and no "Browse all" band says it already. */
function More({ o, c, x }: { o: Off; c: SiteContent; x: AdvCtx }) {
  const n = o.total - o.items.length;
  if (n <= 0 || !x.wa || bandFollows(c, x)) return null;
  return (
    <p className="cz-more">
      <a href={x.waHref()} target="_blank" rel="noreferrer" className="btn-link" data-slot="contact.whatsapp" onClick={() => x.track("services-more")}>
        {x.hi ? `और ${n} देखने के लिए पूछें` : `${n} more - ask us`} <Icon name="arrow-right" size={16} />
      </a>
    </p>
  );
}

/* ================= feature-cards ================= */

export function ServicesFeatureCards({ c, x, index }: VariantProps) {
  const o = c.offerings && homeItems(c.offerings); if (!o) return null;
  // An odd count lets the first card lead across the full width and the rest pair up with no hole.
  const lead = o.items.length % 2 === 1;
  return (
    <Sec k="services" tone={index % 2 ? "alt" : "paper"} wide>
      <Head part="services" eyebrow={kindLabel(o, x)} title={x.t(o.title)} lede={o.lede ? x.t(o.lede) : undefined} />
      <div className="cfc">
        {o.items.map((it, i) => {
          const big = lead && i === 0;
          return (
            <article key={i} className="adv-card adv-lift cfc-card" data-lead={big ? "" : undefined} data-photo={it.images[0] ? "" : undefined}>
              <Cover it={it} x={x} n={i} className="cfc-media" eager={i < 2} sizes={big ? "(min-width: 900px) 55vw, 100vw" : "(min-width: 900px) 46vw, 100vw"} />
              <div className="cfc-body">
                <div className="cfc-top">
                  <span className="cfc-no" aria-hidden="true">{pad2(i)}</span>
                  {!it.images[0] && it.badge && <span className="cz-badge" data-slot={sl(it, "badge")}>{x.t(it.badge)}</span>}
                </div>
                <h3 className="cz-name" data-slot={sl(it, "name")}>{x.t(it.name)}</h3>
                {it.desc && <p className="cz-desc cfc-desc" data-slot={sl(it, "line")}>{x.t(it.desc)}</p>}
                <div className="cfc-foot">
                  <Price it={it} x={x} n={i} />
                  <div className="adv-btn-row">
                    <Ask it={it} c={c} x={x} kind="primary" />
                    <Details it={it} x={x} />
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
      <More o={o} c={c} x={x} />
    </Sec>
  );
}

/* ================= price-list ================= */

function PriceListInner({ c, x, o, index }: { c: SiteContent; x: AdvCtx; o: Off; index: number }) {
  const [q, setQ] = useState("");
  // One thumbnail column for the whole list as soon as any item has a photo (rows without one keep an empty slot, so the names line up).
  const thumbs = o.items.some((it) => it.images[0]);
  const part = o.total > o.items.length;
  // The count uses the trade's own word ("4 courses", "6 treatments"), as the list page does: "4 services" under the heading
  // "Courses" read as two different things (overnight review, 22 Dec 2026). "8 menu" is not English, so those stay "items".
  const label = catalogLabel(recipeFor(x.card.seo?.categoryKey ?? "").catalog, x.hi ? "hi" : "en").trim();
  const noun = o.kind === "products" || /^(menu|catalogue|catalog|collection|मेन्यू|कलेक्शन|कैटलॉग)$/i.test(label) || !label
    ? (o.kind === "products" ? x.ui("items", "आइटम") : x.ui("services", "सेवाएँ"))
    : (x.hi ? label : label.toLowerCase());
  const count = x.hi
    ? (part ? `${o.total} में से ${o.items.length} यहाँ` : `${o.total} ${noun}`)
    : (part ? `${o.items.length} of ${o.total} shown` : `${o.total} ${noun}`);
  // A search box from eight items (the old rate-list's), only when the whole list is here: a search over part of it would say
  // "nothing matches" for an item the shop has.
  const search = !part && o.items.length >= 8;
  const needle = search ? q.trim().toLowerCase() : "";
  const rows = o.items.map((it, i) => ({ it, i })).filter(({ it }) => !needle || `${it.name} ${it.desc ?? ""}`.toLowerCase().includes(needle));
  return (
    <Sec k="services" tone={index % 2 ? "alt" : "paper"} wide>
      <div className="cpl">
        <div className="cpl-aside">
          <Head part="services" eyebrow={kindLabel(o, x)} title={x.t(o.title)} lede={o.lede ? x.t(o.lede) : undefined} />
          <p className="cpl-count" data-ui="">{count}</p>
          {search && (
            <label className="csg-search cpl-search">
              <Search size={17} aria-hidden="true" />
              <span className="sr-only">{x.ui("Search", "खोजें")}</span>
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={x.ui("Search the list", "सूची में खोजें")} enterKeyHint="search" />
            </label>
          )}
          <More o={o} c={c} x={x} />
        </div>
        <ul className="cpl-list">
          {rows.length === 0 && <li className="cpl-none" data-ui="">{x.ui("Nothing matches that. Ask us - we may have it.", "इससे मिलता कुछ नहीं मिला। हमसे पूछिए - शायद हमारे पास हो।")}</li>}
          {rows.map(({ it, i }) => (
            <li key={i} className="cpl-row" data-thumbs={thumbs ? "" : undefined}>
              {thumbs && (it.images[0]
                ? <Cover it={it} x={x} n={i} className="cpl-thumb" eager={i < 4} sizes="72px" badge={false} />
                : <span className="cpl-thumb cpl-gap" aria-hidden="true">{Array.from(x.t(it.name).trim())[0] ?? ""}</span>)}
              <div className="cpl-main">
                <h3 className="cz-name cpl-name" data-slot={sl(it, "name")}>{x.t(it.name)}{it.badge && <span className="cz-badge" data-slot={sl(it, "badge")}>{x.t(it.badge)}</span>}</h3>
                {it.desc && <p className="cz-desc cpl-desc" data-slot={sl(it, "line")}>{x.t(it.desc)}</p>}
                <Details it={it} x={x} className="cpl-details" />
              </div>
              <div className="cpl-end">
                <Price it={it} x={x} n={i} className="cpl-p" />
                {/* No price: the button says it ("Ask rate", or the owner's words), as the old rate-list did; with a price, the round one. */}
                {it.price
                  ? <Ask it={it} c={c} x={x} icon />
                  : <Ask it={it} c={c} x={x} kind="ghost" className="cpl-ask" label={x.wa && o.kind === "products" ? x.ui("Ask rate", "रेट पूछें") : undefined} />}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </Sec>
  );
}
export function ServicesPriceList(p: VariantProps) {
  const o = p.c.offerings && homeItems(p.c.offerings); if (!o) return null;
  return <PriceListInner c={p.c} x={p.x} o={o} index={p.index} />;
}

/* ================= magazine ================= */

/** How many columns / rows each tile spans on the four-column desktop grid, so the last row never has a hole: tile 0 is the
 *  2x2 lead; the tiles beside it fill the 2x2 block to its right; later rows hold four, and a short last row stretches to fill. */
function spansFor(n: number): { cs: number; rs: number }[] {
  const one = { cs: 1, rs: 1 };
  if (n === 1) return [{ cs: 4, rs: 2 }];
  const out = [{ cs: 2, rs: 2 }];
  let left = n - 1;
  // Beside the lead: a 2-column, 2-row block. One tile fills it; two stack as wide strips; three put one wide strip above two.
  const beside = Math.min(4, left);
  out.push(...(beside === 1 ? [{ cs: 2, rs: 2 }] : beside === 2 ? [{ cs: 2, rs: 1 }, { cs: 2, rs: 1 }] : beside === 3 ? [{ cs: 2, rs: 1 }, one, one] : [one, one, one, one]));
  left -= beside;
  // Then rows of four; a short last row stretches (one -> full width, two -> halves, three -> a wide one and two).
  while (left > 0) {
    const k = Math.min(4, left);
    out.push(...(k === 1 ? [{ cs: 4, rs: 1 }] : k === 2 ? [{ cs: 2, rs: 1 }, { cs: 2, rs: 1 }] : k === 3 ? [{ cs: 2, rs: 1 }, one, one] : [one, one, one, one]));
    left -= k;
  }
  return out;
}

export function ServicesMagazine({ c, x, index }: VariantProps) {
  const o = c.offerings && homeItems(c.offerings); if (!o) return null;
  const spans = spansFor(o.items.length);
  return (
    <Sec k="services" tone={index % 2 ? "alt" : "paper"} wide>
      <div className="cmg-head">
        <Head part="services" eyebrow={kindLabel(o, x)} title={x.t(o.title)} lede={o.lede ? x.t(o.lede) : undefined} />
        <More o={o} c={c} x={x} />
      </div>
      <div className="cmg">
        {o.items.map((it, i) => {
          const lead = i === 0;
          const photo = !!it.images[0];
          return (
            <article key={i} className="cmg-tile" data-i={i} data-photo={photo ? "" : undefined} data-cs={spans[i].cs} data-rs={spans[i].rs}>
              <Cover it={it} x={x} n={i} className="cmg-cover" eager={i < 3} sizes={lead ? "(min-width: 900px) 50vw, 100vw" : "(min-width: 900px) 25vw, 50vw"} />
              <div className="cmg-cap">
                {!photo && it.badge && <span className="cz-badge" data-slot={sl(it, "badge")}>{x.t(it.badge)}</span>}
                <h3 className="cz-name cmg-name" data-slot={sl(it, "name")}>{x.t(it.name)}</h3>
                {lead && it.desc && <p className="cmg-desc" data-slot={sl(it, "line")}>{x.t(it.desc)}</p>}
                <div className="cmg-row">
                  <Price it={it} x={x} n={i} className="cmg-price" />
                  <div className="cmg-act">
                    <Details it={it} x={x} className="cmg-details" />
                    <Ask it={it} c={c} x={x} icon />
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </Sec>
  );
}

/* ================= scroller ================= */

function ScrollerInner({ c, x, o, index }: { c: SiteContent; x: AdvCtx; o: Off; index: number }) {
  const track = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const [edge, setEdge] = useState({ start: true, end: false, fit: false });
  const sync = useCallback(() => {
    const el = track.current; if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const next = { start: el.scrollLeft <= 2, end: el.scrollLeft >= max - 2, fit: max <= 2 };
    setEdge((e) => (e.start === next.start && e.end === next.end && e.fit === next.fit ? e : next));
    if (bar.current) bar.current.style.transform = `scaleX(${max > 2 ? Math.min(1, Math.max(0.08, (el.scrollLeft + el.clientWidth) / el.scrollWidth)) : 1})`;
  }, []);
  useEffect(() => {
    const el = track.current; if (!el) return;
    sync();
    el.addEventListener("scroll", sync, { passive: true });
    window.addEventListener("resize", sync);
    const ro = "ResizeObserver" in window ? new ResizeObserver(sync) : null;
    ro?.observe(el);
    return () => { el.removeEventListener("scroll", sync); window.removeEventListener("resize", sync); ro?.disconnect(); };
  }, [sync, o.items.length]);
  const go = (dir: 1 | -1) => {
    const el = track.current; if (!el) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: dir * Math.max(240, el.clientWidth * 0.8), behavior: reduce ? "auto" : "smooth" });
  };
  return (
    <Sec k="services" tone={index % 2 ? "alt" : "paper"} wide>
      <div className="csc-head">
        <Head part="services" eyebrow={kindLabel(o, x)} title={x.t(o.title)} lede={o.lede ? x.t(o.lede) : undefined} />
        <div className="csc-nav" data-fit={edge.fit ? "" : undefined}>
          <button type="button" className="cz-iconbtn" onClick={() => go(-1)} disabled={edge.start} aria-label={x.ui("Previous", "पिछला")}><Icon name="arrow-right" size={18} className="csc-prev" /></button>
          <button type="button" className="cz-iconbtn" onClick={() => go(1)} disabled={edge.end} aria-label={x.ui("Next", "अगला")}><Icon name="arrow-right" size={18} /></button>
        </div>
      </div>
      <div ref={track} className="csc-track" tabIndex={0} role="group" aria-label={`${x.t(o.title)} - ${x.ui("scroll sideways", "बगल में स्क्रोल करें")}`}>
        <ul className="csc-list">
          {o.items.map((it, i) => (
            <li key={i} className="csc-item">
              <article className="adv-card adv-lift csc-card">
                <Cover it={it} x={x} n={i} className="csc-media" eager={i < 3} sizes="(min-width: 640px) 320px, 72vw" />
                <div className="csc-body">
                  {!it.images[0] && <span className="cfc-no" aria-hidden="true">{pad2(i)}</span>}
                  {!it.images[0] && it.badge && <span className="cz-badge" data-slot={sl(it, "badge")}>{x.t(it.badge)}</span>}
                  <h3 className="cz-name csc-name" data-slot={sl(it, "name")}>{x.t(it.name)}</h3>
                  {it.desc && <p className="cz-desc csc-desc" data-slot={sl(it, "line")}>{x.t(it.desc)}</p>}
                  <div className="csc-foot">
                    <Price it={it} x={x} n={i} />
                    <div className="csc-act">
                      <Details it={it} x={x} />
                      <Ask it={it} c={c} x={x} icon />
                    </div>
                  </div>
                </div>
              </article>
            </li>
          ))}
        </ul>
      </div>
      <div className="csc-prog" aria-hidden="true" data-fit={edge.fit ? "" : undefined}><span ref={bar} /></div>
      <More o={o} c={c} x={x} />
    </Sec>
  );
}
export function ServicesScroller(p: VariantProps) {
  const o = p.c.offerings && homeItems(p.c.offerings); if (!o) return null;
  // One or two cards are no shelf: they sat at the left with idle arrows. Big cards instead.
  if (o.items.length <= 2) return <ServicesFeatureCards {...p} />;
  return <ScrollerInner c={p.c} x={p.x} o={o} index={p.index} />;
}

/* ================= category-tabs ================= */

type Group = { key: string; label: string; idx: number[] };

/** The tabs this card can honestly offer, or null when it has no useful split (then the items are simply laid out, no tabs).
 *  The card has no category field, so the split comes from what exists: the owner's own badges, else three price bands, else
 *  "on offer". "All" is always first. */
function groupsFor(o: Off, x: AdvCtx): Group[] | null {
  const items = o.items;
  if (items.length < 4) return null;
  const all: Group = { key: "all", label: x.ui("All", "सभी"), idx: items.map((_, i) => i) };

  // The owner's own categories first (ProductItem.category, "Barfi", "Sofas"): 2 to 8 of them.
  const cats = new Map<string, Group>();
  items.forEach((it, i) => {
    const b = (it.category ?? "").trim(); if (!b) return;
    const k = b.toLowerCase();
    const g = cats.get(k) ?? { key: `c-${cats.size}`, label: x.t(b), idx: [] };
    g.idx.push(i); cats.set(k, g);
  });
  if (cats.size >= 2 && cats.size <= 8) return [all, ...cats.values()];

  const badges = new Map<string, Group>();
  items.forEach((it, i) => {
    const b = (it.badge ?? "").trim(); if (!b) return;
    const k = b.toLowerCase();
    const g = badges.get(k) ?? { key: `b-${badges.size}`, label: x.t(b), idx: [] };
    g.idx.push(i); badges.set(k, g);
  });
  if (badges.size >= 2 && badges.size <= 5) return [all, ...badges.values()];

  const priced = items.map((it, i) => ({ i, p: amount(it.price) })).filter((r): r is { i: number; p: number } => r.p !== null);
  if (priced.length >= 6) {
    const sorted = priced.map((r) => r.p).sort((a, b) => a - b);
    // Two cut points at the thirds, rounded to two significant digits so the labels read like a shopper's ("Under 500").
    const nice = (n: number) => { const m = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1); return Math.round(n / m) * m; };
    const b1 = nice(sorted[Math.floor(sorted.length / 3)]), b2 = nice(sorted[Math.floor((sorted.length * 2) / 3)]);
    if (b1 > 0 && b2 > b1) {
      const cur = (/^[^\d]*/.exec(items.find((it) => amount(it.price))?.price ?? "")?.[0] ?? "").trim() || "₹";
      const f = (n: number) => `${cur}${cur.length > 1 ? " " : ""}${inr(n)}`;
      const bands: Group[] = [
        { key: "p0", label: x.hi ? `${f(b1)} से कम` : `Under ${f(b1)}`, idx: priced.filter((r) => r.p < b1).map((r) => r.i) },
        { key: "p1", label: `${f(b1)} - ${f(b2)}`, idx: priced.filter((r) => r.p >= b1 && r.p < b2).map((r) => r.i) },
        { key: "p2", label: x.hi ? `${f(b2)} से ऊपर` : `${f(b2)} & up`, idx: priced.filter((r) => r.p >= b2).map((r) => r.i) },
      ];
      if (bands.every((g) => g.idx.length > 0)) return [all, ...bands];
    }
  }

  const deals = items.map((it, i) => (offPct(it) > 0 ? i : -1)).filter((i) => i >= 0);
  if (deals.length >= 2 && deals.length < items.length) return [all, { key: "deal", label: x.ui("On offer", "ऑफ़र पर"), idx: deals }];
  return null;
}

function TabItem({ it, c, x, eager, n }: { it: Offering; c: SiteContent; x: AdvCtx; eager: boolean; n: number }) {
  return (
    <article className="adv-card adv-lift ctb-item" data-photo={it.images[0] ? "" : undefined}>
      <Cover it={it} x={x} n={n} className="ctb-media" eager={eager} sizes="(min-width: 640px) 140px, 112px" badge={false} />
      <div className="ctb-body">
        {it.badge && <span className="cz-badge ctb-badge" data-slot={sl(it, "badge")}>{x.t(it.badge)}</span>}
        <h3 className="cz-name ctb-name" data-slot={sl(it, "name")}>{x.t(it.name)}</h3>
        {it.desc && <p className="cz-desc ctb-desc" data-slot={sl(it, "line")}>{x.t(it.desc)}</p>}
        <div className="ctb-foot">
          <Price it={it} x={x} n={n} />
          <div className="ctb-act">
            <Details it={it} x={x} />
            <Ask it={it} c={c} x={x} icon />
          </div>
        </div>
      </div>
    </article>
  );
}

function TabsInner({ c, x, o, index }: { c: SiteContent; x: AdvCtx; o: Off; index: number }) {
  const uid = useId();
  const groups = groupsFor(o, x);
  const [picked, setPicked] = useState("all");
  // A tab that no longer exists (the language changed what the card splits on) falls back to "All".
  const active = groups?.some((g) => g.key === picked) ? picked : "all";
  const pick = (key: string) => {
    setPicked(key);
    // Keep the chosen tab in view in a scrolling tab bar, without moving the page.
    window.requestAnimationFrame(() => document.getElementById(`${uid}-t-${key}`)?.scrollIntoView({ block: "nearest", inline: "nearest" }));
  };
  const onKey = (e: React.KeyboardEvent, at: number) => {
    if (!groups) return;
    const to = e.key === "ArrowRight" ? (at + 1) % groups.length : e.key === "ArrowLeft" ? (at - 1 + groups.length) % groups.length : e.key === "Home" ? 0 : e.key === "End" ? groups.length - 1 : -1;
    if (to < 0) return;
    e.preventDefault(); pick(groups[to].key); document.getElementById(`${uid}-t-${groups[to].key}`)?.focus();
  };
  const card = (it: Offering, i: number) => <TabItem key={i} it={it} c={c} x={x} eager={i < 4} n={i} />;
  return (
    <Sec k="services" tone={index % 2 ? "alt" : "paper"} wide>
      <Head part="services" eyebrow={kindLabel(o, x)} title={x.t(o.title)} lede={o.lede ? x.t(o.lede) : undefined} />
      {groups ? (
        <>
          <div className="ctb-tabs" role="tablist" aria-label={x.t(o.title)}>
            {groups.map((g, at) => (
              <button key={g.key} id={`${uid}-t-${g.key}`} type="button" role="tab" className="ctb-tab" aria-selected={active === g.key} aria-controls={`${uid}-p-${g.key}`}
                tabIndex={active === g.key ? 0 : -1} onClick={() => pick(g.key)} onKeyDown={(e) => onKey(e, at)}>
                {g.label}<span className="ctb-n" aria-hidden="true">{g.idx.length}</span>
              </button>
            ))}
          </div>
          {/* Every panel sits in the same grid cell: the box is as tall as the tallest, so switching tabs never moves the page. */}
          <div className="ctb-panels">
            {groups.map((g) => (
              <div key={g.key} id={`${uid}-p-${g.key}`} role="tabpanel" aria-labelledby={`${uid}-t-${g.key}`} className="ctb-panel" data-on={active === g.key ? "" : undefined} inert={active !== g.key}>
                <div className="ctb-grid">{g.idx.map((i) => card(o.items[i], i))}</div>
              </div>
            ))}
          </div>
        </>
      ) : (
        <div className="ctb-grid">{o.items.map((it, i) => card(it, i))}</div>
      )}
      <More o={o} c={c} x={x} />
    </Sec>
  );
}
export function ServicesCategoryTabs(p: VariantProps) {
  const o = p.c.offerings && homeItems(p.c.offerings); if (!o) return null;
  return <TabsInner c={p.c} x={p.x} o={o} index={p.index} />;
}

/* ================= menu-leaders ================= */

export function ServicesMenuLeaders({ c, x, index }: VariantProps) {
  const o = c.offerings && homeItems(c.offerings); if (!o) return null;
  // Round thumbnails only when at least half the items have a photo (a menu with two pictures among ten reads as a mistake).
  const thumbs = o.items.filter((it) => it.images[0]).length * 2 >= o.items.length;
  return (
    <Sec k="services" tone={index % 2 ? "alt" : "paper"}>
      <Head part="services" eyebrow={kindLabel(o, x)} title={x.t(o.title)} lede={o.lede ? x.t(o.lede) : undefined} className="cml-head" />
      <ul className="cml-list">
        {o.items.map((it, i) => (
          <li key={i} className="cml-item" data-thumbs={thumbs ? "" : undefined}>
            {thumbs && (it.images[0]
              ? <Cover it={it} x={x} n={i} className="cml-thumb" eager={i < 4} sizes="56px" badge={false} />
              : <span className="cml-thumb cml-gap" aria-hidden="true" />)}
            <div className="cml-main">
              <div className="cml-line">
                <h3 className="cz-name cml-name" data-slot={sl(it, "name")}>{x.t(it.name)}</h3>
                {it.badge && <span className="cz-badge" data-slot={sl(it, "badge")}>{x.t(it.badge)}</span>}
                <span className="cml-dots" aria-hidden="true" />
                {it.price ? <Price it={it} x={x} n={i} className="cml-price" /> : <Ask it={it} c={c} x={x} kind="link" />}
              </div>
              {it.desc && <p className="cz-desc cml-desc" data-slot={sl(it, "line")}>{x.t(it.desc)}</p>}
              {it.price && (
                <div className="cml-act">
                  <Ask it={it} c={c} x={x} kind="link" />
                  <Details it={it} x={x} />
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>
      <div className="cml-more"><More o={o} c={c} x={x} /></div>
    </Sec>
  );
}

/* ================= tiers ================= */

/** A product line as a short list of points: split on new lines, bullets, ";" or "|" (and on commas when it is a run of short
 *  items); a plain sentence stays a sentence. */
function pointsOf(desc?: string): { list: string[]; text?: string } {
  const d = (desc ?? "").trim();
  if (!d) return { list: [] };
  let parts = d.split(/\n+|\s*[•·|;]\s*/).map((s) => s.replace(/^[-–—✓✔*]\s*/, "").trim()).filter(Boolean);
  if (parts.length < 2) {
    const commas = d.split(/\s*,\s*/).map((s) => s.trim()).filter(Boolean);
    if (commas.length >= 3 && commas.every((s) => s.length <= 40)) parts = commas;
  }
  // A ';' inside one long sentence ("... Served chilled; sold by the piece ...") is prose, not a list: ticks are short points only
  // (16 Oct 2026 QA: a tier showed a half sentence with a tick on it).
  return parts.length >= 2 && parts.every((s) => s.length <= 64) ? { list: parts.slice(0, 7) } : { list: [], text: d };
}

export function ServicesTiers(p: VariantProps) {
  const { c, x, index } = p;
  const o = c.offerings && homeItems(c.offerings); if (!o) return null;
  // Pricing columns are for 2-4 plans that each have a price; any other list (nine items, services with no price) is big cards.
  if (o.items.length < 2 || o.items.length > 4 || !o.items.every((it) => !!it.price)) return <ServicesFeatureCards {...p} />;
  // Only a tier the owner badged is lifted: the page never invents a "most popular".
  const feat = o.items.findIndex((it) => !!it.badge);
  return (
    <Sec k="services" tone={index % 2 ? "alt" : "paper"} wide>
      <Head part="services" eyebrow={kindLabel(o, x)} title={x.t(o.title)} lede={o.lede ? x.t(o.lede) : undefined} className="ctr-headline" />
      <div className="ctr">
        {o.items.map((it, i) => {
          const { list, text } = pointsOf(it.desc);
          const on = i === feat;
          return (
            <article key={i} className={`ctr-tier ${on ? "ctr-feat hero-dark" : ""}`}>
              <Cover it={it} x={x} n={i} className="ctr-media" eager={i < 3} sizes="(min-width: 900px) 380px, 100vw" badge={false} />
              <div className="ctr-body">
                <div className="ctr-top">
                  <span className="ctr-no" aria-hidden="true">{pad2(i)}</span>
                  {it.badge && <span className="cz-badge" data-slot={sl(it, "badge")}>{x.t(it.badge)}</span>}
                </div>
                <h3 className="cz-name ctr-name" data-slot={sl(it, "name")}>{x.t(it.name)}</h3>
                <Price it={it} x={x} n={i} className="ctr-price" />
                {text && <p className="cz-desc ctr-text" data-slot={sl(it, "line")}>{x.t(text)}</p>}
                {list.length > 0 && (
                  <ul className="ctr-points" data-slot={sl(it, "line")}>
                    {list.map((p, k) => <li key={k}><Icon name="check" size={16} strokeWidth={2} /><span>{x.t(p)}</span></li>)}
                  </ul>
                )}
                <div className="ctr-cta">
                  <Ask it={it} c={c} x={x} kind={on ? "primary" : "ghost"} label={x.wa ? x.ui("Enquire on WhatsApp", "WhatsApp पर पूछें") : undefined} className="ctr-ask" />
                  <Details it={it} x={x} />
                </div>
              </div>
            </article>
          );
        })}
      </div>
      <More o={o} c={c} x={x} />
    </Sec>
  );
}

/* ================= index-rows ================= */

/** A numbered index: one large line per offering, a hairline between, the price and the ask at the right, and a 72px round
 *  thumbnail on every row when the list has photos (it used to show on a laptop only under the pointer). Borrowed from the menu index
 *  of a cocktail bar's site (Wix "Caveau Nocturne", seen 16 Oct 2026): big type plus rows is the quickest catalogue to read. */
export function ServicesIndexRows({ c, x, index }: VariantProps) {
  const o = c.offerings && homeItems(c.offerings); if (!o) return null;
  // A 72px thumbnail on every row as soon as any item has a photo (an empty slot on the others, so the prices line up).
  const thumbs = o.items.some((it) => it.images[0]);
  return (
    <Sec k="services" tone={index % 2 ? "alt" : "paper"} wide>
      <div className="cmg-head">
        <Head part="services" eyebrow={kindLabel(o, x)} title={x.t(o.title)} lede={o.lede ? x.t(o.lede) : undefined} />
        <More o={o} c={c} x={x} />
      </div>
      <ol className="cix" data-thumbs={thumbs ? "" : undefined}>
        {o.items.map((it, i) => {
          const go = x.goto, slug = it.slug;
          const link = !!(slug && go);
          const inner = (
            <>
              <span className="cix-no" aria-hidden="true">{pad2(i)}</span>
              <span className="cix-main">
                <span className="cz-name cix-name" data-slot={sl(it, "name")}>{x.t(it.name)}</span>
                {it.desc && <span className="cix-desc" data-slot={sl(it, "line")}>{x.t(it.desc)}</span>}
              </span>
            </>
          );
          return (
            <li key={i} className="cix-row" data-photo={it.images[0] ? "" : undefined}>
              {link
                ? <a href={x.hrefFor(slug!)} className="cix-link" onClick={(e) => { e.preventDefault(); go!(slug!); }} aria-label={`${x.ui("Details", "डिटेल")}: ${x.t(it.name)}`}>{inner}</a>
                : <div className="cix-link">{inner}</div>}
              {it.images[0]
                ? <span className="cix-pic" aria-hidden="true"><Photo src={it.images[0]} sizes="72px" slot={sl(it, "photo")} /></span>
                : thumbs && <span className="cix-pic cix-gap" aria-hidden="true" />}
              <span className="cix-end">
                {it.badge && <span className="cz-badge" data-slot={sl(it, "badge")}>{x.t(it.badge)}</span>}
                <Price it={it} x={x} n={i} className="cix-price" />
                <Ask it={it} c={c} x={x} icon />
                {/* the arrow only on a row that opens a page */}
                {link && <span className="cix-go" aria-hidden="true"><Icon name="arrow-right" size={20} /></span>}
              </span>
            </li>
          );
        })}
      </ol>
    </Sec>
  );
}

/* ================= listing-rows ================= */

/** Full-width photo rows that alternate: the photo fills the row and a card with the name, the line, the price and the buttons
 *  overlaps one side, then the other. On a phone the card sits under the photo, so nothing overlaps and nothing shifts. For things
 *  worth looking at (properties, furniture, vehicles, jewellery). Pattern from the Wix real-estate demo "Aria Blake". */
export function ServicesListingRows({ c, x, index }: VariantProps) {
  const o0 = c.offerings && homeItems(c.offerings); if (!o0) return null;
  // Each row is a big photo: four at most, or nine of them were about 6,000px of page. The rest must stay reachable: the
  // "Browse all" band, else a link to the list page, else "N more - ask us" on WhatsApp; with none of them, every row is drawn.
  const lp = listPage(x) as { href?: string; slug?: string } | undefined;
  const band = bandFollows(c, x);
  const toList = !band && !!lp?.href && !!lp.slug;
  const cut = o0.items.length > 4 && (band || toList || !!x.wa);
  const o = cut ? { ...o0, items: o0.items.slice(0, 4) } : o0;
  const hidden = o.total - o.items.length;
  return (
    <Sec k="services" tone={index % 2 ? "alt" : "paper"} wide>
      <div className="cmg-head">
        <Head part="services" eyebrow={kindLabel(o, x)} title={x.t(o.title)} lede={o.lede ? x.t(o.lede) : undefined} />
        {toList && hidden > 0 ? (
          <p className="cz-more">
            <a href={lp!.href} className="btn-link" onClick={(e) => { if (x.goto) { e.preventDefault(); x.goto(lp!.slug!); } }}>
              {x.hi ? `सभी ${o.total} देखें` : `See all ${o.total}`} <Icon name="arrow-right" size={16} />
            </a>
          </p>
        ) : <More o={o} c={c} x={x} />}
      </div>
      <div className="clr">
        {o.items.map((it, i) => (
          <article key={i} className="clr-row" data-flip={i % 2 ? "" : undefined} data-photo={it.images[0] ? "" : undefined}>
            {it.images[0] && <Cover it={it} x={x} n={i} className="clr-media" eager={i < 1} sizes="(min-width: 900px) 90vw, 100vw" badge={false} />}
            <div className="clr-card">
              <div className="clr-top">
                <span className="cfc-no" aria-hidden="true">{pad2(i)} / {pad2(o.items.length)}</span>
                {it.badge && <span className="cz-badge" data-slot={sl(it, "badge")}>{x.t(it.badge)}</span>}
              </div>
              <h3 className="cz-name clr-name" data-slot={sl(it, "name")}>{x.t(it.name)}</h3>
              {it.desc && <p className="cz-desc clr-desc" data-slot={sl(it, "line")}>{x.t(it.desc)}</p>}
              <Price it={it} x={x} n={i} className="clr-price" />
              <div className="adv-btn-row">
                <Ask it={it} c={c} x={x} kind="primary" />
                <Details it={it} x={x} />
              </div>
            </div>
          </article>
        ))}
      </div>
    </Sec>
  );
}

/* ================= shop-grid ================= */

/** The item's address as a link someone can send: the page's own address plus the item's. */
function ShareItem({ it, x }: { it: Offering; x: AdvCtx }) {
  const [done, setDone] = useState(false);
  if (!it.slug) return null;
  const share = async () => {
    try {
      const url = new URL(x.hrefFor(it.slug!), window.location.href).toString();
      x.track("product-share");
      if (navigator.share) { await navigator.share({ title: x.t(it.name), url }); return; }
      await navigator.clipboard.writeText(url);
      setDone(true); window.setTimeout(() => setDone(false), 2000);
    } catch { /* the sheet was closed */ }
  };
  return (
    <button type="button" className="cz-iconbtn csg-share" onClick={share} aria-label={`${x.ui("Share", "शेयर करें")}: ${x.t(it.name)}`}>
      {done ? <Check size={17} aria-hidden="true" /> : <Share2 size={17} aria-hidden="true" />}
      <span className="sr-only" role="status" aria-live="polite">{done ? x.ui("Link copied", "लिंक कॉपी हुआ") : ""}</span>
    </button>
  );
}

function ShopInner({ c, x, o, index }: { c: SiteContent; x: AdvCtx; o: Off; index: number }) {
  const groups = groupsFor(o, x);
  const [picked, setPicked] = useState("all");
  const [q, setQ] = useState("");
  const active = groups?.some((g) => g.key === picked) ? picked : "all";
  const needle = q.trim().toLowerCase();
  const inGroup = groups?.find((g) => g.key === active)?.idx;
  // No search when Home holds only part of the list: it would say "Nothing matches" for an item the shop has.
  const search = o.items.length >= 6 && o.total <= o.items.length;
  const shown = o.items.map((it, i) => ({ it, i })).filter(({ it, i }) => (!inGroup || inGroup.includes(i)) && (!search || !needle || `${it.name} ${it.desc ?? ""}`.toLowerCase().includes(needle)));
  return (
    <Sec k="services" tone={index % 2 ? "alt" : "paper"} wide>
      <Head part="services" eyebrow={kindLabel(o, x)} title={x.t(o.title)} lede={o.lede ? x.t(o.lede) : undefined} />
      {(groups || search) && (
        <div className="csg-tools">
          {search && (
            <label className="csg-search">
              <Search size={17} aria-hidden="true" />
              <span className="sr-only">{x.ui("Search", "खोजें")}</span>
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={x.ui(`Search ${o.items.length} items`, `${o.items.length} में खोजें`)} enterKeyHint="search" />
            </label>
          )}
          {groups && (
            <div className="csg-chips" role="group" aria-label={x.ui("Filter", "फ़िल्टर")}>
              {groups.map((g) => <button key={g.key} type="button" aria-pressed={active === g.key} onClick={() => setPicked(g.key)}>{g.label}<small>{g.idx.length}</small></button>)}
            </div>
          )}
        </div>
      )}
      <p className="csg-count" data-ui="" role="status" aria-live="polite">{q || active !== "all" ? x.ui(`Showing ${shown.length} of ${o.items.length}`, `${o.items.length} में से ${shown.length}`) : ""}</p>
      {shown.length > 0 ? (
        <div className="csg" key={active} data-three={shown.length % 4 !== 0 && shown.length % 3 === 0 ? "" : undefined}>
          {shown.map(({ it, i }, k) => {
            const pc = offPct(it);
            return (
              <article key={i} className="csg-card" style={{ ["--d" as string]: `${Math.min(k, 8) * 45}ms` }}>
                <div className="csg-media">
                  {it.images[0] ? (
                    <button type="button" className="cz-cover csg-cover" onClick={() => x.zoom(it.images, 0, x.t(it.name))} aria-label={`${x.ui("View photo", "फ़ोटो देखें")}: ${x.t(it.name)}`}>
                      <Photo src={it.images[0]} alt="" sizes="(min-width: 1100px) 22vw, (min-width: 640px) 33vw, 50vw" eager={k < 4} slot={sl(it, "photo")} />
                      {it.images[1] && <Photo className="csg-alt" src={it.images[1]} alt="" sizes="(min-width: 1100px) 22vw, 33vw" slot={sl(it, "photo")} />}
                    </button>
                  ) : <span className="csg-letter" aria-hidden="true">{Array.from(it.name)[0]}</span>}
                  <span className="csg-tags">
                    {it.badge && <em data-slot={sl(it, "badge")}>{x.t(it.badge)}</em>}
                    {pc >= 5 && <em data-off="">{pc}% {x.ui("off", "छूट")}</em>}
                  </span>
                </div>
                <div className="csg-body">
                  <h3 className="cz-name csg-name" data-slot={sl(it, "name")}>
                    {it.slug && x.goto
                      ? <a href={x.hrefFor(it.slug)} onClick={(e) => { e.preventDefault(); x.goto!(it.slug!); }}>{x.t(it.name)}</a>
                      : x.t(it.name)}
                  </h3>
                  {it.desc && <p className="cz-desc csg-desc" data-slot={sl(it, "line")}>{x.t(it.desc)}</p>}
                  <Price it={it} x={x} n={i} className="csg-price" />
                  <div className="csg-acts">
                    <Ask it={it} c={c} x={x} kind="ghost" className="csg-ask" />
                    <Details it={it} x={x} className="csg-details" />
                    <ShareItem it={it} x={x} />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="csg-empty">
          <p data-ui="">{x.ui("Nothing matches that yet.", "इससे मिलता कुछ नहीं मिला।")}</p>
          <div className="adv-btn-row">
            <button type="button" className="btn-ghost" data-ui="" onClick={() => { setQ(""); setPicked("all"); }}>{x.ui("Clear the filters", "फ़िल्टर हटाएँ")}</button>
            {x.wa && <a className="btn-primary" data-slot="contact.whatsapp" href={x.waHref(x.hi ? `नमस्ते ${c.name}, मैं "${q}" ढूँढ रहा/रही हूँ।` : `Hi ${c.name}, I'm looking for "${q}".`)} target="_blank" rel="noreferrer"><Icon name="whatsapp" /> {x.ui("Ask us on WhatsApp", "WhatsApp पर पूछें")}</a>}
          </div>
        </div>
      )}
      <More o={o} c={c} x={x} />
    </Sec>
  );
}
export function ServicesShopGrid(p: VariantProps) {
  const o = p.c.offerings && homeItems(p.c.offerings); if (!o) return null;
  return <ShopInner c={p.c} x={p.x} o={o} index={p.index} />;
}

/* ================= rate-list ================= */

/** A ledger for traders: one dense row per item (number, name and line, the rate), a header that names the columns, a search
 *  box from eight items. The reader is a buyer who knows what they want and wants the rate. */
function RateInner({ c, x, o, index }: { c: SiteContent; x: AdvCtx; o: Off; index: number }) {
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const rows = o.items.map((it, i) => ({ it, i })).filter(({ it }) => !needle || `${it.name} ${it.desc ?? ""}`.toLowerCase().includes(needle));
  const word = o.kind === "products" ? x.ui("Item", "आइटम") : x.ui("Service", "सेवा");
  return (
    <Sec k="services" tone={index % 2 ? "alt" : "paper"} wide>
      <div className="crl-head">
        <Head part="services" eyebrow={kindLabel(o, x)} title={x.t(o.title)} lede={o.lede ? x.t(o.lede) : undefined} />
        {o.items.length >= 8 && (
          <label className="csg-search crl-search">
            <Search size={17} aria-hidden="true" />
            <span className="sr-only">{x.ui("Search", "खोजें")}</span>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={x.ui("Search the list", "सूची में खोजें")} enterKeyHint="search" />
          </label>
        )}
      </div>
      <div className="crl" role="table" aria-label={x.t(o.title)}>
        <div className="crl-th" role="row">
          <span role="columnheader">#</span><span role="columnheader">{word}</span><span role="columnheader" className="crl-r">{x.ui("Rate", "रेट")}</span><span role="columnheader" className="crl-r">{x.ui("Order", "ऑर्डर")}</span>
        </div>
        {rows.map(({ it, i }) => (
          <div key={i} className="crl-row" role="row">
            <span className="crl-no" role="cell" aria-hidden="true">{pad2(i)}</span>
            <span className="crl-item" role="cell">
              {it.images[0] && <Cover it={it} x={x} n={i} className="crl-thumb" eager={i < 6} sizes="48px" badge={false} />}
              <span className="crl-txt">
                <b className="cz-name crl-name" data-slot={sl(it, "name")}>{x.t(it.name)}{it.badge && <span className="cz-badge" data-slot={sl(it, "badge")}>{x.t(it.badge)}</span>}</b>
                {it.desc && <span className="crl-desc" data-slot={sl(it, "line")}>{x.t(it.desc)}</span>}
                <Details it={it} x={x} className="crl-more" />
              </span>
            </span>
            <span className="crl-rate crl-r" role="cell">{it.price ? <Price it={it} x={x} n={i} className="crl-p" /> : <span className="crl-ask" data-ui="">{x.ui("On request", "पूछकर")}</span>}</span>
            <span className="crl-r crl-act" role="cell"><Ask it={it} c={c} x={x} kind="ghost" label={x.wa ? x.ui("Ask rate", "रेट पूछें") : undefined} /></span>
          </div>
        ))}
        {rows.length === 0 && <p className="crl-none" data-ui="" role="row">{x.ui("Nothing matches that. Ask us - we may have it.", "इससे मिलता कुछ नहीं मिला। हमसे पूछिए - शायद हमारे पास हो।")}</p>}
      </div>
      <More o={o} c={c} x={x} />
    </Sec>
  );
}
export function ServicesRateList(p: VariantProps) {
  const o = p.c.offerings && homeItems(p.c.offerings); if (!o) return null;
  return <RateInner c={p.c} x={p.x} o={o} index={p.index} />;
}

/* ================= CSS ================= */

/* ================= lookbook / edit-tiles (the fashion store, 17 Nov 2026) ================= */

/** One piece as a store shows it: the photograph, then only the name and the price. The whole tile opens the piece's own page
 *  (the photo in the lightbox when it has none). */
function StoreTile({ it, x, i, sizes, over = false }: { it: Offering; x: AdvCtx; i: number; sizes: string; over?: boolean }) {
  const go = x.goto, slug = it.slug;
  const inner = (
    <>
      <span className="clb-media">
        <Photo src={it.images[0]} alt={x.t(it.name)} sizes={sizes} eager={i < 4} fallback={it.name} slot={sl(it, "photo")} />
        {it.badge && <span className="cz-badge" data-slot={sl(it, "badge")}>{x.t(it.badge)}</span>}
        {over && <span className="cet-label"><b data-slot={sl(it, "name")}>{x.t(it.name)}</b>{it.price && <small data-slot={sl(it, "price")}>{it.price}</small>}</span>}
      </span>
      {!over && <span className="clb-name" data-slot={sl(it, "name")}>{x.t(it.name)}</span>}
      {!over && it.price && <span className="clb-price" data-slot={sl(it, "price")}>{it.price}</span>}
    </>
  );
  if (slug && go) return <a href={x.hrefFor(slug)} className="clb-tile" onClick={(e) => { e.preventDefault(); x.track("product-open"); go(slug); }}>{inner}</a>;
  if (it.images[0]) return <button type="button" className="clb-tile" onClick={() => x.zoom(it.images, 0, x.t(it.name))}>{inner}</button>;
  return <div className="clb-tile">{inner}</div>;
}
const storeCols = (n: number) => (n <= 5 ? n : n % 3 === 0 ? 3 : 4);

/** lookbook: tall portrait photographs in a row (a sideways shelf on a phone), the name and price in small capitals under each. */
/** Under a tile with no own page: the item's ask (a tile with a page opens it, and the page has its own button). */
function TileAsk({ it, c, x }: { it: Offering; c: SiteContent; x: AdvCtx }) {
  if (it.slug && x.goto) return null;
  return <div className="clb-ask"><Ask it={it} c={c} x={x} kind="link" /></div>;
}

export function ServicesLookbook({ c, x, index }: VariantProps) {
  const o = c.offerings && homeItems(c.offerings); if (!o) return null;
  return (
    <Sec k="services" tone={index % 2 ? "alt" : "paper"} wide className="clb">
      {/* the owner's own small label and line (site.catalog): drawn only when set, so nothing stored = the heading alone, as before */}
      {o.kicker && <p className="kicker" data-slot="services.kicker" style={{ textAlign: "center" }}>{x.t(o.kicker)}</p>}
      <h2 className="st-h" data-slot="services.title">{x.t(o.title)}</h2>
      {o.lede && <p className="adv-lede" data-slot="services.lede" style={{ textAlign: "center", marginInline: "auto" }}>{x.t(o.lede)}</p>}
      <ul className="clb-row" data-n={storeCols(o.items.length)}>
        {o.items.map((it, i) => <li key={i}><StoreTile it={it} x={x} i={i} sizes="(min-width: 1024px) 25vw, 72vw" /><TileAsk it={it} c={c} x={x} /></li>)}
      </ul>
      <More o={o} c={c} x={x} />
    </Sec>
  );
}
/** edit-tiles: large photographs with the name laid over the foot of each - the "shop by" tiles of a store's front page. */
export function ServicesEditTiles({ c, x, index }: VariantProps) {
  const o = c.offerings && homeItems(c.offerings); if (!o) return null;
  return (
    <Sec k="services" tone={index % 2 ? "alt" : "paper"} wide className="cet">
      {/* the owner's own small label and line (site.catalog): drawn only when set, so nothing stored = the heading alone, as before */}
      {o.kicker && <p className="kicker" data-slot="services.kicker" style={{ textAlign: "center" }}>{x.t(o.kicker)}</p>}
      <h2 className="st-h" data-slot="services.title">{x.t(o.title)}</h2>
      {o.lede && <p className="adv-lede" data-slot="services.lede" style={{ textAlign: "center", marginInline: "auto" }}>{x.t(o.lede)}</p>}
      <ul className="cet-row" data-n={Math.min(o.items.length, 3)} data-c={o.items.length}>
        {o.items.map((it, i) => <li key={i}><StoreTile it={it} x={x} i={i} sizes="(min-width: 1024px) 33vw, 50vw" over /><TileAsk it={it} c={c} x={x} /></li>)}
      </ul>
      <More o={o} c={c} x={x} />
    </Sec>
  );
}
export const CATALOG_STORE_CSS = `
.clb-row,.cet-row{list-style:none;margin:0;padding:0}
.clb-row{display:grid;grid-auto-flow:column;grid-auto-columns:68%;gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;-webkit-overflow-scrolling:touch}
.clb-row::-webkit-scrollbar{display:none}
.clb-row>li{scroll-snap-align:start}
.clb-tile{display:grid;gap:.3rem;width:100%;padding:0;border:0;background:none;font:inherit;color:var(--ink);text-align:center;text-decoration:none;cursor:pointer}
.clb-media{position:relative;display:block;aspect-ratio:2/3;overflow:hidden;background:var(--paper-2);border-radius:var(--r-img);margin-bottom:.55rem}
.clb-media .adv-photo{transition:transform .9s cubic-bezier(.2,.7,.2,1)}
.clb-tile:hover .adv-photo{transform:scale(1.04)}
.clb-media .cz-badge{position:absolute;top:10px;left:10px}
.clb-name{font-size:14px;letter-spacing:.08em;text-transform:uppercase;font-weight:500;line-height:1.45}
.clb-price{font-size:14px;letter-spacing:.04em;color:var(--muted)}
.clb-ask{display:flex;justify-content:center;margin-top:.35rem}
.clb-ask .btn-link{min-height:44px;font-size:14px}
.site${INDIC} .clb-name{letter-spacing:0;font-size:14px}
@media (min-width:640px){.clb-row{grid-auto-columns:40%}}
@media (min-width:1024px){.clb-row{grid-auto-flow:row;grid-auto-columns:auto;grid-template-columns:repeat(4,1fr);gap:34px 18px;overflow:visible}
.clb-row[data-n="5"]{grid-template-columns:repeat(5,1fr)}.clb-row[data-n="3"]{grid-template-columns:repeat(3,1fr)}
.clb-row[data-n="2"]{grid-template-columns:repeat(2,1fr);max-width:840px;margin-inline:auto}.clb-row[data-n="1"]{grid-template-columns:1fr;max-width:420px;margin-inline:auto}}
.cet-row{display:grid;grid-template-columns:repeat(2,1fr);gap:10px}
.cet-row .clb-media{aspect-ratio:3/4;margin:0}
.cet-label{position:absolute;inset:auto 0 0 0;display:grid;gap:.2rem;padding:3.2rem 1rem 1.15rem;background:linear-gradient(180deg,rgba(0,0,0,0),rgba(0,0,0,.62));color:#fff;text-align:center}
.cet-label b{font-size:14px;letter-spacing:.08em;text-transform:uppercase;font-weight:500;line-height:1.4}
.cet-label small{font-size:14px;letter-spacing:.04em;opacity:.9}
.site${INDIC} .cet-label b{letter-spacing:0;font-size:15px}
/* an odd count on the two-column phone grid: the last tile takes the whole row (wider, so less tall), not a lonely half */
@media (max-width:1023px){.cet-row>li:last-child:nth-child(odd){grid-column:1/-1}.cet-row>li:last-child:nth-child(odd) .clb-media{aspect-ratio:16/10}}
@media (min-width:1024px){.cet-row{grid-template-columns:repeat(3,1fr);gap:16px}.cet-row[data-n="2"]{grid-template-columns:repeat(2,1fr)}.cet-row[data-n="1"]{grid-template-columns:1fr;max-width:520px;margin-inline:auto}/* four or eight tiles sit four across: three across left one tile alone on a row of its own */.cet-row[data-c="4"],.cet-row[data-c="8"]{grid-template-columns:repeat(4,1fr)}.cet-label b{font-size:14px}}
`;

export const CATALOG_CSS = `
.site[data-adv] .cz-sm{min-height:44px;padding:0 var(--s4);font-size:14px}
.cz-cover{position:relative;display:block;width:100%;padding:0;border:0;background:var(--paper-2);color:inherit;cursor:zoom-in;overflow:hidden}
.cz-cover:focus-visible{outline-offset:-3px}
.cz-cover .adv-photo{position:absolute;inset:0;transition:transform .7s cubic-bezier(.2,.7,.2,1)}
.cz-cover:hover .adv-photo{transform:scale(1.045)}
.cz-badge{display:inline-flex;align-items:center;align-self:flex-start;padding:.3em .8em;border-radius:var(--r-pill);background:var(--accent);color:var(--on-accent);font-size:12px;font-weight:600;line-height:1.25;letter-spacing:.02em;white-space:nowrap}
.cz-cover .cz-badge{position:absolute;top:var(--s3);left:var(--s3)}
.cz-cover[data-art]{aspect-ratio:1/1!important;height:auto!important;min-height:0!important}
.cz-cover[data-art] .adv-photo{object-fit:contain}
.cz-name{font-family:var(--font-display);font-weight:var(--display-w);font-size:clamp(1.2rem,2.2vw,1.55rem);line-height:1.15;letter-spacing:var(--display-tr);margin:0;text-wrap:balance}
.site:lang(hi) .cz-name{line-height:1.38;letter-spacing:0;font-weight:var(--display-w-hi)}
.cz-desc{margin:0;font-size:.9375rem;line-height:1.6;color:var(--muted);text-wrap:pretty}
.cz-price{display:flex;flex-wrap:wrap;align-items:baseline;gap:.1em .6em;margin:0;font-variant-numeric:tabular-nums lining-nums}
.cz-now{font-size:1.125rem;font-weight:600;color:var(--ink)}
.cz-mrp{font-size:.875rem;color:var(--muted)}
.cz-off{padding:.15em .65em;border-radius:var(--r-pill);background:var(--accent-soft);color:var(--ink);font-size:12px;font-weight:600;line-height:1.4}
.cz-iconbtn{display:inline-grid;place-items:center;flex:none;width:44px;height:44px;padding:0;border:1px solid var(--line);border-radius:var(--r-pill);background:transparent;color:var(--ink);cursor:pointer;text-decoration:none;transition:background .15s,color .15s,border-color .15s}
.cz-iconbtn:hover:not(:disabled){background:var(--accent);border-color:var(--accent);color:var(--on-accent)}
.cz-iconbtn:disabled{opacity:.35;cursor:default}
.cz-more{margin:var(--s5) 0 0}
.cfc-card,.csc-card,.ctb-item{transition:border-color .25s,box-shadow .25s}
.cfc-card:hover,.cfc-card:focus-within,.csc-card:hover,.csc-card:focus-within,.ctb-item:hover,.ctb-item:focus-within{border-color:color-mix(in srgb,var(--accent) 45%,var(--line))}

/* feature-cards */
.cfc{display:grid;gap:var(--gap);grid-template-columns:minmax(0,1fr)}
.cfc-card{display:flex;flex-direction:column}
.cfc-media{aspect-ratio:4/3}
.cfc-body{display:flex;flex-direction:column;gap:var(--s3);flex:1;padding:clamp(1.25rem,3vw,2rem)}
.cfc-top{display:flex;align-items:center;gap:var(--s3);min-height:1.2em}
.cfc-no{font-size:var(--t-meta);font-weight:600;letter-spacing:.14em;color:var(--accent);font-variant-numeric:tabular-nums}
.cfc-desc{display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}
.cfc-foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--s3) var(--s4);margin-top:auto;padding-top:var(--s4);border-top:1px solid var(--line)}
.cfc-foot .cz-now{font-family:var(--font-display);font-weight:var(--display-w);font-size:clamp(1.4rem,2.6vw,1.8rem)}
/* a phone: a lower photo and two lines of words, or each card was about 500px tall */
@media (max-width:559px){.cfc-media{aspect-ratio:16/10}.cfc-desc{-webkit-line-clamp:2}}
@media (min-width:900px){
  .cfc{grid-template-columns:repeat(2,minmax(0,1fr))}
  .cfc-card[data-lead]{grid-column:1/-1}
  .cfc-card[data-lead][data-photo]{display:grid;grid-template-columns:1.15fr 1fr}
  .cfc-card[data-lead] .cfc-media{aspect-ratio:auto;height:100%;min-height:440px}
  .cfc-card[data-lead] .cz-name{font-size:clamp(1.8rem,3.4vw,2.6rem)}
  .cfc-card[data-lead] .cfc-desc{-webkit-line-clamp:7}
  .cfc-card[data-lead] .cfc-body{justify-content:center;padding:clamp(2rem,4vw,3.5rem)}
  .cfc-card[data-lead] .cfc-foot{margin-top:var(--s4)}
}

/* price-list */
.cpl{display:grid;gap:clamp(1.5rem,4vw,3rem)}
.cpl-aside .adv-head{margin-bottom:var(--s4)}
.cpl-count{margin:0;font-size:var(--t-meta);color:var(--muted)}
.cpl-list{list-style:none;margin:0;padding:0;border-top:1px solid var(--line)}
.cpl-row{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:var(--s2) var(--s4);padding:var(--s4) var(--s2);border-bottom:1px solid var(--line);transition:background .2s}
.cpl-row[data-thumbs]{grid-template-columns:56px minmax(0,1fr) auto}
.cpl-row:hover,.cpl-row:focus-within{background:color-mix(in srgb,var(--accent) 6%,transparent)}
.cpl-thumb{width:56px;height:56px;border-radius:var(--r-img);flex:none}
/* a row with no photo of its own: the item's first letter on a soft tile, not an empty hole beside the rows that have one (22 Dec 2026) */
.cpl-gap{display:grid;place-items:center;background:var(--accent-soft);color:var(--accent);font-family:var(--font-display);font-weight:600;font-size:1.35rem;line-height:1;text-transform:uppercase}
.cpl-main{display:flex;flex-direction:column;align-items:flex-start;gap:4px;min-width:0}
.cpl-name{display:flex;flex-wrap:wrap;align-items:center;gap:.2em .6em;font-size:clamp(1.05rem,1.8vw,1.25rem)}
.cpl-name .cz-badge{font-size:11px}
.cpl-desc{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.cpl-details{font-size:14px}
.cpl-end{display:flex;flex-direction:column;align-items:flex-end;gap:var(--s2);text-align:right}
.cpl-p{justify-content:flex-end;flex-direction:column;align-items:flex-end;gap:2px}
.cpl-search{width:min(100%,320px);margin-top:var(--s4)}
.cpl-none{padding:var(--s6) var(--s2);border-bottom:1px solid var(--line);color:var(--muted)}
/* the worded ask on a row with no price: may wrap to two short lines, never pushes the name off a phone */
.site[data-adv] .cpl-ask{max-width:10rem;white-space:normal;line-height:1.2;text-align:center;font-size:13px;padding-inline:var(--s3)}
@media (min-width:640px){.site[data-adv] .cpl-ask{font-size:14px;max-width:13rem}}
@media (min-width:640px){.cpl-row[data-thumbs]{grid-template-columns:72px minmax(0,1fr) auto}.cpl-thumb{width:72px;height:72px}.cpl-end{flex-direction:row;align-items:center;gap:var(--s4)}}
@media (min-width:1000px){.cpl{grid-template-columns:minmax(0,4fr) minmax(0,8fr);align-items:start}.cpl-aside{position:sticky;top:96px}}

/* magazine */
.cmg-head{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:var(--s3) var(--s5)}
.cmg-head .cz-more{margin:0 0 clamp(2rem,5vw,3.5rem)}
.cmg{display:grid;gap:var(--s2);grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:clamp(220px,58vw,320px)}
.cmg-tile{position:relative;isolation:isolate;overflow:hidden;border-radius:var(--r-card);background:var(--accent-soft);color:var(--ink)}
.cmg-tile[data-i="0"]{grid-column:1/-1}
@media (max-width:899px){.cmg-tile:last-child:nth-child(even){grid-column:1/-1}}
.cmg-cover{position:absolute;inset:0;width:100%;height:100%}
.cmg-tile[data-photo]::after{content:"";position:absolute;inset:0;z-index:1;pointer-events:none;background:linear-gradient(to top,color-mix(in srgb,var(--hero-ink) 92%,transparent) 0%,color-mix(in srgb,var(--hero-ink) 72%,transparent) 42%,color-mix(in srgb,var(--hero-ink) 38%,transparent) 72%,color-mix(in srgb,var(--hero-ink) 12%,transparent) 100%)}
/* The small tiles carry a two-line title in their middle: the scrim now reaches the top edge, or white type sat on a bright photo (16 Oct 2026 QA). */
.cmg-cap{position:absolute;left:0;right:0;bottom:0;z-index:2;display:flex;flex-direction:column;gap:var(--s2);padding:clamp(.9rem,2vw,1.4rem);pointer-events:none}
.cmg-tile:not([data-photo]) .cmg-cap{top:0;justify-content:flex-end}
.cmg-cap a,.cmg-cap button{pointer-events:auto}
.cmg-tile[data-photo] .cmg-cap{color:var(--hero-text)}
.cmg-tile[data-photo] .cz-now,.cmg-tile[data-photo] .cz-name{color:var(--hero-text)}
.cmg-tile[data-photo] .cz-mrp{color:var(--hero-muted)}
.cmg-tile[data-photo] .cz-off{background:rgb(255 255 255/.16);color:var(--hero-text)}
.cmg-tile[data-photo] .cz-iconbtn{border-color:rgb(255 255 255/.4);color:var(--hero-text);background:rgb(0 0 0/.18)}
.cmg-tile[data-photo] .btn-link{color:var(--hero-text)}
.cmg-name{font-size:clamp(1.05rem,2.2vw,1.35rem);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.site:lang(hi) .cmg-name{padding-block:.05em}
.cmg-tile[data-i="0"] .cmg-name{font-size:clamp(1.6rem,4.4vw,2.9rem);max-width:18ch}
.cmg-desc{margin:0;max-width:46ch;font-size:.9375rem;line-height:1.55;color:var(--hero-muted);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.cmg-tile:not([data-photo]) .cmg-desc{color:var(--muted)}
.cmg-row{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:var(--s2) var(--s3);min-width:0}
.cmg-act{display:flex;align-items:center;gap:var(--s3);margin-left:auto}
.cmg-details{font-size:14px}
.cmg-cap .cz-now{font-size:1rem}
.cmg-tile[data-i="0"] .cz-now{font-size:clamp(1.3rem,2.6vw,1.8rem)}
@media (min-width:900px){
  .cmg{grid-template-columns:repeat(4,minmax(0,1fr));gap:var(--s3);grid-auto-rows:clamp(250px,22vw,330px)}
  .cmg-tile{grid-column:span 1;grid-row:span 1}
  .cmg-tile[data-cs="2"]{grid-column:span 2}.cmg-tile[data-cs="4"]{grid-column:span 4}
  .cmg-tile[data-rs="2"]{grid-row:span 2}
}
/* small tiles: the round ask is enough (Details crowded it), and no MRP / "% off" beside the price on a 160px phone tile */
@media (max-width:1199px){.cmg-details{display:none}}
@media (max-width:899px){.cmg-tile:not([data-i="0"]) .cz-mrp,.cmg-tile:not([data-i="0"]) .cz-off{display:none}}

/* scroller */
.csc-head{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:0 var(--s4)}
/* a phone swipes the shelf; the arrows only took the heading's room */
@media (max-width:639px){.csc-nav{display:none}}
.csc-nav{display:flex;gap:var(--s2);margin-bottom:clamp(2rem,5vw,3.5rem)}
.csc-nav[data-fit]{visibility:hidden}
.csc-prev{transform:scaleX(-1)}
.csc-track{margin-inline:calc(var(--gutter) * -1);padding:var(--s3) var(--gutter) var(--s5);overflow-x:auto;overscroll-behavior-x:contain;scroll-snap-type:x proximity;scroll-padding-inline:var(--gutter);scrollbar-width:none}
.csc-track::-webkit-scrollbar{display:none}
.csc-list{display:flex;gap:var(--gap);list-style:none;margin:0;padding:0}
.csc-item{flex:0 0 clamp(250px,72vw,330px);scroll-snap-align:start;display:flex}
.csc-card{display:flex;flex-direction:column;width:100%}
.csc-media{aspect-ratio:4/5}
.csc-body{display:flex;flex-direction:column;gap:var(--s2);flex:1;padding:var(--s4) var(--s4) var(--s4)}
.csc-name{font-size:clamp(1.1rem,1.8vw,1.3rem)}
.csc-desc{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;font-size:.875rem}
.csc-foot{display:flex;align-items:center;justify-content:space-between;gap:var(--s3);margin-top:auto;padding-top:var(--s3)}
.csc-act{display:flex;align-items:center;gap:var(--s3)}
.csc-prog{height:2px;margin-top:var(--s2);background:var(--line);border-radius:2px;overflow:hidden}
.csc-prog[data-fit]{visibility:hidden}
.csc-prog span{display:block;height:100%;background:var(--accent);transform-origin:left;transform:scaleX(.3);transition:transform .15s linear}

/* category-tabs */
.ctb-tabs{display:flex;gap:var(--s2);margin:0 calc(var(--gutter) * -1) clamp(1.5rem,3vw,2.25rem);padding:4px var(--gutter);overflow-x:auto;scrollbar-width:none}
.ctb-tabs::-webkit-scrollbar{display:none}
.ctb-tab{display:inline-flex;align-items:center;gap:.55em;flex:none;min-height:44px;padding:0 var(--s4);border:1px solid var(--line);border-radius:var(--r-pill);background:transparent;color:var(--muted);font:inherit;font-size:14px;font-weight:600;cursor:pointer;white-space:nowrap;transition:background .15s,color .15s,border-color .15s}
.ctb-tab:hover{border-color:var(--ink);color:var(--ink)}
.ctb-tab[aria-selected=true]{background:var(--ink);border-color:var(--ink);color:var(--paper)}
.ctb-n{font-size:11px;font-weight:600;opacity:.65;font-variant-numeric:tabular-nums}
.ctb-panels{display:grid}
.ctb-panel{grid-area:1/1;visibility:hidden;opacity:0;transition:opacity .25s}
.ctb-panel[data-on]{visibility:visible;opacity:1}
.ctb-grid{display:grid;gap:var(--s3);grid-template-columns:repeat(auto-fill,minmax(min(100%,340px),1fr));align-content:start}
/* four cards: two and two, not three and one alone */
@media (min-width:760px){.ctb-grid:has(>:nth-child(4):last-child){grid-template-columns:repeat(2,minmax(0,1fr))}}
.ctb-item{display:flex;align-items:stretch}
.ctb-media{flex:none;width:112px;min-height:136px;align-self:stretch}
.ctb-body{display:flex;flex-direction:column;gap:var(--s2);flex:1;min-width:0;padding:var(--s4)}
.ctb-badge{font-size:11px}
.ctb-name{font-size:clamp(1.05rem,1.8vw,1.2rem)}
.ctb-desc{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:.875rem}
/* wrap: price + Details + the round WhatsApp button did not fit a 358px row, and the button ran off the phone's edge (16 Oct 2026 QA). */
.ctb-foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--s2) var(--s3);margin-top:auto;padding-top:var(--s2)}
.ctb-act{display:flex;align-items:center;gap:var(--s3)}
@media (min-width:640px){.ctb-media{width:140px}}

/* menu-leaders */
.adv-head.cml-head{margin-inline:auto;text-align:center}
.cml-head .adv-lede{margin-inline:auto}
.cml-head .adv-h2{text-wrap:balance}
.cml-head::after{content:"";display:block;width:44px;height:2px;background:var(--accent);margin:var(--s5) auto 0}
.cml-list{list-style:none;margin:0 auto;padding:0;max-width:1000px;columns:1;column-gap:clamp(2.5rem,6vw,5rem)}
.cml-item{display:flex;align-items:flex-start;gap:var(--s4);break-inside:avoid;padding:var(--s4) 0}
.cml-thumb{width:56px;height:56px;border-radius:var(--r-pill);flex:none}
.cml-gap{display:block;background:none}
.cml-main{flex:1;min-width:0}
.cml-line{display:flex;align-items:baseline;gap:var(--s2)}
.cml-name{font-size:clamp(1.05rem,1.8vw,1.25rem);min-width:0}
.cml-dots{flex:1;min-width:1.25rem;align-self:baseline;border-bottom:2px dotted color-mix(in srgb,var(--muted) 55%,transparent);transform:translateY(-.3em)}
.cml-price{flex:none;justify-content:flex-end}
.cml-price .cz-off{display:none}
.cml-price .cz-now{font-family:var(--font-display);font-weight:var(--display-w);font-size:clamp(1.1rem,1.8vw,1.3rem)}
.cml-desc{margin-top:4px;max-width:48ch;font-size:.875rem}
.cml-act{display:flex;align-items:center;gap:var(--s4);margin-top:var(--s2);font-size:14px}
.cml-act .btn-link,.cml-line .btn-link{font-size:14px}
.cml-more{text-align:center}
/* on a phone the name has the first line to itself: beside a badge and a price it was squeezed to one word a line and the badge sat on it (16 Oct 2026 QA) */
@media (max-width:599px){.cml-line{flex-wrap:wrap;row-gap:4px}.cml-name{flex:1 1 100%}.cml-line .cz-badge{flex:none}.cml-dots{min-width:.75rem}}
@media (min-width:900px){.cml-list{columns:2}}

/* tiers */
.adv-head.ctr-headline{margin-inline:auto;text-align:center}
.ctr-headline .adv-lede{margin-inline:auto}
.ctr{display:flex;flex-wrap:wrap;justify-content:center;gap:var(--gap)}
.ctr-tier{display:flex;flex-direction:column;flex:1 1 270px;min-width:0;max-width:400px;border:1px solid var(--line);border-radius:var(--r-card);background:var(--paper);overflow:hidden;transition:border-color .25s,box-shadow .25s}
.ctr-tier:hover,.ctr-tier:focus-within{border-color:color-mix(in srgb,var(--accent) 45%,var(--line));box-shadow:var(--e-1)}
.ctr-feat{--ink:var(--hero-text);--muted:var(--hero-muted);--line:var(--hero-line);--paper:var(--hero-ink);border-color:var(--hero-ink)}
.ctr-feat:hover,.ctr-feat:focus-within{border-color:var(--accent)}
.ctr-media{aspect-ratio:16/10}
.ctr-body{display:flex;flex-direction:column;gap:var(--s3);flex:1;padding:clamp(1.25rem,2.6vw,1.75rem)}
.ctr-top{display:flex;align-items:center;justify-content:space-between;gap:var(--s3);min-height:1.4em}
.ctr-no{font-size:var(--t-meta);font-weight:600;letter-spacing:.14em;color:var(--muted);font-variant-numeric:tabular-nums}
.ctr-name{font-size:clamp(1.3rem,2.4vw,1.65rem)}
.ctr-price{flex-direction:row;padding-bottom:var(--s4);border-bottom:1px solid var(--line)}
.ctr-price .cz-now{max-width:100%;overflow-wrap:anywhere;font-family:var(--font-display);font-weight:var(--display-w);font-size:clamp(2rem,4vw,2.75rem);line-height:1.05;letter-spacing:var(--display-tr)}
.ctr-text{flex:1}
.ctr-points{list-style:none;margin:0;padding:0;display:grid;gap:var(--s2);flex:1;align-content:start}
.ctr-points li{display:flex;gap:var(--s3);align-items:flex-start;font-size:.9375rem;line-height:1.5;color:var(--ink)}
.ctr-points svg{flex:none;margin-top:.2em;color:var(--accent)}
.ctr-cta{display:flex;flex-direction:column;align-items:stretch;gap:var(--s3);margin-top:auto;padding-top:var(--s4)}
.ctr-cta .ctr-ask{width:100%}
.ctr-cta .btn-link{justify-content:center}
.ctr-feat .ctr-points svg{color:var(--hero-text)}
@media (min-width:900px){.ctr-feat{box-shadow:var(--e-1)}}

/* index-rows */
.cix{list-style:none;margin:0;padding:0;border-top:1px solid var(--line)}
.cix-row{position:relative;display:grid;grid-template-columns:minmax(0,1fr);align-items:center;border-bottom:1px solid var(--line);transition:background .25s}
.cix-row:hover,.cix-row:focus-within{background:color-mix(in srgb,var(--accent) 7%,transparent)}
.cix-link{display:grid;grid-template-columns:2.6rem minmax(0,1fr);align-items:baseline;gap:var(--s3);padding:var(--s5) 0 var(--s2);color:inherit;text-decoration:none}
a.cix-link:focus-visible{outline-offset:-2px}
.cix-no{font-size:var(--t-meta);font-weight:600;letter-spacing:.14em;color:var(--accent);font-variant-numeric:tabular-nums}
.cix-main{display:grid;gap:6px;min-width:0}
.cix-name{font-size:clamp(1.55rem,5.6vw,3.4rem);line-height:1.06;transition:transform .45s cubic-bezier(.2,.7,.2,1)}
.site:lang(hi) .cix-name{line-height:1.3}
.cix-desc{max-width:52ch;font-size:.9375rem;line-height:1.55;color:var(--muted);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.cix-end{display:flex;flex-wrap:wrap;align-items:center;gap:var(--s3) var(--s4);padding:var(--s2) 0 var(--s5) calc(2.6rem + var(--s3))}
.cix-end .cz-badge{order:3}
.cix-price .cz-now{font-family:var(--font-display);font-weight:var(--display-w);font-size:1.3rem}
.cix-end .cz-iconbtn{margin-left:auto}
.cix-go{display:none}
.cix-price .cz-off{display:none}
/* the 72px round thumbnail: always shown (no hover-only photo); on a phone it sits at the top right of the row */
.cix-row[data-photo] .cix-link{padding-right:calc(72px + var(--s4))}
.cix-pic{position:absolute;right:0;top:var(--s5);width:72px;height:72px;border-radius:var(--r-pill);overflow:hidden;pointer-events:none;background:var(--paper-2)}
.cix-pic .adv-photo{position:absolute;inset:0}
.cix-gap{display:none}
@media (min-width:900px){
  .cix-row{grid-template-columns:minmax(0,1fr) auto;gap:var(--s5)}
  .cix[data-thumbs] .cix-row{grid-template-columns:minmax(0,1fr) 72px auto}
  .cix-link,.cix-row[data-photo] .cix-link{grid-template-columns:4rem minmax(0,1fr);padding:clamp(1.4rem,2.6vw,2.2rem) 0}
  .cix-pic{position:relative;right:auto;top:auto}
  .cix-gap{display:block;background:none}
  .cix-end{flex-wrap:nowrap;padding:0 var(--s3) 0 0;gap:var(--s5)}
  .cix-end .cz-iconbtn{margin-left:0}
  .cix-end .cz-badge{order:0}
  .cix-price{min-width:6.5rem;justify-content:flex-end}
  .cix-price .cz-off{display:inline-flex}
  .cix-go{display:grid;place-items:center;width:44px;height:44px;border-radius:50%;background:var(--ink);color:var(--paper);transition:transform .35s cubic-bezier(.2,.7,.2,1)}
  .cix-row:hover .cix-go{transform:translateX(4px) rotate(-45deg)}
  .cix-row:has(a.cix-link):hover .cix-name{transform:translateX(10px)}
}

/* listing-rows */
.clr{display:grid;gap:clamp(2rem,5vw,3.5rem)}
.clr-row{position:relative;display:grid;gap:0}
.clr-media{aspect-ratio:4/3;border-radius:var(--r-tile)}
.clr-card{display:grid;gap:var(--s3);align-content:start;padding:var(--s5) var(--s1) 0}
.clr-top{display:flex;align-items:center;gap:var(--s3)}
.clr-name{font-size:clamp(1.6rem,5vw,2.6rem);line-height:1.05}
.site:lang(hi) .clr-name{line-height:1.3}
.clr-desc{display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}
.clr-price .cz-now{font-family:var(--font-display);font-weight:var(--display-w);font-size:clamp(1.5rem,3vw,2rem)}
.clr-row:not([data-photo]) .clr-card{padding:clamp(1.5rem,4vw,2.5rem);background:var(--accent-soft);border-radius:var(--r-tile)}
@media (min-width:900px){
  .clr-row[data-photo]{min-height:clamp(300px,34vw,440px);align-items:center}
  .clr-media{position:absolute;inset:0;width:100%;height:100%;aspect-ratio:auto}
  .clr-row[data-photo]>.clr-card{position:relative;z-index:2;width:min(31rem,46%);margin-left:clamp(1.5rem,6%,5rem);padding:clamp(1.75rem,3vw,2.75rem);background:var(--paper);border:1px solid var(--line);border-radius:var(--r-card);box-shadow:var(--e-1)}
  .clr-row[data-photo][data-flip]>.clr-card{margin-left:auto;margin-right:clamp(1.5rem,6%,5rem)}
  .clr-row .cz-cover{cursor:zoom-in}
}
.adv-sec[data-tone=alt] .clr-card{background:var(--paper)}

/* shop-grid */
.csg-tools{display:grid;gap:var(--s3);margin-bottom:var(--s4)}
@media (min-width:900px){.csg-tools{grid-template-columns:minmax(0,320px) minmax(0,1fr);align-items:center}.csg-chips{justify-content:flex-end}}
.csg-search{display:flex;align-items:center;gap:.6em;min-height:48px;padding:0 1em;border:1px solid var(--line);border-radius:var(--r-pill);background:var(--paper);color:var(--muted);transition:border-color .2s,box-shadow .2s}
.csg-search:focus-within{border-color:var(--accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 16%,transparent)}
.csg-search input{flex:1;min-width:0;border:0;outline:none;background:none;font:inherit;font-size:16px;color:var(--ink)}
.csg-chips{display:flex;gap:var(--s2);overflow-x:auto;scrollbar-width:none;margin-inline:calc(var(--gutter) * -1);padding:2px var(--gutter)}
.csg-chips::-webkit-scrollbar{display:none}
@media (min-width:900px){.csg-chips{margin-inline:0;padding-inline:0}}
.csg-chips button{flex:none;display:inline-flex;align-items:center;gap:.5em;min-height:44px;padding:0 1.1em;border:1px solid var(--line);border-radius:var(--r-pill);background:var(--paper);color:var(--ink);font:inherit;font-size:14px;font-weight:500;cursor:pointer;transition:background .2s,color .2s,border-color .2s}
.csg-chips button small{font-size:11.5px;opacity:.6}
.csg-chips button:hover{border-color:var(--ink)}
.csg-chips button[aria-pressed=true]{background:var(--ink);border-color:var(--ink);color:var(--paper)}
.csg-count{min-height:1.4em;margin:0 0 var(--s3);font-size:var(--t-meta);color:var(--muted)}
.csg{display:grid;gap:clamp(1.5rem,3vw,2.5rem) var(--s3);grid-template-columns:repeat(2,minmax(0,1fr))}
@media (min-width:640px){.csg{grid-template-columns:repeat(3,minmax(0,1fr));column-gap:var(--gap)}}
@media (min-width:1100px){.csg{grid-template-columns:repeat(4,minmax(0,1fr))}.csg[data-three]{grid-template-columns:repeat(3,minmax(0,1fr))}}
.csg-card{display:flex;flex-direction:column;min-width:0;animation:csg-in .6s cubic-bezier(.2,.7,.2,1) both;animation-delay:var(--d,0ms)}
@keyframes csg-in{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:none}}
.csg-media{position:relative;aspect-ratio:4/5;border-radius:var(--r-card);overflow:hidden;background:var(--accent-soft);isolation:isolate}
.csg-cover{position:absolute;inset:0;height:100%}
.csg-alt{opacity:0;transition:opacity .5s}
@media (hover:hover){.csg-card:hover .csg-alt{opacity:1}}
.csg-letter{position:absolute;inset:0;display:grid;place-items:center;font-family:var(--font-display);font-size:clamp(3.5rem,9vw,6rem);color:var(--accent)}
.csg-tags{position:absolute;top:10px;left:10px;right:10px;display:flex;flex-wrap:wrap;gap:6px;z-index:2;pointer-events:none}
.csg-tags em{font-style:normal;font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;padding:.35em .7em;border-radius:var(--r-pill);background:var(--paper);color:var(--ink)}
.csg-tags em[data-off]{background:var(--accent);color:var(--on-accent)}
.csg-body{display:flex;flex-direction:column;gap:var(--s2);flex:1;padding-top:var(--s3)}
.csg-name{font-size:clamp(1.05rem,1.8vw,1.3rem)}
.csg-name a{color:inherit;text-decoration:none;background:linear-gradient(currentColor,currentColor) 0 100%/0 1px no-repeat;transition:background-size .35s}
.csg-name a:hover{background-size:100% 1px}
.csg-price .cz-off{display:none}
.csg-desc{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:.84rem}
.csg-price{margin-top:auto;padding-top:var(--s1)}
.csg-price .cz-now{font-size:1.1rem}
.csg-acts{display:flex;align-items:center;gap:var(--s2);padding-top:var(--s2)}
.csg-acts .csg-ask{flex:1;min-width:0;justify-content:center}
/* the owner's own button words (up to 24 letters) wrap inside the button instead of running out of a phone card */
.site[data-adv] .csg-ask{font-size:13px;white-space:normal;line-height:1.2;text-align:center;padding-inline:var(--s2)}
@media (min-width:640px){.site[data-adv] .csg-ask{font-size:14px}}
.csg-details{display:inline-flex}
.csg-share{width:44px;height:44px}
@media (max-width:520px){.csg-desc{display:none}.csg-acts .csg-details{display:none}}
@media (min-width:521px) and (max-width:1099px){.csg-acts .csg-details{display:none}}
.csg-empty{display:grid;justify-items:start;gap:var(--s4);padding-block:var(--s7);color:var(--muted);font-size:var(--t-sub)}

/* rate-list */
.crl-head{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:var(--s3) var(--s6)}
.crl-head .adv-head{margin-bottom:clamp(1.5rem,4vw,2.5rem)}
.crl-search{width:min(100%,320px);margin-bottom:clamp(1.5rem,4vw,2.5rem)}
.crl{border-top:2px solid var(--ink)}
.crl-th,.crl-row{display:grid;grid-template-columns:2.4rem minmax(0,1fr) 9.5rem 8.5rem;align-items:center;gap:var(--s3) var(--s4)}
.crl-th{padding:.8em 0;border-bottom:1px solid var(--line);font-size:11.5px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}
.crl-r{text-align:right;justify-self:end}
.crl-row{padding:var(--s3) 0;border-bottom:1px solid var(--line);transition:background .2s}
.crl-row:nth-child(even){background:color-mix(in srgb,var(--ink) 3%,transparent)}
.crl-row:hover,.crl-row:focus-within{background:color-mix(in srgb,var(--accent) 8%,transparent)}
.crl-no{font-size:var(--t-meta);font-variant-numeric:tabular-nums;color:var(--muted);padding-left:.4rem}
.crl-item{display:flex;align-items:center;gap:var(--s3);min-width:0}
.crl-thumb{width:48px;height:48px;flex:none;border-radius:var(--r-img)}
.crl-txt{display:grid;gap:2px;min-width:0}
.crl-name{display:flex;flex-wrap:wrap;align-items:center;gap:.2em .6em;font-size:clamp(1rem,1.7vw,1.15rem)}
.crl-name .cz-badge{font-size:11px}
.crl-desc{font-size:.84rem;line-height:1.45;color:var(--muted);display:-webkit-box;-webkit-line-clamp:1;-webkit-box-orient:vertical;overflow:hidden}
.crl-more{font-size:13px;width:fit-content}
.crl-p{flex-direction:column;align-items:flex-end;gap:0}
.crl-p .cz-now{font-size:1.1rem}
.crl-p .cz-off{display:none}
.crl-ask{font-size:var(--t-meta);color:var(--muted)}
.crl-none{margin:0;padding:var(--s6) 0;color:var(--muted)}
@media (max-width:640px){
  .crl-th{display:none}
  .crl-row{grid-template-columns:1.8rem minmax(0,1fr) auto;grid-template-areas:"n i i" "n r a";row-gap:var(--s3)}
  .crl-no{grid-area:n;align-self:start;padding-top:.3rem}.crl-item{grid-area:i;align-items:flex-start}.crl-rate{grid-area:r;justify-self:start;text-align:left}.crl-act{grid-area:a}
  .crl-p{align-items:flex-start;flex-direction:row;gap:.6em}
  .crl-desc{-webkit-line-clamp:2}
  .crl-thumb{width:44px;height:44px}
}
`;
