"use client";
// "The Campus" — a whole-page design for a place of learning: coaching and tuition, schools, play schools, colleges, gyms and yoga
// (roadmap Phase 6). Written from what makes such a page work for a parent or a student on a phone, no code, words or pictures of any
// real institute:
//   • enrolment is the goal: "Book a demo class / a visit / a trial" (a real booking, book-time.tsx) within a thumb's reach, WhatsApp
//     and a call beside it, and a floating booking button;
//   • the courses, classes or plans as clear cards: the fee as the owner wrote it ("₹2,200 / month"), the batch timing and up to three
//     points, a booking button on each;
//   • the timetable (each batch's timing, else the opening hours), how joining works in the owner's own steps, the place itself in
//     photos, the teacher's or founder's word, results ONLY as the owner wrote them, what parents and students say, the address;
//   • a deep indigo ground, one bright sun-yellow accent, a bold grotesque heading face, clear blocks.
// Everything comes from the card (SiteContent + the items): a part with nothing to show is left out, no rank, result, pass rate,
// student count or fee is made up — not even "free" before the demo, unless the owner wrote it.
//
// Slot names (lib/site-slots.ts; `data-slot`, lists numbered from 1): start → cta (as `quick.*`, it shares the part with the closing
// band), courses → services, timings → the courses' own spec rows and the hours, join → process (`step.<n>.*`), place → gallery,
// about, results → trust, reviews → proof, visit, faq, talk → cta. Courses are `item.<n>.*` with n the item's place among all the items.
import { HomeDrafts } from "@/components/site-adv/draft-host";
import { HomeParts } from "@/components/site-adv/home-parts";
import { type ReactNode, useContext, useState } from "react";
import { WholeHero } from "@/components/site-adv/hero-slides";
import type { Card } from "@/lib/types";
import { partAttr } from "@/lib/design-parts";
import { TIME_LABEL } from "@/lib/home-parts";
import { CAMPUS_SECTIONS, type AdvItem, type AdvancedSpec, type ShowroomParts, type ShowroomSection } from "@/lib/site-advanced";
import type { SiteContent } from "@/components/site-adv/content";
import type { AdvCtxPlus, AdvPageEntry } from "@/components/site-adv/nav";
import { HeadCta, MenuLinks } from "@/components/site-adv/nav";
import type { AdvRoute } from "@/components/site-adv/pages";
import { BannerPic, FootLine, HeadsCtx, HeroBadge, HeroBtns, HeroH, Photo, gallerySlot, useHeadWords } from "@/components/site-adv/shared";
import { itemButtonLabel } from "@/lib/site-catalog";
import { Icon } from "@/components/site-icons";
import { linkHref } from "@/components/link-icon";
import { cleanPoints } from "@/lib/site-points";
import { BookTime } from "@/components/site-adv/book-time";
import { cleanBannerPhoto } from "@/lib/site-quality";
import { SiteLegalLinks } from "@/components/site-legal-links";
import { rupeeCommas } from "@/lib/cart";

/** The spec of the Campus design (the fixed template "<group>-campus": coaching-campus, school-campus, fitness-campus …). */
export const isCampus = (spec: AdvancedSpec): boolean => typeof spec.seed === "string" && /\|fix:[a-z]+-campus\b/.test(spec.seed);

type Props = { card: Card; c: SiteContent; x: AdvCtxPlus; items: AdvItem[]; route: AdvRoute; open: (slug: string) => void; logo: ReactNode; lang: ReactNode; fallback: ReactNode;
  /** The owner's order of the home sections and the hidden ones (editor → Sections; site-advanced.ts CAMPUS_SECTIONS). */
  parts?: ShowroomParts };

type Group = "coaching" | "school" | "playschool" | "college" | "fitness";

/** "+919024088376" → "+91 90240 88376"; anything else as written. */
const phoneText = (v?: string) => {
  const d = (v ?? "").replace(/[^\d+]/g, "");
  const m = /^(?:\+?91)?([6-9]\d{4})(\d{5})$/.exec(d);
  return m ? `+91 ${m[1]} ${m[2]}` : (v ?? "");
};
const imgsOf = (it: AdvItem) => [...(it.item.images ?? []), ...(it.item.imageUrl ? [it.item.imageUrl] : [])].filter((u, i, a) => u && a.indexOf(u) === i);
/** One line under a course, never a paragraph. */
const oneLine = (s?: string) => {
  const t = (s ?? "").replace(/\s+/g, " ").trim();
  if (!t) return "";
  const first = t.split(/(?<=[.!?।])\s|\s[·|•]\s/)[0].replace(/[.।]$/, "");
  return first.length <= 96 ? first : `${first.slice(0, 92).replace(/\s+\S*$/, "")}…`;
};
/** "₹2,200 / month" → ["₹2,200", "/ month"]: the amount large, the period small — both the owner's own words. */
const splitFee = (p: string): [string, string] => {
  const m = /^(.*?\d[\d,.]*\s*(?:\/-)?)\s*((?:\/|per\s|प्रति\s|a\s(?:month|year)).*)$/i.exec(p.trim());
  return m ? [m[1].trim(), m[2].trim()] : [p.trim(), ""];
};
/** A spec row that says WHEN a batch meets. */
/** An owner's line that states a result (a rank, a selection, marks, a pass): shown only in Results, and only because the owner wrote it. */
const RESULT = /\b(results?|ranks?|AIR|selected|selections?|toppers?|qualified|cleared|passed|pass rate|scored?|marks|merit|placed|placements?|medals?|kg lost|lost \d+\s?kg)\b|\d+(?:\.\d+)?\s?%|रिज़ल्ट|रिजल्ट|रैंक|चयन|सिलेक्शन|टॉपर|उत्तीर्ण|अंक|प्रतिशत|मेडल|प्लेसमेंट/i;
const FREE = /free\s+(demo|trial|class|session|visit)|फ्री\s*(डेमो|ट्रायल|क्लास)|मुफ़्त|मुफ्त|निःशुल्क/i;

function groupOf(card: Card): Group {
  const seed = (card.site as { advanced?: { seed?: unknown } } | undefined)?.advanced?.seed;
  const m = typeof seed === "string" ? /\|fix:([a-z]+)-campus\b/.exec(seed) : null;
  const g = m?.[1] ?? "";
  if (g === "coaching" || g === "school" || g === "playschool" || g === "college" || g === "fitness") return g;
  const k = (card.seo?.categoryKey ?? "").toLowerCase();
  if (/^(school|dance)$/.test(k)) return "school";
  if (k === "playschool") return "playschool";
  if (k === "college") return "college";
  if (/^(gym|yoga|fitness|coach$)/.test(k)) return "fitness";   // "coach" = a sports coach, not a coaching class
  return "coaching";
}

