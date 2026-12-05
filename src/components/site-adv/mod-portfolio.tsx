"use client";
// Website modules C — Portfolio on the Premium website (docs/website-framework.md "Modules C — Portfolio", 5 Dec 2026). The owner's
// gallery albums (photos grouped under a heading in the editor's Photos) as projects: a masonry grid of covers (the album's first
// photo, its name, the client / place / year the owner typed, how many photos). A tap opens the project sheet: its photos large,
// one at a time (swipe, ← →, the buttons), its line and facts, and "Ask about a shoot / project like this" on WhatsApp. Esc or ✕
// closes it and focus goes back to the cover; Tab stays inside while it is open. Drawn by ModuleSections (modules.tsx) when
// site.modules.portfolio is on and an album has 2+ photos (lib/module-portfolio.ts). Class prefix `mf-`.
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, MessageCircle, X } from "lucide-react";
import type { Card, CardLink } from "@/lib/types";
import { Pic } from "@/components/pic";
import { Sec } from "@/components/site-adv/shared";
import { askText, factsOf, projectsOf, shootTrade, type PortfolioModule, type Project } from "@/lib/module-portfolio";

type PfCtx = { card: Card; hi: boolean; t: (s: string) => string; ui: (en: string, hi: string) => string; wa?: CardLink; waHref: (text?: string) => string; track: (k: string) => void };

