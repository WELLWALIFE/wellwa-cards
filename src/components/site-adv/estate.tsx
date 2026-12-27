"use client";
// "The Address" — a whole-page design for property and stay: real estate agents, builders, construction, hotels, lodges, resorts,
// homestays (roadmap Phase 6). Written from what makes such a page work on a phone, no code, words or pictures of any real brand:
//   • the place first: one wide photograph in a quiet frame, the name of the place set large in a light serif;
//   • a search-like strip under it that says what is on offer, where, and the next step — never a search box that does nothing;
//   • the listings / rooms as large architectural cards: photograph, name, the price, and the size or the occupancy ONLY as the owner
//     wrote them (the item's own detail rows); "per night" or "per month" only when it is in the owner's price;
//   • the next step everywhere: a site visit (BookTime) for property, availability on WhatsApp for a stay, a call, the way there;
//   • the location (directions, the areas the owner works in, the hours), the amenities only as the owner wrote them, the gallery as
//     a strip of photographs, the owner's own word, reviews and questions;
//   • stone and sand neutrals, thin lines, much air; a deep green accent for property, a deep navy one for a stay.
// Everything comes from the card (SiteContent + the items): a part with nothing to show is left out; no price, area, RERA number,
// star rating or amenity is ever made up.
//
// Slot names (lib/site-slots.ts; `data-slot`, lists numbered from 1): sections carry the PART of their `data-sec` — listings →
// services, amenities → trust, gallery, about, steps → process, location → visit, reviews → proof, faq, talk → cta. The search-like
// strip shares the part "cta" with the closing band and so keeps its own key (`find.*`). Listings are `item.<n>.*` with n the item's
// place among all the items (the same on every page); an item's detail rows `item.<n>.<k>.spec`, its points `item.<n>.<k>.feature`.
import { HomeDrafts } from "@/components/site-adv/draft-host";
import { HomeParts } from "@/components/site-adv/home-parts";
import { Fragment, type ReactNode, useContext, useState } from "react";
import { WholeHero } from "@/components/site-adv/hero-slides";
import type { Card } from "@/lib/types";
import { partAttr } from "@/lib/design-parts";
import { ESTATE_SECTIONS, type AdvItem, type AdvancedSpec, type ShowroomParts, type ShowroomSection } from "@/lib/site-advanced";
import type { SiteContent } from "@/components/site-adv/content";
import type { AdvCtxPlus, AdvPageEntry } from "@/components/site-adv/nav";
import { HeadCta, MenuLinks } from "@/components/site-adv/nav";
import type { AdvRoute } from "@/components/site-adv/pages";
import { BannerPic, FootLine, HeadsCtx, HeroBadge, HeroBtns, HeroH, Photo, gallerySlot, pointsOf, useHeadWords } from "@/components/site-adv/shared";
import { filledKey } from "@/lib/home-parts";
import { INDIC } from "@/components/site-adv/theme";
import { itemButtonLabel } from "@/lib/site-catalog";
import { Icon } from "@/components/site-icons";
import { linkHref } from "@/components/link-icon";
import { cleanPoints } from "@/lib/site-points";
import { cleanBannerPhoto } from "@/lib/site-quality";
import { BookTime } from "@/components/site-adv/book-time";
import { SiteLegalLinks } from "@/components/site-legal-links";
import { PropertySection, propertyTakesOver } from "@/components/site-adv/mod-property";
import { rupeeCommas } from "@/lib/cart";

/** The spec of the Address design (the fixed template "<group>-estate": property-estate, stay-estate). */
export const isEstate = (spec: AdvancedSpec): boolean => typeof spec.seed === "string" && /\|fix:[a-z]+-estate\b/.test(spec.seed);

type Props = { card: Card; c: SiteContent; x: AdvCtxPlus; items: AdvItem[]; route: AdvRoute; open: (slug: string) => void; logo: ReactNode; lang: ReactNode; fallback: ReactNode;
  /** The owner's order of the home sections and the hidden ones (editor → Sections; site-advanced.ts ESTATE_SECTIONS). */
  parts?: ShowroomParts };

/** A stay (rooms by the night) rather than property (a site visit). */
const STAY = /^(hotel|resort|lodge|homestay|guest|hostel|dharamshala|stay)/;
/** Work made to order (a builder, an interior designer), not property on a list: such a website, complete from its trade's template,
 *  speaks of the work and of coming to see the customer's place, never of listings and keys. */
const MAKES = /^(builder|interior)$/;
/** "+919024088376" → "+91 90240 88376"; anything else as written. */
const phoneText = (v?: string) => {
  const d = (v ?? "").replace(/[^\d+]/g, "");
  const m = /^(?:\+?91)?([6-9]\d{4})(\d{5})$/.exec(d);
  return m ? `+91 ${m[1]} ${m[2]}` : (v ?? "");
};
const imgsOf = (it: AdvItem) => [...(it.item.images ?? []), ...(it.item.imageUrl ? [it.item.imageUrl] : [])].filter((u, i, a) => u && a.indexOf(u) === i);
/** One line, never a paragraph. */
const oneLine = (s?: string, max = 90) => {
  const t = (s ?? "").replace(/\s+/g, " ").trim();
  if (!t) return "";
  const first = t.split(/(?<=[.!?।])\s|\s[·|•]\s/)[0].replace(/[.।]$/, "");
  return first.length <= max ? first : `${first.slice(0, max - 4).replace(/\s+\S*$/, "")}…`;
};
const two = (n: number) => String(n).padStart(2, "0");

function useEstate(p: Props) {
  const { card, c, x, items, open } = p;
  const go = (slug?: string) => (e: React.MouseEvent) => { if (!slug) return; e.preventDefault(); open(slug); };
  const cat = x.pages.byRole("catalogue");
  const stay = STAY.test(card.seo?.categoryKey ?? "");
  const makes = MAKES.test(card.seo?.categoryKey ?? "") && !!filledKey(card);
  const products = items.filter((i) => i.kind === "product");
  const seen = new Set<string>();
  const listings = (products.length ? products : items).filter((i) => !i.twin && !i.item.sample).filter((i) => {
    const k = (i.item.name ?? "").trim().toLowerCase(); if (!k || seen.has(k)) return false; seen.add(k); return true;
  });
  const call = x.phone ? linkHref(x.phone.type, x.phone.value) : "";
  const map = x.mapLink?.value?.trim() || c.visit?.mapUrl || "";
  const ask = (what?: string) => x.waHref(stay
    ? (what ? (x.hi ? `नमस्ते ${c.name}, "${what}" के लिए कमरा खाली है क्या? तारीख़ें बताता/बताती हूँ` : `Hi ${c.name}, is "${what}" available? I'll share my dates`)
      : (x.hi ? `नमस्ते ${c.name}, मुझे कमरे की उपलब्धता जाननी है` : `Hi ${c.name}, I'd like to check room availability`))
    : makes ? (what ? (x.hi ? `नमस्ते ${c.name}, मुझे "${what}" के बारे में जानना है` : `Hi ${c.name}, I'd like to know about "${what}"`)
      : (x.hi ? `नमस्ते ${c.name}, मुझे अपने काम के बारे में बात करनी है` : `Hi ${c.name}, I'd like to talk about my project`))
    : (what ? (x.hi ? `नमस्ते ${c.name}, मुझे "${what}" देखनी है — साइट विज़िट कब हो सकती है?` : `Hi ${c.name}, I'm interested in "${what}" — when can I visit the site?`)
      : (x.hi ? `नमस्ते ${c.name}, मुझे प्रॉपर्टी के बारे में जानना है` : `Hi ${c.name}, I'd like to know about your properties`)));
  const primary = stay ? x.ui("Check availability", "कमरा उपलब्ध है?") : x.ui("Schedule a site visit", "साइट विज़िट तय करें");
  const no = (it: AdvItem) => items.indexOf(it) + 1;
  // Photos, each once on the home page: the banner, the listings shown, the owner's word, then the gallery.
  const kinds = card.site?.photoKinds ?? {};
  const hero = cleanBannerPhoto(card, [c.hm.photo?.src, ...c.photos].filter((u) => !(u && kinds[u] === "poster")));
  const shown = listings.slice(0, c.offerings?.home ?? 6);
  const used = new Set<string>(hero ? [hero] : []);
  const picOf = new Map<AdvItem, string>();
  for (const it of shown) { const u = imgsOf(it).find((v) => !used.has(v)); if (u) { picOf.set(it, u); used.add(u); } }
  const aboutPic = c.about?.image && !used.has(c.about.image) ? c.about.image : undefined;
  if (aboutPic) used.add(aboutPic);
  const shots = c.gallery.filter((g) => g.url && !used.has(g.url));
  // A listing's line, unless every listing carries the same sentence with only its own name swapped in: such a line says nothing.
  const bare = (it: AdvItem) => (it.item.desc ?? "").toLowerCase().split((it.item.name ?? "").toLowerCase()).join("").replace(/\s+/g, " ").trim();
  const bares = listings.map(bare).filter(Boolean);
  const pattern = new Set(bares.filter((b, i) => bares.indexOf(b) !== i));
  const lineOf = (it: AdvItem) => (pattern.has(bare(it)) ? "" : oneLine(it.item.desc));
  return { card, c, x, go, cat, stay, makes, listings, shown, call, map, ask, primary, no, hero, picOf, aboutPic, shots, lineOf };
}
type S = ReturnType<typeof useEstate>;

