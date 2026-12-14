// "Make mine like this website" (owner, 14 Dec 2026: "reference dete hain to site us tarah ki nahi banti, kuch alag hi banti hai —
// 90% us tarah ki ho, copy na ho").
//
// Until now a reference gave four choices from our menu (a colour, a font set, a banner type, the corners) and the designer was told
// to treat it as taste only; the Premium design — the one that goes live — never heard of it at all. Now the reference is LOOKED at
// (lib/reference-plan.ts: pictures of the page go to a vision model) and described in the words the renderer draws with: which top,
// which sections in which order, how each section is laid out, light or dark, the colour, the letters, the corners. That description
// is the PLAN kept on the card (site.reference.plan); specFromRef() turns it into the design the website wears.
//
// What is followed: structure, colour, type, shape. What is never taken: the reference's words, photographs, logo or facts.
//
// Pure module (no React, no fetch, no server-only): the build, the Premium engine and the editor all read it.
import {
  ADV_FONTS, BODY_FONTS, DENSITIES, HERO_IDS, MOTIONS, REF_MARK, SECTION_KEYS, SHAPES, VARIANT_IDS, cleanSeed, homeSlugOf, validateSpec,
  type AdvancedSpec, type SectionKey,
} from "./site-advanced";
import { PHOTO_HEROES, fitOf, guardByFit } from "./site-advanced-archetypes";
import type { Card, CardBlock } from "./types";

/** What the vision model saw on the reference, in the renderer's own words. Every id is one the renderer can draw. */
export type RefPlan = {
  hero: string;
  /** The sections the reference shows, top to bottom (our section keys; hero and footer left out). */
  order: string[];
  /** The layout of each section, by key. */
  sections: Record<string, string>;
  tone: "light" | "dark";
  /** An enquiry / lead / call-back form stands near the top of the reference: ours gets one under the top too. */
  form?: boolean;
  /** The reference's main colour, #rrggbb. */
  color?: string;
  heading?: string;
  body?: string;
  shape?: string;
  density?: string;
  motion?: string;
  luxe?: boolean;
  /** What the page shows, top to bottom, one short line each — for the owner and the staff to see what was understood. */
  seen: string[];
};

/** The reference as it is kept on the card. `look` = the browser's measurements, `plan` = what the pictures showed. */
export type SiteReference = {
  url: string; at: string;
  look?: { bg: string; ink: string; accent?: string; headFont?: string; bodyFont?: string; headScale: number; radius: number; spacing: number; columns: number; heroImage: boolean; sections: string[] };
  plan?: RefPlan;
};

const hex6 = (v: unknown): string | undefined => {
  const m = /^#?([0-9a-f]{6})$/i.exec(typeof v === "string" ? v.trim() : "");
  return m ? `#${m[1].toLowerCase()}` : undefined;
};
const has = (list: readonly string[], v: unknown): v is string => typeof v === "string" && list.includes(v);
const MID_KEYS = SECTION_KEYS.filter((k) => k !== "hero" && k !== "footer");

/** Any input → a plan with only ids the renderer knows; null when it names no top at all (nothing was understood). */
export function cleanRefPlan(x: unknown): RefPlan | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  if (!has(HERO_IDS, o.hero)) return null;
  const secs = o.sections && typeof o.sections === "object" ? o.sections as Record<string, unknown> : {};
  const sections: Record<string, string> = {};
  for (const k of SECTION_KEYS) if (k !== "hero" && has(VARIANT_IDS[k], secs[k])) sections[k] = secs[k] as string;
  const order: string[] = [];
  if (Array.isArray(o.order)) for (const k of o.order) if (has(MID_KEYS, k) && !order.includes(k)) order.push(k);
  const seen = (Array.isArray(o.seen) ? o.seen : []).filter((s): s is string => typeof s === "string" && !!s.trim())
    .map((s) => s.replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 120)).slice(0, 12);
  const color = hex6(o.color);
  return {
    hero: o.hero, order, sections, tone: o.tone === "dark" ? "dark" : "light",
    ...(color ? { color } : {}),
    ...(has(Object.keys(ADV_FONTS), o.heading) ? { heading: o.heading } : {}),
    ...(has(BODY_FONTS, o.body) ? { body: o.body } : {}),
    ...(has(SHAPES, o.shape) ? { shape: o.shape } : {}),
    ...(has(DENSITIES, o.density) ? { density: o.density } : {}),
    ...(has(MOTIONS, o.motion) ? { motion: o.motion } : {}),
    ...(o.luxe === true ? { luxe: true } : {}),
    ...(o.form === true ? { form: true } : {}),
    seen,
  };
}

