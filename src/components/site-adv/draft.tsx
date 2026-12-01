"use client";
// Phase 7 of docs/website-engine-roadmap.md (docs/kit-grows.md): the ONE renderer of every drafted section. A drafted section is a
// recipe — data, never code (src/lib/kit-recipe.ts) — and this file is the only thing that turns one into a page. So whatever the AI
// drafts, the same rules hold, because they are written here once:
// * the recipe is checked again on every draw (safeRecipe): an entry that does not pass draws nothing;
// * every word, photo and number comes from the card through drawRecipe() and sits in its named slot (`data-slot`); the recipe's own
//   heading and line are `draft.<n>.title / .lede`;
// * a primitive with nothing to show is left out, and a section that would be too thin is not drawn at all (returns null);
// * the layout is phone-first: one column by default, and the wider arrangements switch on by the section's OWN width (container
//   queries), so a browser that does not know them simply keeps the phone layout — and a 390 px preview frame shows the phone truly;
// * no inline style, no colour, size or font from the recipe: its tokens only pick between the classes below (`dr-` prefix).
//
// Drawn only where a card explicitly carries drafts (`card.site.drafts`): the Premium home page (index.tsx), the whole-page designs
// and the basic site (draft-host.tsx gives those two a place and their own tokens), Super Admin → Kit inbox and the bench's preview
// page (/preview/kit-draft) on a sample shop.
import type { ReactNode } from "react";
import { Pic } from "@/components/pic";
import { Btn, type AdvCtx } from "@/components/site-adv/shared";
import { drawRecipe, safeRecipe, type DrawnPart, type DrawnRow, type DrawnText, type RecipeContent } from "@/lib/kit-recipe";

/** What the renderer needs from the page: the language, the translator of the owner's words, and what the buttons do. */
export type DraftCtx = Pick<AdvCtx, "hi" | "t" | "ui" | "waHref" | "wa" | "phone" | "mapLink" | "track" | "zoom">;

const RATIO_CLASS: Record<string, string> = { "1/1": "dr-r-11", "4/3": "dr-r-43", "4/5": "dr-r-45", "16/9": "dr-r-169" };
const httpOk = (u?: string) => !!u && /^https?:\/\//i.test(u.trim());

/**
 * One drafted section. `draft` is what the card (or the inbox) holds — a recipe, or `{ recipe }` — and is trusted for nothing;
 * `n` is its place among the page's drafts (from 1). Returns null when the recipe is not safe or the card has too little for it.
 */
