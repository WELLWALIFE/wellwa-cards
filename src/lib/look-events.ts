// Phase 7 round 2 (docs/kit-grows.md) — usage teaches the kit, the editor's bookkeeping: which look events (lib/kit-usage.ts: kept /
// undone / replaced) one visit to the on-page editor gives. Pure: the hook (lib/use-look-events.ts) feeds it the website's looks each
// time they change and sends what it answers; the events route (/api/site/look-event) checks every event again with knownLook().
//
// The editor is not asked WHERE a look was changed (‹ 🎨 › on the page, the section-design picker, the Showroom's parts): the looks
// are read off the design on the card before and after, so every way of changing one is counted the same and a new way needs no hook.
//
// What is sent, and when — an event says what really happened to the WEBSITE, so most wait for Save:
//   Undo takes a look away                    → "undone" for it, at once
//   Save, and a section wears another look    → "kept" for the new one, "replaced" for the one the website wore before
//   …and looks tried on the way, not kept     → "replaced" for each (seen, passed over — the mild no), once
//   "Put back as before the last Save"        → "undone" for each look that Save had put on
// Left without saving: nothing (the website never changed). Loading, a restored version, another design: a fresh start, nothing sent.
import { VARIANT_IDS, wholeSections } from "./site-advanced";
import { DESIGN_PARTS, designKey, knownPartLook, partLook, partSection as sectionOf, type DesignKey } from "./design-parts";
import type { LookEventKind } from "./kit-usage";

export type LookSend = { kind: LookEventKind; section: string; variant: string };
/** The looks a website wears: its design's mark and, per section (or whole-page part), the variant id. */
export type Looks = { design: string; looks: Record<string, string> };

/** A whole-page design's part is its own "section" ("showroom.hero", "kitchen.menu"): its looks share ids with the library's ("split"). */
export const partSection = (k: string, design: DesignKey = "showroom") => sectionOf(design, k);

/** The design mark kept with an event: a finished design's id ("fix:motors-showroom"), else the library composition's name. */
export function designMark(advanced: unknown): string {
  const a = (advanced ?? {}) as { seed?: unknown; archetype?: unknown };
  const fix = typeof a.seed === "string" ? a.seed.match(/\|(fix:[a-z0-9-]+)$/)?.[1] : undefined;
  return (fix ?? (typeof a.archetype === "string" ? a.archetype : "")).trim().slice(0, 60);
}

/** The looks of a website's design (`card.site`), or null when it wears no Premium design (switched off, or none yet). */
export function looksOf(site: unknown): Looks | null {
  const s = (site ?? {}) as { advancedOn?: boolean; advanced?: unknown };
  if (s.advancedOn === false || !s.advanced || typeof s.advanced !== "object") return null;
  const a = s.advanced as { seed?: unknown; hero?: unknown; sections?: unknown; parts?: unknown };
  const looks: Record<string, string> = {};
  const design = designKey(a.seed);
  if (design) {
    // A whole-page design with looks (the Showroom, the Kitchen, the Practice … lib/design-parts.ts) draws its whole page: only its
    // own parts are looks (the first id of each is the one worn when none is chosen).
    for (const k of Object.keys(DESIGN_PARTS[design])) looks[partSection(k, design)] = partLook(design, a.parts, k);
  } else if (!wholeSections(a.seed)) {
    // (A whole-page design without parts — the bridal store — draws itself and has no looks to change.)
    if (typeof a.hero === "string" && a.hero) looks.hero = a.hero;
    const sec = (a.sections && typeof a.sections === "object" ? a.sections : {}) as Record<string, unknown>;
    for (const [k, ids] of Object.entries(VARIANT_IDS)) if (k !== "hero") looks[k] = typeof sec[k] === "string" && sec[k] ? String(sec[k]) : ids[0];
  }
  return { design: `${typeof a.seed === "string" ? a.seed : ""}`, looks };
}

/** Is this a look the kit really has? (The route drops everything else: an event is never trusted from the phone.) */
export function knownLook(section: string, variant: string): boolean {
  if (section.includes(".")) return knownPartLook(section, variant); // "<design>.<part>": a whole-page design's own look
  const list = Object.prototype.hasOwnProperty.call(VARIANT_IDS, section) ? (VARIANT_IDS as Record<string, readonly string[]>)[section] : undefined;
  return !!list && list.includes(variant);
}

/** One visit's memory: what the website wears as saved, what the editor shows now, and what was tried and undone in between. */
export type LookSession = { base: Looks | null; cur: Looks | null; passed: Record<string, string[]>; undone: Set<string> };
export const newLookSession = (): LookSession => ({ base: null, cur: null, passed: {}, undone: new Set() });

const restart = (s: LookSession, at: Looks | null) => { s.base = at; s.cur = at; s.passed = {}; s.undone = new Set(); };

/**
 * The editor now shows `next`. `cause`: "edit" = the owner changed something, "undo" / "redo" = the bar's ↶ ↷, "load" = the card came
 * from the server (first load, a tab's own save, a restored version). Answers the events to send now (only Undo sends at once).
 */
export function lookStep(s: LookSession, next: Looks | null, cause: "edit" | "undo" | "redo" | "load"): LookSend[] {
  const prev = s.cur;
  if (cause === "load" || !prev || !next || prev.design !== next.design) { restart(s, next); return []; }
  s.cur = next;
  const out: LookSend[] = [];
  for (const [k, was] of Object.entries(prev.looks)) {
    const now = next.looks[k];
    if (!was || !now || was === now) continue;
    if (cause === "undo") {
      // Undo took `was` away. Going back to what is saved is taking back a try; the saved look itself is never "undone" by ↶.
      if (was !== s.base?.looks[k] && !s.undone.has(`${k}:${was}`)) { s.undone.add(`${k}:${was}`); out.push({ kind: "undone", section: k, variant: was }); }
    } else if (cause === "edit") {
      const tried = (s.passed[k] ??= []);
      if (was !== s.base?.looks[k] && !tried.includes(was)) tried.push(was);
    }
  }
  return out;
}

/**
 * Save went through and the website now wears `saved`. `putBack` = it was "put back as before the last Save" (the looks that Save
 * had put on are undone). Answers the events to send, and starts the next stretch from `saved`.
 */
export function lookSaved(s: LookSession, saved: Looks | null, putBack = false): LookSend[] {
  const base = s.base, out: LookSend[] = [];
  if (base && saved && base.design === saved.design) {
    for (const [k, now] of Object.entries(saved.looks)) {
      const was = base.looks[k];
      if (putBack) { if (was && was !== now) out.push({ kind: "undone", section: k, variant: was }); continue; }
      if (was && was !== now) out.push({ kind: "kept", section: k, variant: now }, { kind: "replaced", section: k, variant: was });
      for (const v of s.passed[k] ?? []) if (v !== now && v !== was && !s.undone.has(`${k}:${v}`)) out.push({ kind: "replaced", section: k, variant: v });
    }
  }
  restart(s, saved);
  return out;
}
