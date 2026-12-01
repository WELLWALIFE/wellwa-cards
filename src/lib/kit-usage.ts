// Phase 7 of docs/website-engine-roadmap.md (docs/kit-grows.md) — usage teaches the kit: a look owners KEEP rises, a look they UNDO
// falls. This is the pure part: from a list of look events (table kit_look_events, migration 0103) a score per look, and a helper that
// puts a list of looks in the order the scores say. Round 2: the on-page editor records the events (lib/look-events.ts →
// /api/site/look-event), lib/kit-usage-server.ts reads them, and the designer's order (lib/design-pick.ts usagePick) uses usageOrder()
// when the server switch KIT_USAGE_ORDER=1 is on.
//
// A look is a section's variant ("services" + "price-list"), a whole-page design's part ("hero" + "split") or a drafted section
// ("draft" + its recipe id). Events:
//   kept      the owner chose this look and it was still there at the next save / when the site went live
//   undone    the owner chose it and took it back (Undo, or swiped on within the same visit)
//   replaced  it had been kept before and the owner later changed it for another look (milder than undone: it served for a while)
// Pure module (the tests, and later the events API and the designer, import it).

export const LOOK_EVENT_KINDS = ["kept", "undone", "replaced"] as const;
export type LookEventKind = (typeof LOOK_EVENT_KINDS)[number];
export type LookEvent = { kind: LookEventKind; section: string; variant: string; /** The shop's trade group (site-advanced-archetypes.ts groupOfCard). */ group?: string; /** ISO time. */ at?: string; /** How many events this row stands for (a counted row of the view kit_look_counts, migration 0104); 1 when absent. */ n?: number };

export type LookScore = { section: string; variant: string; kept: number; undone: number; replaced: number; /** Events counted (after ageing). */ n: number; /** 0…1; 0.5 = no opinion. */ score: number };
export type UsageScores = { all: Record<string, LookScore>; byGroup: Record<string, Record<string, LookScore>> };

export const lookKey = (section: string, variant: string) => `${section}:${variant}`;

/** What one event weighs against a look: an undo is a full "no", a later replacement half of one. */
const AGAINST: Record<LookEventKind, number> = { kept: 0, undone: 1, replaced: 0.5 };
/** The prior: two imaginary keeps and two imaginary undos, so one event never decides a look. */
const PRIOR = 2;
/** Under this many events (after ageing) a look has no opinion and stays where the designer put it. */
export const MIN_EVENTS = 5;
/** A trade group's own events weigh as much as everyone's once it has this many. */
const GROUP_K = 8;

const ID = /^[a-z0-9][a-z0-9._-]{0,59}$/i;
/** One raw event (a request body, a database row) made safe, or null. */
export function cleanLookEvent(raw: unknown): LookEvent | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const kind = LOOK_EVENT_KINDS.find((k) => k === o.kind);
  const section = typeof o.section === "string" ? o.section.trim() : "";
  const variant = typeof o.variant === "string" ? o.variant.trim() : "";
  if (!kind || !ID.test(section) || !ID.test(variant)) return null;
  const group = typeof o.group === "string" && ID.test(o.group.trim()) ? o.group.trim() : typeof o.trade_group === "string" && ID.test(o.trade_group.trim()) ? o.trade_group.trim() : undefined;
  const at = typeof o.at === "string" && !Number.isNaN(Date.parse(o.at)) ? o.at : undefined;
  const n = typeof o.n === "number" && Number.isFinite(o.n) && o.n > 0 && o.n !== 1 ? Math.min(o.n, 1_000_000) : undefined;
  return { kind, section, variant, ...(group ? { group } : {}), ...(at ? { at } : {}), ...(n ? { n } : {}) };
}

function add(into: Record<string, LookScore>, e: LookEvent, w: number) {
  const k = lookKey(e.section, e.variant);
  const s = (into[k] ??= { section: e.section, variant: e.variant, kept: 0, undone: 0, replaced: 0, n: 0, score: 0.5 });
  s[e.kind] += w; s.n += w;
}
const finish = (m: Record<string, LookScore>) => {
  for (const s of Object.values(m)) {
    const against = s.undone * AGAINST.undone + s.replaced * AGAINST.replaced;
    s.score = (s.kept + PRIOR) / (s.kept + against + 2 * PRIOR);
  }
  return m;
};

/**
 * The score of every look the events mention: overall, and per trade group. `halfLifeDays` ages events (one that old counts half; an
 * event with no time counts whole), so last year's taste fades — "each month a few new styles" needs the kit to forget.
 */
export function scoreLooks(events: readonly unknown[], o: { now?: number; halfLifeDays?: number } = {}): UsageScores {
  const now = o.now ?? Date.now();
  const all: Record<string, LookScore> = {};
  const byGroup: Record<string, Record<string, LookScore>> = {};
  for (const raw of events) {
    const e = cleanLookEvent(raw);
    if (!e) continue;
    const age = e.at && o.halfLifeDays ? Math.max(0, now - Date.parse(e.at)) / 86_400_000 : 0;
    const w = (o.halfLifeDays ? Math.pow(0.5, age / o.halfLifeDays) : 1) * (e.n ?? 1);
    add(all, e, w);
    if (e.group) add((byGroup[e.group] ??= {}), e, w);
  }
  finish(all);
  for (const g of Object.values(byGroup)) finish(g);
  return { all, byGroup };
}

/**
 * One look's score for a shop of `group`: its own trade's opinion blended with everyone's by how much the trade has seen it; 0.5 when
 * nobody has an opinion yet (fewer than MIN_EVENTS events overall).
 */
export function lookScore(scores: UsageScores, section: string, variant: string, group?: string): number {
  const k = lookKey(section, variant);
  const a = scores.all[k];
  if (!a || a.n < MIN_EVENTS) return 0.5;
  const g = group ? scores.byGroup[group]?.[k] : undefined;
  if (!g || g.n <= 0) return a.score;
  return (g.n * g.score + GROUP_K * a.score) / (g.n + GROUP_K);
}

/**
 * `items` in the order usage says: higher-scored looks first. Careful on purpose —
 * * a look nobody has an opinion on keeps its place among the others like it (the sort is stable, 0.5 for all of them);
 * * scores closer than `margin` are a tie (noise does not shuffle the designer's order);
 * * `pinned` items never move (a trade's finished whole-page design stays first, a section's default stays the default).
 * Returns a new list; nothing is ever dropped.
 */
export function usageOrder<T>(items: readonly T[], idOf: (t: T) => string, section: string, scores: UsageScores, o: { group?: string; pinned?: (t: T, i: number) => boolean; margin?: number } = {}): T[] {
  const margin = o.margin ?? 0.05;
  const out = [...items];
  const free = out.map((t, i) => ({ t, i })).filter(({ t, i }) => !o.pinned?.(t, i));
  const ranked = free
    .map(({ t, i }) => ({ t, i, s: Math.round(lookScore(scores, section, idOf(t), o.group) / margin) }))
    .sort((a, b) => b.s - a.s || a.i - b.i);
  free.forEach(({ i }, n) => { out[i] = ranked[n].t; });
  return out;
}

/** The looks owners take back most (enough events, score under `under`) — what Super Admin should look at, worst first. */
export function weakLooks(scores: UsageScores, under = 0.35): LookScore[] {
  return Object.values(scores.all).filter((s) => s.n >= MIN_EVENTS && s.score < under).sort((a, b) => a.score - b.score);
}
