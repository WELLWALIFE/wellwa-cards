"use client";
// The first (default) variant of every section that has no richer one yet: trust, services, gallery, proof, process, faq,
// visit, cta, footer. Complete and correct on their own, so a spec always renders end to end; a designer adds more
// variants beside these (registry.ts slots) and the AI/seed picks among them. Kept plain on purpose.
import { useContext, useState } from "react";
import { Download } from "lucide-react";
import { CountUp, Wordmark } from "@/components/site-smart";
import { Icon } from "@/components/site-icons";
import { LinkIcon, linkHref } from "@/components/link-icon";
import { Pic } from "@/components/pic";
import { Btn, FootLine, H2, Head, HeadsCtx, HeadsHomeCtx, Own, Photo, Sec, Stars, useSectionSet, type AdvCtx, type Offering, type SiteContent, type VariantProps, isShowcase } from "@/components/site-adv/shared";
import { INDIC } from "@/components/site-adv/theme";
import { homeItems, itemButtonLabel } from "@/lib/site-catalog";
import { cut } from "@/lib/cut";
import { LiveOpen } from "@/components/site-adv/motion";
import { Seen } from "@/components/site-adv/abouts";
import { FrameBtn, Mono, countLabel, framesOf, lenOf, reviewsOf } from "@/components/site-adv/proof";
import { ctaLede, daysOf, shownValue, useIst } from "@/components/site-adv/close";
import { CartAdd } from "@/components/site-adv/cart";
import { SiteLegalLinks } from "@/components/site-legal-links";

/* ---------- trust: the card's own numbers in one ruled row ---------- */
export function TrustStrip({ c, x }: VariantProps) {
  return (
    <section id="adv-trust" data-sec="trust" data-reveal className="atr" aria-label={x.ui("In numbers", "एक नज़र में")}>
      <ul className="adv-wrap atr-list">
        {c.facts.map((f, i) => (
          <li key={i} data-slot={`trust.${i + 1}.item`} data-l={lenOf(x.t(f.value))}><i className="atr-no" aria-hidden="true">{String(i + 1).padStart(2, "0")}</i><CountUp value={x.t(f.value)} className="atr-num" /><span>{x.t(f.label)}</span></li>
        ))}
      </ul>
    </section>
  );
}

/* ---------- services: products or services as a grid ---------- */
/** The first number in a price ("₹1,299 onwards" -> 1299); null when there is none. */
const amt = (s?: string) => { const m = /\d[\d,]*(?:\.\d+)?/.exec(s ?? ""); const n = m ? Number(m[0].replace(/,/g, "")) : 0; return Number.isFinite(n) && n > 0 ? n : null; };
/** The MRP shows only when it is above the price, or cannot be compared (the same rule as catalog.tsx). */
const mrpShown = (it: Offering) => { if (!it.price || !it.mrp) return false; const p = amt(it.price), m = amt(it.mrp); return !(p && m && m <= p); };
/** The item's own ask: WhatsApp, else a call; nothing on an information website or without a contact. The owner's own button words first. */
function ItemAsk({ it, c, x, cls }: { it: Offering; c: SiteContent; x: AdvCtx; cls: string }) {
  const wa = !!x.wa;
  if ((!wa && !x.phone) || isShowcase(x)) return null;
  const href = wa
    ? x.waHref(x.hi ? `नमस्ते ${c.name}, मुझे "${it.name}" के बारे में जानना है` : `Hi ${c.name}, I'd like to know about "${it.name}"`)
    : linkHref(x.phone!.type, x.phone!.value);
  // The item's own words (Offering.cta) first; words that name WhatsApp are not put on a call button (as catalog.tsx).
  const b = itemButtonLabel(x.card, wa || !/whatsapp/i.test(it.cta ?? "") ? it.cta : undefined, "");
  const text = b.own ? x.t(b.text) : wa ? x.ui("Ask", "पूछें") : x.ui("Call", "कॉल करें");
  return (
    <a href={href} {...(wa ? { target: "_blank", rel: "noreferrer" } : {})} className={cls} aria-label={`${text}: ${x.t(it.name)}`} data-slot={wa ? "contact.whatsapp" : "contact.phone"} onClick={() => x.track(wa ? "product-ask" : "product-call")}>
      <Icon name={wa ? "whatsapp" : "phone"} size={16} /> {text}
    </a>
  );
}