/** The next step: a site visit booked in the owner's calendar for property; availability on WhatsApp (else a call) for a stay. */
function Next({ s, label, what, cls, track, wa = false }: { s: S; label?: string; what?: string; cls: string; track: string; wa?: boolean }) {
  const { x } = s;
  if (!s.stay && !wa) return <BookTime username={s.card.username} x={x} service={what ? `${x.ui("Site visit", "साइट विज़िट")} — ${what}` : x.ui("Site visit", "साइट विज़िट")} label={label ?? s.primary} className={cls} onOpen={() => x.track(track)} />;
  if (x.wa) return <a className={cls} href={s.ask(what)} target="_blank" rel="noreferrer" onClick={() => x.track(track)}><Icon name="whatsapp" size={18} />{label ?? s.primary}</a>;
  if (s.call) return <a className={cls} href={s.call} onClick={() => x.track(track)}><Icon name="phone" size={18} />{label ?? s.primary}</a>;
  return null;
}

/** A section's small label and heading: the owner's own words for that section (site.heads) first, and their line under it. */
function EtHead({ part, ...d }: { part: string; kicker?: string; title: string; line?: string }) {
  const h = useHeadWords(part, d);
  return (<>
    {h.kicker && <p className="ets-eyebrow" data-slot={`${part}.kicker`}>{h.kicker}</p>}
    <h2 className="ets-h2" data-slot={`${part}.title`}>{h.title}</h2>
    {h.line && <p className="ets-head-line" data-slot={`${part}.lede`}>{h.line}</p>}
  </>);
}

/* ================= shell ================= */

function Header({ s, logo, lang }: { s: S; logo: ReactNode; lang: ReactNode }) {
  const { x, go } = s;
  const [openMenu, setOpen] = useState(false);
  const link = (e: AdvPageEntry, own?: string) => <a key={e.slug} href={e.href} onClick={(ev) => { setOpen(false); go(e.slug)(ev); }} data-on={x.pages.active === e.slug ? "" : undefined}>{own ? x.t(own) : e.owner ? x.t(e.label) : e.label}</a>;
  return (
    <header className="ets-hd">
      <div className="ets-wrap ets-hd-bar">
        <a className="ets-logo" href={x.hrefFor(x.pages.home)} onClick={go(x.pages.home)} data-slot="header.logo">{logo}</a>
        <nav className="ets-nav"><MenuLinks x={x} max={5} link={link} go={go} /></nav>
        <div className="ets-hd-r">
          <HeadCta x={x} go={go} base={x.wa ? "whatsapp" : "call"} cls="ets-btn ets-btn-acc ets-btn-sm" cls2="ets-btn ets-btn-line ets-btn-sm">
            {(x.wa || s.call) && <span className="ets-hd-cta" data-slot="header.cta"><Next s={s} wa label={s.stay ? x.ui("Availability", "उपलब्धता") : x.ui("Enquire", "पूछें")} cls="ets-btn ets-btn-line ets-btn-sm" track="ets-hd-cta" /></span>}</HeadCta>
          <button type="button" className="ets-round" onClick={() => setOpen(!openMenu)} aria-expanded={openMenu} aria-label={x.ui("Menu", "मेनू")}><Icon name="menu" size={18} /></button>
        </div>
      </div>
      {openMenu && (
        <div className="ets-menu">
          <a href={x.hrefFor(x.pages.home)} onClick={(ev) => { setOpen(false); go(x.pages.home)(ev); }}>{x.ui("Home", "होम")}</a>
          <MenuLinks x={x} all link={link} go={go} />
          <div className="ets-menu-lang">{lang}</div>
        </div>
      )}
    </header>
  );
}

function Footer({ s }: { s: S }) {
  const { c, x, go, card } = s;
  return (
    <footer className="ets-ft">
      <div className="ets-wrap ets-ft-in">
        <div>
          <p className="ets-ft-name" data-slot="header.name">{x.t(c.name)}</p>
          {c.visit?.address && <p className="ets-ft-line" data-slot="visit.address">{x.t(c.visit.address)}</p>}
          <FootLine className="ets-ft-line" blurb="" />
          {x.phone && <p className="ets-ft-line"><a className="ets-ft-tel" href={s.call} data-slot="contact.phone" onClick={() => x.track("ets-ft-call")}>{phoneText(x.phone.value)}</a></p>}
        </div>
        <nav className="ets-ft-nav">{x.pages.list.map((e) => <a key={e.slug} href={e.href} onClick={go(e.slug)}>{e.role === "home" ? x.ui("Home", "होम") : e.owner ? x.t(e.label) : e.label}</a>)}</nav>
      </div>
      <div className="ets-wrap ets-ft-bottom" data-ui="">© {new Date().getFullYear()} {x.t(c.name)}{card.seo?.city ? ` · ${x.t(card.seo.city)}` : ""}</div>
      <SiteLegalLinks card={card} href={x.hrefFor} ui={x.ui} gst className="ets-wrap" />
    </footer>
  );
}

/* ================= home ================= */

function Hero({ s, look }: { s: S; look?: string }) {
  const { c, x, cat, go, hero } = s;
  const head = (c.hm.headline ?? "").trim();
  const showHead = !!head && head.toLowerCase() !== (c.name ?? "").trim().toLowerCase();
  // The small line under a headline: on a website that came complete from its trade's template (an older one shows one of the two, as ever).
  const small = showHead && !!c.hm.sub && !!filledKey(s.card);
  const words = (<>
    <HeroBadge c={c} x={x} />
    {c.hm.kicker && <p className="ets-kicker" data-slot="hero.kicker">{x.t(c.hm.kicker)}</p>}
    <HeroH className="ets-h1" data-slot="header.name">{x.t(c.name)}</HeroH>
    {showHead ? <p className="ets-tag" data-slot="hero.title">{x.t(head)}</p> : c.hm.sub ? <p className="ets-tag" data-slot="hero.sub">{x.t(c.hm.sub)}</p> : null}
    {small && <p className="ets-small" data-slot="hero.sub">{x.t(c.hm.sub)}</p>}
    <HeroBtns c={c} x={x} className="ets-hero-btns" cls={["ets-btn ets-btn-acc", "ets-btn ets-btn-ghost"]}
      one={(l) => <Next key="1" s={s} label={l} cls="ets-btn ets-btn-acc" track="ets-hero-next" />}
      two={cat && s.listings.length > 0 ? (l) => <a key="2" className="ets-btn ets-btn-ghost" data-slot="hero.cta2" href={cat.href} onClick={go(cat.slug)}>{l ?? (s.stay ? x.ui("See the rooms", "कमरे देखें") : s.makes ? x.ui("See what we do", "हमारा काम देखें") : x.ui("See the listings", "प्रॉपर्टी देखें"))}</a> : null} />
  </>);
  // The owner's look (lib/design-parts.ts, estate.hero): none = the name on the full framed photo; "split" = the photo beside the
  // words on paper; "type" = the name large and centred, the photo a wide band under it. With no photo the words stand alone.
  if (!hero) return <section data-sec="hero" className="ets-hero ets-hero-plain" data-flat={look}><div className="ets-wrap ets-hero-txt">{words}</div></section>;
  return (
    <section data-sec="hero" className="ets-hero" data-pic="" data-look={look} data-full={filledKey(s.card) ? "" : undefined}>
      <div className="ets-hero-frame">
        <div className="ets-hero-pic"><BannerPic c={c} src={hero} alt="" eager priority sizes={look === "split" ? "(min-width:900px) 55vw, 100vw" : "100vw"} /></div>
        <div className="ets-wrap ets-hero-txt">{words}</div>
      </div>
    </section>
  );
}

/** A quiet strip like a search bar: what is on offer, where, and the next step. Each cell is the owner's data; a strip with only a
 *  button says nothing and is left out. */
