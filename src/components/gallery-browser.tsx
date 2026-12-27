"use client";
// THE gallery of every website and the phone card (owner, 21 Dec 2026: "program wise, state wise… search… video YouTube link se —
// aisa karo ki dobara miss na ho, hide na ho"). One drawing for every design — Standard (site-view.tsx), Premium (site-adv/page-more.tsx)
// and the phone card (card-view.tsx) — so a new design cannot leave out the search, the filters or the videos: a design gives its
// own colours and fonts (everything here is drawn in the text colour around it) and its own photo viewer (`onOpen`, which plays a
// YouTube video in place — nothing is uploaded). src/lib/gallery-programs.test.mjs fails the deploy if a renderer stops using it.
//
// What a visitor gets: a search box (program, place, state, date, caption), state / year / photos-videos chips, a card per album
// (cover, full name, place · state · date, counts) newest first, the album opened with its photos and videos, its own link
// (#p-<name>) to share, "show more" so a big gallery stays light, and "nothing found" with a way back.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Pic } from "@/components/pic";
import type { GalleryAlbum } from "@/lib/types";
import { dateText, programFacets, programMatches, programsOf, stateName, type GalleryItemIn, type Program } from "@/lib/gallery-programs";

const FIRST_ALBUMS = 12;
const FIRST_ITEMS = 24;
const noSub = () => () => {};

type Props = {
  items: GalleryItemIn[];
  albums?: GalleryAlbum[];
  /** The owner's switch: the album and photo added first are shown first (not set = the newest first). */
  oldFirst?: boolean;
  /** The visitor reads Hindi (the words of the page itself). */
  hi: boolean;
  /** The owner's words in the visitor's language (album names, places, captions). */
  t?: (s: string) => string;
  /** The design's own photo viewer: the pictures of what is open, the one tapped, its words. It plays a gallery video. */
  onOpen: (urls: string[], index: number, alt: string) => void;
  /** The phone card: two album cards and three photos across. */
  compact?: boolean;
  /** The photo's slot on the website, for the editor's tap-to-change (lib/site-slots.ts). */
  slotOf?: (url: string) => string | undefined;
};

const Pin = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z" /><circle cx="12" cy="9.5" r="2.5" /></svg>;
const Cal = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>;
const Find = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></svg>;
const Play = () => <span className="gbx-play" aria-hidden="true"><span>▶</span></span>;