export function ServicesGrid({ c, x, index }: VariantProps) {
  const o = c.offerings && homeItems(c.offerings); if (!o) return null;
  const products = o.kind === "products";
  const imgs = o.items.map((it) => it.images[0]).filter((u): u is string => !!u);
  // Cards only for products with photos. Services, and products with no photo at all, are ruled rows: a small photo when the item
  // has one, the price and the item's own ask button (never a number and a name only, never a wall of big first letters).
  const cards = products && imgs.length > 0;
  const thumbs = !cards && imgs.length > 0;
  const canAsk = (!!x.wa || !!x.phone) && !isShowcase(x);
  return (
    <Sec k="services" tone={index % 2 ? "alt" : "paper"} wide>
      <Head eyebrow={o.kicker ? x.t(o.kicker) : x.listWord ? x.listWord : products ? x.ui("Products", "प्रोडक्ट") : x.ui("Services", "सेवाएँ")} title={x.t(o.title)} lede={o.lede ? x.t(o.lede) : undefined} part="services" />
      <div className={cards ? "asv-grid" : "asv-rows"}>
        {o.items.map((it, i) => {
          return cards ? (
            <article key={i} className="adv-card adv-lift asv-item">
              <button type="button" className="asv-img" onClick={() => it.images.length && x.zoom(imgs, Math.max(0, imgs.indexOf(it.images[0])), it.name)} aria-label={x.t(it.name)} disabled={!it.images.length}>
                <Photo src={it.images[0]} alt={x.t(it.name)} fallback={it.name} sizes="(min-width: 1024px) 380px, (min-width: 640px) 45vw, 100vw" eager={i < 3} slot={`item.${it.no}.photo`} />
                {it.badge && <span className="asv-badge" data-slot={`item.${it.no}.badge`}>{x.t(it.badge)}</span>}
              </button>
              <div className="asv-info">
                <h3 className="asv-name" data-slot={`item.${it.no}.name`}>{x.t(it.name)}</h3>
                {it.desc && <p className="asv-desc" data-slot={`item.${it.no}.line`}>{x.t(it.desc)}</p>}
                <div className="asv-foot">
                  {it.price && <p className="asv-price" data-slot={`item.${it.no}.price`}>{it.price}{mrpShown(it) && <s>{it.mrp}</s>}</p>}
                  <div className="adv-btn-row">
                    <CartAdd x={x} name={it.name} price={it.price} />
                    <ItemAsk it={it} c={c} x={x} cls="btn-link" />
                    {it.slug && x.goto && <a href={x.hrefFor(it.slug)} className="btn-link" onClick={(e) => { e.preventDefault(); x.goto!(it.slug!); }}>{x.ui("Details", "डिटेल")} <Icon name="arrow-right" /></a>}
                  </div>
                </div>
              </div>
            </article>
          ) : (
            <article key={i} className="asv-row">
              {thumbs
                ? it.images[0]
                  ? <button type="button" className="asv-thumb" onClick={() => x.zoom(it.images, 0, x.t(it.name))} aria-label={`${x.ui("View photo", "फ़ोटो देखें")}: ${x.t(it.name)}`}><Photo src={it.images[0]} alt="" sizes="64px" slot={`item.${it.no}.photo`} /></button>
                  : <span className="asv-thumb asv-gap" aria-hidden="true" />
                : <span className="asv-no" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>}
              <div className="asv-main">
                {it.badge && <span className="asv-tag" data-slot={`item.${it.no}.badge`}>{x.t(it.badge)}</span>}
                <h3 className="asv-name" data-slot={`item.${it.no}.name`}>{x.t(it.name)}</h3>
                {it.desc && <p className="asv-desc" data-slot={`item.${it.no}.line`}>{x.t(it.desc)}</p>}
                {it.slug && x.goto && <a href={x.hrefFor(it.slug)} className="btn-link asv-details" onClick={(e) => { e.preventDefault(); x.goto!(it.slug!); }}>{x.ui("Details", "डिटेल")} <Icon name="arrow-right" /></a>}
              </div>
              {(it.price || canAsk) && (
                <div className="asv-end">
                  {it.price && <p className="asv-price" data-slot={`item.${it.no}.price`}>{it.price}{mrpShown(it) && <s>{it.mrp}</s>}</p>}
                  <div className="asv-acts"><CartAdd x={x} name={it.name} price={it.price} /><ItemAsk it={it} c={c} x={x} cls="btn-ghost asv-ask" /></div>
                </div>
              )}
            </article>
          );
        })}
      </div>
      {o.total > o.items.length && x.wa && (
        <p className="asv-more"><a href={x.waHref()} target="_blank" rel="noreferrer" className="btn-link" onClick={() => x.track("services-more")} data-slot="contact.whatsapp">{x.hi ? `और ${o.total - o.items.length} देखने के लिए पूछें` : `${o.total - o.items.length} more - ask us`} <Icon name="arrow-right" /></a></p>
      )}
    </Sec>
  );
}

/* ---------- gallery: one large tile and a ring of small ones ---------- */
export function GalleryMosaic({ c, x, index }: VariantProps) {
  // framesOf keeps the owner's "how many photos" (site.heads.gallery.count), the album photos past nine, captions and video marks.
  const fr = framesOf(c, x);
  if (!fr.length) return null;
  const urls = fr.map((f) => f.url);
  // One big tile plus a ring that fills a four-column grid with no hole (5 or 9 photos); fewer than five, an even grid with no big
  // tile. Photos past what is drawn: the last tile says "+N" and opens them all (bento's, which now draws as this one).
  const n = fr.length;
  const shown = n >= 9 ? 9 : n >= 5 ? 5 : n;
  const big = shown >= 5;
  const rest = n - shown;
  return (
    <Sec k="gallery" tone={index % 2 ? "alt" : "paper"} wide>
      <Head eyebrow={x.ui("Gallery", "फ़ोटो")} title={x.ui("A look inside", "एक झलक")} part="gallery" />
      <div className="agl" data-n={shown} data-big={big ? "" : undefined}>
        {fr.slice(0, shown).map((f, i) => {
          const last = rest > 0 && i === shown - 1;
          return (
            <FrameBtn
              key={f.url} f={f} i={i} urls={urls} x={x} name={c.name} cls={`agl-tile${big && i === 0 ? " agl-big" : ""}`}
              sizes={big && i === 0 ? "(min-width: 900px) 50vw, 100vw" : "(min-width: 900px) 25vw, 50vw"}
              label={last ? x.ui(`Open photo ${i + 1} of ${urls.length}: see all`, `फ़ोटो ${i + 1} / ${urls.length}: सब देखें`) : undefined}
            >
              {last && <span className="gx-more" aria-hidden="true">+{rest + 1}</span>}
            </FrameBtn>
          );
        })}
      </div>
    </Sec>
  );
}

/* ---------- proof: up to three reviews as quote cards ---------- */
/** A review's words; a long one is folded to eight lines with "Read more" (the whole text stays in the page). */
function ReviewText({ text, slot, x }: { text: string; slot: string; x: AdvCtx }) {
  const [open, setOpen] = useState(false);
  const long = Array.from(text).length > 320;
  return (
    <>
      <blockquote data-slot={slot} data-fold={long && !open ? "" : undefined}>{text}</blockquote>
      {long && <button type="button" className="adv-more apr-more" aria-expanded={open} onClick={() => setOpen((o) => !o)}>{open ? x.ui("Show less", "कम दिखाएँ") : x.ui("Read more", "पूरा पढ़ें")}</button>}
    </>
  );
}

