"use client";
// "The Desk" — a whole-page design for a service business: electrician, plumber, AC repair, cleaning, printing, CA, lawyer,
// insurance, IT / digital agency, photographer, event decorator, travel agent (roadmap Phase 6). Written from what makes a
// "get it done" page work on a phone, no code, words or pictures of any real brand:
//   • the job first: what you do, in big type, and a call / WhatsApp for a price within a thumb's reach — the page stands without a
//     single photograph (most service owners have none): the banner's right side is the direct line, not a picture, when there is none;
//   • the services as a rate sheet: a numbered list with hairlines, the owner's rate ("from ₹…") only when the owner wrote one;
//   • "ask for a price" as two taps — the work and the area — that write the WhatsApp message for the visitor;
//   • where the owner works, how a job goes (the owner's steps), why them (the owner's facts only), the work in photos when there
//     are any, reviews, questions, the address and hours;
//   • dark ink, one amber working colour, a fine grid like a drawing sheet; a booking sheet (BookTime) for the trades people book
//     a time with (CA, lawyer, insurance, photographer, agency, travel).
// Everything comes from the card (SiteContent + the items): a part with nothing to show is left out; no year, job count,
// certificate, response time, price or review is made up.
//
// Slot names (lib/site-slots.ts; `data-slot`, lists numbered from 1): sections carry the PART of their `data-sec` — services →
// services, quote → cta (as `quote.*`, it shares the part with the closing band), areas → visit (as `areas.*` / `visit.<n>.area`),
// steps → process, why → trust, work → gallery, about, reviews → proof, visit, faq, talk → cta. Services are `item.<n>.*` with n the
// item's place among all the items (the same on every page).
import { HomeDrafts } from "@/components/site-adv/draft-host";
import { HomeParts } from "@/components/site-adv/home-parts";
import { Fragment, useState, type ReactNode, useContext } from "react";
import { WholeHero } from "@/components/site-adv/hero-slides";
import type { Card } from "@/lib/types";
import { partAttr } from "@/lib/design-parts";
import { DESK_SECTIONS, type AdvItem, type AdvancedSpec, type ShowroomParts, type ShowroomSection } from "@/lib/site-advanced";
import type { SiteContent } from "@/components/site-adv/content";
import type { AdvCtxPlus, AdvPageEntry } from "@/components/site-adv/nav";
import { HeadCta, MenuLinks } from "@/components/site-adv/nav";
import type { AdvRoute } from "@/components/site-adv/pages";
import { BannerPic, FootLine, HeadsCtx, HeroBadge, HeroBtns, HeroH, Photo, gallerySlot, pointsOf, useHeadWords } from "@/components/site-adv/shared";
import { itemButtonLabel } from "@/lib/site-catalog";
import { Icon } from "@/components/site-icons";
import { linkHref } from "@/components/link-icon";
import { cleanBannerPhoto } from "@/lib/site-quality";
import { BookTime } from "@/components/site-adv/book-time";
import { SiteLegalLinks } from "@/components/site-legal-links";
import { priceText } from "@/lib/cart";

/** The spec of the Desk design (the fixed template "<group>-desk": homeservice-desk, advisory-desk, tech-desk, …). */
export const isDesk = (spec: AdvancedSpec): boolean => typeof spec.seed === "string" && /\|fix:[a-z]+-desk\b/.test(spec.seed);

type Props = { card: Card; c: SiteContent; x: AdvCtxPlus; items: AdvItem[]; route: AdvRoute; open: (slug: string) => void; logo: ReactNode; lang: ReactNode; fallback: ReactNode;
  /** The owner's order of the home sections and the hidden ones (editor → Sections; site-advanced.ts DESK_SECTIONS). */
  parts?: ShowroomParts };

/** Trades people book a time with (a consultation, a shoot, a call): the booking sheet leads. The rest call first. */
const BOOKED = /^(ca|lawyer|insurance|finance|photography|event|it|travel)$/;
/** Trades where the visitor needs someone at the door now: the call leads. */
const URGENT = /^(electrician|plumber|cleaning|security|courier|ac|pest)/;

/** "+919024088376" → "+91 90240 88376"; anything else as written. */
const phoneText = (v?: string) => {
  const d = (v ?? "").replace(/[^\d+]/g, "");
  const m = /^(?:\+?91)?([6-9]\d{4})(\d{5})$/.exec(d);
  return m ? `+91 ${m[1]} ${m[2]}` : (v ?? "");
};
/** One line under a service, never a paragraph. */
const oneLine = (s?: string) => {
  const t = (s ?? "").replace(/\s+/g, " ").trim();
  if (!t) return "";
  const first = t.split(/(?<=[.!?।])\s|\s[·|•]\s/)[0].replace(/[.।]$/, "");
  return first.length <= 90 ? first : `${first.slice(0, 86).replace(/\s+\S*$/, "")}…`;
};
/** "Income Tax Return — Salaried / Pension" → ["Income Tax Return", "Salaried / Pension"]. */
const splitName = (n: string): [string, string] => {
  const m = /^(.{3,}?)\s+[—–-]\s+(.+)$/.exec(n.trim());
  return m ? [m[1], m[2]] : [n.trim(), ""];
};
/** A bare amount ("₹649", "1,599") reads "from ₹649"; a rate with its own words ("₹650 per metre", "on request") stays as written. */
const bareAmount = (p: string) => /^(?:₹|rs\.?)?\s*[\d,]+(?:\.\d+)?$/i.test(p.trim());
const withRupee = (p: string) => priceText(p); // Indian commas too ("₹1,25,000"), lib/cart.ts
/** "Serving Dharuhera +2" / "धारूहेड़ा में सेवा": the areas line the build adds to the highlights — the areas have their own section. */
const AREA_POINT = /serving|में सेवा|mein seva/i;

function useDesk(p: Props) {
  const { card, c, x, items, open } = p;
  const go = (slug?: string) => (e: React.MouseEvent) => { if (!slug) return; e.preventDefault(); open(slug); };
  const cat = x.pages.byRole("catalogue");
  const trade = card.seo?.categoryKey ?? "";
  const booked = BOOKED.test(trade);
  const urgent = URGENT.test(trade);
  const products = items.filter((i) => i.kind === "product");
  const services = items.filter((i) => i.kind === "service");
  const seen = new Set<string>();
  const jobs = (products.length ? products : services.length ? services : items).filter((i) => !i.twin && !i.item.sample).filter((i) => {
    const k = (i.item.name ?? "").trim().toLowerCase(); if (!k || seen.has(k)) return false; seen.add(k); return true;
  });
  const call = x.phone ? linkHref(x.phone.type, x.phone.value) : "";
  const map = x.mapLink?.value?.trim() || c.visit?.mapUrl || "";
  const ask = (what?: string) => x.waHref(what
    ? (x.hi ? `नमस्ते ${c.name}, मुझे "${what}" का दाम जानना है` : `Hi ${c.name}, I'd like a price for "${what}"`)
    : (x.hi ? `नमस्ते ${c.name}, मुझे एक काम का दाम जानना है` : `Hi ${c.name}, I'd like a quote for a job`));
  const no = (it: AdvItem) => items.indexOf(it) + 1;
  // The places the owner works: the city, then the areas the owner named (the city said once).
  const city = (c.city || card.seo?.city || "").trim();
  const areas = (card.seo?.areas ?? []).map((a) => (a ?? "").trim()).filter((a, i, l) => a && a.toLowerCase() !== city.toLowerCase() && l.findIndex((b) => (b ?? "").trim().toLowerCase() === a.toLowerCase()) === i).slice(0, 12);
  // Photos, each once on the home page: the banner, the About picture, then the work.
  const kinds = card.site?.photoKinds ?? {};
  const hero = cleanBannerPhoto(card, [c.hm.photo?.src, ...c.photos].filter((u) => !(u && kinds[u] === "poster")));
  const used = new Set<string>(hero ? [hero] : []);
  const aboutPic = c.about?.image && !used.has(c.about.image) ? c.about.image : undefined;
  if (aboutPic) used.add(aboutPic);
  // The services are a rate sheet without pictures, so a service's own photo is free for the work grid — but only once.
  const shots = c.gallery.filter((g, i, l) => g.url && !used.has(g.url) && l.findIndex((h) => h.url === g.url) === i);
  // A service's line, unless it is a pattern every service carries with only its own name swapped in: such a line says nothing.
  const bare = (it: AdvItem) => (it.item.desc ?? "").toLowerCase().split(splitName(it.item.name)[0].toLowerCase()).join("").replace(/\s+/g, " ").trim();
  const bares = jobs.map(bare).filter(Boolean);
  const pattern = new Set(bares.filter((b, i) => bares.indexOf(b) !== i));
  const lineOf = (it: AdvItem) => (pattern.has(bare(it)) ? "" : oneLine(it.item.desc)) || splitName(it.item.name)[1];
  return { card, c, x, go, cat, booked, urgent, jobs, call, map, ask, no, city, areas, hero, aboutPic, shots, lineOf };
}
type S = ReturnType<typeof useDesk>;

