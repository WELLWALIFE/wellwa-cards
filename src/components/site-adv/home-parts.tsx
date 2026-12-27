"use client";
// The Home page's sections one under the other, for every design that keeps them in one list (lib/home-parts.ts): the seven whole-page
// designs, the bridal store, and a design made of sections on a website that came complete from its template. Each stands in
// `data-wsec` (its key): the editor's window finds it by that name, moves it, hides it and opens it — the same in every design.
//
// The page itself (index.tsx) hands down the list in the owner's order and how a section the owner added is drawn; a design only says
// how its own sections look. With nothing handed down (a design drawn alone in a test) the design's own order is used.
import { Fragment, createContext, useContext, type ReactNode } from "react";
import { isOwnKey, showroomOrder, type HomeKey, type ShowroomParts, type ShowroomSection } from "@/lib/site-advanced";

export type HomeOrder = {
  /** Every section in its place, the hidden ones too (lib/home-parts.ts homeKeys). */
  keys: HomeKey[];
  /** A section the owner added, by its block's id, in the design's section style. `name`: its place in the list, for its wrapper. */
  own: (id: string, index: number, name?: string) => ReactNode;
  /** What the owner added right after a section ("hero" = under the banner): the sections from "More sections" (site.drafts). */
  after?: (key: string) => ReactNode;
};
const Ctx = createContext<HomeOrder | null>(null);
export const HomeOrderProvider = Ctx.Provider;

export function HomeParts({ list, parts, draw, inner, last }: {
  list: readonly ShowroomSection[]; parts?: ShowroomParts;
  /** The design's own sections: ready, or drawn by their place on the page (a design whose bands alternate). */
  draw: { [K in ShowroomSection]?: ReactNode | ((index: number) => ReactNode) };
  /** A whole-page design: its class for the shared section style inside its shell ("kt-inner"). None = the page is made of such sections. */
  inner?: string;
  /** What stands above the last band (the drafted sections, the modules); at the end when that band is not the last one. */
  last?: ReactNode;
}): ReactNode {
  const order = useContext(Ctx);
  const hide = new Set<string>(parts?.hide ?? []);
  const all: HomeKey[] = order?.keys.length ? order.keys : showroomOrder(parts, list);
  // (a section with nothing to say is left out here, so the bands keep alternating)
  const keys = all.filter((k) => !hide.has(k) && (isOwnKey(k) || !!draw[k]));
  const end = keys[keys.length - 1] === "talk" ? keys.length - 1 : keys.length;
  const one = (k: HomeKey, i: number) => {
    if (isOwnKey(k)) return inner ? <div key={k} data-wsec={k} style={{ display: "contents" }}><div className={`own-part ${inner}`}>{order?.own(k.slice(4), i)}</div></div> : <Fragment key={k}>{order?.own(k.slice(4), i, k)}</Fragment>;
    const body = draw[k];
    return <div key={k} data-wsec={k} style={{ display: "contents" }}>{typeof body === "function" ? body(i) : body}</div>;
  };
  // What was added after a section stands there also while that section is hidden or empty: it is never lost.
  const more = (k: string) => { const m = order?.after?.(k); return m ? <Fragment key={`after-${k}`}>{m}</Fragment> : null; };
  const rows: ReactNode[] = [more("hero")];
  let n = 0;
  for (const k of all) {
    if (keys.includes(k)) { if (n === end) rows.push(<Fragment key="last">{last}</Fragment>); rows.push(one(k, n)); n++; }
    rows.push(more(k));
  }
  if (end === keys.length) rows.push(<Fragment key="last">{last}</Fragment>);
  return <>{rows}</>;
}

/** A section the owner added takes no extra room above and below (the design's inner pages do). */
export const HOME_PARTS_CSS = `.own-part[class]{padding:0}.own-part:empty{display:none}
.site[data-adv] .own-part[class] .adv-sec[data-sec]:is([data-tone=paper],[data-tone=alt]){background-color:transparent;border-top:0}
.site[data-adv] .own-part[class] .adv-sec[data-sec]:is([data-tone=paper],[data-tone=alt])::before{display:none}`;

/** A design made of sections on a complete website (lib/home-parts.ts). The website is new: one line about the business, an address without
 *  timings. Three layouts left half the page empty then; here they use the whole width. (A drop cap needs a paragraph under it.) */
export const HOME_LIST_CSS = `
.site[data-adv]:lang(en) [data-wsec] .aba-short .aba-body>p:first-child::first-letter{float:none;padding:0;font:inherit;color:inherit}
/* a phone: the price and the button under the item, so its name has the whole line ("Shop on Main Market Road" took four) */
@media (max-width:639px){
[data-wsec] .cpl-row[data-thumbs]{grid-template-columns:auto minmax(0,1fr)}
[data-wsec] .cpl-row>.cpl-end{grid-column:2;flex-direction:row;align-items:center;justify-content:flex-start;text-align:left}
[data-wsec] .cpl-row .cpl-p{align-items:flex-start}
}
@media (min-width:900px){
[data-wsec] .aba.aba-short:has(>.aba-lead>.aba-inset){grid-template-columns:minmax(0,1.08fr) minmax(0,.92fr);grid-template-rows:auto auto auto 1fr;gap:var(--s5) clamp(2rem,6vw,6rem);align-items:start}
[data-wsec] .aba.aba-short>.aba-lead:has(>.aba-inset){display:contents}
[data-wsec] .aba.aba-short>.aba-lead>.aba-inset{grid-column:2;grid-row:1/-1;width:100%;margin:0;aspect-ratio:1;max-height:520px}
[data-wsec] .aba.aba-short>.aba-lead>.aba-inset .aba-stamp{right:var(--s3);bottom:var(--s3)}
[data-wsec] .aba.aba-short:has(>.aba-lead>.aba-inset)>.aba-body{grid-column:1;padding-top:0}
[data-wsec] .avs:not([data-hours])>div{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,.9fr);column-gap:clamp(2rem,6vw,6rem);align-items:center}
[data-wsec] .avs:not([data-hours])>div>.adv-head{grid-column:1;grid-row:1/span 2}
[data-wsec] .avs:not([data-hours])>div>:not(.adv-head){grid-column:2}
}
@media (min-width:960px){
[data-wsec] .cd-grid[data-solo] .cd-info:has(>.cd-map):not(:has(>.cd-hours,>.cd-card)){grid-template-columns:minmax(0,1.1fr) minmax(0,.9fr);column-gap:clamp(2rem,6vw,6rem)}
[data-wsec] .cd-info:has(>.cd-map):not(:has(>.cd-hours,>.cd-card))>:is(.cd-hot,.cd-write){grid-column:1}
[data-wsec] .cd-info:has(>.cd-map):not(:has(>.cd-hours,>.cd-card))>.cd-hot{border-bottom:0;padding-bottom:0}
[data-wsec] .cd-info:not(:has(>.cd-hours,>.cd-card))>.cd-map{grid-column:2;grid-row:1/span 2}
}`;
