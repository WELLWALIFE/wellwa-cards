"use client";
// "The Kitchen" — a whole-page design for a food business: sweet shop, bakery, caterer, restaurant, dhaba, cafe (roadmap Phase 6,
// owner 30 Nov 2026: "Food पहले"). Written from what makes a food page work on a phone, no code, words or pictures of any real brand:
//   • appetite first: one big photograph of the food or the place, the name of the place, and "open now" when the hours say so;
//   • ordering is the goal: WhatsApp order, call and the way there within a thumb's reach, and a floating order button;
//   • the few dishes people come for as large photographs, then the whole menu as a printed card — name, dotted line, price,
//     tabs when the owner sorted the items into kinds;
//   • the place itself (photos of the kitchen and the room), a short word from the owner, what customers say, the hours and the
//     address, a few questions;
//   • warm cream paper, deep brown ink, one chilli-red accent; the heading face of the spec (a warm serif).
// Everything comes from the card (SiteContent + the items): a part with nothing to show is left out, no dish or number is made up.
//
// Slot names (lib/site-slots.ts; `data-slot`, lists numbered from 1): sections carry the PART of their `data-sec` — signature and
// menu → services, order → cta (as `order.*`, it shares the part with the closing band), kitchen → gallery, about, reviews → proof,
// visit, faq, talk → cta. Dishes are `item.<n>.*` with n the item's place among all the items (the same on every page).
import { HomeDrafts } from "@/components/site-adv/draft-host";
import { HomeParts } from "@/components/site-adv/home-parts";
import { CartAdd } from "@/components/site-adv/cart";
import { useContext, useMemo, useState, type ReactNode } from "react";
import { WholeHero } from "@/components/site-adv/hero-slides";
import type { Card } from "@/lib/types";
import { FOOD_SECTIONS, type AdvItem, type AdvancedSpec, type ShowroomParts, type ShowroomSection } from "@/lib/site-advanced";
import type { SiteContent } from "@/components/site-adv/content";
import type { AdvCtxPlus, AdvPageEntry } from "@/components/site-adv/nav";
import { HeadCta, MenuLinks } from "@/components/site-adv/nav";
import type { AdvRoute } from "@/components/site-adv/pages";
import { BannerPic, FootLine, HeadsCtx, HeroBadge, HeroBtns, HeroH, Photo, gallerySlot, pointsOf, useHeadWords } from "@/components/site-adv/shared";
import { itemButtonLabel } from "@/lib/site-catalog";
import { Icon } from "@/components/site-icons";
import { linkHref } from "@/components/link-icon";
import { cleanBannerPhoto } from "@/lib/site-quality";
import { partAttr } from "@/lib/design-parts";
import { SiteLegalLinks } from "@/components/site-legal-links";

/** The spec of the Kitchen design (the fixed template "<group>-kitchen": sweets-kitchen, dining-kitchen). */
export const isKitchen = (spec: AdvancedSpec): boolean => typeof spec.seed === "string" && /\|fix:[a-z]+-kitchen\b/.test(spec.seed);

type Props = { card: Card; c: SiteContent; x: AdvCtxPlus; items: AdvItem[]; route: AdvRoute; open: (slug: string) => void; logo: ReactNode; lang: ReactNode; fallback: ReactNode;
  /** The owner's order of the home sections and the hidden ones (editor → Sections; site-advanced.ts FOOD_SECTIONS). */
  parts?: ShowroomParts };

/** "+919024088376" → "+91 90240 88376"; anything else as written. */
const phoneText = (v?: string) => {
  const d = (v ?? "").replace(/[^\d+]/g, "");
  const m = /^(?:\+?91)?([6-9]\d{4})(\d{5})$/.exec(d);
  return m ? `+91 ${m[1]} ${m[2]}` : (v ?? "");
};
const imgsOf = (it: AdvItem) => [...(it.item.images ?? []), ...(it.item.imageUrl ? [it.item.imageUrl] : [])].filter((u, i, a) => u && a.indexOf(u) === i);
/** One line under a dish, never a paragraph. */
const oneLine = (s?: string) => {
  const t = (s ?? "").replace(/\s+/g, " ").trim();
  if (!t) return "";
  const first = t.split(/(?<=[.!?।])\s|\s[·|•]\s/)[0].replace(/[.।]$/, "");
  return first.length <= 80 ? first : `${first.slice(0, 76).replace(/\s+\S*$/, "")}…`;
};
/** "Kaju Katli — Diamond Cut" → ["Kaju Katli", "Diamond Cut"]: the menu prints the dish, the rest under it. */
const splitName = (n: string): [string, string] => {
  const m = /^(.{3,}?)\s+[—–-]\s+(.+)$/.exec(n.trim());
  return m ? [m[1], m[2]] : [n.trim(), ""];
};

function useKitchen(p: Props) {
  const { card, c, x, items, open } = p;
  const go = (slug?: string) => (e: React.MouseEvent) => { if (!slug) return; e.preventDefault(); open(slug); };
  const cat = x.pages.byRole("catalogue");
  const products = items.filter((i) => i.kind === "product");
  const seen = new Set<string>();
  const dishes = (products.length ? products : items).filter((i) => !i.twin && !i.item.sample).filter((i) => {
    const k = (i.item.name ?? "").trim().toLowerCase(); if (!k || seen.has(k)) return false; seen.add(k); return true;
  });
  const call = x.phone ? linkHref(x.phone.type, x.phone.value) : "";
  const map = x.mapLink?.value?.trim() || c.visit?.mapUrl || "";
  const ask = (what?: string) => x.waHref(what
    ? (x.hi ? `नमस्ते ${c.name}, मुझे "${what}" ऑर्डर करना है` : `Hi ${c.name}, I'd like to order "${what}"`)
    : (x.hi ? `नमस्ते ${c.name}, मुझे ऑर्डर देना है` : `Hi ${c.name}, I'd like to place an order`));
  const no = (it: AdvItem) => items.indexOf(it) + 1;
  // Photos, each once on the home page: the banner, then the dishes people come for, then the room, then the owner's word.
  const kinds = card.site?.photoKinds ?? {};
  const hero = cleanBannerPhoto(card, [c.hm.photo?.src, ...c.photos].filter((u) => !(u && kinds[u] === "poster")));
  const signature = dishes.filter((d) => imgsOf(d).length).slice(0, 3);
  const used = new Set<string>([...(hero ? [hero] : []), ...signature.map((d) => imgsOf(d)[0])]);
  const aboutPic = c.about?.image && !used.has(c.about.image) ? c.about.image : undefined;
  if (aboutPic) used.add(aboutPic);
  const shots = c.gallery.filter((g) => g.url && !used.has(g.url));
  // A dish's line, unless it is a pattern every dish carries with only its own name swapped in ("X from <shop> — good quality at a
  // fair price"): such a line says nothing about this dish, and under a menu of twelve it is noise.
  const bare = (it: AdvItem) => (it.item.desc ?? "").toLowerCase().split(splitName(it.item.name)[0].toLowerCase()).join("").replace(/\s+/g, " ").trim();
  const bares = dishes.map(bare).filter(Boolean);
  const pattern = new Set(bares.filter((b, i) => bares.indexOf(b) !== i));
  const lineOf = (it: AdvItem) => (pattern.has(bare(it)) ? "" : oneLine(it.item.desc)) || splitName(it.item.name)[1];
  return { card, c, x, go, cat, dishes, call, map, ask, no, hero, signature, aboutPic, shots, lineOf };
}
type S = ReturnType<typeof useKitchen>;