/** The reference as stored: a safe url, the measurements as numbers and strings only, the plan cleaned. */
export function cleanSiteReference(x: unknown): SiteReference | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  if (typeof o.url !== "string" || !/^https?:\/\//i.test(o.url) || o.url.length > 400) return null;
  const plan = cleanRefPlan(o.plan);
  const l = o.look && typeof o.look === "object" ? o.look as Record<string, unknown> : null;
  const num = (v: unknown, d: number) => (Number.isFinite(Number(v)) ? Number(v) : d);
  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 60) : undefined);
  const look = l && hex6(l.bg) && hex6(l.ink) ? {
    bg: hex6(l.bg)!, ink: hex6(l.ink)!, ...(hex6(l.accent) ? { accent: hex6(l.accent) } : {}),
    ...(str(l.headFont) ? { headFont: str(l.headFont) } : {}), ...(str(l.bodyFont) ? { bodyFont: str(l.bodyFont) } : {}),
    headScale: num(l.headScale, 1.6), radius: num(l.radius, 8), spacing: num(l.spacing, 48), columns: num(l.columns, 1),
    heroImage: l.heroImage === true,
    sections: (Array.isArray(l.sections) ? l.sections : []).filter((s): s is string => typeof s === "string").map((s) => s.slice(0, 20)).slice(0, 10),
  } : undefined;
  return { url: o.url, at: typeof o.at === "string" ? o.at.slice(0, 40) : new Date().toISOString(), ...(look ? { look } : {}), ...(plan ? { plan } : {}) };
}

const SERIF = /playfair|lora|merriweather|garamond|cormorant|baskerville|serif|prata|cinzel|marcellus|crimson|spectral|georgia|times|fraunces|newsreader|bodoni|didot/i;
const lum = (h: string) => { const n = parseInt(h.slice(1), 16); return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255; };
const sat = (h: string) => {
  const n = parseInt(h.slice(1), 16), r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  return mx === mn ? 0 : l > 0.5 ? (mx - mn) / (2 - mx - mn) : (mx - mn) / (mx + mn);
};
/** A colour a website can wear as its own: not a grey, not near-white, not near-black. */
const wearable = (h: string | undefined): h is string => !!h && sat(h) >= 0.18 && lum(h) > 0.05 && lum(h) < 0.88;

/** The heading family nearest to the one the reference really renders: the same family when we host it, else serif for serif. */
function headingFor(plan: RefPlan, ref: SiteReference): string {
  const real = (ref.look?.headFont ?? "").toLowerCase();
  const same = Object.keys(ADV_FONTS).find((f) => f.toLowerCase() === real);
  if (same) return same;
  if (plan.heading) return plan.heading;
  return SERIF.test(real) ? "Playfair Display" : "Manrope";
}

/** Has this card a reference that was really looked at (a plan)? */
export const refPlanOf = (card: Pick<Card, "site"> | null | undefined): RefPlan | null => cleanRefPlan((card?.site?.reference as SiteReference | undefined)?.plan);

/** The design that follows the reference, for THIS card: the plan's top, sections and order; the reference's colour, letters and
 *  corners. Only what this card cannot carry is changed (a photo top with no banner picture, a photo catalogue with no product photos
 *  — guardByFit). Null when the card has no plan. The seed ends in "|ref", so no later pass moves it away from the reference. */
