"use client";
// "The Practice" — a whole-page design for clinic & care: doctor, dentist, ayurveda, lab, and the beauty trades (salon, spa, mehndi,
// makeup artist) (roadmap Phase 6). Written from what makes a clinic or a salon page work on a phone, no code, words or pictures of
// any real brand:
//   • calm and trustworthy: a white page, one soft colour from the design's palette (teal or sage for a clinic, a warm blush for
//     beauty — the hue of the spec's palette, always on a light page), a quiet serif for the headings, arches as the one shape;
//   • appointment-led: "Book an appointment" (BookTime: a day, a free hour, a name and a number) in the header, the banner, every
//     treatment row, the person's section, the closing band and a bar at the foot of the phone screen;
//   • the person or the practice first: the doctor's / owner's name and role under the headline, then the timings plainly with
//     "open now" and today's row marked, the treatments or services as clear rows with the fee when the owner gave one;
//   • the owner's own words with their photo, the place itself, what people say, questions before a visit, the way there.
// Everything comes from the card (SiteContent + the items): a part with nothing to show is left out. No degree, year, result, count
// or price is made up — a person's role is shown only as the owner wrote it.
//
// Slot names (lib/site-slots.ts; `data-slot`, lists numbered from 1): sections carry the PART of their `data-sec` — treatments →
// services, photos → gallery, about, reviews → proof, faq, visit, talk → cta; the timings desk shares the part "visit" with the way
// there and so keeps its own heading key (`desk.title`, `desk.<n>.action`) as the Kitchen's order band does. Treatments are
// `item.<n>.*` with n the item's place among all the items (the same on every page).
import { HomeDrafts } from "@/components/site-adv/draft-host";
import { HomeParts } from "@/components/site-adv/home-parts";
import { useContext, useState, type ReactNode } from "react";
import { WholeHero } from "@/components/site-adv/hero-slides";
import type { Card } from "@/lib/types";
import { partAttr, partTone } from "@/lib/design-parts";
import { filledKey } from "@/lib/home-parts";
import { CARE_SECTIONS, type AdvItem, type AdvancedSpec, type ShowroomParts, type ShowroomSection } from "@/lib/site-advanced";
import type { SiteContent } from "@/components/site-adv/content";
import type { AdvCtxPlus, AdvPageEntry } from "@/components/site-adv/nav";
import { HeadCta, MenuLinks } from "@/components/site-adv/nav";
import type { AdvRoute } from "@/components/site-adv/pages";
import { BannerPic, FootLine, HeadsCtx, HeroBadge, HeroBtns, HeroH, Photo, gallerySlot, pointsOf, useHeadWords } from "@/components/site-adv/shared";
import { itemButtonLabel } from "@/lib/site-catalog";
import { BookTime } from "@/components/site-adv/book-time";
import { Icon } from "@/components/site-icons";
import { linkHref } from "@/components/link-icon";
import { cleanBannerPhoto } from "@/lib/site-quality";
import { rowDays } from "@/lib/open-now";
import { SiteLegalLinks } from "@/components/site-legal-links";

/** The spec of the Practice design (the fixed template "<group>-care": clinic-care, beauty-care). */
export const isCare = (spec: AdvancedSpec): boolean => typeof spec.seed === "string" && /\|fix:[a-z]+-care\b/.test(spec.seed);

type Props = { card: Card; c: SiteContent; x: AdvCtxPlus; items: AdvItem[]; route: AdvRoute; open: (slug: string) => void; logo: ReactNode; lang: ReactNode; fallback: ReactNode;
  /** The owner's order of the home sections and the hidden ones (editor → Sections; site-advanced.ts CARE_SECTIONS). */
  parts?: ShowroomParts };

/** The beauty trades (salon, spa, mehndi, makeup): "clients" and "services" instead of "patients" and "treatments". */
const BEAUTY = /^(salon|spa|mehndi|beauty|makeup|parlou?r|nail|bridal-?makeup|unisex)/;
/** An astrologer's or a pandit's page: people come for advice — "clients" and "services" too, never "patients". */
const ADVICE = /^(astro|vastu|pandit|guru|numerolog|tarot|consult)/;
/** "+919024088376" → "+91 90240 88376"; anything else as written. */
const phoneText = (v?: string) => {
  const d = (v ?? "").replace(/[^\d+]/g, "");
  const m = /^(?:\+?91)?([6-9]\d{4})(\d{5})$/.exec(d);
  return m ? `+91 ${m[1]} ${m[2]}` : (v ?? "");
};
const imgsOf = (it: AdvItem) => [...(it.item.images ?? []), ...(it.item.imageUrl ? [it.item.imageUrl] : [])].filter((u, i, a) => u && a.indexOf(u) === i);
/** One line under a treatment, never a paragraph. */
const oneLine = (s?: string) => {
  const t = (s ?? "").replace(/\s+/g, " ").trim();
  if (!t) return "";
  const first = t.split(/(?<=[.!?।])\s|\s[·|•]\s/)[0].replace(/[.।]$/, "");
  return first.length <= 90 ? first : `${first.slice(0, 86).replace(/\s+\S*$/, "")}…`;
};
/** The list titles the build writes when the owner wrote none: on a clinic they say "products", so the design's own words win. */
const DEFAULT_TITLE = /^(our products|what we do|products|हमारे प्रोडक्ट|हमारी सेवाएँ|प्रोडक्ट)$/i;
/** Today's weekday in India (0 = Sunday), whatever the visitor's clock says. */
const todayIST = () => new Date(Date.now() + 330 * 60000).getUTCDay();

function useCare(p: Props) {
  const { card, c, x, items, open } = p;
  const go = (slug?: string) => (e: React.MouseEvent) => { if (!slug) return; e.preventDefault(); open(slug); };
  const cat = x.pages.byRole("catalogue");
  const trade = (card.seo?.categoryKey ?? "").toLowerCase();
  const beauty = BEAUTY.test(trade) || ADVICE.test(trade);
  // Services first (a clinic's consultations, a salon's haircuts), else the products; each name once, the owner's own only.
  // A website that came filled from its template keeps the priced list as products, and only the names of what else is done as services.
  const services = items.filter((i) => i.kind === "service"), goods = filledKey(card) ? items.filter((i) => i.kind === "product") : [];
  const seen = new Set<string>();
  const treats = (goods.length ? goods : services.length ? services : items).filter((i) => !i.twin && !i.item.sample).filter((i) => {
    const k = (i.item.name ?? "").trim().toLowerCase(); if (!k || seen.has(k)) return false; seen.add(k); return true;
  });
  const call = x.phone ? linkHref(x.phone.type, x.phone.value) : "";
  const map = x.mapLink?.value?.trim() || c.visit?.mapUrl || "";
  const ask = () => x.waHref(x.hi ? `नमस्ते ${c.name}, मुझे अपॉइंटमेंट चाहिए` : `Hi ${c.name}, I'd like an appointment`);
  const no = (it: AdvItem) => items.indexOf(it) + 1;
  // The person behind the practice: the card's name when it names someone other than the business (about.tsx ownerOf does the same).
  const person = (card.name ?? "").trim();
  const isPerson = !!person && person.toLowerCase() !== c.name.trim().toLowerCase() && person.toLowerCase() !== (card.company ?? "").trim().toLowerCase();
  const role = isPerson ? (card.jobTitle ?? "").trim() : "";
  const doctor = isPerson && /^(dr\.?\s|डॉ)/i.test(person);
  const book = x.ui("Book an appointment", "अपॉइंटमेंट बुक करें");
  // Photos, each once on the home page: the banner, the person's portrait (or the about photo), the treatments' own photos, the place.
  const kinds = card.site?.photoKinds ?? {};
  const hero = cleanBannerPhoto(card, [c.hm.photo?.src, ...c.photos].filter((u) => !(u && kinds[u] === "poster")));
  const used = new Set<string>(hero ? [hero] : []);
  const avatar = isPerson && card.avatarUrl && card.avatarShape !== "square" ? card.avatarUrl : undefined;
  const portrait = [avatar, c.about?.image].find((u): u is string => !!u && !used.has(u));
  if (portrait) used.add(portrait);
  const shown = treats.slice(0, c.offerings?.home ?? 8);
  const thumbs = new Map<string, string>();
  for (const it of shown) { const u = imgsOf(it).find((v) => !used.has(v)); if (u) { thumbs.set(it.slug, u); used.add(u); } }
  const shots = c.gallery.filter((g) => g.url && !used.has(g.url));
  return { card, c, x, go, cat, beauty, treats, shown, thumbs, call, map, ask, no, person, isPerson, role, doctor, book, hero, portrait, shots };
}
type S = ReturnType<typeof useCare>;