export function ProofCards({ c, x, index }: VariantProps) {
  const avgOff = useSectionSet("proof")?.avg === "off";
  const r = c.reviews;
  // The average counts only reviews that carry a rating (an unrated one is not a 0), and shows from three of them, as AvgLine does.
  const rv = reviewsOf(c, x);
  return (
    <Sec k="proof" tone={index % 2 ? "alt" : "paper"} wide>
      <div className="apr-head">
        <Head eyebrow={x.ui("Reviews", "रिव्यू")} title={x.ui("What customers say", "ग्राहक क्या कहते हैं")} part="proof" />
        {rv.rated >= 3 && !avgOff && (
          <p className="apr-avg"><b>{rv.avg.toFixed(1)}</b><Stars n={rv.avg} size={16} /><span>{countLabel(x, rv.rated)}</span></p>
        )}
      </div>
      <div className="apr-grid">
        {r.items.map((q, i) => (
          <figure key={i} className="adv-card adv-lift apr-card" data-lead={i === 0 ? "" : undefined}>
            <span className="apr-qm" aria-hidden="true">&ldquo;</span>
            {!q.sample && q.rating >= 1 && <Stars n={q.rating} />}
            <ReviewText text={x.t(q.text)} slot={`review.${i + 1}.text`} x={x} />
            {q.name && <figcaption><Mono name={q.name} /><span data-slot={`review.${i + 1}.name`}>{x.t(q.name)}</span></figcaption>}
          </figure>
        ))}
      </div>
    </Sec>
  );
}

/* ---------- process: numbered steps in a row ---------- */
export function ProcessSteps({ c, x, index }: VariantProps) {
  return (
    <Sec k="process" tone={index % 2 ? "alt" : "paper"} wide>
      <Head eyebrow={x.ui("How it works", "कैसे काम करते हैं")} title={x.ui("Simple, in steps", "आसान, कुछ ही कदम में")} part="process" />
      <Seen><ol className="apc" data-n={Math.min(c.steps.length, 8)} style={{ ["--n" as string]: c.steps.length }}>
        {c.steps.map((s, i) => (
          <li key={i} style={{ ["--i" as string]: i }}><span className="apc-no">{String(i + 1).padStart(2, "0")}</span><i className="apc-dot" aria-hidden="true" /><h3 data-slot={`step.${i + 1}.name`}>{x.t(s.name)}</h3>{s.desc && <p data-slot={`step.${i + 1}.text`}>{x.t(s.desc)}</p>}</li>
        ))}
      </ol></Seen>
    </Sec>
  );
}

/* ---------- process: cards that stack as you scroll (owner, 16 Oct 2026) ---------- */
// Each step is a tall card that sticks under the header; the next one slides over it. Without sticky support, or on a short screen,
// they simply follow one another. Every card carries the step's own words: nothing is added.
export function ProcessStackCards({ c, x, index }: VariantProps) {
  return (
    <Sec k="process" tone={index % 2 ? "alt" : "paper"} wide>
      <div className="aps">
        <div className="aps-head"><Head eyebrow={x.ui("How it works", "कैसे काम करते हैं")} title={x.ui("From the first call to done", "पहली कॉल से काम पूरा होने तक")} part="process" /></div>
        <ol className="aps-list">
          {c.steps.map((s, i) => (
            <li key={i} className="aps-card" data-t={i % 3} style={{ ["--i" as string]: i }}>
              <span className="aps-no" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
              <div className="aps-tx"><h3 data-slot={`step.${i + 1}.name`}>{x.t(s.name)}</h3>{s.desc && <p data-slot={`step.${i + 1}.text`}>{x.t(s.desc)}</p>}</div>
              <span className="aps-of" aria-hidden="true">{i + 1} / {c.steps.length}</span>
            </li>
          ))}
        </ol>
      </div>
    </Sec>
  );
}

/* ---------- faq: questions that open ---------- */
export function FaqAccordion({ c, x, index }: VariantProps) {
  const askOff = useSectionSet("faq")?.ask === "off";
  return (
    <Sec k="faq" tone={index % 2 ? "alt" : "paper"} wide>
      <div className="afq">
        <div className="afq-side">
          <Head eyebrow="FAQ" title={x.ui("Questions, answered", "आपके सवाल, हमारे जवाब")} part="faq" />
          {(x.wa || x.phone) && !askOff && (
            <p className="afq-ask"><span data-ui="">{x.ui("Not here? Ask us directly.", "यहाँ नहीं मिला? सीधे पूछिए।")}</span>
              {x.wa
                ? <Btn kind="ghost" href={x.waHref()} external onClick={() => x.track("faq-ask")} slot="contact.whatsapp"><Icon name="whatsapp" /> {x.ui("Ask on WhatsApp", "WhatsApp पर पूछें")}</Btn>
                : <Btn kind="ghost" href={linkHref(x.phone!.type, x.phone!.value)} onClick={() => x.track("faq-call")} slot="contact.phone"><Icon name="phone" /> {x.ui("Call us", "कॉल करें")}</Btn>}
            </p>
          )}
        </div>
        <div className="afq-list">
          {c.faq.map((f, i) => (
            <details key={i}><summary><span className="afq-n" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span><span className="afq-q" data-slot={`faq.${i + 1}.q`}>{x.t(f.q)}</span><i className="afq-pm" aria-hidden="true" /></summary><p data-slot={`faq.${i + 1}.a`}>{x.t(f.a)}</p></details>
          ))}
        </div>
      </div>
    </Sec>
  );
}

