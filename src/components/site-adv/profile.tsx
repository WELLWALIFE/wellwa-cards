"use client";
// "The Profile" — a whole-page design for a personal brand (roadmap Phase 6): a political leader, sarpanch or councillor, and a
// temple, NGO, samaj or club. Written from what makes such a page work on a phone, no code, words or pictures of any real party,
// leader or organisation:
//   • people first: a big photograph from the ground, the name set large on a deep plate under it, the portrait when the owner
//     gave one, one line of what they stand for, and the next step (send a request / join / call) at once;
//   • the ways to reach the office and how a request moves (the owner's own steps), the work and the causes as the owner wrote
//     them, the latest updates, a photo story of the events, the about in their own voice, the points they hold to, the office
//     with its hours, questions, and a closing band;
//   • a white page, one deep colour (civic blue for a person, saffron and maroon for an organisation), one marigold rule, a bold
//     heading face, square corners and big photographs.
// Everything comes from the card (SiteContent + the items + the updates): a part with nothing to show is left out. No achievement,
// number of people helped, party, post or quote is ever written by the design.
//
// Slot names (lib/site-slots.ts; `data-slot`, lists numbered from 1 by their place in the DATA list): reach → cta (`quick.*`, the
// steps `step.*`), work → services (`item.<n>.*`), news → gallery (`update.*`), moments → gallery, about, points → trust
// (`about.<n>.point`), reviews → proof, visit, faq, talk → cta.
import { HomeDrafts } from "@/components/site-adv/draft-host";
import { HomeParts } from "@/components/site-adv/home-parts";
import { useEffect, useState, type ReactNode } from "react";
import { WholeHero } from "@/components/site-adv/hero-slides";
import type { Card } from "@/lib/types";
import { partAttr, partTone } from "@/lib/design-parts";
import { PROFILE_SECTIONS, type AdvItem, type AdvancedSpec, type ShowroomParts, type ShowroomSection } from "@/lib/site-advanced";
import type { SiteContent } from "@/components/site-adv/content";
import type { AdvCtxPlus, AdvPageEntry } from "@/components/site-adv/nav";
import { HeadCta, MenuLinks } from "@/components/site-adv/nav";
import type { AdvRoute } from "@/components/site-adv/pages";
import type { SiteUpdate } from "@/components/site-view";
import { BannerPic, FootLine, HeroBadge, HeroBtns, HeroH, Photo, pointsOf, useHeadWords } from "@/components/site-adv/shared";
import { itemButtonLabel } from "@/lib/site-catalog";
import { Icon } from "@/components/site-icons";
import { linkHref } from "@/components/link-icon";
import { cleanBannerPhoto } from "@/lib/site-quality";
import { isOrgTrade } from "@/lib/site-recipes";
import { SiteLegalLinks } from "@/components/site-legal-links";
import { rupeeCommas } from "@/lib/cart";

/** The spec of the Profile design (the fixed template "<group>-profile": leader-profile, community-profile). */
export const isProfile = (spec: AdvancedSpec): boolean => typeof spec.seed === "string" && /\|fix:[a-z]+-profile\b/.test(spec.seed);

/** Who the page speaks for: a leader (a person in public life), an organisation people join, another organisation (a temple, a
 *  society), or a single person. It sets the words of the buttons and the page's deep colour. */
type Who = "leader" | "join" | "org" | "person";
const whoOf = (card: Card): Who => {
  const k = card.seo?.categoryKey ?? "";
  if (/^(political|mla)$/.test(k)) return "leader";
  if (/^(ngo|samaj|club|union)$/.test(k)) return "join";
  if (isOrgTrade(k) || /^(housing|community)$/.test(k)) return "org";
  return "person";
};
/** The deep colour of each tone (the CSS below: --deep). */
const DEEP: Record<string, string> = { blue: "#13295e", saffron: "#a8430c", green: "#1c5a34", maroon: "#6d1526", teal: "#0c4a55" };
/** The page's colours: the ones the owner chose (parts.tone), else blue for a person and saffron for an organisation. */
const toneOf = (card: Card, parts?: ShowroomParts | null): string => partTone("profile", parts) ?? (whoOf(card) === "leader" || whoOf(card) === "person" ? "blue" : "saffron");
/** The deep colour of the page for a card (index.tsx: the install button's accent). */
export const profileAccent = (card: Card): string => DEEP[toneOf(card, (card.site as { advanced?: { parts?: ShowroomParts } } | undefined)?.advanced?.parts)];

type Props = { card: Card; c: SiteContent; x: AdvCtxPlus; items: AdvItem[]; route: AdvRoute; open: (slug: string) => void; logo: ReactNode; lang: ReactNode; fallback: ReactNode;
  /** The owner's order of the home sections and the hidden ones (editor → Sections; site-advanced.ts PROFILE_SECTIONS). */
  parts?: ShowroomParts;
  /** The owner's posts (the Updates page), newest first. */
  updates?: SiteUpdate[] };