/** The main way to reach the owner, as a button: WhatsApp for a price, else a call. */
const AskBtn = ({ s, label, what, cls = "dk-btn dk-btn-acc", track }: { s: S; label: string; what?: string; cls?: string; track: string }) =>
  s.x.wa ? <a className={cls} href={s.ask(what)} target="_blank" rel="noreferrer" onClick={() => s.x.track(track)}><Icon name="whatsapp" size={18} />{label}</a>
    : s.call ? <a className={cls} href={s.call} onClick={() => s.x.track(track)}><Icon name="phone" size={18} />{label}</a> : null;
const CallBtn = ({ s, label, cls, track }: { s: S; label: string; cls: string; track: string }) =>
  s.call ? <a className={cls} href={s.call} onClick={() => s.x.track(track)}><Icon name="phone" size={18} />{label}</a> : null;
const Book = ({ s, cls, track, label }: { s: S; cls: string; track: string; label?: string }) =>
  <BookTime username={s.card.username} x={s.x} service={s.x.ui("Consultation", "परामर्श")} label={label ?? s.x.ui("Book a time", "समय बुक करें")} className={cls} onOpen={() => s.x.track(track)} />;

/** A section's head: the running number of the sheet (CSS counter, design), the heading, a line. `part`: the owner's own small
 *  label / heading / line for that section (site.heads) first. */
function Head({ part, dark, ...d }: { part: string; kicker?: string; title: string; line?: string; dark?: boolean }) {
  const h = useHeadWords(part, d);
  return (
    <div className="dk-head" data-dark={dark ? "" : undefined}>
      <span className="dk-no" aria-hidden="true" />
      {h.kicker && <p className="dk-head-k" data-slot={`${part}.kicker`}>{h.kicker}</p>}
      <h2 className="dk-h2" data-slot={`${part}.title`}>{h.title}</h2>
      {h.line && <p className="dk-lede" data-slot={`${part}.lede`}>{h.line}</p>}
    </div>
  );
}

/* ================= shell ================= */

function Header({ s, logo, lang }: { s: S; logo: ReactNode; lang: ReactNode }) {
  const { x, go } = s;
  const [openMenu, setOpen] = useState(false);
  const link = (e: AdvPageEntry, own?: string) => <a key={e.slug} href={e.href} onClick={(ev) => { setOpen(false); go(e.slug)(ev); }} data-on={x.pages.active === e.slug ? "" : undefined}>{own ? x.t(own) : e.owner ? x.t(e.label) : e.label}</a>;
  return (
    <header className="dk-hd">
      <div className="dk-wrap dk-hd-bar">
        <a className="dk-logo" href={x.hrefFor(x.pages.home)} onClick={go(x.pages.home)} data-slot="header.logo">{logo}</a>
        <nav className="dk-nav"><MenuLinks x={x} max={5} link={link} go={go} /></nav>
        <div className="dk-hd-r">
          <HeadCta x={x} go={go} base="call" cls="dk-hd-call" cls2="dk-btn dk-btn-line dk-btn-sm">
            {s.call && <a className="dk-hd-call" data-slot="header.cta" href={s.call} onClick={() => x.track("dk-hd-call")}><Icon name="phone" size={16} /><span>{phoneText(x.phone?.value)}</span></a>}</HeadCta>
          <button type="button" className="dk-sq" onClick={() => setOpen(!openMenu)} aria-expanded={openMenu} aria-label={x.ui("Menu", "मेनू")}><Icon name="menu" size={18} /></button>
        </div>
      </div>
      {openMenu && (
        <div className="dk-menu">
          <a href={x.hrefFor(x.pages.home)} onClick={(ev) => { setOpen(false); go(x.pages.home)(ev); }}>{x.ui("Home", "होम")}</a>
          <MenuLinks x={x} all link={link} go={go} />
          <div className="dk-menu-lang">{lang}</div>
        </div>
      )}
    </header>
  );
}

function Footer({ s }: { s: S }) {
  const { c, x, go, card } = s;
  return (
    <footer className="dk-ft">
      <div className="dk-wrap dk-ft-in">
        <div>
          <p className="dk-ft-name" data-slot="header.name">{x.t(c.name)}</p>
          {c.visit?.address && <p className="dk-ft-line" data-slot="visit.address">{x.t(c.visit.address)}</p>}
          <FootLine className="dk-ft-line" blurb="" />
          {s.call && <a className="dk-ft-phone" data-slot="contact.phone" href={s.call}>{phoneText(x.phone?.value)}</a>}
        </div>
        <nav className="dk-ft-nav">{x.pages.list.map((e) => <a key={e.slug} href={e.href} onClick={go(e.slug)}>{e.role === "home" ? x.ui("Home", "होम") : e.owner ? x.t(e.label) : e.label}</a>)}</nav>
      </div>
      <div className="dk-wrap dk-ft-bottom">© {new Date().getFullYear()} {x.t(c.name)}{card.seo?.city ? ` · ${x.t(card.seo.city)}` : ""}</div>
      <SiteLegalLinks card={card} href={x.hrefFor} ui={x.ui} gst className="dk-wrap" />
    </footer>
  );
}

/* ================= home ================= */

function OpenNow({ s }: { s: S }) {
  const o = s.c.hm.trust.open;
  if (!o) return null;
  return <span className="dk-open" data-state={o.state} data-ui=""><i aria-hidden="true" />{o.state === "open" ? s.x.ui("Open now", "अभी खुला है") : s.x.ui("Closed now", "अभी बंद है")}{o.until ? ` · ${o.until}` : ""}</span>;
}

/** The banner: the job in big type on the drawing sheet, the two ways to start, and on the right the banner photo — or, when the
 *  owner has none, the direct line (the number, open now, the first hours). */
