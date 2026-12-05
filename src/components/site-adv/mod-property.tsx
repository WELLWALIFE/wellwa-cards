"use client";
// Website modules C — Property listing on the website (docs/website-framework.md, round 7 "Modules C"; lib/module-property.ts). The
// owner's items whose Details rows say Type / BHK / Area / Locality / Status, as cards: photo, the owner's type and BHK, name, price
// (or "Price on request"), area, locality, status, and a site-visit button (BookTime: the booking sheet when the owner has booking
// hours, else WhatsApp with a line naming the listing, else a call). Above them chips filter by type, BHK and budget (lakhs / crores) —
// wrapping rows, never a sideways scroll — and a filter that leaves nothing says "No listing matches" with a reset.
//   • On the Address design (estate.tsx) it takes the place of the design's own listings section (one line there), so the listings are
//     drawn once and each photo picked avoids the banner, the owner's word and the gallery (`avoid`).
//   • Everywhere else (the Premium page, the other whole-page designs) it is drawn by ModuleSections; the items' cover photos are
//     already on that page in its items section, so a card here shows a listing's OTHER photo when it has one, else none.
// Only the owner's words and photos; nothing is drawn for a value not written.
import { useMemo, useState, type ReactNode } from "react";
import type { Card, CardLink } from "@/lib/types";
import { Pic } from "@/components/pic";
import { Sec } from "@/components/site-adv/shared";
import { BookTime } from "@/components/site-adv/book-time";
import { activeAdvanced } from "@/lib/site-advanced";
import { cardItems, modulesOf } from "@/lib/site-modules";
import { NO_FILTER, chipsOf, listingsOf, matches, visitService, type Listing, type PropFilter } from "@/lib/module-property";

type PropCtx = {
  card: Card; hi: boolean; t: (s: string) => string; ui: (en: string, hi: string) => string; wa?: CardLink; phone?: CardLink;
  waHref: (text?: string) => string; track: (k: string) => void; zoom?: (images: string[], index: number, alt?: string) => void;
};

/** Is the property module on for this card? (its CSS is added only then) */
export const propertyOn = (card: Card): boolean => modulesOf(card).property?.on === true;

/** The Address design draws the listings in its own listings section (unless the owner hid that section): ModuleSections then skips it. */
export function drawnByDesign(card: Card): boolean {
  const spec = activeAdvanced(card.site, card.username);
  if (!spec || !/\|fix:[a-z]+-estate\b/.test(spec.seed ?? "")) return false;
  return !((spec.parts as { hide?: string[] } | undefined)?.hide ?? []).includes("estate-listings");
}

/** On the Address design: does the property section take the place of the design's own listings? (on, and an item is a listing) */
export const propertyTakesOver = (card: Card): boolean => propertyOn(card) && listingsOf(cardItems(card)).length > 0;