/** "+919024088376" → "+91 90240 88376"; anything else as written. */
const phoneText = (v?: string) => {
  const d = (v ?? "").replace(/[^\d+]/g, "");
  const m = /^(?:\+?91)?([6-9]\d{4})(\d{5})$/.exec(d);
  return m ? `+91 ${m[1]} ${m[2]}` : (v ?? "");
};
const imgsOf = (it: AdvItem) => [...(it.item.images ?? []), ...(it.item.imageUrl ? [it.item.imageUrl] : [])].filter((u, i, a) => u && a.indexOf(u) === i);
/** One zone, so the server and the visitor's phone print the same day. */
const dateOf = (iso: string, hi: boolean) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString(hi ? "hi-IN" : "en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }); };
const two = (n: number) => String(n).padStart(2, "0");

function useProfile(p: Props) {
  const { card, c, x, items, open } = p;
  const go = (slug?: string) => (e: React.MouseEvent) => { if (!slug) return; e.preventDefault(); open(slug); };
  const who = whoOf(card);
  const cat = x.pages.byRole("catalogue");
  const seen = new Set<string>();
  const work = items.filter((i) => !i.twin && !i.item.sample).filter((i) => {
    const k = (i.item.name ?? "").trim().toLowerCase(); if (!k || seen.has(k)) return false; seen.add(k); return true;
  });
  const call = x.phone ? linkHref(x.phone.type, x.phone.value) : "";
  const map = x.mapLink?.value?.trim() || c.visit?.mapUrl || "";
  // The person behind a leader's page, when the card names one other than the page's name.
  const person0 = (card.name ?? "").trim();
  const person = who === "leader" || who === "person" ? (person0 && person0.toLowerCase() !== c.name.trim().toLowerCase() ? person0 : "") : "";
  const to = person || c.name;
  const ask = () => x.waHref(
    who === "leader" ? x.ui(`Namaste ${to}, my name is ___, from ___. My request: `, `नमस्ते ${to}, मेरा नाम ___, इलाक़ा ___। मेरी बात: `)
      : who === "join" ? x.ui(`Hi ${to}, I would like to join and help.`, `नमस्ते ${to}, मुझे आपके काम से जुड़ना है।`)
        : x.ui(`Hi ${to}, `, `नमस्ते ${to}, `));
  const askAbout = (what: string) => x.waHref(x.ui(`Hi ${to}, about "${what}": `, `नमस्ते ${to}, "${what}" के बारे में: `));
  const no = (it: AdvItem) => items.indexOf(it) + 1;
  // The main button's words, everywhere on the page.
  const main = who === "leader" ? x.ui("Send a request", "अपनी बात भेजें") : who === "join" ? x.ui("Join us", "हमसे जुड़ें") : x.ui("Contact", "संपर्क करें");
  // Photos, each once on the home page: the banner, the portrait, the work's own photos, the about, then the photo story.
  const kinds = card.site?.photoKinds ?? {};
  const hero = cleanBannerPhoto(card, [c.hm.photo?.src, ...c.photos].filter((u) => !(u && kinds[u] === "poster")));
  const portrait = card.avatarUrl && card.avatarUrl !== hero && !/\.svg(?:[?#]|$)/i.test(card.avatarUrl) && !card.avatarUrl.startsWith("/api/monogram/") ? card.avatarUrl : undefined;
  const used = new Set<string>([...(hero ? [hero] : []), ...(portrait ? [portrait] : [])]);
  const shown = work.slice(0, c.offerings?.home ?? 6);
  const workPic = new Map<string, string>();
  for (const it of shown) { const u = imgsOf(it).find((v) => !used.has(v)); if (u) { workPic.set(it.slug, u); used.add(u); } }
  const aboutPic = c.about?.image && !used.has(c.about.image) ? c.about.image : undefined;
  if (aboutPic) used.add(aboutPic);
  const news = (p.updates ?? []).filter((u) => u.url && (u.title ?? "").trim() && !used.has(u.url)).slice(0, 3);
  for (const u of news) used.add(u.url);
  const shots = c.gallery.map((g, i) => ({ ...g, n: i + 1 })).filter((g) => g.url && !used.has(g.url));
  return { card, c, x, go, who, cat, work, shown, workPic, call, map, person, ask, askAbout, no, main, hero, portrait, aboutPic, news, shots };
}
type S = ReturnType<typeof useProfile>;

/** The main action: WhatsApp with a ready line, else a call. */
const MainBtn = ({ s, label, cls = "pf-btn pf-btn-acc", track, slot }: { s: S; label: string; cls?: string; track: string; slot?: string }) =>
  s.x.wa ? <a className={cls} data-slot={slot} href={s.ask()} target="_blank" rel="noreferrer" onClick={() => s.x.track(track)}><Icon name="whatsapp" size={19} />{label}</a>
    : s.call ? <a className={cls} data-slot={slot} href={s.call} onClick={() => s.x.track(track)}><Icon name="phone" size={19} />{label}</a> : null;

/** A section's heading: a short marigold bar, the eyebrow (design words), the heading. `part`: the owner's own words for that
 *  section (site.heads) come first, and their line under the heading. */
const Head = ({ part, light = false, ...d }: { part: string; kicker?: string; title: string; line?: string; light?: boolean }) => {
  const h = useHeadWords(part, d);
  return (
    <div className="pf-head" data-light={light ? "" : undefined}>
      <span className="pf-bar" aria-hidden="true" />
      {h.kicker && <p className="pf-eyebrow" data-slot={`${part}.kicker`}>{h.kicker}</p>}
      <h2 className="pf-h2" data-slot={`${part}.title`}>{h.title}</h2>
      {h.line && <p className="pf-head-line" data-slot={`${part}.lede`}>{h.line}</p>}
    </div>
  );
};

/* ================= shell ================= */

function Header({ s, logo, lang }: { s: S; logo: ReactNode; lang: ReactNode }) {
  const { x, go } = s;
  const [openMenu, setOpen] = useState(false);
  const link = (e: AdvPageEntry, own?: string) => <a key={e.slug} href={e.href} onClick={(ev) => { setOpen(false); go(e.slug)(ev); }} data-on={x.pages.active === e.slug ? "" : undefined}>{own ? x.t(own) : e.owner ? x.t(e.label) : e.label}</a>;
  return (
    <header className="pf-hd">
      <div className="pf-wrap pf-hd-bar">
        <a className="pf-logo" href={x.hrefFor(x.pages.home)} onClick={go(x.pages.home)} data-slot="header.logo">{logo}</a>
        <nav className="pf-nav"><MenuLinks x={x} max={5} link={link} go={go} /></nav>
        <div className="pf-hd-r">
          <HeadCta x={x} go={go} base={x.wa ? "whatsapp" : "call"} cls="pf-btn pf-btn-deep pf-btn-sm" cls2="pf-btn pf-btn-line-deep pf-btn-sm">
            {(x.wa || s.call) && <span className="pf-hd-cta"><MainBtn s={s} label={s.main} cls="pf-btn pf-btn-deep pf-btn-sm" track="pf-hd-main" slot="header.cta" /></span>}</HeadCta>
          <button type="button" className="pf-sq" onClick={() => setOpen(!openMenu)} aria-expanded={openMenu} aria-label={x.ui("Menu", "मेनू")}><Icon name="menu" size={20} /></button>
        </div>
      </div>
      {openMenu && (
        <div className="pf-menu">
          <a href={x.hrefFor(x.pages.home)} onClick={(ev) => { setOpen(false); go(x.pages.home)(ev); }}>{x.ui("Home", "होम")}</a>
          <MenuLinks x={x} all link={link} go={go} />
          <div className="pf-menu-lang">{lang}</div>
        </div>
      )}
    </header>
  );
}

function Footer({ s }: { s: S }) {
  const { c, x, go, card } = s;
  return (
    <footer className="pf-ft">
      <div className="pf-wrap pf-ft-in">
        <div>
          <p className="pf-ft-name" data-slot="header.name">{x.t(c.name)}</p>
          {s.person && <p className="pf-ft-line" data-slot="owner.name">{x.t(s.person)}</p>}
          {c.visit?.address && <p className="pf-ft-line" data-slot="visit.address">{x.t(c.visit.address)}</p>}
          <FootLine className="pf-ft-line" blurb="" />
          {x.phone && <p className="pf-ft-line"><a href={s.call} data-slot="contact.phone" onClick={() => x.track("pf-ft-call")}>{phoneText(x.phone.value)}</a></p>}
        </div>
        <nav className="pf-ft-nav">{x.pages.list.map((e) => <a key={e.slug} href={e.href} onClick={go(e.slug)}>{e.role === "home" ? x.ui("Home", "होम") : e.owner ? x.t(e.label) : e.label}</a>)}</nav>
      </div>
      <div className="pf-wrap pf-ft-bottom" data-ui="">© {new Date().getFullYear()} {x.t(c.name)}{card.seo?.city ? ` · ${x.t(card.seo.city)}` : ""}</div>
      <SiteLegalLinks card={card} href={x.hrefFor} ui={x.ui} gst className="pf-wrap" />
    </footer>
  );
}

/* ================= home ================= */

function OpenNow({ s }: { s: S }) {
  const o = s.c.hm.trust.open;
  if (!o) return null;
  return <span className="pf-open" data-state={o.state} data-ui=""><i aria-hidden="true" />{s.card.seo?.categoryKey === "guru" ? (o.state === "open" ? s.x.ui("Open now", "अभी खुला है") : s.x.ui("Closed now", "अभी बंद है")) : o.state === "open" ? s.x.ui("Office open now", "दफ़्तर अभी खुला है") : s.x.ui("Office closed now", "दफ़्तर अभी बंद है")}{o.until ? ` · ${o.until}` : ""}</span>;
}

/** The banner: the photograph, then the name large on the deep plate, the portrait over the seam, one line, the next step. */
function Hero({ s, look: chosen }: { s: S; look?: string }) {
  const { c, x, hero, portrait, person } = s;
  const head = (c.hm.headline ?? "").trim();
  const line = head && head.toLowerCase() !== c.name.trim().toLowerCase() ? head : "";
  // The owner's look (lib/design-parts.ts, profile.hero): none = the deep plate, the photo beside it; "cover" = the words on the full
  // photo (needs one: without a photo the first look stays); "type" = light and centred, the photo a low band on top.
  const look = chosen === "cover" && !hero ? undefined : chosen;

  return (
    <section data-sec="hero" className="pf-hero" data-pic={hero ? "" : undefined} data-look={look}>
      {hero && <div className="pf-hero-pic"><BannerPic c={c} src={hero} alt={x.t(c.name)} eager priority sizes={look ? "100vw" : "(min-width:900px) 55vw, 100vw"} /></div>}
      <div className="pf-plate">
        <div className="pf-plate-in" data-face={portrait ? "" : undefined}>
          {portrait && (
            <figure className="pf-face">
              <Photo src={portrait} alt={x.t(person || c.name)} slot="owner.photo" eager sizes="180px" />
            </figure>
          )}
          <div className="pf-plate-txt">
            <HeroBadge c={c} x={x} />
            {c.hm.kicker && <p className="pf-kicker" data-slot="hero.kicker">{x.t(c.hm.kicker)}</p>}
            <HeroH className="pf-h1" data-slot="header.name">{x.t(c.name)}</HeroH>
            {person && <p className="pf-person"><span data-slot="owner.name">{x.t(person)}</span></p>}
            <span className="pf-rule" aria-hidden="true" />
            {line && <p className="pf-line" data-slot="hero.title">{x.t(line)}</p>}
            {c.hm.sub && <p className="pf-lede" data-slot="hero.sub">{x.t(c.hm.sub)}</p>}
            <HeroBtns c={c} x={x} className="pf-hero-btns" cls={["pf-btn pf-btn-acc", "pf-btn pf-btn-line"]}
              one={(l) => <MainBtn key="1" s={s} label={l ?? (x.wa ? s.main : x.ui("Call the office", "दफ़्तर को कॉल करें"))} track="pf-hero-main" slot="hero.cta" />}
              two={x.wa && s.call ? (l) => <a key="2" className="pf-btn pf-btn-line" data-slot="hero.cta2" href={s.call} onClick={() => x.track("pf-hero-call")}><Icon name="phone" size={18} />{l ?? x.ui("Call", "कॉल करें")}</a> : null} />
            <OpenNow s={s} />
          </div>
        </div>
      </div>
    </section>
  );
}

/** Ways to reach, only the ones the owner has, and how a request moves (the owner's own steps). */
function Reach({ s }: { s: S }) {
  const { x, c, who } = s;
  const acts: { key: string; icon: "whatsapp" | "phone" | "directions"; label: string; sub: string; href: string; ext?: boolean }[] = [];
  if (x.wa) acts.push({ key: "wa", icon: "whatsapp", label: s.main, sub: who === "leader" ? x.ui("Write your name, area and the matter", "नाम, इलाक़ा और अपनी बात लिखें") : who === "join" ? x.ui("Volunteer, take part or ask", "सेवा करें, साथ दें या पूछें") : x.ui("Write to us on WhatsApp", "WhatsApp पर लिखें"), href: s.ask(), ext: true });
  if (s.call) acts.push({ key: "call", icon: "phone", label: x.ui("Call", "कॉल करें"), sub: phoneText(x.phone?.value), href: s.call });
  if (s.map) acts.push({ key: "map", icon: "directions", label: who === "leader" ? x.ui("Come to the office", "दफ़्तर आइए") : x.ui("Come over", "आइए"), sub: x.ui("Directions", "रास्ता देखें"), href: s.map, ext: true });
  const steps = c.steps.slice(0, 4);
  const how = useHeadWords("process", { title: who === "leader" ? x.ui("How your request moves", "आपकी बात कैसे आगे बढ़ती है") : x.ui("How it works", "कैसे होता है") });
  if (acts.length < 2 && steps.length < 2) return null;
  return (
    <section data-sec="cta" className="pf-sec pf-reach">
      <div className="pf-wrap">
        <Head part="quick" kicker={x.ui("The door is open", "दरवाज़ा खुला है")} title={who === "leader" ? x.ui("Reach the office", "दफ़्तर से संपर्क") : x.ui("Reach us", "हम तक पहुँचें")} />
        {acts.length >= 2 && (
          <div className="pf-acts" data-n={acts.length}>
            {acts.map((a, i) => (
              <a key={a.key} className="pf-act" data-slot={`quick.${i + 1}.action`} href={a.href} {...(a.ext ? { target: "_blank", rel: "noreferrer" } : {})} onClick={() => x.track(`pf-reach-${a.key}`)}>
                <span className="pf-act-ic"><Icon name={a.icon} size={22} /></span><b>{a.label}</b><small>{a.sub}</small>
                <Icon name="arrow-right" size={18} className="pf-act-go" />
              </a>
            ))}
          </div>
        )}
        {steps.length >= 2 && (
          <div className="pf-steps-box">
            {how.kicker && <p className="pf-eyebrow" data-slot="process.kicker">{how.kicker}</p>}
            <h3 className="pf-h3" data-slot="process.title">{how.title}</h3>
            {how.line && <p className="pf-head-line" data-slot="process.lede">{how.line}</p>}
            <ol className="pf-steps">
              {steps.map((st, i) => (
                <li key={i}><span className="pf-step-n" aria-hidden="true">{two(i + 1)}</span><div><b data-slot={`step.${i + 1}.name`}>{x.t(st.name)}</b>{st.desc && <p data-slot={`step.${i + 1}.text`}>{x.t(st.desc)}</p>}</div></li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </section>
  );
}

/** The work and the causes, as the owner wrote them: a numbered record, the photo when the owner gave one. */
function Work({ s, look }: { s: S; look?: string }) {
  const { x, c, go, cat, work, shown, who } = s;
  if (shown.length < 2) return null;
  const title = x.t(c.offerings?.title || "") || (who === "leader" || who === "person" ? x.ui("My work", "मेरा काम") : x.ui("Our work", "हमारा काम"));
  return (
    <section data-sec="services" className="pf-sec pf-soft pf-work-sec" data-look={look}>
      <div className="pf-wrap">
        <Head part="services" kicker={who === "leader" ? x.ui("On the ground", "ज़मीन पर काम") : x.ui("What we do", "हम क्या करते हैं")} title={title} />
        <ol className="pf-work">
          {shown.map((it, i) => {
            const n = s.no(it); const pic = s.workPic.get(it.slug); const desc = (it.item.desc ?? "").trim();
            const price = (it.item.price ?? "").trim();
            return (
              <li key={it.slug} className="pf-work-row" data-pic={pic ? "" : undefined}>
                <span className="pf-work-n" aria-hidden="true">{two(i + 1)}</span>
                <div className="pf-work-txt">
                  <h3 data-slot={`item.${n}.name`}><a href={x.hrefFor(it.slug)} onClick={go(it.slug)}>{x.t(it.item.name)}</a></h3>
                  {desc && <p data-slot={`item.${n}.line`}>{x.t(desc)}</p>}
                  {price && <b className="pf-work-price" data-slot={`item.${n}.price`}>{price}</b>}
                  {x.wa && <a className="pf-ask" data-slot="contact.whatsapp" href={s.askAbout(it.item.name)} target="_blank" rel="noreferrer" onClick={() => x.track("pf-work-ask")}><Icon name="whatsapp" size={16} />{askWords(s, it)}</a>}
                </div>
                {pic && <a className="pf-work-pic" href={x.hrefFor(it.slug)} onClick={go(it.slug)} aria-label={x.t(it.item.name)}><Photo src={pic} alt={x.t(it.item.name)} slot={`item.${n}.photo`} sizes={look === "rail" ? "340px" : "(min-width:900px) 200px, 30vw"} /></a>}
              </li>
            );
          })}
        </ol>
        {cat && work.length > shown.length && <div className="pf-more"><a className="pf-btn pf-btn-line-deep" data-ui="" href={cat.href} onClick={go(cat.slug)}>{x.ui(`All the work (${work.length})`, `पूरा काम (${work.length})`)}<Icon name="arrow-right" size={18} /></a></div>}
      </div>
    </section>
  );
}

/** An item's ask button words: the owner's own (the item's, else the website's, site.catalog), else the design's. */
const askWords = (s: S, it: AdvItem) => { const b = itemButtonLabel(s.card, it.item.ctaLabel, ""); return b.own ? s.x.t(b.text) : s.x.ui("Ask about this", "इसके बारे में पूछें"); };

/** The latest of the owner's posts (the Updates page): photo, date, heading. */
function News({ s }: { s: S }) {
  const { x, news, go } = s;
  if (!news.length) return null;
  const page = x.pages.byRole("updates");
  const all = s.news.map((u) => u.url);
  return (
    <section data-sec="gallery" className="pf-sec">
      <div className="pf-wrap">
        <Head part="news" kicker={x.ui("News", "ख़बर")} title={x.ui("Latest updates", "ताज़ा अपडेट")} />
        <ul className="pf-news" data-n={news.length}>
          {news.map((u, k) => (
            <li key={`${k}-${u.url}`}>
              <button type="button" className="pf-news-pic" onClick={() => x.zoom(all, k, u.title)} aria-label={u.title}><Photo src={u.url} alt={x.t(u.title)} slot={`update.${k + 1}.photo`} sizes="(min-width:900px) 360px, 100vw" /></button>
              {dateOf(u.date, x.hi) && <p className="pf-news-date" data-ui="">{dateOf(u.date, x.hi)}</p>}
              <h3 data-slot={`update.${k + 1}.title`}>{x.t(u.title)}</h3>
              {u.caption && <p className="pf-news-cap" data-slot={`update.${k + 1}.text`}>{x.t(u.caption)}</p>}
            </li>
          ))}
        </ul>
        {page && <div className="pf-more"><a className="pf-btn pf-btn-line-deep" data-ui="" href={page.href} onClick={go(page.slug)}>{x.ui("All updates", "सभी अपडेट")}<Icon name="arrow-right" size={18} /></a></div>}
      </div>
    </section>
  );
}

/** The photo story of the events: one photograph wide, the rest as a strip the thumb slides. */
function Moments({ s }: { s: S }) {
  const { x, shots, go } = s;
  if (shots.length < 3) return null;
  const list = shots.slice(0, Math.min(7, x.galleryMax ?? 7));
  const urls = list.map((g) => g.url);
  const gal = x.pages.byRole("gallery");
  const [first, ...rest] = list;
  return (
    <section data-sec="gallery" className="pf-sec pf-dark">
      <div className="pf-wrap">
        <Head part="gallery" light kicker={x.ui("Photo story", "फ़ोटो कहानी")} title={x.ui("Moments from the work", "काम की झलकियाँ")} />
        <button type="button" className="pf-lead" onClick={() => x.zoom(urls, 0, first.label)} aria-label={first.label || `${x.ui("Photo", "फ़ोटो")} 1`}>
          <Photo src={first.url} alt={first.label} slot={`gallery.${first.n}.photo`} sizes="(min-width:1160px) 1120px, 100vw" />
          {first.label && <span className="pf-cap" data-slot={`gallery.${first.n}.caption`}>{x.t(first.label)}</span>}
        </button>
        <div className="pf-strip">
          {rest.map((g, i) => (
            <button key={g.url} type="button" className="pf-strip-pic" onClick={() => x.zoom(urls, i + 1, g.label)} aria-label={g.label || `${x.ui("Photo", "फ़ोटो")} ${i + 2}`}>
              <Photo src={g.url} alt={g.label} slot={`gallery.${g.n}.photo`} sizes="(min-width:900px) 280px, 64vw" />
              {g.label && <span className="pf-cap" data-slot={`gallery.${g.n}.caption`}>{rupeeCommas(x.t(g.label))}</span>}
            </button>
          ))}
        </div>
        {gal && <div className="pf-more"><a className="pf-btn pf-btn-line" data-ui="" href={gal.href} onClick={go(gal.slug)}>{x.ui("All photos", "सभी फ़ोटो")}<Icon name="arrow-right" size={18} /></a></div>}
      </div>
    </section>
  );
}

/** The about in their own voice: the paragraphs as written, signed with the person's name; the facts the card holds. */
function About({ s }: { s: S }) {
  const { c, x, aboutPic, who, person } = s;
  const paras = c.about?.paras ?? [];
  if (!paras.length) return null;
  const facts = c.facts.slice(0, 3);
  const own = who === "leader" || who === "person";
  return (
    <section data-sec="about" className="pf-sec">
      <div className="pf-wrap pf-about" data-pic={aboutPic ? "" : undefined}>
        {aboutPic && <div className="pf-about-pic"><Photo src={aboutPic} alt={x.t(c.name)} slot="about.photo" sizes="(min-width:900px) 460px, 100vw" /></div>}
        <div>
          <Head part="about" kicker={own ? x.ui("In my words", "मेरी बात") : x.ui("Who we are", "हमारा परिचय")} title={x.t(c.about?.title || "") || x.ui(`About ${c.name}`, `${c.name} के बारे में`)} />
          {paras.slice(0, 3).map((p, i) => <p key={i} className="pf-about-p" data-slot={`about.${i + 1}.text`}>{x.t(p)}</p>)}
          {person && <p className="pf-sign"><span aria-hidden="true">— </span><span data-slot="owner.name">{x.t(person)}</span></p>}
          {facts.length > 0 && <div className="pf-facts">{facts.map((f, i) => <div key={i} data-slot={`trust.${i + 1}.item`}><b>{x.t(f.value)}</b><span>{x.t(f.label)}</span></div>)}</div>}
        </div>
      </div>
    </section>
  );
}

/** The points the owner holds to (the "good to know" list), on the deep colour. */
function Points({ s }: { s: S }) {
  const { c, x } = s;
  // A point that only repeats one of the About's facts ("Since 2015") is said once, there.
  const facts = c.about?.paras.length ? c.facts.slice(0, 3).map((f) => (f.value ?? "").trim().toLowerCase()).filter((v) => v.length >= 3) : [];
  const pts = pointsOf(c, 6, (t) => !facts.some((v) => t.toLowerCase().includes(v)));
  if (pts.length < 3) return null;
  return (
    <section data-sec="trust" className="pf-sec pf-deep">
      <div className="pf-wrap">
        <Head part="trust" light kicker={x.ui("Plainly said", "सीधी बात")} title={x.ui("What you can count on", "जिन बातों पर भरोसा करें")} />
        <ul className="pf-points">{pts.map((v) => <li key={v.n}><span className="pf-tick" aria-hidden="true"><Icon name="check" size={18} strokeWidth={2.4} /></span><span data-slot={`about.${v.n}.point`}>{x.t(v.t)}</span></li>)}</ul>
      </div>
    </section>
  );
}

function Reviews({ s }: { s: S }) {
  const { c, x } = s;
  const revs = c.reviews.items.map((r, i) => ({ r, n: i + 1 })).filter(({ r }) => !r.sample && (r.text ?? "").trim());
  if (revs.length < 2) return null;
  return (
    <section data-sec="proof" className="pf-sec pf-soft">
      <div className="pf-wrap">
        <Head part="proof" kicker={x.ui("In their words", "उनकी ज़ुबानी")} title={x.ui("What people say", "लोगों की बात")} />
        <div className="pf-revs">{revs.slice(0, 3).map(({ r, n }) => <figure key={n} className="pf-rev"><blockquote data-slot={`review.${n}.text`}>{x.t(r.text)}</blockquote><figcaption data-slot={`review.${n}.name`}>{r.name}</figcaption></figure>)}</div>
      </div>
    </section>
  );
}

function Visit({ s }: { s: S }) {
  const { c, x, who } = s;
  const v = c.visit;
  const hours = v?.hours ?? [];
  const h = useHeadWords("visit", { title: who === "leader" ? x.ui("Meet at the office", "दफ़्तर में मिलें") : x.ui("Where to find us", "हमारा पता") });
  const when = useHeadWords("desk", { title: x.ui("Hours", "समय") });
  if (!v?.address && !hours.length) return null;
  return (
    <section data-sec="visit" className="pf-sec">
      <div className="pf-wrap">
        <div className="pf-visit" data-hours={hours.length ? "" : undefined}>
          <div className="pf-visit-main">
            {h.kicker && <p className="pf-eyebrow pf-visit-k" data-slot="visit.kicker">{h.kicker}</p>}
            <h2 className="pf-h2" data-slot="visit.title">{h.title}</h2>
            {h.line && <p className="pf-visit-own" data-slot="visit.lede">{h.line}</p>}
            {v?.address && <p className="pf-visit-line" data-slot="visit.address"><Icon name="pin" size={20} />{x.t(v.address)}</p>}
            <OpenNow s={s} />
            <div className="pf-visit-btns">
              {s.map && <a className="pf-btn pf-btn-acc" data-slot="visit.map" href={s.map} target="_blank" rel="noreferrer" onClick={() => x.track("pf-visit-map")}><Icon name="directions" size={18} />{x.ui("Get directions", "रास्ता देखें")}</a>}
              {s.call && <a className="pf-btn pf-btn-line" data-slot="contact.phone" href={s.call} onClick={() => x.track("pf-visit-call")}><Icon name="phone" size={18} />{phoneText(x.phone?.value)}</a>}
            </div>
          </div>
          {hours.length > 0 && (
            <div className="pf-hours-box">
              <p className="pf-hours-h"><Icon name="clock" size={18} /><span data-slot="desk.title">{when.title}</span></p>
              <dl className="pf-hours">{hours.slice(0, 7).map((r, i) => <div key={i} data-slot={`visit.${i + 1}.hours`}><dt>{x.t(r.day)}</dt><dd>{x.t(r.time)}</dd></div>)}</dl>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function Faq({ s }: { s: S }) {
  const { c, x } = s;
  if (c.faq.length < 2) return null;
  return (
    <section data-sec="faq" className="pf-sec pf-soft">
      <div className="pf-wrap pf-narrow">
        <Head part="faq" kicker={x.ui("Good to know", "जानने लायक")} title={x.ui("Questions", "सवाल-जवाब")} />
        <div className="pf-faq">{c.faq.slice(0, 6).map((f, i) => <details key={i}><summary><span className="pf-faq-n" aria-hidden="true">{two(i + 1)}</span><span data-slot={`faq.${i + 1}.q`}>{x.t(f.q)}</span></summary><p data-slot={`faq.${i + 1}.a`}>{x.t(f.a)}</p></details>)}</div>
      </div>
    </section>
  );
}

function Talk({ s }: { s: S }) {
  const { c, x, who } = s;
  const to = s.person || c.name;
  const title = who === "leader" ? x.ui("Your word, sent straight", "अपनी बात, सीधे भेजिए") : who === "join" ? x.ui("Be part of the work", "काम का हिस्सा बनिए") : x.ui("Write to us", "हमें लिखिए");
  const lede = x.wa && s.call ? x.ui(`Write to ${to} on WhatsApp, or call.`, `${to} को WhatsApp पर लिखें या फ़ोन करें।`)
    : x.wa ? x.ui(`Write to ${to} on WhatsApp.`, `${to} को WhatsApp पर लिखें।`) : x.ui(`Call ${to}.`, `${to} को फ़ोन करें।`);
  const h = useHeadWords("cta", { title, line: lede });
  if (!x.wa && !s.call) return null;
  return (
    <section data-sec="cta" className="pf-sec pf-talk">
      <div className="pf-wrap pf-talk-in">
        <span className="pf-rule" aria-hidden="true" />
        {h.kicker && <p className="pf-talk-k" data-slot="cta.kicker">{h.kicker}</p>}
        <h2 data-slot="cta.title">{h.title}</h2>
        <p data-slot="cta.lede">{h.line}</p>
        <div className="pf-talk-btns">
          <MainBtn s={s} label={x.wa ? s.main : x.ui("Call now", "अभी कॉल करें")} track="pf-talk-main" slot="cta.action" />
          {x.wa && s.call && <a className="pf-btn pf-btn-line" data-slot="contact.phone" href={s.call} onClick={() => x.track("pf-talk-call")}><Icon name="phone" size={18} />{x.ui("Call now", "अभी कॉल करें")}</a>}
        </div>
      </div>
    </section>
  );
}

/** The home page: the banner, then the sections in the owner's order without the hidden ones (editor → Sections). Each is wrapped
 *  in data-wsec (its key) so the on-page bar moves and hides it. */
function Home({ s, parts }: { s: S; parts: ShowroomParts }) {
  const draw: Partial<Record<ShowroomSection, ReactNode>> = {
    "profile-reach": <Reach s={s} />, "profile-work": <Work s={s} look={partAttr("profile", parts, "profile-work")} />, "profile-news": <News s={s} />, "profile-moments": <Moments s={s} />,
    about: <About s={s} />, "profile-points": <Points s={s} />, reviews: <Reviews s={s} />, visit: <Visit s={s} />, faq: <Faq s={s} />, talk: <Talk s={s} />,
  };
  return (<><WholeHero c={s.c} x={s.x} photo={s.hero} draw={(c, hero) => <Hero s={{ ...s, c, hero }} look={partAttr("profile", parts, "hero")} />} /><HomeParts list={PROFILE_SECTIONS} parts={parts} draw={draw} inner="pf-inner" /></>);
}

export function ProfileSite(props: Props) {
  const s = useProfile(props);
  const { route, fallback } = props;
  const parts = props.parts ?? {};
  const body: ReactNode = route.kind === "home" ? <Home s={s} parts={parts} /> : fallback;
  const tone = toneOf(props.card, parts);
  // On a phone the floating button waits until the banner, which has the same button, is scrolled away (it lay over the banner's own two).
  const home = route.kind === "home";
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const see = () => setScrolled(window.scrollY > 420);
    see(); window.addEventListener("scroll", see, { passive: true });
    return () => window.removeEventListener("scroll", see);
  }, []);
  const atTop = home && !scrolled;
  return (
    <div className="pf" data-tone={tone}>
      <Header s={s} logo={props.logo} lang={props.lang} />
      <main id="adv-main" tabIndex={-1} key={route.kind === "item" ? route.item.slug : route.kind === "page" ? route.entry.slug : "home"} className={route.kind === "home" ? "" : "pf-inner"}>{body}<HomeDrafts /></main>
      <Footer s={s} />
      {(s.x.wa || s.call) && <a className="pf-float" data-top={atTop || undefined} href={s.x.wa ? s.ask() : s.call} {...(s.x.wa ? { target: "_blank", rel: "noreferrer" } : {})} aria-label={s.x.wa ? s.main : s.x.ui("Call", "कॉल करें")} onClick={() => s.x.track("pf-float")}><Icon name={s.x.wa ? "whatsapp" : "phone"} size={22} /><span>{s.x.wa ? s.main : s.x.ui("Call", "कॉल करें")}</span></a>}
    </div>
  );
}

export const PROFILE_CSS = `
.pf{--bg:#fff;--soft:#f2f5fb;--ink:#0f172a;--mu:#4c5873;--ln:#dbe2ef;--deep:#13295e;--deep2:#0a1a40;--acc:#f0a81c;--acc-ink:#1b1305;background:var(--bg);color:var(--ink);font-family:var(--font-text);font-size:16px;line-height:1.6;overflow-x:clip}
.pf[data-tone=saffron]{--soft:#fcf5ee;--ink:#26150a;--mu:#6b5444;--ln:#efdccb;--deep:#a8430c;--deep2:#5c1d07;--acc:#f6b232;--acc-ink:#2a1606}
.pf[data-tone=green]{--soft:#f1f6f0;--ink:#122015;--mu:#4b5e4f;--ln:#d6e3d6;--deep:#1c5a34;--deep2:#0f3820;--acc:#f2b632;--acc-ink:#1d1704}
.pf[data-tone=maroon]{--soft:#fbf3f1;--ink:#260e12;--mu:#6b4c50;--ln:#edd9d6;--deep:#6d1526;--deep2:#440b17;--acc:#eab04a;--acc-ink:#2a1405}
.pf[data-tone=teal]{--soft:#eff6f6;--ink:#0d2024;--mu:#486065;--ln:#d2e3e4;--deep:#0c4a55;--deep2:#072e36;--acc:#f3a83b;--acc-ink:#241503}
:where(.pf) a{color:inherit;text-decoration:none}
:where(.pf) button{font:inherit;background:none;border:0;cursor:pointer;color:inherit}
.pf-wrap{max-width:1160px;margin:0 auto;padding:0 20px}
.pf-narrow{max-width:860px}
.pf-hd{position:sticky;top:0;z-index:40;background:rgba(255,255,255,.96);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border-top:4px solid var(--acc);border-bottom:1px solid var(--ln)}
.pf-hd-bar{display:flex;align-items:center;gap:16px;height:64px}
.pf-logo{display:flex;align-items:center;min-width:0;max-width:56%;font-family:var(--font-display);font-size:20px;font-weight:700;color:var(--deep)}
.pf-logo img{max-height:44px;width:auto}
.pf-nav{display:none;gap:24px;margin-left:auto;font-weight:600;font-size:15px}
.pf-nav a{padding:10px 0;border-bottom:3px solid transparent}
.pf-nav a[data-on]{border-color:var(--acc)}
.pf-hd-r{display:flex;align-items:center;gap:8px;margin-left:auto}
.pf-sq{width:44px;height:44px;border-radius:calc(4px + var(--rx,0px));display:grid;place-items:center;border:1.5px solid var(--ln);color:var(--deep)}
.pf-menu{border-top:1px solid var(--ln);padding:8px 20px 16px;display:grid;background:#fff}
.pf-menu a{padding:12px 4px;font-weight:600;border-bottom:1px solid var(--ln)}
.pf-menu-lang{padding-top:12px}
@media(min-width:900px){.pf-nav{display:flex}.pf-hd-r{margin-left:16px}}
.pf-btn{display:inline-flex;align-items:center;justify-content:center;gap:9px;min-height:52px;padding:0 22px;border-radius:calc(4px + var(--rx,0px));font-weight:700;font-size:16px;white-space:nowrap;transition:transform .15s,background .15s,box-shadow .15s}
.pf-btn:active{transform:translateY(1px)}
.pf-btn-sm{min-height:44px;padding:0 16px;font-size:15px}
.pf-btn-acc{background:var(--acc);color:var(--acc-ink);box-shadow:0 3px 0 rgba(0,0,0,.18)}
.pf-btn-deep{background:var(--deep);color:#fff}
.pf-btn-line{border:2px solid rgba(255,255,255,.7);color:#fff}
.pf-btn-line-deep{border:2px solid var(--deep);color:var(--deep)}
.pf-hero{background:var(--deep);color:#fff;position:relative;border-bottom:6px solid var(--acc)}
.pf-hero-pic{position:relative;aspect-ratio:5/4;max-height:64vh;overflow:hidden;background:var(--deep2)}
.pf-hero-pic img{width:100%;height:100%;object-fit:cover}
.pf-hero-pic::after{content:"";position:absolute;inset:auto 0 0 0;height:30%;background:linear-gradient(180deg,transparent,rgba(0,0,0,.28))}
.pf-plate{position:relative;background:var(--deep);background-image:linear-gradient(135deg,rgba(255,255,255,.05) 0 50%,transparent 50%);background-size:28px 28px}
.pf-plate-in{max-width:1160px;margin:0 auto;padding:30px 20px 44px}
.pf-face{margin:-92px 0 20px;width:124px;height:150px;border:4px solid #fff;border-radius:calc(4px + var(--rx,0px));overflow:hidden;background:var(--deep2);box-shadow:0 12px 30px rgba(0,0,0,.3);position:relative}
.pf-face img{width:100%;height:100%;object-fit:cover}
.pf-hero:not([data-pic]) .pf-face{margin-top:0}
.pf-kicker{font-size:15px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--acc);margin:0 0 10px}
.pf-kicker:lang(hi){letter-spacing:0;text-transform:none}
.pf-h1{font-family:var(--font-display);font-weight:700;font-size:clamp(34px,9vw,84px);line-height:1.02;letter-spacing:-.025em;margin:0;max-width:15ch;overflow-wrap:anywhere}
.pf-h1:lang(hi){line-height:1.22;letter-spacing:0;font-weight:700}
.pf-person{margin:12px 0 0;font-size:19px;font-weight:600;opacity:.95}
.pf-rule{display:block;width:64px;height:6px;background:var(--acc);margin:22px 0 18px}
.pf-line{font-family:var(--font-display);font-size:clamp(21px,2.8vw,28px);line-height:1.25;font-weight:700;margin:0;max-width:30ch}
.pf-lede{font-size:clamp(17px,2vw,19px);margin:10px 0 0;max-width:44ch;opacity:.92}
.pf-hero-btns{display:flex;flex-wrap:wrap;gap:10px;margin-top:26px}
.pf-open{display:inline-flex;align-items:center;gap:8px;margin-top:18px;font-size:15px;font-weight:600;padding:6px 12px;border-radius:calc(4px + var(--rx,0px));background:rgba(255,255,255,.12)}
.pf-visit .pf-open{background:rgba(255,255,255,.14)}
.pf-open i{width:9px;height:9px;border-radius:9px;background:#f0b14a}
.pf-open[data-state=open] i{background:#4cc26a;box-shadow:0 0 0 4px rgba(76,194,106,.25)}
@media(min-width:900px){
.pf-hero[data-pic]{display:grid;grid-template-columns:1fr 1.12fr;min-height:min(86vh,740px)}
.pf-hero[data-pic] .pf-hero-pic{order:2;aspect-ratio:auto;max-height:none;height:100%}
.pf-hero[data-pic] .pf-hero-pic::after{inset:0 auto 0 0;width:22%;height:auto;background:linear-gradient(90deg,rgba(0,0,0,.25),transparent)}
.pf-hero[data-pic] .pf-plate{display:flex;align-items:center}
.pf-hero[data-pic] .pf-plate-in{padding:56px 48px 56px max(20px,calc((100vw - 1160px)/2 + 20px));margin:0;width:100%}
.pf-face{margin:0 0 24px;width:150px;height:184px}
.pf-hero:not([data-pic]) .pf-plate-in{padding:72px 20px 80px}
.pf-hero:not([data-pic]) .pf-plate-in[data-face]{display:grid;grid-template-columns:auto 1fr;gap:44px;align-items:center}
}
.pf-sec{padding:68px 0}
.pf-soft{background:var(--soft)}
.pf-dark{background:var(--deep2);color:#fff}
.pf-deep{background:var(--deep);color:#fff}
.pf-head{margin:0 0 30px}
.pf-bar{display:block;width:44px;height:5px;background:var(--acc);margin-bottom:14px}
.pf-eyebrow{color:var(--deep);font-weight:700;font-size:15px;letter-spacing:.1em;text-transform:uppercase;margin:0 0 6px}
.pf-eyebrow:lang(hi){letter-spacing:0;text-transform:none}
.pf-head[data-light] .pf-eyebrow{color:var(--acc)}.pf[data-tone=saffron] .pf-head[data-light] .pf-eyebrow{color:color-mix(in srgb,var(--acc) 45%,#fff)}
.pf-h2{font-family:var(--font-display);font-weight:700;font-size:clamp(30px,4.6vw,46px);line-height:1.08;letter-spacing:-.02em;margin:0;max-width:22ch}
.pf-h2:lang(hi){line-height:1.25;letter-spacing:0;font-weight:700}
.pf-head-line{margin:12px 0 0;max-width:60ch;font-size:17px;color:var(--mu)}
.pf-head[data-light] .pf-head-line{color:rgba(255,255,255,.82)}
.pf-steps-box .pf-head-line{margin:-10px 0 18px}
.pf-visit-k{color:var(--acc)}
.pf-visit-own{margin:-6px 0 16px;opacity:.9}
.pf-talk .pf-talk-k{margin:0 0 10px;font-weight:700;font-size:15px;color:var(--acc);opacity:1}
.pf-h3{font-family:var(--font-display);font-size:22px;line-height:1.25;margin:0 0 18px;font-weight:700}
.pf-acts{display:grid;gap:12px}
@media(min-width:700px){.pf-acts[data-n="2"]{grid-template-columns:1fr 1fr}.pf-acts[data-n="3"]{grid-template-columns:repeat(3,1fr)}}
.pf-act{position:relative;display:grid;grid-template-columns:auto 1fr auto;column-gap:14px;align-items:center;padding:18px 18px 18px 16px;border:1.5px solid var(--ln);border-left:6px solid var(--deep);border-radius:calc(4px + var(--rx,0px));background:#fff;transition:border-color .15s,box-shadow .15s}
.pf-act:hover{box-shadow:0 10px 24px -14px rgba(10,20,50,.35)}
.pf-act b{font-size:18px;line-height:1.3}
.pf-act small{grid-column:2;color:var(--mu);font-size:15px}
.pf-act-ic{grid-row:span 2;width:48px;height:48px;border-radius:calc(4px + var(--rx,0px));display:grid;place-items:center;background:var(--deep);color:#fff}
.pf-act-go{grid-row:1/span 2;grid-column:3;color:var(--deep)}
.pf-steps-box{margin-top:36px;padding-top:30px;border-top:1px solid var(--ln)}
.pf-steps{list-style:none;margin:0;padding:0;display:grid;gap:0;counter-reset:s}
.pf-steps li{display:grid;grid-template-columns:52px 1fr;gap:14px;padding:0 0 22px;position:relative}
.pf-steps li:not(:last-child)::before{content:"";position:absolute;left:25px;top:48px;bottom:4px;width:2px;background:var(--ln)}
.pf-step-n{width:52px;height:44px;display:grid;place-items:center;background:var(--acc);color:var(--acc-ink);font-family:var(--font-display);font-weight:700;font-size:18px;border-radius:calc(4px + var(--rx,0px))}
.pf-steps b{font-size:18px;display:block;padding-top:8px}
.pf-steps p{margin:4px 0 0;color:var(--mu)}
/* The space under these headings and the steps' names on one line: see care.tsx, 27 Dec 2026. */
.site .pf .pf-h3{margin-bottom:18px}.site .pf .pf-visit .pf-h2{margin-bottom:18px}
@media(min-width:900px){.pf-steps{grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:24px}.pf-steps li{grid-template-columns:1fr;align-content:start;padding:0}.pf-steps li:not(:last-child)::before{left:64px;right:-16px;top:21px;bottom:auto;width:auto;height:2px}}
.pf-work{list-style:none;margin:0;padding:0;display:grid;gap:14px}
@media(min-width:900px){.pf-work{grid-template-columns:1fr 1fr;gap:18px}}
.pf-work-row{display:grid;grid-template-columns:auto 1fr;gap:18px;padding:24px 22px;background:#fff;border:1px solid var(--ln);border-radius:calc(4px + var(--rx,0px));align-items:start}
.pf-work-row[data-pic]{grid-template-columns:auto 1fr 96px}
@media(min-width:900px){.pf-work-row[data-pic]{grid-template-columns:auto 1fr 132px}}
.pf-work-n{font-family:var(--font-display);font-weight:700;font-size:40px;line-height:1;color:var(--deep);opacity:.22;min-width:52px}
.pf-work-txt h3{font-family:var(--font-display);font-size:21px;line-height:1.3;margin:0;font-weight:700}
.pf-work-txt h3 a:hover{text-decoration:underline;text-decoration-color:var(--acc);text-decoration-thickness:3px}
.pf-work-txt p{margin:6px 0 0;color:var(--mu);font-size:16px}
.pf-work-price{display:block;margin-top:8px;color:var(--deep);font-size:18px}
.pf-ask{display:inline-flex;align-items:center;gap:7px;margin-top:10px;min-height:44px;font-weight:700;font-size:15px;color:var(--deep)}
.pf-work-pic{display:block;aspect-ratio:1;border-radius:calc(4px + var(--rx,0px));overflow:hidden;background:var(--soft)}
.pf-work-pic img{width:100%;height:100%;object-fit:cover}
.pf-more{display:flex;justify-content:center;margin-top:28px}
.pf-news{list-style:none;margin:0;padding:0;display:grid;gap:26px}
@media(min-width:800px){.pf-news{grid-template-columns:repeat(3,1fr)}}
.pf-news-pic{display:block;width:100%;padding:0;aspect-ratio:4/3;border-radius:calc(4px + var(--rx,0px));overflow:hidden;background:var(--soft)}
.pf-news-pic img{width:100%;height:100%;object-fit:cover;transition:transform .4s}
.pf-news-pic:hover img{transform:scale(1.03)}
.pf-news-date{margin:14px 0 4px;font-size:15px;font-weight:700;color:var(--deep)}
.pf-news h3{font-family:var(--font-display);font-size:21px;line-height:1.3;margin:0}
.pf-news-cap{margin:6px 0 0;color:var(--mu)}
.pf-lead{position:relative;display:block;width:100%;padding:0;aspect-ratio:16/10;border-radius:calc(4px + var(--rx,0px));overflow:hidden;background:#000}
@media(min-width:900px){.pf-lead{aspect-ratio:21/9}}
.pf-lead img,.pf-strip-pic img{width:100%;height:100%;object-fit:cover}
.pf-cap{position:absolute;left:0;right:0;bottom:0;padding:28px 16px 12px;text-align:left;font-size:15px;font-weight:600;color:#fff;background:linear-gradient(180deg,transparent,rgba(0,0,0,.72))}
.pf-strip{display:grid;grid-auto-flow:column;grid-auto-columns:64%;gap:10px;margin-top:10px;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;padding-bottom:2px}
.pf-strip::-webkit-scrollbar{display:none}
.pf-strip-pic{position:relative;display:block;padding:0;aspect-ratio:4/5;border-radius:calc(4px + var(--rx,0px));overflow:hidden;scroll-snap-align:start;background:#000}
@media(min-width:900px){.pf-strip{grid-auto-flow:row;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));grid-auto-columns:auto;overflow:visible}.pf-strip-pic{aspect-ratio:1}}
.pf-about{display:grid;gap:36px;align-items:center}
@media(min-width:900px){.pf-about[data-pic]{grid-template-columns:5fr 7fr;gap:64px}}
.pf-about-pic{position:relative;aspect-ratio:4/5;max-height:580px;border-radius:calc(4px + var(--rx,0px));overflow:hidden;box-shadow:14px 14px 0 var(--acc);margin-right:14px}
.pf-about-pic img{width:100%;height:100%;object-fit:cover}
.pf-about-p{margin:0 0 16px;font-size:18px;line-height:1.7;max-width:62ch}
.pf-sign{margin:22px 0 0;font-family:var(--font-display);font-size:24px;font-weight:700;color:var(--deep)}
.pf-facts{display:flex;flex-wrap:wrap;gap:0;margin-top:28px;border-top:1px solid var(--ln)}
.pf-facts div{display:grid;padding:16px 28px 0 0;margin-right:28px;border-right:1px solid var(--ln)}
.pf-facts div:last-child{border-right:0;margin-right:0}
.pf-facts b{font-family:var(--font-display);font-size:28px;color:var(--deep);line-height:1.15}
.pf-facts span{color:var(--mu);font-size:15px}
.pf-points{list-style:none;margin:0;padding:0;display:grid;gap:14px}
@media(min-width:800px){.pf-points{grid-template-columns:1fr 1fr;gap:16px 40px}}
.pf-points li{display:flex;gap:14px;align-items:flex-start;font-size:19px;font-weight:600;line-height:1.4;padding:14px 0;border-bottom:1px solid rgba(255,255,255,.16)}
.pf-tick{flex:none;width:32px;height:32px;display:grid;place-items:center;border-radius:calc(4px + var(--rx,0px));background:var(--acc);color:var(--acc-ink)}
.pf-revs{display:grid;gap:16px}
@media(min-width:900px){.pf-revs{grid-template-columns:repeat(3,1fr)}}
.pf-rev{margin:0;padding:24px 24px 22px;background:#fff;border:1px solid var(--ln);border-top:5px solid var(--deep);border-radius:calc(4px + var(--rx,0px))}
.pf-rev blockquote{margin:0;font-size:17px}
.pf-rev figcaption{margin-top:14px;font-weight:700;color:var(--deep);font-size:15px}
.pf-visit{display:grid;border-radius:calc(4px + var(--rx,0px));overflow:hidden;border:1px solid var(--ln)}
@media(min-width:900px){.pf-visit[data-hours]{grid-template-columns:1.4fr 1fr}}
.pf-visit-main{background:var(--deep);color:#fff;padding:34px 24px}
@media(min-width:900px){.pf-visit-main{padding:48px 48px}}
.pf-visit .pf-h2{margin-bottom:18px}
.pf-visit-line{display:flex;gap:10px;align-items:flex-start;margin:0;font-size:18px}
.pf-visit-line svg{flex:none;margin-top:4px;color:var(--acc)}
.pf-visit-btns{display:flex;flex-wrap:wrap;gap:10px;margin-top:24px}
.pf-hours-box{padding:30px 24px;background:#fff}
@media(min-width:900px){.pf-hours-box{padding:48px 40px}}
.pf-hours-h{display:flex;align-items:center;gap:8px;margin:0 0 10px;font-weight:700;color:var(--deep)}
.pf-hours{margin:0}
.pf-hours div{display:flex;justify-content:space-between;gap:16px;padding:11px 0;border-bottom:1px solid var(--ln)}
.pf-hours dt{font-weight:600}
.pf-hours dd{margin:0;color:var(--mu);text-align:right}
.pf-faq details{background:#fff;border:1px solid var(--ln);border-radius:calc(4px + var(--rx,0px));margin-bottom:10px}
.pf-faq summary{cursor:pointer;list-style:none;display:flex;gap:14px;align-items:baseline;padding:16px 44px 16px 18px;font-weight:700;font-size:17px;position:relative;min-height:44px}
.pf-faq summary::-webkit-details-marker{display:none}
.pf-faq summary::after{content:"+";position:absolute;right:16px;top:12px;font-size:26px;line-height:1;color:var(--deep)}
.pf-faq details[open] summary::after{content:"–"}
.pf-faq-n{font-family:var(--font-display);color:var(--deep);opacity:.45;font-size:15px}
.pf-faq p{margin:0;padding:0 18px 18px 50px;color:var(--mu)}
.pf-talk{background:var(--deep);color:#fff;text-align:center;background-image:radial-gradient(circle at 50% 120%,rgba(255,255,255,.1),transparent 60%)}
.pf-talk-in{display:flex;flex-direction:column;align-items:center}
.pf-talk .pf-rule{margin:0 0 22px}
.pf-talk h2{font-family:var(--font-display);font-weight:700;font-size:clamp(32px,5.4vw,56px);line-height:1.08;letter-spacing:-.02em;margin:0;max-width:18ch}
.pf-talk h2:lang(hi){line-height:1.25;letter-spacing:0;font-weight:700}
.pf-talk p{margin:14px auto 0;max-width:46ch;font-size:18px;opacity:.92}
.pf-talk-btns{display:flex;flex-wrap:wrap;gap:10px;justify-content:center;margin-top:28px}
.pf-ft{background:var(--deep2);color:rgba(255,255,255,.86);padding:36px 0 24px}
@media(max-width:899px){.pf-ft{padding-bottom:84px}}
.pf-ft-in{display:grid;gap:26px}
@media(min-width:900px){.pf-ft-in{grid-template-columns:1.3fr 1fr}}
.pf-ft-name{font-family:var(--font-display);font-weight:700;font-size:clamp(26px,4vw,36px);line-height:1.15;margin:0 0 12px;color:#fff}
.pf-ft-line{margin:4px 0}
.pf-ft-line a{display:inline-block;padding:10px 0;font-weight:700;color:#fff}
.pf-ft-nav{display:flex;flex-wrap:wrap;gap:0 18px;align-content:start}
.pf-ft-nav a{display:flex;align-items:center;min-height:44px}
@media(max-width:599px){.pf-ft-nav{display:grid;grid-template-columns:1fr 1fr}}
.pf-ft-bottom{margin-top:30px;padding-top:18px;border-top:1px solid rgba(255,255,255,.14);font-size:15px;opacity:.75}
.pf-float{position:fixed;right:16px;bottom:16px;z-index:45;display:inline-flex;align-items:center;gap:8px;min-height:54px;padding:0 20px 0 16px;border-radius:calc(6px + var(--rx,0px));background:var(--acc);color:var(--acc-ink);font-weight:700;box-shadow:0 10px 26px rgba(0,0,0,.28),0 3px 0 rgba(0,0,0,.16)}
/* Above the chat button (card-chat.tsx), which sits bottom right on a wide screen. */
@media(max-width:899px){.pf-float{transition:opacity .2s}.pf-float[data-top]{opacity:0;visibility:hidden}}
@media(min-width:1100px){.site:has(> .shadow-float) .pf-float{bottom:84px}}
.pf-inner{padding:28px 0 40px}
/* An inner page: no white strips between its tinted sections, and air under the small line over a heading. */
.pf:has(>.pf-inner){background:transparent}
.pf-inner .kicker+h2{margin-top:10px}
/* The owner's looks (lib/design-parts.ts): the banner "cover" / "type", the work "lines" / "rail". No attribute = the first look. */
.pf-hero[data-look=cover]{display:flex;align-items:flex-end;min-height:min(84vh,720px);overflow:hidden}
.pf-hero[data-look=cover] .pf-hero-pic{position:absolute;inset:0;order:0;aspect-ratio:auto;max-height:none;height:100%}
.pf-hero[data-look=cover] .pf-hero-pic::after{inset:0;width:auto;height:auto;background:linear-gradient(180deg,var(--sc-a,rgba(10,26,64,.25)) 0%,var(--sc-b,rgba(10,26,64,.9)) 100%)}
.pf[data-tone=green] .pf-hero[data-look=cover] .pf-hero-pic::after{background:linear-gradient(180deg,var(--sc-a,rgba(15,56,32,.2)) 0%,var(--sc-b,rgba(12,44,25,.92)) 100%)}
.pf[data-tone=maroon] .pf-hero[data-look=cover] .pf-hero-pic::after{background:linear-gradient(180deg,var(--sc-a,rgba(68,11,23,.16)) 0%,var(--sc-b,rgba(58,9,19,.92)) 100%)}
.pf[data-tone=teal] .pf-hero[data-look=cover] .pf-hero-pic::after{background:linear-gradient(180deg,var(--sc-a,rgba(7,46,54,.2)) 0%,var(--sc-b,rgba(6,38,45,.92)) 100%)}
.pf-hero[data-look=cover] .pf-plate{display:block;width:100%;background:none}
.pf-hero[data-look=cover] .pf-plate-in{max-width:1160px;margin:0 auto;padding:140px 20px 44px}
.pf-hero[data-look=cover] .pf-face{margin:0 0 20px}
.pf-hero[data-look=type]{display:block;min-height:0;background:var(--bg);color:var(--ink)}
.pf-hero[data-look=type] .pf-hero-pic{order:0;aspect-ratio:auto;height:clamp(150px,30vw,300px);max-height:none}
.pf-hero[data-look=type] .pf-hero-pic::after{display:none}
.pf-hero[data-look=type] .pf-plate{display:block;background:none}
.pf-hero[data-look=type] .pf-plate-in,.pf-hero[data-look=type] .pf-plate-in[data-face]{display:block;max-width:1160px;margin:0 auto;padding:32px 20px 48px;text-align:center}
.pf-hero[data-look=type] .pf-face{margin:-96px auto 16px}
.pf-hero[data-look=type]:not([data-pic]) .pf-plate-in{padding-top:48px}
.pf-hero[data-look=type]:not([data-pic]) .pf-face{margin-top:0}
.pf-hero[data-look=type] .pf-kicker,.pf-hero[data-look=type] .pf-h1{color:var(--deep)}
.pf-hero[data-look=type] .pf-h1,.pf-hero[data-look=type] .pf-line{margin-left:auto;margin-right:auto}
.pf-hero[data-look=type] .pf-rule{margin:22px auto 18px}
.pf-hero[data-look=type] .pf-lede{margin:10px auto 0}
.pf-hero[data-look=type] .pf-hero-btns{justify-content:center}
.pf-hero[data-look=type] .pf-btn-line{border-color:var(--deep);color:var(--deep)}
.pf-hero[data-look=type] .pf-open{background:var(--soft)}
.pf-work-sec[data-look=lines] .pf-work{grid-template-columns:minmax(0,1fr);gap:0;max-width:860px}
.pf-work-sec[data-look=lines] .pf-work-row{padding:22px 0;background:none;border:0;border-top:2px solid var(--deep);border-radius:0}
.pf-work-sec[data-look=lines] .pf-work-n{font-size:28px;min-width:40px;opacity:1}
.pf-work-sec[data-look=rail] .pf-work{display:flex;gap:14px;overflow-x:auto;scroll-snap-type:x mandatory;margin:0 -20px;padding:4px 20px 14px;scrollbar-width:thin;-webkit-overflow-scrolling:touch}
.pf-work-sec[data-look=rail] .pf-work-row,.pf-work-sec[data-look=rail] .pf-work-row[data-pic]{flex:0 0 min(80vw,340px);grid-template-columns:auto minmax(0,1fr);align-content:start;scroll-snap-align:start;scroll-margin-left:20px}
.pf-work-sec[data-look=rail] .pf-work-pic{grid-column:1/-1;grid-row:1;aspect-ratio:16/10}
@media(max-width:520px){.pf-sec{padding:52px 0}.pf-hd-cta{display:none}.pf-hero-btns .pf-btn,.pf-visit-btns .pf-btn{flex:1 1 auto}.pf-facts div{padding-right:18px;margin-right:18px}}
@media (prefers-reduced-motion:reduce){.pf-news-pic img,.pf-btn,.pf-act{transition:none}}
`;
