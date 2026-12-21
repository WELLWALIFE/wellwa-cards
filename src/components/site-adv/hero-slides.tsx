"use client";
// The Premium website's sliding top (owner, 23 Oct 2026: "ek se zyada banner, jo auto slide ho, sab par alag heading"): the hero the
// design chose, drawn once per banner (site.hero.slides) with that banner's big line, small line and picture, stacked in one place
// and switched every few seconds. Dots to pick one; it pauses while the visitor's focus is on it or a finger has just touched it; no
// auto-play for visitors who ask for reduced motion. Hidden banners are inert for screen readers and the keyboard.
import { createElement, useEffect, useRef, useState, type ComponentType, type PointerEvent as RPointerEvent } from "react";
import type { HeroSlide } from "@/lib/types";
import type { SiteContent } from "@/components/site-adv/content";
import type { VariantProps } from "@/components/site-adv/shared";
import { HeroSlideCtx } from "@/components/site-adv/heroes";

const EVERY_MS = 5500;
/** A finger on the banner holds it this long after the last touch (a reader on a phone lost the words after 5.5s). */
const TOUCH_HOLD_MS = 12000;
/** The tops whose picture sits on the right or fills the screen: the app cards float over the picture there. Others (big type, a collage,
 *  a pinned story) have no clear photo to float over, and the cards landed on empty paper or on other photos (20 Nov 2026). */
// Cards only where they sit on the picture's frame (12-design review, 21 Nov 2026: on the cinematic and the slanted tops they
// competed with the headline). Not the glass card (16 Dec 2026: the second card landed on its buttons).
const CHIP_TOPS = new Set(["storefront"]);

/** The content one banner shows: its words, and its picture when it has one (else the hero's own). */
function contentFor(c: SiteContent, s: HeroSlide, kinds: Record<string, string> = {}): SiteContent {
  const photo = s.imageUrl
    ? { src: s.imageUrl, focus: s.focus || "50% 50%", bright: false, dark: true, ...(c.hm.photo && c.hm.photo.src === s.imageUrl ? { focus: s.focusOwn && s.focus ? s.focus : c.hm.photo.focus, lqip: c.hm.photo.lqip, bright: c.hm.photo.bright, dark: c.hm.photo.dark, ...(c.hm.photo.phone ? { phone: c.hm.photo.phone } : {}) } : {}) }
    : c.hm.photo;
  // A printed poster (site.photoKinds) is drawn whole (site-smart.tsx HeroPhoto): its own words are not cut off at the top or the sides.
  const drawn = photo && s.imageUrl ? { ...photo, whole: kinds[s.imageUrl] === "poster" } : photo;
  return { ...c, hm: { ...c.hm, headline: s.headline || c.hm.headline, sub: s.sub ?? c.hm.sub, ...(drawn ? { photo: drawn } : {}), ...(s.imageUrl ? { clip: undefined } : {}) } };
}