function Hero({ s, look: chosen }: { s: S; look?: string }) {
  const { c, x, hero } = s;
  // The owner's look (lib/design-parts.ts, desk.hero): none = dark sheet, the photo beside the words; "cover" = the words on the full
  // photo (needs one: without a photo the first look stays); "light" = light paper, larger words, the photo as a wide band under them.
  const look = chosen === "cover" && !hero ? undefined : chosen;
  const hours = (c.visit?.hours ?? []).slice(0, 2);
  const primary = (l?: string) => s.booked ? <Book key="1" s={s} label={l} cls="dk-btn dk-btn-acc" track="dk-hero-book" />
    : s.urgent && s.call ? <CallBtn key="1" s={s} label={l ?? x.ui("Call now", "अभी कॉल करें")} cls="dk-btn dk-btn-acc" track="dk-hero-call" />
      : <AskBtn key="1" s={s} label={l ?? (x.wa ? x.ui("Get a quote on WhatsApp", "WhatsApp पर दाम पूछें") : x.ui("Call for a quote", "कॉल करके दाम पूछें"))} track="dk-hero-ask" />;
  const second = (s.booked || (s.urgent && s.call)) && x.wa
    ? (l?: string) => <a key="2" className="dk-btn dk-btn-line" data-slot="hero.cta2" href={s.ask()} target="_blank" rel="noreferrer" onClick={() => x.track("dk-hero-wa")}><Icon name="whatsapp" size={18} />{l ?? "WhatsApp"}</a>
    : !s.urgent && !s.booked && x.wa && s.call ? (l?: string) => <a key="2" className="dk-btn dk-btn-line" data-slot="hero.cta2" href={s.call} onClick={() => x.track("dk-hero-call")}><Icon name="phone" size={18} />{l ?? x.ui("Call", "कॉल करें")}</a> : null;
  const side = hero
    ? <div className="dk-hero-pic"><BannerPic c={c} src={hero} alt="" eager priority sizes={look ? "(min-width:1180px) 1100px, 100vw" : "(min-width:900px) 520px, 100vw"} /></div>
    : s.call || hours.length ? (
      <div className="dk-line">
        <p className="dk-line-k" data-ui="">{x.ui("Direct line", "सीधा नंबर")}</p>
        {s.call && <a className="dk-line-no" data-slot="contact.phone" href={s.call} onClick={() => x.track("dk-line-call")}>{phoneText(x.phone?.value)}</a>}
        <OpenNow s={s} />
        {hours.length > 0 && <dl className="dk-line-hours">{hours.map((h, i) => <div key={i} data-slot={`visit.${i + 1}.hours`}><dt>{x.t(h.day)}</dt><dd>{x.t(h.time)}</dd></div>)}</dl>}
        {s.city && <p className="dk-line-city" data-slot="visit.1.area"><Icon name="pin" size={16} />{x.t(s.city)}{s.areas.length ? <span data-ui="">{x.ui(` + ${s.areas.length} more ${s.areas.length === 1 ? "area" : "areas"}`, ` + ${s.areas.length} और इलाके`)}</span> : null}</p>}
      </div>
    ) : null;
  return (
    <section data-sec="hero" className="dk-hero" data-side={side ? "" : undefined} data-look={look}>
      <div className="dk-wrap dk-hero-in">
        <div className="dk-hero-txt">
          <HeroBadge c={c} x={x} />
          {c.hm.kicker && <p className="dk-kicker" data-slot="hero.kicker">{x.t(c.hm.kicker)}</p>}
          <HeroH className="dk-h1" data-slot="hero.title">{x.t(c.hm.headline || c.name)}</HeroH>
          {c.hm.sub && <p className="dk-sub" data-slot="hero.sub">{x.t(c.hm.sub)}</p>}
          <HeroBtns c={c} x={x} className="dk-hero-btns" cls={["dk-btn dk-btn-acc", "dk-btn dk-btn-line"]} one={primary} two={second} />
          {hero && <OpenNow s={s} />}
        </div>
        {side}
      </div>
    </section>
  );
}

/** The services as a rate sheet: number, name, one line, the owner's rate; a WhatsApp ask on each row. */
function Services({ s, look }: { s: S; look?: string }) {
  const { x, c, cat, go, jobs } = s;
  if (!jobs.length) return null;
  const shown = jobs.slice(0, c.offerings?.home ?? 8);
  const priced = jobs.some((d) => (d.item.price ?? d.item.mrp ?? "").trim());
  return (
    <section data-sec="services" className="dk-sec dk-svc" id="dk-services" data-look={look}>
      <div className="dk-wrap">
        <Head part="services" title={x.t(c.offerings?.title || "") || (priced ? x.ui("Services and rates", "सेवाएँ और रेट") : x.ui("What we do", "हम क्या करते हैं"))}
          line={x.wa || s.call ? x.ui("Tell us the job and ask the price for yours.", "अपना काम बताइए और उसका दाम पूछिए।") : undefined} />
        <ol className="dk-rates">
          {shown.map((it, i) => {
            const n = s.no(it); const [name] = splitName(it.item.name); const line = s.lineOf(it);
            const raw = (it.item.price ?? "").trim() || (it.item.mrp ?? "").trim();
            const price = raw ? withRupee(raw) : "";
            const from = price && bareAmount(price);
            return (
              <li key={it.slug} className="dk-rate">
                <span className="dk-rate-no" data-ui="">{String(i + 1).padStart(2, "0")}</span>
                <a className="dk-rate-main" href={x.hrefFor(it.slug)} onClick={go(it.slug)}>
                  <b data-slot={`item.${n}.name`}>{x.t(name)}</b>
                  {line && <span className="dk-rate-line" data-slot={`item.${n}.line`}>{x.t(line)}</span>}
                </a>
                {price && <span className="dk-rate-price">{from && !x.hi && <small data-ui="">{x.ui("from", "से")}</small>}<b data-slot={`item.${n}.price`}>{price}</b>{from && x.hi && <small data-ui="">से</small>}</span>}
                {(x.wa || s.call) && <a className="dk-rate-ask" href={x.wa ? s.ask(it.item.name) : s.call} {...(x.wa ? { target: "_blank", rel: "noreferrer" } : {})} aria-label={`${askWords(s, it)} ${x.t(name)}`} onClick={() => x.track("dk-rate-ask")}><Icon name={x.wa ? "whatsapp" : "phone"} size={18} /></a>}
              </li>
            );
          })}
        </ol>
        {cat && jobs.length > shown.length && <p className="dk-more" data-ui=""><a className="dk-btn dk-btn-line" href={cat.href} onClick={go(cat.slug)}>{x.ui(`All ${jobs.length} services`, `सभी ${jobs.length} सेवाएँ`)}<Icon name="arrow-right" size={16} /></a></p>}
      </div>
    </section>
  );
}

/** A row's ask button words (its label; the button is an icon): the owner's own (the item's, else the website's, site.catalog),
 *  else the design's; words that name WhatsApp only on a WhatsApp button. */
const askWords = (s: S, it: AdvItem) => {
  const ok = (t: string) => !!s.x.wa || !/whatsapp/i.test(t);
  const own = (it.item.ctaLabel ?? "").trim();
  const b = itemButtonLabel(s.card, own && ok(own) ? own : undefined, "");
  return b.own && ok(b.text) ? `${s.x.t(b.text)}:` : s.x.ui("Ask about", "पूछें");
};

