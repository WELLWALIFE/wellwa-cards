"use client";
// Banners made for a KIND OF WORK (owner, 27 Dec 2026: "category change hoti hai to design bhi change hote hain, isliye category ke
// hisaab se design banaye"). The banners in heroes.tsx suit everybody; these each say one trade at a glance:
//   menu-board   a board with the names and prices hanging beside the words (food, salon, any rate list)
//   shelf        the products standing on a shelf under a centred line (shops)
//   call-curve   a big round plate of the site's colour with the phone number on it (home services, transport)
//   front-desk   the place on the left, today's timings / phone / address as a desk card (clinic, salon, office)
//   photo-columns five tall photographs edge to edge, the words on a plate across them (photographer, hotel, builder)
//   nameplate    a person standing on a band that carries the name (leader, doctor, lawyer, speaker)
//   front-page   a newspaper: the name as the title, the lead story, the smaller stories (leader, journalist, NGO, school)
//   blueprint    a drawing sheet: measured photo, numbered parts, a data table (factory, builder, electrician)
//   jharokha     a carved arch window with two small ones beside it (temple, jewellery, mehndi, heritage)
//   noticeboard  a school board: chalk words, a pinned print, paper notes (school, coaching, library)
//   device       a browser window and a phone (IT, computer, influencer)
//   seal         a product label: scalloped disc, words round the rim, a ribbon (dairy, farm, handmade, packed goods)
//   speed        slanted slices and a scoreboard (gym, sports, dance, motors)
//   postcards    a fan of prints with a postmark (travel, hotel, events)
//   shade-fan    a fan of strips like a shade card (cloth, paint, furniture, footwear)
//   ticket       a ticket with a torn stub (travel, courier, show, transport)
//   thali        a round plate with small bowls about it (food, dry fruit, grocery)
//   letterhead   a letter on a desk: name on top, a stamp, a clipped photo (CA, lawyer, doctor's pad, astrologer)
//   stage        a lit stage (singer, anchor, dance, event)
//   path         the steps as a road with stops (coaching, finance, courier, home service)
//   open-book    an open book (writer, school, guru, library)
// The same rules as heroes.tsx: every word and photo is the card's own (hero model + page content), nothing is invented, a part the
// card has nothing for is left out. Every word carries its slot (lib/site-slots.ts) so it is edited like in any other design; what
// the design itself writes is marked data-ui. Only the CSS of the banner in use goes into the page (tradeHeroCss).
import type { CSSProperties, ReactNode } from "react";
import { Icon, type IconName } from "@/components/site-icons";
import { ArtField, MaskPhoto, SplitHeadline } from "@/components/site-adv/motion";
import type { AdvCtx, SiteContent, VariantProps } from "@/components/site-adv/shared";
import type { Offering } from "@/components/site-adv/content";
import { prettyPhone } from "@/components/site-adv/close";
import { Cta, Figures, Head, HeroPhoto, HeroPic, Kick, Live, Sub, Trust, extraPhotos, initialOf, isPhoto, lenTier, picSlot, useHeroId, useRestSlide } from "@/components/site-adv/heroes";

type P = VariantProps;
const at = (ms: number, more: Record<string, string | number> = {}) => ({ "--mo-delay": `${ms}ms`, ...more }) as CSSProperties;
const items = (c: SiteContent, n: number): Offering[] => (c.offerings?.items ?? []).slice(0, n);
const shots = (c: SiteContent, n: number): Offering[] => (c.offerings?.items ?? []).filter((o) => isPhoto(o.images[0] ?? "")).slice(0, n);
const coverSlot = (c: SiteContent) => (c.hm.photo ? "hero.photo" : undefined);

/** The banner photo; a card without one gets the palette's own drawing. */
function Cover({ c, spec, crop = "cover" }: { c: SiteContent; spec: P["spec"]; crop?: "cover" | "split" }) {
  return c.hm.photo ? <HeroPhoto photo={c.hm.photo} crop={crop} priority /> : <ArtField seed={spec.seed} letter={initialOf(c.hm.name)} />;
}
/** The words every banner has: small line, big line, one sentence, the two buttons, open now / rating. */
function Words({ c, x, cls = "", title, meta = true, children }: { c: SiteContent; x: AdvCtx; cls?: string; title: string; meta?: boolean; children?: ReactNode }) {
  return (
    <div className={`hz-words hero-stagger ${cls}`}>
      <Kick c={c} x={x} />
      <Head c={c} x={x} cls={title} />
      <Sub c={c} x={x} />
      {children}
      <Cta c={c} x={x} />
      {meta && <div className="hz-meta"><Live c={c} x={x} /><Trust c={c} x={x} /></div>}
    </div>
  );
}
/** A product or service named in a banner opens its own page. */
function Item({ o, x, className = "", children }: { o: Offering; x: AdvCtx; className?: string; children: ReactNode }) {
  if (!o.slug) return <span className={className}>{children}</span>;
  return <a href={x.hrefFor(o.slug)} className={className} onClick={(e) => { x.track("hero-item"); if (x.goto) { e.preventDefault(); x.goto(o.slug!); } }}>{children}</a>;
}
const Name = ({ o, x }: { o: Offering; x: AdvCtx }) => <b lang={x.lang} data-slot={`item.${o.no}.name`}>{x.t(o.name)}</b>;
const Price = ({ o }: { o: Offering }) => (o.price ? <em data-slot={`item.${o.no}.price`}>{o.price}</em> : null);
/** Small prints for the places a banner has besides its cover: the products' photos first when `goods`, else the page's own photos. */
type Print = { src: string; slot: string; o?: Offering };
function prints(c: SiteContent, n: number, goods = false): Print[] {
  const own: Print[] = extraPhotos(c, 4).map((src) => ({ src, slot: picSlot(c, src) }));
  const sold: Print[] = shots(c, 9).map((o) => ({ src: o.images[0], slot: `item.${o.no}.photo`, o }));
  const all = goods ? [...sold, ...own] : [...own, ...sold];
  return all.filter((p, i) => all.findIndex((q) => q.src === p.src) === i).slice(0, n);
}
const Tile = ({ p, sizes = "(min-width: 900px) 22vw, 45vw", x }: { p: Print; sizes?: string; x: AdvCtx }) => <HeroPic src={p.src} alt={p.o ? x.t(p.o.name) : ""} eager sizes={sizes} slot={p.slot} />;

/* ---------- menu-board ---------- */
export function HeroMenuBoard({ c, x, spec }: P) {
  const list = items(c, 6);
  return (
    <section id={useHeroId()} data-sec="hero" className="adv-hero hz hz-board" aria-label={c.hm.name}>
      <MaskPhoto className="hz-board-ph" reveal="left" slot={coverSlot(c)}><Cover c={c} spec={spec} /></MaskPhoto>
      <div className="adv-wrap adv-wide hz-board-in">
        <Words c={c} x={x} title="hz-board-t" />
        {list.length > 0 && (
          <aside className="hz-board-b hero-dark mo-up" style={at(350)}>
            <p className="hz-board-h" lang={x.lang} data-slot="services.title">{x.t(c.offerings!.title)}</p>
            <ul>{list.map((o) => <li key={o.no}><Item o={o} x={x}><Name o={o} x={x} /><i aria-hidden="true" />{o.price ? <Price o={o} /> : <Icon name="arrow-right" size={14} />}</Item></li>)}</ul>
          </aside>
        )}
      </div>
    </section>
  );
}

/* ---------- shelf ---------- */
export function HeroShelf({ c, x, spec }: P) {
  const list = prints(c, 5, true);
  return (
    <section id={useHeroId()} data-sec="hero" className="adv-hero hz hz-shelf" aria-label={c.hm.name}>
      <i className="hz-shelf-sun" aria-hidden="true" />
      <div className="adv-wrap adv-wide">
        <Words c={c} x={x} title="hz-shelf-t" cls="is-mid" />
        <div className="hz-shelf-row" data-n={list.length}>
          {list.length ? list.map((p, i) => (
            <div key={p.src} className="hz-shelf-i mo-up" style={at(300 + i * 90)}>
              {p.o ? <Item o={p.o} x={x}><span className="hz-shelf-ph"><Tile p={p} x={x} /></span><span className="hz-shelf-tag"><Name o={p.o} x={x} /><Price o={p.o} /></span></Item> : <span className="hz-shelf-ph"><Tile p={p} x={x} /></span>}
            </div>
          )) : <div className="hz-shelf-i"><span className="hz-shelf-ph" data-slot={coverSlot(c)}><Cover c={c} spec={spec} /></span></div>}
        </div>
      </div>
      <i className="hz-shelf-plank" aria-hidden="true" />
    </section>
  );
}

/* ---------- call-curve ---------- */
export function HeroCallCurve({ c, x, spec }: P) {
  const list = items(c, 4);
  const no = x.phone?.value?.trim();
  return (
    <section id={useHeroId()} data-sec="hero" className="adv-hero hz hz-call" aria-label={c.hm.name}>
      <div className="hz-call-top">
        <MaskPhoto className="hz-call-ph" reveal="none" slot={coverSlot(c)}><Cover c={c} spec={spec} /></MaskPhoto>
        <div className="adv-wrap adv-wide">
          <div className="hz-call-plate hz-on">
            <Words c={c} x={x} title="hz-call-t" meta={false}>
              {no && <a className="hz-call-no" href={`tel:${no.replace(/[^\d+]/g, "")}`} data-slot="contact.phone" onClick={() => x.track("hero-number")}><Icon name="phone" size={22} /><span>{prettyPhone(no)}</span></a>}
            </Words>
          </div>
        </div>
      </div>
      {list.length >= 2 && (
        <div className="adv-wrap adv-wide"><ul className="hz-call-list mo-up" style={at(420)}>
          {list.map((o, i) => <li key={o.no}><Item o={o} x={x}><span aria-hidden="true">{i + 1}</span><Name o={o} x={x} /><Icon name="arrow-right" size={16} /></Item></li>)}
        </ul></div>
      )}
    </section>
  );
}

/* ---------- front-desk ---------- */
function deskRows(c: SiteContent, x: AdvCtx): { icon: IconName; label: string; body: ReactNode }[] {
  const out: { icon: IconName; label: string; body: ReactNode }[] = [];
  const hrs = (c.visit?.hours ?? []).slice(0, 2);
  if (hrs.length) out.push({ icon: "clock", label: x.ui("Timings", "समय"), body: <span data-slot="visit.hours">{hrs.map((h, i) => <span key={i} lang={x.lang}>{x.t(h.day)} · {x.t(h.time)}</span>)}</span> });
  const no = x.phone?.value?.trim();
  if (no) out.push({ icon: "phone", label: x.ui("Phone", "फ़ोन"), body: <a href={`tel:${no.replace(/[^\d+]/g, "")}`} data-slot="contact.phone" onClick={() => x.track("hero-number")}>{prettyPhone(no)}</a> });
  if (c.visit?.address) out.push({ icon: "pin", label: x.ui("Address", "पता"), body: <span lang={x.lang} data-slot="visit.address">{x.t(c.visit.address)}</span> });
  if (out.length < 3) for (const [i, h] of c.highlights.slice(0, 3 - out.length).entries()) out.push({ icon: "check", label: "", body: <span lang={x.lang} data-slot={`about.${i + 1}.point`}>{x.t(h)}</span> });
  return out;
}
export function HeroFrontDesk({ c, x, spec }: P) {
  const rows = deskRows(c, x);
  return (
    <section id={useHeroId()} data-sec="hero" className="adv-hero hz hz-desk" aria-label={c.hm.name}>
      <MaskPhoto className="hz-desk-ph" reveal="up" slot={coverSlot(c)}><Cover c={c} spec={spec} crop="split" /></MaskPhoto>
      <div className="hz-desk-w">
        <Words c={c} x={x} title="hz-desk-t" />
        {rows.length > 0 && <dl className="hz-desk-card mo-up" style={at(380)}>{rows.map((r, i) => <div key={i}><dt><Icon name={r.icon} size={18} />{r.label && <span data-ui="">{r.label}</span>}</dt><dd>{r.body}</dd></div>)}</dl>}
      </div>
    </section>
  );
}