function Find({ s }: { s: S }) {
  const { x, c, card, listings } = s;
  const kinds: { name: string; n: number }[] = [];
  for (const it of listings) { const k = (it.item.category ?? "").trim(); if (k && !kinds.some((q) => q.name === k)) kinds.push({ name: k, n: s.no(it) }); }
  const city = (card.seo?.city ?? c.city ?? "").trim();
  const cells: ReactNode[] = [];
  if (kinds.length >= 2) cells.push(<div key="what" className="ets-find-cell"><small data-ui="">{s.stay ? x.ui("Stay", "ठहरें") : x.ui("Looking for", "आपको चाहिए")}</small><b>{kinds.slice(0, 4).map((k, i) => <Fragment key={k.name}>{i ? <span aria-hidden="true"> · </span> : null}<span data-slot={`item.${k.n}.category`}>{x.t(k.name)}</span></Fragment>)}</b></div>);
  else if (listings.length >= 2) cells.push(<div key="what" className="ets-find-cell"><small data-ui="">{s.stay ? x.ui("Stay", "ठहरें") : s.makes ? x.ui("What we do", "हमारा काम") : x.ui("On offer", "उपलब्ध")}</small><b data-ui="">{s.stay ? x.ui(`${listings.length} room types`, `${listings.length} तरह के कमरे`) : s.makes ? x.ui(`${listings.length} kinds of work`, `${listings.length} तरह के काम`) : x.ui(`${listings.length} listings`, `${listings.length} प्रॉपर्टी`)}</b></div>);
  if (city) cells.push(<div key="where" className="ets-find-cell"><small data-ui="">{x.ui("Location", "जगह")}</small><b data-slot="find.city">{x.t(city)}</b></div>);
  const o = c.hm.trust.open;
  if (o && cells.length < 3) cells.push(<div key="open" className="ets-find-cell"><small data-ui="">{x.ui("Office", "ऑफ़िस")}</small><b data-ui="">{o.state === "open" ? x.ui("Open now", "अभी खुला है") : x.ui("Closed now", "अभी बंद है")}{o.until ? ` · ${o.until}` : ""}</b></div>);
  if (cells.length < 2 || (!x.wa && !s.call && s.stay)) return null;
  return (
    <section data-sec="cta" className="ets-find-sec" aria-label={x.ui("What we offer", "हमारे पास क्या है")}>
      <div className="ets-wrap">
        <div className="ets-find" data-n={cells.length}>
          {cells}
          <div className="ets-find-go" data-slot="find.action"><Next s={s} cls="ets-btn ets-btn-acc" track="ets-find-next" /></div>
        </div>
      </div>
    </section>
  );
}

/** A listing's button words: the owner's own (the item's, else the website's, site.catalog), else the design's; words that name
 *  WhatsApp only on a WhatsApp button (a stay with WhatsApp). */
const cardWords = (s: S, it: AdvItem) => {
  const onWa = s.stay && !!s.x.wa, ok = (t: string) => onWa || !/whatsapp/i.test(t);
  const own = (it.item.ctaLabel ?? "").trim();
  const b = itemButtonLabel(s.card, own && ok(own) ? own : undefined, "");
  return b.own && ok(b.text) ? s.x.t(b.text) : s.stay ? s.x.ui("Check availability", "उपलब्धता पूछें") : s.x.ui("Book a visit", "विज़िट बुक करें");
};