export function HeroSlides({ Hero, slides, every = EVERY_MS, attrsFor, ...p }: VariantProps & { Hero: ComponentType<VariantProps>; slides: HeroSlide[]; /** Milliseconds on each banner (the owner's, site.banner.speed); 0 = they change only when tapped. */ every?: number;
  /** The owner's banner settings for ONE banner (lib/site-banner.ts slideAttrs): each banner is its own .adv-bn, so one can keep its words left and the next right. null = nothing set, drawn as before. */
  attrsFor?: (s: HeroSlide) => Record<string, string> | null }) {
  const [at, setAt] = useState(0);
  const [hold, setHold] = useState(false);
  const [touched, setTouched] = useState(false);
  const touchT = useRef<number | undefined>(undefined);
  const n = slides.length;
  useEffect(() => {
    if (hold || touched || n < 2 || every <= 0) return;
    let reduce = false;
    try { reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { /* old browser */ }
    // The banners turn on every design (owner, 21 Nov 2026: "1 per hi ruka hua hai"): a design without motion still has three banners to
    // show. Only a visitor who asks for less motion keeps the first one.
    if (reduce) return;
    const t = setInterval(() => setAt((i) => (i + 1) % n), every);
    return () => clearInterval(t);
  }, [hold, touched, n, every]);
  useEffect(() => () => window.clearTimeout(touchT.current), []);
  // The editor's window: "show banner N" (the one being edited) — it comes up and stays, instead of sliding away while it is worked on.
  useEffect(() => {
    const on = (e: Event) => { const i = Number((e as CustomEvent).detail); if (Number.isInteger(i) && i >= 0 && i < n) { setAt(i); setHold(true); } };
    window.addEventListener("adv-slide", on);
    return () => window.removeEventListener("adv-slide", on);
  }, [n]);
  /** A finger (not a mouse: a resting mouse held it for good, 21 Nov 2026) holds the banner for a while after the last touch. */
  const onTouch = (e: RPointerEvent) => {
    if (e.pointerType === "mouse") return;
    setTouched(true);
    window.clearTimeout(touchT.current);
    touchT.current = window.setTimeout(() => setTouched(false), TOUCH_HOLD_MS);
  };
  return (
    // One column exactly as wide as the page (minmax(0, 1fr)): an auto column grew to a wide hero's content and pushed its words and
    // picture far off the right edge, so the top looked empty (found on a new design, 25 Oct 2026). Held only while the keyboard is
    // inside it: a resting mouse over a full-screen banner held it on the first one for good (21 Nov 2026).
    <div className="adv-slides" data-n={n > 1 ? n : undefined} style={{ position: "relative", display: "grid", gridTemplateColumns: "minmax(0, 1fr)", width: "100%" }}
      onFocusCapture={() => setHold(true)} onBlurCapture={() => setHold(false)} onPointerDownCapture={onTouch}>
      {slides.map((s, i) => { const bn = attrsFor?.(s) ?? null; return (
        <div key={i} data-slide="" {...(bn ? { className: "adv-bn", ...bn } : {})} aria-hidden={i !== at} inert={i !== at}
          style={{ gridArea: "1 / 1", minWidth: 0, opacity: i === at ? 1 : 0, pointerEvents: i === at ? "auto" : "none", zIndex: i === at ? 1 : 0 }}>
          {/* Banners after the first: no page id, no h1, no high-priority photo (heroes.tsx); a product carousel stays still inside. */}
          <HeroSlideCtx.Provider value={{ inSlides: n > 1, rest: i > 0 }}>
            {createElement(Hero, { ...p, c: contentFor(p.c, s, p.x.card.site?.photoKinds) })}
          </HeroSlideCtx.Provider>
          {!!s.chips?.length && CHIP_TOPS.has(p.spec.hero) && (
            // The app as the customer would see it, floating over the picture (owner, 20 Nov 2026: the big SaaS sites show the product
            // over a real photo). Laptop and up; a phone keeps the photo clear.
            <div className="adv-chips" aria-hidden>
              {s.chips.slice(0, 2).map((ch, k) => (
                <div key={k} className={`adv-chip adv-chip-${k}${i === at ? " is-on" : ""}`}>
                  <span className="adv-chip-ic">{ch.icon}</span><span><b>{ch.title}</b>{ch.sub && <small>{ch.sub}</small>}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      ); })}
      {n > 1 && (
        // On a dark pill, so the dots show on a paper banner as well as over a photo (16 Dec 2026); each dot is a 44px target.
        <div className="adv-dots">
          {slides.map((s, i) => (
            <button key={i} type="button" onClick={() => setAt(i)} aria-label={`${i + 1} / ${n}: ${s.headline}`} aria-current={i === at} data-on={i === at ? "" : undefined} />
          ))}
        </div>
      )}
      <style>{CHIP_CSS}</style>
    </div>
  );
}

const CHIP_CSS = `
/* Switch complete frames together so the image and headline stay readable during rotation. */
.adv-slides [data-slide] :is(.ahd-pic,.ahd-band,.hero-ph-in,.hero-ph,.mo-wi,.mo-mask){animation:none}
/* a soft fade from one banner to the next */
.adv-slides>[data-slide]{transition:opacity .6s ease;display:flex;flex-direction:column}
/* every banner as tall as the tallest, its own background filling it (a shorter one left a blank band), the words centred in it */
.adv-slides>[data-slide]>section{flex:1 0 auto}
.adv-slides>[data-slide]>:is(.ahs,.ahx,.ahe,.ahc,.ahh,.aho,.ahg,.ahv){display:grid;grid-template-columns:minmax(0,1fr);align-content:center}
.adv-slides>[data-slide]>.ahp{display:grid;grid-template-columns:minmax(0,1fr);align-content:end}
/* room under the words of a photo banner for the dots */
.adv-slides[data-n] .ahb-inner{padding-bottom:clamp(3.25rem,5vw,3.75rem)}
.adv-slides[data-n] .ahsf-inner{padding-bottom:clamp(3.25rem,7vw,4.4rem)}
/* the glass card ends near the banner's bottom on a phone: room for the dots under it too */
.adv-slides[data-n] .ahg{padding-bottom:clamp(3.25rem,5vw,4rem)}
.adv-dots{position:absolute;left:50%;bottom:2px;z-index:3;display:flex;transform:translateX(-50%);isolation:isolate}
.adv-dots::before{content:"";position:absolute;inset:11px 4px;z-index:-1;border-radius:999px;background:rgb(0 0 0/.38);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
.adv-dots button{position:relative;width:44px;height:44px;padding:0;border:0;background:none;cursor:pointer}
.adv-dots button::after{content:"";position:absolute;left:50%;top:50%;width:8px;height:8px;border-radius:8px;background:rgb(255 255 255/.55);transform:translate(-50%,-50%);transition:width .3s ease,background .3s ease}
.adv-dots button[data-on]::after{width:22px;background:#fff}
.adv-dots button:focus-visible{outline:2px solid #fff;outline-offset:-6px;border-radius:999px}
.adv-chips{display:none}
@media (min-width:900px){.adv-chips{display:block;position:absolute;inset:0;pointer-events:none;z-index:2}}
.adv-chip{position:absolute;display:flex;align-items:center;gap:.7rem;padding:.75rem 1rem;border-radius:16px;background:rgba(255,255,255,.94);color:#0f172a;box-shadow:0 18px 44px rgba(2,6,23,.28);font:500 13px/1.25 system-ui,sans-serif;max-width:250px;opacity:0;transform:translateY(14px);transition:opacity .6s ease .35s,transform .6s ease .35s}
.adv-chip b{display:block;font-weight:700;font-size:13.5px}.adv-chip small{display:block;color:#64748b;font-size:12px;margin-top:2px}
.adv-chip-ic{display:grid;place-items:center;width:34px;height:34px;flex:none;border-radius:50%;background:#ecfdf5;font-size:17px}
.adv-chip-0{right:5%;top:22%}.adv-chip-1{right:24%;bottom:16%;transition-delay:.6s}
.adv-chip.is-on{opacity:1;transform:none}
@media (prefers-reduced-motion:reduce){.adv-chip,.adv-slides>[data-slide],.adv-dots button::after{transition:none}}
`;