/* ---------- visit: address, buttons and timings ---------- */
export function VisitSplit({ c, x, index }: VariantProps) {
  const today = useIst()?.day ?? null;   // India time, after mount (null on the server: no row marked)
  const v = c.visit; if (!v) return null;
  const at = today === null ? -1 : v.hours.findIndex((r) => daysOf(r.day)?.includes(today));
  const dir = v.mapUrl || (v.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(v.address)}` : "");
  return (
    <Sec k="visit" tone={index % 2 ? "alt" : "paper"} wide>
      <div className="avs" data-hours={v.hours.length > 0 ? "" : undefined}>
        <div>
          <Head eyebrow={x.ui("Visit us", "हमसे मिलें")} title={c.city ? (x.hi ? `${c.city} में हमसे मिलें` : `Find us in ${c.city}`) : x.ui("Come and see us", "आइए, मिलिए")} part="visit" />
          {v.hours.length > 0 && <p className="avs-live" data-slot="visit.hours"><LiveOpen rows={v.hours} hi={x.hi} /></p>}
          {v.address && <p className="avs-addr"><Icon name="pin" size={20} /><span data-slot="visit.address">{x.t(v.address)}</span></p>}
          <div className="adv-btn-row avs-btns">
            {dir && <Btn href={dir} external onClick={() => x.track("visit-directions")} slot="visit.map"><Icon name="directions" /> {x.ui("Get directions", "रास्ता देखें")}</Btn>}
            {x.phone && <Btn kind="ghost" href={linkHref(x.phone.type, x.phone.value)} onClick={() => x.track("visit-call")} slot="contact.phone"><Icon name="phone" /> {x.ui("Call", "कॉल करें")}</Btn>}
          </div>
        </div>
        {v.hours.length > 0 && (
          <div className="adv-card avs-hours">
            <p className="kicker" data-ui="">{x.ui("Timings", "समय")}</p>
            <table data-slot="visit.hours"><tbody>{v.hours.map((r, i) => <tr key={i} data-today={i === at ? "" : undefined}><td>{x.t(r.day)}{i === at && <small className="avs-today" data-ui="">{x.ui("Today", "आज")}</small>}</td><td>{x.t(r.time)}</td></tr>)}</tbody></table>
          </div>
        )}
      </div>
    </Sec>
  );
}

/* ---------- cta: the closing band — on paper, because the dark footer follows it (owner, 20 Oct 2026: ink on ink read as one slab) ---------- */
export function CtaBand({ c, x }: VariantProps) {
  // The owner's small label over the heading (site.heads.cta.kicker, Home only); the band has none of its own.
  const heads = useContext(HeadsCtx), home = useContext(HeadsHomeCtx);
  const kicker = home ? heads?.cta?.kicker : undefined;
  return (
    <Sec k="cta" tone="paper" wide>
      <div className="acb">
        <div>
          {kicker && <p className="kicker" data-slot="cta.kicker"><Own part="cta" f="kicker">{kicker}</Own></p>}
          <H2 slot="cta.title" className={kicker ? "mt-3" : ""}><Own part="cta" f="title">{x.ui("Talk to us today", "आज ही बात करें")}</Own></H2>
          {/* the tagline, else a sentence true for the contact there is (no "replies on WhatsApp" without WhatsApp) */}
          <p className="adv-lede" data-slot="cta.lede"><Own part="cta" f="line">{ctaLede(x)}</Own></p>
        </div>
        <div className="adv-btn-row">
          {x.wa && <Btn href={x.waHref()} external data-kind="whatsapp" onClick={() => x.track("cta-whatsapp")} slot="cta.action"><Icon name="whatsapp" /> {x.t(x.card.site?.hero?.ctaLabel || (c.hm.primary.kind === "whatsapp" ? c.hm.primary.label : x.ui("Chat on WhatsApp", "WhatsApp पर बात करें")))}</Btn>}
          {/* WhatsApp leads: the call is a quiet link beside it; a business with only a phone gets the call as the filled button */}
          {x.phone && (x.wa
            ? <Btn kind="link" href={linkHref(x.phone.type, x.phone.value)} onClick={() => x.track("cta-phone")} slot="contact.phone">{x.ui("Call", "कॉल करें")} <Icon name="arrow-right" /></Btn>
            : <Btn href={linkHref(x.phone.type, x.phone.value)} data-kind="phone" onClick={() => x.track("cta-phone")} slot="cta.action"><Icon name="phone" /> {x.ui("Call us", "कॉल करें")}</Btn>)}
        </div>
      </div>
    </Sec>
  );
}

/* ---------- footer: wordmark + blurb + QR, the ways to reach, the timings, the copyright line ---------- */
export function FooterColumns({ c, x }: VariantProps) {
  const { card } = x;
  const digits = (v: string) => (v ?? "").replace(/\D/g, "").slice(-10);
  const same = !!x.wa && !!x.phone && digits(x.wa.value) === digits(x.phone.value);
  const links = card.links.filter((l) => l.value.trim() && !(same && l.type === "phone"));
  const blurb = (card.tagline ?? "").trim() || cut(x.t((card.about ?? "").trim()).replace(/\s+/g, " "), 180);
  const v = c.visit;
  // The website's pages (owner, 20 Oct 2026: "footer me ek bhi link nahi"): the shell gives them; the editor's single-page preview has none.
  const pages = (x as { pages?: { list: { slug: string; href: string; label: string; role?: string; owner?: boolean }[] } }).pages?.list ?? [];
  const quick = pages.map((e) => ({ key: e.slug, href: e.href, label: e.role === "home" ? x.ui("Home", "होम") : e.owner ? x.t(e.label) : e.label }));
  return (
    <footer id="adv-footer" data-sec="footer" className="hero-dark aft">
      <div className="adv-wrap adv-wide aft-grid">
        <div>
          {c.hm.logo ? <Pic src={c.hm.logo} alt="" className="aft-logo" w={180} slot="header.logo" /> : <Wordmark name={x.t(c.name)} trade={x.t(c.trade)} lang={x.lang} className="aft-mark" />}
          <FootLine className="aft-blurb" blurb={blurb ? x.t(blurb) : ""} />
          {card.gstin?.trim() && <p className="aft-small mono">GSTIN {card.gstin.trim()}</p>}
          <div className="aft-qr" data-ui="">
            {x.qr && <Pic src={x.qr} alt="QR code" className="aft-qrimg" w={80} />}
            <div>
              {x.qr && <p className="aft-small">{x.t("Scan to open this site on your phone")}</p>}
              {x.shareUrl && <p className="aft-small mono">{x.shareUrl.replace(/^https?:\/\//, "")}</p>}
              <div className="adv-btn-row">
                <a href={`/c/${card.username}/vcf`} className="btn-ghost btn-xs" onClick={() => x.track("vcard")}><Download size={14} /> {x.t("Save contact")}</a>
                <a href="?view=card" className="btn-ghost btn-xs">{x.t("Digital card")}</a>
              </div>
            </div>
          </div>
        </div>
        {quick.length >= 2 && (
          <div>
            <p className="kicker" data-ui="">{x.ui("Explore", "देखें")}</p>
            <nav aria-label={x.ui("Pages", "पेज")}><ul className="aft-list">{quick.map((q, i) => <li key={q.key}><a href={q.href} data-slot={`footer.${i + 1}.link`}>{q.label}</a></li>)}</ul></nav>
          </div>
        )}
        <div>
          <p className="kicker" data-ui="">{x.t("Contact")}</p>
          <ul className="aft-list">
            {links.map((l, i) => (
              <li key={l.id} data-slot={l.type === "whatsapp" || l.type === "phone" || l.type === "email" || l.type === "website" ? `contact.${l.type}` : `contact.${i + 1}.link`}>
                {l.type === "upi"
                  // upi:// does nothing in a desktop browser: the ID is shown as text.
                  ? <span><LinkIcon type={l.type} className="h-4 w-4" /> {l.value}</span>
                  : <a href={l.type === "whatsapp" ? x.waHref() : linkHref(l.type, l.value)} target="_blank" rel="noreferrer" onClick={() => x.track(`footer-${l.type}`)}>
                    <LinkIcon type={l.type} className="h-4 w-4" /><span>{shownValue(l) || l.label}</span>{same && l.type === "whatsapp" && <small>· {x.t("WhatsApp & call")}</small>}
                  </a>}
              </li>
            ))}
          </ul>
        </div>
        {v && (v.address || v.hours.length > 0) && (
          <div>
            <p className="kicker" data-ui="">{x.ui("Visit us", "हमसे मिलें")}</p>
            {v.address && <p className="aft-addr" data-slot="visit.address">{x.t(v.address)}</p>}
            {v.hours.length > 0 && <table className="aft-hours" data-slot="visit.hours"><tbody>{v.hours.map((r, i) => <tr key={i}><td>{x.t(r.day)}</td><td>{x.t(r.time)}</td></tr>)}</tbody></table>}
          </div>
        )}
      </div>
      <div className="aft-legal-wrap">
        <div className="adv-wrap adv-wide aft-legal">
          <span data-ui="">© {new Date().getFullYear()} {x.t(c.name)}. {x.hi ? "सर्वाधिकार सुरक्षित।" : "All rights reserved."}</span>
          <SiteLegalLinks card={x.card} href={x.hrefFor} ui={x.ui} />
          {!x.brand?.hideBranding && <span className="ft-pow" data-ui="">Powered by <b>{x.brand ? x.brand.name : "Shubhora"}</b></span>}
        </div>
      </div>
    </footer>
  );
}

export const BASICS_CSS = `
.atr{border-block:1px solid var(--line);background:var(--paper)}
.atr-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0;list-style:none;margin:0 auto;padding-block:0}
.atr-list li{position:relative;display:flex;flex-direction:column;gap:.45rem;padding:clamp(1.4rem,4vw,2.4rem) var(--s4) clamp(1.4rem,4vw,2.4rem) 0;border-bottom:1px solid var(--line)}
.atr-list li:nth-child(even){padding-left:var(--s4);border-left:1px solid var(--line)}
.atr-list li:nth-last-child(-n+2){border-bottom:0}
.atr-no{font-style:normal;font-size:11px;font-weight:600;letter-spacing:.12em;color:var(--accent);font-variant-numeric:tabular-nums lining-nums}
.atr-num{font-family:var(--font-display);font-weight:var(--display-w);font-size:clamp(2rem,6.4vw,4.4rem);line-height:.98;letter-spacing:var(--display-tr);font-variant-numeric:lining-nums tabular-nums;color:var(--ink)}
.atr-list span:not(.atr-num){font-size:var(--t-meta);line-height:1.4;color:var(--muted)}
/* a long value ("Home delivery", "Since 2004") is set smaller than a short number, as the other trust designs do */
.atr-list li[data-l=m] .atr-num{font-size:clamp(1.6rem,4.4vw,3rem)}
.atr-list li[data-l=l] .atr-num{font-size:clamp(1.3rem,3vw,2rem);line-height:1.1}
/* 3 or 5 facts on a phone: the last runs across, so no empty cell is left; the one before it keeps its rule */
@media (max-width:767px){.atr-list li:last-child:nth-child(odd){grid-column:1/-1}.atr-list li:nth-last-child(2):nth-child(even){border-bottom:1px solid var(--line)}}
@media (min-width:768px){.atr-list{grid-template-columns:repeat(auto-fit,minmax(0,1fr))}.atr-list li,.atr-list li:nth-child(even){border-bottom:0;padding:clamp(1.8rem,3.4vw,2.8rem) var(--s5)}.atr-list li+li{border-left:1px solid var(--line)}.atr-list li:first-child{padding-left:0}}