/** The design's words for each kind of place, [English, Hindi]. */
function wordsFor(g: Group, free: boolean) {
  const W = (en: string, hi: string): [string, string] => [en, hi];
  const parents = g === "school" || g === "playschool";
  return {
    book: g === "coaching" ? (free ? W("Book a free demo class", "फ्री डेमो क्लास बुक करें") : W("Book a demo class", "डेमो क्लास बुक करें"))
      : g === "fitness" ? (free ? W("Book a free trial", "फ्री ट्रायल बुक करें") : W("Book a trial session", "ट्रायल सेशन बुक करें"))
      : g === "college" ? W("Book a campus visit", "कैंपस विज़िट बुक करें") : g === "school" ? W("Book a school visit", "स्कूल विज़िट बुक करें") : W("Book a visit", "विज़िट बुक करें"),
    short: g === "coaching" ? W("Book demo", "डेमो बुक करें") : g === "fitness" ? W("Book trial", "ट्रायल बुक करें") : W("Book visit", "विज़िट बुक करें"),
    service: g === "coaching" ? W("Demo class", "डेमो क्लास") : g === "fitness" ? W("Trial session", "ट्रायल सेशन") : g === "college" ? W("Campus visit", "कैंपस विज़िट") : g === "school" ? W("School visit", "स्कूल विज़िट") : W("Play school visit", "प्ले स्कूल विज़िट"),
    courses: g === "coaching" ? W("Courses & batches", "कोर्स और बैच") : g === "school" ? W("Classes & fees", "कक्षाएँ और फ़ीस") : g === "playschool" ? W("Programmes & fees", "प्रोग्राम और फ़ीस") : g === "college" ? W("Courses & fees", "कोर्स और फ़ीस") : W("Plans & batches", "प्लान और बैच"),
    all: g === "fitness" ? W("All plans", "सभी प्लान") : g === "school" ? W("All classes", "सभी कक्षाएँ") : g === "playschool" ? W("All programmes", "सभी प्रोग्राम") : W("All courses", "सभी कोर्स"),
    times: g === "fitness" || g === "coaching" ? W("Batch timings", "बैच का समय") : W("Class timings", "कक्षाओं का समय"),
    join: g === "fitness" ? W("How to start", "शुरुआत कैसे करें") : g === "coaching" ? W("How to join", "कैसे जुड़ें") : W("How admission works", "एडमिशन कैसे होता है"),
    place: g === "coaching" ? W("Inside our classrooms", "हमारी क्लास के अंदर") : g === "school" ? W("Around the school", "स्कूल की झलक") : g === "playschool" ? W("A look inside", "अंदर की झलक") : g === "college" ? W("Campus life", "कैंपस की झलक") : W("Where you will train", "जहाँ आप ट्रेनिंग करेंगे"),
    word: g === "fitness" ? W("From the trainer", "ट्रेनर की बात") : parents || g === "college" ? W("A word to parents and students", "अभिभावकों और छात्रों से") : W("From the teacher", "शिक्षक की बात"),
    reviews: parents ? W("What parents say", "अभिभावक क्या कहते हैं") : g === "fitness" ? W("What members say", "सदस्य क्या कहते हैं") : g === "college" ? W("What students say", "छात्र क्या कहते हैं") : W("What students and parents say", "छात्र और अभिभावक क्या कहते हैं"),
    visit: g === "coaching" ? W("Visit the centre", "सेंटर पर आइए") : g === "fitness" ? W("Visit the gym", "जिम पर आइए") : g === "college" ? W("Visit the campus", "कैंपस आइए") : g === "school" ? W("Visit the school", "स्कूल आइए") : W("Come and see us", "मिलने आइए"),
    faq: parents ? W("Questions parents ask", "अभिभावकों के सवाल") : W("Questions, answered", "आपके सवाल, जवाब के साथ"),
    talk: g === "coaching" ? W("Sit in on a class first", "पहले एक क्लास बैठकर देखिए") : g === "fitness" ? W("Your first session starts here", "पहला सेशन यहीं से शुरू") : g === "college" ? W("See the campus for yourself", "कैंपस खुद आकर देखिए") : g === "school" ? W("See the school for yourself", "स्कूल खुद आकर देखिए") : W("Bring your child for a visit", "बच्चे के साथ मिलने आइए"),
    fee: g === "fitness" ? W("Plan fee", "प्लान की फ़ीस") : W("Fee", "फ़ीस"),
  };
}

function useCampus(p: Props) {
  const { card, c, x, items, open } = p;
  const go = (slug?: string) => (e: React.MouseEvent) => { if (!slug) return; e.preventDefault(); open(slug); };
  const cat = x.pages.byRole("catalogue");
  const group = groupOf(card);
  const products = items.filter((i) => i.kind === "product");
  const seen = new Set<string>();
  const courses = (products.length ? products : items).filter((i) => !i.twin && !i.item.sample).filter((i) => {
    const k = (i.item.name ?? "").trim().toLowerCase(); if (!k || seen.has(k)) return false; seen.add(k); return true;
  });
  const call = x.phone ? linkHref(x.phone.type, x.phone.value) : "";
  const map = x.mapLink?.value?.trim() || c.visit?.mapUrl || "";
  const owned = [...c.highlights, c.offer?.title ?? "", c.offer?.text ?? "", c.hm.sub ?? "", ...courses.map((i) => `${i.item.name} ${i.item.badge ?? ""}`)].join(" · ");
  const w = wordsFor(group, FREE.test(owned));
  const ask = (what?: string) => x.waHref(what
    ? (x.hi ? `नमस्ते ${c.name}, मुझे "${what}" के बारे में जानना है — फ़ीस और समय` : `Hi ${c.name}, I'd like to know about "${what}" — the fee and the timings`)
    : (x.hi ? `नमस्ते ${c.name}, मुझे एडमिशन के बारे में जानना है` : `Hi ${c.name}, I'd like to know about joining`));
  const no = (it: AdvItem) => items.indexOf(it) + 1;
  // Photos, each once on the home page: the banner, then the courses' own photos, then the founder's word, then the place.
  const kinds = card.site?.photoKinds ?? {};
  const hero = cleanBannerPhoto(card, [c.hm.photo?.src, ...c.photos].filter((u) => !(u && kinds[u] === "poster")));
  const used = new Set<string>(hero ? [hero] : []);
  const shown = courses.slice(0, c.offerings?.home ?? 6);
  const coursePic = new Map<string, string>();
  for (const it of shown) { const u = imgsOf(it).find((v) => !used.has(v)); if (u) { coursePic.set(it.slug, u); used.add(u); } }
  // A photo on some cards and none on others reads as a mistake: the courses carry photos only when at least half of them have one.
  if (coursePic.size * 2 < shown.length) { for (const u of coursePic.values()) used.delete(u); coursePic.clear(); }
  const aboutPic = c.about?.image && !used.has(c.about.image) ? c.about.image : undefined;
  if (aboutPic) used.add(aboutPic);
  const shots = c.gallery.filter((g) => g.url && !used.has(g.url));
  // A line every course carries with only its name swapped in says nothing about that course: left out.
  const bare = (it: AdvItem) => (it.item.desc ?? "").toLowerCase().split((it.item.name ?? "").toLowerCase()).join("").replace(/\s+/g, " ").trim();
  const bares = courses.map(bare).filter(Boolean);
  const pattern = new Set(bares.filter((b, i) => bares.indexOf(b) !== i));
  const lineOf = (it: AdvItem) => (pattern.has(bare(it)) ? "" : oneLine(it.item.desc));
  // Each batch's timing, from the course's own spec rows.
  const times = courses.map((it) => { const k = (it.item.specs ?? []).findIndex((r) => TIME_LABEL.test(r.label ?? "") && (r.value ?? "").trim()); return k >= 0 ? { it, k } : null; })
    .filter((v): v is { it: AdvItem; k: number } => !!v).slice(0, 8);
  // The owner's own lines that state a result, and the rest of the owner's points (the chips under the ways to start).
  const points = c.highlights.map((h, i) => ({ h: h.replace(/^[^\p{L}\p{N}]+/u, "").trim(), n: i + 1 })).filter((v) => v.h && cleanPoints([v.h]).length);
  const results = points.filter((v) => RESULT.test(v.h)).slice(0, 4);
  const notes = points.filter((v) => !RESULT.test(v.h)).slice(0, 4);
  return { card, c, x, go, cat, group, w, courses, shown, coursePic, call, map, ask, no, hero, aboutPic, shots, lineOf, times, results, notes };
}
type S = ReturnType<typeof useCampus>;

/** The enrolment button: a real booking (book-time.tsx). `what` books for one course. */
const Book = ({ s, label, what, cls = "cp-btn cp-btn-sun", track }: { s: S; label: string; what?: string; cls?: string; track: string }) =>
  <BookTime username={s.card.username} x={s.x} service={what ? `${s.x.ui(...s.w.service)} — ${what}` : s.x.ui(...s.w.service)} label={label} className={cls} onOpen={() => s.x.track(track)} />;

/** A section's heading: the owner's own small label / heading / line for that section (site.heads) first, else the design's. */
function CpHead({ part, cls = "cp-h2", ...d }: { part: string; kicker?: string; title: string; line?: string; cls?: string }) {
  const h = useHeadWords(part, d);
  return (<>
    {h.kicker && <p className="cp-eyebrow" data-slot={`${part}.kicker`}>{h.kicker}</p>}
    <h2 className={cls} data-slot={`${part}.title`}>{h.title}</h2>
    {h.line && <p className="cp-head-line" data-slot={`${part}.lede`}>{h.line}</p>}
  </>);
}
/** A course's Book button words: the owner's own (the item's, else the website's, site.catalog), else the design's; words that
 *  name WhatsApp are not put on a booking button. */
const bookWords = (s: S, it: AdvItem) => {
  const own = (it.item.ctaLabel ?? "").trim();
  const b = itemButtonLabel(s.card, own && !/whatsapp/i.test(own) ? own : undefined, "");
  return b.own && !/whatsapp/i.test(b.text) ? s.x.t(b.text) : s.x.ui(...s.w.short);
};

/* ================= shell ================= */

