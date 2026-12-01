// Phase 7 round 3 (docs/kit-grows.md, "Monthly drafting") — the roadmap's "Each month a few new styles are drafted from what is
// current". This is the pure chooser: from what the kit HAS (approved recipes and drafts still waiting, per trade group and kind of
// section) and what owners DO (usage scores, lib/kit-usage.ts) it picks a few trade groups × needs where the kit is thin, and says
// what to ask the AI for each. No fetch, no React — `node --test` reads it; the server part is src/lib/kit-monthly-server.ts.
//
// "Thin" = fewer than THIN_UNDER recipes of that kind for that trade (its own or the ones approved for every trade), counting the
// drafts still waiting in the inbox — so the same gap is not asked for again every month while nobody has looked.
// Order: the emptiest first; then where owners take the kit's own looks of that kind back (a weak look = the kit needs a new one);
// then the trades that use the editor most; ties turn with the month, so a kit with no usage yet still gets something different
// every month. At most one ask per trade group and two per kind in one run — a few new styles, spread out.
import type { Kin } from "./kit-recipe";
import { MIN_EVENTS, lookScore, type UsageScores } from "./kit-usage";

/** What may be asked for, and in which words. Each need names lists every trade's card can have; the trade comes from the group. */
export const MONTHLY_NEEDS: readonly { kin: Kin; need: string }[] = [
  { kin: "proof", need: "A new way to show what customers say about this kind of business: their own words, large and calm, with their names — not a plain grid of cards." },
  { kin: "faq", need: "A fresh section for the questions customers of this trade ask before they come, with the shop's own facts beside the answers." },
  { kin: "services", need: "A new way to show a few of the things on offer with their prices, so a visitor sees the range at a glance — different from the plain catalogue grid." },
  { kin: "about", need: "A section that says why to choose this shop: its good-to-know points beside a photo, with a way to get in touch." },
  { kin: "process", need: "A new way to show how ordering or booking works here, step by step, with a button to start." },
  { kin: "gallery", need: "A photo-led section: a few of the shop's photos with their captions, arranged differently from a plain gallery grid." },
];

export const THIN_UNDER = 2;
export const MONTHLY_MAX_TOP = 12;
/** A kit look of a kind is "weak" for a trade under this score (with enough events to have an opinion). */
const WEAK_UNDER = 0.4;

/** One recipe the kit has or is looking at: its trade group, the kind of section, and where it stands in the inbox. */
export type KitHave = { group: string; kin: string; status: string };
export type MonthlyAsk = { group: string; kin: Kin; need: string; /** Why this one, for the log and the inbox. */ why: string };

const COUNTS = new Set(["approved", "benched", "new"]);

/** The months since 1970, UTC — what turns the ties. */
export const monthIndex = (now: number) => { const d = new Date(now); return d.getUTCFullYear() * 12 + d.getUTCMonth(); };
/** The first moment of the month `now` is in (UTC). */
export const monthStart = (now: number) => { const d = new Date(now); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString(); };

/**
 * Up to `max` asks. `groups` are the trade groups to draft for, in their usual order; `have` the approved and waiting recipes;
 * `usage` the look scores (optional — without them the order is by emptiness and the month); `month` turns the ties.
 */
export function pickMonthlyAsks(i: { groups: readonly string[]; have: readonly KitHave[]; usage?: UsageScores | null; month?: number; max: number }): MonthlyAsk[] {
  const max = Math.min(MONTHLY_MAX_TOP, Math.max(0, Math.floor(Number.isFinite(i.max) ? i.max : 0)));
  const groups = [...new Set(i.groups.filter((g) => typeof g === "string" && g))];
  if (!max || !groups.length) return [];
  const month = Math.abs(Math.floor(i.month ?? 0));
  const have = i.have.filter((h) => COUNTS.has(h.status));
  const cover = (group: string, kin: string) => have.filter((h) => h.kin === kin && (h.group === group || h.group === "general")).length;
  /** How much the trade's owners use the editor: the events of every look, for that trade. */
  const busy = (group: string) => Object.values(i.usage?.byGroup[group] ?? {}).reduce((n, s) => n + s.n, 0);
  /** Do owners of this trade take the kit's own looks of this kind back? */
  const weak = (group: string, kin: string) => !!i.usage && Object.values(i.usage.all).some((s) => s.section === kin && s.n >= MIN_EVENTS && lookScore(i.usage!, s.section, s.variant, group) < WEAK_UNDER);

  const G = groups.length, K = MONTHLY_NEEDS.length;
  const cands = groups.flatMap((group, gi) => MONTHLY_NEEDS.map((n, ki) => {
    const c = cover(group, n.kin), w = weak(group, n.kin);
    return { group, kin: n.kin, need: n.need, c, w, b: busy(group), turn: ((gi - month) % G + G) % G * K + ((ki - month) % K + K) % K };
  })).filter((x) => x.c < THIN_UNDER);
  cands.sort((a, b) => a.c - b.c || Number(b.w) - Number(a.w) || b.b - a.b || a.turn - b.turn);

  const out: MonthlyAsk[] = [];
  const usedGroup = new Set<string>();
  const perKin = new Map<string, number>();
  for (const x of cands) {
    if (out.length >= max) break;
    if (usedGroup.has(x.group) || (perKin.get(x.kin) ?? 0) >= 2) continue;
    usedGroup.add(x.group); perKin.set(x.kin, (perKin.get(x.kin) ?? 0) + 1);
    const why = [x.c === 0 ? "the kit has none of this kind for this trade" : "the kit has one of this kind for this trade", x.w ? "owners take the kit's own looks of this kind back" : "", x.b > 0 ? "a trade that uses the editor" : ""].filter(Boolean).join("; ");
    out.push({ group: x.group, kin: x.kin, need: x.need, why });
  }
  return out;
}