/* ---------- photo-columns ---------- */
export function HeroPhotoColumns({ c, x, spec }: P) {
  const more = prints(c, 4);
  // Fewer photos than columns: the one photo is cut into five strips.
  const cut = more.length < 4;
  return (
    <section id={useHeroId()} data-sec="hero" className="adv-hero hz hz-cols" data-cut={cut ? "" : undefined} aria-label={c.hm.name}>
      <div className="hz-cols-row">
        {[0, 1, 2, 3, 4].map((i) => {
          const own = i === 2 || cut;
          const p = own ? null : more[i > 2 ? i - 1 : i];
          return <MaskPhoto key={i} className="hz-cols-c" reveal={i % 2 ? "left" : "up"} delay={i * 90} style={{ "--i": i } as CSSProperties} slot={own ? coverSlot(c) : undefined}>{p ? <Tile p={p} x={x} sizes="(min-width: 900px) 21vw, 34vw" /> : <Cover c={c} spec={spec} />}</MaskPhoto>;
        })}
      </div>
      <div className="adv-wrap"><Words c={c} x={x} title="hz-cols-t" cls="hz-cols-plate is-mid" /></div>
    </section>
  );
}

/* ---------- nameplate ---------- */
export function HeroNameplate({ c, x, spec }: P) {
  const rest = useRestSlide();
  const name = x.t(c.hm.name);
  return (
    <section id={useHeroId()} data-sec="hero" className="adv-hero hz hz-name" aria-label={c.hm.name}>
      <div className="adv-wrap adv-wide hz-name-g">
        <MaskPhoto className="hz-name-ph" reveal="up" slot={coverSlot(c)}><Cover c={c} spec={spec} crop="split" /></MaskPhoto>
        <div className="hz-name-top hero-stagger"><Kick c={c} x={x} /><Head c={c} x={x} as="p" cls="hz-name-say" /></div>
        <div className="hz-name-band hz-on"><SplitHeadline as={rest ? "p" : "h1"} text={name} accent="none" className="ah-title hz-name-n" lang={x.lang} len={lenTier(name)} slot="header.name" /></div>
        <div className="hz-name-foot hero-stagger"><Sub c={c} x={x} /><Cta c={c} x={x} /><div className="hz-meta"><Live c={c} x={x} /><Trust c={c} x={x} /></div><Figures c={c} x={x} max={3} className="hz-figs" /></div>
      </div>
    </section>
  );
}

/* ---------- front-page ---------- */
export function HeroFrontPage({ c, x, spec }: P) {
  const rest = useRestSlide();
  const name = x.t(c.hm.name);
  const side = items(c, 5);
  const [a, b] = [side.slice(0, 2), side.slice(2, 5)];
  return (
    <section id={useHeroId()} data-sec="hero" className="adv-hero hz hz-news" aria-label={c.hm.name}>
      <div className="adv-wrap adv-wide">
        <div className="hz-news-top"><Kick c={c} x={x} /><span className="hz-meta"><Live c={c} x={x} /><Trust c={c} x={x} /></span></div>
        <SplitHeadline as={rest ? "p" : "h1"} text={name} accent="none" className="ah-title hz-news-n" lang={x.lang} len={lenTier(name)} slot="header.name" />
        <div className="hz-news-g" data-side={a.length ? (b.length ? 2 : 1) : 0}>
          <div className="hz-news-lead">
            <MaskPhoto className="hz-news-ph" reveal="up" delay={200} slot={coverSlot(c)}><Cover c={c} spec={spec} /></MaskPhoto>
            <div className="hz-words hero-stagger"><Head c={c} x={x} as="p" cls="hz-news-t" /><Sub c={c} x={x} /><Cta c={c} x={x} /></div>
          </div>
          {a.length > 0 && <div className="hz-news-a">{a.map((o) => <Item key={o.no} o={o} x={x} className="hz-news-s">{isPhoto(o.images[0] ?? "") && <span className="hz-news-sp"><HeroPic src={o.images[0]} eager sizes="(min-width: 900px) 18vw, 45vw" slot={`item.${o.no}.photo`} /></span>}<Name o={o} x={x} />{o.desc && <span className="hz-news-d" lang={x.lang} data-slot={`item.${o.no}.line`}>{x.t(o.desc)}</span>}</Item>)}</div>}
          {b.length > 0 && <ol className="hz-news-b">{b.map((o) => <li key={o.no}><Item o={o} x={x}><Name o={o} x={x} />{o.desc && <span className="hz-news-d" lang={x.lang} data-slot={`item.${o.no}.line`}>{x.t(o.desc)}</span>}</Item></li>)}</ol>}
        </div>
      </div>
    </section>
  );
}

/* ---------- blueprint ---------- */
export function HeroBlueprint({ c, x, spec }: P) {
  const parts = items(c, 4);
  const facts = c.facts.slice(0, 4);
  return (
    <section id={useHeroId()} data-sec="hero" className="adv-hero hz hz-plan hero-dark" aria-label={c.hm.name}>
      <div className="adv-wrap adv-wide hz-plan-g">
        <Words c={c} x={x} title="hz-plan-t" />
        <div className="hz-plan-art">
          <span className="hz-plan-dim" aria-hidden="true"><i /></span>
          <MaskPhoto className="hz-plan-ph" reveal="left" delay={150} slot={coverSlot(c)}><Cover c={c} spec={spec} /></MaskPhoto>
          {parts.length >= 2 && parts.slice(0, 3).map((o, i) => <span key={o.no} className="hz-plan-dot" data-i={i} aria-hidden="true">{i + 1}</span>)}
          {parts.length >= 2 && <ol className="hz-plan-list">{parts.slice(0, 3).map((o, i) => <li key={o.no}><Item o={o} x={x}><span aria-hidden="true">{i + 1}</span><Name o={o} x={x} /></Item></li>)}</ol>}
        </div>
        {facts.length >= 2 && <ul className="hz-plan-tab">{facts.map((f, i) => <li key={i} data-slot={`trust.${i + 1}.item`}><span>{x.t(f.label)}</span><b>{x.t(f.value)}</b></li>)}</ul>}
      </div>
    </section>
  );
}

/* ---------- jharokha ---------- */
const ARCH = "M0 1V.46Q0 .37 .065 .345Q.05 .25 .145 .225Q.15 .13 .262 .122Q.32 .048 .425 .058Q.475 .045 .5 0Q.525 .045 .575 .058Q.68 .048 .738 .122Q.85 .13 .855 .225Q.95 .25 .935 .345Q1 .37 1 .46V1Z";
export function HeroJharokha({ c, x, spec }: P) {
  const [l, r] = prints(c, 2);
  return (
    <section id={useHeroId()} data-sec="hero" className="adv-hero hz hz-arch" aria-label={c.hm.name}>
      <svg width="0" height="0" aria-hidden="true" className="hz-defs"><defs><clipPath id="hz-arch" clipPathUnits="objectBoundingBox"><path d={ARCH} /></clipPath></defs></svg>
      <div className="adv-wrap hz-arch-g">
        {l && <span className="hz-arch-w is-s mo-up" style={at(360)}><span><Tile p={l} x={x} sizes="20vw" /></span></span>}
        <span className="hz-arch-w is-l"><span data-slot={coverSlot(c)}><Cover c={c} spec={spec} crop="split" /></span></span>
        {r && <span className="hz-arch-w is-s mo-up" style={at(460)}><span><Tile p={r} x={x} sizes="20vw" /></span></span>}
      </div>
      <div className="adv-wrap"><Words c={c} x={x} title="hz-arch-t" cls="is-mid" /></div>
      <i className="hz-arch-hem" aria-hidden="true" />
    </section>
  );
}

/* ---------- noticeboard ---------- */
export function HeroNoticeboard({ c, x, spec }: P) {
  const pin = prints(c, 1)[0];
  const notes: { body: ReactNode; key: string }[] = c.steps.length >= 2
    ? c.steps.slice(0, 3).map((s, i) => ({ key: `s${i}`, body: <><b lang={x.lang} data-slot={`step.${i + 1}.name`}>{x.t(s.name)}</b>{s.desc && <span lang={x.lang} data-slot={`step.${i + 1}.text`}>{x.t(s.desc)}</span>}</> }))
    : c.highlights.slice(0, 3).map((h, i) => ({ key: `h${i}`, body: <b lang={x.lang} data-slot={`about.${i + 1}.point`}>{x.t(h)}</b> }));
  return (
    <section id={useHeroId()} data-sec="hero" className="adv-hero hz hz-notice" aria-label={c.hm.name}>
      <div className="adv-wrap adv-wide"><div className="hz-notice-b hero-dark">
        <Words c={c} x={x} title="hz-notice-t" />
        <div className="hz-notice-pins">
          <figure className="hz-notice-p mo-up" style={at(250)}><span data-slot={coverSlot(c)}><Cover c={c} spec={spec} /></span></figure>
          {pin && <figure className="hz-notice-p is-2 mo-up" style={at(380)}><span><Tile p={pin} x={x} /></span></figure>}
        </div>
        {notes.length >= 2 && <ul className="hz-notice-n">{notes.map((n, i) => <li key={n.key} className="mo-up" style={at(420 + i * 100)}>{n.body}</li>)}</ul>}
      </div></div>
    </section>
  );
}

/* ---------- device ---------- */
export function HeroDevice({ c, x, spec }: P) {
  const second = prints(c, 1)[0];
  const chips = items(c, 3);
  return (
    <section id={useHeroId()} data-sec="hero" className="adv-hero hz hz-dev" aria-label={c.hm.name}>
      <div className="adv-wrap adv-wide">
        <Words c={c} x={x} title="hz-dev-t" cls="is-mid" />
        <div className="hz-dev-art mo-up" style={at(250)}>
          <div className="hz-dev-scr">
            <div className="hz-dev-win">
              <p className="hz-dev-bar" data-ui="" aria-hidden="true"><i /><i /><i /><span>{c.hm.name}</span></p>
              <div className="hz-dev-ph" data-slot={coverSlot(c)}><Cover c={c} spec={spec} /></div>
            </div>
            {second && <div className="hz-dev-tel"><span><Tile p={second} x={x} sizes="220px" /></span></div>}
          </div>
          {chips.length > 0 && <ul className="hz-dev-chips">{chips.map((o, i) => <li key={o.no} style={at(500 + i * 120)} className="mo-up"><Item o={o} x={x}><Icon name="check" size={16} /><Name o={o} x={x} /></Item></li>)}</ul>}
        </div>
      </div>
    </section>
  );
}

