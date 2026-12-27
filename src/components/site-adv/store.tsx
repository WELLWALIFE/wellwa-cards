"use client";
// Advanced-site variants for a FASHION STORE (owner, 17 Nov 2026: "ye corporate style hai, lehenga chunne wali website nahi").
// Drawn after how wedding-wear stores are laid out: photographs lead, words are few, small spaced capitals, centred heads.
//   trust:usp-bar          one hairline row of the owner's short facilities, small capitals, no boxes
//   gallery:portrait-row   tall portrait photographs four across, the owner's captions, "+N" when there are more
//   process:atelier-band   one photograph edge to edge, "book your appointment", the steps with their lines, one button
//   faq:fold               "good to know": a narrow centred fold of five questions, the rest behind "More questions"
// Slot names (lib/site-slots.ts; `data-slot`, lists numbered from 1): each variant names its words after its own section's PART —
// `trust.<n>.item`, `gallery.title` + `gallery.<n>.photo`, `process.photo / .title / .action` + `step.<n>.name / .text`,
// `faq.title` + `faq.<n>.q / .a`. The heads are the shared Head, so the owner's own label / heading / line (site.heads) show.
import { useState } from "react";
import { Icon } from "@/components/site-icons";
import { linkHref } from "@/components/link-icon";
import { Head, Photo, Sec, sparePhoto, useSectionSet, type VariantProps } from "@/components/site-adv/shared";
import { INDIC } from "@/components/site-adv/theme";
import { FrameBtn, framesOf } from "@/components/site-adv/proof";

export function TrustUspBar({ c, x }: VariantProps) {
  // A fact standing in reads "Since 2004 · 22 years of trust", not one run-on line.
  const items = (c.highlights.length >= 2 ? c.highlights : c.facts.map((f) => [f.value, f.label].map((s) => (s ?? "").trim()).filter(Boolean).join(" · "))).filter(Boolean).slice(0, 4);
  if (items.length < 2) return null;
  return (
    <section id="adv-trust" data-sec="trust" data-reveal className="sub-bar" aria-label={x.ui("At a glance", "एक नज़र में")}>
      <ul className="adv-wrap adv-wide sub-list">{items.map((s, i) => <li key={i} data-slot={c.highlights.length >= 2 ? `about.${i + 1}.point` : `trust.${i + 1}.item`}>{x.t(s)}</li>)}</ul>
    </section>
  );
}

export function GalleryPortraitRow({ c, x, index }: VariantProps) {
  // framesOf keeps the owner's "how many photos" (site.heads.gallery.count). Full rows only (owner's demo, 17 Nov 2026: six photos
  // left a half-empty second row): 8 in fours, 6 in threes, else 4, 3 or 2; photos past those, a "+N" on the last tile.
  const fr = framesOf(c, x);
  const n0 = fr.length;
  const g = fr.slice(0, n0 >= 8 ? 8 : n0 >= 6 ? 6 : n0 >= 4 ? 4 : n0);
  if (g.length < 2) return null;
  const urls = fr.map((p) => p.url);
  const rest = n0 - g.length;
  return (
    <Sec k="gallery" tone={index % 2 ? "alt" : "paper"} wide className="spr">
      <Head part="gallery" align="center" className="st-head" title={x.ui("A closer look", "एक नज़दीकी झलक")} />
      <ul className="spr-row" data-n={g.length === 6 ? 3 : g.length >= 4 ? 4 : g.length}>
        {g.map((p, i) => {
          const last = rest > 0 && i === g.length - 1;
          return (
            <li key={p.url}>
              <FrameBtn f={p} i={i} urls={urls} x={x} name={c.name} cls="spr-tile" sizes="(min-width: 768px) 25vw, 50vw"
                label={last ? x.ui(`Open photo ${i + 1} of ${urls.length}: see all`, `फ़ोटो ${i + 1} / ${urls.length}: सब देखें`) : undefined}>
                {last && <span className="gx-more" aria-hidden="true">+{rest + 1}</span>}
              </FrameBtn>
            </li>
          );
        })}
      </ul>
    </Sec>
  );
}