const OrderBtn = ({ s, label, what, cls = "kt-btn kt-btn-acc", track }: { s: S; label: string; what?: string; cls?: string; track: string }) =>
  s.x.wa ? <a className={cls} href={s.ask(what)} target="_blank" rel="noreferrer" onClick={() => s.x.track(track)}><Icon name="whatsapp" size={18} />{label}</a>
    : s.call ? <a className={cls} href={s.call} onClick={() => s.x.track(track)}><Icon name="phone" size={18} />{label}</a> : null;

/** A section's heading: the owner's own small label / heading / line for that section (site.heads) first, else the design's. */
function KtHead({ part, center = false, ...d }: { part: string; kicker?: string; title: string; line?: string; center?: boolean }) {
  const h = useHeadWords(part, d);
  return (<>
    {h.kicker && <p className={`kt-eyebrow${center ? " kt-c" : ""}`} data-slot={`${part}.kicker`}>{h.kicker}</p>}
    <h2 className={`kt-h2${center ? " kt-c" : ""}`} data-slot={`${part}.title`}>{h.title}</h2>
    {h.line && <p className={`kt-head-line${center ? " kt-c" : ""}`} data-slot={`${part}.lede`}>{h.line}</p>}
  </>);
}
/** A dish's Order button words: the owner's own (the item's, else the website's, site.catalog), else "Order"; words that name
 *  WhatsApp only on a WhatsApp button. */
const orderWords = (s: S, it: AdvItem) => {
  const ok = (t: string) => !!s.x.wa || !/whatsapp/i.test(t);
  const own = (it.item.ctaLabel ?? "").trim();
  const b = itemButtonLabel(s.card, own && ok(own) ? own : undefined, "");
  return b.own && ok(b.text) ? s.x.t(b.text) : s.x.ui("Order", "ऑर्डर");
};

/* ================= shell ================= */

function Header({ s, logo, lang }: { s: S; logo: ReactNode; lang: ReactNode }) {
  const { x, go } = s;
  const [openMenu, setOpen] = useState(false);
  const link = (e: AdvPageEntry, own?: string) => <a key={e.slug} href={e.href} onClick={(ev) => { setOpen(false); go(e.slug)(ev); }} data-on={x.pages.active === e.slug ? "" : undefined}>{own ? x.t(own) : e.owner ? x.t(e.label) : e.label}</a>;
  return (
    <header className="kt-hd">
      <div className="kt-wrap kt-hd-bar">
        <a className="kt-logo" href={x.hrefFor(x.pages.home)} onClick={go(x.pages.home)} data-slot="header.logo">{logo}</a>
        <nav className="kt-nav"><MenuLinks x={x} max={5} link={link} go={go} /></nav>
        <div className="kt-hd-r">
          <HeadCta x={x} go={go} base={x.wa ? "whatsapp" : "call"} cls="kt-btn kt-btn-acc kt-btn-sm" cls2="kt-btn kt-btn-line kt-btn-sm">
            {(x.wa || s.call) && <span className="kt-hd-cta" data-slot="header.cta"><OrderBtn s={s} label={x.ui("Order", "ऑर्डर")} cls="kt-btn kt-btn-acc kt-btn-sm" track="kt-hd-order" /></span>}</HeadCta>
          <button type="button" className="kt-round" onClick={() => setOpen(!openMenu)} aria-expanded={openMenu} aria-label={x.ui("Menu", "मेनू")}><Icon name="menu" size={18} /></button>
        </div>
      </div>
      {openMenu && (
        <div className="kt-menu">
          <a href={x.hrefFor(x.pages.home)} onClick={(ev) => { setOpen(false); go(x.pages.home)(ev); }}>{x.ui("Home", "होम")}</a>
          <MenuLinks x={x} all link={link} go={go} />
          <div className="kt-menu-lang">{lang}</div>
        </div>
      )}
    </header>
  );
}

function Footer({ s }: { s: S }) {
  const { c, x, go, card } = s;
  return (
    <footer className="kt-ft">
      <div className="kt-wrap kt-ft-in">
        <div>
          <p className="kt-ft-name" data-slot="header.name">{x.t(c.name)}</p>
          {c.visit?.address && <p className="kt-ft-line" data-slot="visit.address">{x.t(c.visit.address)}</p>}
          <FootLine className="kt-ft-line" blurb="" />
          {x.phone && <p className="kt-ft-line"><a className="kt-ft-tel" href={s.call} data-slot="contact.phone" onClick={() => x.track("kt-ft-call")}>{phoneText(x.phone.value)}</a></p>}
        </div>
        <nav className="kt-ft-nav">{x.pages.list.map((e) => <a key={e.slug} href={e.href} onClick={go(e.slug)}>{e.role === "home" ? x.ui("Home", "होम") : e.owner ? x.t(e.label) : e.label}</a>)}</nav>
      </div>
      <div className="kt-wrap kt-ft-bottom">© {new Date().getFullYear()} {x.t(c.name)}{card.seo?.city ? ` · ${x.t(card.seo.city)}` : ""}</div>
      <SiteLegalLinks card={card} href={x.hrefFor} ui={x.ui} gst className="kt-wrap" />
    </footer>
  );
}

/* ================= home ================= */

function OpenNow({ s }: { s: S }) {
  const o = s.c.hm.trust.open;
  if (!o) return null;
  return <span className="kt-open" data-state={o.state} data-ui=""><i aria-hidden="true" />{o.state === "open" ? s.x.ui("Open now", "अभी खुला है") : s.x.ui("Closed now", "अभी बंद है")}{o.until ? ` · ${o.until}` : ""}</span>;
}