.asv-grid{display:grid;gap:var(--gap);grid-template-columns:repeat(auto-fill,minmax(min(100%,260px),1fr))}
.asv-item{display:flex;flex-direction:column}
.asv-img{position:relative;display:block;aspect-ratio:4/5;padding:0;border:0;background:var(--paper-2);cursor:zoom-in;overflow:hidden}
.asv-img:disabled{cursor:default}
/* One column on a phone: a 4/5 photo made every card 800px tall (8 cards = 6,400px of scroll); a 4/3 frame keeps the card within one screen (16 Oct 2026 QA). */
@media (max-width:559px){.asv-img{aspect-ratio:4/3}}
.asv-badge{position:absolute;top:var(--s3);left:var(--s3);padding:.3em .75em;border-radius:var(--r-pill);background:var(--accent);color:var(--on-accent);font-size:12px;font-weight:600}
.asv-info{display:flex;flex-direction:column;gap:var(--s2);padding:var(--s4) var(--s4) var(--s5);flex:1}
.asv-name{font-family:var(--font-text);font-size:1.0625rem;font-weight:600;line-height:1.3}
.asv-desc{margin:0;font-size:var(--t-meta);line-height:1.5;color:var(--muted);display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.asv-foot{margin-top:auto;padding-top:var(--s3);display:flex;flex-direction:column;gap:var(--s2)}
.asv-price{margin:0;font-size:1.0625rem;font-weight:600;font-variant-numeric:tabular-nums lining-nums}.asv-price s{margin-left:.6em;font-weight:400;font-size:.85em;color:var(--muted)}
/* rows: services, and products with no photo at all - a small photo when there is one, the name and line, then the price and the ask */
.asv-rows{display:grid;gap:0 var(--s7);border-top:1px solid var(--line)}
.asv-row{display:grid;grid-template-columns:auto minmax(0,1fr);align-items:start;gap:var(--s3) var(--s4);padding:var(--s5) 0;border-bottom:1px solid var(--line)}
.asv-no{font-family:var(--font-display);font-size:1.5rem;line-height:1.1;color:var(--accent);min-width:2.2ch;font-variant-numeric:lining-nums}
.asv-thumb{display:block;width:64px;height:64px;padding:0;border:0;border-radius:var(--r-img);overflow:hidden;background:var(--paper-2);cursor:zoom-in}
.asv-gap{background:none;cursor:default}
.asv-main{display:flex;flex-direction:column;align-items:flex-start;gap:4px;min-width:0}
.asv-tag{padding:.15em .65em;border-radius:var(--r-pill);background:var(--accent-soft);color:var(--ink);font-size:12px;font-weight:600;line-height:1.4}
.asv-details{font-size:14px;min-height:40px}
.asv-end{grid-column:2;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--s2) var(--s4)}
.asv-acts{display:flex;flex-wrap:wrap;align-items:center;gap:var(--s2)}
.site[data-adv] .asv-ask{min-height:44px;padding:0 var(--s4);font-size:14px}
.asv-more{margin:var(--s5) 0 0}
@media (min-width:560px){.asv-row{grid-template-columns:auto minmax(0,1fr) auto;align-items:center}.asv-end{grid-column:auto;flex-direction:column;align-items:flex-end;text-align:right}}
@media (min-width:900px){.asv-rows{grid-template-columns:1fr 1fr}}