export function ProcessAtelierBand({ c, x }: VariantProps) {
  const wa = !!x.wa;
  if (!c.steps.length && !wa && !x.phone) return null;
  const photo = sparePhoto(c, "process");
  const href = wa
    ? x.waHref(x.hi ? `नमस्ते ${c.name}, मुझे अपॉइंटमेंट बुक करना है` : `Hi ${c.name}, I'd like to book an appointment`)
    : x.phone ? linkHref(x.phone.type, x.phone.value) : "";
  return (
    <section id="adv-process" data-sec="process" data-reveal className="sab hero-dark" data-photo={photo ? "" : undefined}>
      {photo && <div className="sab-photo"><Photo src={photo} alt="" sizes="100vw" slot="process.photo" /></div>}
      <div className="adv-wrap sab-inner">
        {/* the owner's small label / heading / line for this section (site.heads.process), else the design's own words */}
        <Head part="process" align="center" className="sab-head" title={x.ui("Book your appointment", "अपॉइंटमेंट बुक करें")} />
        {c.steps.length > 0 && (
          <ol className="sab-steps" data-n={Math.min(c.steps.length, 6)}>
            {c.steps.slice(0, 6).map((s, i) => (
              <li key={i}><b data-slot={`step.${i + 1}.name`}>{x.t(s.name)}</b>{s.desc && <span data-slot={`step.${i + 1}.text`}>{x.t(s.desc)}</span>}</li>
            ))}
          </ol>
        )}
        {href && (
          <a href={href} {...(wa ? { target: "_blank", rel: "noreferrer" } : {})} className="sab-btn" data-slot="process.action" onClick={() => x.track(wa ? "appointment-wa" : "appointment-call")}>
            <Icon name={wa ? "whatsapp" : "phone"} size={16} />{wa ? x.ui("Book on WhatsApp", "WhatsApp पर बुक करें") : x.ui("Call to book", "कॉल करके बुक करें")}
          </a>
        )}
      </div>
    </section>
  );
}

export function FaqFold({ c, x, index }: VariantProps) {
  const [all, setAll] = useState(false);
  const askOff = useSectionSet("faq")?.ask === "off";   // the owner switched the "ask us" button off (site.heads.faq.ask)
  if (!c.faq.length) return null;
  // Five questions show; the rest stay in the page behind "More questions" (never dropped).
  const more = c.faq.length - 5;
  return (
    <Sec k="faq" tone={index % 2 ? "alt" : "paper"} className="sfq">
      <Head part="faq" align="center" className="st-head" title={x.ui("Good to know", "जानने लायक़")} />
      <div className="sfq-list">
        {c.faq.map((f, i) => (
          <details key={i} hidden={i >= 5 && !all}><summary><span data-slot={`faq.${i + 1}.q`}>{x.t(f.q)}</span><i aria-hidden="true" /></summary><p data-slot={`faq.${i + 1}.a`}>{x.t(f.a)}</p></details>
        ))}
      </div>
      {more > 0 && !all && <p className="sfq-more"><button type="button" className="adv-more" onClick={() => setAll(true)}>{x.hi ? `और सवाल (${more})` : `More questions (${more})`}</button></p>}
      {!askOff && (x.wa || x.phone) && (
        <p className="sfq-ask">
          {x.wa
            ? <a href={x.waHref()} target="_blank" rel="noreferrer" className="btn-link" data-slot="contact.whatsapp" onClick={() => x.track("faq-ask")}>{x.ui("Ask us anything on WhatsApp", "WhatsApp पर कुछ भी पूछिए")} <Icon name="arrow-right" size={16} /></a>
            : <a href={linkHref(x.phone!.type, x.phone!.value)} className="btn-link" data-slot="contact.phone" onClick={() => x.track("faq-call")}>{x.ui("Call us with any question", "कोई भी सवाल हो, कॉल करें")} <Icon name="arrow-right" size={16} /></a>}
        </p>
      )}
    </Sec>
  );
}