/** "Ask for a price" in two taps: the work and the area; the WhatsApp message is written for the visitor. */
function Quote({ s }: { s: S }) {
  const { x, c, jobs } = s;
  const [work, setWork] = useState("");
  const [area, setArea] = useState("");
  const places = [s.city, ...s.areas].filter(Boolean);
  const works = jobs.slice(0, 8);
  if (!x.wa || (works.length < 2 && places.length < 2)) return null;
  const text = x.hi
    ? `नमस्ते ${c.name}, मुझे दाम जानना है।${work ? `\nकाम: ${work}` : ""}${area ? `\nइलाका: ${area}` : ""}`
    : `Hi ${c.name}, I'd like a price.${work ? `\nWork: ${work}` : ""}${area ? `\nArea: ${area}` : ""}`;
  return (
    <section data-sec="cta" className="dk-sec dk-quote-sec">
      <div className="dk-wrap">
        <div className="dk-quote">
          <Head dark part="quote" title={x.ui("Ask for a price", "दाम पूछिए")} line={x.ui("Pick the work and your area — we reply on WhatsApp.", "काम और अपना इलाका चुनिए — हम WhatsApp पर जवाब देंगे।")} />
          {works.length >= 2 && (<>
            <p className="dk-quote-k" data-ui="">{x.ui("The work", "काम")}</p>
            <div className="dk-chips" role="radiogroup" aria-label={x.ui("The work", "काम")}>
              {works.map((it) => { const [name] = splitName(it.item.name); const v = x.t(name); return <button key={it.slug} type="button" role="radio" aria-checked={work === v} onClick={() => setWork(work === v ? "" : v)} data-slot={`item.${s.no(it)}.name`}>{v}</button>; })}
            </div>
          </>)}
          {places.length >= 2 && (<>
            <p className="dk-quote-k" data-ui="">{x.ui("Your area", "आपका इलाका")}</p>
            <div className="dk-chips" role="radiogroup" aria-label={x.ui("Your area", "आपका इलाका")}>
              {places.map((p, i) => { const v = x.t(p); return <button key={p} type="button" role="radio" aria-checked={area === v} onClick={() => setArea(area === v ? "" : v)} data-slot={`visit.${i + 1}.area`}>{v}</button>; })}
            </div>
          </>)}
          <div className="dk-quote-go"><a className="dk-btn dk-btn-acc" data-slot="quote.action" href={x.waHref(text)} target="_blank" rel="noreferrer" onClick={() => x.track("dk-quote-send")}><Icon name="whatsapp" size={18} />{x.ui("Send on WhatsApp", "WhatsApp पर भेजें")}</a></div>
        </div>
      </div>
    </section>
  );
}

/** Where the owner works: the city large, the areas as cells of the sheet. */
function Areas({ s }: { s: S }) {
  const { x } = s;
  // Its own section from four areas on; fewer go as one line in the address section (three names alone read as an empty band).
  if (!bigAreas(s)) return null;
  return (
    <section data-sec="visit" className="dk-sec">
      <div className="dk-wrap">
        <Head part="areas" title={x.ui("Where we work", "हम कहाँ काम करते हैं")} />
        <ul className="dk-areas">
          <li className="dk-area-main" data-slot="visit.1.area"><Icon name="pin" size={18} />{x.t(s.city)}</li>
          {s.areas.map((a, i) => <li key={a} data-slot={`visit.${i + 2}.area`}>{x.t(a)}</li>)}
        </ul>
        {s.map && <p className="dk-more"><a className="dk-btn dk-btn-line" data-slot="visit.map" href={s.map} target="_blank" rel="noreferrer" onClick={() => x.track("dk-areas-map")}><Icon name="directions" size={18} />{x.ui("Open the map", "नक्शा खोलें")}</a></p>}
      </div>
    </section>
  );
}

const bigAreas = (s: S) => !!s.city && s.areas.length >= 4;
/** The owner's facts and points (the same list Why draws). */
const whyItems = (s: S) => ({ facts: s.c.facts.slice(0, 3), points: pointsOf(s.c, 4, (t) => !(s.areas.length && AREA_POINT.test(t))) });