function Header({ s, logo, lang }: { s: S; logo: ReactNode; lang: ReactNode }) {
  const { x, go } = s;
  const [openMenu, setOpen] = useState(false);
  const link = (e: AdvPageEntry, own?: string) => <a key={e.slug} href={e.href} onClick={(ev) => { setOpen(false); go(e.slug)(ev); }} data-on={x.pages.active === e.slug ? "" : undefined}>{own ? x.t(own) : e.owner ? x.t(e.label) : e.label}</a>;
  return (
    <header className="cp-hd">
      <div className="cp-wrap cp-hd-bar">
        <a className="cp-logo" href={x.hrefFor(x.pages.home)} onClick={go(x.pages.home)} data-slot="header.logo">{logo}</a>
        <nav className="cp-nav"><MenuLinks x={x} max={5} link={link} go={go} /></nav>
        <div className="cp-hd-r">
          <HeadCta x={x} go={go} base="whatsapp" cls="cp-btn cp-btn-sun cp-btn-sm" cls2="cp-btn cp-btn-line cp-btn-sm">
            {x.wa && <a className="cp-btn cp-btn-sun cp-btn-sm cp-hd-cta" data-slot="header.cta" href={s.ask()} target="_blank" rel="noreferrer" onClick={() => x.track("cp-hd-ask")}><Icon name="whatsapp" size={17} />{x.ui("Enquire", "पूछताछ")}</a>}</HeadCta>
          <button type="button" className="cp-round" onClick={() => setOpen(!openMenu)} aria-expanded={openMenu} aria-label={x.ui("Menu", "मेनू")}><Icon name="menu" size={18} /></button>
        </div>
      </div>
      {openMenu && (
        <div className="cp-menu">
          <a href={x.hrefFor(x.pages.home)} onClick={(ev) => { setOpen(false); go(x.pages.home)(ev); }}>{x.ui("Home", "होम")}</a>
          <MenuLinks x={x} all link={link} go={go} />
          <div className="cp-menu-lang">{lang}</div>
        </div>
      )}
    </header>
  );
}

function Footer({ s }: { s: S }) {
  const { c, x, go, card } = s;
  return (
    <footer className="cp-ft">
      <div className="cp-wrap cp-ft-in">
        <div>
          <p className="cp-ft-name" data-slot="header.name">{x.t(c.name)}</p>
          {c.visit?.address && <p className="cp-ft-line" data-slot="visit.address">{x.t(c.visit.address)}</p>}
          <FootLine className="cp-ft-line" blurb="" />
          {x.phone && <p className="cp-ft-line"><a className="cp-ft-tel" href={s.call} data-slot="contact.phone" onClick={() => x.track("cp-ft-call")}>{phoneText(x.phone.value)}</a></p>}
        </div>
        <nav className="cp-ft-nav">{x.pages.list.map((e) => <a key={e.slug} href={e.href} onClick={go(e.slug)}>{e.role === "home" ? x.ui("Home", "होम") : e.owner ? x.t(e.label) : e.label}</a>)}</nav>
      </div>
      <div className="cp-wrap cp-ft-bottom">© {new Date().getFullYear()} {x.t(c.name)}{card.seo?.city ? ` · ${x.t(card.seo.city)}` : ""}</div>
      <SiteLegalLinks card={card} href={x.hrefFor} ui={x.ui} gst className="cp-wrap" />
    </footer>
  );
}

/* ================= home ================= */

/** The banner: the words on deep indigo, the enrolment button in sun yellow, the owner's facts under them; the photo framed beside. */
function Hero({ s, look }: { s: S; look?: string }) {
  const { c, x, cat, go, hero, w } = s;
  const facts = c.facts.slice(0, 3);
  // The owner's look (lib/design-parts.ts, campus.hero): none = the framed photo beside the words; "cover" = the words on the full
  // photo; "type" = centred words under a small round photo (with no photo: the words, centred).
  return (
    <section data-sec="hero" className="cp-hero" data-pic={hero ? "" : undefined} data-look={hero ? look : undefined} data-flat={hero ? undefined : look}>
      <div className="cp-wrap cp-hero-in">
        <div className="cp-hero-txt">
          <HeroBadge c={c} x={x} />
          {c.hm.kicker && <p className="cp-kicker" data-slot="hero.kicker"><i aria-hidden="true" />{x.t(c.hm.kicker)}</p>}
          <HeroH className="cp-h1" data-slot="hero.title">{x.t(c.hm.headline || c.name)}</HeroH>
          <span className="cp-bar" aria-hidden="true" />
          {c.hm.sub && <p className="cp-lede" data-slot="hero.sub">{x.t(c.hm.sub)}</p>}
          <HeroBtns c={c} x={x} className="cp-hero-btns" cls={["cp-btn cp-btn-sun", "cp-btn cp-btn-glass"]}
            one={(l) => <Book key="1" s={s} label={l ?? x.ui(...w.book)} track="cp-hero-book" />}
            two={cat && s.courses.length > 0 ? (l) => <a key="2" className="cp-btn cp-btn-glass" data-slot="hero.cta2" href={cat.href} onClick={go(cat.slug)}>{l ?? x.ui(...w.courses)}</a> : null} />
          {facts.length > 0 && <dl className="cp-facts">{facts.map((f, i) => <div key={i} data-slot={`trust.${i + 1}.item`}><dt>{x.t(f.value)}</dt><dd>{x.t(f.label)}</dd></div>)}</dl>}
        </div>
        {hero && <div className="cp-hero-pic"><BannerPic c={c} src={hero} alt="" eager priority sizes={look === "cover" ? "100vw" : look === "type" ? "190px" : "(min-width:900px) 520px, 100vw"} /></div>}
      </div>
    </section>
  );
}

/** Ways to start, right under the banner: the booking, WhatsApp, a call, the way there — only the ones the owner has — and the
 *  owner's own points as chips. */
function Start({ s }: { s: S }) {
  const { x, w, notes } = s;
  const acts: { key: string; icon: "whatsapp" | "phone" | "directions"; label: string; href: string; ext?: boolean }[] = [];
  if (x.wa) acts.push({ key: "wa", icon: "whatsapp", label: x.ui("Ask on WhatsApp", "WhatsApp पर पूछें"), href: s.ask(), ext: true });
  if (s.call) acts.push({ key: "call", icon: "phone", label: x.ui("Call", "कॉल करें"), href: s.call });
  if (s.map) acts.push({ key: "map", icon: "directions", label: x.ui("Directions", "रास्ता देखें"), href: s.map, ext: true });
  if (!acts.length) return null;
  return (
    <section data-sec="cta" className="cp-start">
      <div className="cp-wrap">
        <div className="cp-start-card">
          <CpHead part="quick" cls="cp-start-h" title={x.ui("Start here", "यहाँ से शुरू करें")} />
          <div className="cp-start-row" data-n={acts.length + 1}>
            <span className="cp-start-main" data-slot="quick.1.action"><Book s={s} label={x.ui(...w.book)} cls="cp-tile cp-tile-sun" track="cp-start-book" /></span>
            {acts.map((a, i) => (
              <a key={a.key} className="cp-tile" data-slot={`quick.${i + 2}.action`} href={a.href} {...(a.ext ? { target: "_blank", rel: "noreferrer" } : {})} onClick={() => x.track(`cp-start-${a.key}`)}>
                <Icon name={a.icon} size={20} />{a.label}
              </a>
            ))}
          </div>
          {notes.length > 0 && <ul className="cp-chips">{notes.map((v) => <li key={v.n}><Icon name="check" size={15} strokeWidth={2.4} /><span data-slot={`about.${v.n}.point`}>{x.t(v.h)}</span></li>)}</ul>}
        </div>
      </div>
    </section>
  );
}

