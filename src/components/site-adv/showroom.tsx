"use client";
// "The Showroom" — a whole-page design for a showroom or dealer (owner, 28 Nov 2026: "ekdam perfect, classic — dekhte hi kahe wah",
// reference: a big Indian electric-scooter maker's own website). Written from scratch on what makes such a site feel premium — no code,
// words or pictures of any real brand:
//   • the product is the page: a large photograph under a two-to-four-word headline and ONE line of proof;
//   • very few words: every model is a big rounded card with its name, one line and a price, nothing more;
//   • trust as facts the owner gave (a dealership, a year, a count) — never adjectives, never a list of chips;
//   • a clear next step everywhere: a test ride / an enquiry on WhatsApp, a call, the way to the showroom;
//   • one quiet type face, a pale page, black pill buttons, much air.
// Everything is read from the card (SiteContent + the items); a part with nothing to show is left out.
//
// Slot names (lib/site-slots.ts; `data-slot`, lists numbered from 1): each home section's heading words use the PART of its
// `data-sec` — models → services, why → trust, reviews → proof, talk → cta, gallery / visit / faq as they are — except Quick actions,
// which shares data-sec "cta" with the closing band and so keeps its own key (`quick.title`, `quick.<n>.action`). Models are
// `item.<n>.*` with n the item's place in all the items (the same on every page), banner slides `hero.<n>.title / .sub / .photo` (plain `hero.*` with one slide).
import { HomeDrafts } from "@/components/site-adv/draft-host";
import { HomeParts } from "@/components/site-adv/home-parts";
import { useContext, useMemo, useState, type ReactNode } from "react";
import { BannerBox, useSlideAt } from "@/components/site-adv/hero-slides";
import { bannerOf, slideMs } from "@/lib/site-banner";
import type { Card } from "@/lib/types";
import { isWorkshop, sellsMotors } from "@/lib/motor-trade";
import { SHOWROOM_SECTIONS, type AdvItem, type AdvancedSpec, type ShowroomParts, type ShowroomSection } from "@/lib/site-advanced";
import type { SiteContent } from "@/components/site-adv/content";
import type { AdvCtxPlus, AdvPageEntry } from "@/components/site-adv/nav";
import { HeadCta, MenuLinks } from "@/components/site-adv/nav";
import type { AdvRoute } from "@/components/site-adv/pages";
import { BannerPic, FootLine, HeadsCtx, HeroBadge, HeroBtns, Photo, gallerySlot, pointsOf, useHeadWords } from "@/components/site-adv/shared";
import { itemButtonLabel } from "@/lib/site-catalog";
import { Icon } from "@/components/site-icons";
import { linkHref } from "@/components/link-icon";
import { BookTime } from "@/components/site-adv/book-time";
import { bannerSlides, cleanBannerPhoto } from "@/lib/site-quality";
import { SiteLegalLinks } from "@/components/site-legal-links";

/** The spec of the Showroom design (the fixed template "<group>-showroom"). */
export const isShowroom = (spec: AdvancedSpec): boolean => typeof spec.seed === "string" && /\|fix:[a-z]+-showroom\b/.test(spec.seed);

type Props = { card: Card; c: SiteContent; x: AdvCtxPlus; items: AdvItem[]; route: AdvRoute; open: (slug: string) => void; logo: ReactNode; lang: ReactNode; fallback: ReactNode;
  /** The owner's pick per part (editor → Section designs); a part left out wears its first, original look. */
  parts?: ShowroomParts };

/** "+919024088376" → "+91 90240 88376"; anything else as written. */
const phoneText = (v?: string) => {
  const d = (v ?? "").replace(/[^\d+]/g, "");
  const m = /^(?:\+?91)?([6-9]\d{4})(\d{5})$/.exec(d);
  return m ? `+91 ${m[1]} ${m[2]}` : (v ?? "");
};
const imgsOf = (it: AdvItem) => [...(it.item.images ?? []), ...(it.item.imageUrl ? [it.item.imageUrl] : [])].filter((u, i, a) => u && a.indexOf(u) === i);
/** "Range 120 km. Top speed 25 km/h. Comes in…" → "Range 120 km" — one line on a card, never a paragraph. */
const oneLine = (s?: string) => {
  const t = (s ?? "").replace(/\s+/g, " ").trim();
  if (!t) return "";
  const first = t.split(/(?<=[.!?।])\s|\s[·|•]\s/)[0].replace(/[.।]$/, "");
  return first.length <= 64 ? first : `${first.slice(0, 60).replace(/\s+\S*$/, "")}…`;
};

function useShowroom(p: Props) {
  const { card, c, x, items, open } = p;
  const go = (slug?: string) => (e: React.MouseEvent) => { if (!slug) return; e.preventDefault(); open(slug); };
  const cat = x.pages.byRole("catalogue");
  const products = items.filter((i) => i.kind === "product");
  const seen = new Set<string>();
  const models = (products.length ? products : items).filter((i) => !i.twin).filter((i) => {
    const k = (i.item.name ?? "").trim().toLowerCase(); if (!k || seen.has(k)) return false; seen.add(k); return true;
  });
  // A garage repairs vehicles, it does not sell them: no "test ride" when most of its list is work (28 Dec 2026).
  const names = models.map((i) => i.item.name ?? "");
  const garage = isWorkshop(names);
  const motors = sellsMotors(card.seo?.categoryKey ?? "", names);
  /** A shop, not a showroom: its photographs are "A look inside" (28 Dec 2026). */
  const shop = /^(kirana|medical|dairy|grocery|gift|optical|water|wellness|mlm|sales|cleanprod|pharma|travel|photography|event|tailor|printing|distributor|agri|manufacturer|wholesale|hardware)/.test(card.seo?.categoryKey ?? "") || garage;
  const call = x.phone ? linkHref(x.phone.type, x.phone.value) : "";
  const map = x.mapLink?.value?.trim() || c.visit?.mapUrl || "";
  const ask = (what?: string) => x.waHref(what
    ? (x.hi ? `नमस्ते ${c.name}, मुझे "${what}" के बारे में जानना है${motors ? " — टेस्ट राइड भी चाहिए" : ""}` : `Hi ${c.name}, I'd like to know about "${what}"${motors ? " and book a test ride" : ""}`)
    : undefined);
  const primary = motors ? x.ui("Book a test ride", "टेस्ट राइड बुक करें") : x.ui("Enquire now", "अभी पूछें");
  // An item's number for its slots (item.<n>.*): its place in all the items, from 1 — the same on every page and in every look.
  const no = (it: AdvItem) => items.indexOf(it) + 1;
  return { card, c, x, go, cat, models, motors, shop, call, map, ask, primary, no };
}
type S = ReturnType<typeof useShowroom>;