function Hero({ s, look }: { s: S; look?: string }) {
  const { c, x, cat, go, hero } = s;
  const words = (<>
    <HeroBadge c={c} x={x} />
    {c.hm.kicker && <p className="kt-kicker" data-slot="hero.kicker">{x.t(c.hm.kicker)}</p>}
    <HeroH className="kt-h1" data-slot="hero.title">{x.t(c.hm.headline || c.name)}</HeroH>
    {c.hm.sub && <p className="kt-lede" data-slot="hero.sub">{x.t(c.hm.sub)}</p>}
    <HeroBtns c={c} x={x} className="kt-hero-btns" cls={["kt-btn kt-btn-acc", "kt-btn kt-btn-line"]}
      one={(l) => <OrderBtn key="1" s={s} label={l ?? (x.wa ? x.ui("Order on WhatsApp", "WhatsApp पर ऑर्डर") : x.ui("Call to order", "कॉल करके ऑर्डर"))} track="kt-hero-order" />}
      two={cat && s.dishes.length > 0 ? (l) => <a key="2" className="kt-btn kt-btn-line" data-slot="hero.cta2" href={cat.href} onClick={go(cat.slug)}>{l ?? x.ui("See the menu", "मेन्यू देखें")}</a> : null} />
    <OpenNow s={s} />
  </>);
  // The owner's look of the banner (lib/design-parts.ts, kitchen.hero): none = the words on the full photo; "split" = the photo in a
  // frame beside the words; "type" = large centred words under a small round photo. With no photo the words stand alone.
  if (!hero) return <section data-sec="hero" className="kt-hero kt-hero-plain" data-flat={look}><div className="kt-wrap kt-hero-txt">{words}</div></section>;
  return (
    <section data-sec="hero" className="kt-hero" data-look={look}>
      <div className="kt-hero-pic"><BannerPic c={c} src={hero} alt="" eager priority sizes={look === "type" ? "200px" : look === "split" ? "(min-width:900px) 580px, 100vw" : "100vw"} /></div>
      <div className="kt-wrap kt-hero-txt">{words}</div>
    </section>
  );
}

/** Ways to order, right under the banner: only the ones the owner has (WhatsApp, a phone, a map), and the facilities they wrote. */
function Order({ s }: { s: S }) {
  const { x, c } = s;
  const acts: { key: string; icon: "whatsapp" | "phone" | "directions"; label: string; sub: string; href: string; ext?: boolean }[] = [];
  if (x.wa) acts.push({ key: "wa", icon: "whatsapp", label: x.ui("WhatsApp order", "WhatsApp ऑर्डर"), sub: x.ui("Send the list, we confirm", "लिस्ट भेजें, हम पक्का करेंगे"), href: s.ask(), ext: true });
  if (s.call) acts.push({ key: "call", icon: "phone", label: x.ui("Call", "कॉल करें"), sub: phoneText(x.phone?.value), href: s.call });
  if (s.map) acts.push({ key: "map", icon: "directions", label: x.ui("Come over", "आइए"), sub: x.ui("Directions", "रास्ता देखें"), href: s.map, ext: true });
  if (acts.length < 2) return null;
  const notes = pointsOf(c, 4);
  return (
    <section data-sec="cta" className="kt-sec kt-order">
      <div className="kt-wrap">
        <KtHead center part="order" title={x.ui("Order your way", "जैसे चाहें, ऑर्डर करें")} />
        <div className="kt-order-row" data-n={acts.length}>
          {acts.map((a, i) => (
            <a key={a.key} className="kt-order-tile" data-slot={`order.${i + 1}.action`} href={a.href} {...(a.ext ? { target: "_blank", rel: "noreferrer" } : {})} onClick={() => x.track(`kt-order-${a.key}`)}>
              <span className="kt-order-ic"><Icon name={a.icon} size={20} /></span><b>{a.label}</b><small>{a.sub}</small>
            </a>
          ))}
        </div>
        {notes.length > 0 && <ul className="kt-notes">{notes.map((v) => <li key={v.n}><Icon name="check" size={16} strokeWidth={2.2} /><span data-slot={`about.${v.n}.point`}>{x.t(v.t)}</span></li>)}</ul>}
      </div>
    </section>
  );
}

