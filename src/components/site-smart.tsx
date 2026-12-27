"use client";
// The website's shared "smart" pieces (docs/website-looks-v2.md §4): small, content-driven, on every blueprint and
// on older sites too. Each one shows nothing when the card lacks what it needs, and every animation is CSS on
// transform / opacity only and stops under prefers-reduced-motion.
//
// The hero pieces (docs/premium-look.md §3.1, §3.2, §3.8) sit here too: <Kicker>, <Display>, <Sub>, <TrustRow>,
// <CtaPair>, <Wordmark>, <HeroPhoto> and HERO_CSS — the one set of parts all four heroes (board / cover / slide /
// classic) are built from, fed by `heroModel()` (src/lib/site-hero.ts). Everything a visitor must read is in the
// server HTML: the open state is seeded on the server, a stat shows its final number before any script runs.
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { openNow, type HoursRow, type OpenState } from "@/lib/open-now";
import type { HeroModel } from "@/lib/site-hero";
import { Icon, type IconName } from "@/components/site-icons";
import { Pic } from "@/components/pic";
import { trackClick } from "@/lib/track";
import { HEROART_CSS } from "@/components/site-heroart";

const reduced = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/* ---------- open now ---------- */

/** The shop's state right now (IST), recomputed every minute; null when the hours cannot be read. The first value is
 *  computed during render — on the server too — so the HTML already says "Open · till 9 pm" before any script runs. */
export function useOpenNow(rows: HoursRow[] | undefined): OpenState | null {
  const [state, setState] = useState<OpenState | null>(() => (rows?.length ? openNow(rows) : null));
  useEffect(() => {
    if (!rows?.length) { setState(null); return; }
    const tick = () => setState(openNow(rows));
    tick();
    const t = setInterval(tick, 60_000);
    return () => clearInterval(t);
  }, [rows]);
  return state;
}