/** A section's heading: the owner's own small label / heading / line for that section (site.heads) first, else the design's. */
function SrHead({ part, center = false, ...d }: { part: string; kicker?: string; title: string; line?: string; center?: boolean }) {
  const h = useHeadWords(part, d);
  return (<>
    {h.kicker && <p className={`sr-kick${center ? " sr-c" : ""}`} data-slot={`${part}.kicker`}>{h.kicker}</p>}
    <h2 className={`sr-h2${center ? " sr-c" : ""}`} data-slot={`${part}.title`}>{h.title}</h2>
    {h.line && <p className={`sr-head-line${center ? " sr-c" : ""}`} data-slot={`${part}.lede`}>{h.line}</p>}
  </>);
}
/** A model's button words: the owner's own (the item's, else the website's, site.catalog), else the design's; words that name
 *  WhatsApp only on the WhatsApp button (not on a test-ride booking). */
const modelWords = (s: S, it: AdvItem, auto: string) => {
  const ok = (t: string) => !s.motors || !/whatsapp/i.test(t);
  const own = (it.item.ctaLabel ?? "").trim();
  const b = itemButtonLabel(s.card, own && ok(own) ? own : undefined, "");
  return b.own && ok(b.text) ? s.x.t(b.text) : auto;
};

/* ================= shell ================= */

function Header({ s, logo, lang }: { s: S; logo: ReactNode; lang: ReactNode }) {
  const { x, go } = s;
  const [openMenu, setOpen] = useState(false);
  const link = (e: AdvPageEntry, own?: string) => <a key={e.slug} href={e.href} onClick={(ev) => { setOpen(false); go(e.slug)(ev); }} data-on={x.pages.active === e.slug ? "" : undefined}>{own ? x.t(own) : e.owner ? x.t(e.label) : e.label}</a>;
  return (
    <header className="sr-hd">
      <div className="sr-hd-bar">
        <a className="sr-logo" href={x.hrefFor(x.pages.home)} onClick={go(x.pages.home)} data-slot="header.logo">{logo}</a>
        <nav className="sr-nav"><MenuLinks x={x} max={5} link={link} go={go} /></nav>
        <div className="sr-hd-r">
          <HeadCta x={x} go={go} base="whatsapp" cls="sr-pill sr-pill-dark sr-hd-cta" cls2="sr-pill sr-pill-light sr-hd-cta">
            {x.wa && <a className="sr-pill sr-pill-dark sr-hd-cta" data-slot="header.cta" href={s.ask()} target="_blank" rel="noreferrer" onClick={() => x.track("sr-enquire")}>{x.ui("Enquire now", "अभी पूछें")}</a>}</HeadCta>
          {s.map && <a className="sr-round sr-hide-sm" data-slot="visit.map" href={s.map} target="_blank" rel="noreferrer" aria-label={x.ui("Directions", "रास्ता")} onClick={() => x.track("sr-map")}><Icon name="pin" size={18} /></a>}
          <button type="button" className="sr-round" onClick={() => setOpen(!openMenu)} aria-expanded={openMenu} aria-label={x.ui("Menu", "मेनू")}><Icon name="menu" size={18} /></button>
        </div>
      </div>
      {openMenu && (
        <div className="sr-menu">
          <a href={x.hrefFor(x.pages.home)} onClick={(ev) => { setOpen(false); go(x.pages.home)(ev); }}>{x.ui("Home", "होम")}</a>
          <MenuLinks x={x} all link={link} go={go} />
          <div className="sr-menu-lang">{lang}</div>
        </div>
      )}
    </header>
  );
}

function Footer({ s }: { s: S }) {
  const { c, x, go, card } = s;
  return (
    <footer className="sr-ft">
      <div className="sr-wrap sr-ft-in">
        <div>
          <p className="sr-ft-name" data-slot="header.name">{x.t(c.name)}</p>
          {c.visit?.address && <p className="sr-ft-line" data-slot="visit.address">{x.t(c.visit.address)}</p>}
          <FootLine className="sr-ft-line" blurb="" />
          {x.phone && <p className="sr-ft-line"><a className="sr-ft-tel" href={s.call} data-slot="contact.phone" onClick={() => x.track("sr-ft-call")}>{phoneText(x.phone.value)}</a></p>}
        </div>
        <nav className="sr-ft-nav">{x.pages.list.map((e) => <a key={e.slug} href={e.href} onClick={go(e.slug)}>{e.role === "home" ? x.ui("Home", "होम") : e.owner ? x.t(e.label) : e.label}</a>)}</nav>
      </div>
      <div className="sr-wrap sr-ft-bottom">© {new Date().getFullYear()} {x.t(c.name)}{card.seo?.city ? ` · ${x.t(card.seo.city)}` : ""}</div>
      <SiteLegalLinks card={card} href={x.hrefFor} ui={x.ui} gst className="sr-wrap" />
    </footer>
  );
}

/* ================= home ================= */