/** The booking button: a day, a free hour, a name and a number (book-time.tsx). */
const Book = ({ s, cls, label, service, track, icon = true }: { s: S; cls: string; label?: string; service?: string; track: string; icon?: boolean }) =>
  <BookTime username={s.card.username} x={s.x} service={service} label={label ?? s.book} className={cls} icon={icon} onOpen={() => s.x.track(track)} />;

function OpenNow({ s, slot }: { s: S; slot?: string }) {
  const o = s.c.hm.trust.open;
  if (!o) return null;
  return <span className="cr-open" data-state={o.state} {...(slot ? { "data-slot": slot } : { "data-ui": "" })}><i aria-hidden="true" />{o.state === "open" ? s.x.ui("Open now", "अभी खुला है") : s.x.ui("Closed now", "अभी बंद है")}{o.until ? ` · ${o.until}` : ""}</span>;
}

/** A section's heading: the owner's own small label / heading / line for that section (site.heads) first, else the design's. */
function CrHead({ part, as: H = "h2", titleSlot, ...d }: { part: string; kicker?: string; title: string; line?: string; as?: "h2" | "h3";
  /** The heading shows something kept elsewhere (the doctor's name). */ titleSlot?: string }) {
  const h = useHeadWords(part, d);
  return (<>
    {h.kicker && <p className="cr-eyebrow" data-slot={`${part}.kicker`}>{h.kicker}</p>}
    <H className={`cr-${H}`} data-slot={titleSlot ?? `${part}.title`}>{h.title}</H>
    {h.line && <p className="cr-head-line" data-slot={`${part}.lede`}>{h.line}</p>}
  </>);
}

/* ================= shell ================= */

function Header({ s, logo, lang }: { s: S; logo: ReactNode; lang: ReactNode }) {
  const { x, go, c } = s;
  const [openMenu, setOpen] = useState(false);
  const link = (e: AdvPageEntry, own?: string) => <a key={e.slug} href={e.href} onClick={(ev) => { setOpen(false); go(e.slug)(ev); }} data-on={x.pages.active === e.slug ? "" : undefined}>{own ? x.t(own) : e.owner ? x.t(e.label) : e.label}</a>;
  const strip = c.hm.trust.open || s.call;
  return (
    <header className="cr-hd">
      {strip && (
        <div className="cr-strip">
          <div className="cr-wrap cr-strip-in">
            <OpenNow s={s} />
            {s.call && <a className="cr-strip-call" data-slot="contact.phone" href={s.call} onClick={() => x.track("cr-strip-call")}><Icon name="phone" size={15} />{phoneText(x.phone?.value)}</a>}
          </div>
        </div>
      )}
      <div className="cr-wrap cr-hd-bar">
        <a className="cr-logo" href={x.hrefFor(x.pages.home)} onClick={go(x.pages.home)} data-slot="header.logo">{logo}</a>
        <nav className="cr-nav"><MenuLinks x={x} max={5} link={link} go={go} /></nav>
        <div className="cr-hd-r">
          <HeadCta x={x} go={go} base="book" cls="cr-btn cr-btn-acc cr-btn-sm" cls2="cr-btn cr-btn-line cr-btn-sm">
            <span className="cr-hd-cta" data-slot="header.cta"><Book s={s} cls="cr-btn cr-btn-acc cr-btn-sm" label={x.ui("Book", "बुक करें")} track="cr-hd-book" /></span></HeadCta>
          <button type="button" className="cr-round" onClick={() => setOpen(!openMenu)} aria-expanded={openMenu} aria-label={x.ui("Menu", "मेनू")}><Icon name="menu" size={18} /></button>
        </div>
      </div>
      {openMenu && (
        <div className="cr-menu">
          <a href={x.hrefFor(x.pages.home)} onClick={(ev) => { setOpen(false); go(x.pages.home)(ev); }}>{x.ui("Home", "होम")}</a>
          <MenuLinks x={x} all link={link} go={go} />
          <div className="cr-menu-lang">{lang}</div>
        </div>
      )}
    </header>
  );
}

function Footer({ s }: { s: S }) {
  const { c, x, go, card } = s;
  return (
    <footer className="cr-ft">
      <div className="cr-wrap cr-ft-in">
        <div>
          <p className="cr-ft-name" data-slot="header.name">{x.t(c.name)}</p>
          {s.isPerson && <p className="cr-ft-line" data-slot="owner.name">{x.t(s.person)}{s.role ? ` · ${x.t(s.role)}` : ""}</p>}
          {c.visit?.address && <p className="cr-ft-line" data-slot="visit.address">{x.t(c.visit.address)}</p>}
          <FootLine className="cr-ft-line" blurb="" />
          {x.phone && <p className="cr-ft-line"><a className="cr-ft-tel" href={s.call} data-slot="contact.phone" onClick={() => x.track("cr-ft-call")}>{phoneText(x.phone.value)}</a></p>}
        </div>
        <nav className="cr-ft-nav">{x.pages.list.map((e) => <a key={e.slug} href={e.href} onClick={go(e.slug)}>{e.role === "home" ? x.ui("Home", "होम") : e.owner ? x.t(e.label) : e.label}</a>)}</nav>
      </div>
      <div className="cr-wrap cr-ft-bottom">© {new Date().getFullYear()} {x.t(c.name)}{card.seo?.city ? ` · ${x.t(card.seo.city)}` : ""}</div>
      <SiteLegalLinks card={card} href={x.hrefFor} ui={x.ui} gst className="cr-wrap" />
    </footer>
  );
}

/* ================= home ================= */

/** The banner. The owner's look (lib/design-parts.ts, care.hero): none = the words beside the photo in an arch; "cover" = the words
 *  on the full photo; "type" = centred words under a small round photo. With no photo the words stand alone. */