/** How a job goes: the owner's own steps, numbered along a line. */
function Steps({ s }: { s: S }) {
  const { c, x } = s;
  const steps = c.steps.slice(0, 5);
  if (steps.length < 2) return null;
  return (
    <section data-sec="process" className="dk-sec dk-steps-sec">
      <div className="dk-wrap">
        <Head part="process" title={x.ui("How it works", "काम कैसे होता है")} />
        <ol className="dk-steps" data-n={steps.length}>
          {steps.map((st, i) => (
            <li key={i}>
              <span className="dk-step-no" data-ui="">{i + 1}</span>
              <b data-slot={`step.${i + 1}.name`}>{x.t(st.name)}</b>
              {st.desc && <p data-slot={`step.${i + 1}.text`}>{x.t(st.desc)}</p>}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/** Why them: the owner's facts (a year, a count — as given) large, then the owner's own points. Never adjectives the owner did not write. */
function Why({ s }: { s: S }) {
  const { c, x } = s;
  const { facts, points } = whyItems(s);
  // Three or more make a section; one or two ride under the About words instead.
  if (facts.length + points.length < 3) return null;
  return (
    <section data-sec="trust" className="dk-sec dk-why-sec">
      <div className="dk-wrap">
        <Head part="trust" title={x.ui(`Why ${c.name}`, `${c.name} ही क्यों`)} />
        <div className="dk-why">
          {facts.map((f, i) => <div key={`f${i}`} className="dk-fact" data-slot={`trust.${i + 1}.item`}><b>{x.t(f.value)}</b><span>{x.t(f.label)}</span></div>)}
          {points.map((p) => <div key={`p${p.n}`} className="dk-point"><Icon name="check" size={18} strokeWidth={2.2} /><span data-slot={`about.${p.n}.point`}>{x.t(p.t)}</span></div>)}
        </div>
      </div>
    </section>
  );
}

/** The work, when the owner has photos of it: a tight grid with hairlines, tap to enlarge. */
function Work({ s }: { s: S }) {
  const { c, x, shots } = s;
  if (shots.length < 3) return null;
  const urls = shots.map((g) => g.url);
  const max = Math.min(shots.length, x.galleryMax ?? 6);
  const list = shots.slice(0, max >= 6 ? 6 : max >= 4 ? 4 : 3);
  return (
    <section data-sec="gallery" className="dk-sec">
      <div className="dk-wrap">
        <Head part="gallery" title={x.ui("Work we have done", "हमारा किया काम")} />
        <div className="dk-work" data-n={list.length}>
          {list.map((g, i) => <button key={g.url} type="button" className="dk-work-pic" onClick={() => x.zoom(urls, i, g.label)} aria-label={g.label || `${x.ui("Photo", "फ़ोटो")} ${i + 1}`}><Photo src={g.url} alt={g.label} slot={gallerySlot(c, g.url)} sizes="(min-width:900px) 380px, 50vw" /></button>)}
        </div>
      </div>
    </section>
  );
}

function About({ s }: { s: S }) {
  const { c, x, aboutPic } = s;
  const paras = c.about?.paras ?? [];
  if (!paras.length) return null;
  return (
    <section data-sec="about" className="dk-sec">
      <div className="dk-wrap dk-about" data-pic={aboutPic ? "" : undefined}>
        {aboutPic && <div className="dk-about-pic"><Photo src={aboutPic} alt="" slot="about.photo" sizes="(min-width:900px) 420px, 100vw" /></div>}
        <div>
          <Head part="about" title={x.t(c.about?.title || x.ui(`About ${c.name}`, `${c.name} के बारे में`))} />
          {paras.slice(0, 2).map((p, i) => <p key={i} className="dk-about-p" data-slot={`about.${i + 1}.text`}>{x.t(p)}</p>)}
          {(() => {
            const { facts, points } = whyItems(s);
            if (facts.length + points.length >= 3 || (!facts.length && !points.length)) return null;
            return <ul className="dk-about-facts">{facts.map((f, i) => <li key={`f${i}`} data-slot={`trust.${i + 1}.item`}><b>{x.t(f.value)}</b> {x.t(f.label)}</li>)}{points.map((p) => <li key={`p${p.n}`}><Icon name="check" size={16} strokeWidth={2.2} /><span data-slot={`about.${p.n}.point`}>{x.t(p.t)}</span></li>)}</ul>;
          })()}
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
    <section data-sec="proof" className="dk-sec dk-revs-sec">
      <div className="dk-wrap">
        <Head part="proof" title={c.reviews.total >= 3 && !avgOff ? x.ui(`${c.reviews.avg.toFixed(1)}★ from ${c.reviews.total} customers`, `${c.reviews.total} ग्राहकों से ${c.reviews.avg.toFixed(1)}★`) : x.ui("What customers say", "ग्राहक क्या कहते हैं")} />
        <div className="dk-revs">{revs.slice(0, 3).map((r, i) => <figure key={i} className="dk-rev"><blockquote data-slot={`review.${i + 1}.text`}>{x.t(r.text)}</blockquote><figcaption data-slot={`review.${i + 1}.name`}>{r.name}</figcaption></figure>)}</div>
      </div>
    </section>
  );
}

function Faq({ s }: { s: S }) {
  const { c, x } = s;
  if (c.faq.length < 2) return null;
  return (
    <section data-sec="faq" className="dk-sec">
      <div className="dk-wrap dk-faq-in">
        <Head part="faq" title={x.ui("Questions, answered", "सवाल और जवाब")} />
        <div className="dk-faq">{c.faq.slice(0, 6).map((f, i) => <details key={i}><summary data-slot={`faq.${i + 1}.q`}>{x.t(f.q)}</summary><p data-slot={`faq.${i + 1}.a`}>{x.t(f.a)}</p></details>)}</div>
      </div>
    </section>
  );
}

function Visit({ s }: { s: S }) {
  const { c, x } = s;
  const v = c.visit;
  const places = !bigAreas(s) && s.city ? [s.city, ...s.areas] : [];
  if (!v?.address && !(v?.hours ?? []).length && !places.length) return null;
  return (
    <section data-sec="visit" className="dk-sec">
      <div className="dk-wrap">
        <div className="dk-visit">
          <div>
            <Head part="visit" title={x.ui("Address and hours", "पता और समय")} />
            {v?.address && <p className="dk-visit-line" data-slot="visit.address"><Icon name="pin" size={18} />{x.t(v.address)}</p>}
            {places.length > 0 && <p className="dk-visit-line dk-visit-areas"><Icon name="check" size={18} /><span><span data-ui="">{x.ui("We serve: ", "हम यहाँ काम करते हैं: ")}</span>{places.map((a, i) => <Fragment key={a}>{i ? " · " : ""}<span data-slot={`visit.${i + 1}.area`}>{x.t(a)}</span></Fragment>)}</span></p>}
            <div className="dk-visit-btns">
              {s.map && <a className="dk-btn dk-btn-ink" data-slot="visit.map" href={s.map} target="_blank" rel="noreferrer" onClick={() => x.track("dk-visit-map")}><Icon name="directions" size={18} />{x.ui("Get directions", "रास्ता देखें")}</a>}
              {s.call && <a className="dk-btn dk-btn-line" data-slot="contact.phone" href={s.call} onClick={() => x.track("dk-visit-call")}><Icon name="phone" size={18} />{phoneText(x.phone?.value)}</a>}
            </div>
          </div>
          {(v?.hours ?? []).length > 0 && <dl className="dk-hours">{(v?.hours ?? []).slice(0, 7).map((h, i) => <div key={i} data-slot={`visit.${i + 1}.hours`}><dt>{x.t(h.day)}</dt><dd>{x.t(h.time)}</dd></div>)}</dl>}
        </div>
      </div>
    </section>
  );
}

function Talk({ s }: { s: S }) {
  const { c, x } = s;
  const h = useHeadWords("cta", { title: s.booked ? x.ui("Talk it through first", "पहले बात कर लीजिए") : x.ui("Have a job for us?", "कोई काम है?"), line: x.ui(`${c.name} answers on WhatsApp and phone.`, `${c.name} WhatsApp और फ़ोन पर जवाब देते हैं।`) });
  if (!x.wa && !s.call) return null;
  return (
    <section data-sec="cta" className="dk-sec">
      <div className="dk-wrap">
        <div className="dk-talk">
          {h.kicker && <p className="dk-talk-k" data-slot="cta.kicker">{h.kicker}</p>}
          <h2 data-slot="cta.title">{h.title}</h2>
          <p data-slot="cta.lede">{h.line}</p>
          <div className="dk-talk-btns" data-slot="cta.action">
            {s.booked ? <Book s={s} cls="dk-btn dk-btn-acc" track="dk-talk-book" />
              : <AskBtn s={s} label={x.wa ? x.ui("Get a quote on WhatsApp", "WhatsApp पर दाम पूछें") : x.ui("Call for a quote", "कॉल करके दाम पूछें")} track="dk-talk-ask" />}
            {s.booked && x.wa && <a className="dk-btn dk-btn-ghost" data-slot="contact.whatsapp" href={s.ask()} target="_blank" rel="noreferrer" onClick={() => x.track("dk-talk-wa")}><Icon name="whatsapp" size={18} />WhatsApp</a>}
            {s.call && (x.wa || s.booked) && <a className="dk-btn dk-btn-ghost" data-slot="contact.phone" href={s.call} onClick={() => x.track("dk-talk-call")}><Icon name="phone" size={18} />{x.ui("Call now", "अभी कॉल करें")}</a>}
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
    "desk-services": <Services s={s} look={partAttr("desk", parts, "desk-services")} />, "desk-quote": <Quote s={s} />, "desk-areas": <Areas s={s} />, "desk-steps": <Steps s={s} />,
    "desk-why": <Why s={s} />, "desk-work": <Work s={s} />, about: <About s={s} />, reviews: <Reviews s={s} />, faq: <Faq s={s} />,
    visit: <Visit s={s} />, talk: <Talk s={s} />,
  };
  return (<><WholeHero c={s.c} x={s.x} photo={s.hero} draw={(c, hero) => <Hero s={{ ...s, c, hero }} look={partAttr("desk", parts, "hero")} />} /><div className="dk-home"><HomeParts list={DESK_SECTIONS} parts={parts} draw={draw} inner="dk-inner" /></div></>);
}

export function DeskSite(props: Props) {
  const s = useDesk(props);
  const { route, fallback } = props;
  const parts = props.parts ?? {};
  const body: ReactNode = route.kind === "home" ? <Home s={s} parts={parts} /> : fallback;
  // The floating button: the call for the trades people need at the door now, else WhatsApp, else the call.
  const callFirst = !!s.call && (s.urgent || !s.x.wa);
  const label = callFirst ? s.x.ui("Call", "कॉल") : s.x.ui("Get a quote", "दाम पूछें");
  return (
    <div className="dk">
      <Header s={s} logo={props.logo} lang={props.lang} />
      <main id="adv-main" tabIndex={-1} key={route.kind === "item" ? route.item.slug : route.kind === "page" ? route.entry.slug : "home"} className={route.kind === "home" ? "" : "dk-inner"}>{body}<HomeDrafts /></main>
      <Footer s={s} />
      {(s.x.wa || s.call) && <a className="dk-float" href={callFirst ? s.call : s.ask()} {...(callFirst ? {} : { target: "_blank", rel: "noreferrer" })} aria-label={label} onClick={() => s.x.track("dk-float")}><Icon name={callFirst ? "phone" : "whatsapp"} size={22} /><span>{label}</span></a>}
    </div>
  );
}

export const DESK_CSS = `
.dk-about-facts{list-style:none;display:flex;flex-wrap:wrap;gap:10px 22px;margin:18px 0 0;padding:0}
.dk-about-facts li{display:inline-flex;align-items:center;gap:6px;font-size:16px}
.dk-about-facts b{font-size:18px}
.dk-visit-areas{margin-top:10px}
.dk{--bg:#f3f2ee;--paper:#fff;--ink:#11161d;--ink2:#1b222c;--mu:#5d6570;--ln:#d8d6cf;--grid:rgba(17,22,29,.06);--acc:#f5a524;--acc-ink:#11161d;--r:6px;background:var(--bg);color:var(--ink);font-family:var(--font-text);font-size:16px;line-height:1.55;overflow-x:clip}
:where(.dk) a{color:inherit;text-decoration:none}
:where(.dk) button{font:inherit;background:none;border:0;cursor:pointer;color:inherit}
.dk-wrap{max-width:1140px;margin:0 auto;padding:0 20px}
.dk-hd{position:sticky;top:0;z-index:40;background:rgba(243,242,238,.95);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border-bottom:1px solid var(--ln)}
.dk-hd-bar{display:flex;align-items:center;gap:16px;height:64px}
.dk-logo{display:flex;align-items:center;min-width:0;max-width:52%;font-family:var(--font-display);font-size:19px;font-weight:700;letter-spacing:-.01em}
.dk-logo img{max-height:42px;width:auto}
.dk-nav{display:none;gap:24px;margin-left:auto;font-weight:600;font-size:15px}
.dk-nav a{padding:10px 0;border-bottom:2px solid transparent}
.dk-nav a[data-on]{border-color:var(--acc)}
.dk-hd-r{display:flex;align-items:center;gap:8px;margin-left:auto}
.dk-hd-call{display:none;align-items:center;gap:8px;min-height:44px;padding:0 14px;border-radius:var(--r);background:var(--ink);color:#fff;font-weight:700;font-size:15px;font-variant-numeric:tabular-nums}
.dk-hd-call svg{color:var(--acc)}
.dk-sq{width:44px;height:44px;border-radius:var(--r);display:grid;place-items:center;border:1px solid var(--ln);background:var(--paper)}
.dk-menu{border-top:1px solid var(--ln);padding:8px 20px 16px;display:grid;gap:2px;background:var(--bg)}
.dk-menu a{padding:12px 4px;font-weight:600;border-bottom:1px solid var(--ln)}
.dk-menu-lang{padding-top:12px}
@media(min-width:640px){.dk-hd-call{display:inline-flex}}
@media(min-width:900px){.dk-nav{display:flex}.dk-hd-r{margin-left:16px}}
.dk-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:50px;padding:0 22px;border-radius:var(--r);font-weight:700;font-size:16px;white-space:nowrap;transition:transform .15s,background .15s,box-shadow .15s}
.dk-btn:active{transform:translateY(1px)}
.dk-btn-acc{background:var(--acc);color:var(--acc-ink);box-shadow:0 2px 0 var(--acc-sh,#b97a10)}
.dk-btn-ink{background:var(--ink);color:#fff}
.dk-btn-line{border:1.5px solid currentColor}
.dk-btn-sm{min-height:44px;padding:0 14px;font-size:15px}
.dk-btn-ghost{border:1.5px solid rgba(255,255,255,.45);color:#fff}
.dk-hero{position:relative;background:var(--ink);color:#fff;background-image:linear-gradient(rgba(255,255,255,.055) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.055) 1px,transparent 1px);background-size:32px 32px;background-position:-1px -1px;border-bottom:4px solid var(--acc)}
.dk-hero-in{display:grid;gap:28px;padding-top:52px;padding-bottom:48px;align-items:center}
@media(min-width:900px){.dk-hero[data-side] .dk-hero-in{grid-template-columns:1.25fr 1fr;gap:56px;padding-top:80px;padding-bottom:80px}}
.dk-kicker{display:inline-flex;align-items:center;gap:10px;margin:0 0 16px;font-size:15px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--acc)}
.site[data-adv] .dk-kicker{text-wrap:balance}
.dk-kicker::before{content:"";width:10px;height:10px;background:var(--acc)}
.dk-kicker:lang(hi){letter-spacing:0;text-transform:none;font-size:15px}
.dk-h1{font-family:var(--font-display);font-size:clamp(38px,7.6vw,72px);line-height:1.02;letter-spacing:-.025em;margin:0;max-width:15ch;font-weight:700}
.dk-h1:lang(hi){line-height:1.2;letter-spacing:0}
.dk-sub{font-size:clamp(17px,2.2vw,20px);margin:18px 0 0;max-width:42ch;color:rgba(255,255,255,.82)}
.dk-hero-btns{display:flex;flex-wrap:wrap;gap:10px;margin-top:28px}
.dk-hero .dk-btn-line{color:#fff;border-color:rgba(255,255,255,.5)}
.dk-open{display:inline-flex;align-items:center;gap:8px;margin-top:18px;font-size:15px;font-weight:600}
.dk-open i{width:9px;height:9px;border-radius:9px;background:#e9a23b}
.dk-open[data-state=open] i{background:#3fbf6a;box-shadow:0 0 0 4px rgba(63,191,106,.22)}
.dk-hero-pic{position:relative;aspect-ratio:4/3;border:1px solid rgba(255,255,255,.18);padding:8px;background:rgba(255,255,255,.03)}
.dk-hero-pic img{width:100%;height:100%;object-fit:cover}
.dk-hero-pic::before,.dk-hero-pic::after{content:"";position:absolute;width:26px;height:26px;border:3px solid var(--acc);z-index:1}
.dk-hero-pic::before{top:-4px;left:-4px;border-right:0;border-bottom:0}
.dk-hero-pic::after{bottom:-4px;right:-4px;border-left:0;border-top:0}
.dk-line{position:relative;border:1px solid rgba(255,255,255,.2);background:var(--ink2);padding:26px 24px 22px}
.dk-line::before{content:"";position:absolute;top:-1px;left:-1px;width:56px;height:4px;background:var(--acc)}
.dk-line-k{margin:0;font-size:15px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:rgba(255,255,255,.6)}
.dk-line-k:lang(hi){letter-spacing:0;text-transform:none;font-size:15px}
.dk-line-no{display:block;margin-top:6px;font-family:var(--font-display);font-size:clamp(28px,4.4vw,40px);font-weight:700;letter-spacing:-.01em;font-variant-numeric:tabular-nums;color:#fff;min-height:44px}
.dk-line .dk-open{margin-top:10px}
.dk-line-hours{margin:18px 0 0;border-top:1px dashed rgba(255,255,255,.2)}
.dk-line-hours div{display:flex;justify-content:space-between;gap:12px;padding:10px 0;border-bottom:1px dashed rgba(255,255,255,.2);font-size:15px}
.dk-line-hours dt{color:rgba(255,255,255,.65)}
.dk-line-hours dd{margin:0;font-weight:600;text-align:right}
.dk-line-city{display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin:16px 0 0;font-size:15px;font-weight:600}
.dk-line-city svg{color:var(--acc)}
.dk-line-city span{font-weight:500;color:rgba(255,255,255,.65)}
.dk-home{counter-reset:dk}
.dk-sec{padding:60px 0;border-bottom:1px solid var(--ln)}
.dk-head{margin:0 0 28px;max-width:720px}
.dk-no{display:block;font-family:var(--font-display);font-size:15px;font-weight:700;letter-spacing:.12em;color:var(--mu);margin-bottom:10px}
.dk-no::before{counter-increment:dk;content:counter(dk,decimal-leading-zero) " —"}
.dk-head[data-dark] .dk-no{color:rgba(255,255,255,.55)}
.dk-h2{font-family:var(--font-display);font-size:clamp(28px,4.4vw,44px);line-height:1.08;letter-spacing:-.02em;margin:0;font-weight:700}
.dk-h2:lang(hi){line-height:1.25;letter-spacing:0}
.dk-head-k{margin:0 0 8px;font-size:15px;font-weight:700;color:var(--mu)}
.dk-head[data-dark] .dk-head-k{color:rgba(255,255,255,.75)}
.dk-lede{margin:12px 0 0;color:var(--mu);font-size:17px;max-width:56ch}
.dk-head[data-dark] .dk-lede{color:rgba(255,255,255,.75)}
.dk-rates{list-style:none;margin:0;padding:0;border-top:2px solid var(--ink);background:var(--paper)}
.dk-rate{display:grid;grid-template-columns:40px 1fr auto;column-gap:12px;row-gap:6px;align-items:center;padding:16px 14px 16px 12px;border-bottom:1px solid var(--ln)}
.dk-rate-no{align-self:start;padding-top:3px;font-family:var(--font-display);font-weight:700;font-size:15px;color:var(--mu);font-variant-numeric:tabular-nums}
.dk-rate-main{display:grid;gap:3px;min-width:0}
.dk-rate-main b{font-size:18px;line-height:1.3;overflow-wrap:anywhere}
.dk-rate-line{color:var(--mu);font-size:15px}
.dk-rate-price{grid-column:2;display:inline-flex;align-items:baseline;gap:6px;font-variant-numeric:tabular-nums}
.dk-rate-price b{font-size:18px}
.dk-rate-price small{font-size:15px;color:var(--mu)}
.dk-rate-ask{grid-column:3;grid-row:1 / span 2;width:46px;height:46px;display:grid;place-items:center;border:1.5px solid var(--ink);border-radius:var(--r);transition:background .15s}
.dk-rate-ask:hover{background:var(--acc);border-color:var(--acc)}
@media(min-width:760px){.dk-rate{grid-template-columns:56px 1fr auto auto;column-gap:20px;padding:20px 16px}.dk-rate-price{grid-column:3;grid-row:1}.dk-rate-ask{grid-column:4;grid-row:1}.dk-rate-main b{font-size:19px}.dk-rate-price b{font-size:20px}}
.dk-rate:hover{background:#fbfaf6}
.dk-more{margin:24px 0 0}
.dk-quote-sec{border-bottom:0}
.dk-quote{background:var(--ink);color:#fff;padding:34px 22px 30px;border-radius:var(--r);background-image:linear-gradient(rgba(255,255,255,.05) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.05) 1px,transparent 1px);background-size:24px 24px}
@media(min-width:760px){.dk-quote{padding:48px 48px 42px}}
.dk-quote .dk-head{margin-bottom:22px}
.dk-quote-k{margin:18px 0 10px;font-size:15px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--acc)}
.dk-quote-k:lang(hi){letter-spacing:0;text-transform:none;font-size:15px}
.dk-chips{display:flex;flex-wrap:wrap;gap:8px}
.dk .dk-chips button{min-height:44px;padding:8px 16px;border:1px solid rgba(255,255,255,.3);border-radius:var(--r);font-size:15px;font-weight:600;color:#fff;text-align:left;max-width:100%}
.dk .dk-chips button[aria-checked=true]{background:var(--acc);border-color:var(--acc);color:var(--acc-ink)}
.dk-quote-go{margin-top:26px}
.dk-areas{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(2,1fr);border-top:1px solid var(--ln);border-left:1px solid var(--ln);background:var(--paper)}
@media(min-width:760px){.dk-areas{grid-template-columns:repeat(4,1fr)}}
.dk-areas li{display:flex;align-items:center;gap:8px;min-height:64px;padding:14px 16px;border-right:1px solid var(--ln);border-bottom:1px solid var(--ln);font-weight:600;font-size:17px;overflow-wrap:anywhere}
.dk-areas .dk-area-main{grid-column:1 / -1;background:var(--ink);color:#fff;font-family:var(--font-display);font-size:clamp(22px,3.4vw,30px);min-height:76px}
.dk-areas .dk-area-main svg{color:var(--acc)}
.dk-steps{list-style:none;margin:0;padding:0;display:grid;gap:0;counter-reset:none}
.dk-steps li{position:relative;padding:0 0 26px 62px}
.dk-steps li::before{content:"";position:absolute;left:21px;top:44px;bottom:0;width:2px;background:var(--ln)}
.dk-steps li:last-child{padding-bottom:0}
.dk-steps li:last-child::before{display:none}
.dk-step-no{position:absolute;left:0;top:0;width:44px;height:44px;display:grid;place-items:center;background:var(--ink);color:var(--acc);font-family:var(--font-display);font-weight:700;font-size:18px;border-radius:var(--r)}
.dk-steps b{display:block;font-size:19px;line-height:1.3;padding-top:9px}
.dk-steps p{margin:6px 0 0;color:var(--mu)}
@media(min-width:900px){.dk-steps{grid-auto-flow:column;grid-auto-columns:1fr;gap:28px}.dk-steps li{padding:62px 0 0}.dk-steps li::before{left:52px;right:-28px;top:21px;bottom:auto;width:auto;height:2px}.dk-steps li:last-child::before{display:none}}
.dk-why{display:grid;grid-template-columns:1fr;border-top:2px solid var(--ink)}
@media(min-width:760px){.dk-why{grid-template-columns:repeat(2,1fr);column-gap:32px}}
.dk-fact{display:flex;align-items:baseline;gap:14px;padding:18px 0;border-bottom:1px solid var(--ln)}
.dk-fact b{font-family:var(--font-display);font-size:clamp(28px,4vw,38px);line-height:1.1;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.dk-fact span{color:var(--mu);font-size:16px}
.dk-point{display:flex;align-items:flex-start;gap:12px;padding:18px 0;border-bottom:1px solid var(--ln);font-size:17px;font-weight:600}
.dk-point svg{flex:none;margin-top:3px;color:var(--ink);background:var(--acc);border-radius:4px;padding:2px;box-sizing:content-box}
.dk-work{display:grid;gap:2px;grid-template-columns:1fr 1fr;background:var(--ink);border:2px solid var(--ink)}
.dk-work[data-n="3"] .dk-work-pic:first-child{grid-column:span 2;aspect-ratio:16/9}
@media(min-width:760px){.dk-work{grid-template-columns:repeat(3,1fr)}.dk-work[data-n="3"] .dk-work-pic:first-child{grid-column:auto;aspect-ratio:1}.dk-work[data-n="4"]{grid-template-columns:repeat(4,1fr)}}
.dk-work-pic{display:block;padding:0;aspect-ratio:1;overflow:hidden;background:#e6e4dd}
.dk-work-pic img{width:100%;height:100%;object-fit:cover;transition:transform .35s}
.dk-work-pic:hover img{transform:scale(1.03)}
.dk-about{display:grid;gap:28px;align-items:start}
@media(min-width:900px){.dk-about[data-pic]{grid-template-columns:380px 1fr;gap:56px}}
.dk-about-pic{aspect-ratio:4/5;max-height:520px;overflow:hidden;border:1px solid var(--ln);padding:6px;background:var(--paper)}
.dk-about-pic img{width:100%;height:100%;object-fit:cover}
.dk-about-p{margin:0 0 14px;font-size:17px;max-width:62ch}
.dk-revs{display:grid;gap:14px}
@media(min-width:900px){.dk-revs{grid-template-columns:repeat(3,1fr)}}
.dk-rev{margin:0;padding:24px 22px;background:var(--paper);border:1px solid var(--ln);border-top:3px solid var(--acc);border-radius:var(--r)}
.dk-rev blockquote{margin:0;font-size:17px}
.dk-rev figcaption{margin-top:14px;font-weight:700;font-size:15px;color:var(--mu)}
.dk-faq-in{display:grid;gap:8px}
@media(min-width:900px){.dk-faq-in{grid-template-columns:1fr 1.6fr;gap:56px}}
.dk-faq{border-top:2px solid var(--ink)}
.dk-faq details{border-bottom:1px solid var(--ln)}
.dk-faq summary{cursor:pointer;list-style:none;padding:16px 40px 16px 0;font-weight:700;font-size:17px;position:relative;min-height:44px}
.dk-faq summary::-webkit-details-marker{display:none}
.dk-faq summary::after{content:"+";position:absolute;right:0;top:12px;width:28px;height:28px;display:grid;place-items:center;border:1.5px solid var(--ink);border-radius:4px;font-size:18px;line-height:1}
.dk-faq details[open] summary::after{content:"–";background:var(--acc);border-color:var(--acc)}
.dk-faq p{margin:0 0 18px;color:var(--mu)}
.dk-visit{display:grid;gap:28px}
@media(min-width:900px){.dk-visit{grid-template-columns:1.2fr 1fr;gap:56px;align-items:start}}
.dk-visit-line{display:flex;gap:10px;align-items:flex-start;margin:0;font-size:17px}
.dk-visit-line svg{flex:none;margin-top:3px}
.dk-visit-btns{display:flex;flex-wrap:wrap;gap:10px;margin-top:22px}
.dk-hours{margin:0;border-top:2px solid var(--ink);background:var(--paper)}
.dk-hours div{display:flex;justify-content:space-between;gap:16px;padding:12px 14px;border-bottom:1px solid var(--ln)}
.dk-hours dt{font-weight:600}
.dk-hours dd{margin:0;color:var(--mu);text-align:right;font-variant-numeric:tabular-nums}
.dk-talk{position:relative;background:var(--ink);color:#fff;padding:44px 24px;border-radius:var(--r);overflow:hidden}
.dk-talk::after{content:"";position:absolute;right:0;top:0;bottom:0;width:12px;background:repeating-linear-gradient(-45deg,var(--acc) 0 10px,var(--ink) 10px 20px)}
@media(min-width:760px){.dk-talk{padding:56px 56px}}
.dk-talk h2{font-family:var(--font-display);font-size:clamp(30px,5vw,50px);line-height:1.05;letter-spacing:-.02em;margin:0;max-width:18ch}
.dk-talk h2:lang(hi){line-height:1.25;letter-spacing:0}
.dk-talk p{margin:12px 0 0;max-width:46ch;color:rgba(255,255,255,.78)}
.dk-talk .dk-talk-k{margin:0 0 10px;font-size:15px;font-weight:700;color:var(--acc)}
.dk-talk-btns{display:flex;flex-wrap:wrap;gap:10px;margin-top:26px}
.dk-home > div:last-child .dk-sec{border-bottom:0}
.dk-ft{background:var(--ink);color:#e9e7e1;padding:36px 0 24px;margin-top:24px;border-top:4px solid var(--acc)}
@media(max-width:899px){.dk-ft{padding-bottom:84px}}
.dk-ft-in{display:grid;gap:24px}
@media(min-width:900px){.dk-ft-in{grid-template-columns:1fr 1fr}}
.dk-ft-name{font-family:var(--font-display);font-size:24px;font-weight:700;margin:0 0 8px;color:#fff}
.dk-ft-line{margin:4px 0;opacity:.8}
.dk-ft-phone{display:inline-flex;align-items:center;min-height:44px;font-weight:700;color:var(--acc);font-variant-numeric:tabular-nums}
.dk-ft-nav{display:flex;flex-wrap:wrap;gap:0 18px;align-content:flex-start}
.dk-ft-nav a{display:flex;align-items:center;min-height:44px;opacity:.9}
@media(max-width:599px){.dk-ft-nav{display:grid;grid-template-columns:1fr 1fr}}
.dk-ft-bottom{margin-top:28px;padding-top:18px;border-top:1px solid rgba(255,255,255,.14);font-size:15px;opacity:.7}
.dk-float{position:fixed;right:16px;bottom:16px;z-index:45;display:inline-flex;align-items:center;gap:8px;min-height:52px;padding:0 20px 0 16px;border-radius:var(--r);background:var(--acc);color:var(--acc-ink);font-weight:700;box-shadow:0 2px 0 var(--acc-sh,#b97a10),0 12px 28px rgba(17,22,29,.35)}
/* Above the chat button (card-chat.tsx), which sits bottom right on a wide screen. */
@media(min-width:1100px){.site:has(> .shadow-float) .dk-float{bottom:84px}}
.dk-inner{padding:28px 0 40px}
/* The owner's looks (lib/design-parts.ts): the banner "cover" / "light", the services "cards" / "rail". No attribute = the first look. */
.dk-hero[data-look=cover]{display:flex;align-items:flex-end;min-height:min(80vh,680px);background-image:none;overflow:hidden}
.dk-hero[data-look=cover] .dk-hero-in{width:100%;grid-template-columns:minmax(0,1fr);padding-top:120px;padding-bottom:44px}
.dk-hero[data-look=cover] .dk-hero-txt{position:relative;z-index:2}
.dk-hero[data-look=cover] .dk-hero-pic{position:absolute;inset:0;aspect-ratio:auto;border:0;padding:0}
.dk-hero[data-look=cover] .dk-hero-pic::before{top:0;left:0;width:100%;height:100%;border:0;background:linear-gradient(180deg,rgba(17,22,29,.35) 0%,rgba(17,22,29,.92) 100%)}
.dk-hero[data-look=cover] .dk-hero-pic::after{display:none}
.dk-hero[data-look=light]{background-color:var(--paper);color:var(--ink);background-image:linear-gradient(var(--grid) 1px,transparent 1px),linear-gradient(90deg,var(--grid) 1px,transparent 1px)}
.dk-hero[data-look=light] .dk-hero-in{grid-template-columns:minmax(0,1fr)}
.dk-hero[data-look=light] .dk-kicker{color:var(--ink)}
.dk-hero[data-look=light] .dk-h1{font-size:clamp(40px,9vw,92px);max-width:18ch}
.dk-hero[data-look=light] .dk-sub{color:var(--mu)}
.dk-hero[data-look=light] .dk-btn-line{color:var(--ink);border-color:var(--ink)}
.dk-hero[data-look=light] .dk-hero-pic{aspect-ratio:16/9;max-height:520px;border-color:var(--ln);background:#fff}
.dk-hero[data-look=light] .dk-line{color:#fff;max-width:560px}
@media(min-width:900px){.dk-hero[data-look=light] .dk-hero-pic{aspect-ratio:21/9}}
.dk-svc[data-look] .dk-rates{border-top:0;background:none}
.dk-svc[data-look] .dk-rate{grid-template-columns:minmax(0,1fr) auto;align-content:start;padding:18px;border:1px solid var(--ln);border-top:3px solid var(--ink);background:var(--paper)}
.dk-svc[data-look] .dk-rate-no,.dk-svc[data-look] .dk-rate-main{grid-column:1/-1;grid-row:auto}
.dk-svc[data-look] .dk-rate-price{grid-column:1;grid-row:auto;align-self:center}
.dk-svc[data-look] .dk-rate-ask{grid-column:2;grid-row:auto}
.dk-svc[data-look=cards] .dk-rates{display:grid;gap:12px}
@media(min-width:640px){.dk-svc[data-look=cards] .dk-rates{grid-template-columns:1fr 1fr}}
@media(min-width:1000px){.dk-svc[data-look=cards] .dk-rates{grid-template-columns:repeat(3,1fr)}}
.dk-svc[data-look=rail] .dk-rates{display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;margin:0 -20px;padding:4px 20px 14px;scrollbar-width:thin;-webkit-overflow-scrolling:touch}
.dk-svc[data-look=rail] .dk-rate{flex:0 0 min(76vw,290px);scroll-snap-align:start;scroll-margin-left:20px}
@media(max-width:520px){.dk-sec{padding:46px 0}.dk-hero-btns .dk-btn{flex:1 1 auto}.dk-quote-go .dk-btn{width:100%}}
@media (prefers-reduced-motion:reduce){.dk-work-pic img,.dk-btn{transition:none}}
`;