/* ---------- seal ---------- */
/** A disc with a scalloped edge, in 0..1 units. */
const SCALLOP = (() => {
  const n = 30, r = 0.468, R = 0.532, p = (a: number, k: number) => `${(0.5 + Math.cos(a) * k).toFixed(4)} ${(0.5 + Math.sin(a) * k).toFixed(4)}`;
  let d = `M${p(0, r)}`;
  for (let i = 0; i < n; i++) d += `Q${p(((i + 0.5) / n) * 2 * Math.PI, R)} ${p(((i + 1) / n) * 2 * Math.PI, r)}`;
  return `${d}Z`;
})();
export function HeroSeal({ c, x, spec }: P) {
  const rim = [x.t(c.hm.name), c.city && x.t(c.city)].filter(Boolean).join(" · ");
  const one = Array.from(rim).length > 30 ? x.t(c.hm.name) : rim;
  const text = `${one} · ${one} · `;
  return (
    <section id={useHeroId()} data-sec="hero" className="adv-hero hz hz-seal" aria-label={c.hm.name}>
      <svg width="0" height="0" aria-hidden="true" className="hz-defs"><defs><clipPath id="hz-scallop" clipPathUnits="objectBoundingBox"><path d={SCALLOP} /></clipPath></defs></svg>
      <div className="adv-wrap adv-wide hz-seal-g">
        <Words c={c} x={x} title="hz-seal-t" />
        <div className="hz-seal-art">
          <div className="hz-seal-disc">
            <svg viewBox="0 0 400 400" aria-hidden="true" className="hz-seal-rim"><defs><path id="hz-rim" d="M200 200m-158 0a158 158 0 1 1 316 0a158 158 0 1 1-316 0" /></defs><text fill="currentColor"><textPath href="#hz-rim" textLength="980" lengthAdjust="spacing">{text}</textPath></text></svg>
            <MaskPhoto className="hz-seal-ph" shape="circle" reveal="iris" delay={150} slot={coverSlot(c)}><Cover c={c} spec={spec} crop="split" /></MaskPhoto>
          </div>
          {c.trade && <p className="hz-seal-rib" lang={x.lang} data-ui="">{x.t(c.trade)}</p>}
        </div>
      </div>
    </section>
  );
}

/* ---------- speed ---------- */
export function HeroSpeed({ c, x, spec }: P) {
  const more = prints(c, 2);
  const facts = c.facts.slice(0, 4);
  return (
    <section id={useHeroId()} data-sec="hero" className="adv-hero hz hz-speed hero-dark" aria-label={c.hm.name}>
      <div className="hz-speed-art" data-n={1 + more.length}>
        <MaskPhoto className="hz-speed-s" reveal="up" slot={coverSlot(c)}><Cover c={c} spec={spec} /></MaskPhoto>
        {more.map((p, i) => <MaskPhoto key={p.src} className="hz-speed-s" reveal="up" delay={140 + i * 120}><Tile p={p} x={x} /></MaskPhoto>)}
      </div>
      <div className="adv-wrap adv-wide"><Words c={c} x={x} title="hz-speed-t" /></div>
      {facts.length >= 2 && <div className="hz-speed-foot"><div className="adv-wrap adv-wide"><Figures c={c} x={x} max={4} className="hz-speed-figs" /></div></div>}
    </section>
  );
}

/* ---------- postcards ---------- */
export function HeroPostcards({ c, x, spec }: P) {
  const more = prints(c, 3);
  return (
    <section id={useHeroId()} data-sec="hero" className="adv-hero hz hz-post" aria-label={c.hm.name}>
      <div className="adv-wrap adv-wide hz-post-g">
        <Words c={c} x={x} title="hz-post-t" />
        <div className="hz-post-fan" data-n={1 + more.length}>
          {more.map((p, i) => <figure key={p.src} className="hz-post-c mo-up" data-i={i + 1} style={at(420 - i * 90)}><span><Tile p={p} x={x} /></span>{p.o && <figcaption><Name o={p.o} x={x} /></figcaption>}</figure>)}
          <figure className="hz-post-c mo-up" data-i={0} style={at(120)}>
            <span data-slot={coverSlot(c)}><Cover c={c} spec={spec} /></span>
            {(c.city || c.trade) && <figcaption lang={x.lang} data-ui="">{x.t(c.city || c.trade)}</figcaption>}
            <svg viewBox="0 0 120 60" className="hz-post-mark" aria-hidden="true"><g fill="none" stroke="currentColor" strokeWidth="2"><circle cx="30" cy="30" r="26" /><circle cx="30" cy="30" r="18" /><path d="M62 14q8-7 16 0t16 0t16 0M62 26q8-7 16 0t16 0t16 0M62 38q8-7 16 0t16 0t16 0M62 50q8-7 16 0t16 0t16 0" /></g></svg>
          </figure>
        </div>
      </div>
    </section>
  );
}

/* ---------- shade-fan ---------- */
export function HeroShadeFan({ c, x, spec }: P) {
  const list = prints(c, 5, true);
  while (list.length && list.length < 5) list.push(list[list.length % Math.max(1, list.length)]);
  return (
    <section id={useHeroId()} data-sec="hero" className="adv-hero hz hz-fan" aria-label={c.hm.name}>
      <div className="adv-wrap adv-wide hz-fan-g">
        <Words c={c} x={x} title="hz-fan-t" />
        <div className="hz-fan-art">
          {(list.length ? list : [null]).map((p, i) => (
            <div key={i} className="hz-fan-s" style={{ "--i": i - (list.length ? 2 : 0) } as CSSProperties}>
              <span className="hz-fan-ph" data-slot={p ? undefined : coverSlot(c)}>{p ? <Tile p={p} x={x} sizes="220px" /> : <Cover c={c} spec={spec} />}</span>
              <span className="hz-fan-l">{p?.o ? <Name o={p.o} x={x} /> : <b data-ui="">{c.hm.name}</b>}<i aria-hidden="true" /></span>
            </div>
          ))}
          <i className="hz-fan-pin" aria-hidden="true" />
        </div>
      </div>
    </section>
  );
}

/* ---------- ticket ---------- */
export function HeroTicket({ c, x, spec }: P) {
  const no = x.phone?.value?.trim();
  const hrs = (c.visit?.hours ?? [])[0];
  const list = items(c, 2);
  return (
    <section id={useHeroId()} data-sec="hero" className="adv-hero hz hz-tick" aria-label={c.hm.name}>
      <div className="adv-wrap adv-wide"><div className="hz-tick-b mo-up" style={at(80)}>
        <MaskPhoto className="hz-tick-ph" reveal="none" slot={coverSlot(c)}><Cover c={c} spec={spec} crop="split" /></MaskPhoto>
        <Words c={c} x={x} title="hz-tick-t" />
        <aside className="hz-tick-s hz-on">
          <p className="hz-tick-n" data-slot="header.name" lang={x.lang}>{x.t(c.hm.name)}</p>
          <dl>
            {c.city && <div><dt data-ui="">{x.ui("From", "यहाँ से")}</dt><dd lang={x.lang} data-ui="">{x.t(c.city)}</dd></div>}
            {hrs ? <div><dt lang={x.lang}>{x.t(hrs.day)}</dt><dd lang={x.lang} data-slot="visit.hours">{x.t(hrs.time)}</dd></div>
              : list.length > 0 && <div><dt data-ui="">{x.ui("What we do", "हम क्या करते हैं")}</dt><dd>{list.map((o) => <span key={o.no} lang={x.lang} data-slot={`item.${o.no}.name`}>{x.t(o.name)}</span>)}</dd></div>}
            {no && <div><dt data-ui="">{x.ui("Call", "फ़ोन")}</dt><dd><a href={`tel:${no.replace(/[^\d+]/g, "")}`} data-slot="contact.phone" onClick={() => x.track("hero-number")}>{prettyPhone(no)}</a></dd></div>}
          </dl>
          <i className="hz-tick-bar" aria-hidden="true" />
        </aside>
      </div></div>
    </section>
  );
}

