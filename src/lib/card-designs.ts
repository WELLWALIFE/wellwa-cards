// The twelve designs ONE website is offered (owner, 27 Dec 2026: "3 पहले दिखेंगे और payment होने के बाद 12 दिखेंगे"): the set of its line of
// work (design-set.ts), fitted to this website. The free preview shows the first three, the choose screen all twelve, the editor reads
// the colours and layouts from them — all from here, so a number is the same design everywhere, before and after the payment.
//
//   cardDesigns()   the twelve of this website; the one it wears now and the ones it wore before come with the owner's own changes
//   others()        designs the owner had that are not among the twelve (one made by AI or after a website they liked, an older one)
//   wornNext()      what is remembered when another design is put on, so that coming back finds it as it was left
//   byStyle()       the set in the order that suits the owner's answer to "how should it look?" (the numbers stay)
// A clothes shop whose OWN words say wedding wear is offered the twelve wedding designs instead (site-advanced-archetypes.ts fixedSpecs).
// Pure: no React, no network, no AI. Server side in practice (the template list is large).
import type { Card } from "./types";
import { PREVIEW_DESIGNS, SET_SIZE, designSet, sameDesign } from "./design-set";
import { designKey } from "./design-parts";
import { designTraits } from "./design-pick";
import { wearDesign } from "./home-parts";
import { fixedSpecs, fitOf, groupOfCard, guardByFit } from "./site-advanced-archetypes";
import { parseAdvanced, type AdvancedSpec } from "./site-advanced";
import { styleFit } from "./site-taste";
import { ALL_TEMPLATES } from "./template-catalog";
import type { CardTemplateDef } from "./templates";

export type CardDesign = {
  /** 1–12, the number the owner sees everywhere. */
  n: number;
  /** The design as this website would wear it: with the owner's own colours, letters and looks when they had changed them. */
  spec: AdvancedSpec;
  /** The colours the design came in (the editor's first swatch goes back to them). */
  palette: AdvancedSpec["palette"];
  en: string; hi: string;
  /** On the website now. */
  live?: boolean;
};

/** The complete website of a line of work (template-sites.ts, template-full); an unknown work → the general one. */
export function fullTemplate(category: string | null | undefined): CardTemplateDef | null {
  const of = (k: string) => ALL_TEMPLATES.find((t) => t.full && !t.brand && !t.draft && t.data.seo?.categoryKey === k);
  return of((category ?? "").trim().toLowerCase()) ?? of("other") ?? null;
}
const designIn = (tpl: CardTemplateDef | null): AdvancedSpec | null => parseAdvanced((tpl?.data.site as { advanced?: unknown } | undefined)?.advanced);

type Worn = { advanced?: unknown; advancedOn?: boolean; worn?: unknown };
const siteOf = (card: Card) => card.site as Worn | undefined;
/** The design the website wears now, switched on or put aside; null = it never had one. */
const wornNow = (card: Card): AdvancedSpec | null => parseAdvanced(siteOf(card)?.advanced);
const wornBefore = (card: Card): AdvancedSpec[] => { const l = siteOf(card)?.worn; return (Array.isArray(l) ? l : []).map((x) => parseAdvanced(x)).filter((x): x is AdvancedSpec => !!x); };
/** A design without the sections taken off Home: what is off is the website's own choice, whatever design it wears (home-parts.ts carryParts). */
const noHide = (s: AdvancedSpec): AdvancedSpec => { const p = { ...((s.parts ?? {}) as Record<string, unknown>) }; delete p.hide; return { ...s, parts: p as AdvancedSpec["parts"] }; };

/** The design in the business's own colour, where the design is made to take one: the same four as the free preview (template-fill.ts). */
const LOGO_COLOUR: ReadonlySet<string> = new Set(["showroom", "desk", "care", "estate"]);