function Hero({ s, look }: { s: S; look?: string }) {
  const { c, x, hero } = s;

  const avgOff = useContext(HeadsCtx)?.proof?.avg === "off";
  const rating = c.reviews.total >= 3 && !avgOff ? c.reviews : null;
  const words = (
    <div className="cr-hero-txt">
      <HeroBadge c={c} x={x} />
      {c.hm.kicker && <p className="cr-kicker" data-slot="hero.kicker">{x.t(c.hm.kicker)}</p>}
      <HeroH className="cr-h1" data-slot="hero.title">{x.t(c.hm.headline || c.name)}</HeroH>
      {c.hm.sub && <p className="cr-lede" data-slot="hero.sub">{x.t(c.hm.sub)}</p>}
      {s.isPerson && (
        <p className="cr-who"><span className="cr-who-bar" aria-hidden="true" /><span><b data-slot="owner.name">{x.t(s.person)}</b>{s.role && <small data-slot="owner.role">{x.t(s.role)}</small>}</span></p>
      )}
      <HeroBtns c={c} x={x} className="cr-hero-btns" cls={["cr-btn cr-btn-acc", "cr-btn cr-btn-line"]}
        one={(l) => <span key="1" data-slot="hero.cta"><Book s={s} cls="cr-btn cr-btn-acc" label={l} track="cr-hero-book" /></span>}
        two={x.wa ? (l) => <a key="2" className="cr-btn cr-btn-line" data-slot="hero.cta2" href={s.ask()} target="_blank" rel="noreferrer" onClick={() => x.track("cr-hero-wa")}><Icon name="whatsapp" size={18} />{l ?? "WhatsApp"}</a>
          : s.call ? (l) => <a key="2" className="cr-btn cr-btn-line" data-slot="hero.cta2" href={s.call} onClick={() => x.track("cr-hero-call")}><Icon name="phone" size={18} />{l ?? x.ui("Call", "कॉल करें")}</a> : null} />
      <OpenNow s={s} slot="hero.trust" />
    </div>
  );
  if (!hero) return <section data-sec="hero" className="cr-hero cr-hero-plain" data-flat={look}><div className="cr-wrap">{words}</div></section>;
  return (
    <section data-sec="hero" className="cr-hero" data-look={look}>
      <div className="cr-wrap cr-hero-in">
        {words}
        <div className="cr-hero-pic">
          <div className="cr-arch"><BannerPic c={c} src={hero} alt={x.t(c.name)} eager priority sizes={look === "cover" ? "100vw" : look === "type" ? "190px" : "(min-width:900px) 520px, 100vw"} /></div>
          {rating && <p className="cr-rate" data-slot="hero.trust"><Icon name="star" size={16} fill /><b>{rating.avg.toFixed(1)}</b><span>{x.ui(`${rating.total} reviews`, `${rating.total} रिव्यू`)}</span></p>}
        </div>
      </div>
    </section>
  );
}

/** Timings and the ways to book, side by side: the week's hours with today marked, open now, then Book / WhatsApp / Call. */
function Desk({ s }: { s: S }) {
  const { c, x } = s;
  const hours = (c.visit?.hours ?? []).slice(0, 7);
  if (!hours.length && !x.wa && !s.call) return null;
  const today = todayIST();
  const acts: ReactNode[] = [<Book key="book" s={s} cls="cr-btn cr-btn-acc cr-btn-full" label={x.ui("Pick a day and time", "दिन और समय चुनें")} track="cr-desk-book" />];
  if (x.wa) acts.push(<a key="wa" className="cr-btn cr-btn-line cr-btn-full" href={s.ask()} target="_blank" rel="noreferrer" onClick={() => x.track("cr-desk-wa")}><Icon name="whatsapp" size={18} />{x.ui("Ask on WhatsApp", "WhatsApp पर पूछें")}</a>);
  if (s.call) acts.push(<a key="call" className="cr-btn cr-btn-line cr-btn-full" href={s.call} onClick={() => x.track("cr-desk-call")}><Icon name="phone" size={18} />{x.ui("Call", "कॉल")} {phoneText(x.phone?.value)}</a>);
  const notes = pointsOf(c, 4);
  return (
    <section data-sec="visit" className="cr-sec cr-desk-sec">
      <div className="cr-wrap">
        <div className="cr-desk" data-hours={hours.length ? "" : undefined}>
          {hours.length > 0 && (
            <div className="cr-desk-hours">
              <CrHead part="desk" title={x.ui("Timings", "समय")} />
              <OpenNow s={s} />
              <dl className="cr-hours">
                {hours.map((h, i) => <div key={i} data-slot={`visit.${i + 1}.hours`} data-today={rowDays(h.day).includes(today) ? "" : undefined}><dt>{x.t(h.day)}</dt><dd>{x.t(h.time)}</dd></div>)}
              </dl>
            </div>
          )}
          <div className="cr-desk-book">
            {hours.length ? <CrHead part="book" as="h3" title={s.book} /> : <CrHead part="desk" title={s.book} />}
            <div className="cr-desk-acts">{acts.map((a, i) => <span key={i} data-slot={`desk.${i + 1}.action`}>{a}</span>)}</div>
            {notes.length > 0 && <ul className="cr-notes">{notes.map((v) => <li key={v.n}><Icon name="check" size={16} strokeWidth={2.2} /><span data-slot={`about.${v.n}.point`}>{x.t(v.t)}</span></li>)}</ul>}
          </div>
        </div>
      </div>
    </section>
  );
}

/** A row's Book button words: the owner's own (the item's, else the website's, site.catalog), else "Book"; words naming WhatsApp
 *  are not put on a booking button. */
const bookWords = (s: S, it: AdvItem) => {
  const own = (it.item.ctaLabel ?? "").trim();
  const b = itemButtonLabel(s.card, own && !/whatsapp/i.test(own) ? own : undefined, "");
  return b.own && !/whatsapp/i.test(b.text) ? s.x.t(b.text) : s.x.ui("Book", "बुक करें");
};

/** Treatments / services as clear rows: the name, one line, the fee when given, and Book on each. */
function Treatments({ s, look }: { s: S; look?: string }) {
  const { x, c, cat, go, treats, shown } = s;
  if (!shown.length) return null;
  const priced = shown.some((d) => (d.item.price ?? d.item.mrp ?? "").trim());
  const own = (c.offerings?.title ?? "").trim();
  const title = own && !DEFAULT_TITLE.test(own) ? x.t(own)
    : s.beauty ? (priced ? x.ui("Services & prices", "सेवाएँ और दाम") : x.ui("Our services", "हमारी सेवाएँ"))
      : (priced ? x.ui("Treatments & fees", "इलाज और फ़ीस") : x.ui("Treatments", "इलाज"));
  // A line every row carries with only its own name swapped in says nothing about that row (food.tsx does the same).
  const bare = (it: AdvItem) => (it.item.desc ?? "").toLowerCase().split((it.item.name ?? "").toLowerCase()).join("").replace(/\s+/g, " ").trim();
  const bares = shown.map(bare).filter(Boolean);
  const pattern = new Set(bares.filter((b, i) => bares.indexOf(b) !== i));
  return (
    <section data-sec="services" className="cr-sec cr-treat" data-look={look}>
      <div className="cr-wrap cr-narrow">
        <CrHead part="services" kicker={s.beauty ? x.ui("What we do", "हम क्या करते हैं") : x.ui("What we treat", "हम क्या इलाज करते हैं")} title={title} />
        <ul className="cr-rows">
          {shown.map((it) => {
            const n = s.no(it); const line = pattern.has(bare(it)) ? "" : oneLine(it.item.desc);
            const price = (it.item.price ?? "").trim(); const mrp = (it.item.mrp ?? "").trim();
            const pic = s.thumbs.get(it.slug);
            return (
              <li key={it.slug} className="cr-row" data-pic={pic ? "" : undefined}>
                {pic && <a className="cr-row-pic" href={x.hrefFor(it.slug)} onClick={go(it.slug)} aria-label={x.t(it.item.name)}><Photo src={pic} alt={x.t(it.item.name)} slot={`item.${n}.photo`} sizes="72px" /></a>}
                <a className="cr-row-main" href={x.hrefFor(it.slug)} onClick={go(it.slug)}>
                  <span className="cr-row-name" data-slot={`item.${n}.name`}>{x.t(it.item.name)}</span>
                  {line && <span className="cr-row-line" data-slot={`item.${n}.line`}>{x.t(line)}</span>}
                </a>
                <div className="cr-row-end">
                  {(price || mrp) && <span className="cr-row-price" data-slot={`item.${n}.price`}>{price || mrp}{price && mrp && mrp !== price ? <s>{mrp}</s> : null}</span>}
                  <span data-slot="cta.action"><Book s={s} cls="cr-row-book" label={bookWords(s, it)} service={it.item.name} icon={false} track="cr-row-book" /></span>
                </div>
              </li>
            );
          })}
        </ul>
        {cat && treats.length > shown.length && <p className="cr-more" data-ui=""><a className="cr-btn cr-btn-line" href={cat.href} onClick={go(cat.slug)}>{s.beauty ? x.ui(`All services (${treats.length})`, `सभी सेवाएँ (${treats.length})`) : x.ui(`All treatments (${treats.length})`, `सभी इलाज (${treats.length})`)}<Icon name="arrow-right" size={16} /></a></p>}
      </div>
    </section>
  );
}