/* ---------- thali ---------- */
export function HeroThali({ c, x, spec }: P) {
  const bowls = prints(c, 6, true);
  return (
    <section id={useHeroId()} data-sec="hero" className="adv-hero hz hz-thali" aria-label={c.hm.name}>
      <div className="adv-wrap adv-wide hz-thali-g">
        <Words c={c} x={x} title="hz-thali-t" />
        <div className="hz-thali-art">
          <div className="hz-thali-p" data-n={bowls.length}>
            <MaskPhoto className="hz-thali-c" shape="circle" reveal="iris" delay={100} slot={coverSlot(c)}><Cover c={c} spec={spec} crop="split" /></MaskPhoto>
            {bowls.map((p, i) => <span key={p.src} className="hz-thali-b" style={{ "--a": `${(360 / bowls.length) * i - 90}deg` } as CSSProperties}><span>{p.o ? <Item o={p.o} x={x}><Tile p={p} x={x} sizes="180px" /></Item> : <Tile p={p} x={x} sizes="180px" />}</span></span>)}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------- letterhead ---------- */
export function HeroLetterhead({ c, x, spec }: P) {
  const rest = useRestSlide();
  const name = x.t(c.hm.name);
  const no = x.phone?.value?.trim();
  const facts = c.facts.slice(0, 3);
  const points = facts.length >= 2 ? [] : c.highlights.slice(0, 3);
  return (
    <section id={useHeroId()} data-sec="hero" className="adv-hero hz hz-letter" aria-label={c.hm.name}>
      <div className="adv-wrap adv-wide hz-letter-g">
        <div className="hz-letter-p">
          <header className="hz-letter-h">
            <div><SplitHeadline as={rest ? "p" : "h1"} text={name} accent="none" className="ah-title hz-letter-n" lang={x.lang} len={lenTier(name)} slot="header.name" /><Kick c={c} x={x} /></div>
            <p className="hz-letter-a">{no && <a href={`tel:${no.replace(/[^\d+]/g, "")}`} data-slot="contact.phone" onClick={() => x.track("hero-number")}>{prettyPhone(no)}</a>}{c.visit?.address && <span lang={x.lang} data-slot="visit.address">{x.t(c.visit.address)}</span>}</p>
          </header>
          <div className="hz-words hero-stagger"><Head c={c} x={x} as="p" cls="hz-letter-t" /><Sub c={c} x={x} />{points.length >= 2 && <ul className="hz-letter-l">{points.map((h, i) => <li key={i} lang={x.lang}><Icon name="check" size={16} /><span data-slot={`about.${i + 1}.point`}>{x.t(h)}</span></li>)}</ul>}<Cta c={c} x={x} /></div>
          <footer className="hz-letter-f"><span className="hz-meta"><Live c={c} x={x} /><Trust c={c} x={x} /></span>{facts.length >= 2 && <ul>{facts.map((f, i) => <li key={i} data-slot={`trust.${i + 1}.item`}><b>{x.t(f.value)}</b> {x.t(f.label)}</li>)}</ul>}</footer>
        </div>
        <figure className="hz-letter-ph"><svg viewBox="0 0 26 64" aria-hidden="true"><path d="M7 18v30a6 6 0 0 0 12 0V12a9 9 0 0 0-18 0v36" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg><span data-slot={coverSlot(c)}><Cover c={c} spec={spec} crop="split" /></span></figure>
      </div>
    </section>
  );
}

/* ---------- stage ---------- */
export function HeroStage({ c, x, spec }: P) {
  const more = prints(c, 2);
  return (
    <section id={useHeroId()} data-sec="hero" className="adv-hero hz hz-stage hero-dark" aria-label={c.hm.name}>
      <i className="hz-stage-l" aria-hidden="true" /><i className="hz-stage-l is-r" aria-hidden="true" />
      <div className="adv-wrap adv-wide">
        <div className="hz-stage-art">
          {more[0] && <span className="hz-stage-w mo-up" style={at(420)}><Tile p={more[0]} x={x} /></span>}
          <MaskPhoto className="hz-stage-ph" reveal="up" delay={120} slot={coverSlot(c)}><Cover c={c} spec={spec} crop="split" /></MaskPhoto>
          {more[1] && <span className="hz-stage-w mo-up" style={at(520)}><Tile p={more[1]} x={x} /></span>}
        </div>
        <Words c={c} x={x} title="hz-stage-t" cls="is-mid" />
      </div>
    </section>
  );
}

/* ---------- path ---------- */
export function HeroPath({ c, x, spec }: P) {
  const steps = c.steps.slice(0, 4);
  const stops = steps.length >= 2 ? steps.map((s, i) => ({ t: s.name, slot: `step.${i + 1}.name` })) : items(c, 4).map((o) => ({ t: o.name, slot: `item.${o.no}.name` }));
  return (
    <section id={useHeroId()} data-sec="hero" className="adv-hero hz hz-path" aria-label={c.hm.name}>
      <div className="adv-wrap adv-wide hz-path-g">
        <Words c={c} x={x} title="hz-path-t" />
        <MaskPhoto className="hz-path-ph" shape="circle" reveal="iris" delay={150} slot={coverSlot(c)}><Cover c={c} spec={spec} crop="split" /></MaskPhoto>
      </div>
      {stops.length >= 2 && (
        <div className="hz-path-road"><div className="adv-wrap adv-wide"><ol style={{ "--n": stops.length } as CSSProperties}>
          {stops.map((s, i) => <li key={i} className="mo-up" style={at(350 + i * 120)}><span aria-hidden="true">{i + 1}</span><b lang={x.lang} data-slot={s.slot}>{x.t(s.t)}</b></li>)}
        </ol></div></div>
      )}
    </section>
  );
}

/* ---------- open-book ---------- */
export function HeroOpenBook({ c, x, spec }: P) {
  return (
    <section id={useHeroId()} data-sec="hero" className="adv-hero hz hz-book" aria-label={c.hm.name}>
      <div className="adv-wrap adv-wide"><div className="hz-book-b mo-up" style={at(60)}>
        <Words c={c} x={x} title="hz-book-t" cls="hz-book-l" />
        <div className="hz-book-r"><MaskPhoto className="hz-book-ph" reveal="none" slot={coverSlot(c)}><Cover c={c} spec={spec} crop="split" /></MaskPhoto><p className="hz-book-c" lang={x.lang} data-slot="header.name">{x.t(c.hm.name)}</p></div>
      </div></div>
    </section>
  );
}

/* ================= CSS: one string per banner, only the one in use is written into the page ================= */

const BASE = `
.hz{position:relative;isolation:isolate}
.hz-defs{position:absolute}
.hz-words{display:flex;flex-direction:column;align-items:flex-start;gap:var(--s5);min-width:0}
.hz-words .hero-sub{max-width:42ch}
.hz-words.is-mid{align-items:center;text-align:center}
.hz-words.is-mid .ah-title,.hz-words.is-mid .hero-sub{margin-inline:auto}
.hz-words.is-mid .hero-ctas,.hz-words.is-mid .hz-meta{justify-content:center}
.hz-meta{display:flex;flex-wrap:wrap;align-items:center;gap:var(--s3) var(--s4)}
.hz-meta:empty{display:none}
.hz a:not([class*=btn]){color:inherit;text-decoration:none}
.hz em{font-style:normal}
.hz .ah-title{max-width:16ch}
.hz .hero-ph-wrap,.hz .mo-art{position:absolute;inset:0;width:100%;height:100%}
.hz figure{margin:0}.hz ul,.hz ol,.hz dl,.hz dd{margin:0;padding:0;list-style:none}
.hz-figs{display:flex;flex-wrap:wrap;gap:var(--s4) clamp(1.25rem,3vw,2.5rem);padding-top:var(--s4);border-top:1px solid var(--line);width:100%}
.hz-figs li>span:last-child{color:var(--muted)}
/* words on a field of the site's own colour */
.hz-on{--ink:var(--on-accent);--muted:color-mix(in srgb,var(--on-accent) 80%,transparent);--line:color-mix(in srgb,var(--on-accent) 28%,transparent);color:var(--on-accent)}
.site .hz-on .kicker,.site .hz-on .hero-sub{color:var(--on-accent);opacity:.9}
.site .hz-on .mo-acc{color:inherit}
.site .hz-on .hero-ctas .btn-primary.hero-cta{background:var(--on-accent);color:var(--accent);box-shadow:none}
.site .hz-on .btn-ghost{color:var(--on-accent);border-color:color-mix(in srgb,var(--on-accent) 45%,transparent);background:transparent}
`;
const CSS: Record<string, string> = {
  "menu-board": `
.hz .hz-board-ph{position:relative;aspect-ratio:16/10;border-radius:0}
.hz-board-in{display:grid;gap:clamp(1.75rem,4vw,3rem);padding-block:clamp(1.5rem,5vw,4rem) var(--section-pad)}
.hz-board-t{--ah-fs:clamp(2.4rem,6vw,5.4rem);line-height:.98}
.hz-board-b{position:relative;padding:clamp(1.25rem,2.4vw,2rem);border-radius:var(--r-card);border:6px solid color-mix(in oklab,var(--accent) 62%,#2a1a10);color:var(--hero-text);box-shadow:var(--e-3)}
.site .hz-board-b.hero-dark{background:color-mix(in oklab,var(--hero-ink) 90%,var(--accent) 10%)}
.hz-board-h{margin:0 0 .6em;padding-bottom:.55em;border-bottom:2px dashed var(--hero-line);text-align:center;font-family:var(--font-display);font-weight:var(--display-w);font-size:clamp(1.3rem,2vw,1.7rem)}
.hz-board-b li a,.hz-board-b li>span{display:flex;align-items:baseline;gap:.6em;min-height:44px;padding:.55em 0;font-size:1rem}
.hz-board-b li b{font-weight:500}
.hz-board-b li i{flex:1;min-width:1.2em;border-bottom:2px dotted var(--hero-line);transform:translateY(-.25em)}
.hz-board-b li em{font-weight:700;color:var(--hero-text);white-space:nowrap}
@media (min-width:900px){
.hz-board{min-height:min(86svh,740px);display:flex;align-items:center}
.hz .hz-board-ph{position:absolute;inset:0 0 0 56%;aspect-ratio:auto}
.hz-board-in{grid-template-columns:minmax(0,1fr) minmax(300px,360px);column-gap:clamp(2rem,4vw,4rem);padding-right:max(var(--gutter),14vw);align-items:center;position:relative;z-index:1}
.hz-board-b{align-self:center}
.hz-board-b::before,.hz-board-b::after{content:"";position:absolute;bottom:calc(100% + 6px);width:2px;height:60vh;background:color-mix(in oklab,var(--accent) 50%,var(--ink))}
.hz-board-b::before{left:18%}.hz-board-b::after{right:18%}
}`,
  shelf: `
.hz-shelf{overflow:clip;padding-top:clamp(1.75rem,3vw,2.75rem);background:var(--accent-soft)}
.hz-shelf-sun{position:absolute;z-index:-1;left:50%;top:8%;width:min(92vw,980px);aspect-ratio:1;border-radius:50%;transform:translateX(-50%);background:color-mix(in oklab,var(--paper) 72%,transparent)}
.hz-shelf-t{--ah-fs:clamp(2.4rem,5.2vw,4.8rem);line-height:.98}
.hz-shelf .hz-words{gap:var(--s4)}
.hz .hz-shelf-t{max-width:20ch}
.hz-shelf-row{display:flex;align-items:flex-end;gap:clamp(.75rem,1.8vw,1.75rem);margin-top:clamp(1.5rem,2.4vw,2.25rem);overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;margin-inline:calc(var(--gutter)*-1);padding-inline:var(--gutter)}
.hz-shelf-row::-webkit-scrollbar{display:none}
.hz-shelf-i{flex:0 0 42%;scroll-snap-align:center;min-width:0}
.hz-shelf-i>a,.hz-shelf-i>span{display:block}
.hz-shelf-ph{display:block;position:relative;aspect-ratio:3/4;border-radius:var(--r-tile) var(--r-tile) 0 0;overflow:hidden;background:var(--paper);box-shadow:0 18px 30px -18px rgb(0 0 0/.35)}
.hz-shelf .hz-words.is-mid .hero-sub{max-width:56ch}
.hz-shelf-tag{position:relative;z-index:2;display:flex;flex-direction:column;gap:.15em;margin:0 .4em;padding:.75em .9em .85em;background:var(--paper);color:var(--ink);border-radius:0 0 var(--r-ctl) var(--r-ctl);box-shadow:var(--e-2);font-size:.95rem;line-height:1.25;min-height:4.4em}
.hz-shelf-tag b{font-weight:600;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.hz-shelf-tag em{color:var(--accent);font-weight:700}
.hz-shelf-plank{position:absolute;z-index:-1;left:0;right:0;bottom:0;height:calc(4.4em + clamp(1.5rem,3vw,2.5rem));background:color-mix(in oklab,var(--accent) 82%,var(--ink));box-shadow:inset 0 10px 0 color-mix(in oklab,var(--accent) 60%,#fff 24%)}
.hz-shelf .adv-wrap{padding-bottom:clamp(1.5rem,3vw,2.5rem)}
@media (min-width:900px){.hz-shelf-row{overflow:visible;justify-content:center;margin-inline:0;padding-inline:0}.hz-shelf-i{flex:1 1 0;max-width:250px}.hz-shelf-ph{aspect-ratio:1/1.08}.hz-shelf-i:nth-child(even) .hz-shelf-ph{aspect-ratio:1/.94}.hz-shelf-i:nth-child(3) .hz-shelf-ph{aspect-ratio:1/1.22}}`,
  "call-curve": `
.hz-call{overflow:clip;background:var(--paper)}
.hz-call-top{position:relative;overflow:clip}
.hz .hz-call-ph{position:relative;aspect-ratio:4/3;border-radius:0}
.hz-call-plate{position:relative;z-index:1;margin:-3.25rem calc(var(--gutter)*-1) 0;padding:3.25rem var(--gutter) 2.5rem;background:var(--accent);border-radius:50% 50% 0 0/3.25rem 3.25rem 0 0}
.hz-call-t{--ah-fs:clamp(2.5rem,5.6vw,5rem);line-height:.98}
.hz-call-no{display:inline-flex;align-items:center;gap:.5em;font-family:var(--font-display);font-weight:var(--display-w);font-size:clamp(1.55rem,3vw,2.4rem);line-height:1.1;letter-spacing:-.01em;white-space:nowrap}
.hz-call-no svg{flex:none}
.hz-call-list{position:relative;z-index:2;display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:1px;margin-top:0;background:var(--line);border:1px solid var(--line);border-radius:var(--r-card);overflow:hidden;box-shadow:var(--e-2)}
.hz-call-list li{background:var(--paper)}
.hz-call-list li a,.hz-call-list li>span{display:flex;align-items:center;gap:.7em;min-height:64px;padding:.8em 1em;font-weight:600;line-height:1.25}
.hz-call-list li span[aria-hidden]{flex:none;display:grid;place-items:center;width:1.9em;height:1.9em;border-radius:50%;background:var(--accent-soft);color:var(--accent);font-size:.9em}
.hz-call-list svg{margin-left:auto;flex:none;color:var(--accent)}
@media (max-width:899px){.hz-call-list{margin-top:1.25rem}.hz-call-list svg{display:none}}
@media (min-width:900px){
.hz-call-top{min-height:min(80svh,690px);display:flex;align-items:center}
.hz .hz-call-ph{position:absolute;inset:0 0 0 38%;aspect-ratio:auto}
.hz-call-top>.adv-wrap{position:relative;z-index:1}
.hz-call-plate{margin:0;padding:3rem 0;width:47%;min-width:460px;background:none;border-radius:0}
.hz-call-plate::before{content:"";position:absolute;z-index:-1;right:-7%;top:50%;width:max(1080px,86vw);aspect-ratio:1;border-radius:50%;transform:translateY(-50%);background:var(--accent);box-shadow:0 0 0 12px color-mix(in srgb,var(--paper) 85%,transparent),0 0 0 26px color-mix(in srgb,var(--accent) 70%,transparent)}
.hz-call-list{margin-top:-2rem}
}`,
  "front-desk": `
.hz .hz-desk-ph{position:relative;aspect-ratio:4/3;border-radius:0}
.hz-desk-w{display:grid;gap:clamp(1.5rem,3vw,2.5rem);padding:clamp(1.75rem,4vw,4rem) var(--gutter) var(--section-pad)}
.hz-desk-t{--ah-fs:clamp(2.4rem,5vw,4.6rem);line-height:1}
.hz-desk-card{display:grid;border:1px solid var(--line);border-radius:var(--r-card);background:var(--paper-2);overflow:hidden}
.hz-desk-card>div{display:grid;grid-template-columns:minmax(7.5em,.42fr) 1fr;gap:.75em;align-items:baseline;padding:.95em 1.15em}
.hz-desk-card>div+div{border-top:1px solid var(--line)}
.hz-desk-card dt{display:inline-flex;align-items:center;gap:.55em;color:var(--muted);font-size:.92rem}
.hz-desk-card dt svg{color:var(--accent);flex:none}
.hz-desk-card dd{font-weight:600;line-height:1.35}
.hz-desk-card dd>span{display:grid}
.hz-desk-card a{display:inline-flex;align-items:center;min-height:28px}
@media (min-width:900px){
.hz-desk{display:grid;grid-template-columns:minmax(0,.86fr) minmax(0,1.14fr);min-height:min(88svh,780px)}
.hz .hz-desk-ph{aspect-ratio:auto;border-radius:0 min(180px,16vw) 0 0}
.hz-desk-w{align-content:center;padding-left:clamp(2.5rem,5vw,5.5rem);padding-block:clamp(2.5rem,5vw,4.5rem)}
.hz-desk-w>*{max-width:640px}
}`,
  "photo-columns": `
.hz-cols{overflow:clip;padding-bottom:var(--section-pad)}
.hz-cols-row{display:grid;grid-template-columns:repeat(3,1fr);gap:clamp(4px,.8vw,12px)}
.hz .hz-cols-c{position:relative;height:clamp(260px,64vw,420px);border-radius:0}
.hz-cols-c:nth-child(1),.hz-cols-c:nth-child(5){display:none}
.hz-cols-c:nth-child(even){transform:translateY(14px)}
.hz-cols[data-cut] .hero-ph-wrap{width:500%;left:calc(var(--i)*-100%);right:auto}
.hz-cols[data-cut] .hz-cols-c:nth-child(even){transform:translateY(20px)}
.hz-cols-plate{position:relative;z-index:2;margin:-4.5rem auto 0;padding:clamp(1.5rem,4vw,3rem) clamp(1.1rem,4vw,3.5rem);background:var(--paper);border-radius:var(--r-tile);box-shadow:var(--e-2)}
.hz-cols-t{--ah-fs:clamp(2.2rem,5vw,4.4rem);line-height:1}
@media (min-width:900px){.hz-cols-row{grid-template-columns:repeat(5,1fr)}.hz .hz-cols-c{height:min(60svh,540px)}.hz-cols .hz-cols-c:nth-child(n){display:block}.hz-cols .hz-cols-c:nth-child(even){transform:translateY(34px)}.hz-cols-plate{margin-top:-10.5rem;width:min(100%,820px)}}`,
  nameplate: `
.hz-name{overflow:clip;padding-block:clamp(1.25rem,3vw,2.5rem) var(--section-pad)}
.hz-name-g{display:grid;gap:0}
.hz .hz-name-ph{position:relative;z-index:2;aspect-ratio:1;max-width:460px;width:100%;justify-self:center;border-radius:var(--r-tile) var(--r-tile) 0 0}
.hz-name-band{position:relative;padding:.85rem 0 1rem;text-align:center}
.hz-name-band::before{content:"";position:absolute;z-index:-1;inset:0 -100vw;background:var(--accent)}
.hz .hz-name-n{--ah-fs:clamp(2.5rem,7.2vw,6.8rem);max-width:none;line-height:1.02}
.hz-name-n[data-len=m]{--ah-fs:clamp(2.1rem,5.6vw,5.2rem)}.hz-name-n[data-len=l]{--ah-fs:clamp(1.8rem,4.3vw,4rem)}
.hz-name-top{order:3;display:grid;gap:var(--s4);padding-top:1.75rem}
.hz-name-foot{order:4;display:grid;gap:var(--s5);padding-top:var(--s4);justify-items:start}
.hz .hz-name-say{--ah-fs:clamp(1.8rem,3.6vw,3.3rem);max-width:20ch;line-height:1.06}
@media (min-width:900px){
.hz-name-g{grid-template-columns:minmax(0,.8fr) minmax(0,1.2fr);column-gap:clamp(2rem,5vw,5rem);grid-template-rows:1fr auto auto}
.hz .hz-name-ph{grid-row:1/3;aspect-ratio:4/5;max-width:none;max-height:min(74svh,640px);align-self:end}
.hz-name-top{order:0;grid-column:2;align-content:end;padding:2rem 0 1.75rem}
.hz-name-band{grid-column:2;text-align:left;padding:1.35rem 0 1.5rem}
.hz-name-foot{order:0;grid-column:1/-1;grid-template-columns:minmax(0,1fr) auto;align-items:center;column-gap:3rem;padding-top:1.75rem}
.hz-name-foot .hz-figs{grid-column:1/-1}
}`,
  "front-page": `
.hz-news{padding-block:clamp(1rem,2.4vw,1.75rem) var(--section-pad)}
.hz-news-top{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.5rem 1.5rem;padding-bottom:.7rem;border-bottom:1px solid var(--ink)}
.hz .hz-news-n{--ah-fs:clamp(2.7rem,9vw,8rem);max-width:none;text-align:center;line-height:1.02;padding:.14em 0 .18em}
.hz-news-n[data-len=m]{--ah-fs:clamp(2.2rem,6.6vw,6rem)}.hz-news-n[data-len=l]{--ah-fs:clamp(1.8rem,4.8vw,4.4rem)}
.hz-news-g{display:grid;gap:clamp(1.5rem,2.4vw,2rem);padding-top:clamp(1.1rem,2vw,1.6rem);border-top:4px double var(--ink)}
.hz .hz-news-ph{position:relative;aspect-ratio:16/10;border-radius:0}
.hz-news-lead{display:grid;gap:1.35rem;align-content:start}
.hz-news-lead .hz-words{gap:var(--s4)}
.hz .hz-news-t{--ah-fs:clamp(1.9rem,3.4vw,3.2rem);max-width:22ch;line-height:1.06}
.hz-news-a{display:grid;grid-template-columns:1fr 1fr;gap:1.25rem;align-content:start}
.hz-news-s{display:grid;gap:.5rem;align-content:start}
.hz-news-sp{position:relative;display:block;aspect-ratio:4/3;overflow:hidden}
.hz-news b{font-family:var(--font-display);font-weight:var(--display-w);font-size:1.18rem;line-height:1.2}
.hz-news-d{color:var(--muted);font-size:.95rem;line-height:1.5;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.hz-news-b li{padding:.95rem 0;border-top:1px solid var(--line)}.hz-news-b li:first-child{border-top:0;padding-top:0}
.hz-news-b li a,.hz-news-b li>span{display:grid;gap:.35rem}
@media (min-width:900px){
.hz-news-g[data-side="2"]{grid-template-columns:minmax(0,.62fr) minmax(0,1.75fr) minmax(0,.68fr)}
.hz-news-g[data-side="1"]{grid-template-columns:minmax(0,.62fr) minmax(0,1.9fr)}
.hz-news-a{order:-1;grid-template-columns:1fr;padding-right:1.6rem;border-right:1px solid var(--line)}
.hz-news-b{padding-left:1.6rem;border-left:1px solid var(--line)}
}`,
  blueprint: `
.site .hz-plan.hero-dark{overflow:clip;--sheet:oklch(.33 .085 var(--h));background:linear-gradient(var(--hero-line) 1px,transparent 1px) 0 0/100% 32px,linear-gradient(90deg,var(--hero-line) 1px,transparent 1px) 0 0/32px 100%,var(--sheet);color:var(--hero-text);padding-block:clamp(2rem,5vw,4.5rem)}
.hz-plan-g{display:grid;gap:clamp(2.25rem,4vw,3.5rem)}
.hz-plan-t{--ah-fs:clamp(2.4rem,5.4vw,5rem);line-height:.98}
.site .hz-plan .mo-acc{color:inherit}
.hz-plan-art{position:relative;padding:22px 0 0 0}
.hz-plan-dim{position:absolute;left:0;right:0;top:4px;height:10px;border-inline:2px solid var(--hero-text);opacity:.65}
.hz-plan-dim i{position:absolute;left:0;right:0;top:4px;border-top:1.5px dashed var(--hero-text)}
.hz .hz-plan-ph{position:relative;aspect-ratio:16/11;border-radius:0;outline:2px solid var(--hero-text);outline-offset:6px}
.hz-plan-dot{position:absolute;z-index:3;display:grid;place-items:center;width:34px;height:34px;border-radius:50%;background:var(--hero-text);color:var(--sheet);font-weight:700;font-size:.95rem;box-shadow:0 0 0 6px color-mix(in srgb,var(--hero-text) 28%,transparent)}
.hz-plan-dot[data-i="0"]{left:16%;top:34%}.hz-plan-dot[data-i="1"]{left:54%;top:22%}.hz-plan-dot[data-i="2"]{left:74%;top:52%}
.hz-plan-list{display:grid;gap:.1rem;margin-top:1.35rem!important}
.hz-plan-list li a,.hz-plan-list li>span{display:flex;align-items:center;gap:.8em;min-height:44px;border-bottom:1px solid var(--hero-line);font-weight:600}
.hz-plan-list li span[aria-hidden]{flex:none;width:1.6em;height:1.6em;display:grid;place-items:center;border:1.5px solid currentColor;border-radius:50%;font-size:.85em}
.hz-plan-tab{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));border:1.5px solid color-mix(in srgb,var(--hero-text) 55%,transparent)}
.hz-plan-tab li{display:grid;gap:.25em;padding:.9em 1.1em;border-left:1.5px solid color-mix(in srgb,var(--hero-text) 28%,transparent)}
.hz-plan-tab li:first-child{border-left:0}
.hz-plan-tab span{color:var(--hero-muted);font-size:.88rem}.hz-plan-tab b{font-family:var(--font-display);font-weight:var(--display-w);font-size:1.35rem;line-height:1.15}
@media (min-width:900px){.hz-plan-g{grid-template-columns:minmax(0,1fr) minmax(0,1.08fr);align-items:center}.hz-plan-tab{grid-column:1/-1}.hz-plan-list{grid-template-columns:repeat(3,1fr);column-gap:1.5rem}}`,
  jharokha: `
.hz-arch{overflow:clip;padding-top:clamp(1.75rem,4vw,3.5rem);background:radial-gradient(60% 50% at 50% 24%,var(--accent-soft),transparent 74%),var(--paper)}
.hz-arch-g{display:grid;grid-template-columns:.62fr 1fr .62fr;gap:clamp(.7rem,2.6vw,2.4rem);align-items:end;justify-content:center;max-width:920px}
.hz-arch-w{position:relative;display:block;clip-path:url(#hz-arch);background:color-mix(in oklab,var(--accent) 70%,var(--gold) 30%);padding:clamp(4px,.7vw,9px)}
.hz-arch-w>span{position:relative;display:block;width:100%;height:100%;clip-path:url(#hz-arch);background:var(--paper-2)}
.hz-arch-w.is-l{aspect-ratio:4/5}.hz-arch-w.is-s{aspect-ratio:3/4.6}
.hz-arch-w .adv-photo{position:absolute;inset:0}
.hz-arch-g:has(>:only-child){grid-template-columns:minmax(0,460px)}
.hz-arch .hz-words{padding-block:clamp(1.5rem,3vw,2.25rem) clamp(2.5rem,5vw,4rem);gap:var(--s4)}
.hz-arch-t{--ah-fs:clamp(2.3rem,5.2vw,4.6rem);line-height:1.02}
.hz .hz-arch-t{max-width:20ch}
.hz-arch-hem{display:block;height:26px;background:radial-gradient(circle at 50% 0,transparent 9px,var(--accent) 9.5px 12px,transparent 12.5px) 0 0/28px 26px repeat-x,linear-gradient(var(--accent),var(--accent)) 0 0/100% 3px no-repeat}`,
  noticeboard: `
.hz-notice{padding-block:clamp(1rem,2.5vw,2rem) var(--section-pad)}
.hz-notice-b{position:relative;display:grid;gap:clamp(1.75rem,3.5vw,3rem);padding:clamp(1.5rem,4vw,3.75rem);border-radius:var(--r-tile);border:clamp(9px,1.1vw,15px) solid color-mix(in oklab,#a9774a 80%,var(--accent) 20%);color:var(--hero-text);box-shadow:var(--e-2),inset 0 0 40px rgb(0 0 0/.35)}
.site .hz-notice-b.hero-dark{background:radial-gradient(70% 90% at 20% 10%,rgb(255 255 255/.07),transparent),oklch(.32 .07 var(--h))}
.hz-notice-t{--ah-fs:clamp(2.3rem,5vw,4.6rem);line-height:1}
.site .hz-notice .mo-acc{color:#ffe08a}
.hz-notice-pins{position:relative;display:grid;grid-template-columns:1.25fr 1fr;gap:1rem;align-items:center}
.hz-notice-p{position:relative;padding:10px 10px 30px;background:#fffdf7;transform:rotate(-2.5deg);box-shadow:0 16px 30px -14px rgb(0 0 0/.6)}
.hz-notice-p>span{position:relative;display:block;aspect-ratio:4/3.6;overflow:hidden}
.hz-notice-p.is-2{transform:rotate(4deg);margin-left:-1.5rem}
.hz-notice-p::before,.hz-notice-n li::before{content:"";position:absolute;z-index:2;left:50%;top:-8px;width:18px;height:18px;margin-left:-9px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#ff9d8a,#c8322b);box-shadow:0 4px 6px rgb(0 0 0/.35)}
.hz-notice-p:only-child{grid-column:1/-1;max-width:420px}
.hz-notice-n{display:grid;gap:1.1rem;grid-template-columns:repeat(auto-fit,minmax(170px,1fr))}
.hz-notice-n li{position:relative;padding:1.3rem 1.1rem 1.1rem;color:#23221d;background:#fff3b8;box-shadow:0 12px 22px -14px rgb(0 0 0/.6);transform:rotate(-1.2deg);line-height:1.35}
.hz-notice-n li:nth-child(2){background:#d8f0ff;transform:rotate(1.4deg)}.hz-notice-n li:nth-child(3){background:#ffdfe3;transform:rotate(-.6deg)}
.hz-notice-n b{display:block;font-size:1.05rem}.hz-notice-n span{display:block;margin-top:.3em;font-size:.93rem;opacity:.8}
@media (min-width:900px){.hz-notice-b{grid-template-columns:minmax(0,1.05fr) minmax(0,.95fr);align-items:center}.hz-notice-n{grid-column:1/-1}}`,
  device: `
.hz-dev{overflow:clip;padding-top:clamp(1.75rem,3.4vw,3.25rem);background:radial-gradient(70% 60% at 50% 100%,color-mix(in oklab,var(--accent) 24%,transparent),transparent 72%),var(--paper)}
.hz-dev .hz-words{gap:var(--s4)}
.hz-dev-t{--ah-fs:clamp(2.4rem,5.4vw,5rem);line-height:.98}
.hz .hz-dev-t{max-width:18ch}
.hz-dev-art{position:relative;max-width:960px;margin:clamp(1.75rem,3vw,2.5rem) auto 0;padding-inline:clamp(0px,4vw,60px)}
.hz-dev-win{border:1px solid var(--line);border-bottom:0;border-radius:16px 16px 0 0;overflow:hidden;background:var(--paper-2);box-shadow:var(--e-3)}
.hz-dev-bar{display:flex;align-items:center;gap:7px;margin:0;padding:11px 16px;border-bottom:1px solid var(--line);font-size:12.5px;color:var(--muted)}
.hz-dev-bar i{width:11px;height:11px;border-radius:50%;background:color-mix(in oklab,var(--accent) 55%,var(--paper-2))}.hz-dev-bar i:nth-child(2){opacity:.65}.hz-dev-bar i:nth-child(3){opacity:.35}
.hz-dev-bar span{margin:0 auto;padding:3px 18px;border-radius:99px;background:var(--paper);max-width:60%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hz-dev-ph{position:relative;aspect-ratio:16/10}
.hz-dev-scr{position:relative}
.hz-dev-tel{position:absolute;z-index:2;right:0;bottom:0;width:clamp(96px,19%,196px);padding:7px 7px 0;border-radius:26px 26px 0 0;background:#101216;box-shadow:var(--e-3)}
.hz-dev-tel>span{position:relative;display:block;aspect-ratio:9/15;border-radius:20px 20px 0 0;overflow:hidden}
.hz-dev-chips{display:flex;flex-wrap:wrap;gap:.6rem;padding:1.1rem 0!important;justify-content:center}
.hz-dev-chips li a,.hz-dev-chips li>span{display:inline-flex;align-items:center;gap:.5em;min-height:44px;padding:.4em 1.1em;border-radius:99px;background:var(--paper);color:var(--ink);box-shadow:var(--e-2);font-size:.95rem}
.hz-dev-chips svg{color:var(--accent);flex:none}.hz-dev-chips b{font-weight:600}
@media (min-width:900px){.hz-dev-tel{right:-46px}.hz-dev-chips{position:absolute;z-index:3;left:-1%;bottom:15%;flex-direction:column;align-items:flex-start;padding:0!important}.hz-dev-ph{aspect-ratio:16/8}}`,
  seal: `
.hz-seal{overflow:clip;padding-block:clamp(1.75rem,4vw,4rem) var(--section-pad);background:radial-gradient(var(--line) 1.6px,transparent 2px) 0 0/22px 22px,var(--paper-2)}
.hz-seal-g{display:grid;gap:clamp(2rem,4vw,3.5rem);align-items:center}
.hz-seal-t{--ah-fs:clamp(2.4rem,5.8vw,5.2rem);line-height:.98}
.hz-seal-art{position:relative;width:min(100%,540px);justify-self:center;padding-bottom:1.25rem}
.hz-seal-disc{position:relative;aspect-ratio:1;clip-path:url(#hz-scallop);background:var(--accent);color:var(--on-accent)}
.hz-seal-rim{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.hz-seal-rim text{font-family:var(--font-text);font-weight:700;font-size:19px;letter-spacing:.06em;text-transform:uppercase}
.site:lang(hi) .hz-seal-rim text{font-size:20px;letter-spacing:0}
.hz-seal-ph{position:absolute!important;inset:16.5%;border:4px solid var(--on-accent)}
.site .hz-seal .hz-seal-rib{position:absolute;z-index:2;left:50%;bottom:0;transform:translateX(-50%);margin:0;padding:.7em 2.2em;white-space:nowrap;text-wrap:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis;font-family:var(--font-display);font-weight:var(--display-w);font-size:clamp(1.05rem,2vw,1.5rem);line-height:1.2;color:var(--paper);background:var(--ink);clip-path:polygon(0 0,100% 0,calc(100% - .8em) 50%,100% 100%,0 100%,.8em 50%)}
@media (max-width:899px){.hz-seal-art{order:-1;width:min(84%,380px)}}
@media (min-width:900px){.hz-seal-g{grid-template-columns:minmax(0,1.05fr) minmax(0,.95fr)}}`,
  speed: `
.site .hz-speed.hero-dark{overflow:clip;background:repeating-linear-gradient(115deg,transparent 0 26px,rgb(255 255 255/.025) 26px 28px),color-mix(in oklab,var(--hero-ink) 88%,var(--accent) 12%);color:var(--hero-text)}
.hz-speed .hz-words{padding-block:1.75rem 2.25rem}
.hz-speed-t{--ah-fs:clamp(2.7rem,7.2vw,6.8rem);line-height:.92}
.site:not(:lang(hi)) .hz-speed-t{text-transform:uppercase;font-style:italic}
.site .hz-speed .mo-acc{color:color-mix(in oklab,var(--accent) 60%,#fff)}
.hz-speed-art{display:flex;gap:10px;height:clamp(230px,58vw,340px);margin-inline:-9%}
.hz .hz-speed-s{position:relative;flex:1;border-radius:0;transform:skewX(-12deg);overflow:hidden}
.hz .hz-speed-s:first-child{flex:1.9}
.hz-speed-s>*{position:absolute!important;inset:0 -22%!important;width:auto!important;height:100%!important;transform:skewX(12deg)}
.hz-speed-s>img{width:144%!important;max-width:none}
.hz-speed-foot{background:var(--accent);color:var(--on-accent)}
.hz-speed-figs{display:grid;grid-template-columns:repeat(2,1fr);gap:.4rem 1.5rem;padding-block:1.1rem!important}
.hz-speed-figs li{display:flex;flex-direction:column}
.hz-speed-figs .ah-fig-v{font-size:clamp(1.7rem,3.4vw,2.9rem);line-height:1.05}
@media (min-width:900px){
.hz-speed{display:flex;flex-direction:column;justify-content:flex-end;min-height:min(90svh,800px)}
.hz-speed-art{position:absolute;inset:0 -6% 0 48%;height:auto;margin:0;gap:14px}
.hz-speed .hz-words{max-width:46%;padding-block:clamp(4rem,9vw,8rem) 3.5rem;position:relative;z-index:1}
.hz-speed-foot{position:relative;z-index:2}
.hz-speed-figs{grid-template-columns:repeat(4,1fr)}
}`,
  postcards: `
.hz-post{overflow:clip;padding-block:clamp(1.75rem,4vw,4rem) var(--section-pad);border-top:10px solid;border-image:repeating-linear-gradient(115deg,var(--accent) 0 22px,var(--paper) 22px 34px,var(--ink) 34px 56px,var(--paper) 56px 68px) 10}
.hz-post-g{display:grid;gap:clamp(2rem,4vw,3.5rem);align-items:center}
.hz-post-t{--ah-fs:clamp(2.4rem,5.6vw,5.2rem);line-height:.98}
.hz-post-fan{position:relative;width:min(100%,640px);aspect-ratio:1/.94;justify-self:center}
.hz-post-c{position:absolute;left:14%;top:24%;width:70%;padding:12px 12px 14px;background:#fff;color:#22252b;box-shadow:0 22px 44px -20px rgb(0 0 0/.5)}
.hz-post-c>span{position:relative;display:block;aspect-ratio:4/3;overflow:hidden}
.hz-post-c figcaption{margin-top:9px;font-family:var(--font-display);font-size:1.05rem;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding-right:92px}
.hz-post-c:not([data-i="0"]) figcaption{padding-right:0;font-size:.9rem}
.hz-post-c[data-i="0"]{z-index:4;rotate:-3deg}
.hz-post-c[data-i="1"]{z-index:3;rotate:9deg;translate:25% -27%;scale:.74}
.hz-post-c[data-i="2"]{z-index:2;rotate:-11deg;translate:-25% -25%;scale:.74}
.hz-post-c[data-i="3"]{z-index:5;rotate:7deg;translate:34% 45%;scale:.56}
.hz-post-mark{position:absolute;right:8px;bottom:8px;width:92px;color:var(--accent);opacity:.75;transform:rotate(-8deg)}
@media (max-width:899px){.hz-post-fan{order:-1;width:min(100%,440px)}}
@media (min-width:900px){.hz-post-g{grid-template-columns:minmax(0,.95fr) minmax(0,1.05fr)}}`,
  "shade-fan": `
.hz-fan{overflow:clip;padding-block:clamp(1.75rem,4vw,3.5rem) var(--section-pad)}
.hz-fan-g{display:grid;gap:clamp(1.5rem,4vw,3rem);align-items:center}
.hz-fan-t{--ah-fs:clamp(2.4rem,5.8vw,5.2rem);line-height:.98}
.hz-fan-art{position:relative;height:clamp(330px,88vw,560px)}
.hz-fan-s{position:absolute;left:50%;bottom:4%;width:clamp(104px,27vw,176px);height:88%;margin-left:calc(clamp(104px,27vw,176px)/-2);display:flex;flex-direction:column-reverse;background:var(--paper);border:1px solid var(--line);border-radius:14px;overflow:hidden;transform-origin:50% 96%;transform:rotate(calc(var(--i)*15deg));box-shadow:0 16px 30px -18px rgb(0 0 0/.5);transition:transform .4s cubic-bezier(.2,.7,.2,1)}
.hz-fan-ph{position:relative;flex:1;display:block;overflow:hidden}
.hz-fan-l{display:grid;gap:.55em;align-content:space-between;padding:.75em .8em .8em;font-size:.86rem;line-height:1.2;min-height:4.7em}
.hz-fan-s:not(:last-of-type) .hz-fan-l b{max-width:78%}
.hz-fan-l b{font-weight:600;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.hz-fan-l i{height:9px;border-radius:9px;background:linear-gradient(90deg,var(--accent) 0 33%,color-mix(in oklab,var(--accent) 55%,var(--paper)) 33% 66%,var(--accent-soft) 66%)}
.hz-fan-pin{position:absolute;z-index:2;left:50%;bottom:6.5%;width:18px;height:18px;margin-left:-9px;border-radius:50%;background:var(--ink);box-shadow:0 0 0 5px var(--paper),0 0 0 6px var(--line)}
@media (min-width:900px){.hz-fan-g{grid-template-columns:minmax(0,.92fr) minmax(0,1.08fr)}.hz-fan-art{height:min(76svh,600px)}.hz-fan-s{width:178px;margin-left:-89px;transform:rotate(calc(var(--i)*17deg))}.hz-fan-art:hover .hz-fan-s{transform:rotate(calc(var(--i)*19deg))}}`,
  ticket: `
.hz-tick{overflow:clip;padding-block:clamp(1.25rem,4vw,4rem);background:repeating-linear-gradient(90deg,color-mix(in oklab,var(--accent) 10%,transparent) 0 2px,transparent 2px 90px),var(--accent-soft)}
.hz-tick-b{display:grid;filter:drop-shadow(0 22px 34px rgb(0 0 0/.2));--n:16px}
.hz-tick-b>*{background-color:var(--paper)}
.hz .hz-tick-ph{position:relative;aspect-ratio:16/10;border-radius:var(--r-tile) var(--r-tile) 0 0}
.hz-tick-b>.hz-words{padding:clamp(1.5rem,3.4vw,3.25rem);-webkit-mask:radial-gradient(circle var(--n) at 0 100%,#0000 98%,#000) 0 0/51% 100% no-repeat,radial-gradient(circle var(--n) at 100% 100%,#0000 98%,#000) 100% 0/51% 100% no-repeat;mask:radial-gradient(circle var(--n) at 0 100%,#0000 98%,#000) 0 0/51% 100% no-repeat,radial-gradient(circle var(--n) at 100% 100%,#0000 98%,#000) 100% 0/51% 100% no-repeat}
.hz-tick-t{--ah-fs:clamp(2.3rem,4.6vw,4.2rem);line-height:1}
.hz-tick-b>.hz-tick-s{position:relative;background:var(--accent);padding:clamp(1.4rem,2.6vw,2.4rem);border-radius:0 0 var(--r-tile) var(--r-tile);display:grid;gap:1.1rem;align-content:space-between;border-top:3px dashed color-mix(in srgb,var(--on-accent) 55%,transparent);-webkit-mask:radial-gradient(circle var(--n) at 0 0,#0000 98%,#000) 0 0/51% 100% no-repeat,radial-gradient(circle var(--n) at 100% 0,#0000 98%,#000) 100% 0/51% 100% no-repeat;mask:radial-gradient(circle var(--n) at 0 0,#0000 98%,#000) 0 0/51% 100% no-repeat,radial-gradient(circle var(--n) at 100% 0,#0000 98%,#000) 100% 0/51% 100% no-repeat}
.hz-tick-n{margin:0;font-family:var(--font-display);font-weight:var(--display-w);font-size:clamp(1.35rem,2vw,1.8rem);line-height:1.15}
.hz-tick-s dl{display:grid;gap:.9rem}
.hz-tick-s dt{font-size:.82rem;opacity:.8}.hz-tick-s dd{font-weight:600;font-size:1.06rem;line-height:1.35}.hz-tick-s dd span{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.hz-tick-s dd span+span{margin-top:.35em}
.hz-tick-s dd a{display:inline-flex;min-height:32px;align-items:center}
.hz-tick-bar{display:block;height:44px;background:repeating-linear-gradient(90deg,var(--on-accent) 0 2px,transparent 2px 5px,var(--on-accent) 5px 9px,transparent 9px 11px,var(--on-accent) 11px 12px,transparent 12px 17px)}
@media (min-width:900px){
.hz-tick-b{grid-template-columns:minmax(0,.8fr) minmax(0,1.35fr) minmax(210px,.5fr);min-height:min(72svh,600px)}
.hz .hz-tick-ph{aspect-ratio:auto;border-radius:var(--r-tile) 0 0 var(--r-tile)}
.hz-tick-b>.hz-words{justify-content:center;-webkit-mask:radial-gradient(circle var(--n) at 100% 0,#0000 98%,#000) 0 0/100% 51% no-repeat,radial-gradient(circle var(--n) at 100% 100%,#0000 98%,#000) 0 100%/100% 51% no-repeat;mask:radial-gradient(circle var(--n) at 100% 0,#0000 98%,#000) 0 0/100% 51% no-repeat,radial-gradient(circle var(--n) at 100% 100%,#0000 98%,#000) 0 100%/100% 51% no-repeat}
.hz-tick-b>.hz-tick-s{border-top:0;border-left:3px dashed color-mix(in srgb,var(--on-accent) 55%,transparent);border-radius:0 var(--r-tile) var(--r-tile) 0;-webkit-mask:radial-gradient(circle var(--n) at 0 0,#0000 98%,#000) 0 0/100% 51% no-repeat,radial-gradient(circle var(--n) at 0 100%,#0000 98%,#000) 0 100%/100% 51% no-repeat;mask:radial-gradient(circle var(--n) at 0 0,#0000 98%,#000) 0 0/100% 51% no-repeat,radial-gradient(circle var(--n) at 0 100%,#0000 98%,#000) 0 100%/100% 51% no-repeat}
}`,
  thali: `
.hz-thali{overflow:clip;background:linear-gradient(90deg,var(--paper) 0 50%,var(--accent-soft) 50%)}
.hz-thali-g{display:grid;gap:clamp(1.5rem,4vw,3rem);align-items:center;padding-bottom:var(--section-pad)}
.hz-thali-t{--ah-fs:clamp(2.5rem,6vw,5.6rem);line-height:.96}
.hz-thali-art{position:relative;width:min(100%,520px);justify-self:center;margin-top:1rem}
.hz-thali-p{position:relative;aspect-ratio:1;border-radius:50%;background:radial-gradient(circle,var(--paper) 0 61%,color-mix(in oklab,var(--accent) 30%,var(--paper)) 61.4% 62.4%,var(--paper-2) 62.8% 68%,color-mix(in oklab,var(--accent) 45%,var(--paper)) 68.5% 70%);box-shadow:0 34px 60px -30px rgb(0 0 0/.5)}
.hz-thali-c{position:absolute!important;inset:27%}
.hz-thali-b{position:absolute;inset:0;transform:rotate(var(--a));pointer-events:none}
.hz-thali-b>span{position:absolute;right:3.2%;top:50%;width:23.5%;aspect-ratio:1;margin-top:-11.75%;border-radius:50%;overflow:hidden;transform:rotate(calc(var(--a)*-1));pointer-events:auto;border:4px solid var(--paper);box-shadow:0 0 0 2px color-mix(in oklab,var(--accent) 45%,var(--paper)),0 10px 18px -8px rgb(0 0 0/.45);background:var(--paper-2)}
.hz-thali-b a{display:block;width:100%;height:100%}
@media (max-width:899px){.hz-thali{background:linear-gradient(var(--accent-soft) 0 26%,var(--paper) 26%)}.hz-thali-art{order:-1}}
@media (min-width:900px){.hz-thali{min-height:min(88svh,760px);display:grid;align-items:center}.hz-thali-g{grid-template-columns:minmax(0,.92fr) minmax(0,1.08fr);padding-block:clamp(2rem,4vw,3.5rem)}.hz-thali-art{width:min(104%,680px);margin:0;justify-self:center}}`,
  letterhead: `
.hz-letter{overflow:clip;padding-block:clamp(1.25rem,4vw,3.75rem) var(--section-pad);background:linear-gradient(115deg,var(--paper-3),var(--accent-soft))}
.hz-letter-g{display:grid;gap:1.5rem}
.hz-letter-p{position:relative;padding:clamp(1.35rem,3.6vw,3.5rem);background:var(--paper);box-shadow:0 2px 3px rgb(0 0 0/.07),0 34px 60px -34px rgb(0 0 0/.45);border-top:8px solid var(--accent)}
.hz-letter-h{display:flex;flex-wrap:wrap;justify-content:space-between;gap:1rem 2rem;padding-bottom:1.25rem;margin-bottom:clamp(1.5rem,3.4vw,2.75rem);border-bottom:2px solid var(--accent)}
.hz .hz-letter-n{--ah-fs:clamp(1.6rem,3vw,2.7rem);max-width:none;line-height:1.08;color:var(--accent)}
.hz-letter-h .kicker{margin:.55em 0 0;line-height:1.45}
.hz-letter-a{margin:0;display:grid;gap:.25em;font-size:.95rem;line-height:1.4;max-width:26ch}
.hz-letter-a a{font-weight:700;min-height:28px;display:inline-flex;align-items:center}
.hz-letter-a span{color:var(--muted)}
.hz .hz-letter-t{--ah-fs:clamp(2.1rem,4.6vw,4.1rem);max-width:18ch;line-height:1.02}
.hz-letter-l{display:grid;gap:.55em}.hz-letter-l li{display:flex;gap:.6em;align-items:baseline;line-height:1.35}.hz-letter-l svg{flex:none;color:var(--accent);translate:0 .15em}
.hz-letter-f{display:flex;flex-wrap:wrap;align-items:center;gap:.6rem 1.75rem;margin-top:clamp(1.5rem,3vw,2.5rem);padding-top:1rem;border-top:1px dashed var(--line);font-size:.95rem;color:var(--muted)}
.hz-letter-f:not(:has(li,.mo-open,.trust-row)){display:none}
.hz-letter-f ul{display:flex;flex-wrap:wrap;gap:.4rem 1.5rem}.hz-letter-f li b{color:var(--ink)}
.hz-letter-ph{position:relative;order:-1;width:min(40%,210px);padding:7px;background:#fff;box-shadow:0 18px 34px -18px rgb(0 0 0/.5);transform:rotate(2.5deg);justify-self:end;margin:.9rem .5rem -9.75rem 0;z-index:2}
.hz-letter-ph>span{position:relative;display:block;aspect-ratio:4/5;overflow:hidden}
.hz-letter-ph svg{position:absolute;z-index:3;left:20px;top:-22px;width:22px;color:#8d929b}
@media (max-width:899px){.hz-letter-h{flex-direction:column;gap:.9rem;padding-right:46%;min-height:9rem}}
@media (min-width:900px){.hz-letter-g{position:relative;display:block;max-width:1180px}.hz-letter-p{padding-right:clamp(300px,33vw,430px);min-height:610px}.hz-letter-ph{position:absolute;order:0;right:clamp(1.5rem,4.5vw,4.5rem);top:12.25rem;width:clamp(220px,22vw,290px);margin:0}.hz-letter-h{padding-right:0;margin-right:calc(clamp(300px,33vw,430px)*-1 + 3.5rem)}}`,
  stage: `
.site .hz-stage.hero-dark{overflow:clip;padding-block:clamp(1.25rem,3vw,2.5rem) var(--section-pad);background:radial-gradient(58% 26% at 50% 57%,color-mix(in oklab,var(--accent) 55%,transparent),transparent 76%),linear-gradient(color-mix(in oklab,var(--hero-ink) 84%,var(--accent) 16%),var(--hero-ink) 70%);color:var(--hero-text)}
.hz-stage-l{position:absolute;z-index:-1;left:4%;top:-12%;width:46%;height:90%;background:linear-gradient(color-mix(in oklab,var(--accent) 65%,#fff 20%),transparent 86%);opacity:.34;clip-path:polygon(18% 0,30% 0,100% 100%,38% 100%);filter:blur(6px)}
.hz-stage-l.is-r{left:auto;right:4%;scale:-1 1}
.hz-stage-art{position:relative;display:grid;grid-template-columns:1fr 1.7fr 1fr;align-items:end;justify-items:center;gap:clamp(.6rem,2vw,1.75rem);max-width:920px;margin-inline:auto}
.hz .hz-stage-ph{position:relative;width:100%;aspect-ratio:4/4.4;border-radius:999px 999px var(--r-tile) var(--r-tile);box-shadow:0 0 0 3px color-mix(in oklab,var(--accent) 60%,#fff),0 0 80px color-mix(in oklab,var(--accent) 60%,transparent)}
.hz-stage-w{position:relative;display:block;width:100%;aspect-ratio:3/3.7;border-radius:var(--r-card);overflow:hidden;opacity:.86;margin-bottom:8%}
.hz-stage-art:has(>:only-child){grid-template-columns:minmax(0,440px);justify-content:center}
.hz-stage .hz-words{padding-top:clamp(1.5rem,3vw,2.25rem);gap:var(--s4)}
.hz-stage-t{--ah-fs:clamp(2.5rem,6.6vw,5.8rem);line-height:.98}
.hz .hz-stage-t{max-width:20ch}
.site .hz-stage .mo-acc{color:color-mix(in oklab,var(--accent) 55%,#fff)}
@media (min-width:900px){.hz-stage-ph{max-height:min(50svh,460px)}}`,
  path: `
.hz-path{overflow:clip}
.hz-path-g{display:grid;gap:clamp(1.75rem,4vw,3rem);align-items:center;padding-block:clamp(1.5rem,4vw,3.5rem) clamp(2rem,4vw,3rem)}
.hz-path-t{--ah-fs:clamp(2.4rem,5.8vw,5.2rem);line-height:.98}
.hz-path-ph{position:relative;aspect-ratio:1;width:min(78%,480px);justify-self:center;box-shadow:0 0 0 12px var(--paper),0 0 0 14px var(--accent)}
.hz-path-road{background:var(--accent-soft);padding-block:clamp(1.5rem,3vw,2.5rem)}
.hz-path-road ol{position:relative;display:grid;gap:1.1rem}
.hz-path-road li{position:relative;display:flex;align-items:center;gap:1rem;font-size:1.05rem;line-height:1.25}
.hz-path-road li span{position:relative;z-index:1;flex:none;display:grid;place-items:center;width:52px;height:52px;border-radius:50%;background:var(--accent);color:var(--on-accent);font-family:var(--font-display);font-weight:var(--display-w);font-size:1.3rem;box-shadow:0 0 0 6px var(--accent-soft)}
.hz-path-road li:not(:last-child)::before{content:"";position:absolute;left:25px;top:52px;height:calc(100% - 24px);border-left:3px dashed var(--accent)}
@media (max-width:899px){.hz-path-ph{order:-1;width:min(66%,280px);margin-top:14px}}
@media (min-width:900px){
.hz-path-g{grid-template-columns:minmax(0,1.15fr) minmax(0,.85fr)}
.hz-path-road ol{grid-template-columns:repeat(var(--n),1fr);gap:1.5rem}
.hz-path-road li{flex-direction:column;text-align:center;font-size:1.12rem}
.hz-path-road li:not(:last-child)::before{left:calc(50% + 40px);top:26px;width:calc(100% - 56px);height:0;border-left:0;border-top:3px dashed var(--accent)}
}`,
  "open-book": `
.hz-book{overflow:clip;padding-block:clamp(1.25rem,4vw,4rem) var(--section-pad);background:color-mix(in oklab,var(--accent-soft) 70%,var(--paper-3))}
.hz-book-b{position:relative;display:grid;background:var(--paper);border-radius:var(--r-img);box-shadow:0 1px 0 var(--line),0 5px 0 -1px var(--paper),0 6px 0 -1px var(--line),0 10px 0 -2px var(--paper),0 11px 0 -2px var(--line),0 40px 70px -36px rgb(0 0 0/.5)}
.hz-book-l{padding:clamp(1.5rem,4vw,4rem)}
.hz-book-t{--ah-fs:clamp(2.3rem,4.8vw,4.4rem);line-height:1}
.hz-book-r{position:relative;padding:clamp(1rem,2vw,2rem);display:grid;gap:.9rem;align-content:center}
.hz .hz-book-ph{position:relative;aspect-ratio:4/3.6;border-radius:var(--r-img)}
.hz-book-c{margin:0;text-align:center;font-family:var(--font-display);font-size:1.1rem;color:var(--muted)}
@media (max-width:899px){.hz-book-r{order:-1;padding-bottom:0}}
@media (min-width:900px){
.hz-book-b{grid-template-columns:1fr 1fr;min-height:min(74svh,620px)}
.hz-book-l{justify-content:center}
.hz-book-b::before{content:"";position:absolute;z-index:2;pointer-events:none;top:0;bottom:0;left:50%;width:140px;margin-left:-70px;background:linear-gradient(90deg,transparent,rgb(0 0 0/.05) 38%,rgb(0 0 0/.2) 50%,rgb(0 0 0/.05) 62%,transparent)}
.hz-book-b::after{content:"";position:absolute;right:clamp(2rem,6vw,6rem);top:-6px;width:34px;height:108px;background:var(--accent);clip-path:polygon(0 0,100% 0,100% 100%,50% 82%,0 100%);z-index:3}
.hz .hz-book-ph{aspect-ratio:auto;height:100%;min-height:440px}
.hz-book-r{align-content:stretch;grid-template-rows:1fr auto}
}`,
};
/** The CSS of one of these banners (the shared part and its own), "" for a banner of heroes.tsx. */
export const tradeHeroCss = (id: string): string => (Object.prototype.hasOwnProperty.call(CSS, id) ? BASE + CSS[id] : "");