function Hero({ s, look }: { s: S; look?: ShowroomParts["hero"] }) {
  const { c, x, card, cat, go } = s;
  const slides = useMemo(() => {
    // A banner photo that is a printed poster / flyer (site.photoKinds, round 3): its slide goes while a clean one is left; when all
    // are posters, one slide stays with a clean photo of the business (src/lib/site-quality.ts bannerSlides) — never the same photo
    // on every slide.
    const kinds = card.site?.photoKinds ?? {};
    const clean = cleanBannerPhoto(card, [c.hm.photo?.src, ...c.photos].filter((u) => !(u && kinds[u] === "poster")));
    const own = (card.site?.hero?.slides ?? []).map((sl, i) => ({ sl, no: i + 1 })).filter(({ sl }) => sl && (sl.imageUrl || sl.headline)).slice(0, 4)
      .map(({ sl, no }) => ({ img: sl.imageUrl || c.hm.photo?.src, title: (sl.headline ?? "").trim() || c.hm.headline, sub: (sl.sub ?? "").trim(), no, own: { title: !!(sl.headline ?? "").trim(), photo: !!sl.imageUrl } }));
    if (own.length) return bannerSlides(card, own, clean);
    return bannerSlides(card, [{ img: c.hm.photo?.src ?? c.photos[0], title: c.hm.headline, sub: "", no: 0, own: { title: false, photo: false } }], clean);
  }, [card, c]);
  const bn = bannerOf(card), every = slideMs(bn, 6000);
  const n = slides.length;
  const [at, setAt] = useSlideAt(n, every);
  const sl = slides[at] ?? slides[0];
  /** A banner slot: `hero.<n>.<field>` for what the owner's n-th banner says itself, else the main banner's `hero.<field>`. */
  const hs = (v: (typeof slides)[number], f: "title" | "sub" | "photo") => (v.no && (f === "sub" || v.own[f]) ? `hero.${v.no}.${f}` : `hero.${f}`);
  /** The part of an own banner's photo the owner chose to keep in view. */
  const keepOf = (v: (typeof slides)[number]) => { const o = card.site?.hero?.slides?.[v.no - 1]; return o?.focusOwn && o.imageUrl === v.img ? o.focus : undefined; };
  // ONE line of proof under the headline: the slide's own line, else the owner's strongest fact ("Authorised Chitraka dealer",
  // "Since 2012"), else the hero's line. Never a list.
  const fact = c.facts[0] ? `${x.t(c.facts[0].value)} ${x.t(c.facts[0].label)}` : "";
  const said = c.highlights.findIndex((h) => /dealer|authori[sz]ed|official|since|से/i.test(h));
  const proof = sl.sub ? { t: sl.sub, slot: hs(sl, "sub") } : said >= 0 ? { t: c.highlights[said], slot: `about.${said + 1}.point` } : fact ? { t: fact, slot: "trust.1.item" } : c.hm.sub ? { t: c.hm.sub, slot: "hero.sub" } : null;
  const pics = slides.map((x0, i) => <div key={i} className="sr-hero-slide" data-on={i === at ? "" : undefined} aria-hidden={i !== at}>{x0.img ? <BannerPic c={c} plain={x0.img !== c.hm.photo?.src} keep={keepOf(x0)} src={x0.img} alt="" slot={hs(x0, "photo")} eager={i === 0} priority={i === 0} sizes={look === "split" ? "(min-width:900px) 700px, 100vw" : look === "cover" ? "100vw" : "(min-width:1200px) 1160px, 100vw"} /> : null}</div>);
  const words = (<>
    <HeroBadge c={c} x={x} />
    {bn?.kicker && <p className="sr-kick" data-slot="hero.kicker">{x.t(bn.kicker)}</p>}
    <h1 key={`h${at}`} className="sr-h1" data-slot={hs(sl, "title")}>{x.t(sl.title)}</h1>
    {proof && <p className="sr-proof" data-slot={proof.slot}>{x.t(proof.t.replace(/^[^\p{L}\p{N}]+/u, ""))}</p>}
  </>);
  const btns = (
    <HeroBtns c={c} x={x} className="sr-hero-btns" cls={["sr-pill sr-pill-dark", "sr-pill sr-pill-light"]}
      one={s.motors ? (l) => <BookTime key="1" username={s.card.username} x={x} service={x.ui("Test ride", "टेस्ट राइड")} label={l ?? s.primary} className="sr-pill sr-pill-dark" icon={false} onOpen={() => x.track("sr-hero-primary")} />
        : x.wa ? (l) => <a key="1" className="sr-pill sr-pill-dark" data-slot="hero.cta" href={s.ask()} target="_blank" rel="noreferrer" onClick={() => x.track("sr-hero-primary")}>{l ?? s.primary}</a> : null}
      two={cat && s.models.length > 0 ? (l) => <a key="2" className="sr-pill sr-pill-light" data-slot="hero.cta2" href={cat.href} onClick={go(cat.slug)}>{l ?? (s.motors ? x.ui("Explore models", "मॉडल देखें") : x.ui("See all", "सब देखें"))}</a> : null} />
  );
  const dots = n > 1 ? <div className="sr-dots">{slides.map((_, i) => <button key={i} type="button" data-on={i === at ? "" : undefined} onClick={() => setAt(i)} aria-label={`${i + 1} / ${n}`} />)}</div> : null;
  // Words on a full-width photo, at its foot (the floating header floats over its top).
  if (look === "cover") return (
    <section data-sec="hero" className="sr-cover">
      <div className="sr-cover-pic">{pics}</div>
      <div className="sr-wrap sr-cover-txt">{words}{btns}</div>
      {dots}
    </section>
  );
  // Words on the left, the photo on the right (on a phone: the words, then the photo).
  if (look === "split") return (
    <section data-sec="hero" className="sr-split">
      <div className="sr-wrap sr-split-in">
        <div className="sr-split-txt">{words}{btns}</div>
        <div className="sr-split-pic">{pics}{dots}</div>
      </div>
    </section>
  );
  // No photo on any slide: no empty grey box — the buttons sit under the words.
  if (!slides.some((v) => v.img)) return (
    <section data-sec="hero" className="sr-hero sr-hero-bare">
      <div className="sr-wrap sr-hero-txt">{words}{btns}</div>
    </section>
  );
  return (
    <section data-sec="hero" className="sr-hero">
      <div className="sr-wrap sr-hero-txt">{words}</div>
      <div className="sr-wrap">
        <div className="sr-hero-pic">{pics}{btns}{dots}</div>
      </div>
    </section>
  );
}

function QuickActions({ s }: { s: S }) {
  const { x, cat, go } = s;
  const acts: { key: string; icon: Parameters<typeof Icon>[0]["name"]; label: string; href: string; ext?: boolean; onClick?: (e: React.MouseEvent) => void }[] = [];
  if (x.wa) acts.push({ key: "wa", icon: s.motors ? "calendar" : "whatsapp", label: s.motors ? x.ui("Test ride", "टेस्ट राइड") : x.ui("WhatsApp", "WhatsApp"), href: s.ask(), ext: true });
  if (s.call) acts.push({ key: "call", icon: "phone", label: x.ui("Call us", "कॉल करें"), href: s.call });
  if (s.map) acts.push({ key: "map", icon: "directions", label: s.motors ? x.ui("Visit showroom", "शोरूम आएँ") : x.ui("Directions", "रास्ता"), href: s.map, ext: true });
  if (cat && s.models.length) acts.push({ key: "cat", icon: "tag", label: x.ui("Prices", "प्राइस"), href: cat.href, onClick: go(cat.slug) });
  if (acts.length < 2) return null;
  return (
    <section data-sec="cta" className="sr-sec sr-qa-sec">
      <div className="sr-wrap">
        <SrHead center part="quick" title={x.ui("Quick actions", "जल्दी करें")} />
        <div className="sr-qa" data-n={acts.length}>
          {acts.map((a, i) => <a key={a.key} className="sr-qa-tile" data-slot={`quick.${i + 1}.action`} href={a.href} {...(a.ext ? { target: "_blank", rel: "noreferrer" } : {})} onClick={(e) => { x.track(`sr-qa-${a.key}`); a.onClick?.(e); }}><Icon name={a.icon} size={20} /><span>{a.label}</span></a>)}
        </div>
      </div>
    </section>
  );
}