.agl{display:grid;gap:var(--s2);grid-template-columns:repeat(2,minmax(0,1fr))}
.agl-tile{position:relative;padding:0;border:0;overflow:hidden;aspect-ratio:1;border-radius:var(--r-img);background:var(--paper-2);cursor:zoom-in;color:var(--hero-text);font:inherit}
.agl-tile.agl-big{grid-column:span 2;aspect-ratio:16/10}
/* the tiles are FrameBtn (proof.tsx .gx-tile): the caption (.gx-cap), a video's play mark and the "+N" (.gx-more) come from there */
@media (max-width:899px){.agl[data-n="3"] .agl-tile:last-child{grid-column:span 2;aspect-ratio:16/10}}
@media (min-width:900px){.agl{grid-template-columns:repeat(4,minmax(0,1fr));gap:var(--s3)}.agl[data-n="3"]{grid-template-columns:repeat(3,minmax(0,1fr))}.agl-tile.agl-big{grid-column:span 2;grid-row:span 2;aspect-ratio:auto;min-height:0}.agl-tile.agl-big .adv-photo{position:absolute;inset:0}.agl:not([data-big]) .agl-tile{aspect-ratio:4/5}}

.apr-head{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:var(--s5)}
.apr-avg{display:flex;align-items:center;gap:var(--s3);margin:0 0 clamp(2rem,5vw,3.5rem);font-size:var(--t-meta);color:var(--muted)}
.apr-avg b{font-family:var(--font-display);font-weight:var(--display-w);font-size:clamp(2.2rem,5vw,3.4rem);line-height:1;color:var(--ink)}
.apr-grid{display:grid;gap:var(--gap);grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr))}
.apr-grid:not(:has(>:nth-child(2))){max-width:44rem}
.apr-card blockquote[data-fold]{display:-webkit-box;-webkit-line-clamp:8;-webkit-box-orient:vertical;overflow:hidden}
.apr-more{align-self:flex-start;min-height:44px;margin:calc(var(--s4) * -.5) 0 0}
.apr-card{position:relative;margin:0;padding:var(--s5);display:flex;flex-direction:column;gap:var(--s4);overflow:hidden;border-top:3px solid var(--accent)}
.apr-qm{position:absolute;top:-.05em;right:.15em;font-family:var(--font-display);font-size:6.5rem;line-height:1;color:var(--accent);opacity:.14;pointer-events:none}
.apr-card blockquote{margin:0;font-family:var(--font-display);font-weight:400;font-size:clamp(1.1rem,2vw,1.35rem);line-height:1.4;text-wrap:pretty}
.apr-card[data-lead] blockquote{font-size:clamp(1.2rem,2.3vw,1.55rem)}
.site:lang(hi) .apr-card blockquote{line-height:1.6}
.apr-card figcaption{margin-top:auto;display:flex;align-items:center;gap:var(--s3);font-size:var(--t-meta);font-weight:600;color:var(--muted)}
@media (min-width:900px){.apr-grid:has(.apr-card:nth-child(3)){grid-template-columns:1.25fr 1fr 1fr}}