/** The person (or the practice) in their own words: a portrait in an arch, the name and role as written, the owner's paragraphs. */
function About({ s }: { s: S }) {
  const { c, x, portrait } = s;
  const paras = c.about?.paras ?? [];
  if (!paras.length) return null;
  const facts = c.facts.slice(0, 3);
  const eyebrow = s.doctor ? x.ui("Meet your doctor", "अपने डॉक्टर से मिलिए") : s.isPerson ? x.ui("The person behind it", "आपसे मिलिए") : x.ui("About us", "हमारे बारे में");
  return (
    <section data-sec="about" className="cr-sec cr-about">
      <div className="cr-wrap cr-about-in" data-pic={portrait ? "" : undefined}>
        {portrait && <div className="cr-about-pic"><div className="cr-arch cr-arch-tall"><Photo src={portrait} alt={x.t(s.isPerson ? s.person : c.name)} slot={portrait === c.about?.image ? "about.photo" : "owner.photo"} sizes="(min-width:900px) 420px, 100vw" /></div></div>}
        <div>
          <CrHead part="about" kicker={eyebrow} titleSlot={s.isPerson ? "owner.name" : undefined} title={s.isPerson ? x.t(s.person) : x.t(c.about?.title || x.ui(`About ${c.name}`, `${c.name} के बारे में`))} />
          {s.isPerson && s.role && <p className="cr-role" data-slot="owner.role">{x.t(s.role)}</p>}
          {paras.slice(0, 2).map((p, i) => <p key={i} className="cr-about-p" data-slot={`about.${i + 1}.text`}>{x.t(p)}</p>)}
          {facts.length > 0 && <div className="cr-facts">{facts.map((f, i) => <div key={i} data-slot={`trust.${i + 1}.item`}><b>{x.t(f.value)}</b><span>{x.t(f.label)}</span></div>)}</div>}
          <div className="cr-about-btns" data-slot="cta.action"><Book s={s} cls="cr-btn cr-btn-acc" label={s.isPerson ? x.ui(`Book with ${s.person}`, `${s.person} से मिलने का समय लें`) : s.book} track="cr-about-book" /></div>
        </div>
      </div>
    </section>
  );
}

/** The place: tall arched photographs in a row (swiped on a phone). */
function Photos({ s }: { s: S }) {
  const { c, x, shots } = s;
  if (shots.length < 3) return null;
  const list = shots.slice(0, Math.min(6, x.galleryMax ?? 6));
  const urls = list.map((g) => g.url);
  return (
    <section data-sec="gallery" className="cr-sec">
      <div className="cr-wrap"><CrHead part="gallery" title={s.beauty ? x.ui("A look inside", "अंदर की एक झलक") : x.ui("Inside the clinic", "क्लिनिक के अंदर")} /></div>
      <div className="cr-strip-pics">
        {list.map((g, i) => <button key={g.url} type="button" className="cr-shot" onClick={() => x.zoom(urls, i, g.label)} aria-label={g.label || `${x.ui("Photo", "फ़ोटो")} ${i + 1}`}><Photo src={g.url} alt={g.label || x.ui("Photo", "फ़ोटो")} slot={gallerySlot(c, g.url)} sizes="(min-width:900px) 300px, 70vw" /></button>)}
      </div>
    </section>
  );
}

function Reviews({ s }: { s: S }) {
  const { c, x } = s;
  const avgOff = useContext(HeadsCtx)?.proof?.avg === "off";
  const revs = c.reviews.items.filter((r) => !r.sample && (r.text ?? "").trim());
  if (revs.length < 2) return null;
  const who = s.beauty ? x.ui("clients", "ग्राहकों") : x.ui("patients", "मरीज़ों");
  const [first, ...rest] = revs.slice(0, 3);
  const stars = (n: number) => <span className="cr-stars" data-ui="" aria-label={`${n} / 5`}>{"★".repeat(Math.max(0, Math.min(5, Math.round(n))))}</span>;
  return (
    <section data-sec="proof" className="cr-sec cr-tint">
      <div className="cr-wrap">
        <CrHead part="proof" title={c.reviews.total >= 3 && !avgOff ? x.ui(`Rated ${c.reviews.avg.toFixed(1)} by ${c.reviews.total} ${who}`, `${c.reviews.total} ${who} ने दी ${c.reviews.avg.toFixed(1)} रेटिंग`) : x.ui(`What ${who} say`, `${who} की राय`)} />
        <div className="cr-revs">
          <figure className="cr-rev cr-rev-big">{first.rating ? stars(first.rating) : null}<blockquote data-slot="review.1.text">{x.t(first.text)}</blockquote><figcaption data-slot="review.1.name">{first.name}</figcaption></figure>
          <div className="cr-rev-side">{rest.map((r, i) => <figure key={i} className="cr-rev">{r.rating ? stars(r.rating) : null}<blockquote data-slot={`review.${i + 2}.text`}>{x.t(r.text)}</blockquote><figcaption data-slot={`review.${i + 2}.name`}>{r.name}</figcaption></figure>)}</div>
        </div>
      </div>
    </section>
  );
}

function Faq({ s }: { s: S }) {
  const { c, x } = s;
  if (c.faq.length < 2) return null;
  return (
    <section data-sec="faq" className="cr-sec">
      <div className="cr-wrap cr-narrow">
        <CrHead part="faq" title={x.ui("Before your visit", "आने से पहले")} />
        <div className="cr-faq">{c.faq.slice(0, 6).map((f, i) => <details key={i}><summary data-slot={`faq.${i + 1}.q`}>{x.t(f.q)}</summary><p data-slot={`faq.${i + 1}.a`}>{x.t(f.a)}</p></details>)}</div>
      </div>
    </section>
  );
}