function ModelCard({ s, it, big = false, shared }: { s: S; it: AdvItem; big?: boolean; shared: Set<string> }) {
  const { x, go } = s;
  const n = s.no(it);
  const im = imgsOf(it);
  // A line every model carries (the brand's slogan copied onto each) says nothing about this one: left out.
  const line0 = oneLine(it.item.desc);
  const line = shared.has(line0.toLowerCase()) ? "" : line0;
  const price = (it.item.price ?? "").trim();
  const mrp = (it.item.mrp ?? "").trim();
  return (
    <article className={`sr-model${big ? " sr-model-big" : ""}`}>
      {im[0] && (
        <a className="sr-model-pic" href={x.hrefFor(it.slug)} onClick={go(it.slug)} aria-label={x.t(it.item.name)}>
          <Photo src={im[0]} alt={x.t(it.item.name)} slot={`item.${n}.photo`} sizes={big ? "(min-width:1200px) 1160px, 100vw" : "(min-width:900px) 560px, 100vw"} />
        </a>
      )}
      <div className="sr-model-txt">
        <h3 data-slot={`item.${n}.name`}>{x.t(it.item.name)}</h3>
        {(() => {
          const sw = (it.item.variants ?? []).filter((v) => /^#[0-9a-f]{6}$/i.test(v.color ?? "")).slice(0, 6);
          return sw.length > 1 ? <p className="sr-sws" aria-label={x.ui(`${sw.length} colours`, `${sw.length} रंग`)}>{sw.map((v, i) => <span key={i} title={v.name} style={{ background: v.color }} />)}<small>{x.ui(`${sw.length} colours`, `${sw.length} रंग`)}</small></p> : null;
        })()}
        {line && <p className="sr-model-line" data-slot={`item.${n}.line`}>{x.t(line)}</p>}
        {price ? <p className="sr-model-price"><span>{x.ui("Price", "प्राइस")}</span> <b data-slot={`item.${n}.price`}>{price}</b>{mrp && mrp !== price ? <s>{mrp}</s> : null}</p>
          : mrp ? <p className="sr-model-price"><span>MRP</span> <b data-slot={`item.${n}.price`}>{mrp}</b></p> : null}
        <div className="sr-model-btns" data-slot="cta.action">
          {s.motors ? <BookTime username={s.card.username} x={x} service={`${x.ui("Test ride", "टेस्ट राइड")} — ${it.item.name}`} label={modelWords(s, it, x.ui("Test ride", "टेस्ट राइड"))} className="sr-pill sr-pill-dark" icon={false} onOpen={() => x.track("sr-model-wa")} />
            : x.wa && <a className="sr-pill sr-pill-dark" data-slot="contact.whatsapp" href={s.ask(it.item.name)} target="_blank" rel="noreferrer" onClick={() => x.track("sr-model-wa")}>{modelWords(s, it, x.ui("Enquire", "पूछें"))}</a>}
          <a className="sr-pill sr-pill-light" data-ui="" href={x.hrefFor(it.slug)} onClick={go(it.slug)}>{x.ui("Explore", "देखें")}</a>
        </div>
      </div>
    </article>
  );
}

function Models({ s, look }: { s: S; look?: ShowroomParts["models"] }) {
  const { x, c, cat, go, models } = s;
  if (!models.length) return null;
  const max = c.offerings?.home ?? (look === "grid" ? 9 : look === "rail" ? 12 : 7);
  const [first, ...rest] = models.slice(0, max);
  const lines = models.map((m) => oneLine(m.item.desc).toLowerCase()).filter(Boolean);
  const shared = new Set(lines.filter((l, i) => lines.indexOf(l) !== i));
  const title = s.motors ? x.ui(`The ${c.name} range`, `${c.name} के मॉडल`) : x.t(c.offerings?.title || x.ui("What we offer", "हमारे प्रोडक्ट"));
  // (a vehicle showroom's heading is its own, "The Chitraka range": the owner's words for it are kept apart from the list's title)
  const head = <SrHead part={s.motors ? "best" : "services"} title={title} />;
  const more = cat && models.length > max ? <p className="sr-c sr-more" data-ui=""><a className="sr-pill sr-pill-light" href={cat.href} onClick={go(cat.slug)}>{x.ui(`See all ${models.length}`, `सभी ${models.length} देखें`)}</a></p> : null;
  const all = [first, ...rest];
  // A sliding row: cards side by side, swiped on a phone, the arrows on a computer.
  if (look === "rail") {
    const slide = (dir: 1 | -1) => (e: React.MouseEvent<HTMLButtonElement>) => { const el = e.currentTarget.closest("section")?.querySelector<HTMLElement>(".sr-rail"); if (el) el.scrollBy({ left: dir * Math.min(el.clientWidth * 0.8, 720), behavior: "smooth" }); };
    return (
      <section data-sec="services" className="sr-sec" id="sr-models">
        <div className="sr-wrap sr-rail-head">
          <div>{head}</div>
          {all.length > 2 && <div className="sr-rail-arrows"><button type="button" className="sr-round sr-flip" onClick={slide(-1)} aria-label={x.ui("Previous", "पिछला")}><Icon name="arrow-right" size={18} /></button><button type="button" className="sr-round" onClick={slide(1)} aria-label={x.ui("Next", "अगला")}><Icon name="arrow-right" size={18} /></button></div>}
        </div>
        <div className="sr-rail">{all.map((it) => <ModelCard key={it.slug} s={s} it={it} shared={shared} />)}</div>
        <div className="sr-wrap">{more}</div>
      </section>
    );
  }
  return (
    <section data-sec="services" className="sr-sec" id="sr-models">
      <div className="sr-wrap">
        {head}
        {look === "grid" ? <div className="sr-models sr-models-3">{all.map((it) => <ModelCard key={it.slug} s={s} it={it} shared={shared} />)}</div> : (<>
          <ModelCard s={s} it={first} big shared={shared} />
          {rest.length > 0 && <div className="sr-models">{rest.map((it) => <ModelCard key={it.slug} s={s} it={it} shared={shared} />)}</div>}
        </>)}
        {more}
      </div>
    </section>
  );
}

/** The reasons, as facts: the owner's numbers first (big), then up to four concrete points (filler never; lib/site-points.ts). */
function Advantage({ s }: { s: S }) {
  const { c, x } = s;
  const facts = c.facts.slice(0, 4);
  const points = pointsOf(c, 4);
  if (facts.length + points.length < 2) return null;
  return (
    <section data-sec="trust" className="sr-sec sr-adv">
      <div className="sr-wrap">
        <SrHead part="trust" title={x.ui(`Why ${c.name}`, `${c.name} ही क्यों`)} />
        <div className="sr-adv-grid">
          {facts.map((f, i) => <div key={`f${i}`} className="sr-adv-tile" data-slot={`trust.${i + 1}.item`}><b>{x.t(f.value)}</b><span>{x.t(f.label)}</span></div>)}
          {points.map((p) => <div key={`p${p.n}`} className="sr-adv-tile sr-adv-pt"><Icon name="check" size={18} strokeWidth={2} /><span data-slot={`about.${p.n}.point`}>{x.t(p.t)}</span></div>)}
        </div>
      </div>
    </section>
  );
}

function Gallery({ s }: { s: S }) {
  const { c, x } = s;
  const shots = c.gallery.filter((g) => g.url);
  if (shots.length < 3) return null;
  const urls = shots.map((g) => g.url);
  return (
    <section data-sec="gallery" className="sr-sec">
      <div className="sr-wrap"><SrHead part="gallery" title={s.shop ? x.ui("A look inside", "अंदर की एक झलक") : x.ui("At the showroom", "शोरूम से")} /></div>
      <div className="sr-strip" role="list">
        {shots.slice(0, Math.min(9, x.galleryMax ?? 9)).map((g, i) => <button key={g.url} type="button" role="listitem" className="sr-strip-pic" onClick={() => x.zoom(urls, i, g.label)} aria-label={g.label || `${x.ui("Photo", "फ़ोटो")} ${i + 1}`}><Photo src={g.url} alt={g.label} slot={gallerySlot(c, g.url)} sizes="(min-width:900px) 380px, 80vw" /></button>)}
      </div>
    </section>
  );
}

function Reviews({ s }: { s: S }) {
  const { c, x } = s;
  const avgOff = useContext(HeadsCtx)?.proof?.avg === "off";
  const revs = c.reviews.items.filter((r) => !r.sample && (r.text ?? "").trim());
  if (revs.length < 2) return null;
  return (
    <section data-sec="proof" className="sr-sec">
      <div className="sr-wrap">
        <SrHead part="proof" title={c.reviews.total >= 3 && !avgOff ? x.ui(`${c.reviews.avg.toFixed(1)}★ from ${c.reviews.total} customers`, `${c.reviews.total} ग्राहकों से ${c.reviews.avg.toFixed(1)}★`) : x.ui("What customers say", "ग्राहक क्या कहते हैं")} />
        <div className="sr-revs">{revs.slice(0, 3).map((r, i) => <figure key={i} className="sr-rev"><blockquote data-slot={`review.${i + 1}.text`}>{x.t(r.text)}</blockquote><figcaption data-slot={`review.${i + 1}.name`}>{r.name}</figcaption></figure>)}</div>
      </div>
    </section>
  );
}

function Visit({ s }: { s: S }) {
  const { c, x } = s;
  const v = c.visit;
  if (!v && !s.call) return null;
  return (
    <section data-sec="visit" className="sr-sec">
      <div className="sr-wrap">
        <div className="sr-visit">
          <div>
            <SrHead part="visit" title={s.motors ? x.ui("Visit the showroom", "शोरूम आइए") : x.ui("Visit us", "हमसे मिलिए")} />
            {v?.address && <p className="sr-visit-line" data-slot="visit.address"><Icon name="pin" size={18} />{x.t(v.address)}</p>}
            {(v?.hours ?? []).slice(0, 4).map((h, i) => <p key={i} className="sr-visit-line sr-muted" data-slot={`visit.${i + 1}.hours`}><Icon name="clock" size={18} />{x.t(h.day)} · {x.t(h.time)}</p>)}
          </div>
          <div className="sr-visit-btns">
            {s.map && <a className="sr-pill sr-pill-dark" data-slot="visit.map" href={s.map} target="_blank" rel="noreferrer" onClick={() => x.track("sr-visit-map")}>{x.ui("Get directions", "रास्ता देखें")}</a>}
            {s.call && <a className="sr-pill sr-pill-light" data-slot="contact.phone" href={s.call} onClick={() => x.track("sr-visit-call")}>{x.ui("Call", "कॉल")} {phoneText(x.phone?.value)}</a>}
          </div>
        </div>
      </div>
    </section>
  );
}

function Faq({ s }: { s: S }) {
  const { c, x } = s;
  if (c.faq.length < 2) return null;
  return (
    <section data-sec="faq" className="sr-sec">
      <div className="sr-wrap sr-narrow">
        <SrHead center part="faq" title={x.ui("Frequently asked questions", "अक्सर पूछे जाने वाले सवाल")} />
        <div className="sr-faq">{c.faq.slice(0, 6).map((f, i) => <details key={i}><summary data-slot={`faq.${i + 1}.q`}>{x.t(f.q)}</summary><p data-slot={`faq.${i + 1}.a`}>{x.t(f.a)}</p></details>)}</div>
      </div>
    </section>
  );
}

function Talk({ s }: { s: S }) {
  const { c, x } = s;
  const h = useHeadWords("cta", { title: s.motors ? x.ui("Ready for a ride?", "राइड के लिए तैयार?") : x.ui("Let's talk", "बात करें"), line: x.ui(`${c.name} answers on WhatsApp and phone.`, `${c.name} WhatsApp और फ़ोन पर जवाब देते हैं।`) });
  if (!x.wa && !s.call) return null;
  return (
    <section data-sec="cta" className="sr-sec">
      <div className="sr-wrap">
        <div className="sr-talk">
          {h.kicker && <p className="sr-talk-k" data-slot="cta.kicker">{h.kicker}</p>}
          <h2 data-slot="cta.title">{h.title}</h2>
          <p data-slot="cta.lede">{h.line}</p>
          <div className="sr-talk-btns" data-slot="cta.action">
            {s.motors ? <BookTime username={s.card.username} x={x} service={x.ui("Test ride", "टेस्ट राइड")} label={s.primary} className="sr-pill sr-pill-white" onOpen={() => x.track("sr-talk-wa")} />
              : x.wa && <a className="sr-pill sr-pill-white" data-slot="cta.action" href={s.ask()} target="_blank" rel="noreferrer" onClick={() => x.track("sr-talk-wa")}><Icon name="whatsapp" size={18} />{s.primary}</a>}
            {s.motors && x.wa && <a className="sr-pill sr-pill-ghost" data-slot="contact.whatsapp" href={s.ask()} target="_blank" rel="noreferrer" onClick={() => x.track("sr-talk-wa2")}><Icon name="whatsapp" size={18} />WhatsApp</a>}
            {s.call && <a className="sr-pill sr-pill-ghost" data-slot="contact.phone" href={s.call} onClick={() => x.track("sr-talk-call")}><Icon name="phone" size={18} />{x.ui("Call now", "अभी कॉल करें")}</a>}
          </div>
        </div>
      </div>
    </section>
  );
}

/** The home page: the banner, then the sections in the owner's order without the hidden ones (editor → Sections). */
function Home({ s, parts }: { s: S; parts: ShowroomParts }) {
  const draw: Partial<Record<ShowroomSection, ReactNode>> = {
    quick: <QuickActions s={s} />, models: <Models s={s} look={parts.models} />, why: <Advantage s={s} />, gallery: <Gallery s={s} />,
    reviews: <Reviews s={s} />, visit: <Visit s={s} />, faq: <Faq s={s} />, talk: <Talk s={s} />,
  };
  return (<><BannerBox x={s.x}><Hero s={s} look={parts.hero} /></BannerBox><HomeParts list={SHOWROOM_SECTIONS} parts={parts} draw={draw} inner="sr-inner" /></>);
}

export function Showroom(props: Props) {
  const s = useShowroom(props);
  const { route, fallback } = props;
  const parts = props.parts ?? {};
  const body: ReactNode = route.kind === "home" ? <Home s={s} parts={parts} /> : fallback;
  return (
    <div className="sr" data-hd={parts.header ?? "float"} data-hero={parts.hero ?? "stage"}>
      <Header s={s} logo={props.logo} lang={props.lang} />
      <main id="adv-main" tabIndex={-1} key={route.kind === "item" ? route.item.slug : route.kind === "page" ? route.entry.slug : "home"} className={route.kind === "home" ? "" : "sr-inner"}>{body}<HomeDrafts /></main>
      <Footer s={s} />
      {s.x.wa && <a className="sr-wa-float" href={s.ask()} target="_blank" rel="noreferrer" aria-label="WhatsApp" onClick={() => s.x.track("sr-float")}><Icon name="whatsapp" size={26} /></a>}
    </div>
  );
}

export const SHOWROOM_CSS = `
.sr{--bg:#f2f2f0;--card:#fff;--ink:#161616;--mu:#6b6b6b;--ln:#e3e3e0;--r:22px;background:var(--bg);color:var(--ink);font-family:var(--font-text);font-size:16px;line-height:1.5;overflow-x:clip}
:where(.sr) a{color:inherit;text-decoration:none}
:where(.sr) button{font:inherit;background:none;border:0;cursor:pointer;color:inherit}
.sr-wrap{max-width:1200px;margin:0 auto;padding:0 20px}
.sr-narrow{max-width:820px}
.sr-c{text-align:center}
.sr-muted{color:var(--mu)}
.sr-hd{position:sticky;top:0;z-index:40;padding:12px 12px 0}
.sr-hd-bar{max-width:1200px;margin:0 auto;display:flex;align-items:center;gap:16px;height:60px;padding:0 10px 0 20px;background:rgba(255,255,255,.92);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);border-radius:calc(16px*var(--rk,1));box-shadow:0 1px 2px rgba(0,0,0,.05),0 8px 24px rgba(0,0,0,.06)}
.sr-logo{display:flex;align-items:center;min-width:0}
.sr-logo img{max-height:36px;width:auto}
.sr-logo .hero-wordmark b{font:600 18px/1.1 var(--font-display);letter-spacing:.02em}
.sr-nav{display:flex;gap:26px;margin-left:auto;font-size:14px;color:var(--mu)}
.sr-nav a[data-on],.sr-nav a:hover{color:var(--ink)}
.sr-hd-r{display:flex;align-items:center;gap:8px;margin-left:auto}
.sr-nav+.sr-hd-r{margin-left:20px}
.sr-round{width:44px;height:44px;border-radius:999px;display:grid;place-items:center;border:1px solid var(--ln);background:#fff}
.sr-menu{max-width:1200px;margin:8px auto 0;background:#fff;border-radius:calc(16px*var(--rk,1));box-shadow:0 12px 32px rgba(0,0,0,.1);padding:10px 20px 16px;display:flex;flex-direction:column}
.sr-menu a{padding:12px 0;border-bottom:1px solid var(--ln);font-size:16px}
.sr-menu-lang{padding-top:12px}
.sr-pill{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:46px;padding:0 24px;border-radius:var(--rb,999px);font-size:15px;font-weight:500;white-space:nowrap;transition:transform .15s,background .15s}
.sr-pill:active{transform:scale(.98)}
.sr-pill-dark{background:var(--acc,var(--ink));color:#fff}.sr-pill-dark:hover{background:var(--acc-d,#333)}
.sr-pill-light{background:#fff;color:var(--ink);border:1px solid var(--ln)}.sr-pill-light:hover{border-color:#bbb}
.sr-pill-white{background:#fff;color:var(--ink)}
.sr-pill-ghost{border:1px solid rgba(255,255,255,.45);color:#fff}
.sr-hd-cta{min-height:44px;padding:0 18px;font-size:15px}
.sr-hero{padding:40px 0 8px}
.sr-hero-txt{text-align:center}
.sr-h1{font:500 clamp(34px,6vw,64px)/1.05 var(--font-display);letter-spacing:-.02em;margin:0;animation:srUp .5s ease both}
.sr-proof{margin:12px auto 0;font-size:clamp(16px,2vw,19px);color:#3c3c3c;max-width:640px}
.sr-hero-pic{position:relative;margin-top:28px;border-radius:var(--r);overflow:hidden;aspect-ratio:16/7;background:#e6e6e3}
.sr-hero-slide{position:absolute;inset:0;opacity:0;transition:opacity .7s}
.sr-hero-slide[data-on]{opacity:1}
.sr-hero-slide .adv-photo{width:100%;height:100%;object-fit:cover}
.sr-hero-btns{position:absolute;left:0;right:0;bottom:28px;display:flex;justify-content:center;gap:10px;flex-wrap:wrap;padding:0 16px}
.sr-hero-pic:after{content:"";position:absolute;inset:auto 0 0;height:40%;background:linear-gradient(transparent,rgba(0,0,0,.28));pointer-events:none}
.sr-hero-btns{z-index:2}
.sr-dots{position:absolute;z-index:2;left:0;right:0;bottom:2px;display:flex;justify-content:center;gap:6px}
.sr-dots{gap:2px}
.sr-dots button{position:relative;width:26px;height:24px}
.sr-dots button::after{content:"";position:absolute;left:2px;right:2px;top:50%;height:3px;margin-top:-1px;border-radius:2px;background:rgba(255,255,255,.55)}
.sr-dots button[data-on]::after{background:#fff}
.sr-sec{padding:56px 0 0}
.sr-h2{font:500 clamp(26px,3.4vw,36px)/1.15 var(--font-display);letter-spacing:-.015em;margin:0 0 24px}
.sr-kick{margin:0 0 8px;font-size:15px;font-weight:600;color:var(--mu)}
.sr-head-line{margin:-12px 0 24px;max-width:60ch;font-size:17px;color:var(--mu)}
.sr-head-line.sr-c{margin-left:auto;margin-right:auto}
.sr-visit .sr-head-line{margin:-6px 0 14px}
.sr-hero-bare .sr-hero-btns{position:static;margin-top:24px;padding:0}
.sr-qa{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}
.sr-qa[data-n="2"]{grid-template-columns:repeat(2,1fr)}.sr-qa[data-n="3"]{grid-template-columns:repeat(3,1fr)}
.sr-qa-tile{display:flex;align-items:center;justify-content:center;gap:10px;height:64px;background:#fff;border:1px solid var(--ln);border-radius:calc(16px*var(--rk,1));font-size:15px;transition:border-color .15s}
.sr-qa-tile:hover{border-color:#aaa}
.sr-model{position:relative;background:var(--card);border-radius:var(--r);overflow:hidden;display:flex;flex-direction:column}
.sr-model-pic{position:relative;display:block;aspect-ratio:4/3;background:#e9e9e6}
.sr-model-big .sr-model-pic{aspect-ratio:16/8;background:#fff}
.sr-model-big .sr-model-pic .adv-photo{object-fit:contain;padding:12px 0;background:transparent}
.sr-model-pic .adv-photo{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.sr-model-txt{padding:22px 24px 24px}
.sr-model-big{margin-bottom:16px}
.sr-model-big .sr-model-txt{display:grid;grid-template-columns:1fr auto;align-items:end;gap:6px 24px}
.sr-model-big .sr-model-btns{grid-row:1/4;grid-column:2}
.sr-model h3{font:500 24px/1.2 var(--font-display);margin:0}
.sr-model-big h3{font-size:clamp(26px,3vw,34px)}
.sr-sws{display:flex;align-items:center;gap:6px;margin:8px 0 0}
.sr-sws span{width:14px;height:14px;border-radius:999px;box-shadow:inset 0 0 0 1px rgba(0,0,0,.2)}
.sr-sws small{margin-left:4px;font-size:14px;color:var(--mu)}
.sr-model-line{margin:6px 0 0;color:var(--mu);font-size:15px}
.sr-model-price{margin:10px 0 0;font-size:15px;color:var(--mu)}
.sr-model-price b{color:var(--acc,var(--ink));font-size:20px;font-weight:600;margin-left:4px}
.sr-model-price s{margin-left:8px;font-size:14px}
.sr-model-btns{display:flex;gap:8px;margin-top:16px;flex-wrap:wrap}
.sr-model-big .sr-model-btns{margin-top:0;align-self:center}
.sr-models{display:grid;grid-template-columns:repeat(2,1fr);gap:16px}
.sr-more{margin-top:24px}
.sr-adv-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}
.sr-adv-tile{background:#fff;border-radius:calc(18px*var(--rk,1));padding:24px;display:flex;flex-direction:column;gap:6px;min-height:132px;justify-content:flex-end}
.sr-adv-tile b{font:500 clamp(28px,3vw,38px)/1 var(--font-display);letter-spacing:-.02em}
.sr-adv-tile span{color:var(--mu);font-size:15px}
.sr-adv-pt{justify-content:space-between}
.sr-adv-pt span{color:var(--ink);font-size:17px;line-height:1.3}
.sr-strip{display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;padding:0 max(20px,calc((100vw - 1160px)/2)) 4px;scrollbar-width:none}
.sr-strip::-webkit-scrollbar{display:none}
.sr-strip-pic{flex:0 0 min(380px,80vw);aspect-ratio:4/3;border-radius:calc(18px*var(--rk,1));overflow:hidden;position:relative;scroll-snap-align:start;background:#e6e6e3}
.sr-strip-pic .adv-photo{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.sr-revs{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
.sr-rev{background:#fff;border-radius:calc(18px*var(--rk,1));padding:24px;margin:0;display:flex;flex-direction:column;justify-content:space-between;gap:16px}
.sr-rev blockquote{margin:0;font-size:17px;line-height:1.45}
.sr-rev figcaption{color:var(--mu);font-size:14px}
.sr-visit{background:#fff;border-radius:var(--r);padding:32px;display:grid;grid-template-columns:1fr auto;gap:24px;align-items:end}
.sr-visit .sr-h2{margin-bottom:14px}
.sr-visit-line{display:flex;gap:10px;align-items:flex-start;margin:6px 0 0;font-size:16px}
.sr-visit-line svg{flex:none;margin-top:3px}
.sr-visit-btns{display:flex;gap:8px;flex-wrap:wrap}
.sr-faq details{background:#fff;border-radius:calc(16px*var(--rk,1));margin-bottom:8px;padding:0 22px}
.sr-faq summary{list-style:none;cursor:pointer;padding:20px 0;font-size:17px;display:flex;justify-content:space-between;gap:16px}
.sr-faq summary::-webkit-details-marker{display:none}
.sr-faq summary:after{content:"+";font-size:22px;line-height:1;color:var(--mu)}
.sr-faq details[open] summary:after{content:"–"}
.sr-faq details p{margin:0 0 20px;color:var(--mu)}
.sr-talk{background:var(--band,var(--ink));color:#fff;border-radius:var(--r);padding:56px 24px;text-align:center}
.sr-talk h2{font:500 clamp(28px,4vw,44px)/1.1 var(--font-display);margin:0;letter-spacing:-.02em}
.sr-talk p{margin:12px 0 0;color:rgba(255,255,255,.7)}
.sr-talk .sr-talk-k{margin:0 0 10px;font-size:15px;font-weight:600;color:rgba(255,255,255,.85)}
.sr-talk-btns{display:flex;justify-content:center;gap:10px;margin-top:28px;flex-wrap:wrap}
.sr-ft{margin-top:64px;padding:36px 0 24px;border-top:1px solid var(--ln)}
@media(max-width:899px){.sr-ft{padding-bottom:84px}}
.sr-ft-in{display:flex;justify-content:space-between;gap:32px;flex-wrap:wrap}
.sr-ft-name{font:500 20px var(--font-display);margin:0 0 6px}
.sr-ft-line{margin:2px 0;color:var(--mu);font-size:15px;max-width:420px}
.sr-ft-tel{display:inline-flex;align-items:center;min-height:44px;font-weight:600;color:var(--ink)}
.sr-ft-nav{display:flex;flex-wrap:wrap;gap:0 18px;font-size:15px;color:var(--mu);align-content:flex-start}
.sr-ft-nav a{display:flex;align-items:center;min-height:44px}
@media(max-width:599px){.sr-ft-in{display:grid}.sr-ft-nav{display:grid;grid-template-columns:1fr 1fr}}
.sr-ft-bottom{margin-top:28px;font-size:14px;color:var(--mu)}
.sr-wa-float{position:fixed;right:18px;bottom:18px;z-index:45;width:56px;height:56px;border-radius:999px;display:grid;place-items:center;background:#25d366;color:#fff;box-shadow:0 8px 24px rgba(0,0,0,.18)}
.sr-inner{padding-top:16px}
/* An inner page: the footer and the gaps wear the page's own tint, and air under the small line over a heading. */
.sr:has(>.sr-inner){background:transparent}
.sr-inner .kicker+h2{margin-top:10px}
/* ---- header looks (data-hd): float = the bar floating over the page (above); bar = full width, flat; center = logo in the middle, the pages under it ---- */
.sr[data-hd=bar] .sr-hd,.sr[data-hd=center] .sr-hd{padding:0;background:rgba(255,255,255,.95);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);border-bottom:1px solid var(--ln)}
.sr[data-hd=bar] .sr-hd-bar,.sr[data-hd=center] .sr-hd-bar{background:none;box-shadow:none;border-radius:0;backdrop-filter:none;-webkit-backdrop-filter:none;height:68px;padding:0 20px}
.sr[data-hd=bar] .sr-menu,.sr[data-hd=center] .sr-menu{margin:0 auto 12px}
.sr[data-hd=center] .sr-hd-bar{display:grid;grid-template-columns:1fr auto 1fr;grid-template-areas:". logo r" "nav nav nav";height:auto;padding:14px 20px 0;row-gap:2px}
.sr[data-hd=center] .sr-logo{grid-area:logo;justify-content:center}
.sr[data-hd=center] .sr-logo img{max-height:44px}
.sr[data-hd=center] .sr-logo .hero-wordmark b{font-size:22px}
.sr[data-hd=center] .sr-hd-r,.sr[data-hd=center] .sr-nav+.sr-hd-r{grid-area:r;justify-self:end;margin-left:0}
.sr[data-hd=center] .sr-nav{grid-area:nav;justify-content:center;margin:0;padding:12px 0 14px;gap:34px}
/* ---- banner: words on a full photo ---- */
.sr-cover{position:relative;min-height:clamp(480px,82vh,800px);display:flex;align-items:flex-end;color:#fff;overflow:hidden;background:#2a2a2a}
.sr[data-hd=float] .sr-cover{margin-top:-72px}
.sr-cover-pic{position:absolute;inset:0}
.sr-cover:after{content:"";position:absolute;inset:0;z-index:1;background:linear-gradient(180deg,rgba(0,0,0,.18) 0%,rgba(0,0,0,0) 30%,rgba(0,0,0,.66) 100%);pointer-events:none}
.sr-cover-txt{position:relative;z-index:2;width:100%;padding-bottom:72px}
.sr-cover .sr-h1{color:#fff;max-width:780px}
.sr-cover .sr-proof{color:rgba(255,255,255,.9);margin:14px 0 0}
.sr-cover .sr-hero-btns,.sr-split .sr-hero-btns{position:static;justify-content:flex-start;padding:0;margin-top:28px}
.sr-cover .sr-dots{bottom:28px}
.sr-cover:before{content:"";position:absolute;inset:0;z-index:1;background:linear-gradient(90deg,rgba(0,0,0,.5) 0%,rgba(0,0,0,0) 62%);pointer-events:none}
.sr-cover .sr-pill-dark{background:#fff;color:var(--ink)}.sr-cover .sr-pill-dark:hover{background:#ececec}
.sr-cover .sr-pill-light{background:transparent;color:#fff;border-color:rgba(255,255,255,.6)}.sr-cover .sr-pill-light:hover{border-color:#fff}
/* ---- banner: words left, photo right ---- */
.sr-split{padding:44px 0 8px}
.sr-split-in{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:48px;align-items:center}
.sr-split .sr-h1{font-size:clamp(34px,4.6vw,62px)}
.sr-split .sr-proof{margin:16px 0 0}
.sr-split-pic{position:relative;aspect-ratio:4/3;border-radius:var(--r);overflow:hidden;background:#e6e6e3}
/* ---- models: an equal grid of three / a sliding row ---- */
.sr-models-3{grid-template-columns:repeat(3,1fr)}
.sr-models-3 .sr-model-txt{padding:20px}
.sr-models-3 .sr-model h3{font-size:21px}
/* The space under the headings: see care.tsx, 27 Dec 2026 (the shared base was stronger than a single class). */
.site .sr .sr-h2{margin-bottom:24px}.site .sr .sr-visit .sr-h2{margin-bottom:14px}
.sr-rail-head{display:flex;align-items:flex-end;justify-content:space-between;gap:16px}
.sr-rail-arrows{display:flex;gap:8px;margin-bottom:24px}
.sr-flip svg{transform:scaleX(-1)}
.sr-rail{display:flex;gap:16px;overflow-x:auto;scroll-snap-type:x mandatory;padding:0 max(20px,calc((100vw - 1160px)/2)) 6px;scrollbar-width:none;scroll-padding:0 max(20px,calc((100vw - 1160px)/2))}
.sr-rail::-webkit-scrollbar{display:none}
.sr-rail>.sr-model{flex:0 0 min(360px,82vw);scroll-snap-align:start}
/* The card chat's "Ask" button (card-chat.tsx: fixed, bottom 24px; 76px on a phone) sits in the same corner: the WhatsApp button goes above it. */
.site:has(> .shadow-float) .sr-wa-float{bottom:84px;right:24px}
@media (max-width:767px){.site:has(> .shadow-float) .sr-wa-float{bottom:136px;right:16px}}
@keyframes srUp{from{transform:translateY(8px)}to{transform:none}}
@media (prefers-reduced-motion:reduce){.sr-h1{animation:none}.sr-hero-slide{transition:none}}
@media (max-width:900px){
  .sr-nav{display:none}
  .sr-nav+.sr-hd-r{margin-left:auto}
  .sr-hide-sm{display:none}
  .sr-hero{padding-top:28px}
  .sr-hero-pic{display:grid;aspect-ratio:auto;margin-top:20px;overflow:visible;background:none}
  .sr-hero-slide{position:relative;inset:auto;grid-area:1/1;aspect-ratio:16/10;border-radius:var(--r);overflow:hidden;background:#e6e6e3}
  .sr-hero-pic:after{display:none}
  .sr-hero-btns{position:static;grid-area:2/1;flex-direction:column;align-items:stretch;padding:0;margin-top:14px}
  .sr-hero .sr-dots{position:relative;grid-area:1/1;align-self:end;bottom:auto;padding-bottom:2px}
  .sr-qa,.sr-qa[data-n="2"],.sr-qa[data-n="3"]{grid-template-columns:repeat(auto-fit,minmax(72px,1fr));gap:8px}
  .sr-qa-tile{flex-direction:column;gap:6px;min-height:76px;height:auto;font-size:14px;border-radius:calc(14px*var(--rk,1));text-align:center;padding:8px 4px}
  .sr-models,.sr-revs{grid-template-columns:1fr}
  .sr-adv-grid{grid-template-columns:repeat(2,1fr)}
  .sr-adv-grid>:last-child:nth-child(odd){grid-column:1/-1}
  .sr-model-big .sr-model-pic{aspect-ratio:4/3}
  .sr-model-big .sr-model-txt{display:block}
  .sr-model-big .sr-model-btns{margin-top:16px}
  .sr-visit{grid-template-columns:1fr;padding:24px}
  .sr-sec{padding-top:44px}
  .sr-hd-cta{display:none}
  .sr[data-hd=center] .sr-hd-bar{grid-template-areas:". logo r";height:64px;padding:0 12px 0 16px;align-items:center}
  .sr[data-hd=bar] .sr-hd-bar{height:64px;padding:0 12px 0 16px}
  .sr-cover{min-height:min(78svh,640px)}
  .sr[data-hd=float] .sr-cover{margin-top:-72px}
  .sr-cover-txt{padding-bottom:56px}
  .sr-cover .sr-hero-slide{border-radius:0}
  .sr-cover .sr-hero-btns,.sr-split .sr-hero-btns{flex-direction:column;align-items:stretch}
  .sr-split{padding-top:28px}
  .sr-split-in{grid-template-columns:1fr;gap:22px}
  .sr-models-3{grid-template-columns:1fr}
  .sr-rail-arrows{display:none}
}
@media (min-width:601px) and (max-width:900px){.sr-models-3{grid-template-columns:repeat(2,1fr)}}
`;