/** The listings / rooms: the first one wide, the rest two by two — photograph, name, price and the owner's own detail rows. */
function Listings({ s, look }: { s: S; look?: string }) {
  const { x, c, cat, go, shown, listings } = s;
  if (!shown.length) return null;
  const priced = shown.some((d) => (d.item.price ?? d.item.mrp ?? "").trim());
  const title = x.t(c.offerings?.title || "") || (s.stay ? (priced ? x.ui("Rooms & tariff", "कमरे और किराया") : x.ui("Our rooms", "हमारे कमरे")) : s.makes ? x.ui("Our work", "हमारा काम") : x.ui("Properties on offer", "हमारी प्रॉपर्टी"));
  return (
    <section data-sec="services" className="ets-sec ets-listings" id="ets-listings" data-look={look}>
      <div className="ets-wrap">
        <div className="ets-head">
          <EtHead part="services" kicker={s.stay ? x.ui("Stay with us", "हमारे यहाँ ठहरें") : s.makes ? x.ui("What we do", "हमारा काम") : x.ui("Listings", "लिस्टिंग")} title={title} />
        </div>
        <div className="ets-list" data-n={shown.length}>
          {shown.map((it, i) => {
            const n = s.no(it); const pic = s.picOf.get(it); const line = s.lineOf(it);
            const price = (it.item.price ?? "").trim(); const mrp = (it.item.mrp ?? "").trim();
            const specs = (it.item.specs ?? []).filter((r) => (r.label ?? "").trim() && (r.value ?? "").trim()).slice(0, 3);
            const feats = specs.length ? [] : cleanPoints(it.item.features ?? []).slice(0, 2);
            return (
              <article key={it.slug} className="ets-card" data-wide={i === 0 ? "" : undefined} data-pic={pic ? "" : undefined}>
                {pic && (
                  <a className="ets-card-pic" href={x.hrefFor(it.slug)} onClick={go(it.slug)} aria-label={x.t(it.item.name)}>
                    <Photo src={pic} alt={x.t(it.item.name)} slot={`item.${n}.photo`} sizes={i === 0 ? "(min-width:900px) 680px, 100vw" : "(min-width:900px) 540px, 100vw"} />
                    {it.item.badge && <span className="ets-badge" data-slot={`item.${n}.badge`}>{x.t(it.item.badge)}</span>}
                  </a>
                )}
                <div className="ets-card-txt">
                  {!pic && it.item.badge && <span className="ets-badge ets-badge-flat" data-slot={`item.${n}.badge`}>{x.t(it.item.badge)}</span>}
                  {it.item.category && <p className="ets-card-kind" data-slot={`item.${n}.category`}>{x.t(it.item.category)}</p>}
                  <h3 data-slot={`item.${n}.name`}>{x.t(it.item.name)}</h3>
                  {(price || mrp) && <p className="ets-price" data-slot={`item.${n}.price`}>{price || mrp}{price && mrp && mrp !== price ? <s>{mrp}</s> : null}</p>}
                  {specs.length > 0 && <dl className="ets-specs">{specs.map((r, k) => <div key={k} data-slot={`item.${n}.${k + 1}.spec`}><dt>{x.t(r.label)}</dt><dd>{x.t(r.value)}</dd></div>)}</dl>}
                  {feats.length > 0 && <ul className="ets-feats">{feats.map((f, k) => <li key={k} data-slot={`item.${n}.${k + 1}.feature`}>{x.t(f)}</li>)}</ul>}
                  {!specs.length && !feats.length && line && <p className="ets-card-line" data-slot={`item.${n}.line`}>{x.t(line)}</p>}
                  <div className="ets-card-acts">
                    <span data-slot={`item.${n}.button`} style={{ display: "contents" }}><Next s={s} what={it.item.name} label={cardWords(s, it)} cls="ets-btn ets-btn-acc ets-btn-sm" track="ets-card-next" /></span>
                    <a className="ets-more" href={x.hrefFor(it.slug)} onClick={go(it.slug)} data-ui="">{x.ui("Details", "पूरी जानकारी")}<Icon name="arrow-right" size={16} /></a>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
        {cat && listings.length > shown.length && <div className="ets-all"><a className="ets-btn ets-btn-line" data-ui="" href={cat.href} onClick={go(cat.slug)}>{s.stay ? x.ui(`All ${listings.length} rooms`, `सभी ${listings.length} कमरे`) : s.makes ? x.ui(`See all ${listings.length}`, `सभी ${listings.length} देखें`) : x.ui(`All ${listings.length} listings`, `सभी ${listings.length} प्रॉपर्टी`)}</a></div>}
      </div>
    </section>
  );
}

/** Amenities / good to know: the owner's own short points, numbered on thin lines — nothing added. */
function Amenities({ s }: { s: S }) {
  const { x, c } = s;
  const pts = pointsOf(c, 8);
  if (pts.length < 2) return null;
  return (
    <section data-sec="trust" className="ets-sec ets-amen-sec">
      <div className="ets-wrap">
        <div className="ets-amen">
          <div className="ets-head">
            <EtHead part="trust" kicker={s.stay ? x.ui("At the property", "यहाँ मिलेगा") : x.ui("Good to know", "जानने लायक")} title={s.stay ? x.ui("Amenities & services", "सुविधाएँ और सेवाएँ") : x.ui("How we work", "हमारा काम करने का तरीका")} />
          </div>
          <ol className="ets-amen-list">{pts.map((v, i) => <li key={v.n}><span className="ets-num" data-ui="">{two(i + 1)}</span><span data-slot={`about.${v.n}.point`}>{x.t(v.t)}</span></li>)}</ol>
        </div>
      </div>
    </section>
  );
}

/** The place in photographs: a strip that slides on a phone and lays out wide on a computer; numbered like plates in a brochure. */
function Gallery({ s }: { s: S }) {
  const { c, x, shots } = s;
  if (shots.length < 3) return null;
  const list = shots.slice(0, Math.min(7, x.galleryMax ?? 7));
  const urls = list.map((g) => g.url);
  return (
    <section data-sec="gallery" className="ets-sec ets-gal-sec">
      <div className="ets-wrap">
        <div className="ets-head ets-head-row">
          <div><EtHead part="gallery" title={s.stay ? x.ui("Around the property", "होटल की झलक") : x.ui("From our sites", "हमारी साइट से")} /></div>
          <p className="ets-count" data-ui="">{x.ui(`${list.length} photos`, `${list.length} फ़ोटो`)}</p>
        </div>
      </div>
      <div className="ets-strip" data-n={list.length}>
        {list.map((g, i) => (
          <figure key={g.url} className="ets-plate">
            <button type="button" onClick={() => x.zoom(urls, i, g.label)} aria-label={g.label || `${x.ui("Photo", "फ़ोटो")} ${i + 1}`}>
              <Photo src={g.url} alt={g.label} slot={gallerySlot(c, g.url)} sizes="(min-width:900px) 420px, 80vw" />
            </button>
            <figcaption><span data-ui="">{two(i + 1)}</span>{g.label && <span data-slot={gallerySlot(c, g.url, "caption")}>{rupeeCommas(x.t(g.label))}</span>}</figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}

/** The owner's own word: a letter beside a tall photograph, signed when the card names a person apart from the business. */
function About({ s }: { s: S }) {
  const { c, x, aboutPic, card } = s;
  const paras = c.about?.paras ?? [];
  if (!paras.length) return null;
  const facts = c.facts.slice(0, 3);
  const person = (card.name ?? "").trim();
  const sign = person && (card.company ?? "").trim() && person.toLowerCase() !== (c.name ?? "").trim().toLowerCase();
  return (
    <section data-sec="about" className="ets-sec ets-about-sec">
      <div className="ets-wrap ets-about" data-pic={aboutPic ? "" : undefined}>
        {aboutPic && <div className="ets-about-pic"><Photo src={aboutPic} alt="" slot="about.photo" sizes="(min-width:900px) 440px, 100vw" /></div>}
        <div className="ets-about-txt">
          <EtHead part="about" kicker={x.ui("A word from us", "हमारी बात")} title={x.t(c.about?.title || x.ui(`About ${c.name}`, `${c.name} के बारे में`))} />
          {paras.slice(0, 2).map((p, i) => <p key={i} className={i === 0 ? "ets-about-lead" : "ets-about-p"} data-slot={`about.${i + 1}.text`}>{x.t(p)}</p>)}
          {sign && <p className="ets-sign"><span data-slot="owner.name">{x.t(person)}</span>{card.jobTitle?.trim() ? <span data-slot="owner.role">{x.t(card.jobTitle)}</span> : null}</p>}
          {facts.length > 0 && <div className="ets-facts">{facts.map((f, i) => <div key={i} data-slot={`trust.${i + 1}.item`}><b>{x.t(f.value)}</b><span>{x.t(f.label)}</span></div>)}</div>}
        </div>
      </div>
    </section>
  );
}

/** How a visit or a booking goes, in the owner's own steps (left out without at least two). */
function Steps({ s }: { s: S }) {
  const { c, x } = s;
  const steps = c.steps.filter((st) => (st.name ?? "").trim()).slice(0, 4);
  if (steps.length < 2) return null;
  return (
    <section data-sec="process" className="ets-sec">
      <div className="ets-wrap">
        <div className="ets-head">
          <EtHead part="process" title={s.stay ? x.ui("How booking works", "बुकिंग कैसे होती है") : s.makes ? x.ui("From the first visit to handover", "पहली विज़िट से काम पूरा होने तक") : x.ui("From visit to keys", "विज़िट से चाबी तक")} />
        </div>
        <ol className="ets-steps" data-n={steps.length}>
          {steps.map((st, i) => <li key={i}><span className="ets-num" data-ui="">{two(i + 1)}</span><b data-slot={`step.${i + 1}.name`}>{x.t(st.name)}</b>{st.desc && <p data-slot={`step.${i + 1}.text`}>{x.t(oneLine(st.desc, 140))}</p>}</li>)}
        </ol>
      </div>
    </section>
  );
}

/** Where it is: the address, the areas the owner works in (property), the hours, and the way there. */
function Location({ s }: { s: S }) {
  const { c, x, card } = s;
  const v = c.visit;
  const city = (card.seo?.city ?? c.city ?? "").trim().toLowerCase();
  const areas = s.stay ? [] : (card.seo?.areas ?? []).map((a) => a.trim()).filter((a) => a && a.toLowerCase() !== city && !/all india|online|worldwide/i.test(a)).slice(0, 8);
  const hours = (v?.hours ?? []).slice(0, 7);
  const where = useHeadWords("areas", { title: x.ui("Areas we work in", "हम इन इलाकों में काम करते हैं") });
  if (!v?.address && !s.map) return null;
  return (
    <section data-sec="visit" className="ets-sec ets-loc-sec">
      <div className="ets-wrap ets-loc">
        <div className="ets-loc-txt">
          <EtHead part="visit" kicker={x.ui("Location", "लोकेशन")} title={s.stay ? x.ui("How to reach us", "हम तक कैसे पहुँचें") : x.ui("Visit our office", "हमारे ऑफ़िस आइए")} />
          {v?.address && <p className="ets-addr" data-slot="visit.address"><Icon name="pin" size={18} />{x.t(v.address)}</p>}
          {areas.length > 0 && (
            <div className="ets-areas">
              <p data-slot="areas.title">{where.title}</p>
              <ul>{areas.map((a, i) => <li key={i} data-slot={`visit.${i + 1}.area`}>{x.t(a)}</li>)}</ul>
            </div>
          )}
          {hours.length > 0 && <dl className="ets-hours">{hours.map((h, i) => <div key={i} data-slot={`visit.${i + 1}.hours`}><dt>{x.t(h.day)}</dt><dd>{x.t(h.time)}</dd></div>)}</dl>}
          <div className="ets-loc-btns">
            {s.map && <a className="ets-btn ets-btn-acc" data-slot="visit.map" href={s.map} target="_blank" rel="noreferrer" onClick={() => x.track("ets-loc-map")}><Icon name="directions" size={18} />{x.ui("Get directions", "रास्ता देखें")}</a>}
            {s.call && <a className="ets-btn ets-btn-line" data-slot="contact.phone" href={s.call} onClick={() => x.track("ets-loc-call")}><Icon name="phone" size={18} />{phoneText(x.phone?.value)}</a>}
          </div>
        </div>
        {s.map && (
          <a className="ets-map" href={s.map} target="_blank" rel="noreferrer" onClick={() => x.track("ets-loc-mapcard")} aria-label={x.ui("Open in Maps", "मैप में खोलें")}>
            <span className="ets-map-pin"><Icon name="pin" size={22} /></span>
            <span className="ets-map-name" data-slot="header.name">{x.t(c.name)}</span>
            <span className="ets-map-open" data-ui="">{x.ui("Open in Maps", "मैप में खोलें")}<Icon name="arrow-right" size={16} /></span>
          </a>
        )}
      </div>
    </section>
  );
}

function Reviews({ s }: { s: S }) {
  const { c, x } = s;
  const avgOff = useContext(HeadsCtx)?.proof?.avg === "off";
  const revs = c.reviews.items.filter((r) => !r.sample && (r.text ?? "").trim());
  if (revs.length < 2) return null;
  const [first, ...rest] = revs.slice(0, 3);
  return (
    <section data-sec="proof" className="ets-sec ets-rev-sec">
      <div className="ets-wrap">
        <div className="ets-head">
          <EtHead part="proof" kicker={s.stay ? x.ui("Guests", "मेहमान") : x.ui("Clients", "ग्राहक")} title={c.reviews.total >= 3 && !avgOff ? x.ui(`${c.reviews.avg.toFixed(1)}★ from ${c.reviews.total} reviews`, `${c.reviews.total} रिव्यू, ${c.reviews.avg.toFixed(1)}★`) : s.stay ? x.ui("What guests say", "मेहमान क्या कहते हैं") : x.ui("What clients say", "ग्राहक क्या कहते हैं")} />
        </div>
        <div className="ets-revs">
          <figure className="ets-rev ets-rev-big"><blockquote data-slot="review.1.text">{x.t(first.text)}</blockquote><figcaption data-slot="review.1.name">{first.name}</figcaption></figure>
          <div className="ets-rev-rest">{rest.map((r, i) => <figure key={i} className="ets-rev"><blockquote data-slot={`review.${i + 2}.text`}>{x.t(r.text)}</blockquote><figcaption data-slot={`review.${i + 2}.name`}>{r.name}</figcaption></figure>)}</div>
        </div>
      </div>
    </section>
  );
}

function Faq({ s }: { s: S }) {
  const { c, x } = s;
  if (c.faq.length < 2) return null;
  return (
    <section data-sec="faq" className="ets-sec">
      <div className="ets-wrap ets-faq-in">
        <div><EtHead part="faq" title={x.ui("Questions, answered", "आपके सवाल, हमारे जवाब")} /></div>
        <div className="ets-faq">{c.faq.slice(0, 6).map((f, i) => <details key={i}><summary data-slot={`faq.${i + 1}.q`}>{x.t(f.q)}</summary><p data-slot={`faq.${i + 1}.a`}>{x.t(f.a)}</p></details>)}</div>
      </div>
    </section>
  );
}

function Talk({ s }: { s: S }) {
  const { c, x } = s;
  const h = useHeadWords("cta", { title: s.stay ? x.ui("Plan your stay", "अपना ठहरना तय करें") : s.makes ? x.ui("Show us your place", "अपनी जगह दिखाइए") : x.ui("See it in person", "ख़ुद आकर देखें"),
    line: s.stay ? x.ui(`Tell ${c.name} your dates — we reply on WhatsApp or phone.`, `${c.name} को अपनी तारीख़ें बताइए — हम WhatsApp या फ़ोन पर जवाब देंगे।`) : s.makes ? x.ui(`Pick a day and time — ${c.name} will come, look and advise.`, `दिन और समय चुनिए — ${c.name} आकर देखेंगे और सलाह देंगे।`) : x.ui(`Pick a day and time — ${c.name} will take you to the site.`, `दिन और समय चुनिए — ${c.name} आपको साइट दिखाएँगे।`) });
  if (!x.wa && !s.call && s.stay) return null;
  return (
    <section data-sec="cta" className="ets-sec">
      <div className="ets-wrap">
        <div className="ets-talk">
          {h.kicker && <p className="ets-talk-k" data-slot="cta.kicker">{h.kicker}</p>}
          <h2 data-slot="cta.title">{h.title}</h2>
          <p data-slot="cta.lede">{h.line}</p>
          <div className="ets-talk-btns" data-slot="cta.action">
            <Next s={s} cls="ets-btn ets-btn-light" track="ets-talk-next" />
            {!s.stay && x.wa && <a className="ets-btn ets-btn-ghost" href={s.ask()} target="_blank" rel="noreferrer" onClick={() => x.track("ets-talk-wa")}><Icon name="whatsapp" size={18} />{x.ui("WhatsApp", "WhatsApp")}</a>}
            {s.call && <a className="ets-btn ets-btn-ghost" data-slot="contact.phone" href={s.call} onClick={() => x.track("ets-talk-call")}><Icon name="phone" size={18} />{x.ui("Call", "कॉल करें")}</a>}
          </div>
        </div>
      </div>
    </section>
  );
}

/** The home page: the banner, then the sections in the owner's order without the hidden ones (editor → Sections). Each is wrapped
 *  in data-wsec (its key) so the on-page bar moves and hides it. */
function Home({ s, parts }: { s: S; parts: ShowroomParts }) {
  const draw: Partial<Record<ShowroomSection, ReactNode>> = {
    "estate-find": <Find s={s} />, "estate-listings": propertyTakesOver(s.card) ? <PropertySection x={s.x} inDesign avoid={[s.hero, s.aboutPic, ...s.shots.map((g) => g.url)]} /> : <Listings s={s} look={partAttr("estate", parts, "estate-listings")} />, "estate-amenities": <Amenities s={s} />, "estate-gallery": <Gallery s={s} />,
    about: <About s={s} />, "estate-steps": <Steps s={s} />, "estate-location": <Location s={s} />, reviews: <Reviews s={s} />, faq: <Faq s={s} />, talk: <Talk s={s} />,
  };
  return (<><WholeHero c={s.c} x={s.x} photo={s.hero} draw={(c, hero) => <Hero s={{ ...s, c, hero }} look={partAttr("estate", parts, "hero")} />} /><HomeParts list={ESTATE_SECTIONS} parts={parts} draw={draw} inner="ets-inner" /></>);
}

export function EstateSite(props: Props) {
  const s = useEstate(props);
  const { route, fallback } = props;
  const parts = props.parts ?? {};
  const body: ReactNode = route.kind === "home" ? <Home s={s} parts={parts} /> : fallback;
  const { x } = s;
  return (
    <div className="ets" data-kind={s.stay ? "stay" : "property"}>
      <Header s={s} logo={props.logo} lang={props.lang} />
      <main id="adv-main" tabIndex={-1} key={route.kind === "item" ? route.item.slug : route.kind === "page" ? route.entry.slug : "home"} className={route.kind === "home" ? "" : "ets-inner"}>{body}<HomeDrafts /></main>
      <Footer s={s} />
      {(x.wa || s.call) && <a className="ets-float" href={x.wa ? s.ask() : s.call} {...(x.wa ? { target: "_blank", rel: "noreferrer" } : {})} aria-label={s.stay ? x.ui("Check availability", "उपलब्धता पूछें") : x.ui("Enquire", "पूछें")} onClick={() => x.track("ets-float")}><Icon name={x.wa ? "whatsapp" : "phone"} size={22} /><span>{s.stay ? x.ui("Availability", "उपलब्धता") : x.ui("Enquire", "पूछें")}</span></a>}
    </div>
  );
}

export const ESTATE_CSS = `
.ets{--bg:#f3efe8;--paper:#fbf9f5;--stone:#e8e2d7;--ink:#1c2320;--mu:#5c5f58;--ln:#d8d0c3;--acc:#1f4a3c;--acc-2:#2c6352;--brass:#9a7a44;background:var(--bg);color:var(--ink);font-family:var(--font-text);font-size:16px;line-height:1.6;overflow-x:clip}
.ets[data-kind=stay]{--acc:#1c2e4d;--acc-2:#2b4470}
:where(.ets) a{color:inherit;text-decoration:none}
:where(.ets) button{font:inherit;background:none;border:0;cursor:pointer;color:inherit}
.ets-wrap{max-width:1200px;margin:0 auto;padding:0 20px}
@media(min-width:900px){.ets-wrap{padding:0 40px}}
.ets-hd{position:sticky;top:0;z-index:40;background:rgba(243,239,232,.95);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border-bottom:1px solid var(--ln)}
.ets-hd-bar{display:flex;align-items:center;gap:18px;height:66px}
.ets-logo{display:flex;align-items:center;min-width:0;max-width:56%;font-family:var(--font-display);font-size:21px;letter-spacing:.01em}
.ets-logo img{max-height:44px;width:auto}
.ets-nav{display:none;gap:28px;margin-left:auto;font-size:15px;letter-spacing:.04em}
.ets-nav a{padding:10px 0;border-bottom:1px solid transparent}
.ets-nav a[data-on]{border-color:var(--ink)}
.ets-hd-r{display:flex;align-items:center;gap:8px;margin-left:auto}
.ets-round{width:44px;height:44px;border-radius:calc(2px + var(--rx,0px));display:grid;place-items:center;border:1px solid var(--ln);background:var(--paper)}
.ets-menu{border-top:1px solid var(--ln);padding:8px 20px 16px;display:grid;background:var(--bg)}
.ets-menu a{padding:13px 2px;border-bottom:1px solid var(--ln);font-size:17px}
.ets-menu-lang{padding-top:12px}
@media(min-width:900px){.ets-nav{display:flex}.ets-hd-r{margin-left:20px}}
.ets-btn{display:inline-flex;align-items:center;justify-content:center;gap:9px;min-height:50px;padding:0 24px;border-radius:calc(2px + var(--rx,0px));font-weight:600;font-size:16px;letter-spacing:.02em;white-space:nowrap;transition:background .2s,color .2s,border-color .2s;border:1px solid transparent}
.ets-btn-sm{min-height:44px;padding:0 16px;font-size:15px}
.ets-btn-acc{background:var(--acc);color:#fff}
.ets-btn-acc:hover{background:var(--acc-2)}
.ets-btn-line{border-color:var(--ink);color:var(--ink)}
.ets-btn-line:hover{background:var(--ink);color:#fff}
.ets-btn-light{background:var(--paper);color:var(--ink)}
.ets-btn-ghost{border-color:rgba(255,255,255,.55);color:#fff}
.ets-hero{background:var(--bg)}
.ets-hero-frame{position:relative;margin:0 10px;min-height:min(78vh,680px);display:flex;align-items:flex-end;color:#fff;background:var(--pic-bg,#24302b);overflow:hidden}
@media(min-width:900px){.ets-hero-frame{margin:0 24px;min-height:min(86vh,760px)}}
.ets-hero-pic{position:absolute;inset:0}
.ets-hero-pic img{width:100%;height:100%;object-fit:cover}
.ets-hero-pic::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(12,16,14,.18) 0%,rgba(12,16,14,.05) 35%,rgba(12,16,14,.72) 100%)}
.ets-hero-frame::before{content:"";position:absolute;inset:14px;border:1px solid rgba(255,255,255,.35);z-index:1;pointer-events:none}
/* On a phone the words stand on the people of the photo: a shade of their own, as tall as the words are (a website from a template). */
@media(max-width:899px){.ets-hero[data-pic][data-full]:not([data-look]) .ets-hero-txt{background:linear-gradient(180deg,rgba(12,16,14,0) 0,rgba(12,16,14,.5) 112px,rgba(12,16,14,.56) 100%)}.ets-hero[data-pic][data-full]:not([data-look]) .ets-hero-frame::before{z-index:3}}
@media(min-width:900px){.ets-hero[data-pic][data-full]:not([data-look]) .ets-hero-pic::after{background:linear-gradient(90deg,rgba(12,16,14,.58) 0,rgba(12,16,14,.34) 34%,rgba(12,16,14,0) 62%),linear-gradient(180deg,rgba(12,16,14,.18) 0%,rgba(12,16,14,.05) 35%,rgba(12,16,14,.6) 100%)}.ets-hero[data-pic][data-full]:not([data-look]) .ets-small{max-width:40ch}}
.ets-hero-txt{position:relative;z-index:2;width:100%;padding-top:110px;padding-bottom:84px}
.ets-hero[data-pic] .ets-hero-txt{padding-left:30px;padding-right:30px}
@media(min-width:900px){.ets-hero[data-pic] .ets-hero-txt{padding-left:64px;padding-bottom:110px}}
.ets-hero-plain{border-bottom:1px solid var(--ln)}
.ets-hero-plain .ets-hero-txt{padding-top:72px;padding-bottom:64px}
.ets-kicker{font-size:15px;letter-spacing:.18em;text-transform:uppercase;margin:0 0 16px;opacity:.92}
.site[data-adv] .ets-kicker{text-wrap:balance}
.ets-kicker:lang(hi),.ets-eyebrow:lang(hi){letter-spacing:.02em;text-transform:none}
.ets-h1{font-family:var(--font-display);font-weight:400;font-size:clamp(42px,9vw,92px);line-height:1.02;letter-spacing:-.015em;margin:0;max-width:14ch}
.ets-tag{font-family:var(--font-display);font-style:italic;font-size:clamp(19px,2.4vw,24px);margin:16px 0 0;max-width:36ch;opacity:.95}
.ets-hero-btns{display:flex;flex-wrap:wrap;gap:12px;margin-top:30px}
.ets-hero-plain .ets-btn-ghost{border-color:var(--ink);color:var(--ink)}
.ets-find-sec{position:relative;z-index:3;padding:28px 0 0}
.ets-hero[data-pic] + [data-wsec="estate-find"] .ets-find-sec,.adv-bn:has(>.ets-hero[data-pic]) + [data-wsec="estate-find"] .ets-find-sec{margin-top:-52px;padding-top:0}
.ets-small{margin:8px 0 0;max-width:52ch;font-size:17px;line-height:1.5;opacity:.92}
.ets-find{display:grid;grid-template-columns:1fr 1fr;background:var(--paper);border:1px solid var(--ln);box-shadow:0 22px 44px -30px rgba(28,35,32,.45);margin:0 6px}
.ets-find-cell{padding:16px 18px;border-right:1px solid var(--ln);border-bottom:1px solid var(--ln);display:grid;gap:2px;min-width:0}
.ets-find-cell:nth-child(2){border-right:0}
.ets-find[data-n="3"] .ets-find-cell:nth-child(3){grid-column:1/-1;border-right:0}
.ets-find-cell small{font-size:15px;color:var(--mu);letter-spacing:.04em}
.ets-find-cell b{font-weight:600;font-size:17px;overflow-wrap:anywhere}
.ets-find-go{grid-column:1/-1;padding:12px}
.ets-find-go .ets-btn{width:100%}
@media(min-width:900px){.ets-find{display:flex;margin:0 24px}.ets-find-cell{flex:1;border-bottom:0;padding:20px 28px}.ets-find-cell:nth-child(2){border-right:1px solid var(--ln)}.ets-find[data-n="3"] .ets-find-cell:nth-child(3){border-right:1px solid var(--ln)}.ets-find-go{display:flex;align-items:center;padding:12px 14px}}
.ets-sec{padding:72px 0}
@media(min-width:900px){.ets-sec{padding:80px 0}}
.ets-head{margin-bottom:34px;max-width:720px}
.ets-head-row{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;max-width:none}
.ets-eyebrow{display:flex;align-items:center;gap:12px;font-size:15px;letter-spacing:.16em;text-transform:uppercase;color:var(--acc);margin:0 0 12px}
.ets-eyebrow::before{content:"";width:28px;height:1px;background:currentColor}
.ets-h2{font-family:var(--font-display);font-weight:400;font-size:clamp(32px,4.8vw,52px);line-height:1.08;letter-spacing:-.01em;margin:0}
.ets-head-line{margin:12px 0 0;max-width:60ch;font-size:17px;color:var(--mu)}
.ets-count{color:var(--mu);font-size:15px;margin:0;white-space:nowrap}
.ets-list{display:grid;gap:28px}
@media(min-width:900px){.ets-list{grid-template-columns:1fr 1fr;gap:40px 32px}.ets-card[data-wide]{grid-column:1/-1;display:grid;grid-template-columns:1.45fr 1fr}.ets-card[data-wide] .ets-card-pic{aspect-ratio:auto;min-height:440px}.ets-card[data-wide] .ets-card-txt{padding:40px 40px 36px;align-self:center}}
.ets-card{background:var(--paper);border:1px solid var(--ln);display:flex;flex-direction:column;min-width:0}
.ets-card-pic{position:relative;display:block;aspect-ratio:3/2;overflow:hidden;background:var(--stone)}
.ets-card-pic img{width:100%;height:100%;object-fit:cover;transition:transform .6s}
.ets-card-pic:hover img{transform:scale(1.025)}
.ets-badge{position:absolute;top:14px;left:14px;background:var(--paper);color:var(--ink);font-size:15px;font-weight:600;padding:5px 12px;border-radius:1px}
.ets-badge-flat{position:static;display:inline-block;align-self:flex-start;background:var(--stone);margin-bottom:12px}
.ets-card-txt{padding:22px 22px 24px;display:flex;flex-direction:column;flex:1}
.ets-card-kind{margin:0 0 6px;font-size:15px;letter-spacing:.08em;text-transform:uppercase;color:var(--mu)}
.ets-card-kind${INDIC}{letter-spacing:0;text-transform:none}
.ets-card h3{font-family:var(--font-display);font-weight:400;font-size:clamp(24px,2.6vw,32px);line-height:1.15;margin:0}
.ets-price{margin:10px 0 0;font-size:22px;font-weight:600;color:var(--acc)}
.ets-price s{color:var(--mu);font-weight:400;font-size:16px;margin-left:10px}
.ets-specs{margin:18px 0 0;border-top:1px solid var(--ln)}
.ets-specs div{display:flex;justify-content:space-between;gap:16px;padding:10px 0;border-bottom:1px solid var(--ln);font-size:15px}
.ets-specs dt{color:var(--mu);flex:none}
.ets-specs dd{margin:0;text-align:right;font-weight:500;min-width:0;overflow-wrap:anywhere}
.ets-feats{list-style:none;margin:16px 0 0;padding:0;border-top:1px solid var(--ln)}
.ets-feats li{padding:10px 0 10px 20px;border-bottom:1px solid var(--ln);font-size:15px;position:relative}
.ets-feats li::before{content:"";position:absolute;left:2px;top:21px;width:8px;height:1px;background:var(--brass)}
.ets-card-line{margin:12px 0 0;color:var(--mu)}
.ets-card-acts{display:flex;flex-wrap:wrap;align-items:center;gap:6px 18px;margin-top:auto;padding-top:20px}
.ets-more{display:inline-flex;align-items:center;gap:6px;min-height:44px;font-weight:600;font-size:15px;border-bottom:1px solid transparent}
.ets-more:hover{border-color:currentColor}
.ets-all{display:flex;justify-content:center;margin-top:40px}
.ets-amen-sec{background:var(--paper);border-block:1px solid var(--ln)}
.ets-amen{display:grid;gap:8px}
@media(min-width:900px){.ets-amen{grid-template-columns:1fr 1.4fr;gap:64px;align-items:start}}
.ets-amen-list{list-style:none;margin:0;padding:0;display:grid;border-top:1px solid var(--ln)}
@media(min-width:640px){.ets-amen-list{grid-template-columns:1fr 1fr;column-gap:32px}}
.ets-amen-list li{display:flex;gap:16px;align-items:baseline;padding:18px 0;border-bottom:1px solid var(--ln);font-size:17px}
.ets-num{font-family:var(--font-display);color:color-mix(in srgb,var(--brass) 82%,var(--ink));font-size:16px;flex:none;min-width:24px}
.ets-gal-sec{padding-bottom:64px}
.ets-strip{display:flex;gap:14px;overflow-x:auto;scroll-snap-type:x mandatory;padding:0 20px 8px;scrollbar-width:thin;scroll-padding:0 20px}
@media(min-width:900px){.ets-strip{padding:0 40px 8px;scroll-padding:0 40px;gap:20px}}
.ets-plate{flex:none;width:78%;max-width:440px;margin:0;scroll-snap-align:start}
.ets-plate:nth-child(3n+1){max-width:560px}
@media(min-width:900px){.ets-plate{width:34%}.ets-plate:nth-child(3n+1){width:44%}}
.ets-plate button{display:block;width:100%;padding:0;aspect-ratio:4/5;overflow:hidden;background:var(--stone)}
.ets-plate:nth-child(3n+1) button{aspect-ratio:5/4}
.ets-plate img{width:100%;height:100%;object-fit:cover}
.ets-plate figcaption{display:flex;gap:12px;align-items:baseline;padding-top:10px;font-size:15px;color:var(--mu)}
.ets-plate figcaption span:first-child{font-family:var(--font-display);color:var(--brass)}
.ets-about-sec{background:var(--stone)}
.ets-about{display:grid;gap:36px;align-items:center}
@media(min-width:900px){.ets-about[data-pic]{grid-template-columns:5fr 7fr;gap:72px}}
.ets-about-pic{aspect-ratio:4/5;overflow:hidden;max-height:600px;outline:1px solid var(--ln);outline-offset:10px}
.ets-about-pic img{width:100%;height:100%;object-fit:cover}
.ets-about-txt .ets-h2{margin-bottom:22px}
.ets-about-lead{font-family:var(--font-display);font-size:clamp(20px,2.3vw,25px);line-height:1.45;margin:0 0 16px;max-width:52ch}
.ets-about-p{margin:0 0 14px;color:var(--mu);font-size:17px;max-width:60ch}
.ets-sign{display:flex;flex-direction:column;margin:20px 0 0;padding-left:16px;border-left:1px solid var(--brass)}
.ets-sign span:first-child{font-family:var(--font-display);font-style:italic;font-size:22px}
.ets-sign span+span{color:var(--mu);font-size:15px}
.ets-facts{display:flex;flex-wrap:wrap;margin-top:30px;border-top:1px solid var(--ln)}
.ets-facts div{display:grid;padding:18px 28px 0 0;margin-right:28px;min-width:120px}
.ets-facts div+div{padding-left:28px;border-left:1px solid var(--ln)}
.ets-facts b{font-family:var(--font-display);font-weight:400;font-size:32px;color:var(--acc);line-height:1.1}
.ets-facts span{color:var(--mu);font-size:15px}
@media(max-width:520px){.ets-facts div{margin-right:0;padding-right:18px}.ets-facts div+div{padding-left:18px}}
.ets-steps{list-style:none;margin:0;padding:0;display:grid;gap:0;border-top:1px solid var(--ink)}
@media(min-width:900px){.ets-steps{grid-template-columns:repeat(var(--n,4),1fr)}.ets-steps[data-n="2"]{--n:2}.ets-steps[data-n="3"]{--n:3}.ets-steps li+li{border-left:1px solid var(--ln);padding-left:28px}}
.ets-steps li{display:grid;gap:6px;padding:22px 22px 22px 0;border-bottom:1px solid var(--ln)}
.ets-steps b{font-family:var(--font-display);font-weight:400;font-size:24px;line-height:1.2}
.ets-steps p{margin:0;color:var(--mu);font-size:16px}
.ets-loc-sec{background:var(--paper);border-block:1px solid var(--ln)}
.ets-loc{display:grid;gap:36px}
@media(min-width:900px){.ets-loc{grid-template-columns:1.1fr 1fr;gap:64px;align-items:stretch}}
.ets-loc-txt .ets-h2{margin-bottom:22px}
/* the space under a heading (the shared reset is stronger than one class) */
.site .ets :is(.ets-about-txt,.ets-loc-txt) .ets-h2{margin-bottom:22px}
.ets-addr{display:flex;gap:10px;align-items:flex-start;margin:0;font-size:18px;max-width:44ch}
.ets-addr svg{flex:none;margin-top:4px;color:var(--acc)}
.ets-areas{margin-top:24px}
.ets-areas p{margin:0 0 10px;color:var(--mu);font-size:15px}
.ets-areas ul{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:8px}
.ets-areas li{padding:7px 14px;border:1px solid var(--ln);font-size:15px;background:var(--bg)}
.ets-hours{margin:24px 0 0;max-width:440px}
.ets-hours div{display:flex;justify-content:space-between;gap:16px;padding:10px 0;border-bottom:1px solid var(--ln);font-size:15px}
.ets-hours dd{margin:0;color:var(--mu);text-align:right}
.ets-loc-btns{display:flex;flex-wrap:wrap;gap:12px;margin-top:28px}
.ets-map{position:relative;display:flex;flex-direction:column;justify-content:flex-end;gap:4px;min-height:300px;padding:26px;border:1px solid var(--ln);overflow:hidden;background-color:var(--stone);background-image:linear-gradient(var(--ln) 1px,transparent 1px),linear-gradient(90deg,var(--ln) 1px,transparent 1px),linear-gradient(32deg,transparent 47%,rgba(255,255,255,.9) 47% 53%,transparent 53%),linear-gradient(-58deg,transparent 48%,rgba(255,255,255,.75) 48% 52%,transparent 52%);background-size:44px 44px,44px 44px,100% 100%,100% 100%}
.ets-map-pin{position:absolute;left:50%;top:42%;transform:translate(-50%,-50%);width:58px;height:58px;border-radius:50% 50% 50% 0;rotate:-45deg;background:var(--acc);color:#fff;display:grid;place-items:center;box-shadow:0 14px 28px -12px rgba(0,0,0,.5)}
.ets-map-pin svg{rotate:45deg}
.ets-map-name{position:relative;font-family:var(--font-display);font-size:24px;line-height:1.2}
.ets-map-open{position:relative;display:inline-flex;align-items:center;gap:6px;font-weight:600;font-size:15px;color:var(--acc)}
.ets-revs{display:grid;gap:28px}
@media(min-width:900px){.ets-revs{grid-template-columns:1.3fr 1fr;gap:56px;align-items:start}}
.ets-rev{margin:0;padding:22px 0;border-top:1px solid var(--ln)}
.ets-rev blockquote{margin:0;font-size:17px}
.ets-rev figcaption{margin-top:12px;color:var(--mu);font-size:15px;letter-spacing:.04em}
.ets-rev-big{border-top:1px solid var(--ink);padding-top:28px}
.ets-rev-big blockquote{font-family:var(--font-display);font-size:clamp(23px,2.8vw,32px);line-height:1.35}
.ets-rev-big blockquote::before{content:"“";display:block;font-size:64px;line-height:.5;color:var(--brass);margin-bottom:14px}
.ets-faq-in{display:grid;gap:28px}
@media(min-width:900px){.ets-faq-in{grid-template-columns:1fr 1.6fr;gap:64px;align-items:start}}
.ets-faq{border-top:1px solid var(--ink)}
.ets-faq details{border-bottom:1px solid var(--ln)}
.ets-faq summary{cursor:pointer;list-style:none;padding:18px 40px 18px 0;font-size:18px;position:relative;min-height:44px}
.ets-faq summary::-webkit-details-marker{display:none}
.ets-faq summary::after{content:"";position:absolute;right:6px;top:28px;width:14px;height:1px;background:var(--ink);box-shadow:none}
.ets-faq summary::before{content:"";position:absolute;right:12px;top:22px;width:1px;height:14px;background:var(--ink);transition:transform .2s}
.ets-faq details[open] summary::before{transform:scaleY(0)}
.ets-faq p{margin:0 0 20px;color:var(--mu);max-width:62ch}
.ets-talk{position:relative;background:var(--acc);color:#fff;padding:56px 26px;text-align:center;overflow:hidden}
.ets-talk::before{content:"";position:absolute;inset:12px;border:1px solid rgba(255,255,255,.22);pointer-events:none}
.ets-talk h2{position:relative;font-family:var(--font-display);font-weight:400;font-size:clamp(34px,5.4vw,58px);line-height:1.08;margin:0}
.ets-talk p{position:relative;margin:14px auto 0;max-width:48ch;opacity:.92;font-size:17px}
.ets-talk .ets-talk-k{margin:0 0 10px;font-size:15px;font-weight:600;opacity:1}
.ets-talk-btns{position:relative;display:flex;flex-wrap:wrap;gap:12px;justify-content:center;margin-top:30px}
@media(min-width:900px){.ets-talk{padding:84px 40px}}
.ets-ft{background:var(--ft,#17201c);color:#e6e0d4;padding:36px 0 24px}
@media(max-width:899px){.ets-ft{padding-bottom:84px}}
.ets[data-kind=stay] .ets-ft{background:var(--ft,#141c2b)}
/* the owner's corners (lib/design-paint.ts): the photographs too, which this design leaves square */
.ets :is(.ets-card-pic,.ets-plate button,.ets-about-pic){border-radius:var(--rp,0)}
.ets-ft-in{display:grid;gap:28px}
@media(min-width:900px){.ets-ft-in{grid-template-columns:1.2fr 1fr}}
.ets-ft-name{font-family:var(--font-display);font-size:30px;margin:0 0 10px;color:#fff}
.ets-ft-line{margin:4px 0;opacity:.85}
.ets-ft-tel{display:inline-flex;align-items:center;min-height:44px;font-weight:600;color:#fff}
.ets-ft-nav{display:flex;flex-wrap:wrap;gap:0 18px;align-content:flex-start}
.ets-ft-nav a{display:flex;align-items:center;min-height:44px;opacity:.9}
@media(max-width:599px){.ets-ft-nav{display:grid;grid-template-columns:1fr 1fr}}
.ets-ft-bottom{margin-top:32px;padding-top:20px;border-top:1px solid rgba(255,255,255,.14);font-size:15px;opacity:.7}
.ets-float{position:fixed;right:16px;bottom:16px;z-index:45;display:inline-flex;align-items:center;gap:8px;min-height:52px;padding:0 20px 0 16px;border-radius:calc(2px + var(--rx,0px));background:var(--acc);color:#fff;font-weight:600;letter-spacing:.02em;box-shadow:0 12px 28px -8px rgba(16,24,20,.5)}
/* Above the chat button (card-chat.tsx), which sits bottom right on a wide screen. */
@media(min-width:1100px){.site:has(> .shadow-float) .ets-float{bottom:84px}}
.ets-inner{padding:28px 0 40px}
/* The owner's looks (lib/design-parts.ts): the banner "split" / "type", the listings "rows" / "rail". No attribute = the first look. */
.ets-hero[data-look] .ets-hero-frame{min-height:0;color:var(--ink);background:var(--paper)}
.ets-hero[data-look] .ets-hero-frame::before,.ets-hero[data-look] .ets-hero-pic::after{display:none}
.ets-hero[data-look] .ets-hero-pic{position:relative;inset:auto;overflow:hidden}
.ets-hero[data-look] .ets-btn-ghost{border-color:var(--ink);color:var(--ink)}
.ets-hero[data-pic][data-look] + [data-wsec="estate-find"] .ets-find-sec,.adv-bn:has(>.ets-hero[data-pic][data-look]) + [data-wsec="estate-find"] .ets-find-sec{margin-top:0;padding-top:28px}
.ets-hero[data-look=split] .ets-hero-frame{display:grid;border:1px solid var(--ln)}
.ets-hero[data-look=split] .ets-hero-pic{aspect-ratio:4/3}
.ets-hero[data-look=split] .ets-hero-txt{padding:32px 24px 40px}
@media(min-width:900px){.ets-hero[data-look=split] .ets-hero-frame{grid-template-columns:minmax(0,1fr) minmax(0,1.15fr);align-items:stretch}.ets-hero[data-look=split] .ets-hero-pic{order:2;aspect-ratio:auto;min-height:560px}.ets-hero[data-look=split] .ets-hero-txt{align-self:center;padding:56px 48px 56px 56px;margin:0;max-width:none}}
.ets-hero[data-look=type] .ets-hero-frame{display:flex;flex-direction:column;align-items:stretch;background:none;text-align:center}
.ets-hero[data-look=type] .ets-hero-txt{padding:44px 20px 32px}
.ets-hero[data-look=type] .ets-hero-pic{order:2;aspect-ratio:16/9;max-height:440px}
.ets-hero[data-look=type] .ets-h1,.ets-hero-plain[data-flat=type] .ets-h1{margin:0 auto;font-size:clamp(44px,10vw,104px)}
.ets-hero[data-look=type] .ets-tag,.ets-hero-plain[data-flat=type] .ets-tag{margin:16px auto 0}
.ets-hero[data-look=type] .ets-hero-btns,.ets-hero-plain[data-flat=type] .ets-hero-btns{justify-content:center}
.ets-hero-plain[data-flat=type] .ets-hero-txt{text-align:center}
@media(min-width:900px){.ets-hero[data-look=type] .ets-hero-txt{padding:72px 40px 44px}.ets-hero[data-look=type] .ets-hero-pic{aspect-ratio:21/9}}
.ets-listings[data-look=rail] .ets-card[data-wide]{display:flex}
.ets-listings[data-look=rail] .ets-card[data-wide] .ets-card-pic{aspect-ratio:3/2;min-height:0}
.ets-listings[data-look=rail] .ets-card[data-wide] .ets-card-txt{padding:22px 22px 24px;align-self:auto}
.ets-listings[data-look=rows] .ets-wrap{max-width:1000px}
.ets-listings[data-look=rows] .ets-list{grid-template-columns:minmax(0,1fr);gap:14px}
.ets-listings[data-look=rows] .ets-card,.ets-listings[data-look=rows] .ets-card[data-wide]{grid-column:auto;display:grid;grid-template-columns:minmax(0,1fr);padding:18px;align-content:start}
.ets-listings[data-look=rows] .ets-card[data-pic]{grid-template-columns:minmax(0,1fr) 104px;column-gap:16px}
.ets-listings[data-look=rows] .ets-card-txt,.ets-listings[data-look=rows] .ets-card[data-wide] .ets-card-txt{display:contents}
.ets-listings[data-look=rows] .ets-card-txt>*{grid-column:1/-1}
.ets-listings[data-look=rows] .ets-card[data-pic] .ets-card-kind,.ets-listings[data-look=rows] .ets-card[data-pic] h3,.ets-listings[data-look=rows] .ets-card[data-pic] .ets-price{grid-column:1}
.ets-listings[data-look=rows] .ets-card-pic,.ets-listings[data-look=rows] .ets-card[data-wide] .ets-card-pic{grid-column:2;grid-row:1/span 3;align-self:start;aspect-ratio:1;min-height:0}
.ets-listings[data-look=rows] .ets-badge{top:auto;left:0;right:0;bottom:0;padding:3px 6px;text-align:center}
.ets-listings[data-look=rows] .ets-card-acts{margin-top:0}
@media(min-width:760px){.ets-listings[data-look=rows] .ets-card{padding:24px}.ets-listings[data-look=rows] .ets-card[data-pic]{grid-template-columns:minmax(0,1fr) 220px;column-gap:28px}.ets-listings[data-look=rows] .ets-card-pic,.ets-listings[data-look=rows] .ets-card[data-wide] .ets-card-pic{aspect-ratio:4/3}}
.ets-listings[data-look=rail] .ets-list{display:flex;gap:16px;overflow-x:auto;scroll-snap-type:x mandatory;margin:0 -20px;padding:4px 20px 14px;scrollbar-width:thin;-webkit-overflow-scrolling:touch}
.ets-listings[data-look=rail] .ets-card{flex:0 0 min(82vw,380px);scroll-snap-align:start;scroll-margin-left:20px}
@media(min-width:900px){.ets-listings[data-look=rail] .ets-list{margin:0 -40px;padding:4px 40px 14px}.ets-listings[data-look=rail] .ets-card{scroll-margin-left:40px}}
@media(max-width:520px){.ets-hd-cta{display:none}.ets-hero-btns .ets-btn{flex:1 1 auto}.ets-loc-btns .ets-btn{flex:1 1 auto}}
@media (prefers-reduced-motion:reduce){.ets-card-pic img,.ets-btn,.ets-faq summary::before{transition:none}}
`;