export function GalleryBrowser({ items, albums = [], oldFirst = false, hi, t = (s) => s, onOpen, compact = false, slotOf }: Props) {
  const ui = (en: string, h: string) => (hi ? h : en);
  const programs = useMemo(() => programsOf(items, albums, oldFirst), [items, albums, oldFirst]);
  const facets = useMemo(() => programFacets(programs.filter((p) => p.key)), [programs]);
  const [q, setQ] = useState("");
  const [state, setState] = useState("");
  const [year, setYear] = useState("");
  const [kind, setKind] = useState<"" | "photo" | "video">("");
  const [openSlug, setOpenSlug] = useState("");
  const [nAlbums, setNAlbums] = useState(FIRST_ALBUMS);
  const [nItems, setNItems] = useState(FIRST_ITEMS);
  const [copied, setCopied] = useState(false);
  const top = useRef<HTMLDivElement>(null);

  // One album only (and nothing outside it): it is the gallery, opened.
  const single = programs.length === 1;
  const open = single ? programs[0] : programs.find((p) => p.slug === openSlug) ?? null;

  // A shared link (#p-<album>) opens that album. Not inside the editor's window, whose address belongs to the editor.
  const inFrame = useSyncExternalStore(noSub, () => window.self !== window.top, () => false);
  useEffect(() => {
    const h = decodeURIComponent(window.location.hash.slice(1));
    if (h.startsWith("p-") && programs.some((p) => p.slug === h.slice(2))) setOpenSlug(h.slice(2));
  }, [programs]);
  const go = (p: Program | null) => {
    setOpenSlug(p?.slug ?? ""); setNItems(FIRST_ITEMS); setCopied(false);
    if (!inFrame) {
      const h = window.location.hash;
      if (!h || h.startsWith("#p-")) history.replaceState(history.state, "", `${window.location.pathname}${window.location.search}${p ? `#p-${encodeURIComponent(p.slug)}` : ""}`);
    }
    requestAnimationFrame(() => { const r = top.current?.getBoundingClientRect(); if (r && r.top < 0) top.current?.scrollIntoView({ block: "start", behavior: "smooth" }); });
  };

  const nameOf = (p: Program) => (p.key ? t(p.name) : ui("More photos", "और फ़ोटो"));
  const counts = (p: { photos: number; videos: number }) => [
    p.photos ? (hi ? `${p.photos} फ़ोटो` : `${p.photos} ${p.photos === 1 ? "photo" : "photos"}`) : "",
    p.videos ? (hi ? `${p.videos} वीडियो` : `${p.videos} ${p.videos === 1 ? "video" : "videos"}`) : "",
  ].filter(Boolean).join(" · ");
  const meta = (p: Program) => {
    const where = [p.place ? t(p.place) : "", p.state ? stateName(p.state, hi) : ""].filter(Boolean).join(", ");
    const when = dateText(p.date, hi);
    if (!where && !when) return null;
    return <p className="gbx-meta">{where && <span><Pin />{where}</span>}{when && <span><Cal />{when}</span>}</p>;
  };
  const chip = (on: boolean, label: string, n: number | null, click: () => void, key: string) => (
    <button key={key} type="button" className="gbx-chip" aria-pressed={on} onClick={click}>{label}{n !== null && <small>{n}</small>}</button>
  );

  /* ---------- one album, open ---------- */
  if (open) {
    const both = open.photos > 0 && open.videos > 0;
    const list = open.items.filter((i) => !kind || (kind === "video") === i.video);
    const shown = list.slice(0, nItems);
    const share = async () => {
      const url = `${window.location.origin}${window.location.pathname}#p-${encodeURIComponent(open.slug)}`;
      const title = nameOf(open);
      try {
        if (navigator.share) { await navigator.share({ title, url }); return; }
      } catch { return; }
      try { await navigator.clipboard.writeText(url); setCopied(true); } catch { window.open(`https://wa.me/?text=${encodeURIComponent(`${title}\n${url}`)}`, "_blank", "noopener"); }
    };
    return (
      <div className="gbx" data-compact={compact || undefined} ref={top}>
        <style>{GBX_CSS}</style>
        <div className="gbx-head">
          {!single && <button type="button" className="gbx-back" onClick={() => go(null)}><span aria-hidden="true">←</span> {ui("All albums", "सभी albums")}</button>}
          {(open.key || !single) && <h3 className="gbx-title">{nameOf(open)}</h3>}
          {meta(open)}
          {open.note && <p className="gbx-note">{t(open.note)}</p>}
          <div className="gbx-acts">
            <span className="gbx-sum">{counts(open)}</span>
            {open.key && !inFrame && <button type="button" className="gbx-chip" onClick={() => void share()}>{copied ? ui("Link copied", "Link copy हो गया") : ui("Share", "Share करें")}</button>}
          </div>
          {both && <div className="gbx-row" role="group" aria-label={ui("Show", "दिखाएँ")}>
            {chip(!kind, ui("All", "सब"), open.items.length, () => setKind(""), "all")}
            {chip(kind === "photo", ui("Photos", "फ़ोटो"), open.photos, () => setKind("photo"), "photo")}
            {chip(kind === "video", ui("Videos", "वीडियो"), open.videos, () => setKind("video"), "video")}
          </div>}
        </div>
        <ul className="gbx-grid">
          {shown.map((it, i) => (
            <li key={it.url}>
              <button type="button" className="gbx-tile" onClick={() => onOpen(list.map((x) => x.url), i, it.label || nameOf(open))}
                aria-label={(it.video ? `${ui("Play video", "वीडियो चलाएँ")}: ` : "") + (it.label ? t(it.label) : `${nameOf(open)} ${i + 1}`)}>
                <Pic src={it.url} alt={it.label ? t(it.label) : nameOf(open)} sizes={compact ? "33vw" : "(min-width:900px) 25vw, 50vw"} slot={slotOf?.(it.url)} />
                {it.video && <Play />}
                {it.label && <span className="gbx-cap">{t(it.label)}</span>}
              </button>
            </li>
          ))}
        </ul>
        {list.length > shown.length && <div className="gbx-more"><button type="button" className="gbx-chip" onClick={() => setNItems((n) => n + FIRST_ITEMS)}>{ui("Show more", "और देखें")} <small>{list.length - shown.length}</small></button></div>}
      </div>
    );
  }

  /* ---------- every album ---------- */
  const f = { q, state, year, kind };
  const found = programs.filter((p) => programMatches(p, f, t));
  const shown = found.slice(0, nAlbums);
  const any = !!(q.trim() || state || year || kind);
  const total = programs.reduce((a, p) => ({ photos: a.photos + p.photos, videos: a.videos + p.videos }), { photos: 0, videos: 0 });
  const named = programs.filter((p) => p.key).length;
  const reset = () => { setQ(""); setState(""); setYear(""); setKind(""); setNAlbums(FIRST_ALBUMS); };
  return (
    <div className="gbx" data-compact={compact || undefined} ref={top}>
      <style>{GBX_CSS}</style>
      <div className="gbx-tools">
        <label className="gbx-search">
          <Find />
          <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setNAlbums(FIRST_ALBUMS); }} enterKeyHint="search"
            placeholder={programs.some((p) => p.place || p.state) ? ui("Search program, place, state", "Program, जगह, State खोजें") : ui("Search photos", "Photos खोजें")} aria-label={ui("Search the gallery", "Gallery में खोजें")} />
        </label>
        {facets.states.length > 0 && <div className="gbx-row" role="group" aria-label={ui("State", "State")}>
          {chip(!state, ui("All states", "सभी State"), null, () => setState(""), "all")}
          {facets.states.map(([s, n]) => chip(state === s, stateName(s, hi), n, () => setState(state === s ? "" : s), s))}
        </div>}
        {(facets.years.length > 0 || facets.both) && <div className="gbx-row" role="group" aria-label={ui("Show", "दिखाएँ")}>
          {facets.both && <>{chip(!kind, ui("Photos & videos", "फ़ोटो और वीडियो"), null, () => setKind(""), "k")}{chip(kind === "video", ui("Videos", "वीडियो"), total.videos, () => setKind(kind === "video" ? "" : "video"), "v")}</>}
          {facets.years.map(([y, n]) => chip(year === y, y, n, () => setYear(year === y ? "" : y), y))}
        </div>}
        <p className="gbx-sum" aria-live="polite">{any
          ? (hi ? `${found.length} album मिले` : `${found.length} ${found.length === 1 ? "album" : "albums"} found`)
          : [named ? (hi ? `${named} album` : `${named} ${named === 1 ? "album" : "albums"}`) : "", counts(total)].filter(Boolean).join(" · ")}</p>
      </div>
      {found.length === 0 ? (
        <div className="gbx-none"><p>{ui("Nothing found.", "कुछ नहीं मिला।")}</p><button type="button" className="gbx-chip" onClick={reset}>{ui("Show everything", "सब दिखाएँ")}</button></div>
      ) : (
        <ul className="gbx-cards">
          {shown.map((p) => {
            const cv = p.items.find((i) => i.url === p.cover);
            return (
              <li key={p.slug}>
                <button type="button" className="gbx-card" onClick={() => go(p)} aria-label={`${nameOf(p)} · ${counts(p)}`}>
                  <span className="gbx-cover">
                    {p.cover && <Pic src={p.cover} alt={nameOf(p)} sizes={compact ? "50vw" : "(min-width:900px) 33vw, (min-width:600px) 50vw, 100vw"} slot={slotOf?.(p.cover)} />}
                    {cv?.video && <Play />}
                    <span className="gbx-badge">{counts(p)}</span>
                  </span>
                  <span className="gbx-body"><strong className="gbx-name">{nameOf(p)}</strong>{meta(p)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {found.length > shown.length && <div className="gbx-more"><button type="button" className="gbx-chip" onClick={() => setNAlbums((n) => n + FIRST_ALBUMS)}>{ui("Show more albums", "और albums देखें")} <small>{found.length - shown.length}</small></button></div>}
    </div>
  );
}

// Drawn in the colour of the text around it (currentColor), so it sits in a light or a dark design alike.
export const GBX_CSS = `
.gbx{--gl:rgba(128,128,128,.32);--gs:rgba(128,128,128,.09);--gr:var(--r-card,16px);display:block;text-align:left;scroll-margin-top:96px}
@supports (color:color-mix(in srgb,red 50%,blue)){.gbx{--gl:color-mix(in srgb,currentColor 16%,transparent);--gs:color-mix(in srgb,currentColor 6%,transparent)}}
.gbx *{box-sizing:border-box}
.gbx-tools{display:grid;gap:12px;margin:0 0 22px}
.gbx-search{position:relative;display:block;max-width:560px}
.gbx-search svg{position:absolute;left:15px;top:50%;width:18px;height:18px;transform:translateY(-50%);opacity:.55;pointer-events:none}
.gbx-search input{width:100%;min-height:48px;margin:0;padding:0 16px 0 44px;border:1px solid var(--gl);border-radius:999px;background:var(--gs);color:inherit;font:inherit;font-size:16px;-webkit-appearance:none;appearance:none}
.gbx-search input::placeholder{color:inherit;opacity:.55}
.gbx-search input:focus{outline:2px solid currentColor;outline-offset:1px}
.gbx-row{display:flex;gap:8px;overflow-x:auto;padding:2px 1px;scrollbar-width:none;-webkit-overflow-scrolling:touch}
.gbx-row::-webkit-scrollbar{display:none}
.gbx-chip{flex:none;display:inline-flex;align-items:center;gap:7px;min-height:40px;margin:0;padding:0 15px;border:1px solid var(--gl);border-radius:999px;background:transparent;color:inherit;font:inherit;font-size:14px;font-weight:500;line-height:1.2;white-space:nowrap;cursor:pointer}
.gbx-chip small{font-size:12px;opacity:.6}
.gbx-chip[aria-pressed=true]{border-color:currentColor;box-shadow:inset 0 0 0 1px currentColor;font-weight:700}
.gbx-chip:focus-visible,.gbx-card:focus-visible,.gbx-tile:focus-visible,.gbx-back:focus-visible{outline:2px solid currentColor;outline-offset:2px}
.gbx-sum{margin:0;font-size:13.5px;opacity:.68}
.gbx-cards{list-style:none;margin:0;padding:0;display:grid;gap:18px;grid-template-columns:repeat(auto-fill,minmax(min(100%,260px),1fr))}
.gbx-cards>li,.gbx-grid>li{margin:0;padding:0;min-width:0}
.gbx-card{display:flex;flex-direction:column;width:100%;height:100%;margin:0;padding:0;border:1px solid var(--gl);border-radius:var(--gr);overflow:hidden;background:var(--gs);color:inherit;font:inherit;text-align:left;cursor:pointer;transition:transform .25s,border-color .25s}
.gbx-card:hover{transform:translateY(-2px);border-color:currentColor}
.gbx-cover{position:relative;display:block;aspect-ratio:4/3;overflow:hidden;background:var(--gs)}
.gbx-cover img,.gbx-tile img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.gbx-badge{position:absolute;right:10px;bottom:10px;padding:4px 10px;border-radius:999px;background:rgba(0,0,0,.62);color:#fff;font-size:12px;font-weight:600;line-height:1.3}
.gbx-body{display:grid;gap:7px;padding:14px 16px 16px}
.gbx-name{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden;font-size:16.5px;font-weight:650;line-height:1.32;overflow-wrap:anywhere}
.gbx-meta{display:flex;flex-wrap:wrap;gap:4px 14px;margin:0;font-size:13.5px;line-height:1.35;opacity:.75}
.gbx-meta span{display:inline-flex;align-items:center;gap:5px}
.gbx-meta svg{width:15px;height:15px;flex:none}
.gbx-head{display:grid;gap:9px;margin:0 0 18px}
.gbx-back{justify-self:start;display:inline-flex;align-items:center;gap:7px;min-height:42px;margin:0;padding:0 15px 0 11px;border:1px solid var(--gl);border-radius:999px;background:transparent;color:inherit;font:inherit;font-size:14.5px;cursor:pointer}
.gbx-title{margin:6px 0 0;font-size:clamp(1.3rem,2.6vw,1.8rem);font-weight:650;line-height:1.25;overflow-wrap:anywhere}
.gbx-note{margin:0;max-width:65ch;font-size:15.5px;line-height:1.55;opacity:.82}
.gbx-acts{display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px}
.gbx-grid{list-style:none;margin:0;padding:0;display:grid;gap:10px;grid-template-columns:repeat(auto-fill,minmax(min(46%,210px),1fr))}
.gbx-tile{position:relative;display:block;width:100%;aspect-ratio:1;margin:0;padding:0;border:0;border-radius:calc(var(--gr)*.7);overflow:hidden;background:var(--gs);cursor:zoom-in}
.gbx-cap{position:absolute;inset:auto 0 0 0;padding:22px 10px 8px;background:linear-gradient(transparent,rgba(0,0,0,.68));color:#fff;font-size:12.5px;line-height:1.3;text-align:left}
.gbx-play{position:absolute;inset:0;display:grid;place-items:center;pointer-events:none}
.gbx-play span{display:grid;place-items:center;width:50px;height:50px;padding-left:3px;border-radius:50%;background:rgba(0,0,0,.62);color:#fff;font-size:18px}
.gbx-more{display:flex;justify-content:center;margin-top:22px}
.gbx-none{display:grid;justify-items:start;gap:12px;padding:26px 0;font-size:15.5px}
.gbx-none p{margin:0}
.gbx[data-compact] .gbx-cards{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.gbx[data-compact] .gbx-body{gap:5px;padding:9px 10px 11px}
.gbx[data-compact] .gbx-name{font-size:13.5px}
.gbx[data-compact] .gbx-meta{gap:2px 10px;font-size:11.5px}
.gbx[data-compact] .gbx-badge{right:6px;bottom:6px;padding:2px 8px;font-size:10.5px}
.gbx[data-compact] .gbx-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
.gbx[data-compact] .gbx-play span{width:34px;height:34px;font-size:12px}
.gbx[data-compact] .gbx-search input{min-height:44px;font-size:15px}
@media (prefers-reduced-motion:reduce){.gbx-card{transition:none}.gbx-card:hover{transform:none}}
`;