/** The way there: the address, the map and a call. */
function Visit({ s }: { s: S }) {
  const { c, x } = s;
  const v = c.visit;
  if (!v?.address) return null;
  return (
    <section data-sec="visit" className="cr-sec">
      <div className="cr-wrap">
        <div className="cr-visit">
          <span className="cr-visit-ic" aria-hidden="true"><Icon name="pin" size={26} /></span>
          <div className="cr-visit-txt">
            <CrHead part="visit" title={x.ui("How to reach us", "हम तक कैसे पहुँचें")} />
            <p className="cr-visit-line" data-slot="visit.address">{x.t(v.address)}</p>
          </div>
          <div className="cr-visit-btns">
            {s.map && <a className="cr-btn cr-btn-acc" data-slot="visit.map" href={s.map} target="_blank" rel="noreferrer" onClick={() => x.track("cr-visit-map")}><Icon name="directions" size={18} />{x.ui("Get directions", "रास्ता देखें")}</a>}
            {s.call && <a className="cr-btn cr-btn-line" data-slot="contact.phone" href={s.call} onClick={() => x.track("cr-visit-call")}><Icon name="phone" size={18} />{phoneText(x.phone?.value)}</a>}
          </div>
        </div>
      </div>
    </section>
  );
}

function Talk({ s }: { s: S }) {
  const { x } = s;
  const h = useHeadWords("cta", { title: x.ui("Book your visit", "अपनी विज़िट बुक करें"), line: s.call ? x.ui("Pick a day and a free time, or call us.", "दिन और खाली समय चुनें, या हमें कॉल करें।") : x.ui("Pick a day and a free time.", "दिन और खाली समय चुनें।") });
  return (
    <section data-sec="cta" className="cr-sec">
      <div className="cr-wrap">
        <div className="cr-talk">
          {h.kicker && <p className="cr-talk-k" data-slot="cta.kicker">{h.kicker}</p>}
          <h2 data-slot="cta.title">{h.title}</h2>
          <p data-slot="cta.lede">{h.line}</p>
          <div className="cr-talk-btns" data-slot="cta.action">
            <Book s={s} cls="cr-btn cr-btn-white" track="cr-talk-book" />
            {s.call ? <a className="cr-btn cr-btn-ghost" data-slot="contact.phone" href={s.call} onClick={() => x.track("cr-talk-call")}><Icon name="phone" size={18} />{x.ui("Call now", "अभी कॉल करें")}</a>
              : x.wa ? <a className="cr-btn cr-btn-ghost" data-slot="contact.whatsapp" href={s.ask()} target="_blank" rel="noreferrer" onClick={() => x.track("cr-talk-wa")}><Icon name="whatsapp" size={18} />WhatsApp</a> : null}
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
    "care-desk": <Desk s={s} />, "care-treat": <Treatments s={s} look={partAttr("care", parts, "care-treat")} />, about: <About s={s} />, "care-photos": <Photos s={s} />,
    reviews: <Reviews s={s} />, faq: <Faq s={s} />, visit: <Visit s={s} />, talk: <Talk s={s} />,
  };
  return (<><WholeHero c={s.c} x={s.x} photo={s.hero} draw={(c, hero) => <Hero s={{ ...s, c, hero }} look={partAttr("care", parts, "hero")} />} /><HomeParts list={CARE_SECTIONS} parts={parts} draw={draw} inner="cr-inner" /></>);
}

export function CareSite(props: Props) {
  const s = useCare(props);
  const { route, fallback } = props;
  const parts = props.parts ?? {};
  const body: ReactNode = route.kind === "home" ? <Home s={s} parts={parts} /> : fallback;
  const reach = s.x.wa ? { href: s.ask(), ext: true, icon: "whatsapp" as const, label: "WhatsApp" } : s.call ? { href: s.call, ext: false, icon: "phone" as const, label: s.x.ui("Call", "कॉल") } : null;
  return (
    <div className="cr" data-kind={s.beauty ? "beauty" : "clinic"} data-tone={partTone("care", parts)}>
      <Header s={s} logo={props.logo} lang={props.lang} />
      <main id="adv-main" tabIndex={-1} key={route.kind === "item" ? route.item.slug : route.kind === "page" ? route.entry.slug : "home"} className={route.kind === "home" ? "" : "cr-inner"}>{body}<HomeDrafts /></main>
      <Footer s={s} />
      {/* A bar at the foot of a phone screen (Book + WhatsApp / Call); one floating Book button on a computer. */}
      <div className="cr-dock">
        <Book s={s} cls="cr-btn cr-btn-acc cr-dock-book" track="cr-dock-book" />
        {reach && <a className="cr-btn cr-btn-line cr-dock-reach" href={reach.href} {...(reach.ext ? { target: "_blank", rel: "noreferrer" } : {})} aria-label={reach.label} onClick={() => s.x.track("cr-dock-reach")}><Icon name={reach.icon} size={20} /></a>}
      </div>
    </div>
  );
}