/** The dishes people come for: up to three, each a large photograph with its name, a line and the price. */
function Signature({ s }: { s: S }) {
  const { x, go, signature } = s;
  if (!signature.length) return null;
  return (
    <section data-sec="services" className="kt-sec kt-sig">
      <div className="kt-wrap">
        <KtHead part="signature" kicker={x.ui("Made here, every day", "रोज़ यहीं बनता है")} title={x.ui("Most loved here", "यहाँ सबसे पसंदीदा")} />
        <div className="kt-sig-list" data-n={signature.length}>
          {signature.map((it, i) => {
            const n = s.no(it); const [name] = splitName(it.item.name); const line = s.lineOf(it);
            const price = (it.item.price ?? "").trim() || (it.item.mrp ?? "").trim();
            return (
              <article key={it.slug} className="kt-sig-card" data-big={i === 0 ? "" : undefined}>
                <a className="kt-sig-pic" href={x.hrefFor(it.slug)} onClick={go(it.slug)} aria-label={x.t(it.item.name)}>
                  <Photo src={imgsOf(it)[0]} alt={x.t(it.item.name)} slot={`item.${n}.photo`} sizes={i === 0 ? "(min-width:900px) 700px, 100vw" : "(min-width:900px) 460px, 100vw"} />
                  {it.item.badge && <span className="kt-badge" data-slot={`item.${n}.badge`}>{x.t(it.item.badge)}</span>}
                </a>
                <div className="kt-sig-txt">
                  <h3 data-slot={`item.${n}.name`}>{x.t(name)}</h3>
                  {line && <p data-slot={`item.${n}.line`}>{x.t(line)}</p>}
                  <div className="kt-sig-foot">
                    {price && <b className="kt-price" data-slot={`item.${n}.price`}>{price}</b>}
                    <span data-slot={`item.${n}.button`} style={{ display: "contents" }}><OrderBtn s={s} label={orderWords(s, it)} what={it.item.name} cls="kt-btn kt-btn-ink kt-btn-sm" track="kt-sig-order" /></span>
                    <CartAdd x={x} name={it.item.name} price={price} />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/** The whole menu as a printed card: name, a dotted line, the price; tabs when the owner sorted items into kinds. */
function Menu({ s, look }: { s: S; look?: string }) {
  const { x, c, cat, go, dishes } = s;
  const kindsOf = useMemo(() => {
    const m = new Map<string, number>();
    for (const d of dishes) { const k = (d.item.category ?? "").trim(); if (k) m.set(k, (m.get(k) ?? 0) + 1); }
    return [...m.keys()];
  }, [dishes]);
  const [tab, setTab] = useState("");
  if (dishes.length < 2) return null;
  const tabs = kindsOf.length >= 2 ? kindsOf : [];
  const other = x.ui("More", "और");
  const kindOf = (d: AdvItem) => (d.item.category ?? "").trim() || other;
  const allTabs = tabs.length && dishes.some((d) => !(d.item.category ?? "").trim()) ? [...tabs, other] : tabs;
  const shown = (tab ? dishes.filter((d) => kindOf(d) === tab) : dishes).slice(0, c.offerings?.home ?? 14);
  const priced = dishes.some((d) => (d.item.price ?? d.item.mrp ?? "").trim());
  return (
    <section data-sec="services" className="kt-sec kt-menu-sec" id="kt-menu" data-look={look}>
      <div className="kt-wrap kt-narrow">
        <div className="kt-card">
          <KtHead center part="services" title={x.t(c.offerings?.title || "") || (priced ? x.ui("Menu & prices", "मेन्यू और दाम") : x.ui("The menu", "मेन्यू"))} />
          {allTabs.length > 0 && (
            <div className="kt-tabs" role="tablist" data-ui="">
              <button type="button" role="tab" aria-selected={!tab} onClick={() => setTab("")}>{x.ui("All", "सब")}</button>
              {allTabs.map((k) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{x.t(k)}</button>)}
            </div>
          )}
          <ul className="kt-rows">
            {shown.map((it) => {
              const n = s.no(it); const [name] = splitName(it.item.name); const line = s.lineOf(it);
              const price = (it.item.price ?? "").trim(); const mrp = (it.item.mrp ?? "").trim();
              return (
                <li key={it.slug} className="kt-row">
                  <a href={x.hrefFor(it.slug)} onClick={go(it.slug)} className="kt-row-main">
                    <span className="kt-row-name" data-slot={`item.${n}.name`}>{x.t(name)}</span>
                    {(price || mrp) && <span className="kt-dots" aria-hidden="true" />}
                    {(price || mrp) && <span className="kt-row-price" data-slot={`item.${n}.price`}>{price || mrp}{price && mrp && mrp !== price ? <s>{mrp}</s> : null}</span>}
                  </a>
                  {line && <p className="kt-row-line" data-slot={`item.${n}.line`}>{x.t(line)}</p>}
                  <CartAdd x={x} name={it.item.name} price={price || mrp} />
                </li>
              );
            })}
          </ul>
          <div className="kt-menu-foot">
            <span data-slot="cta.action" style={{ display: "contents" }}><OrderBtn s={s} label={x.ui("Order on WhatsApp", "WhatsApp पर ऑर्डर")} track="kt-menu-order" /></span>
            {cat && dishes.length > shown.length && <a className="kt-btn kt-btn-line" data-ui="" href={cat.href} onClick={go(cat.slug)}>{x.ui(`Full menu (${dishes.length})`, `पूरा मेन्यू (${dishes.length})`)}</a>}
          </div>
        </div>
      </div>
    </section>
  );
}

/** The food and the place: a mosaic, the first photo large. */
function KitchenPhotos({ s }: { s: S }) {
  const { c, x, shots } = s;
  if (shots.length < 3) return null;
  const urls = shots.map((g) => g.url);
  const max = Math.min(shots.length, x.galleryMax ?? 5);
  const list = shots.slice(0, max >= 5 ? 5 : 3);
  return (
    <section data-sec="gallery" className="kt-sec">
      <div className="kt-wrap">
        <KtHead part="gallery" title={x.ui("From our kitchen", "हमारी रसोई से")} />
        <div className="kt-mosaic" data-n={list.length}>
          {list.map((g, i) => <button key={g.url} type="button" className="kt-mosaic-pic" onClick={() => x.zoom(urls, i, g.label)} aria-label={g.label || `${x.ui("Photo", "फ़ोटो")} ${i + 1}`}><Photo src={g.url} alt={g.label} slot={gallerySlot(c, g.url)} sizes={i === 0 ? "(min-width:900px) 600px, 100vw" : "(min-width:900px) 300px, 50vw"} /></button>)}
        </div>
      </div>
    </section>
  );
}

function About({ s }: { s: S }) {
  const { c, x, aboutPic } = s;
  const paras = c.about?.paras ?? [];
  if (!paras.length) return null;
  const facts = c.facts.slice(0, 3);
  return (
    <section data-sec="about" className="kt-sec kt-about">
      <div className="kt-wrap kt-about-in" data-pic={aboutPic ? "" : undefined}>
        {aboutPic && <div className="kt-about-pic"><Photo src={aboutPic} alt="" slot="about.photo" sizes="(min-width:900px) 480px, 100vw" /></div>}
        <div>
          <KtHead part="about" kicker={x.ui("Our story", "हमारी कहानी")} title={x.t(c.about?.title || x.ui(`About ${c.name}`, `${c.name} के बारे में`))} />
          {paras.slice(0, 2).map((p, i) => <p key={i} className="kt-about-p" data-slot={`about.${i + 1}.text`}>{x.t(p)}</p>)}
          {facts.length > 0 && <div className="kt-facts">{facts.map((f, i) => <div key={i} data-slot={`trust.${i + 1}.item`}><b>{x.t(f.value)}</b><span>{x.t(f.label)}</span></div>)}</div>}
        </div>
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
    <section data-sec="proof" className="kt-sec kt-revs-sec">
      <div className="kt-wrap">
        <KtHead center part="proof" title={c.reviews.total >= 3 && !avgOff ? x.ui(`${c.reviews.avg.toFixed(1)}★ from ${c.reviews.total} guests`, `${c.reviews.total} ग्राहकों से ${c.reviews.avg.toFixed(1)}★`) : x.ui("What guests say", "ग्राहक क्या कहते हैं")} />
        <div className="kt-revs">{revs.slice(0, 3).map((r, i) => <figure key={i} className="kt-rev"><blockquote data-slot={`review.${i + 1}.text`}>{x.t(r.text)}</blockquote><figcaption data-slot={`review.${i + 1}.name`}>{r.name}</figcaption></figure>)}</div>
      </div>
    </section>
  );
}

function Visit({ s }: { s: S }) {
  const { c, x } = s;
  const v = c.visit;
  if (!v?.address && !(v?.hours ?? []).length) return null;
  return (
    <section data-sec="visit" className="kt-sec">
      <div className="kt-wrap">
        <div className="kt-visit">
          <div>
            <KtHead part="visit" title={x.ui("Come and eat", "आइए, खाइए")} />
            {v?.address && <p className="kt-visit-line" data-slot="visit.address"><Icon name="pin" size={18} />{x.t(v.address)}</p>}
            <OpenNow s={s} />
          </div>
          {(v?.hours ?? []).length > 0 && (
            <dl className="kt-hours">{(v?.hours ?? []).slice(0, 7).map((h, i) => <div key={i} data-slot={`visit.${i + 1}.hours`}><dt>{x.t(h.day)}</dt><dd>{x.t(h.time)}</dd></div>)}</dl>
          )}
          <div className="kt-visit-btns">
            {s.map && <a className="kt-btn kt-btn-ink" data-slot="visit.map" href={s.map} target="_blank" rel="noreferrer" onClick={() => x.track("kt-visit-map")}><Icon name="directions" size={18} />{x.ui("Get directions", "रास्ता देखें")}</a>}
            {s.call && <a className="kt-btn kt-btn-line" data-slot="contact.phone" href={s.call} onClick={() => x.track("kt-visit-call")}><Icon name="phone" size={18} />{phoneText(x.phone?.value)}</a>}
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
    <section data-sec="faq" className="kt-sec">
      <div className="kt-wrap kt-narrow">
        <KtHead center part="faq" title={x.ui("Good to know", "जानने लायक")} />
        <div className="kt-faq">{c.faq.slice(0, 6).map((f, i) => <details key={i}><summary data-slot={`faq.${i + 1}.q`}>{x.t(f.q)}</summary><p data-slot={`faq.${i + 1}.a`}>{x.t(f.a)}</p></details>)}</div>
      </div>
    </section>
  );
}

function Talk({ s }: { s: S }) {
  const { c, x } = s;
  const h = useHeadWords("cta", { title: x.ui("Hungry? Order now.", "भूख लगी? अभी ऑर्डर करें।"), line: x.ui(`${c.name} takes orders on WhatsApp and phone.`, `${c.name} WhatsApp और फ़ोन पर ऑर्डर लेते हैं।`) });
  if (!x.wa && !s.call) return null;
  return (
    <section data-sec="cta" className="kt-sec">
      <div className="kt-wrap">
        <div className="kt-talk">
          {h.kicker && <p className="kt-talk-k" data-slot="cta.kicker">{h.kicker}</p>}
          <h2 data-slot="cta.title">{h.title}</h2>
          <p data-slot="cta.lede">{h.line}</p>
          <div className="kt-talk-btns" data-slot="cta.action">
            <OrderBtn s={s} label={x.wa ? x.ui("Order on WhatsApp", "WhatsApp पर ऑर्डर") : x.ui("Call to order", "कॉल करके ऑर्डर")} cls="kt-btn kt-btn-cream" track="kt-talk-order" />
            {x.wa && s.call && <a className="kt-btn kt-btn-ghost" data-slot="contact.phone" href={s.call} onClick={() => x.track("kt-talk-call")}><Icon name="phone" size={18} />{x.ui("Call now", "अभी कॉल करें")}</a>}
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
    order: <Order s={s} />, signature: <Signature s={s} />, menu: <Menu s={s} look={partAttr("kitchen", parts, "menu")} />, kitchen: <KitchenPhotos s={s} />, about: <About s={s} />,
    reviews: <Reviews s={s} />, visit: <Visit s={s} />, faq: <Faq s={s} />, talk: <Talk s={s} />,
  };
  return (<><WholeHero c={s.c} x={s.x} photo={s.hero} draw={(c, hero) => <Hero s={{ ...s, c, hero }} look={partAttr("kitchen", parts, "hero")} />} /><HomeParts list={FOOD_SECTIONS} parts={parts} draw={draw} inner="kt-inner" /></>);
}

export function KitchenSite(props: Props) {
  const s = useKitchen(props);
  const { route, fallback } = props;
  const parts = props.parts ?? {};
  const body: ReactNode = route.kind === "home" ? <Home s={s} parts={parts} /> : fallback;
  return (
    <div className="kt">
      <Header s={s} logo={props.logo} lang={props.lang} />
      <main id="adv-main" tabIndex={-1} key={route.kind === "item" ? route.item.slug : route.kind === "page" ? route.entry.slug : "home"} className={route.kind === "home" ? "" : "kt-inner"}>{body}<HomeDrafts /></main>
      <Footer s={s} />
      {(s.x.wa || s.call) && <a className="kt-float" href={s.x.wa ? s.ask() : s.call} {...(s.x.wa ? { target: "_blank", rel: "noreferrer" } : {})} aria-label={s.x.ui("Order", "ऑर्डर")} onClick={() => s.x.track("kt-float")}><Icon name={s.x.wa ? "whatsapp" : "phone"} size={22} /><span>{s.x.ui("Order", "ऑर्डर")}</span></a>}
    </div>
  );
}

export const KITCHEN_CSS = `
.kt{--bg:#fbf5ec;--paper:#fffaf2;--ink:#2b1b12;--mu:#76604f;--ln:#eadcc8;--acc:#b23a17;--acc-ink:#fff;--leaf:#2f6b3a;--r:18px;background:var(--bg);color:var(--ink);font-family:var(--font-text);font-size:16px;line-height:1.55;overflow-x:clip}
:where(.kt) a{color:inherit;text-decoration:none}
:where(.kt) button{font:inherit;background:none;border:0;cursor:pointer;color:inherit}
.kt-wrap{max-width:1160px;margin:0 auto;padding:0 20px}
.kt-narrow{max-width:820px}
.kt-c{text-align:center}
.kt-hd{position:sticky;top:0;z-index:40;background:rgba(251,245,236,.94);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border-bottom:1px solid var(--ln)}
.kt-hd-bar{display:flex;align-items:center;gap:16px;height:64px}
.kt-logo{display:flex;align-items:center;min-width:0;max-width:52%;font-family:var(--font-display);font-size:20px;font-weight:700}
.kt-logo img{max-height:44px;width:auto}
.kt-nav{display:none;gap:22px;margin-left:auto;font-weight:600;font-size:15px}
.kt-nav a{padding:10px 0;border-bottom:2px solid transparent}
.kt-nav a[data-on]{border-color:var(--acc)}
.kt-hd-r{display:flex;align-items:center;gap:8px;margin-left:auto}
.kt-round{width:44px;height:44px;border-radius:999px;display:grid;place-items:center;border:1px solid var(--ln);background:var(--paper)}
.kt-menu{border-top:1px solid var(--ln);padding:8px 20px 16px;display:grid;gap:2px;background:var(--bg)}
.kt-menu a{padding:12px 4px;font-weight:600;border-bottom:1px solid var(--ln)}
.kt-menu-lang{padding-top:12px}
@media(min-width:900px){.kt-nav{display:flex}.kt-hd-r{margin-left:16px}}
.kt-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:48px;padding:0 22px;border-radius:var(--rb,999px);font-weight:700;font-size:16px;white-space:nowrap;transition:transform .15s,background .15s}
.kt-btn:active{transform:scale(.98)}
.kt-btn-sm{min-height:44px;padding:0 16px;font-size:15px}
.kt-btn-acc{background:var(--acc);color:var(--acc-ink)}
.kt-btn-ink{background:var(--ink);color:#fff}
.kt-btn-line{border:1.5px solid currentColor}
.kt-btn-cream{background:var(--paper);color:var(--ink)}
.kt-btn-ghost{border:1.5px solid rgba(255,255,255,.6);color:#fff}
.kt-hero{position:relative;min-height:min(84vh,700px);display:flex;align-items:flex-end;color:#fff;background:#2b1b12}
.kt-hero-pic{position:absolute;inset:0}
.kt-hero-pic img{width:100%;height:100%;object-fit:cover}
.kt-hero-pic::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(20,10,4,.1) 0%,rgba(20,10,4,.25) 40%,rgba(20,10,4,.82) 100%)}
.kt-hero-txt{position:relative;width:100%;padding-top:96px;padding-bottom:48px}
.kt-hero-plain{min-height:0;background:var(--paper);color:var(--ink);border-bottom:1px solid var(--ln)}
.kt-hero-plain .kt-hero-txt{padding-top:64px;padding-bottom:56px;text-align:center}
.kt-hero-plain .kt-hero-btns{justify-content:center}
.kt-kicker{font-size:14px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;opacity:.9;margin:0 0 10px}
.kt-kicker:lang(hi){letter-spacing:0;text-transform:none}
.kt-h1{font-family:var(--font-display);font-size:clamp(38px,8vw,76px);line-height:1.04;letter-spacing:-.01em;margin:0;max-width:16ch;font-weight:700}
.kt-hero-plain .kt-h1{margin:0 auto}
.kt-lede{font-size:clamp(17px,2.2vw,20px);margin:16px 0 0;max-width:40ch;opacity:.95}
.kt-hero-plain .kt-lede{margin:16px auto 0}
.kt-hero-btns{display:flex;flex-wrap:wrap;gap:10px;margin-top:26px}
.kt-hero .kt-btn-line{color:#fff;border-color:rgba(255,255,255,.75)}
.kt-hero-plain .kt-btn-line{color:var(--ink);border-color:var(--ink)}
.kt-open{display:inline-flex;align-items:center;gap:8px;margin-top:18px;font-size:15px;font-weight:600;padding:6px 14px 6px 10px;border-radius:999px;background:rgba(255,255,255,.16)}
.kt-hero-plain .kt-open,.kt-visit .kt-open{background:#efe4d2;color:var(--ink)}
.kt-open i{width:9px;height:9px;border-radius:9px;background:#e5a54a}
.kt-open[data-state=open] i{background:#45b05a;box-shadow:0 0 0 4px rgba(69,176,90,.25)}
.kt-sec{padding:64px 0}
.kt-h2{font-family:var(--font-display);font-size:clamp(28px,4.4vw,42px);line-height:1.12;margin:0 0 26px;font-weight:700}
.kt-eyebrow{color:var(--acc);font-weight:700;font-size:14px;letter-spacing:.08em;text-transform:uppercase;margin:0 0 8px}
.kt-eyebrow:lang(hi){letter-spacing:0;text-transform:none;font-size:15px}
.kt-order{padding:40px 0;background:var(--paper);border-bottom:1px solid var(--ln)}
.kt-head-line{margin:-16px 0 26px;font-size:17px;color:var(--mu)}
.kt-head-line:not(.kt-c){max-width:60ch}
.kt-head-line.kt-c{max-width:60ch;margin-left:auto;margin-right:auto}
.kt-visit .kt-head-line{margin:-6px 0 14px}
.kt-order .kt-h2{font-size:clamp(24px,3.4vw,30px);margin-bottom:20px}
.kt-order-row{display:grid;gap:12px;grid-template-columns:1fr}
@media(min-width:640px){.kt-order-row[data-n="2"]{grid-template-columns:1fr 1fr}.kt-order-row[data-n="3"]{grid-template-columns:1fr 1fr 1fr}}
.kt-order-tile{display:grid;grid-template-columns:auto 1fr;column-gap:14px;align-items:center;padding:16px 18px;border-radius:var(--r);background:var(--bg);border:1px solid var(--ln)}
.kt-order-tile b{font-size:17px}
.kt-order-tile small{grid-column:2;color:var(--mu);font-size:15px}
.kt-order-ic{grid-row:span 2;width:46px;height:46px;border-radius:999px;display:grid;place-items:center;background:var(--acc);color:#fff}
.kt-notes{list-style:none;display:flex;flex-wrap:wrap;justify-content:center;gap:8px 20px;margin:20px 0 0;padding:0;color:var(--mu);font-size:15px}
.kt-notes li{display:inline-flex;align-items:center;gap:6px}
.kt-notes svg{color:var(--leaf)}
.kt-sig-list{display:grid;gap:20px}
@media(min-width:900px){.kt-sig-list[data-n="3"]{grid-template-columns:1.5fr 1fr;grid-template-rows:auto auto}.kt-sig-list[data-n="3"] .kt-sig-card[data-big]{grid-row:span 2}.kt-sig-list[data-n="2"]{grid-template-columns:1fr 1fr}}
.kt-sig-card{background:var(--paper);border-radius:calc(var(--r) + 4px);overflow:hidden;border:1px solid var(--ln);display:flex;flex-direction:column}
.kt-sig-pic{position:relative;display:block;aspect-ratio:4/3;overflow:hidden;background:#efe4d2}
.kt-sig-card[data-big] .kt-sig-pic{aspect-ratio:4/3;flex:1}
.kt-sig-pic img{width:100%;height:100%;object-fit:cover;transition:transform .4s}
.kt-sig-pic:hover img{transform:scale(1.03)}
.kt-badge{position:absolute;top:12px;left:12px;background:var(--acc);color:#fff;font-weight:700;font-size:14px;padding:5px 12px;border-radius:999px}
.kt-sig-txt{padding:18px 20px 20px}
.kt-sig-txt h3{font-family:var(--font-display);font-size:24px;line-height:1.2;margin:0}
.kt-sig-txt p{margin:6px 0 0;color:var(--mu)}
.kt-sig-foot{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:14px;flex-wrap:wrap}
.kt-price{font-size:20px;color:var(--acc)}
.kt-menu-sec{background:linear-gradient(var(--bg),var(--bg))}
.kt-card{background:var(--paper);border:1px solid var(--ln);border-radius:calc(var(--r) + 6px);padding:36px 22px 28px;box-shadow:0 1px 0 var(--ln),0 18px 40px -24px rgba(43,27,18,.35);position:relative}
.kt-card::before{content:"";position:absolute;inset:8px;border:1px dashed var(--ln);border-radius:calc(var(--r) + 2px);pointer-events:none}
@media(min-width:700px){.kt-card{padding:48px 48px 36px}}
.kt-tabs{display:flex;gap:8px;overflow-x:auto;margin:-6px -4px 18px;padding:4px;scrollbar-width:none;position:relative}
.kt-tabs::-webkit-scrollbar{display:none}
.kt-tabs button{flex:none;min-height:44px;padding:0 18px;border-radius:var(--rb,999px);border:1px solid var(--ln);font-weight:600;background:var(--bg)}
.kt-tabs button[aria-selected=true]{background:var(--ink);color:#fff;border-color:var(--ink)}
.kt-rows{list-style:none;margin:0;padding:0;position:relative}
.kt-row{padding:14px 0;border-bottom:1px solid var(--ln)}
.kt-row:last-child{border-bottom:0}
.kt-row-main{display:flex;align-items:baseline;gap:10px}
.kt-row-name{font-weight:700;font-size:18px;min-width:0;overflow-wrap:anywhere}
.kt-dots{flex:1;min-width:18px;border-bottom:2px dotted #cdb89c;transform:translateY(-5px)}
.kt-row-price{font-weight:700;font-size:18px;color:var(--acc);white-space:nowrap}
.kt-row-price s{color:var(--mu);font-weight:500;font-size:15px;margin-left:6px}
.kt-row-line{margin:3px 0 0;color:var(--mu);font-size:15px}
.kt-menu-foot{display:flex;flex-wrap:wrap;gap:10px;justify-content:center;margin-top:24px;position:relative}
.kt-mosaic{display:grid;gap:10px;grid-template-columns:1fr 1fr}
.kt-mosaic-pic{display:block;padding:0;border-radius:var(--r);overflow:hidden;aspect-ratio:1;background:#efe4d2}
.kt-mosaic-pic:first-child{grid-column:span 2;aspect-ratio:16/10}
.kt-mosaic-pic img{width:100%;height:100%;object-fit:cover}
@media(min-width:900px){.kt-mosaic[data-n="5"]{grid-template-columns:2fr 1fr 1fr;grid-template-rows:1fr 1fr}.kt-mosaic[data-n="5"] .kt-mosaic-pic:first-child{grid-column:auto;grid-row:span 2;aspect-ratio:auto}.kt-mosaic[data-n="3"]{grid-template-columns:2fr 1fr;grid-template-rows:1fr 1fr}.kt-mosaic[data-n="3"] .kt-mosaic-pic:first-child{grid-column:auto;grid-row:span 2;aspect-ratio:auto}}
.kt-about{background:var(--paper);border-block:1px solid var(--ln)}
.kt-about-in{display:grid;gap:28px;align-items:center}
@media(min-width:900px){.kt-about-in[data-pic]{grid-template-columns:5fr 6fr;gap:56px}}
.kt-about-pic{border-radius:calc(var(--r) + 6px);overflow:hidden;aspect-ratio:4/5;max-height:560px}
.kt-about-pic img{width:100%;height:100%;object-fit:cover}
.kt-about-p{margin:0 0 14px;font-size:17px;max-width:60ch}
.kt-facts{display:flex;flex-wrap:wrap;gap:12px 32px;margin-top:22px}
.kt-facts div{display:grid}
.kt-facts b{font-family:var(--font-display);font-size:30px;color:var(--acc);line-height:1.1}
.kt-facts span{color:var(--mu);font-size:15px}
.kt-revs{display:grid;gap:16px}
@media(min-width:900px){.kt-revs{grid-template-columns:repeat(3,1fr)}}
.kt-rev{margin:0;padding:24px;border-radius:var(--r);background:var(--paper);border:1px solid var(--ln)}
.kt-rev blockquote{margin:0;font-size:17px}
.kt-rev blockquote::before{content:"“";display:block;font-family:var(--font-display);font-size:48px;line-height:.6;color:var(--acc);margin-bottom:8px}
.kt-rev figcaption{margin-top:14px;font-weight:700;color:var(--mu);font-size:15px}
.kt-visit{display:grid;gap:24px;padding:28px 22px;border-radius:calc(var(--r) + 6px);background:var(--paper);border:1px solid var(--ln)}
@media(min-width:900px){.kt-visit{grid-template-columns:1.2fr 1fr;padding:40px 44px}.kt-visit-btns{grid-column:1/-1}}
.kt-visit .kt-h2{margin-bottom:14px}
/* the space under a heading (the shared reset is stronger than one class) */
.site .kt .kt-h2{margin-bottom:26px}.site .kt .kt-order .kt-h2{margin-bottom:20px}.site .kt .kt-visit .kt-h2{margin-bottom:14px}
.kt-visit-line{display:flex;gap:10px;align-items:flex-start;margin:0;font-size:17px}
.kt-visit-line svg{flex:none;margin-top:3px;color:var(--acc)}
.kt-hours{margin:0;display:grid;gap:0;align-self:start}
.kt-hours div{display:flex;justify-content:space-between;gap:16px;padding:10px 0;border-bottom:1px dashed var(--ln)}
.kt-hours dt{font-weight:600}
.kt-hours dd{margin:0;color:var(--mu);text-align:right}
.kt-visit-btns{display:flex;flex-wrap:wrap;gap:10px}
.kt-faq details{border-bottom:1px solid var(--ln);padding:4px 0}
.kt-faq summary{cursor:pointer;list-style:none;padding:14px 32px 14px 0;font-weight:700;font-size:17px;position:relative;min-height:44px}
.kt-faq summary::-webkit-details-marker{display:none}
.kt-faq summary::after{content:"+";position:absolute;right:4px;top:10px;font-size:24px;color:var(--acc)}
.kt-faq details[open] summary::after{content:"–"}
.kt-faq p{margin:0 0 16px;color:var(--mu)}
.kt-talk{background:var(--acc);color:#fff;border-radius:calc(var(--r) + 10px);padding:44px 24px;text-align:center;background-image:radial-gradient(circle at 15% 20%,rgba(255,255,255,.12) 0 2px,transparent 3px),radial-gradient(circle at 80% 70%,rgba(255,255,255,.1) 0 2px,transparent 3px);background-size:38px 38px,46px 46px}
.kt-talk h2{font-family:var(--font-display);font-size:clamp(30px,5vw,48px);line-height:1.1;margin:0}
.kt-talk p{margin:12px auto 0;max-width:46ch;opacity:.95}
.kt-talk .kt-talk-k{margin:0 0 10px;font-size:15px;font-weight:700;opacity:1}
.kt-talk-btns{display:flex;flex-wrap:wrap;gap:10px;justify-content:center;margin-top:24px}
.kt-ft{background:var(--ink);color:#f3e6d4;padding:36px 0 24px;margin-top:24px}
@media(max-width:899px){.kt-ft{padding-bottom:84px}}
.kt-ft-in{display:grid;gap:24px}
@media(min-width:900px){.kt-ft-in{grid-template-columns:1fr 1fr}}
.kt-ft-name{font-family:var(--font-display);font-size:26px;margin:0 0 8px;color:#fff}
.kt-ft-line{margin:4px 0;opacity:.85}
.kt-ft-tel{display:inline-flex;align-items:center;min-height:44px;font-weight:700;color:#fff}
.kt-ft-nav{display:flex;flex-wrap:wrap;gap:0 18px;align-content:flex-start}
.kt-ft-nav a{display:flex;align-items:center;min-height:44px;opacity:.9}
@media(max-width:599px){.kt-ft-nav{display:grid;grid-template-columns:1fr 1fr}}
.kt-ft-bottom{margin-top:28px;padding-top:18px;border-top:1px solid rgba(255,255,255,.15);font-size:14px;opacity:.75}
.kt-float{position:fixed;right:16px;bottom:16px;z-index:45;display:inline-flex;align-items:center;gap:8px;min-height:52px;padding:0 20px 0 16px;border-radius:var(--rb,999px);background:var(--acc);color:#fff;font-weight:700;box-shadow:0 10px 26px var(--acc-sh,rgba(120,30,5,.35))}
/* Above the chat button (card-chat.tsx), which sits bottom right on a wide screen. */
@media(min-width:1100px){.site:has(> .shadow-float) .kt-float{bottom:84px}}
.kt-inner{padding:28px 0 40px}
/* The owner's looks (lib/design-parts.ts): the banner "split" / "type", the menu "board" / "tiles". No attribute = the first look. */
.kt-hero[data-look=split],.kt-hero[data-look=type]{min-height:0;background:var(--paper);color:var(--ink);border-bottom:1px solid var(--ln)}
.kt-hero[data-look=split] .kt-hero-pic,.kt-hero[data-look=type] .kt-hero-pic{position:relative;inset:auto;overflow:hidden}
.kt-hero[data-look=split] .kt-hero-pic::after,.kt-hero[data-look=type] .kt-hero-pic::after{display:none}
.kt-hero[data-look=split] .kt-btn-line,.kt-hero[data-look=type] .kt-btn-line{color:var(--ink);border-color:var(--ink)}
.kt-hero[data-look=split] .kt-open,.kt-hero[data-look=type] .kt-open{background:#efe4d2;color:var(--ink)}
.kt-hero[data-look=split] .kt-kicker,.kt-hero[data-look=type] .kt-kicker{color:var(--acc);opacity:1}
.kt-hero[data-look=split]{display:grid;padding-top:16px}
.kt-hero[data-look=split] .kt-hero-pic{margin:0 16px;border-radius:calc(var(--r) + 6px);aspect-ratio:4/3}
.kt-hero[data-look=split] .kt-hero-txt{padding-top:28px;padding-bottom:44px}
@media(min-width:900px){.kt-hero[data-look=split]{grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:center;gap:48px;padding:48px max(20px,calc((100% - 1160px)/2 + 20px))}.kt-hero[data-look=split] .kt-hero-pic{order:2;margin:0;aspect-ratio:4/5;max-height:600px}.kt-hero[data-look=split] .kt-hero-txt{padding:0;margin:0;max-width:none}}
.kt-hero[data-look=type]{display:block;padding-top:36px;text-align:center}
.kt-hero[data-look=type] .kt-hero-pic{width:min(46vw,200px);aspect-ratio:1;margin:0 auto;border-radius:999px;border:6px solid var(--bg);box-shadow:0 0 0 1px var(--ln)}
.kt-hero[data-look=type] .kt-hero-txt{padding-top:24px;padding-bottom:52px}
.kt-hero[data-look=type] .kt-h1{margin:0 auto;font-size:clamp(40px,9vw,88px)}
.kt-hero[data-look=type] .kt-lede{margin:16px auto 0}
.kt-hero[data-look=type] .kt-hero-btns{justify-content:center}
.kt-hero-plain[data-flat=split] .kt-hero-txt{text-align:left}
.kt-hero-plain[data-flat=split] .kt-h1,.kt-hero-plain[data-flat=split] .kt-lede{margin-left:0}
.kt-hero-plain[data-flat=split] .kt-hero-btns{justify-content:flex-start}
.kt-menu-sec[data-look] .kt-narrow{max-width:1160px}
.kt-menu-sec[data-look=board] .kt-card{background:var(--ink);color:#f6ead9;border-color:var(--ink);box-shadow:none}
.kt-menu-sec[data-look=board] .kt-card::before{border-color:rgba(255,255,255,.22)}
.kt-menu-sec[data-look=board] .kt-row{border-color:rgba(255,255,255,.14)}
.kt-menu-sec[data-look=board] .kt-row-price{color:var(--acc-lt,#ffd9a0)}
.kt-menu-sec[data-look=board] .kt-row-price s,.kt-menu-sec[data-look=board] .kt-row-line{color:rgba(246,234,217,.75)}
.kt-menu-sec[data-look=board] .kt-dots{border-color:rgba(255,255,255,.3)}
.kt-menu-sec[data-look=board] .kt-tabs button{background:transparent;border-color:rgba(255,255,255,.3)}
.kt-menu-sec[data-look=board] .kt-tabs button[aria-selected=true]{background:var(--paper);color:var(--ink);border-color:var(--paper)}
@media(min-width:900px){.kt-menu-sec[data-look=board] .kt-rows{columns:2;column-gap:56px}.kt-menu-sec[data-look=board] .kt-row{break-inside:avoid}}
.kt-menu-sec[data-look=tiles] .kt-card{background:none;border:0;box-shadow:none;padding:0}
.kt-menu-sec[data-look=tiles] .kt-card::before{display:none}
.kt-menu-sec[data-look=tiles] .kt-c{text-align:left}
.kt-menu-sec[data-look=tiles] .kt-rows{display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;margin:0 -20px;padding:4px 20px 14px;scrollbar-width:thin;-webkit-overflow-scrolling:touch}
.kt-menu-sec[data-look=tiles] .kt-row,.kt-menu-sec[data-look=tiles] .kt-row:last-child{flex:0 0 min(72vw,260px);scroll-snap-align:start;scroll-margin-left:20px;display:flex;flex-direction:column;gap:6px;padding:18px;border:1px solid var(--ln);border-radius:var(--r);background:var(--paper)}
.kt-menu-sec[data-look=tiles] .kt-row-main{flex-direction:column;align-items:flex-start;gap:6px}
.kt-menu-sec[data-look=tiles] .kt-dots{display:none}
.kt-menu-sec[data-look=tiles] .kt-row-price{font-size:20px}
.kt-menu-sec[data-look=tiles] .kt-menu-foot{justify-content:flex-start;margin-top:14px}
@media(max-width:520px){.kt-sec{padding:48px 0}.kt-hd-cta{display:none}.kt-hero-btns .kt-btn{flex:1 1 auto}}
@media (prefers-reduced-motion:reduce){.kt-sig-pic img,.kt-btn{transition:none}}
`;