export const STORE_CSS = `
/* .st-h: the plain store head catalog.tsx still draws (lookbook, edit-tiles) */
.st-h{font-size:clamp(1.05rem,2vw,1.4rem)!important;letter-spacing:.24em;text-transform:uppercase;font-weight:500!important;text-align:center;line-height:1.4;margin:0 0 clamp(1.6rem,4vw,2.6rem)!important}
.site:lang(hi) .st-h{letter-spacing:0;font-size:clamp(1.3rem,2.6vw,1.7rem)!important}
/* the store's centred head in small spaced capitals; it is the shared Head, so the owner's own label / heading / line show */
.st-head{margin-bottom:clamp(1.6rem,4vw,2.6rem)}
.site[data-adv] .st-head .adv-h2{font-size:clamp(1.05rem,2vw,1.4rem);letter-spacing:.24em;text-transform:uppercase;font-weight:500;line-height:1.4}
.site[data-adv]${INDIC} .st-head .adv-h2{letter-spacing:0;text-transform:none;font-size:clamp(1.3rem,2.6vw,1.7rem)}
.sub-bar{border-block:1px solid var(--line);background:var(--paper)}
.sub-list{list-style:none;margin:0 auto;display:flex;flex-wrap:wrap;justify-content:center;gap:.5rem 2.2rem;padding-block:.95rem}
/* readable on a phone (13px at least) and a long fact wraps, centred, instead of running off the screen */
.sub-list li{font-size:13px;letter-spacing:.14em;text-transform:uppercase;color:var(--muted);font-weight:500;white-space:normal;text-align:center;max-width:100%}
.site${INDIC} .sub-list li{letter-spacing:0;text-transform:none;font-size:14px}
.spr-row{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(2,1fr);gap:10px}
.spr-row[data-n="3"]{grid-template-columns:repeat(3,1fr)}
.spr-tile{aspect-ratio:3/4}
@media (min-width:768px){.spr-row{grid-template-columns:repeat(4,1fr);gap:16px}.spr-row[data-n="3"]{grid-template-columns:repeat(3,1fr)}.spr-row[data-n="2"]{grid-template-columns:repeat(2,1fr);max-width:820px;margin-inline:auto}}
/* the booking band: tall over a photo; without one, as tall as its words */
.sab{position:relative;display:grid;place-items:center;min-height:0;background:var(--hero-ink);color:#fff;overflow:hidden;text-align:center}
.sab[data-photo]{min-height:clamp(340px,52vw,560px)}
.sab-photo{position:absolute;inset:0}
.sab-photo::after{content:"";position:absolute;inset:0;background:rgba(12,8,6,.5)}
.sab-inner{position:relative;z-index:1;display:grid;justify-items:center;gap:1rem;padding-block:3rem}
.sab .adv-head{margin-bottom:0}
.site[data-adv] .sab-head .adv-h2{font-size:clamp(1.3rem,3vw,2.1rem);letter-spacing:.2em;text-transform:uppercase;font-weight:500;color:#fff;line-height:1.3}
.site[data-adv]${INDIC} .sab-head .adv-h2{letter-spacing:0;text-transform:none}
.sab-head .adv-lede{color:rgba(255,255,255,.86)}
.sab-steps{list-style:none;margin:0;padding:0;display:grid;gap:var(--s4) var(--s5);width:100%;max-width:60rem;grid-template-columns:minmax(0,1fr)}
.sab-steps li{display:grid;gap:.3rem;justify-items:center}
.sab-steps b{font-size:15px;font-weight:600;color:#fff;line-height:1.35}
.sab-steps span{font-size:14px;line-height:1.55;color:rgba(255,255,255,.82);max-width:36ch}
@media (min-width:640px){.sab-steps{grid-template-columns:repeat(2,minmax(0,1fr))}.sab-steps[data-n="1"]{grid-template-columns:minmax(0,1fr)}.sab-steps[data-n="3"]{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media (min-width:900px){.sab-steps[data-n="4"]{grid-template-columns:repeat(4,minmax(0,1fr))}.sab-steps[data-n="5"],.sab-steps[data-n="6"]{grid-template-columns:repeat(3,minmax(0,1fr))}}
.sab-btn{display:inline-flex;align-items:center;gap:.55em;min-height:46px;padding:0 1.7rem;margin-top:.4rem;background:#fff;color:#141414;font-size:13px;letter-spacing:.16em;text-transform:uppercase;font-weight:600;text-decoration:none;border-radius:var(--r-ctl)}
.site:lang(hi) .sab-btn{letter-spacing:0;font-size:14px}
.sfq .adv-wrap{max-width:760px}
.sfq-list{border-top:1px solid var(--line)}
.sfq-list details{border-bottom:1px solid var(--line)}
.sfq-list summary{display:flex;align-items:center;justify-content:space-between;gap:1rem;padding:1.05rem 0;cursor:pointer;list-style:none;font-size:15px;font-weight:500;color:var(--ink)}
.sfq-list summary::-webkit-details-marker{display:none}
.sfq-list summary i{flex:none;width:11px;height:11px;border-right:1.5px solid var(--muted);border-bottom:1.5px solid var(--muted);transform:rotate(45deg);transition:transform .25s;margin-right:4px}
.sfq-list details[open] summary i{transform:rotate(225deg)}
.sfq-list p{margin:0 0 1.1rem;font-size:14.5px;line-height:1.7;color:var(--muted);max-width:62ch}
.sfq-more{text-align:center;margin:1rem 0 0}.sfq-more .adv-more{min-height:44px}
.sfq-ask{text-align:center;margin:1.6rem 0 0}
`;