export const CARE_CSS = `
.cr{--hu:var(--h,195);--bg:#fff;--tint:oklch(.975 .012 var(--hu));--tint2:oklch(.945 .026 var(--hu));--ink:oklch(.25 .03 var(--hu));--mu:oklch(.47 .025 var(--hu));--ln:oklch(.91 .016 var(--hu));--acc:oklch(.48 .095 var(--hu));--acc-d:oklch(.36 .08 var(--hu));--r:20px;background:var(--bg);color:var(--ink);font-family:var(--font-text);font-size:16px;line-height:1.6;overflow-x:clip}
:where(.cr) a{color:inherit;text-decoration:none}
:where(.cr) button{font:inherit;background:none;border:0;cursor:pointer;color:inherit}
.cr-wrap{max-width:1140px;margin:0 auto;padding:0 20px}
.cr-narrow{max-width:860px}
.cr-strip{background:var(--tint);border-bottom:1px solid var(--ln);font-size:15px}
.cr-strip-in{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:40px;flex-wrap:wrap}
.cr-strip .cr-open{margin:0;padding:0;background:none}
.cr-strip-call{display:inline-flex;align-items:center;gap:6px;font-weight:600;color:var(--acc-d);min-height:40px}
.cr-hd{position:sticky;top:0;z-index:40;background:rgba(255,255,255,.96);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border-bottom:1px solid var(--ln)}
.cr-hd-bar{display:flex;align-items:center;gap:16px;height:66px}
.cr-logo{display:flex;align-items:center;min-width:0;max-width:56%;font-family:var(--font-display);font-size:21px}
.cr-logo img{max-height:44px;width:auto}
.cr-nav{display:none;gap:26px;margin-left:auto;font-size:15px;color:var(--mu)}
.cr-nav a{padding:10px 0;border-bottom:1.5px solid transparent}
.cr-nav a[data-on],.cr-nav a:hover{color:var(--ink);border-color:var(--acc)}
.cr-hd-r{display:flex;align-items:center;gap:8px;margin-left:auto}
.cr-round{width:44px;height:44px;border-radius:calc(14px*var(--rk,1));display:grid;place-items:center;border:1px solid var(--ln);background:#fff}
.cr-menu{border-top:1px solid var(--ln);padding:8px 20px 16px;display:grid;background:#fff}
.cr-menu a{padding:12px 4px;border-bottom:1px solid var(--ln)}
.cr-menu-lang{padding-top:12px}
@media(min-width:900px){.cr-nav{display:flex}.cr-hd-r{margin-left:18px}}
.cr-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:50px;padding:0 22px;border-radius:calc(14px*var(--rk,1));font-weight:600;font-size:16px;white-space:nowrap;transition:background .15s,border-color .15s,transform .15s}
.cr-btn:active{transform:scale(.98)}
.cr-btn-sm{min-height:44px;padding:0 16px;font-size:15px}
.cr-btn-acc{background:var(--acc);color:#fff}.cr-btn-acc:hover{background:var(--acc-d)}
.cr-btn-line{border:1.5px solid var(--ln);background:#fff;color:var(--ink)}.cr-btn-line:hover{border-color:var(--acc)}
.cr-btn-white{background:#fff;color:var(--acc-d)}
.cr-btn-ghost{border:1.5px solid rgba(255,255,255,.55);color:#fff}
.cr-btn-full{width:100%}
.cr-open{display:inline-flex;align-items:center;gap:8px;font-size:15px;font-weight:600;color:var(--ink)}
.cr-open i{width:9px;height:9px;border-radius:9px;background:#d99a3c}
.cr-open[data-state=open] i{background:#2f9e5b;box-shadow:0 0 0 4px rgba(47,158,91,.18)}
.cr-hero{padding:44px 0 56px;background:linear-gradient(180deg,var(--tint) 0%,#fff 100%)}
.cr-hero-in{display:grid;gap:36px;align-items:center}
@media(min-width:900px){.cr-hero{padding:72px 0 80px}.cr-hero-in{grid-template-columns:minmax(0,1.1fr) minmax(0,.9fr);gap:64px}}
.cr-hero-plain .cr-hero-txt{max-width:720px}
.cr-kicker{font-size:15px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--acc);margin:0 0 14px}
.cr-kicker:lang(hi),.cr:lang(hi) .cr-kicker{letter-spacing:0;text-transform:none}
.cr-h1{font-family:var(--font-display);font-weight:400;font-size:clamp(36px,6.4vw,64px);line-height:1.08;letter-spacing:-.015em;margin:0;max-width:18ch}
.cr-lede{font-size:clamp(17px,2vw,19px);color:var(--mu);margin:18px 0 0;max-width:46ch}
.cr-who{display:flex;align-items:stretch;gap:14px;margin:24px 0 0}
.cr-who-bar{width:3px;border-radius:3px;background:var(--acc)}
.cr-who b{display:block;font-size:18px;font-weight:600}
.cr-who small{display:block;font-size:15px;color:var(--mu)}
.cr-hero-btns{display:flex;flex-wrap:wrap;gap:10px;margin:28px 0 18px}
.cr-hero-btns>span{display:contents}
.cr-hero-pic{position:relative}
.cr-arch{position:relative;overflow:hidden;border-radius:999px 999px var(--r) var(--r);aspect-ratio:4/5;background:var(--tint2);max-height:560px}
.cr-arch img{width:100%;height:100%;object-fit:cover}
.cr-hero-pic .cr-arch{margin-left:auto;max-width:460px}
.cr-rate{position:absolute;left:0;bottom:28px;display:flex;align-items:center;gap:8px;margin:0;padding:12px 18px;border-radius:calc(16px*var(--rk,1));background:#fff;box-shadow:0 12px 30px -12px rgba(0,0,0,.25);font-size:15px}
.cr-rate svg{color:#e0a526}
.cr-rate b{font-size:18px}
.cr-rate span{color:var(--mu)}
@media(max-width:899px){.cr-hero-pic .cr-arch{aspect-ratio:1/1;max-width:none;border-radius:999px 999px var(--r) var(--r)}.cr-rate{left:12px;bottom:16px}}
.cr-sec{padding:64px 0}
.cr-tint{background:var(--tint)}
.cr-h2{font-family:var(--font-display);font-weight:400;font-size:clamp(28px,4vw,42px);line-height:1.15;letter-spacing:-.01em;margin:0 0 24px}
.cr-head-line{margin:-12px 0 24px;max-width:60ch;font-size:17px;color:var(--mu)}
.cr-visit .cr-head-line{margin:0 0 8px}
.cr-h3{font-family:var(--font-display);font-weight:400;font-size:24px;line-height:1.2;margin:0 0 16px}
.cr-eyebrow{color:var(--acc);font-weight:600;font-size:15px;letter-spacing:.06em;text-transform:uppercase;margin:0 0 10px}
.cr:lang(hi) .cr-eyebrow{letter-spacing:0;text-transform:none}
.cr-desk-sec{padding-top:8px}
.cr-desk{display:grid;gap:0;border:1px solid var(--ln);border-radius:calc(var(--r) + 4px);overflow:hidden;background:#fff;box-shadow:0 24px 50px -36px rgba(0,0,0,.3)}
@media(min-width:860px){.cr-desk[data-hours]{grid-template-columns:1.1fr 1fr}}
.cr-desk-hours{padding:28px 22px;background:var(--tint)}
.cr-desk-hours .cr-h2{margin-bottom:8px}
.cr-desk-book{padding:28px 22px}
@media(min-width:700px){.cr-desk-hours,.cr-desk-book{padding:36px 40px}}
.cr-hours{margin:18px 0 0;display:grid}
.cr-hours div{display:flex;justify-content:space-between;gap:16px;padding:12px 12px;border-bottom:1px solid var(--ln);border-radius:calc(10px*var(--rk,1))}
.cr-hours div:last-child{border-bottom:0}
.cr-hours div[data-today]{background:#fff;border-color:transparent;box-shadow:inset 3px 0 0 var(--acc)}
.cr-hours dt{font-weight:600}
.cr-hours dd{margin:0;color:var(--mu);text-align:right}
.cr-hours div[data-today] dd{color:var(--ink)}
.cr-desk-acts{display:grid;gap:10px}
.cr-desk-acts>span{display:contents}
.cr-notes{list-style:none;display:grid;gap:8px;margin:20px 0 0;padding:0;color:var(--mu);font-size:15px}
.cr-notes li{display:flex;align-items:center;gap:8px}
.cr-notes svg{color:var(--acc);flex:none}
.cr-rows{list-style:none;margin:0;padding:0;border-top:1px solid var(--ln)}
.cr-row{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:6px 16px;padding:18px 0;border-bottom:1px solid var(--ln)}
.cr-row[data-pic]{grid-template-columns:72px minmax(0,1fr) auto}
.cr-row-pic{display:block;width:72px;height:72px;border-radius:calc(16px*var(--rk,1));overflow:hidden;background:var(--tint2)}
.cr-row-pic img{width:100%;height:100%;object-fit:cover}
.cr-row-main{display:grid;gap:2px;min-width:0}
.cr-row-name{font-size:18px;font-weight:600;overflow-wrap:anywhere}
.cr-row-line{font-size:15px;color:var(--mu)}
.cr-row-end{display:flex;align-items:center;gap:14px}
.cr-row-end>span{display:contents}
.cr-row-price{font-weight:600;font-size:17px;white-space:nowrap}
.cr-row-price s{color:var(--mu);font-weight:400;font-size:15px;margin-left:6px}
.cr-row-book{min-height:44px;padding:0 16px;border-radius:calc(12px*var(--rk,1));background:var(--tint);color:var(--acc-d);font-weight:600;font-size:15px;white-space:nowrap}
.cr-row-book:hover{background:var(--tint2)}
@media(max-width:600px){.cr-row,.cr-row[data-pic]{grid-template-columns:minmax(0,1fr)}.cr-row[data-pic]{grid-template-columns:64px minmax(0,1fr)}.cr-row-pic{width:64px;height:64px;grid-row:span 2}.cr-row-end{justify-content:space-between}}
.cr-more{margin:24px 0 0}
.cr-about{background:var(--tint)}
.cr-about-in{display:grid;gap:32px;align-items:center}
@media(min-width:900px){.cr-about-in[data-pic]{grid-template-columns:5fr 7fr;gap:64px}}
.cr-arch-tall{aspect-ratio:3/4;max-width:420px}
.cr-role{margin:-14px 0 18px;color:var(--mu);font-size:17px}
.cr-about-p{margin:0 0 14px;font-size:17px;max-width:60ch}
.cr-facts{display:flex;flex-wrap:wrap;gap:12px;margin-top:22px}
.cr-facts div{display:grid;padding:14px 18px;border-radius:calc(16px*var(--rk,1));background:#fff;border:1px solid var(--ln);min-width:120px}
.cr-facts b{font-family:var(--font-display);font-weight:400;font-size:26px;color:var(--acc-d);line-height:1.15}
.cr-facts span{color:var(--mu);font-size:15px}
.cr-about-btns{margin-top:26px;display:flex}
.cr-about-btns .cr-btn{white-space:normal;text-align:center}
/* A phone: the hours and the number on one line. */
@media(max-width:420px){.cr-strip,.cr-strip .cr-open{font-size:13px}.cr-strip-in{gap:0 8px}}
.cr-strip-pics{display:flex;gap:14px;overflow-x:auto;scroll-snap-type:x mandatory;padding:0 max(20px,calc((100vw - 1100px)/2)) 6px;scrollbar-width:none}
.cr-strip-pics::-webkit-scrollbar{display:none}
.cr-shot{flex:0 0 min(300px,68vw);aspect-ratio:3/4;padding:0;border-radius:999px 999px var(--r) var(--r);overflow:hidden;scroll-snap-align:start;background:var(--tint2)}
.cr-shot:nth-child(even){border-radius:var(--r)}
.cr-shot img{width:100%;height:100%;object-fit:cover;transition:transform .4s}
.cr-shot:hover img{transform:scale(1.03)}
.cr-revs{display:grid;gap:14px}
@media(min-width:900px){.cr-revs{grid-template-columns:1.2fr 1fr}}
.cr-rev{margin:0;padding:24px;border-radius:var(--r);background:#fff;border:1px solid var(--ln)}
.cr-rev blockquote{margin:6px 0 0;font-size:17px}
.cr-rev figcaption{margin-top:14px;font-weight:600;color:var(--mu);font-size:15px}
.cr-rev-big{padding:32px 28px}
.cr-rev-big blockquote{font-family:var(--font-display);font-size:clamp(22px,2.6vw,28px);line-height:1.35}
.cr-rev-side{display:grid;gap:14px}
.cr-stars{color:#e0a526;letter-spacing:2px;font-size:16px}
.cr-faq details{border:1px solid var(--ln);border-radius:calc(16px*var(--rk,1));margin-bottom:10px;padding:0 20px;background:#fff}
.cr-faq details[open]{background:var(--tint)}
.cr-faq summary{cursor:pointer;list-style:none;padding:16px 40px 16px 0;font-weight:600;font-size:17px;position:relative;min-height:44px}
.cr-faq summary::-webkit-details-marker{display:none}
.cr-faq summary::after{content:"+";position:absolute;right:0;top:14px;width:28px;height:28px;border-radius:99px;display:grid;place-items:center;background:var(--tint2);color:var(--acc-d);font-size:20px;line-height:1}
.cr-faq details[open] summary::after{content:"–";background:#fff}
.cr-faq p{margin:0 0 18px;color:var(--mu)}
.cr-visit{display:grid;gap:20px;padding:28px 22px;border-radius:calc(var(--r) + 4px);border:1px solid var(--ln);background:#fff}
@media(min-width:860px){.cr-visit{grid-template-columns:auto 1fr auto;align-items:center;padding:36px 40px;gap:28px}}
.cr-visit-ic{width:60px;height:72px;border-radius:999px 999px 14px 14px;display:grid;place-items:center;background:var(--tint2);color:var(--acc-d)}
.cr-visit .cr-h2{margin-bottom:8px}
.cr-visit-line{margin:0;font-size:17px;color:var(--mu)}
.cr-visit-btns{display:flex;flex-wrap:wrap;gap:10px}
.cr-talk{position:relative;overflow:hidden;background:var(--acc-d);color:#fff;border-radius:calc(var(--r) + 8px);padding:52px 24px;text-align:center}
.cr-talk::before{content:"";position:absolute;left:50%;top:-140px;width:360px;height:360px;transform:translateX(-50%);border-radius:999px;border:1px solid rgba(255,255,255,.16);box-shadow:0 0 0 40px rgba(255,255,255,.04),0 0 0 80px rgba(255,255,255,.03);pointer-events:none}
.cr-talk h2{position:relative;font-family:var(--font-display);font-weight:400;font-size:clamp(30px,4.6vw,46px);line-height:1.12;margin:0}
.cr-talk p{position:relative;margin:12px auto 0;max-width:44ch;opacity:.9}
.cr-talk .cr-talk-k{margin:0 0 10px;font-weight:600;font-size:15px;opacity:1}
.cr-talk-btns{position:relative;display:flex;flex-wrap:wrap;gap:10px;justify-content:center;margin-top:26px}
.cr-ft{background:var(--tint);color:var(--ink);padding:36px 0 24px;margin-top:24px;border-top:1px solid var(--ln)}
@media(max-width:899px){.cr-ft{padding-bottom:76px}}
.cr-ft-in{display:grid;gap:24px}
@media(min-width:900px){.cr-ft-in{grid-template-columns:1fr 1fr}}
.cr-ft-name{font-family:var(--font-display);font-size:26px;margin:0 0 8px}
.cr-ft-line{margin:4px 0;color:var(--mu)}
.cr-ft-tel{display:inline-flex;align-items:center;min-height:44px;font-weight:600;color:var(--ink)}
.cr-ft-nav{display:flex;flex-wrap:wrap;gap:0 18px;align-content:flex-start}
.cr-ft-nav a{display:flex;align-items:center;min-height:44px}
@media(max-width:599px){.cr-ft-nav{display:grid;grid-template-columns:1fr 1fr}}
.cr-ft-bottom{margin-top:28px;padding-top:18px;border-top:1px solid var(--ln);font-size:15px;color:var(--mu)}
.cr-dock{position:fixed;left:0;right:0;bottom:0;z-index:45;display:flex;gap:10px;padding:10px 16px max(10px,env(safe-area-inset-bottom));background:rgba(255,255,255,.96);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border-top:1px solid var(--ln)}
.cr-dock-book{flex:1}
.cr-dock-reach{width:54px;padding:0;flex:none}
@media(min-width:900px){.cr-dock{left:auto;right:20px;bottom:20px;padding:0;background:none;border:0;backdrop-filter:none;-webkit-backdrop-filter:none}.cr-dock-book{box-shadow:0 12px 28px -10px rgba(0,0,0,.35)}.cr-dock-reach{display:none}}
/* The card chat's "Ask" button sits in the same corner on a computer: the Book button goes above it; on a phone it sits above the bar. */
.site:has(> .shadow-float) .cr-dock{bottom:84px}
@media(max-width:899px){.site:has(> .shadow-float) .cr-dock{bottom:0}}
.cr-inner{padding:28px 0 40px}
/* An inner page: no white strips between its tinted sections, and air under the small line over a heading. */
.cr:not([data-tone=night]):has(>.cr-inner){background:transparent}
.cr-inner .kicker+h2{margin-top:10px}
/* The owner's looks (lib/design-parts.ts): the banner "cover" / "type", the treatments "cards" / "rail". No attribute = the first look. */
.cr-hero[data-look=cover]{position:relative;display:flex;align-items:flex-end;min-height:min(80vh,680px);padding:120px 0 44px;background:var(--acc-d);color:#fff;overflow:hidden}
.cr-hero[data-look=cover] .cr-wrap{width:100%}
.cr-hero[data-look=cover] .cr-hero-in{grid-template-columns:minmax(0,1fr)}
.cr-hero[data-look=cover] .cr-hero-pic{position:absolute;inset:0}
.cr-hero[data-look=cover] .cr-arch{height:100%;max-width:none;max-height:none;aspect-ratio:auto;border-radius:0;margin:0}
.cr-hero[data-look=cover] .cr-hero-pic::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,oklch(.25 .04 var(--hu) / .2) 0%,oklch(.22 .05 var(--hu) / .88) 100%)}
.cr-hero[data-look=cover] .cr-hero-txt{position:relative;z-index:1}
.cr-hero[data-look=cover] .cr-kicker,.cr-hero[data-look=cover] .cr-open{color:#fff}
.cr-hero[data-look=cover] .cr-lede,.cr-hero[data-look=cover] .cr-who small{color:rgba(255,255,255,.9)}
.cr-hero[data-look=cover] .cr-who-bar{background:#fff}
.cr-hero[data-look=cover] .cr-rate{left:16px;top:16px;bottom:auto;z-index:1;color:var(--ink)}
.cr-hero[data-look=type] .cr-hero-in{grid-template-columns:minmax(0,1fr);gap:24px;text-align:center}
.cr-hero[data-look=type] .cr-hero-pic{order:-1;display:grid;justify-items:center;gap:12px}
.cr-hero[data-look=type] .cr-arch{width:min(44vw,190px);max-width:none;aspect-ratio:1;border-radius:999px;margin:0}
.cr-hero[data-look=type] .cr-rate{position:static;box-shadow:none;border:1px solid var(--ln);padding:8px 14px}
.cr-hero[data-look=type] .cr-h1{margin:0 auto;font-size:clamp(38px,7.4vw,76px)}
.cr-hero[data-look=type] .cr-lede{margin:18px auto 0}
.cr-hero[data-look=type] .cr-who,.cr-hero[data-look=type] .cr-hero-btns{justify-content:center}
.cr-hero[data-look=type] .cr-who{text-align:left}
.cr-hero-plain[data-flat=type] .cr-hero-txt{margin:0 auto;text-align:center}
.cr-hero-plain[data-flat=type] .cr-h1,.cr-hero-plain[data-flat=type] .cr-lede{margin-left:auto;margin-right:auto}
.cr-hero-plain[data-flat=type] .cr-who,.cr-hero-plain[data-flat=type] .cr-hero-btns{justify-content:center}
.cr-treat[data-look] .cr-narrow{max-width:1140px}
.cr-treat[data-look] .cr-rows{border-top:0}
.cr-treat[data-look] .cr-row{display:flex;flex-direction:column;align-items:stretch;gap:12px;padding:20px;border:1px solid var(--ln);border-radius:var(--r);background:#fff}
.cr-treat[data-look] .cr-row-pic{width:64px;height:64px;border-radius:999px}
.cr-treat[data-look] .cr-row-end{margin-top:auto;padding-top:12px;border-top:1px solid var(--ln);justify-content:space-between}
.cr-treat[data-look=cards] .cr-rows{display:grid;gap:14px}
@media(min-width:640px){.cr-treat[data-look=cards] .cr-rows{grid-template-columns:1fr 1fr}}
@media(min-width:1000px){.cr-treat[data-look=cards] .cr-rows{grid-template-columns:repeat(3,1fr)}}
.cr-treat[data-look=rail] .cr-rows{display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;margin:0 -20px;padding:4px 20px 14px;scrollbar-width:thin;-webkit-overflow-scrolling:touch}
.cr-treat[data-look=rail] .cr-row{flex:0 0 min(78vw,290px);scroll-snap-align:start;scroll-margin-left:20px}
/* 27 Dec 2026: the space under the headings. The shared base (.site[data-adv] h2{margin:0}) is stronger than a single class, so the
   margins written above never held: a heading sat on its list and the doctor's name on the degrees. */
.site .cr .cr-h2{margin-bottom:24px}.site .cr .cr-h3{margin-bottom:16px}
.site .cr :is(.cr-desk-hours,.cr-visit) .cr-h2{margin-bottom:8px}
/* The owner's colours "night" (design-parts.ts DESIGN_TONES): deep indigo and gold. No attribute = the light page above. The shared
   tokens (--paper, --accent …) are set as well, so the inner pages, drawn by the library, stand on the same night. */
.cr[data-tone=night]{--bg:#0d0f2b;--tint:#12153a;--tint2:#1d2153;--ink:#f6f0e0;--mu:#bdb9cf;--ln:#2d3166;--card:#161a45;--acc:#dfb560;--acc-d:#f0cd86;
  --paper:#0d0f2b;--paper-2:#12153a;--paper-3:#1d2153;--alt:#161a45;--muted:#bdb9cf;--line:#2d3166;--accent:#dfb560;--accent-soft:#2a2550;--accent-deep:#f0cd86;--on-accent:#1b1406;--hero-ink:#080a20;--hero-text:#f6f0e0;--hero-muted:#c9c4d6;--gold:#dfb560;--star:#dfb560;--ring:#dfb560;color-scheme:dark}
.cr[data-tone=night] .cr-hd,.cr[data-tone=night] .cr-dock{background:rgba(13,15,43,.94)}
.cr[data-tone=night] :is(.cr-round,.cr-menu,.cr-btn-line,.cr-rate,.cr-desk,.cr-facts div,.cr-rev,.cr-faq details,.cr-visit,.cr-hours div[data-today]){background:var(--card)}
.cr[data-tone=night] .cr-treat[data-look] .cr-row{background:var(--card)}
.cr[data-tone=night] .cr-faq details[open]{background:var(--tint2)}
.cr[data-tone=night] .cr-faq details[open] summary::after{background:var(--bg)}
.cr[data-tone=night] .cr-btn-acc{color:#1b1406}
.cr[data-tone=night] .cr-row-book{background:rgba(223,181,96,.14)}
.cr[data-tone=night] .cr-row-book:hover{background:rgba(223,181,96,.24)}
.cr[data-tone=night] .cr-hero{background:linear-gradient(180deg,var(--tint) 0%,var(--bg) 100%)}
.cr[data-tone=night] .cr-hero[data-look=cover]{background:#080a20}
.cr[data-tone=night] .cr-hero[data-look=cover] .cr-hero-pic::after{background:linear-gradient(180deg,rgba(13,15,43,.15) 0%,rgba(9,11,33,.92) 100%)}
.cr[data-tone=night] .cr-hero[data-look=cover] .cr-kicker{color:#f0cd86}
.cr[data-tone=night] .cr-hero[data-look=cover] .cr-who-bar{background:#dfb560}
.cr[data-tone=night] .cr-talk{background:#4a1026;color:#f9ecd2}
.cr[data-tone=night] .cr-btn-white{background:#dfb560;color:#1b1406}
.cr[data-tone=night] .cr-logo img{background:#fff;border-radius:calc(8px*var(--rk,1));padding:3px}
@media(max-width:520px){.cr-sec{padding:48px 0}.cr-hd-cta{display:none}.cr-hero-btns .cr-btn{flex:1 1 auto}.cr-visit-btns .cr-btn{flex:1 1 auto}}
@media (prefers-reduced-motion:reduce){.cr-shot img,.cr-btn{transition:none}}
`;
