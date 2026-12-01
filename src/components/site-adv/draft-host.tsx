"use client";
// Phase 7 round 2 (docs/kit-grows.md, "Every design draws drafts"): where a website's drafted sections (`card.site.drafts`) are drawn
// on the designs that are not the Premium library page. The renderer is still the one in draft.tsx; this file only gives it a place
// and the tokens it reads, so a drafted section wears each design's own colours and corners instead of looking pasted in:
//
// * the WHOLE-PAGE designs (Showroom, Kitchen, Practice, Address, Campus, Desk, Profile, the bridal store): the shell (index.tsx)
//   hands the sections down through <DraftsProvider>, and each design's home page places them with ONE line — `<HomeDrafts />` at the
//   end of its <main>, after its own sections and before its footer. A design's palette lives in its own short names (--bg, --mu,
//   --ln, --acc …); `.dr-whole` maps them to the names the renderer reads.
// * the BASIC site (site-view.tsx): <BasicDrafts /> before the closing band. The basic site already has the palette's names; it
//   lacks the Premium section frame (ADV_BASE_CSS), so `.dr-basic` carries the few rules of it a drafted section needs.
//
// Nothing is drawn — and no CSS is added — for a card with no drafts, which today is every card.
import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import type { Card, CardLink } from "@/lib/types";
import { ImageLightbox } from "@/components/card-view";
import { buildContent } from "@/components/site-adv/content";
import { DRAFTS_PER_PAGE, DRAFT_CSS, DraftSection, type DraftCtx } from "@/components/site-adv/draft";
import type { RecipeContent } from "@/lib/kit-recipe";
import { trackClick } from "@/lib/track";

/** What a card carries, as the page draws it: at most three, never an error for anything else stored there. */
export const draftsOf = (card: Pick<Card, "site">): unknown[] => (Array.isArray(card.site?.drafts) ? card.site.drafts.slice(0, DRAFTS_PER_PAGE) : []);

/** A whole-page design's short token names → the names the renderer's CSS reads. Declared on the host, so they resolve against the
 *  design's own values and are inherited by the sections as plain colours (the ink tone then swaps them like any dark band). */
export const DRAFT_WHOLE_CSS = `
.dr-whole{--paper:var(--bg,#fff);--paper-2:color-mix(in srgb,var(--ink) 5%,var(--bg,#fff));--muted:var(--mu,color-mix(in srgb,var(--ink) 64%,transparent));--line:var(--ln,color-mix(in srgb,var(--ink) 12%,transparent));--accent:var(--acc,var(--ind,var(--m,var(--ink))));--on-accent:var(--acc-ink,#fff);--r-card:var(--r,16px);--r-img:var(--r,16px);--hero-ink:var(--ink);--hero-text:var(--bg,#fff);--hero-muted:color-mix(in srgb,var(--bg,#fff) 70%,transparent);--hero-line:color-mix(in srgb,var(--bg,#fff) 16%,transparent);font-size:16px;line-height:1.5}
`;

/** The basic site has no Premium section frame: these are the rules of it a drafted section stands on (shared.tsx ADV_BASE_CSS),
 *  with the basic site's own page width and side room. */
export const DRAFT_BASIC_CSS = `
.dr-basic .dr-sec{position:relative;padding-block:clamp(3rem,7vw,5rem);background:var(--paper,var(--surface,#fff));color:var(--ink)}
.dr-basic .dr-sec[data-tone=alt]{background:var(--paper-2,var(--surface-2,#f4f4f6))}
.dr-basic .dr-sec[data-tone=ink]{--ink:var(--hero-text,#fff);--muted:var(--hero-muted,rgba(255,255,255,.66));--line:var(--hero-line,rgba(255,255,255,.14));--paper:var(--hero-ink,#16181d);--paper-2:color-mix(in srgb,var(--hero-ink,#16181d) 86%,#fff);background:var(--hero-ink,#16181d);color:var(--hero-text,#fff)}
.dr-basic .dr-sec.hero-dark .btn-primary{background:var(--hero-text,#fff);color:var(--hero-ink,#16181d)}
.dr-basic .adv-wrap{width:100%;max-width:72rem;margin-inline:auto;padding-inline:20px}
@media (min-width:768px){.dr-basic .adv-wrap{padding-inline:24px}}
`;

/* ---- the whole-page designs: handed down by the shell, placed by the design ---- */

const DraftsCtx = createContext<ReactNode>(null);
/** The shell gives the drafted sections of the page on screen (null on every page but home, and for a card with none). */
export const DraftsProvider = DraftsCtx.Provider;
/** A whole-page design's one line: the website's drafted sections, after the home page's own sections. Draws nothing when there are none. */
export function HomeDrafts(): ReactNode {
  return useContext(DraftsCtx);
}

/** The drafted sections in a whole-page design's tokens. `c` and `x` are the page's own (the same the Premium page hands the renderer). */
export function WholeDrafts({ drafts, at, c, x }: { drafts: unknown[]; /** Each section's number in `site.drafts` (round 3: a page draws only the ones placed on it); absent = 1, 2, 3. */ at?: number[]; c: RecipeContent; x: DraftCtx }): ReactNode {
  if (!drafts.length) return null;
  return <div className="dr-host dr-whole">{drafts.map((d, i) => <DraftSection key={i} draft={d} n={at?.[i] ?? i + 1} c={c} x={x} />)}</div>;
}

/* ---- the basic site ---- */

/** The drafted sections on the basic site's home page: the card's content read the way the Premium page reads it (the recipe's
 *  sources are named for that object), the basic site's own buttons and its lightbox. Draws nothing for a card with no drafts. */
export function BasicDrafts({ card, lang, t, wa, phone, mapLink, waHref }: {
  card: Card; lang: string; t: (s: string) => string; wa?: CardLink; phone?: CardLink; mapLink?: CardLink; waHref: (text?: string) => string;
}): ReactNode {
  const drafts = draftsOf(card);
  const has = drafts.length > 0;
  const c = useMemo(() => (has ? buildContent(card, lang) : null), [has, card, lang]);
  const [zoom, setZoom] = useState<{ images: string[]; i: number; alt: string } | null>(null);
  if (!c) return null;
  const hi = lang === "hi";
  const x: DraftCtx = {
    hi, t, ui: (en, h) => (hi ? h : en), waHref, wa, phone, mapLink, track: (what) => trackClick(card.username, `site-${what}`),
    zoom: (images, i, alt) => setZoom({ images, i, alt: alt || c.name }),
  };
  return (
    <div className="dr-host dr-basic">
      <style dangerouslySetInnerHTML={{ __html: `${DRAFT_CSS}${DRAFT_BASIC_CSS}` }} />
      {drafts.map((d, i) => <DraftSection key={i} draft={d} n={i + 1} c={c} x={x} />)}
      {zoom && <ImageLightbox images={zoom.images} index={zoom.i} onIndex={(i) => setZoom({ ...zoom, i })} onClose={() => setZoom(null)} alt={zoom.alt} />}
    </div>
  );
}