/* columns by the number of steps, so 5 or 6 never leave one alone on a row: 2-4 in one row, 5-6 in threes, 7-8 in fours */
.apc{display:grid;gap:var(--s6) var(--gap);list-style:none;margin:0;padding:0;grid-template-columns:minmax(0,1fr);counter-reset:apc}
@media (min-width:640px){.apc{grid-template-columns:repeat(2,minmax(0,1fr))}.apc[data-n="3"]{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media (min-width:640px) and (max-width:899px){.apc:not([data-n="3"]) li:last-child:nth-child(odd){grid-column:1/-1}}
@media (min-width:900px){.apc[data-n="4"],.apc[data-n="7"],.apc[data-n="8"]{grid-template-columns:repeat(4,minmax(0,1fr))}.apc[data-n="5"],.apc[data-n="6"]{grid-template-columns:repeat(3,minmax(0,1fr))}}
.apc li{position:relative;padding-top:var(--s5);border-top:1px solid var(--line)}
.apc-dot{position:absolute;top:-6px;left:0;width:11px;height:11px;border-radius:50%;background:var(--accent);box-shadow:0 0 0 5px var(--paper)}
.adv-sec[data-tone=alt] .apc-dot{box-shadow:0 0 0 5px var(--paper-2)}
.apc-no{display:block;font-family:var(--font-display);font-weight:var(--display-w);font-size:clamp(3rem,7vw,5.2rem);line-height:.9;letter-spacing:var(--display-tr);color:color-mix(in srgb,var(--accent) 14%,transparent);-webkit-text-stroke:1.2px var(--accent);font-variant-numeric:lining-nums}
.apc h3{margin-top:var(--s4);font-family:var(--font-text);font-size:1.125rem;font-weight:600;line-height:1.3}
.apc p{margin:var(--s2) 0 0;font-size:var(--t-body);line-height:1.6;color:var(--muted)}
@media (prefers-reduced-motion:no-preference){[data-arm]:not([data-seen]) .apc li{opacity:0;transform:translateY(22px)}.site[data-adv]:not([data-motion=none]) [data-arm] .apc li{transition:opacity .8s cubic-bezier(.2,.7,.2,1) calc(var(--i,0)*110ms),transform .8s cubic-bezier(.2,.7,.2,1) calc(var(--i,0)*110ms)}}

/* process: stacking cards */
.aps{display:grid;gap:var(--s6)}
.aps-list{list-style:none;margin:0;padding:0;display:grid;gap:var(--s4)}
.aps-card{position:sticky;top:calc(76px + var(--i,0) * 14px);display:grid;grid-template-columns:auto 1fr;gap:var(--s3) var(--s5);align-items:start;min-height:clamp(11rem,34vw,16rem);padding:clamp(1.25rem,4vw,2.75rem);border-radius:var(--r-tile);background:var(--paper-2);border:1px solid var(--line);box-shadow:0 -8px 24px rgb(0 0 0/.06)}
.adv-sec[data-tone=alt] .aps-card{background:var(--paper)}
.aps-card[data-t="1"]{background:var(--accent-soft)}
.aps .aps-card[data-t="2"]{background:var(--hero-ink);color:var(--hero-text);border-color:transparent}
.aps-card[data-t="2"] .aps-tx p,.aps-card[data-t="2"] .aps-of{color:var(--hero-muted)}
.aps-no{font-family:var(--font-display);font-weight:var(--display-w);font-size:clamp(3.4rem,13vw,8rem);line-height:.82;letter-spacing:var(--display-tr);color:var(--accent);font-variant-numeric:lining-nums}
.aps-card[data-t="2"] .aps-no{color:color-mix(in srgb,var(--accent) 55%,var(--hero-text))}
.aps-tx h3{font-family:var(--font-display);font-weight:var(--display-w);font-size:clamp(1.4rem,3.4vw,2.4rem);line-height:1.1;letter-spacing:var(--display-tr)}
.site:lang(hi) .aps-tx h3{line-height:1.35;letter-spacing:0;font-weight:var(--display-w-hi)}
.aps-tx p{margin:var(--s3) 0 0;max-width:46ch;font-size:var(--t-body);line-height:1.55;color:var(--muted)}
.aps-of{grid-column:1 / -1;align-self:end;font-size:12px;font-weight:600;letter-spacing:.1em;color:var(--muted);font-variant-numeric:tabular-nums lining-nums}
@media (min-width:900px){.aps{grid-template-columns:minmax(0,4fr) minmax(0,8fr);gap:clamp(2rem,6vw,5rem);align-items:start}.aps-head{position:sticky;top:96px}.aps-card{top:calc(92px + var(--i,0) * 18px);column-gap:clamp(1.5rem,4vw,3rem)}.aps-of{display:none}}
@media (max-height:520px){.aps-card{position:static}}
@media (prefers-reduced-motion:reduce){.aps-card{position:static}}

.afq{display:grid;gap:clamp(1.5rem,4vw,2.5rem)}
.afq-ask{display:grid;gap:var(--s3);justify-items:start;margin:var(--s6) 0 0;font-size:var(--t-meta);color:var(--muted)}
.afq-list{border-top:1px solid var(--ink)}
.afq details{border-bottom:1px solid var(--line)}
.afq summary{display:grid;grid-template-columns:2.2rem 1fr auto;align-items:baseline;gap:var(--s3);cursor:pointer;list-style:none;padding:var(--s5) 0;font-size:clamp(1.05rem,2vw,1.3rem);font-weight:600;line-height:1.35}
.site${INDIC} .afq summary{line-height:1.55}
.afq summary::-webkit-details-marker{display:none}
.afq summary:hover .afq-q{color:var(--accent)}
.afq-n{font-size:12px;font-weight:600;letter-spacing:.1em;color:var(--accent);font-variant-numeric:tabular-nums lining-nums}
.afq-pm{position:relative;align-self:center;width:18px;height:18px}
.afq-pm::before,.afq-pm::after{content:"";position:absolute;left:0;right:0;top:50%;height:2px;margin-top:-1px;background:currentColor;transition:transform .3s}
.afq-pm::after{transform:rotate(90deg)}.afq details[open] .afq-pm::after{transform:rotate(0)}
.afq details p{margin:0;padding:0 0 var(--s5) calc(2.2rem + var(--s3));font-size:var(--t-body);line-height:var(--body-lh);color:var(--muted);max-width:65ch}
@media (min-width:900px){.afq{grid-template-columns:minmax(0,4fr) minmax(0,7fr);gap:clamp(2.5rem,6vw,5rem);align-items:start}.afq-side{position:sticky;top:96px}}

.avs{display:grid;gap:clamp(2rem,5vw,3.5rem);align-items:start}
.avs-live{margin:0 0 var(--s4)}
.avs-addr{display:flex;gap:var(--s3);align-items:flex-start;margin:0 0 var(--s5);font-size:var(--t-sub);line-height:1.5}.avs-addr svg{flex:none;margin-top:.2em;color:var(--accent)}
.avs-hours{padding:var(--s5)}
.avs-hours table,.aft-hours{width:100%;border-collapse:collapse;margin-top:var(--s3);font-size:var(--t-meta)}
.avs-hours td{padding:.55rem 0;border-bottom:1px solid var(--line)}.avs-hours tr:last-child td{border-bottom:0}.avs-hours td+td{text-align:right;font-variant-numeric:tabular-nums}
/* today's row (India time) stands out; without timings the section is one column, no empty half */
.avs-hours tr[data-today] td{font-weight:600;color:var(--ink)}
.avs-hours tr[data-today] td:first-child{box-shadow:inset 3px 0 0 var(--accent);padding-left:.7rem}
.avs-today{margin-left:.5em;padding:.1em .55em;border-radius:var(--r-pill);background:var(--accent-soft);color:var(--ink);font-size:13px;font-weight:600}
@media (min-width:900px){.avs[data-hours]{grid-template-columns:1.1fr .9fr}}

.acb{display:grid;gap:var(--s6);align-items:end}
.acb .adv-lede{max-width:40ch}
@media (min-width:900px){.acb{grid-template-columns:1fr auto}}

.aft{padding-top:clamp(3rem,7vw,5rem);border-top:1px solid var(--hero-line)}
.aft-grid{display:grid;gap:var(--s7);font-size:var(--t-meta)}
.aft-logo{height:40px;width:auto;max-width:180px;object-fit:contain;background:rgb(255 255 255/.9);border-radius:var(--r-img);padding:4px;margin-bottom:var(--s4)}
.aft .aft-mark{font-size:19px}
.aft-blurb{margin:var(--s4) 0 0;max-width:34rem;line-height:1.6;color:var(--hero-muted)}
.aft-small{margin:var(--s2) 0 0;font-size:12px;color:var(--hero-muted);overflow-wrap:anywhere}
.aft-qr{display:flex;align-items:flex-start;gap:var(--s4);margin-top:var(--s5)}.aft-qr>div{min-width:0}
.aft-qrimg{height:80px;width:80px;border-radius:var(--r-img);background:#fff;padding:6px}
.aft-list{list-style:none;margin:var(--s4) 0 0;padding:0;display:grid;gap:var(--s3)}
.aft-list a,.aft-list span{display:inline-flex;align-items:center;gap:var(--s2);color:inherit;text-decoration:none;opacity:.88;max-width:100%}.aft-list a:hover{opacity:1}
.aft-list small{opacity:.65}
@media (max-width:767px){.aft-list a{min-height:40px}}
.aft-addr{margin:var(--s4) 0 0;line-height:1.6;opacity:.88}
.aft-hours td{padding:.2rem 0;opacity:.88}.aft-hours td+td{text-align:right}
.aft-legal-wrap{margin-top:clamp(2rem,5vw,3.5rem);border-top:1px solid var(--hero-line)}
/* the room under the last line for the phone's bottom bar: the same as close.tsx .ft-legal; once only when the install band follows */
.aft-legal{display:flex;flex-wrap:wrap;justify-content:space-between;gap:var(--s2);padding-block:var(--s4) calc(52px + env(safe-area-inset-bottom) + 12px);font-size:12px;color:var(--hero-muted)}
@media (min-width:1100px){.aft-legal{padding-bottom:var(--s4)}}
.site[data-adv]:has(.adv-app) .aft-legal{padding-bottom:var(--s4)}
/* no phone bar drawn (no phone and no WhatsApp): no room kept for it */
.site[data-adv]:not(:has(.nv-bar)) .aft-legal{padding-bottom:var(--s4)}
@media (min-width:768px){.aft-grid{grid-template-columns:1.3fr 1fr 1fr}.aft-grid:has(nav){grid-template-columns:1.3fr .8fr 1fr 1fr}}
/* "Columns" was the same picture as the "Big footer" (review, 24 Nov 2026). Its own shape on a wide screen: the name, the line and the
   QR as one band across the top, then equal columns under it, ruled apart. */
@media (min-width:900px){
.aft-grid,.aft-grid:has(nav){grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--s6) 0}
.aft-grid:has(nav){grid-template-columns:repeat(3,minmax(0,1fr))}
.aft-grid>div:first-child{grid-column:1/-1;display:grid;grid-template-columns:minmax(0,1fr) auto;column-gap:var(--s7);align-items:start;padding-bottom:var(--s6);border-bottom:1px solid var(--hero-line)}
.aft-grid>div:first-child>*{grid-column:1}
.aft-grid>div:first-child>.aft-qr{grid-column:2;grid-row:1/span 4;margin-top:0;align-self:center}
.aft-grid>div:not(:first-child){padding-left:var(--s6);border-left:1px solid var(--hero-line)}
.aft-grid>div:nth-child(2){padding-left:0;border-left:0}
}
`;