export function specFromRef(card: Card): AdvancedSpec | null {
  const ref = card.site?.reference as SiteReference | undefined;
  const plan = cleanRefPlan(ref?.plan);
  if (!ref || !plan) return null;
  // Cut to the length a stored seed has (its mark kept), so the design kept for the choose screen and the one on the card carry the same seed.
  const seed = cleanSeed(`${(card.company || card.name || "site").toLowerCase()}|${card.seo?.categoryKey ?? ""}|${card.username ?? ""}${REF_MARK}`);
  // The measured accent is the colour its buttons really wear; the picture's answer stands in when nothing was measured.
  const color = [ref.look?.accent, plan.color].map(hex6).find(wearable);
  const tone: "light" | "dark" = ref.look ? (lum(ref.look.bg) < 0.25 ? "dark" : "light") : plan.tone;
  const bodyReal = (ref.look?.bodyFont ?? "").toLowerCase();
  const body = card.language === "hi" ? "Mukta" : BODY_FONTS.find((f) => f.toLowerCase() === bodyReal) ?? plan.body ?? "Inter";
  const shape = ref.look ? (ref.look.radius >= 18 ? "pill" : ref.look.radius >= 5 ? "soft" : "sharp") : plan.shape ?? "soft";
  const raw = {
    v: 1, seed, archetype: "Like the website you chose",
    palette: { key: "brand", ...(color ? { color } : {}), tone, ...(plan.luxe ? { luxe: true } : {}), own: true, corners: true },
    fonts: { heading: headingFor(plan, ref), body },
    shape, density: plan.density ?? (ref.look && ref.look.spacing < 40 ? "compact" : "airy"),
    // A picture that fills the top of the reference (measured: more than half the width, in the first screen) is a photo top, whatever
    // the model called it — occultscience.in's full-photo slider was read as "words + framed photo" (first live test, 14 Dec 2026).
    hero: ref.look?.heroImage && !PHOTO_HEROES.has(plan.hero) && plan.hero !== "mosaic" && plan.hero !== "product-spotlight" ? "full-bleed" : plan.hero,
    order: ["hero", ...plan.order, "footer"], sections: plan.sections, motion: plan.motion ?? "subtle",
    notes: `Follows ${ref.url.replace(/^https?:\/\//, "").replace(/\/$/, "")}: ${plan.seen.slice(0, 4).join("; ")}`.slice(0, 590),
  };
  const spec = validateSpec(raw, seed);
  return { ...guardByFit(spec, fitOf(card), seed), seed };
}

/* ---------------- the order of the Home page ---------------- */
// A Premium home page draws the owner's own sections in the owner's order (components/site-adv/flow.tsx), so "the same order as the
// reference" means the Home page's sections themselves are put in that order. The same rules as flow.tsx sectionOf, kept here because
// that file is a client component.
const isSteps = (b: CardBlock) => b.kind === "services" && /^\s*1[.)]\s/.test(b.items[0]?.name ?? "");
function sectionOfBlock(b: CardBlock): SectionKey | null {
  if (isSteps(b)) return "process";
  switch (b.kind) {
    case "about": return "about";
    case "product": case "services": return "services";
    case "gallery": case "image": case "carousel": return "gallery";
    case "testimonials": return "proof";
    case "faq": return "faq";
    case "hours": case "location": return "visit";
    default: return null;
  }
}

/** The card with its Home page's sections in the plan's order. Only the sections a design draws are moved, and only among the places
 *  they already hold: anything else on the page (an offer, a video, a form) stays exactly where the owner put it. Nothing is added,
 *  removed or rewritten. The same card back when there is nothing to move. */
export function orderHomeLike(card: Card, order: readonly string[]): Card {
  const slug = homeSlugOf(card);
  const page = card.pages.find((p) => p.slug === slug);
  if (!page || order.length < 2) return card;
  const rank = (b: CardBlock) => { const k = sectionOfBlock(b); const i = k ? order.indexOf(k) : -1; return i < 0 ? null : i; };
  const slots: number[] = [];
  page.blocks.forEach((b, i) => { if (rank(b) !== null) slots.push(i); });
  if (slots.length < 2) return card;
  const sorted = slots.map((i) => page.blocks[i]).map((b, n) => ({ b, r: rank(b)!, n })).sort((a, z) => a.r - z.r || a.n - z.n).map((x) => x.b);
  if (sorted.every((b, n) => b === page.blocks[slots[n]])) return card;
  const blocks = page.blocks.slice();
  slots.forEach((i, n) => { blocks[i] = sorted[n]; });
  return { ...card, pages: card.pages.map((p) => (p === page ? { ...p, blocks } : p)) };
}