/** The listings section. `inDesign`: drawn by the Address design in place of its listings; `avoid`: photos already on that page. */
export function PropertySection({ x, inDesign = false, avoid = [] }: { x: PropCtx; inDesign?: boolean; avoid?: (string | undefined)[] }) {
  const list = useMemo(() => listingsOf(cardItems(x.card)), [x.card]);
  const [f, setF] = useState<PropFilter>(NO_FILTER);
  const chips = useMemo(() => chipsOf(list, x.hi), [list, x.hi]);
  // One photo per listing, each once on the page (a few listings: no need to keep it between draws). Off the Address design the page's
  // own photos are not known here: every photo the card holds outside its items, and every item's cover, is left to the page.
  const used = new Set([...(avoid.filter(Boolean) as string[]), ...(inDesign ? [] : pagePhotos(x.card))]);
  const pics = new Map<Listing, string>();
  for (const l of list) {
    const u = (inDesign ? l.photos : l.photos.slice(1)).find((p) => !used.has(p));
    if (u) { pics.set(l, u); used.add(u); }
  }
  if (!x.card || !propertyOn(x.card) || !list.length || (!inDesign && drawnByDesign(x.card))) return null;

  const shown = list.filter((l) => matches(l, f));
  const active = !!(f.kind || f.bhk || f.budget);
  const reset = () => { setF(NO_FILTER); x.track("mp-reset"); };
  const pick = <K extends keyof PropFilter>(k: K, v: PropFilter[K]) => { setF((o) => ({ ...o, [k]: o[k] === v ? NO_FILTER[k] : v })); x.track(`mp-filter-${k}`); };
  const info = (x.card.site as { showcase?: boolean } | undefined)?.showcase === true;
  const title = x.ui("Properties on offer", "हमारी प्रॉपर्टी");
  const groups = [
    chips.kind.length > 0 && <Group key="k" label={x.ui("Type", "प्रकार")}>{chips.kind.map((c) => <Chip key={c.value} on={f.kind === c.value} onClick={() => pick("kind", c.value)}>{c.label}</Chip>)}</Group>,
    chips.bhk.length > 0 && <Group key="b" label="BHK">{chips.bhk.map((c) => <Chip key={c.value} on={f.bhk === c.value} onClick={() => pick("bhk", c.value)}>{c.label}</Chip>)}</Group>,
    chips.budget.length > 0 && <Group key="g" label={x.ui("Budget", "बजट")}>{chips.budget.map((c) => <Chip key={c.value} on={f.budget === c.value} onClick={() => pick("budget", c.value)}>{c.label}</Chip>)}</Group>,
  ].filter(Boolean);

  const body = (
    <Sec k="property" label={title}>
      <div className="md-head"><h2 className="adv-h2">{title}</h2></div>
      {groups.length > 0 && <div className="mp-filters" role="group" aria-label={x.ui("Filter the listings", "लिस्टिंग छाँटें")}>{groups}</div>}
      {groups.length > 0 && (
        <p className="mp-count" aria-live="polite">
          <span>{active ? x.ui(`${shown.length} of ${list.length} listings`, `${list.length} में से ${shown.length} लिस्टिंग`) : x.ui(`${list.length} listings`, `${list.length} लिस्टिंग`)}</span>
          {active && shown.length > 0 && <button type="button" className="mp-reset" onClick={reset}>{x.ui("Clear filters", "फ़िल्टर हटाएँ")}</button>}
        </p>
      )}
      {shown.length === 0
        ? (
          <div className="mp-none" role="status">
            <p>{x.ui("No listing matches", "कोई लिस्टिंग मेल नहीं खाती")}</p>
            <button type="button" className="md-btn md-btn-line" onClick={reset}>{x.ui("Show all listings", "सभी लिस्टिंग देखें")}</button>
          </div>
        )
        : (
          <ul className="mp-list">
            {shown.map((l) => {
              const pic = pics.get(l);
              const facts: [string, string][] = [
                [x.ui("Area", "क्षेत्रफल"), l.area], [x.ui("Locality", "इलाका"), l.locality], [x.ui("Status", "स्थिति"), l.statusText],
              ].filter(([, v]) => v) as [string, string][];
              const kind = [l.kindText && x.t(l.kindText), l.bhkText && x.t(l.bhkText)].filter(Boolean).join(" · ");
              return (
                <li key={l.name} className="mp-card">
                  {pic && (
                    <button type="button" className="mp-pic" onClick={() => x.zoom?.(l.photos, Math.max(0, l.photos.indexOf(pic)), x.t(l.name))} aria-label={x.ui(`Photos of ${l.name}`, `${l.name} की फ़ोटो`)}>
                      <Pic src={pic} alt={x.t(l.name)} w={640} sizes="(min-width:1040px) 360px, (min-width:720px) 50vw, 100vw" />
                    </button>
                  )}
                  <div className="mp-txt">
                    {kind && <p className="mp-kind">{kind}</p>}
                    <h3>{x.t(l.name)}</h3>
                    {l.price ? <p className="mp-price">{l.price}</p> : <p className="mp-price" data-ask="">{x.ui("Price on request", "दाम पूछें")}</p>}
                    {facts.length > 0 && <dl className="mp-facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{x.t(v)}</dd></div>)}</dl>}
                    {!info && (
                      <BookTime username={x.card.username} x={x} service={visitService(l, x.hi)} label={x.ui("Book a site visit", "साइट विज़िट बुक करें")}
                        className="md-btn mp-visit" icon={false} onOpen={() => x.track("mp-visit")} />
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
    </Sec>
  );
  return inDesign ? <div className="dr-whole md-host">{body}</div> : body;
}

const PHOTO = /^(https:\/\/|\/(?!\/))\S+\.(jpe?g|png|webp|avif|gif)(\?\S*)?$/i;
/** Every photo address in the card except its items' other photos: the banner, gallery, about, logo… and each item's cover. */
export function pagePhotos(card: Card): string[] {
  const out = new Set<string>();
  const walk = (v: unknown, depth: number): void => {
    if (depth > 12 || v == null) return;
    if (typeof v === "string") { if (PHOTO.test(v.trim())) out.add(v.trim()); return; }
    if (Array.isArray(v)) { for (const e of v) walk(e, depth + 1); return; }
    if (typeof v !== "object") return;
    const o = v as Record<string, unknown>;
    if (o.kind === "product" && Array.isArray(o.items)) {
      for (const it of o.items as { images?: string[]; imageUrl?: string }[]) { const c = it?.images?.[0] ?? it?.imageUrl; if (c) out.add(c.trim()); }
      return;
    }
    for (const k of Object.keys(o)) walk(o[k], depth + 1);
  };
  walk(card, 0);
  return [...out];
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return <div className="mp-fg"><p className="mp-fk">{label}</p><div className="mp-chips">{children}</div></div>;
}
function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return <button type="button" aria-pressed={on} onClick={onClick}>{children}</button>;
}

/** The CSS of the property section ("" when the module is off). Uses the module colours of `.md-host` (modules.tsx). */
export const propertyCss = (card: Card): string => (propertyOn(card) ? PROPERTY_CSS : "");

export const PROPERTY_CSS = `
.mp-filters{display:flex;flex-direction:column;gap:12px;margin-bottom:14px}
.mp-fg{display:flex;flex-direction:column;gap:6px;min-width:0}
.mp-fk{margin:0;font-size:15px;font-weight:600}
@media(min-width:720px){.mp-fg{flex-direction:row;align-items:center;gap:12px}.mp-fk{flex:none;width:5.5rem}}
.mp-chips{display:flex;flex-wrap:wrap;gap:8px;min-width:0}
.mp-chips button{min-height:44px;padding:0 14px;border:1px solid var(--md-line);border-radius:999px;background:transparent;color:inherit;font:inherit;font-size:15px;cursor:pointer;max-width:100%;overflow-wrap:anywhere}
.mp-chips button[aria-pressed=true]{background:var(--md-acc);border-color:var(--md-acc);color:var(--md-on)}
.mp-count{display:flex;flex-wrap:wrap;align-items:center;gap:0 12px;min-height:44px;margin:0 0 12px;font-size:15px;color:var(--md-mu)}
.mp-reset{min-height:44px;padding:0 4px;border:0;background:none;color:var(--md-acc);font:inherit;font-size:15px;font-weight:700;text-decoration:underline;cursor:pointer}
.mp-list{list-style:none;margin:0;padding:0;display:grid;gap:16px;grid-template-columns:minmax(0,1fr)}
@media(min-width:720px){.mp-list{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(min-width:1040px){.mp-list{grid-template-columns:repeat(3,minmax(0,1fr))}}
.mp-card{display:flex;flex-direction:column;border:1px solid var(--md-line);border-radius:var(--md-r);background:var(--paper,#fff);overflow:hidden;min-width:0}
.mp-pic{display:block;width:100%;aspect-ratio:4/3;padding:0;border:0;background:var(--md-line);cursor:zoom-in;overflow:hidden}
.mp-pic img{display:block;width:100%;height:100%;object-fit:cover}
.mp-txt{display:flex;flex-direction:column;gap:8px;flex:1;padding:16px 16px 18px;min-width:0}
.mp-kind{margin:0;font-size:14px;font-weight:600;color:var(--md-acc);overflow-wrap:anywhere}
.mp-txt h3{margin:0;font-size:clamp(1.1rem,2.4vw,1.3rem);line-height:1.25;overflow-wrap:anywhere}
.mp-price{margin:0;font-size:clamp(1.25rem,3.4vw,1.5rem);font-weight:700;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.mp-price[data-ask]{font-size:16px;font-weight:600;color:var(--md-mu)}
.mp-facts{margin:0;border-top:1px solid var(--md-line)}
.mp-facts div{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid var(--md-line);font-size:15px}
.mp-facts dt{flex:none;color:var(--md-mu)}
.mp-facts dd{margin:0;min-width:0;text-align:right;overflow-wrap:anywhere}
.mp-visit{width:100%;margin-top:auto}
.mp-none{display:flex;flex-direction:column;align-items:flex-start;gap:12px;padding:20px;border:1px dashed var(--md-line);border-radius:var(--md-r)}
.mp-none p{margin:0;font-size:17px;font-weight:600}
`;