/** "● Open now · till 8 pm" / "● Closed · opens 10 am" as a chip; `tone` matches the surface it sits on. */
export function OpenNowChip({ rows, hi, tone = "light", className = "" }: { rows: HoursRow[] | undefined; hi: boolean; tone?: "light" | "dark" | "glass"; className?: string }) {
  const s = useOpenNow(rows);
  if (!s) return null;
  const open = s.state === "open";
  const dot = open ? "#22c55e" : "#f59e0b";
  const base = tone === "glass" ? "border-white/25 bg-white/10 backdrop-blur" : tone === "dark" ? "border-white/20 bg-white/10" : "border-border bg-surface";
  return (
    <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-medium ${base} ${className}`} aria-live="polite">
      <span className="relative inline-flex h-2.5 w-2.5">
        {open && <span className="absolute inset-0 animate-ping rounded-full motion-reduce:hidden" style={{ background: dot, opacity: 0.6 }} />}
        <span className="relative inline-block h-2.5 w-2.5 rounded-full" style={{ background: dot }} />
      </span>
      <span>{open ? (hi ? "अभी खुला है" : "Open now") : (hi ? "अभी बंद" : "Closed")}</span>
      <span className="opacity-70">· {hi ? s.noteHi : s.note}</span>
    </span>
  );
}

/* ---------- count-up ---------- */

/** "5000+" / "4.8★" / "Since 2015": the FINAL number is in the HTML; it counts up from zero only once it scrolls
 *  into view, with motion allowed. The text as is when it has no number. Never changes what the text says. */
export function CountUp({ value, className, style }: { value: string; className?: string; style?: React.CSSProperties }) {
  const ref = useRef<HTMLSpanElement>(null);
  const m = /^(\D*?)(\d[\d,]*)(\.\d+)?(.*)$/.exec(value);
  const target = m ? Number(m[2].replace(/,/g, "")) + Number(m[3] ?? 0) : null;
  const [shown, setShown] = useState<string>(value);
  useEffect(() => {
    const el = ref.current;
    setShown(value);
    if (!el || target === null || !m || reduced() || !("IntersectionObserver" in window)) return;
    if (el.closest('[data-motion="none"]')) return;
    // A year ("Since 2015") is a label, not a quantity: counting from 0 to 2015 would look like a clock going wrong.
    if (target >= 1900 && target <= 2100 && !m[3] && !/[+★%]/.test(m[4])) return;
    const decimals = m[3] ? m[3].length - 1 : 0;
    const grouped = m[2].includes(",");
    let raf = 0;
    const io = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      io.disconnect();
      // Zero only now, the moment it is seen: the number was real until this frame and is real again in 1.1 s.
      const t0 = performance.now(), dur = 1100;
      const step = (now: number) => {
        // 2026-10-16: the frame's timestamp can precede t0 by a few ms; unclamped, the first frame read "-0.0★".
        const p = Math.max(0, Math.min(1, (now - t0) / dur)), e = 1 - Math.pow(1 - p, 3);
        const n = target * e;
        const num = decimals ? n.toFixed(decimals) : (grouped ? Math.round(n).toLocaleString("en-IN") : String(Math.round(n)));
        setShown(`${m[1]}${num}${m[4]}`);
        if (p < 1) raf = requestAnimationFrame(step); else setShown(value);
      };
      raf = requestAnimationFrame(step);
    }, { threshold: 0.4 });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return <span ref={ref} className={`tabular-nums ${className ?? ""}`} style={style}>{shown}</span>;
}

/* ---------- hero pieces (premium-look.md §3.1) ---------- */

/** "JEWELLER · REWARI": the one small line above the headline. The CSS uppercases and tracks it — not in Hindi,
 *  where tracking breaks conjunct shaping (`:lang(hi)`), so the string stays mixed-case. */
export function Kicker({ children, className = "", lang, slot = "hero.kicker" }: { children: React.ReactNode; className?: string; lang?: string; slot?: string }) {
  if (!children) return null;
  return <p className={`kicker ${className}`} lang={lang} data-slot={slot}>{children}</p>;
}

/** The headline: largest, darkest, first-painted. `data-len="long"` at 28+ characters steps the size down one notch
 *  so it stays within two lines; `text-wrap: balance` keeps the two lines even. */
export function Display({ children, as: Tag = "h1", className = "", lang, id, slot = "hero.title" }: { children: string; as?: "h1" | "h2" | "p"; className?: string; lang?: string; id?: string; slot?: string }) {
  const long = Array.from(children ?? "").length >= 28;
  return <Tag className={`display ${className}`} data-len={long ? "long" : undefined} lang={lang} id={id} data-slot={slot}>{children}</Tag>;
}

/** The one line of benefit under the headline (≤ 90 chars, 34ch wide). */
export function Sub({ children, className = "", lang, slot = "hero.sub" }: { children: React.ReactNode; className?: string; lang?: string; slot?: string }) {
  if (!children) return null;
  return <p className={`hero-sub ${className}`} lang={lang} data-slot={slot}>{children}</p>;
}

/** "★ 4.7 (31) · Est. 2015 · ● Open · till 9 pm" — at most three quiet facts, joined by a dot. The open state comes
 *  from the model (server-computed) and keeps ticking from `hours` once scripts run. Nothing → nothing. */
export function TrustRow({ trust, hours, hi, className = "" }: { trust: HeroModel["trust"]; hours?: HoursRow[]; hi: boolean; className?: string }) {
  const live = useOpenNow(hours);
  const open = live ? { state: live.state, until: hi ? live.noteHi : live.note } : trust.open;
  const items: React.ReactNode[] = [];
  if (trust.rating) items.push(<span key="r" className="hero-trust-item"><Icon name="star" size={13} fill className="hero-star" /> {trust.rating.v.toFixed(1)} <span className="hero-trust-n">({trust.rating.n})</span></span>);
  if (trust.since) items.push(<span key="s" className="hero-trust-item">{hi ? `${trust.since} से` : `Since ${trust.since}`}</span>);
  if (open) items.push(<span key="o" className="hero-trust-item" data-state={open.state}><i aria-hidden="true" className="open-dot" />{open.state === "open" ? (hi ? "खुला" : "Open") : (hi ? "बंद" : "Closed")} · {open.until}</span>);
  if (!items.length) return null;
  return <p className={`trust-row ${className}`} data-slot="hero.trust" aria-live={hours ? "polite" : undefined}>{items.slice(0, 3)}</p>;
}

/** ONE filled button (WhatsApp, else Call, else Book) and one plain one. `secondaryStyle` = ghost (bordered) on paper
 *  heroes, link (text + arrow) over a photo. `onBook` handles a "#slug" href inside the site's own router. */
export function CtaPair({ primary, secondary, username, secondaryStyle = "ghost", onBook, className = "" }: {
  primary: HeroModel["primary"]; secondary?: HeroModel["secondary"]; username: string; secondaryStyle?: "ghost" | "link"; onBook?: (slug: string) => void; className?: string;
}) {
  const icon = (kind: HeroModel["primary"]["kind"]): IconName => (kind === "whatsapp" ? "whatsapp" : kind === "call" ? "phone" : kind === "map" ? "directions" : kind === "link" ? "arrow-up-right" : "calendar");
  const book = (href: string) => (e: React.MouseEvent) => { if (onBook && href.startsWith("#")) { e.preventDefault(); onBook(href.slice(1)); } };
  const ext = primary.kind === "whatsapp" || primary.kind === "map" || primary.kind === "link" ? { target: "_blank", rel: "noreferrer" } : {};
  // The second button opens a new tab only for the kinds the owner's Banner panel can put there (it never did before: call / book).
  const ext2 = secondary && (secondary.kind === "whatsapp" || secondary.kind === "map" || secondary.kind === "link") ? { target: "_blank", rel: "noreferrer" } : {};
  const callPill = secondaryStyle === "link" && secondary?.kind === "call";
  return (
    <div className={`hero-ctas ${className}`}>
      <a href={primary.href} {...ext} data-kind={primary.kind} data-slot="hero.cta" className="btn-primary hero-cta"
        onClick={(e) => { trackClick(username, `site-hero-${primary.kind}`); book(primary.href)(e); }}>
        <Icon name={icon(primary.kind)} /> <span>{primary.label}</span>
      </a>
      {secondary && (
        <a href={secondary.href} {...ext2} data-kind={secondary.kind} data-slot="hero.cta2" className={secondaryStyle === "link" ? "btn-link hero-cta" : "btn-ghost hero-cta"}
          // A call is a button one can see, with a phone on it — also where the second action is drawn as a plain line of text.
          {...(callPill ? { style: { border: "1.5px solid currentColor", borderRadius: 999, padding: ".6rem 1.15rem", textDecoration: "none", fontWeight: 600 } } : {})}
          onClick={(e) => { trackClick(username, `site-hero-${secondary.kind}`); book(secondary.href)(e); }}>
          {(secondaryStyle === "ghost" || callPill) && <Icon name={icon(secondary.kind)} />} <span>{secondary.label}</span>
          {secondaryStyle === "link" && !callPill && <Icon name="arrow-right" />}
        </a>
      )}
    </div>
  );
}

/** The name set in the display face (15 px, tracking .06em) with the trade in small caps under it — the nav's mark
 *  when the owner has no logo. The monogram square never reaches the website. */
export function Wordmark({ name, trade, className = "", lang, slot = "header.name" }: { name: string; trade?: string; className?: string; lang?: string;
  /** Its slot name on the page (lib/site-slots.ts). */ slot?: string }) {
  return <span className={`hero-wordmark ${className}`} lang={lang} data-slot={slot}><b>{name}</b>{trade && <small>{trade}</small>}</span>;
}

/** What the photo is cropped to, which decides the srcset candidate the browser should take. The stock banners are
 *  1600×600: a portrait phone crop (390×560 at 2×) through object-fit: cover needs the FULL width, or the 828 px
 *  candidate is scaled ~5× and blurs. Rule: candidate = max(cropW × dpr, cropH × dpr × imgW/imgH); 1600×600 assumed. */
export type HeroCrop = "cover" | "tile" | "split";
export function heroSizes(crop: HeroCrop): string {
  // cover: 9:16 on a phone (full width needed), 16:9 on a desktop (100vw is right).
  // tile / split: 4:5 or 4:3 at ≤ 650 css px — the height × 2.67 is always more than the width → full width.
  return crop === "cover" ? "(max-width: 767px) 1600px, 100vw" : "1600px";
}

/** The hero's short clip as a seamless loop (owner, 14 Oct 2026: "wapis jhatke se ja raha hai"): a plain `loop` jumps from
 *  the last frame to the first, so two copies of the clip take turns — the second starts a second before the first ends
 *  and the two cross-fade, so the end never shows. A very short clip, or a browser that will not play the second copy,
 *  falls back to restarting at the end. */
function HeroClip({ url, poster }: { url: string; poster?: string }) {
  const a = useRef<HTMLVideoElement>(null), b = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const va = a.current, vb = b.current; if (!va || !vb) return;
    let cur = va, nxt = vb, raf = 0, swapping = false, timer = 0;
    const FADE = 1.2;
    const restart = (v: HTMLVideoElement) => () => { if (v === cur) { v.currentTime = 0; void v.play().catch(() => undefined); } };
    const onA = restart(va), onB = restart(vb);
    va.addEventListener("ended", onA); vb.addEventListener("ended", onB);
    const tick = () => {
      const d = cur.duration;
      // The second copy is only fetched in the last seconds, so a phone that never shows the clip pays for one download.
      if (d && Number.isFinite(d) && d > FADE * 3 && cur.currentTime > d - 4 && nxt.preload !== "auto") nxt.preload = "auto";
      if (!swapping && d && Number.isFinite(d) && d > FADE * 3 && cur.currentTime > d - FADE) {
        swapping = true;
        const old = cur, incoming = nxt;
        incoming.currentTime = 0;
        // The copies trade places only once the second one is really playing; a browser that refuses play() keeps the first
        // (which then restarts at its end), instead of freezing on a frame.
        void incoming.play().then(() => {
          incoming.style.opacity = "1"; old.style.opacity = "0";
          cur = incoming; nxt = old;
          timer = window.setTimeout(() => { old.pause(); swapping = false; }, FADE * 1000 + 150);
        }).catch(() => { swapping = false; });
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); window.clearTimeout(timer); va.removeEventListener("ended", onA); vb.removeEventListener("ended", onB); };
  }, []);
  return (
    <>
      <video ref={a} src={url} poster={poster || undefined} className="hero-clip" autoPlay muted playsInline preload="metadata" aria-hidden="true" />
      <video ref={b} src={url} className="hero-clip" style={{ opacity: 0 }} muted playsInline preload="metadata" aria-hidden="true" />
    </>
  );
}

/** The hero picture (§3.2): LQIP as a plain background under it (browser upscale, no blur filter), the card's subject
 *  point as object-position, a scrim only where the text sits (bottom, plus the text side on desktop), grain on dark
 *  heroes on desktop only, Ken Burns on desktop only and off for a bright photo, a clip or reduced motion. The clip
 *  (Premium) plays over it: `clipOn="desktop"` keeps the poster on phones (the cover), "always" on a slide. */
export function HeroPhoto({ photo, clip, clipOn = "always", crop = "cover", priority = false, lazy = false, scrim = false, side = "left", grain = false, kenBurns = false, alt = "", className = "", sizes, slot = "hero.photo" }: {
  photo?: HeroModel["photo"]; clip?: HeroModel["clip"]; clipOn?: "always" | "desktop"; crop?: HeroCrop;
  /** Its slot name on the page (lib/site-slots.ts). */ slot?: string;
  /** The LCP image (cinematic, story, classic photo): fetched first. */ priority?: boolean;
  /** Below the fold (the phone bento tile): loading="lazy". */ lazy?: boolean;
  scrim?: boolean; /** Where the words sit; "right" mirrors the desktop side scrim. */ side?: "left" | "right" | "center";
  grain?: boolean; kenBurns?: boolean; alt?: string; className?: string; sizes?: string;
}) {
  // Data saver cannot be read in CSS; it switches the motion off after the first paint (nothing else changes).
  const [still, setStill] = useState(false);
  useEffect(() => { if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) setStill(true); }, []);
  if (!photo && !clip) return null;
  const lqip = photo?.lqip ? (photo.lqip.startsWith("data:") ? photo.lqip : `data:image/webp;base64,${photo.lqip}`) : undefined;
  // A printed poster (photo.whole) is shown whole: no crop, no slow zoom; a soft, dimmed copy of it fills the rest of the frame.
  const whole = !!photo?.whole && !clip;
  const kb = kenBurns && !still && !clip && !photo?.bright && !whole;
  return (
    <div className={`hero-ph-wrap hero-ph-in ${className}`} data-slot={slot} style={lqip ? { backgroundImage: `url(${lqip})` } : undefined}
      data-m={photo?.phone ? "" : undefined} data-whole={whole ? "" : undefined} data-bright={photo?.bright ? "" : undefined} data-stock={photo?.src.startsWith("/api/stock/banners/") ? "" : undefined} data-bar={photo && /^\/api\/stock\/banners\/(restaurant|student|kirana)\.jpg/.test(photo.src) ? "" : undefined} data-top={photo ? /^\/api\/stock\/banners\/(gym|realestate|ca|event)\.jpg/.exec(photo.src)?.[1] : undefined} data-side={side} data-clip={clip ? clipOn : undefined}>
      {photo && whole && <Pic src={photo.src} alt="" className="hero-ph-bd" eager={!lazy} sizes={sizes ?? heroSizes(crop)} aria-hidden />}
      {photo && <Pic src={photo.src} alt={alt} className={`hero-ph ${kb ? "hero-kb" : ""}${whole ? " hero-ph-whole" : ""}`} style={whole ? undefined : { objectPosition: photo.focus }}
        priority={priority} eager={!lazy && !priority} sizes={sizes ?? heroSizes(crop)} aria-hidden={alt ? undefined : true} />}
      {/* The owner's own photo for phones (site.banner.phone): shown under 700 px in place of the wide one. */}
      {photo?.phone && <Pic src={photo.phone} alt={alt} className="hero-ph hero-ph-m" style={{ objectPosition: "50% 50%" }} eager={!lazy} sizes="100vw" aria-hidden={alt ? undefined : true} slot="hero.phone" />}
      {clip && <HeroClip url={clip.url} poster={clip.poster} />}
      {scrim && <div aria-hidden="true" className="hero-scrim" />}
      {grain && <i aria-hidden="true" className="hero-grain" />}
    </div>
  );
}

/* ---------- marquee ---------- */

/** A slow, seamless strip of children (photos, reviews); pauses under a finger or the pointer; still under reduced
 *  motion. `speed` is seconds per loop. The track is doubled so the loop never shows a gap. */
export function Marquee({ children, speed = 40, className = "", gap = "gap-4" }: { children: React.ReactNode[]; speed?: number; className?: string; gap?: string }) {
  if (!children.length) return null;
  return (
    <div className={`relative overflow-hidden ${className}`} style={{ maskImage: "linear-gradient(90deg, transparent, black 6%, black 94%, transparent)", WebkitMaskImage: "linear-gradient(90deg, transparent, black 6%, black 94%, transparent)" }}>
      <div className={`site-marquee flex w-max ${gap} px-2`} style={{ animationDuration: `${speed}s` }}>
        {children}
        {children.map((c, i) => <span key={`dup-${i}`} aria-hidden="true" className="contents">{c}</span>)}
      </div>
    </div>
  );
}

/* ---------- bottom sheet ---------- */

/** A sheet rising from the bottom (phones) / a centred panel (desktop) over the page; Escape, the backdrop, the X
 *  and the browser's Back all close it (it pushes a history entry so Back does not leave the site). Page scroll
 *  is held while it is open. */
export function BottomSheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title?: string; children: React.ReactNode }) {
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    document.body.setAttribute("data-sheet", "1");
    history.pushState({ sheet: 1 }, "");
    const onPop = () => closeRef.current();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { history.back(); } };
    window.addEventListener("popstate", onPop); window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev; document.body.removeAttribute("data-sheet");
      window.removeEventListener("popstate", onPop); window.removeEventListener("keydown", onKey);
      if (history.state?.sheet) history.back();
    };
  }, [open]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[95] flex items-end justify-center md:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="Close" onClick={() => history.back()} className="absolute inset-0 bg-black/55 backdrop-blur-[2px] site-fade" />
      <div className="site-sheet relative flex max-h-[92svh] w-full flex-col overflow-hidden rounded-t-3xl bg-surface text-ink shadow-float md:max-h-[88vh] md:w-[min(960px,92vw)] md:rounded-3xl">
        <div className="flex items-center justify-between gap-4 px-5 pt-3 pb-2 md:px-7 md:pt-5">
          <span aria-hidden="true" className="absolute left-1/2 top-2 h-1.5 w-12 -translate-x-1/2 rounded-full bg-border md:hidden" />
          {title ? <p className="mt-2 truncate text-[15px] font-semibold md:mt-0">{title}</p> : <span />}
          <button type="button" onClick={() => history.back()} aria-label="Close" className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-border bg-surface hover:bg-surface2"><X className="h-5 w-5" /></button>
        </div>
        <div className="overflow-y-auto overscroll-contain px-5 pb-8 md:px-7 md:pb-10" style={{ paddingBottom: "max(2rem, env(safe-area-inset-bottom))" }}>{children}</div>
      </div>
    </div>
  );
}

/** CSS for the pieces above (one string, put in the site's inline <style>). The reveal is opacity + transform only:
 *  a blur filter on a rising section repaints it every frame and is on the premium-look remove list. */
export const SMART_CSS = `
@keyframes site-sheet-up{from{transform:translateY(24px);opacity:.6}to{transform:none;opacity:1}}
@keyframes site-fade{from{opacity:0}to{opacity:1}}
@keyframes site-kb{from{transform:scale(1) translate(0,0)}to{transform:scale(1.12) translate(-1.5%,-1%)}}
.site-sheet{animation:site-sheet-up .32s cubic-bezier(.2,.8,.2,1)}
.site-fade{animation:site-fade .25s ease-out}
.site .kb{animation:site-kb 22s ease-in-out infinite alternate;will-change:transform}
.site.js [data-reveal]{opacity:0;transform:translateY(22px);transition:opacity .75s cubic-bezier(.2,.7,.2,1),transform .75s cubic-bezier(.2,.7,.2,1);transition-delay:calc(var(--i,0)*70ms)}
.site.js [data-reveal].in{opacity:1;transform:none}
body[data-sheet] .site-bar{transform:translateY(110%)}
.site-bar{transition:transform .25s ease}
@media (prefers-reduced-motion: reduce){.site-sheet,.site-fade,.site .kb{animation:none}.site.js [data-reveal]{opacity:1;transform:none;transition:none}}
`;

/** The hero rules that are NOT in globals.css (premium-look.md §3.1, §3.2, §3.8), inlined with the tokens: the photo
 *  wrapper (LQIP under the picture), the clip, the bright-photo and text-side rules, Ken Burns, the sub line, the CTA
 *  row and the wordmark, plus the motion guards. The shared classes — `.kicker .display .trust-row .open-dot
 *  .btn-primary .btn-ghost .btn-link .hero-dark .hero-ph .hero-scrim .hero-grain .hero-stagger .hero-ph-in` — live in
 *  globals.css under `.site`, and the pieces above wear those names. A hero section whose text sits on the photo or
 *  on the ink field carries `hero-dark`; its text column carries `hero-stagger` (kicker → H1 → sub → CTA, 50 ms). */
export const HERO_CSS = `
@keyframes hero-kb{from{transform:scale(1)}to{transform:scale(1.08)}}
.site .hero-sub{margin:0;max-width:34ch;font-size:var(--t-sub);line-height:1.45;text-wrap:pretty;color:var(--muted)}
.site .hero-sub:lang(hi){line-height:1.6}
.site .hero-dark .hero-sub{color:var(--hero-text);opacity:.9}
.site .hero-trust-item{display:inline-flex;align-items:center;gap:.3em;white-space:nowrap}
.site .hero-trust-n{opacity:.7}.site .hero-star{color:var(--star)}
.site [data-state=closed] .open-dot{background:var(--muted)}
.site .hero-ctas{display:flex;flex-wrap:wrap;align-items:center;gap:var(--s3) var(--s4)}
.site .btn-ghost.hero-cta[data-kind=whatsapp] svg{color:var(--wa)}
/* The primary's icon takes the button's own ink: WhatsApp green on a brown or navy fill failed contrast (16 Oct 2026 review). */
.site .hero-dark .hero-cta[data-kind=whatsapp] svg{color:inherit}
.site .hero-ctas .btn-primary.hero-cta{box-shadow:0 10px 24px -12px color-mix(in srgb,var(--accent) 80%,transparent);transition:transform .15s ease,box-shadow .2s ease,filter .15s ease}
.site .hero-ctas:not(.board-ctas) .btn-primary.hero-cta{min-height:52px;padding:0 var(--s6);font-size:16px}
.site .hero-dark .hero-ctas .btn-primary.hero-cta{box-shadow:0 10px 28px -14px rgb(0 0 0/.55)}
.site .hero-ctas:not(.board-ctas) .btn-ghost.hero-cta{min-height:52px}
@media (hover:hover){.site .hero-ctas .btn-primary.hero-cta:hover{transform:translateY(-1px)}}
/* Phone: the two buttons are one equal-width stack, the filled one first (the old pair was two different widths). The bento board keeps its own row. */
@media (max-width:560px){
.site .hero-ctas:not(.board-ctas){width:100%;gap:var(--s3)}
.site .hero-ctas:not(.board-ctas) .btn-primary.hero-cta,.site .hero-ctas:not(.board-ctas) .btn-ghost.hero-cta{flex:1 1 100%;width:100%}
}
@keyframes hero-rise{from{clip-path:inset(0 0 82% 0);transform:translateY(.38em)}to{clip-path:inset(-.3em -.1em -.3em -.1em);transform:none}}
/* The headline rises out of a mask (16 Oct 2026): one move on the whole element, so Devanagari conjuncts are never split, and with 'backwards'
   fill nothing is left clipped afterwards. The text is in the HTML at once (the first frame already shows its top), so the LCP is not held back. */
@media (prefers-reduced-motion:no-preference){
.site:not([data-motion=none]) .hero-stagger>.display,.site:not([data-motion=none]) .hero-stagger>.mark-name{animation:hero-rise .85s cubic-bezier(.2,.7,.2,1) backwards;animation-delay:calc(var(--i,0)*50ms + 40ms)}
}
@keyframes hero-settle{from{transform:scale(1.06)}to{transform:none}}
.site .hero-ph-in .hero-ph:not(.hero-kb){animation:hero-settle 1.3s cubic-bezier(.2,.7,.2,1) both}
.site .hero-wordmark{display:inline-flex;flex-direction:column;line-height:1.1;font-family:var(--font-display,var(--look-head));font-weight:var(--display-w,var(--head-w,500));font-size:15px;letter-spacing:.06em;color:inherit}
.site .hero-wordmark small{font:500 11px/1.3 var(--font-text,var(--look-body));font-variant:small-caps;letter-spacing:.08em;color:var(--muted)}
.site .hero-wordmark:lang(hi),.site .hero-wordmark:lang(hi) small{letter-spacing:0;font-variant:normal}
.site .hero-ph-wrap{position:relative;overflow:hidden;background:var(--paper-2) center/cover no-repeat}
.site .hero-clip{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:var(--focus,50% 35%);display:none;transition:opacity 1.2s linear}
.site .hero-ph-wrap[data-clip=always] .hero-clip{display:block}
.site .hero-ph-wrap[data-bright] .hero-ph{filter:saturate(.92)}
.site .hero-ph-wrap .hero-ph-m{display:none}
.site .hero-ph-wrap .hero-ph.hero-ph-m{scale:1!important;transform:none!important;filter:none!important;object-position:50% 50%!important}
/* A printed poster (data-whole, photo.whole): the whole picture — no design's crop, zoom or focus point — and a soft, dimmed copy of
   it filling the frame around it (owner, 21 Dec 2026: the poster's top line was cut off under the menu). On a phone the poster sits at
   the top of the tall banner and the words under it (at the bottom when the words are set at the top); the fill stays dark there, as
   the words sit on it. */
.site .hero-ph-wrap[data-whole]{background:var(--hero-ink,#111)}
/* the fill is the poster's own colours, bright enough to read as part of the banner (owner, 21 Dec 2026: "dono side blurring dikhe jisse
   ki wo khali na lage" — at half brightness the sides read as two empty dark bands) */
.site .hero-ph-wrap .hero-ph-bd{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;filter:blur(26px) brightness(.86) saturate(1.3);transform:scale(1.2);pointer-events:none}
.site .hero-ph-wrap[data-whole] .hero-ph.hero-ph-whole{object-fit:contain!important;object-position:50% 50%!important;animation:none!important;transform:none!important;scale:1!important;filter:none}
@media (max-width:700px){.site .hero-ph-wrap .hero-ph-bd{filter:blur(26px) brightness(.5) saturate(1.2)}.site .hero-ph-wrap[data-whole] .hero-ph.hero-ph-whole{object-position:50% 0!important}.site .adv-bn[data-place=top] .hero-ph-wrap[data-whole] .hero-ph.hero-ph-whole{object-position:50% 100%!important}.site .hero-ph-wrap[data-m] .hero-ph-bd{display:none}}
/* A whole poster on a phone: it fills only the top strip, and a banner as tall as the screen left a long empty dark band between it and
   the words (overnight review, 22 Dec 2026). The banner is now as tall as the poster plus its words; a height the owner set stays. */
@media (max-width:700px){.site :is(.ahb,.ahsf):not(.adv-bn[data-h] *):has(.hero-ph-wrap[data-whole]:not([data-m])){min-height:0}.site :is(.ahb,.ahsf):not(.adv-bn[data-h] *):has(.hero-ph-wrap[data-whole]:not([data-m])) :is(.ahb-inner,.ahsf-inner){padding-top:calc(56.25vw + var(--s6,2rem))}.site .adv-bn[data-place=top]:not([data-h]) :is(.ahb,.ahsf):has(.hero-ph-wrap[data-whole]:not([data-m])) :is(.ahb-inner,.ahsf-inner){padding-top:var(--s7,3rem);padding-bottom:calc(56.25vw + var(--s6,2rem))}}
@media (max-width:700px){.site .hero-ph-wrap[data-m] .hero-ph:not(.hero-ph-m){display:none}.site .hero-ph-wrap[data-m] .hero-ph-m{display:block}}
.site .hero-ph-wrap[data-bright] .hero-scrim{--scrim-bot:color-mix(in srgb,var(--hero-ink) 90%,transparent)}
/* The trade banners carry a pale fade along the top and the left third (made for the poster look). On a full-bleed cover the top 15% is cropped off by a
   slight zoom from the bottom (the individual scale property, so the settle animation's transform is untouched) and, on a desktop, a deeper shade takes the left. */
.site .hero-ph-wrap[data-stock] .hero-ph{scale:1.28;transform-origin:72% 100%}
/* restaurant.jpg, student.jpg and kirana.jpg were exported with a dark strip along the bottom (97, 69 and 118 of 600 px): zoom from the top so it falls outside the frame
   until the pictures are re-exported (QA sweep, 16 Oct 2026). */
.site .hero-ph-wrap[data-bar] .hero-ph{scale:1.27;transform-origin:72% 0}
.site .board-photo[data-banner] .hero-ph-wrap[data-bar] .hero-ph{transform:none;scale:1.27;transform-origin:72% 0}
/* gym, realestate, ca and event: the people stand in the TOP of the picture (heads touch the top edge) and the wave sits at the bottom, so the zoom runs from the top, not the bottom:
   a zoom from the bottom cut the faces off and left legs, keys, hands or a DJ speaker in a phone's tall frame (16 Oct 2026). The scale per trade only has to push the wave and
   the white frame below the frame. The subject's x position depends on how much of the 8:3 picture the frame shows (a phone cover 17 %, a 4:5 tile 30 %, a 4:3 card 50 %, a desktop
   cover or tile 62-68 %), so it is a CSS variable per frame width: --fxn (narrow), --fxm (middle), --fxw (wide); !important because the stored focus (the AI's or the default) was
   made for one frame shape. */
.site .hero-ph-wrap[data-top=gym]{--fxn:77%;--fxm:88%;--fxw:100%}
.site .hero-ph-wrap[data-top=realestate]{--fxn:90%;--fxm:100%;--fxw:100%}
.site .hero-ph-wrap[data-top=ca]{--fxn:80%;--fxm:97%;--fxw:100%}
.site .hero-ph-wrap[data-top=event]{--fxn:64%;--fxm:70%;--fxw:95%}
.site .hero-ph-wrap[data-top] .hero-ph{object-position:var(--fxn) 50%!important}
.site .poster-ph[data-top] .hero-ph{object-position:var(--fxm) 50%!important}
@media (min-aspect-ratio:1/1){.site .cin-ph[data-top] .hero-ph{object-position:var(--fxm) 50%!important}}
@media (min-aspect-ratio:3/2){.site .cin-ph[data-top] .hero-ph{object-position:var(--fxw) 50%!important}}
@media (min-width:1024px){.site .board-photo-pic[data-top] .hero-ph{object-position:var(--fxw) 50%!important}}
.site .hero-ph-wrap[data-top] .hero-ph,.site .board-photo[data-banner] .hero-ph-wrap[data-top] .hero-ph{transform:none;scale:1.2;transform-origin:50% 0}
.site .hero-ph-wrap[data-top=event] .hero-ph,.site .board-photo[data-banner] .hero-ph-wrap[data-top=event] .hero-ph{scale:1.38}
@media (min-width:1024px){.site .hero-ph-wrap[data-bright] .hero-scrim::after{background:linear-gradient(to right,color-mix(in srgb,var(--hero-ink) 94%,transparent) 0%,color-mix(in srgb,var(--hero-ink) 70%,transparent) 36%,transparent 72%)}}
@media (min-width:768px){
.site .hero-ph-wrap[data-clip=desktop] .hero-clip{display:block}
.site .hero-kb{animation:hero-kb 36s cubic-bezier(.25,.1,.25,1) both}
.site .hero-ph-wrap[data-clip] .hero-kb{animation:none}
}
@media (min-width:1024px){
.site .hero-ph-wrap[data-side=right] .hero-scrim::after{background:linear-gradient(to left,var(--scrim-mid),transparent 60%)}
.site .hero-ph-wrap[data-side=center] .hero-scrim::after{display:none}
}
@media (prefers-reduced-motion: reduce){.site .hero-kb,.site .hero-ph-in .hero-ph:not(.hero-kb){animation:none}.site .hero-stagger>*{animation-name:hero-fade!important}}
.site[data-motion=none] .hero-kb,.site[data-motion=none] .hero-stagger>*,.site[data-motion=none] .hero-ph-in,.site[data-motion=none] .hero-ph-in .hero-ph{animation:none}
${HEROART_CSS}
.site .hero-dark .hero-star{color:#f2c14e}
`;