export function DraftSection({ draft, n, c, x }: { draft: unknown; n: number; c: RecipeContent; x: DraftCtx }): ReactNode {
  const raw = draft && typeof draft === "object" && "recipe" in draft ? (draft as { recipe: unknown }).recipe : draft;
  const recipe = safeRecipe(raw);
  if (!recipe) return null;
  const map = httpOk(c.visit?.mapUrl) ? c.visit!.mapUrl.trim() : httpOk(x.mapLink?.value) ? x.mapLink!.value.trim() : "";
  const d = drawRecipe(recipe, c, { n, hi: x.hi, can: { whatsapp: !!x.wa, call: !!x.phone, map: !!map } });
  if (!d) return null;

  const say = (l: DrawnText) => (l.own ? x.t(l.text) : l.text);
  const line = (l: DrawnText | undefined, cls: string) => (l ? <span className={cls} data-slot={l.slot || undefined}>{say(l)}</span> : null);
  const photo = (p: { src: string; slot: string; alt: string }, cls: string) => (
    <div className={`dr-ph ${cls}`}><Pic src={p.src} alt={x.t(p.alt)} className="dr-img" sizes="(min-width: 1024px) 50vw, 100vw" slot={p.slot} onClick={() => x.zoom([p.src], 0, p.alt)} /></div>
  );
  const row = (r: DrawnRow, show: string) => (
    <li key={r.n}>
      {r.photo && photo(r.photo, show === "cards" ? "" : "dr-thumb")}
      {(r.title || r.text) && <div className="dr-b">{line(r.title, "dr-t")}{line(r.text, "dr-x")}</div>}
      {line(r.meta, "dr-m")}
    </li>
  );
  const part = (p: DrawnPart, i: number): ReactNode => {
    switch (p.p) {
      case "heading": return <h2 key={i} className={`dr-h dr-h-${p.size}`} data-slot={p.line.slot}>{say(p.line)}</h2>;
      case "lede": return <p key={i} className="dr-lede" data-slot={p.line.slot}>{say(p.line)}</p>;
      case "photo": return <div key={i} className={`dr-ph ${RATIO_CLASS[p.ratio]}`}><Pic src={p.src} alt={x.t(p.alt)} className="dr-img" sizes="(min-width: 1024px) 60vw, 100vw" slot={p.slot} onClick={() => x.zoom([p.src], 0, p.alt)} /></div>;
      case "facts": return <dl key={i} className="dr-facts">{p.rows.map((f, k) => <div key={k} data-slot={f.slot}><dt>{x.t(f.value)}</dt><dd>{x.t(f.label)}</dd></div>)}</dl>;
      case "list": {
        const List = p.show === "numbered" ? "ol" : "ul";
        return <List key={i} className={`dr-list dr-${p.show} dr-c${p.cols}`} data-slot={p.slot}>{p.rows.map((r) => row(r, p.show))}</List>;
      }
      case "buttons": return (
        <div key={i} className="dr-btns">
          {p.actions.map((a, k) => {
            const kind = k === 0 ? "primary" as const : "ghost" as const;
            if (a === "whatsapp") return <Btn key={a} href={x.waHref()} kind={kind} external slot="contact.whatsapp" onClick={() => x.track("draft-whatsapp")}>{x.ui("Ask on WhatsApp", "WhatsApp पर पूछें")}</Btn>;
            if (a === "call") return <Btn key={a} href={`tel:${(x.phone?.value ?? "").replace(/[^\d+]/g, "")}`} kind={kind} slot="contact.phone" onClick={() => x.track("draft-call")}>{x.ui("Call now", "अभी कॉल करें")}</Btn>;
            return <Btn key={a} href={map} kind={kind} external slot="visit.map" onClick={() => x.track("draft-map")}>{x.ui("Get directions", "रास्ता देखें")}</Btn>;
          })}
        </div>
      );
    }
  };

  return (
    <section id={`adv-draft-${n}`} data-draft={d.id} data-tone={d.tone} data-reveal aria-label={x.hi ? recipe.name.hi || recipe.name.en : recipe.name.en} className={`adv-sec dr-sec ${d.tone === "ink" ? "hero-dark" : ""}`}>
      <div className="adv-wrap">
        <div className="dr-box">
          <div className={`dr dr-${d.layout} dr-al-${d.align}`}>
            {d.side && <div className="dr-side">{photo(d.side, RATIO_CLASS[d.side.ratio])}</div>}
            <div className="dr-main">{d.parts.map(part)}</div>
          </div>
        </div>
      </div>
    </section>
  );
}

/** How many drafted sections one page draws at most (the rest are ignored, never an error). */
export const DRAFTS_PER_PAGE = 3;

/** The renderer's whole CSS. Colours, corners and faces are the website's own tokens (advancedVars); sizes are fixed steps that grow
 *  with the section's own width. Phone rules first: nothing under 13 px, buttons 48 px (the site's own), long words wrap.
 *  The type and corner tokens carry a fallback: the basic site has the palette but not every Premium token (draft-host.tsx). */