/** The courses / classes / plans as cards: the fee as written, the batch timing, three points, a booking button. */
function Courses({ s, look }: { s: S; look?: string }) {
  const { x, c, cat, go, shown, courses, w } = s;
  if (!shown.length) return null;
  const own = (c.offerings?.title ?? "").trim();
  const title = own && !/^(our products|what we do|हमारे प्रोडक्ट|हमारी सेवाएँ)$/i.test(own) ? x.t(own) : x.ui(...w.courses);
  return (
    <section data-sec="services" className="cp-sec cp-courses-sec" id="cp-courses" data-look={look}>
      <div className="cp-wrap">
        <div className="cp-head">
          <div><CpHead part="services" title={title} /></div>
          {cat && courses.length > shown.length && <a className="cp-link" data-ui="" href={cat.href} onClick={go(cat.slug)}>{x.ui(`${w.all[0]} (${courses.length})`, `${w.all[1]} (${courses.length})`)}<Icon name="arrow-right" size={16} /></a>}
        </div>
        <div className="cp-courses" data-n={Math.min(shown.length, 3)}>
          {shown.map((it) => {
            const n = s.no(it); const line = s.lineOf(it); const pic = s.coursePic.get(it.slug);
            const price = (it.item.price ?? "").trim(); const mrp = (it.item.mrp ?? "").trim();
            const [amt, per] = splitFee(price || mrp);
            const specs = (it.item.specs ?? []).map((r, k) => ({ r, k })).filter((v) => (v.r.label ?? "").trim() && (v.r.value ?? "").trim()).slice(0, 2);
            const feats = (it.item.features ?? []).map((f, k) => ({ f: f.trim(), k })).filter((v) => v.f).slice(0, 3);
            return (
              <article key={it.slug} className="cp-course" data-pic={pic ? "" : undefined}>
                {pic && <a className="cp-course-pic" href={x.hrefFor(it.slug)} onClick={go(it.slug)} aria-label={x.t(it.item.name)}><Photo src={pic} alt={x.t(it.item.name)} slot={`item.${n}.photo`} sizes="(min-width:900px) 380px, 100vw" /></a>}
                <div className="cp-course-body">
                  {it.item.badge && <span className="cp-badge" data-slot={`item.${n}.badge`}>{x.t(it.item.badge)}</span>}
                  <h3><a href={x.hrefFor(it.slug)} onClick={go(it.slug)} data-slot={`item.${n}.name`}>{x.t(it.item.name)}</a></h3>
                  {line && <p className="cp-course-line" data-slot={`item.${n}.line`}>{x.t(line)}</p>}
                  {(price || mrp) && (
                    <p className="cp-fee"><span data-ui="">{x.ui(...w.fee)}</span>
                      <span className="cp-fee-v" data-slot={`item.${n}.price`}><b>{x.t(amt)}{per && <small> {x.t(per)}</small>}</b>{price && mrp && mrp !== price && <s>{x.t(mrp)}</s>}</span>
                    </p>
                  )}
                  {specs.length > 0 && <dl className="cp-specs">{specs.map(({ r, k }) => <div key={k} data-slot={`item.${n}.${k + 1}.spec`}><dt>{TIME_LABEL.test(r.label) && <Icon name="clock" size={15} />}{x.t(r.label)}</dt><dd>{x.t(r.value)}</dd></div>)}</dl>}
                  {feats.length > 0 && <ul className="cp-feats">{feats.map(({ f, k }) => <li key={k} data-slot={`item.${n}.${k + 1}.feature`}><Icon name="check" size={15} strokeWidth={2.4} />{x.t(f)}</li>)}</ul>}
                  <div className="cp-course-btns" data-slot="cta.action">
                    <Book s={s} label={bookWords(s, it)} what={it.item.name} cls="cp-btn cp-btn-ink cp-btn-sm" track="cp-course-book" />
                    {x.wa && <a className="cp-round cp-round-wa" data-slot="contact.whatsapp" href={s.ask(it.item.name)} target="_blank" rel="noreferrer" aria-label={x.ui("Ask on WhatsApp", "WhatsApp पर पूछें")} onClick={() => x.track("cp-course-wa")}><Icon name="whatsapp" size={19} /></a>}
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

/** The timetable: each batch's timing from the courses' own rows; without two of those, the opening hours as a week. */
function Timings({ s, hours }: { s: S; hours: boolean }) {
  const { x, c, w, times } = s;
  if (times.length >= 2) return (
    <section data-sec="services" className="cp-sec cp-times-sec">
      <div className="cp-wrap cp-narrow">
        <CpHead part="desk" title={x.ui(...w.times)} />
        <ol className="cp-times">
          {times.map(({ it, k }) => {
            const n = s.no(it); const r = it.item.specs[k];
            return <li key={it.slug}><span className="cp-times-name" data-slot={`item.${n}.name`}>{x.t(it.item.name)}</span><span className="cp-times-at" data-slot={`item.${n}.${k + 1}.spec`}><Icon name="clock" size={16} />{x.t(r.value)}</span></li>;
          })}
        </ol>
      </div>
    </section>
  );
  const rows = c.visit?.hours ?? [];
  if (!hours || !rows.length) return null;
  return (
    <section data-sec="visit" className="cp-sec cp-times-sec">
      <div className="cp-wrap cp-narrow">
        <CpHead part="desk" title={x.ui("Timings", "समय")} />
        <ol className="cp-times">{rows.slice(0, 7).map((h, i) => <li key={i} data-slot={`visit.${i + 1}.hours`}><span className="cp-times-name">{x.t(h.day)}</span><span className="cp-times-at"><Icon name="clock" size={16} />{x.t(h.time)}</span></li>)}</ol>
      </div>
    </section>
  );
}

/** How joining works, in the owner's own steps (never steps the design makes up). */
function Join({ s }: { s: S }) {
  const { c, x, w } = s;
  if (c.steps.length < 2) return null;
  return (
    <section data-sec="process" className="cp-sec cp-join">
      <div className="cp-wrap">
        <CpHead part="process" title={x.ui(...w.join)} />
        <ol className="cp-steps" data-n={Math.min(c.steps.length, 4)}>
          {c.steps.map((st, i) => <li key={i}><b className="cp-step-no" aria-hidden="true">{i + 1}</b><h3 data-slot={`step.${i + 1}.name`}>{x.t(st.name)}</h3>{st.desc && <p data-slot={`step.${i + 1}.text`}>{x.t(st.desc)}</p>}</li>)}
        </ol>
        <div className="cp-join-btn" data-slot="process.action"><Book s={s} label={x.ui(...w.book)} track="cp-join-book" /></div>
      </div>
    </section>
  );
}

/** The place itself: classrooms, the gym floor, the ground — square photos with the owner's captions. */
function Place({ s }: { s: S }) {
  const { c, x, shots, w } = s;
  if (shots.length < 3) return null;
  const urls = shots.map((g) => g.url);
  // One wide photo and then pairs on a phone (four: a square of four); on a computer the first stands tall beside two rows of two
  // (five), a column of three (four) or two (three). The owner's "at most 4" is kept as four.
  const max = Math.min(shots.length, x.galleryMax ?? 5);
  const list = shots.slice(0, max >= 5 ? 5 : max === 4 ? 4 : 3);
  return (
    <section data-sec="gallery" className="cp-sec">
      <div className="cp-wrap">
        <CpHead part="gallery" title={x.ui(...w.place)} />
        <div className="cp-place" data-n={list.length}>
          {list.map((g, i) => (
            <figure key={g.url} className="cp-place-pic">
              <button type="button" onClick={() => x.zoom(urls, i, g.label)} aria-label={g.label || `${x.ui("Photo", "फ़ोटो")} ${i + 1}`}><Photo src={g.url} alt={g.label} slot={gallerySlot(c, g.url)} sizes={i === 0 ? "(min-width:900px) 600px, 100vw" : "(min-width:900px) 300px, 50vw"} /></button>
              {g.label && <figcaption data-slot={gallerySlot(c, g.url, "caption")}>{rupeeCommas(x.t(g.label))}</figcaption>}
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}

/** The teacher's / founder's word: the owner's About on indigo, as a letter. */
function Word({ s }: { s: S }) {
  const { c, x, aboutPic, w } = s;
  const paras = c.about?.paras ?? [];
  if (!paras.length) return null;
  return (
    <section data-sec="about" className="cp-sec cp-word">
      <div className="cp-wrap cp-word-in" data-pic={aboutPic ? "" : undefined}>
        {aboutPic && <div className="cp-word-pic"><Photo src={aboutPic} alt="" slot="about.photo" sizes="(min-width:900px) 420px, 100vw" /></div>}
        <div>
          <CpHead part="about" kicker={x.ui(...w.word)} title={x.t(c.about?.title || x.ui(`About ${c.name}`, `${c.name} के बारे में`))} />
          {paras.slice(0, 2).map((p, i) => <p key={i} className="cp-word-p" data-slot={`about.${i + 1}.text`}>{x.t(p)}</p>)}
        </div>
      </div>
    </section>
  );
}

/** Results — only the owner's own lines that state one. Nothing here is ever counted or guessed by the design. */
function Results({ s }: { s: S }) {
  const { x, results } = s;
  if (!results.length) return null;
  return (
    <section data-sec="trust" className="cp-sec">
      <div className="cp-wrap">
        <CpHead part="trust" title={x.ui("Our results", "हमारे रिज़ल्ट")} />
        <ul className="cp-results" data-n={results.length}>{results.map((v) => <li key={v.n}><Icon name="star" size={20} fill /><span data-slot={`about.${v.n}.point`}>{x.t(v.h)}</span></li>)}</ul>
      </div>
    </section>
  );
}

function Reviews({ s }: { s: S }) {
  const { c, x, w } = s;
  const avgOff = useContext(HeadsCtx)?.proof?.avg === "off";
  const revs = c.reviews.items.filter((r) => !r.sample && (r.text ?? "").trim());
  if (revs.length < 2) return null;
  return (
    <section data-sec="proof" className="cp-sec cp-revs-sec">
      <div className="cp-wrap">
        <CpHead part="proof" title={c.reviews.total >= 3 && !avgOff ? x.ui(`${w.reviews[0]} · ${c.reviews.avg.toFixed(1)}★`, `${w.reviews[1]} · ${c.reviews.avg.toFixed(1)}★`) : x.ui(...w.reviews)} />
        <div className="cp-revs">{revs.slice(0, 3).map((r, i) => <figure key={i} className="cp-rev"><blockquote data-slot={`review.${i + 1}.text`}>{x.t(r.text)}</blockquote><figcaption data-slot={`review.${i + 1}.name`}>{r.name}</figcaption></figure>)}</div>
      </div>
    </section>
  );
}

function Visit({ s, hours }: { s: S; hours: boolean }) {
  const { c, x, w } = s;
  const v = c.visit;
  const rows = hours ? (v?.hours ?? []) : [];
  if (!v?.address && !rows.length) return null;
  return (
    <section data-sec="visit" className="cp-sec">
      <div className="cp-wrap">
        <div className="cp-visit" data-hours={rows.length ? "" : undefined}>
          <div>
            <CpHead part="visit" title={x.ui(...w.visit)} />
            {v?.address && <p className="cp-visit-line" data-slot="visit.address"><Icon name="pin" size={20} />{x.t(v.address)}</p>}
            <div className="cp-visit-btns">
              {s.map && <a className="cp-btn cp-btn-ink" data-slot="visit.map" href={s.map} target="_blank" rel="noreferrer" onClick={() => x.track("cp-visit-map")}><Icon name="directions" size={18} />{x.ui("Get directions", "रास्ता देखें")}</a>}
              {s.call && <a className="cp-btn cp-btn-line" data-slot="contact.phone" href={s.call} onClick={() => x.track("cp-visit-call")}><Icon name="phone" size={18} />{phoneText(x.phone?.value)}</a>}
            </div>
          </div>
          {rows.length > 0 && <dl className="cp-hours">{rows.slice(0, 7).map((h, i) => <div key={i} data-slot={`visit.${i + 1}.hours`}><dt>{x.t(h.day)}</dt><dd>{x.t(h.time)}</dd></div>)}</dl>}
        </div>
      </div>
    </section>
  );
}

function Faq({ s }: { s: S }) {
  const { c, x, w } = s;
  if (c.faq.length < 2) return null;
  return (
    <section data-sec="faq" className="cp-sec">
      <div className="cp-wrap cp-narrow">
        <CpHead part="faq" title={x.ui(...w.faq)} />
        <div className="cp-faq">{c.faq.slice(0, 6).map((f, i) => <details key={i}><summary data-slot={`faq.${i + 1}.q`}>{x.t(f.q)}</summary><p data-slot={`faq.${i + 1}.a`}>{x.t(f.a)}</p></details>)}</div>
      </div>
    </section>
  );
}

function Talk({ s }: { s: S }) {
  const { c, x, w } = s;
  const h = useHeadWords("cta", { title: x.ui(...w.talk), line: x.wa || s.call ? x.ui(`Pick a time that suits you — ${c.name} will confirm it with you.`, `अपनी सुविधा का समय चुनिए — ${c.name} आपसे पक्का कर लेंगे।`) : x.ui("Pick a time that suits you.", "अपनी सुविधा का समय चुनिए।") });
  return (
    <section data-sec="cta" className="cp-sec">
      <div className="cp-wrap">
        <div className="cp-talk">
          {h.kicker && <p className="cp-talk-k" data-slot="cta.kicker">{h.kicker}</p>}
          <h2 data-slot="cta.title">{h.title}</h2>
          <p data-slot="cta.lede">{h.line}</p>
          <div className="cp-talk-btns" data-slot="cta.action">
            <Book s={s} label={x.ui(...w.book)} cls="cp-btn cp-btn-ink" track="cp-talk-book" />
            {x.wa ? <a className="cp-btn cp-btn-line" data-slot="contact.whatsapp" href={s.ask()} target="_blank" rel="noreferrer" onClick={() => x.track("cp-talk-wa")}><Icon name="whatsapp" size={18} />{x.ui("WhatsApp us", "WhatsApp करें")}</a>
              : s.call ? <a className="cp-btn cp-btn-line" data-slot="contact.phone" href={s.call} onClick={() => x.track("cp-talk-call")}><Icon name="phone" size={18} />{x.ui("Call now", "अभी कॉल करें")}</a> : null}
          </div>
        </div>
      </div>
    </section>
  );
}

/** The home page: the banner, then the sections in the owner's order without the hidden ones (editor → Sections). Each is wrapped
 *  in data-wsec (its key) so the on-page bar moves and hides it. */
function Home({ s, parts }: { s: S; parts: ShowroomParts }) {
  const hide = new Set(parts.hide ?? []);
  // The opening hours are drawn once: in Timings when it has no batch timings to show, else in Visit.
  const hoursInTimings = !hide.has("campus-timings") && s.times.length < 2 && (s.c.visit?.hours ?? []).length > 0;
  const draw: Partial<Record<ShowroomSection, ReactNode>> = {
    "campus-start": <Start s={s} />, "campus-courses": <Courses s={s} look={partAttr("campus", parts, "campus-courses")} />, "campus-timings": <Timings s={s} hours={hoursInTimings} />, "campus-join": <Join s={s} />,
    "campus-place": <Place s={s} />, about: <Word s={s} />, "campus-results": <Results s={s} />, reviews: <Reviews s={s} />, visit: <Visit s={s} hours={!hoursInTimings} />,
    faq: <Faq s={s} />, talk: <Talk s={s} />,
  };
  return (<><WholeHero c={s.c} x={s.x} photo={s.hero} draw={(c, hero) => <Hero s={{ ...s, c, hero }} look={partAttr("campus", parts, "hero")} />} /><HomeParts list={CAMPUS_SECTIONS} parts={parts} draw={draw} inner="cp-inner" /></>);
}

export function CampusSite(props: Props) {
  const s = useCampus(props);
  const { route, fallback } = props;
  const parts = props.parts ?? {};
  const body: ReactNode = route.kind === "home" ? <Home s={s} parts={parts} /> : fallback;
  return (
    <div className="cp">
      <Header s={s} logo={props.logo} lang={props.lang} />
      <main id="adv-main" tabIndex={-1} key={route.kind === "item" ? route.item.slug : route.kind === "page" ? route.entry.slug : "home"} className={route.kind === "home" ? "" : "cp-inner"}>{body}<HomeDrafts /></main>
      <Footer s={s} />
      <span className="cp-float-at"><Book s={s} label={s.x.ui(...s.w.short)} cls="cp-float" track="cp-float" /></span>
    </div>
  );
}

export const CAMPUS_CSS = `
.cp{--bg:#f3f4fb;--paper:#fff;--ind:#23268f;--ind-2:#2f34b8;--deep:#12145a;--ink:#0e1033;--mu:#555a7c;--ln:#dcdff0;--sun:#ffc83d;--sun-ink:#1a1400;--r:16px;background:var(--bg);color:var(--ink);font-family:var(--font-text);font-size:16px;line-height:1.55;overflow-x:clip}
:where(.cp) a{color:inherit;text-decoration:none}
.cp button{font:inherit;cursor:pointer;color:inherit}
.cp button.cp-btn-ink{color:#fff}.cp button.cp-btn-sun{color:var(--sun-ink)}
.cp-wrap{max-width:1180px;margin:0 auto;padding:0 20px}
.cp-narrow{max-width:840px}
.cp-hd{position:sticky;top:0;z-index:40;background:var(--deep);color:#fff;border-bottom:1px solid rgba(255,255,255,.08)}
.cp-hd-bar{display:flex;align-items:center;gap:16px;height:64px}
.cp-logo{display:flex;align-items:center;min-width:0;max-width:52%;font-family:var(--font-display);font-size:20px;font-weight:800;color:#fff}
.cp-logo img{max-height:44px;width:auto;background:#fff;border-radius:calc(8px*var(--rk,1));padding:2px}
.cp-nav{display:none;gap:24px;margin-left:auto;font-weight:600;font-size:15px}
.cp-nav a{padding:10px 0;border-bottom:3px solid transparent;opacity:.88}
.cp-nav a[data-on]{border-color:var(--sun);opacity:1}
.cp-hd-r{display:flex;align-items:center;gap:8px;margin-left:auto}
.cp-round{width:44px;height:44px;border-radius:calc(12px*var(--rk,1));display:grid;place-items:center;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.06);flex:none}
.cp-menu{border-top:1px solid rgba(255,255,255,.12);padding:8px 20px 16px;display:grid;gap:2px;background:var(--deep)}
.cp-menu a{padding:12px 4px;font-weight:600;border-bottom:1px solid rgba(255,255,255,.1)}
.cp-menu-lang{padding-top:12px;color:#171a21}
@media(min-width:900px){.cp-nav{display:flex}.cp-hd-r{margin-left:16px}}
.cp-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:50px;padding:0 22px;border-radius:calc(12px*var(--rk,1));border:0;font-weight:800;font-size:16px;white-space:nowrap;transition:transform .15s,box-shadow .15s;font-family:inherit}
.cp-btn:active{transform:translateY(1px)}
.cp-btn-sm{min-height:44px;padding:0 16px;font-size:15px}
.cp-btn-sun{background:var(--sun);color:var(--sun-ink);box-shadow:0 4px 0 #d9a21a}
.cp-btn-ink{background:var(--ind);color:#fff;box-shadow:0 4px 0 var(--deep)}
.cp-btn-glass{background:rgba(255,255,255,.1);color:#fff;border:1.5px solid rgba(255,255,255,.45)}
.cp-btn-line{background:transparent;border:2px solid currentColor}
.cp-hero{background:var(--ind);color:#fff;position:relative;overflow:hidden;background-image:radial-gradient(circle at 1px 1px,rgba(255,255,255,.1) 1px,transparent 0);background-size:22px 22px}
.cp-hero::before{content:"";position:absolute;right:-120px;top:-120px;width:380px;height:380px;border-radius:50%;background:var(--ind-2);opacity:.7}
.cp-hero-in{position:relative;display:grid;gap:32px;padding-top:44px;padding-bottom:48px}
@media(min-width:900px){.cp-hero[data-pic] .cp-hero-in{grid-template-columns:1.15fr .85fr;align-items:center;gap:56px;padding-top:72px;padding-bottom:80px}}
.cp-hero:not([data-pic]) .cp-hero-in{padding-top:64px;padding-bottom:72px;max-width:900px}
.cp-kicker{display:inline-flex;align-items:center;gap:8px;margin:0 0 16px;padding:6px 14px 6px 10px;border-radius:999px;background:rgba(255,255,255,.12);font-size:15px;font-weight:700;letter-spacing:.04em;text-transform:uppercase}
.cp-kicker:lang(hi){letter-spacing:0;text-transform:none}
.cp-kicker i{width:10px;height:10px;border-radius:3px;background:var(--sun);transform:rotate(45deg)}
.cp-h1{font-family:var(--font-display);font-weight:800;font-size:clamp(38px,8.4vw,72px);line-height:1.02;letter-spacing:-.02em;margin:0;max-width:15ch}
.cp-h1:lang(hi){line-height:1.2;letter-spacing:0}
.cp-bar{display:block;width:84px;height:8px;border-radius:calc(8px*var(--rk,1));background:var(--sun);margin:20px 0 0}
.cp-lede{font-size:clamp(17px,2.2vw,20px);margin:18px 0 0;max-width:42ch;opacity:.92}
.cp-hero-btns{display:flex;flex-wrap:wrap;gap:12px;margin-top:28px}
.cp-facts{display:flex;flex-wrap:wrap;gap:12px;margin:28px 0 0}
.cp-facts div{padding:10px 16px;border-radius:calc(12px*var(--rk,1));background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.16);min-width:0}
.cp-facts dt{font-family:var(--font-display);font-weight:800;font-size:22px;line-height:1.15;color:var(--sun)}
.cp-facts dd{margin:0;font-size:15px;opacity:.85}
.cp-hero-pic{position:relative;aspect-ratio:4/3;border-radius:calc(24px*var(--rk,1));overflow:visible}
.cp-hero-pic::before{content:"";position:absolute;inset:14px -10px -14px 10px;border-radius:calc(24px*var(--rk,1));background:var(--sun)}
.cp-hero-pic>*{position:relative;border-radius:calc(24px*var(--rk,1));overflow:hidden;width:100%;height:100%;display:block}
.cp-hero-pic img{width:100%;height:100%;object-fit:cover;border-radius:calc(24px*var(--rk,1))}
@media(min-width:900px){.cp-hero-pic{aspect-ratio:4/5;max-height:600px}}
.cp-start{padding:28px 0 8px}
.cp-start-card{background:var(--paper);border:1px solid var(--ln);border-radius:calc(20px*var(--rk,1));padding:22px 18px;box-shadow:0 16px 40px -28px var(--deep-45,rgba(18,20,90,.45))}
@media(min-width:900px){.cp-start-card{padding:26px 28px}}
.cp-start-h{font-family:var(--font-display);font-weight:800;font-size:22px;margin:0 0 14px}
.cp-start-row{display:grid;gap:10px;grid-template-columns:1fr 1fr}
.cp-start-main{display:contents}
.cp-start-row .cp-tile-sun{grid-column:1/-1}
.cp-start-row[data-n="4"]{grid-template-columns:repeat(3,1fr)}
.cp-start-row[data-n="4"] .cp-tile{flex-direction:column;gap:4px;padding:10px 6px;font-size:15px;line-height:1.2}
.cp-start-row[data-n="4"] .cp-tile-sun{flex-direction:row;font-size:16px}
@media(min-width:760px){.cp-start-row{grid-template-columns:repeat(4,1fr)}.cp-start-row[data-n="3"]{grid-template-columns:2fr 1fr 1fr}.cp-start-row[data-n="2"]{grid-template-columns:2fr 1fr}.cp-start-row .cp-tile-sun{grid-column:auto}.cp-start-row[data-n="4"] .cp-tile-sun{grid-column:auto}}
.cp-tile{display:flex;align-items:center;justify-content:center;gap:10px;min-height:56px;padding:0 14px;border-radius:calc(14px*var(--rk,1));background:var(--bg);border:1.5px solid var(--ln);font-weight:800;font-size:16px;text-align:center;font-family:inherit;color:var(--ink)}
.cp-tile svg{color:var(--ind);flex:none}
.cp-tile-sun{background:var(--sun);border-color:var(--sun);color:var(--sun-ink)}
.cp-tile-sun svg{color:var(--sun-ink)}
.cp-chips{list-style:none;display:flex;flex-wrap:wrap;gap:8px;margin:16px 0 0;padding:0}
.cp-chips li{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:999px;background:var(--ind-t,#eceefe);color:var(--ind);font-weight:600;font-size:15px}
.cp-sec{padding:60px 0}
.cp-head{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-bottom:26px}
.cp-head .cp-h2{margin:0}
.cp-h2{font-family:var(--font-display);font-weight:800;font-size:clamp(28px,4.6vw,44px);line-height:1.08;letter-spacing:-.015em;margin:0 0 26px}
.cp-h2:lang(hi){letter-spacing:0;line-height:1.25}
.cp-link{display:inline-flex;align-items:center;gap:6px;min-height:44px;font-weight:800;color:var(--ind);border-bottom:2px solid var(--sun)}
.cp-head-line{margin:-14px 0 26px;max-width:60ch;font-size:17px;color:var(--mu)}
.cp-visit .cp-head-line{margin:-6px 0 14px}
.cp-eyebrow{display:inline-block;margin:0 0 10px;padding:4px 12px;border-radius:999px;background:var(--sun);color:var(--sun-ink);font-weight:800;font-size:15px}
.cp-courses{display:grid;gap:18px}
@media(min-width:700px){.cp-courses{grid-template-columns:1fr 1fr}}
@media(min-width:1040px){.cp-courses[data-n="3"]{grid-template-columns:repeat(3,1fr)}}
.cp-course{display:flex;flex-direction:column;background:var(--paper);border:1px solid var(--ln);border-radius:calc(20px*var(--rk,1));overflow:hidden;border-top:6px solid var(--ind)}
.cp-course-pic{display:block;aspect-ratio:16/10;overflow:hidden;background:var(--ind-t2,#e4e6f6)}
.cp-course-pic img{width:100%;height:100%;object-fit:cover;transition:transform .4s}
.cp-course-pic:hover img{transform:scale(1.03)}
.cp-course-body{display:flex;flex-direction:column;gap:10px;padding:20px;flex:1}
.cp-badge{align-self:flex-start;padding:4px 12px;border-radius:calc(8px*var(--rk,1));background:var(--sun);color:var(--sun-ink);font-weight:800;font-size:14px}
.cp-course h3{font-family:var(--font-display);font-weight:800;font-size:22px;line-height:1.2;margin:0}
.cp-course-line{margin:0;color:var(--mu)}
.cp-fee{display:flex;align-items:baseline;flex-wrap:wrap;gap:4px 10px;margin:4px 0 0;padding:12px 14px;border-radius:calc(12px*var(--rk,1));background:var(--ind-t,#eef0fc)}
.cp-fee span{font-size:15px;font-weight:700;color:var(--mu)}
.cp-fee b{font-family:var(--font-display);font-weight:800;font-size:26px;color:var(--ind);line-height:1.1}
.cp-fee b small{font-family:var(--font-text);font-size:15px;font-weight:700;color:var(--mu)}
.cp-fee-v{display:inline-flex;align-items:baseline;flex-wrap:wrap;gap:4px 10px}
.cp-fee s{color:var(--mu);font-size:15px}
.cp-specs{margin:0;display:grid;gap:6px}
.cp-specs div{display:grid;grid-template-columns:auto 1fr;gap:4px 10px;font-size:15px}
.cp-specs dt{display:inline-flex;align-items:center;gap:5px;font-weight:700;color:var(--mu)}
.cp-specs dt svg{color:var(--ind)}
.cp-specs dd{margin:0;font-weight:600}
.cp-feats{list-style:none;margin:0;padding:0;display:grid;gap:6px;font-size:15px}
.cp-feats li{display:flex;gap:8px;align-items:flex-start}
.cp-feats svg{flex:none;margin-top:4px;color:#1d9a55}
.cp-course-btns{display:flex;gap:10px;margin-top:auto;padding-top:8px;align-items:center}
.cp-course-btns .cp-btn{flex:1}
.cp-round-wa{border-color:var(--ln);background:#e8f8ee;color:#128c4a;width:48px;height:48px}
.cp-times-sec{background:var(--deep);color:#fff}
.cp-times{list-style:none;margin:0;padding:0;display:grid;gap:10px}
.cp-times li{display:flex;justify-content:space-between;align-items:center;gap:8px 16px;flex-wrap:wrap;padding:16px 18px;border-radius:calc(14px*var(--rk,1));background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12)}
.cp-times-name{font-weight:800;font-size:17px;min-width:0;overflow-wrap:anywhere}
.cp-times-at{display:inline-flex;align-items:center;gap:8px;padding:6px 12px;border-radius:calc(10px*var(--rk,1));background:var(--sun);color:var(--sun-ink);font-weight:800;font-size:15px}
.cp-join{background:var(--paper);border-block:1px solid var(--ln)}
.cp-steps{list-style:none;margin:0;padding:0;display:grid;gap:14px;counter-reset:s}
@media(min-width:800px){.cp-steps[data-n="2"]{grid-template-columns:repeat(2,1fr)}.cp-steps[data-n="3"]{grid-template-columns:repeat(3,1fr)}.cp-steps[data-n="4"]{grid-template-columns:repeat(4,1fr)}}
.cp-steps li{position:relative;padding:22px 20px 20px;border-radius:calc(18px*var(--rk,1));background:var(--bg);border:1px solid var(--ln)}
.cp-step-no{display:grid;place-items:center;width:46px;height:46px;border-radius:calc(14px*var(--rk,1));background:var(--ind);color:var(--sun);font-family:var(--font-display);font-weight:800;font-size:22px;margin-bottom:12px}
.cp-steps h3{margin:0;font-family:var(--font-display);font-weight:800;font-size:20px;line-height:1.25}
.cp-steps p{margin:6px 0 0;color:var(--mu)}
.cp-join-btn{margin-top:24px;display:flex}
.cp-place{display:grid;gap:12px;grid-template-columns:1fr 1fr}
.cp-place-pic{margin:0;min-width:0}
.cp-place-pic button{display:block;width:100%;padding:0;border:0;border-radius:calc(16px*var(--rk,1));overflow:hidden;aspect-ratio:1;background:var(--ind-t2,#e4e6f6)}
.cp-place-pic:first-child{grid-column:1/-1}
.cp-place-pic:first-child button{aspect-ratio:16/9}
.cp-place-pic img{width:100%;height:100%;object-fit:cover}
.cp-place-pic figcaption{margin-top:8px;font-weight:700;font-size:15px}
@media(max-width:899px){.cp-place[data-n="4"] .cp-place-pic:first-child{grid-column:auto}.cp-place[data-n="4"] .cp-place-pic:first-child button{aspect-ratio:1}}
@media(min-width:900px){.cp-place[data-n="3"],.cp-place[data-n="4"]{grid-template-columns:2fr 1fr}.cp-place[data-n="5"]{grid-template-columns:2fr 1fr 1fr}.cp-place .cp-place-pic:first-child{grid-column:auto;grid-row:span 2;display:flex;flex-direction:column}.cp-place[data-n="4"] .cp-place-pic:first-child{grid-row:span 3}.cp-place .cp-place-pic:first-child button{aspect-ratio:auto;flex:1;min-height:320px}}
.cp-word{background:var(--ind);color:#fff}
.cp-word-in{display:grid;gap:28px;align-items:center}
@media(min-width:900px){.cp-word-in[data-pic]{grid-template-columns:4fr 7fr;gap:56px}}
.cp-word-pic{position:relative;border-radius:calc(24px*var(--rk,1));overflow:hidden;aspect-ratio:4/5;max-height:520px;border:6px solid var(--sun)}
.cp-word-pic img{width:100%;height:100%;object-fit:cover}
.cp-word .cp-h2{color:#fff}
.cp-word-p{margin:0 0 14px;font-size:18px;max-width:60ch;opacity:.94}
.cp-results{list-style:none;margin:0;padding:0;display:grid;gap:12px}
@media(min-width:760px){.cp-results[data-n="2"],.cp-results[data-n="4"]{grid-template-columns:1fr 1fr}.cp-results[data-n="3"]{grid-template-columns:repeat(3,1fr)}}
.cp-results li{display:flex;gap:12px;align-items:flex-start;padding:20px;border-radius:calc(16px*var(--rk,1));background:var(--sun);color:var(--sun-ink);font-weight:800;font-size:18px;line-height:1.35}
.cp-results svg{flex:none;margin-top:2px}
.cp-revs{display:grid;gap:16px}
@media(min-width:900px){.cp-revs{grid-template-columns:repeat(3,1fr)}}
.cp-rev{margin:0;padding:24px;border-radius:calc(18px*var(--rk,1));background:var(--paper);border:1px solid var(--ln);border-left:6px solid var(--sun)}
.cp-rev blockquote{margin:0;font-size:17px}
.cp-rev figcaption{margin-top:14px;font-weight:800;color:var(--ind);font-size:15px}
.cp-visit{display:grid;gap:24px;padding:28px 22px;border-radius:calc(22px*var(--rk,1));background:var(--paper);border:2px solid var(--ind)}
@media(min-width:900px){.cp-visit[data-hours]{grid-template-columns:1.2fr 1fr;padding:40px 44px}.cp-visit{padding:40px 44px}}
.cp-visit .cp-h2{margin-bottom:14px}
/* the space under a heading (the shared reset is stronger than one class) */
.site .cp .cp-h2{margin-bottom:26px}.site .cp .cp-head .cp-h2{margin-bottom:0}.site .cp .cp-visit .cp-h2{margin-bottom:14px}
.cp-visit-line{display:flex;gap:10px;align-items:flex-start;margin:0;font-size:17px;font-weight:600}
.cp-visit-line svg{flex:none;margin-top:3px;color:var(--ind)}
.cp-visit-btns{display:flex;flex-wrap:wrap;gap:12px;margin-top:20px}
.cp-visit-btns .cp-btn-line{color:var(--ind)}
.cp-hours{margin:0;display:grid;align-self:start}
.cp-hours div{display:flex;justify-content:space-between;gap:16px;padding:11px 0;border-bottom:1px solid var(--ln)}
.cp-hours dt{font-weight:700}
.cp-hours dd{margin:0;color:var(--mu);text-align:right}
.cp-faq{display:grid;gap:10px}
.cp-faq details{border-radius:calc(14px*var(--rk,1));background:var(--paper);border:1px solid var(--ln);padding:0 18px}
.cp-faq summary{cursor:pointer;list-style:none;padding:16px 36px 16px 0;font-weight:800;font-size:17px;position:relative;min-height:44px}
.cp-faq summary::-webkit-details-marker{display:none}
.cp-faq summary::after{content:"+";position:absolute;right:0;top:12px;width:28px;height:28px;border-radius:calc(8px*var(--rk,1));display:grid;place-items:center;background:var(--ind);color:#fff;font-size:20px;line-height:1}
.cp-faq details[open] summary::after{content:"–";background:var(--sun);color:var(--sun-ink)}
.cp-faq p{margin:0 0 18px;color:var(--mu)}
.cp-talk{background:var(--sun);color:var(--sun-ink);border-radius:calc(26px*var(--rk,1));padding:44px 24px;text-align:center;position:relative;overflow:hidden}
.cp-talk::before{content:"";position:absolute;left:-60px;bottom:-60px;width:200px;height:200px;border-radius:50%;border:28px solid rgba(255,255,255,.35)}
.cp-talk h2{position:relative;font-family:var(--font-display);font-weight:800;font-size:clamp(30px,5vw,50px);line-height:1.06;letter-spacing:-.015em;margin:0}
.cp-talk h2:lang(hi){line-height:1.25;letter-spacing:0}
.cp-talk p{position:relative;margin:12px auto 0;max-width:46ch;font-weight:600}
.cp-talk .cp-talk-k{margin:0 0 10px;font-size:15px;font-weight:800}
.cp-talk-btns{position:relative;display:flex;flex-wrap:wrap;gap:12px;justify-content:center;margin-top:24px}
.cp-talk .cp-btn-line{color:var(--sun-ink)}
.cp-ft{background:var(--ink);color:var(--ft-w,#e3e5f7);padding:36px 0 24px;margin-top:24px;border-top:8px solid var(--sun)}
@media(max-width:899px){.cp-ft{padding-bottom:84px}}
.cp-ft-in{display:grid;gap:24px}
@media(min-width:900px){.cp-ft-in{grid-template-columns:1fr 1fr}}
.cp-ft-name{font-family:var(--font-display);font-weight:800;font-size:26px;margin:0 0 8px;color:#fff}
.cp-ft-line{margin:4px 0;opacity:.85}
.cp-ft-tel{display:inline-flex;align-items:center;min-height:44px;font-weight:700;color:#fff}
.cp-ft-nav{display:flex;flex-wrap:wrap;gap:0 18px;align-content:flex-start}
.cp-ft-nav a{display:flex;align-items:center;min-height:44px;opacity:.9}
@media(max-width:599px){.cp-ft-nav{display:grid;grid-template-columns:1fr 1fr}}
.cp-ft-bottom{margin-top:28px;padding-top:18px;border-top:1px solid rgba(255,255,255,.14);font-size:14px;opacity:.75}
.cp-float-at{position:fixed;right:16px;bottom:16px;z-index:45}
.cp-float{display:inline-flex;align-items:center;gap:8px;min-height:52px;padding:0 20px 0 16px;border-radius:calc(14px*var(--rk,1));border:0;background:var(--sun);color:var(--sun-ink);font-weight:800;font-size:16px;font-family:inherit;box-shadow:0 4px 0 #d9a21a,0 12px 28px var(--deep-35,rgba(18,20,90,.35))}
/* Above the chat button (card-chat.tsx), which sits bottom right on a wide screen. */
@media(min-width:1100px){.site:has(> .shadow-float) .cp-float-at{bottom:84px}}
.cp-inner{padding:28px 0 40px}
/* The owner's looks (lib/design-parts.ts): the banner "cover" / "type", the courses "rows" / "rail". No attribute = the first look. */
.cp-hero[data-look=cover]{display:flex;align-items:flex-end;min-height:min(82vh,700px);background-image:none;background-color:var(--deep)}
.cp-hero[data-look=cover]::before{display:none}
.cp-hero[data-look=cover] .cp-hero-in{position:static;width:100%;grid-template-columns:minmax(0,1fr);padding-top:120px;padding-bottom:44px}
.cp-hero[data-look=cover] .cp-hero-txt{position:relative;z-index:2}
.cp-hero[data-look=cover] .cp-hero-pic{position:absolute;inset:0;aspect-ratio:auto;max-height:none;border-radius:0}
.cp-hero[data-look=cover] .cp-hero-pic::before{inset:0;z-index:1;border-radius:0;background:linear-gradient(180deg,var(--deep-28,rgba(18,20,90,.28)) 0%,var(--deep-90,rgba(18,20,90,.9)) 100%)}
.cp-hero[data-look=cover] .cp-hero-pic>*,.cp-hero[data-look=cover] .cp-hero-pic img{border-radius:0}
.cp-hero[data-look=type] .cp-hero-in{grid-template-columns:minmax(0,1fr);justify-items:center;gap:24px;padding-top:40px;padding-bottom:52px}
.cp-hero[data-look=type] .cp-hero-in,.cp-hero[data-flat=type] .cp-hero-in{text-align:center}
.cp-hero[data-look=type] .cp-hero-pic{order:-1;width:min(44vw,190px);aspect-ratio:1;max-height:none}
.cp-hero[data-look=type] .cp-hero-pic::before{inset:8px -8px -8px 8px;border-radius:999px}
.cp-hero[data-look=type] .cp-hero-pic>*,.cp-hero[data-look=type] .cp-hero-pic img{border-radius:999px}
.cp-hero[data-look=type] .cp-h1{font-size:clamp(40px,9vw,84px)}
.cp-hero[data-look=type] .cp-h1,.cp-hero[data-flat=type] .cp-h1{margin:0 auto}
.cp-hero[data-look=type] .cp-bar,.cp-hero[data-flat=type] .cp-bar{margin:20px auto 0}
.cp-hero[data-look=type] .cp-lede,.cp-hero[data-flat=type] .cp-lede{margin:18px auto 0}
.cp-hero[data-look=type] .cp-hero-btns,.cp-hero[data-look=type] .cp-facts,.cp-hero[data-flat=type] .cp-hero-btns,.cp-hero[data-flat=type] .cp-facts{justify-content:center}
.cp-courses-sec[data-look=rows] .cp-wrap{max-width:920px}
.cp-courses-sec[data-look=rows] .cp-courses{grid-template-columns:minmax(0,1fr);gap:14px}
.cp-courses-sec[data-look=rows] .cp-course{border-top:1px solid var(--ln);border-left:6px solid var(--ind)}
.cp-courses-sec[data-look=rows] .cp-course-pic{aspect-ratio:5/2}
@media(min-width:700px){.cp-courses-sec[data-look=rows] .cp-course{flex-direction:row}.cp-courses-sec[data-look=rows] .cp-course-pic{flex:0 0 240px;aspect-ratio:auto}.cp-courses-sec[data-look=rows] .cp-course-body{min-width:0}}
.cp-courses-sec[data-look=rail] .cp-courses{display:flex;gap:14px;overflow-x:auto;scroll-snap-type:x mandatory;margin:0 -20px;padding:4px 20px 14px;scrollbar-width:thin;-webkit-overflow-scrolling:touch}
.cp-courses-sec[data-look=rail] .cp-course{flex:0 0 min(82vw,340px);scroll-snap-align:start;scroll-margin-left:20px}
@media(max-width:520px){.cp-sec{padding:46px 0}.cp-hd-cta{display:none}.cp-hero-btns .cp-btn{flex:1 1 auto}.cp-talk-btns .cp-btn,.cp-visit-btns .cp-btn{flex:1 1 auto}}
@media (prefers-reduced-motion:reduce){.cp-course-pic img,.cp-btn{transition:none}}
`;