export function Portfolio({ x, name, mod }: { x: PfCtx; name: string; mod: PortfolioModule }) {
  const list = projectsOf(x.card, mod);
  const [open, setOpen] = useState(-1);
  const opener = useRef<HTMLButtonElement | null>(null);
  if (!list.length) return null;
  const count = (n: number) => (x.hi ? `${n} फ़ोटो` : `${n} ${n === 1 ? "photo" : "photos"}`);
  return (
    <Sec k="portfolio" wide label={x.ui("Our work", "हमारा काम")}>
      <div className="md-head"><h2 className="adv-h2">{x.ui("Our work", "हमारा काम")}</h2></div>
      <ul className="mf-grid" data-n={Math.min(list.length, 3)}>
        {list.map((p, i) => {
          const facts = factsOf(p);
          return (
            <li key={p.group}>
              <button type="button" className="mf-cover" aria-haspopup="dialog"
                onClick={(e) => { opener.current = e.currentTarget; setOpen(i); x.track("pf-open"); }}>
                <span className="mf-img"><Pic src={p.cover} alt={p.photos.find((q) => q.url === p.cover)?.label || x.t(p.group)} sizes="(min-width:1040px) 33vw, (min-width:640px) 50vw, 100vw" /></span>
                <span className="mf-cap">
                  <b>{x.t(p.group)}</b>
                  {facts.length > 0 && <span className="mf-facts">{facts.map((f) => (/^\d+$/.test(f) ? f : x.t(f))).join(" · ")}</span>}
                  <span className="mf-n">{count(p.total)}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {open >= 0 && list[open] && <Sheet x={x} name={name} p={list[open]} onClose={() => { setOpen(-1); requestAnimationFrame(() => opener.current?.focus()); }} />}
    </Sec>
  );
}

const FOCUSABLE = 'a[href],button:not([disabled]),[tabindex]:not([tabindex="-1"])';

function Sheet({ x, name, p, onClose }: { x: PfCtx; name: string; p: Project; onClose: () => void }) {
  const [i, setI] = useState(0);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [vars, setVars] = useState<Record<string, string>>({});
  const box = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const anchor = useRef<HTMLSpanElement>(null);
  const startX = useRef<number | null>(null);
  const n = p.photos.length;
  const go = (d: number) => setI((v) => (v + d + n) % n);
  const info = (x.card.site as { showcase?: boolean } | undefined)?.showcase === true;
  const shoot = shootTrade(x.card.seo?.categoryKey);
  const facts: [string, string][] = ([[x.ui("Client", "क्लाइंट"), p.client], [x.ui("Place", "जगह"), p.place], [x.ui("Year", "साल"), p.year]] as [string, string][]).filter(([, v]) => v);

  // Drawn at the website's root (inside `.site`, so its fonts hold) — not inside a section that may be moving in; the accent of
  // the section it came from is carried over, a whole-page design's own included.
  useEffect(() => {
    const el = anchor.current;
    const cs = el ? getComputedStyle(el) : null;
    setVars({ "--mf-acc": cs?.getPropertyValue("--md-acc").trim() || "#111", "--mf-on": cs?.getPropertyValue("--md-on").trim() || "#fff" });
    setHost((el?.closest(".site") as HTMLElement | null) ?? document.body);
  }, []);
  useEffect(() => {
    if (!host) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeBtn.current?.focus();
    return () => { document.body.style.overflow = prev; };
  }, [host]);

  // On the document, not the sheet: a tap on the photo leaves no focus inside it, and Esc / ← → must still work.
  const keys = useRef<(e: KeyboardEvent) => void>(() => undefined);
  const onKey = (e: KeyboardEvent) => {
    // Taken first (capture) and not passed on: the page's own Esc / arrow keys (its menu, its lightbox) must not act under the sheet.
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onClose(); return; }
    if (e.key === "ArrowRight" && n > 1) { e.preventDefault(); e.stopPropagation(); go(1); return; }
    if (e.key === "ArrowLeft" && n > 1) { e.preventDefault(); e.stopPropagation(); go(-1); return; }
    if (e.key !== "Tab" || !box.current) return;
    const els = [...box.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    if (!els.length) return;
    const first = els[0], last = els[els.length - 1];
    const inside = box.current.contains(document.activeElement);
    if (!inside) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
    else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  useEffect(() => { keys.current = onKey; });
  useEffect(() => {
    const h = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener("keydown", h, true);
    return () => window.removeEventListener("keydown", h, true);
  }, []);
  const down = (e: ReactPointerEvent) => { startX.current = e.clientX; };
  const up = (e: ReactPointerEvent) => {
    const s = startX.current; startX.current = null;
    if (s === null || n < 2) return;
    const d = e.clientX - s;
    if (Math.abs(d) > 40) go(d < 0 ? 1 : -1);
  };
  const ph = p.photos[i];
  const title = x.t(p.group);

  const sheet = (
    <div className="mf-sheet" style={vars} role="dialog" aria-modal="true" aria-label={title} ref={box}>
      <div className="mf-top">
        <p className="mf-title"><b>{title}</b>{n > 1 && <span aria-live="polite">{i + 1} / {n}</span>}</p>
        <button type="button" ref={closeBtn} className="mf-ic" onClick={onClose} aria-label={x.ui("Close", "बंद करें")}><X size={22} /></button>
      </div>
      <div className="mf-stage" onPointerDown={down} onPointerUp={up} onPointerCancel={() => { startX.current = null; }}>
        <Pic key={ph.url} src={ph.url} alt={ph.label || `${title} — ${x.ui("photo", "फ़ोटो")} ${i + 1}`} sizes="100vw" className="mf-big" draggable={false} />
        {n > 1 && <>
          <button type="button" className="mf-ic mf-prev" onClick={() => go(-1)} aria-label={x.ui("Previous photo", "पिछली फ़ोटो")}><ChevronLeft size={24} /></button>
          <button type="button" className="mf-ic mf-next" onClick={() => go(1)} aria-label={x.ui("Next photo", "अगली फ़ोटो")}><ChevronRight size={24} /></button>
        </>}
      </div>
      {(facts.length > 0 || p.line || (!info && x.wa)) && (
        <div className="mf-info">
          {p.line && <p className="mf-line">{x.t(p.line)}</p>}
          {facts.length > 0 && <dl className="mf-dl">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{/^\d+$/.test(v) ? v : x.t(v)}</dd></div>)}</dl>}
          {!info && x.wa && (
            <a className="mf-ask" href={x.waHref(askText(name, p.group, shoot, x.hi))} target="_blank" rel="noreferrer" onClick={() => x.track("pf-ask")}>
              <MessageCircle size={18} aria-hidden="true" /> {shoot ? x.ui("Ask about a shoot like this", "ऐसे शूट के बारे में पूछें") : x.ui("Ask about a project like this", "ऐसे प्रोजेक्ट के बारे में पूछें")}
            </a>
          )}
        </div>
      )}
    </div>
  );
  return <><span ref={anchor} hidden />{host ? createPortal(sheet, host) : null}</>;
}

export const PORTFOLIO_CSS = `
.mf-grid{list-style:none;margin:0;padding:0;columns:1;column-gap:16px}
@media(min-width:520px){.mf-grid:not([data-n="1"]){columns:2}}
@media(min-width:1040px){.mf-grid[data-n="3"]{columns:3}}
.mf-grid li{break-inside:avoid;margin:0 0 16px}
.mf-cover{display:flex;flex-direction:column;width:100%;padding:0;border:1px solid var(--md-line);border-radius:var(--md-r);overflow:hidden;background:var(--paper,#fff);color:inherit;font:inherit;text-align:left;cursor:pointer}
.mf-cover:focus-visible{outline:3px solid var(--md-acc);outline-offset:3px}
.mf-img{display:block;overflow:hidden;background:color-mix(in srgb,var(--md-acc) 8%,transparent)}
.mf-img img{display:block;width:100%;height:auto;max-height:70vh;object-fit:cover;transition:transform .5s}
@media(hover:hover){.mf-cover:hover .mf-img img{transform:scale(1.03)}}
@media(prefers-reduced-motion:reduce){.mf-img img{transition:none}}
.mf-cap{display:flex;flex-direction:column;gap:2px;padding:14px 16px 16px;min-width:0}
.mf-cap b{font-size:clamp(1.1rem,2.4vw,1.3rem);line-height:1.25;overflow-wrap:anywhere}
.mf-facts{font-size:15px;color:var(--md-mu);overflow-wrap:anywhere}
.mf-n{font-size:14px;font-weight:600;color:var(--md-acc)}
.mf-sheet{position:fixed;inset:0;z-index:90;display:flex;flex-direction:column;background:#0a0a0a;color:#fff;overflow-y:auto;overscroll-behavior:contain;padding:0 0 max(16px,env(safe-area-inset-bottom))}
.mf-top{position:sticky;top:0;z-index:2;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px 10px 18px;background:rgba(10,10,10,.85)}
.mf-title{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 12px;margin:0;min-width:0}
.mf-title b{font-size:17px;overflow-wrap:anywhere}
.mf-title span{font-size:14px;opacity:.75;font-variant-numeric:tabular-nums}
.mf-ic{display:grid;place-items:center;flex:none;width:48px;height:48px;border:0;border-radius:999px;background:rgba(255,255,255,.14);color:#fff;cursor:pointer}
.mf-ic:focus-visible,.mf-ask:focus-visible{outline:3px solid #fff;outline-offset:2px}
.mf-stage{position:relative;flex:1 0 auto;display:grid;place-items:center;min-height:55vh;padding:8px 12px;touch-action:pan-y;user-select:none}
.mf-big{display:block;max-width:100%;max-height:calc(100vh - 220px);width:auto;height:auto;object-fit:contain;border-radius:6px}
.mf-prev,.mf-next{position:absolute;top:50%;transform:translateY(-50%)}
.mf-prev{left:8px}.mf-next{right:8px}
.mf-info{display:flex;flex-direction:column;gap:14px;width:100%;max-width:46rem;margin:0 auto;padding:12px 18px 8px;box-sizing:border-box}
.mf-line{margin:0;font-size:16px;line-height:1.5}
.mf-dl{display:flex;flex-wrap:wrap;gap:10px 24px;margin:0}
.mf-dl div{min-width:0}
.mf-dl dt{font-size:13px;opacity:.7}
.mf-dl dd{margin:0;font-size:16px;font-weight:600;overflow-wrap:anywhere}
.mf-ask{display:inline-flex;align-items:center;justify-content:center;gap:8px;align-self:flex-start;min-height:48px;padding:0 20px;border-radius:999px;background:var(--mf-acc,#fff);color:var(--mf-on,#111);font-size:15px;font-weight:700;text-decoration:none;box-shadow:0 0 0 1.5px rgba(255,255,255,.5)}
`;