export const DRAFT_CSS = `
.dr-box{container-type:inline-size;container-name:dr}
.dr{display:grid;gap:28px;min-width:0}
.dr-side{min-width:0}
.dr-main{display:grid;gap:20px;min-width:0;align-content:start;justify-items:start}
.dr-main>*{min-width:0;margin:0}
.dr-al-center .dr-main{text-align:center;justify-items:center}
.dr-h{font-family:var(--font-display,var(--look-head,inherit));font-weight:var(--display-w,var(--head-w,600));letter-spacing:var(--display-tr,-.02em);line-height:1.08;font-size:1.75rem;color:var(--ink);overflow-wrap:anywhere;text-wrap:balance;max-width:24ch}
.dr-h-l{font-size:2.1rem}
.site:lang(hi) .dr-h{line-height:1.32;letter-spacing:0;font-weight:var(--display-w-hi,600)}
.dr-lede{font-size:1.0625rem;line-height:1.55;color:var(--muted);max-width:54ch;overflow-wrap:anywhere}
.dr-ph{position:relative;overflow:hidden;width:100%;border-radius:var(--r-img,8px);background:var(--paper-2)}
.dr-img{position:absolute;inset:0;display:block;width:100%;height:100%;object-fit:cover;cursor:zoom-in}
.dr-r-11{aspect-ratio:1/1}.dr-r-43{aspect-ratio:4/3}.dr-r-45{aspect-ratio:4/5}.dr-r-169{aspect-ratio:16/9}
.dr-side .dr-ph{max-height:440px}
.dr-main>.dr-ph{max-width:560px}
.dr-main>.dr-ph.dr-r-169{max-width:860px}
.dr-list{list-style:none;padding:0;margin:0;display:grid;width:100%;text-align:start}
.dr-rows,.dr-numbered{border-bottom:1px solid var(--line)}
.dr-rows>li,.dr-numbered>li{display:flex;gap:14px;align-items:flex-start;min-width:0;padding:14px 0;border-top:1px solid var(--line)}
.dr-thumb{flex:none;width:56px;height:56px}
.dr-b{flex:1;min-width:0;display:grid;gap:4px}
.dr-t{display:block;font-weight:600;font-size:1rem;line-height:1.35;color:var(--ink);overflow-wrap:anywhere}
.dr-x{display:block;font-size:.9375rem;line-height:1.55;color:var(--muted);overflow-wrap:anywhere}
.dr-m{flex:none;max-width:45%;font-weight:600;font-size:.9375rem;line-height:1.35;color:var(--ink);text-align:end;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
.dr-rows>li>.dr-m:first-child,.dr-numbered>li>.dr-m:first-child{max-width:none;text-align:start}
.dr-numbered{counter-reset:dr}
.dr-numbered>li{counter-increment:dr}
.dr-numbered>li::before{content:counter(dr,decimal-leading-zero);flex:none;min-width:2.1em;font-family:var(--font-display,var(--look-head,inherit));font-weight:var(--display-w,var(--head-w,600));font-size:1.25rem;line-height:1.2;color:var(--accent);font-variant-numeric:tabular-nums}
.dr-cards{gap:14px}
.dr-cards>li{display:grid;gap:8px;align-content:start;min-width:0;padding:16px;border:1px solid var(--line);border-radius:var(--r-card,16px);background:var(--paper);overflow:hidden}
.dr-cards .dr-ph{width:auto;margin:-16px -16px 6px;border-radius:0;aspect-ratio:4/3}
.dr-cards .dr-m{max-width:none;text-align:start}
.dr-chips{display:flex;flex-wrap:wrap;gap:8px}
.dr-al-center .dr-chips{justify-content:center}
.dr-chips>li{display:inline-flex;flex-wrap:wrap;align-items:center;gap:.45em;max-width:100%;padding:.5em .95em;border:1px solid var(--line);border-radius:var(--r-pill,999px);background:var(--paper);font-size:.9375rem;line-height:1.35}
.dr-chips .dr-b{display:contents}
.dr-chips :is(.dr-t,.dr-x,.dr-m){display:inline;font-size:inherit;max-width:none}
.dr-chips .dr-thumb{width:28px;height:28px;border-radius:50%}
.dr-facts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px 20px;width:100%;text-align:start}
.dr-facts>div{min-width:0;padding-top:12px;border-top:2px solid var(--accent)}
.dr-facts dt{font-family:var(--font-display,var(--look-head,inherit));font-weight:var(--display-w,var(--head-w,600));font-size:1.6rem;line-height:1.1;color:var(--ink);overflow-wrap:anywhere}
.dr-facts dd{margin:4px 0 0;font-size:.875rem;line-height:1.4;color:var(--muted);overflow-wrap:anywhere}
.dr-btns{display:flex;flex-wrap:wrap;gap:12px;max-width:100%}
.dr-btns>a{flex:1 1 220px;max-width:100%}
.dr-al-center .dr-btns{justify-content:center}
@container dr (min-width:640px){
.dr-h{font-size:2.25rem}.dr-h-l{font-size:2.9rem}
.dr-btns>a{flex:0 1 auto}
.dr-facts{grid-template-columns:repeat(auto-fit,minmax(140px,1fr))}
.dr-cards:is(.dr-c2,.dr-c3){grid-template-columns:repeat(2,minmax(0,1fr))}
:is(.dr-rows,.dr-numbered):is(.dr-c2,.dr-c3){grid-template-columns:repeat(2,minmax(0,1fr));column-gap:40px}
}
@container dr (min-width:900px){
.dr-split,.dr-split-reverse{grid-template-columns:minmax(0,5fr) minmax(0,7fr);align-items:center;gap:56px}
.dr-split-reverse{grid-template-columns:minmax(0,7fr) minmax(0,5fr)}
.dr-split-reverse>.dr-side{order:2}
.dr-side .dr-ph{max-height:none}
.dr-h-l{font-size:3.4rem}
.dr-cards.dr-c3{grid-template-columns:repeat(3,minmax(0,1fr))}
}
@media print{.dr-img{cursor:auto}}
`;