/** The twelve designs of this website, 1–12. */
export function cardDesigns(card: Card): CardDesign[] {
  const cat = card.seo?.categoryKey, tpl = fullTemplate(cat), own = designIn(tpl);
  const wedding = groupOfCard(card) === "bridal" ? fixedSpecs(card) : [];
  const set: Omit<CardDesign, "live">[] = wedding.length >= SET_SIZE
    ? wedding.slice(0, SET_SIZE).map((spec, i) => ({ n: i + 1, spec, palette: spec.palette, en: spec.archetype, hi: spec.archetype }))
    : own ? designSet(cat, own).map((d) => ({ n: d.n, spec: d.spec, palette: d.spec.palette, en: d.en, hi: d.hi })) : [];
  const fit = fitOf(card), live = wornNow(card), before = wornBefore(card), on = !!live && siteOf(card)?.advancedOn !== false;
  const colour = (card.themeColor ?? "").trim(), stock = tpl?.data.themeColor ?? "";
  return set.map((d) => {
    let spec = d.spec;
    // Design 1 wears the colour of the business's logo, as the free preview does.
    if (d.n === 1 && LOGO_COLOUR.has(designKey(spec.seed) ?? "") && /^#[0-9a-f]{6}$/i.test(colour) && colour.toLowerCase() !== stock.toLowerCase()) spec = { ...spec, palette: { key: "brand", color: colour, tone: spec.palette.tone } };
    // What this website cannot carry yet (a full photo at the top with no photo) is drawn in a layout that needs none; the mark stays.
    if (!designKey(spec.seed)) spec = guardByFit(spec, fit, spec.seed);
    if (card.language === "hi") spec = { ...spec, fonts: { ...spec.fonts, body: "Mukta" } };
    const palette = spec.palette;
    const mine = live && sameDesign(live.seed, spec.seed) ? live : before.find((w) => sameDesign(w.seed, spec.seed));
    return { n: d.n, en: d.en, hi: d.hi, palette, spec: mine ? noHide(mine) : spec, ...(on && mine === live ? { live: true } : {}) };
  });
}
/** The ones the free preview goes round (the first three are the most different ones, design-set.ts). */
export const previewDesigns = (card: Card): CardDesign[] => cardDesigns(card).slice(0, PREVIEW_DESIGNS);

/** Designs this website wears or wore that are not among its twelve, the one on it now first: an older one, a set of the work it was in
 *  before. `kept`: the designs made for it by AI or after a website the owner liked (lib/adv-designs.ts). */
export function others(card: Card, set: CardDesign[], kept: AdvancedSpec[] = []): { spec: AdvancedSpec; live?: boolean; made?: boolean }[] {
  const live = wornNow(card), on = !!live && siteOf(card)?.advancedOn !== false;
  const out: { spec: AdvancedSpec; live?: boolean; made?: boolean }[] = [];
  const isNew = (s: AdvancedSpec) => !set.some((d) => sameDesign(d.spec.seed, s.seed)) && !out.some((o) => o.spec.seed === s.seed);
  const made = new Set(kept.map((k) => k.seed));
  const add = (s: AdvancedSpec, extra: { live?: boolean } = {}) => { if (isNew(s)) out.push({ spec: noHide(s), ...extra, ...(made.has(s.seed) ? { made: true } : {}) }); };
  if (live) add(live, on ? { live: true } : {});
  for (const s of [...wornBefore(card)].reverse()) add(s);
  for (const s of [...kept].reverse()) add(s);
  return out;
}

/** How many earlier designs are remembered (one entry each; a design of the set is the same design whoever made it). */
const REMEMBER = 12;
/** `site.worn` after another design is put on this website: the one it wears now joins the ones before it. */
export function wornNext(card: Card, next: AdvancedSpec): AdvancedSpec[] | undefined {
  const live = wornNow(card);
  const same = (a: AdvancedSpec, b: AdvancedSpec) => a.seed === b.seed || sameDesign(a.seed, b.seed);
  const list = [...wornBefore(card).filter((w) => !(live && same(w, live))), ...(live ? [live] : [])].filter((w) => !same(w, next)).slice(-REMEMBER);
  return list.length ? list : undefined;
}

/** The set in the order that suits the owner's style ("simple" / "bold" / "classic"), best first; without an answer as it is. */
export function byStyle<T extends { spec: AdvancedSpec }>(set: T[], style: unknown): T[] {
  if (!style) return set;
  return set.map((d, i) => ({ d, i, f: styleFit(designTraits(d.spec), style) })).sort((a, b) => b.f - a.f || a.i - b.i).map((x) => x.d);
}

/** This website in another design: the layout and its colours only. Every word, photo and price stays as it stands on the website now (also
 *  the words an AI design once wrote and the owner has changed since), and the design it wore is remembered (wornNext). */
export function putOn(card: Card, spec: AdvancedSpec, at = new Date()): Card {
  const site = (card.site ?? { enabled: true }) as Card["site"] & Worn & { advancedCopy?: unknown; advancedBackup?: unknown; advancedMeta?: { round?: number } };
  const was = !!site.advanced && site.advancedOn !== false, worn = wornNext(card, spec);
  const next = {
    ...site, advanced: wearDesign(card, spec), advancedOn: true, worn,
    // The basic website was on: its words are on the page now and stay; there is nothing to switch back to.
    ...(was ? {} : { advancedCopy: {}, advancedBackup: {} }),
    advancedMeta: { at: at.toISOString(), seed: spec.seed, source: { review: "signals", spec: "library", copy: "none" }, round: site.advancedMeta?.round ?? 0, critique: { summary: { en: "", hi: "" }, items: [] } },
  };
  if (!worn) delete (next as Worn).worn;
  return { ...card, site: next as unknown as Card["site"] };
}
