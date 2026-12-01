import "server-only";
// Phase 7 round 2 (docs/kit-grows.md) — usage teaches the kit, the server's part: the look events owners' editors recorded (table
// kit_look_events, migration 0103) read with the service role and turned into scores (lib/kit-usage.ts), remembered for ten minutes.
// Fail-soft everywhere: no table, no database, a slow answer → "no scores", and the designer's order is exactly what it was.
//
// The order itself is behind a switch that is OFF by default: KIT_USAGE_ORDER=1 in the server's environment. Recording events and
// the Super Admin's "Weak looks" list do not need it.
import { svc, serviceConfigured } from "@/lib/service";
import { scoreLooks, weakLooks, type LookScore, type UsageScores } from "@/lib/kit-usage";

/** Looks owners keep rise, looks they undo fall — only when the owner of the platform has switched it on. */
export const usageOrderOn = () => process.env.KIT_USAGE_ORDER === "1";

/** PostgREST says the table / view is not there (migration not applied): 404 with PGRST205, or Postgres 42P01. */
export const kitTableMissing = (r: { status: number; text: string }) => r.status === 404 || /PGRST205|42P01|does not exist|Could not find the table/i.test(r.text);

export type UsageRead = { /** false while kit_look_events is not in the database (or cannot be read). */ ready: boolean; /** Events counted. */ events: number; scores: UsageScores };
const NONE: UsageRead = { ready: false, events: 0, scores: { all: {}, byGroup: {} } };

/** Taste fades: an event this many days old counts half ("each month a few new styles" needs the kit to forget). */
const HALF_LIFE_DAYS = 90;
const TTL = 10 * 60_000, TTL_FAILED = 60_000;
/** PostgREST gives at most 1,000 rows an ask; without the counting view (0104) the newest 5,000 events are read. */
const PAGE = 1000, PAGES = 5;

type CountRow = { kind: string; section: string; variant: string; trade_group: string; month: string; n: number };
type EventRow = { kind: string; section: string; variant: string; trade_group: string; at: string };

async function read(): Promise<UsageRead> {
  if (!serviceConfigured()) return NONE;
  // The view of migration 0104 (optional): one row per look, trade, kind and month — every event counted, however many there are.
  const v = await svc<CountRow[]>(`kit_look_counts?select=kind,section,variant,trade_group,month,n&order=month.desc&limit=${PAGE * PAGES}`);
  if (v.ok && Array.isArray(v.data)) {
    // A month's events are dated at its middle, so this month's are not aged as if they were all from the 1st.
    const rows = v.data.map((x) => ({ kind: x.kind, section: x.section, variant: x.variant, group: x.trade_group, n: Number(x.n) || 0, at: new Date(Math.min(Date.now(), Date.parse(x.month) + 15 * 86_400_000) || Date.now()).toISOString() }));
    return { ready: true, events: rows.reduce((n, x) => n + x.n, 0), scores: scoreLooks(rows, { halfLifeDays: HALF_LIFE_DAYS }) };
  }
  // No view: the events themselves, newest first.
  const rows: EventRow[] = [];
  for (let p = 0; p < PAGES; p++) {
    const r = await svc<EventRow[]>(`kit_look_events?select=kind,section,variant,trade_group,at&order=at.desc&limit=${PAGE}&offset=${p * PAGE}`);
    if (!r.ok || !Array.isArray(r.data)) {
      if (p === 0) { if (!kitTableMissing(r)) console.log("[kit-usage] could not read look events:", r.status); return NONE; }
      break;
    }
    rows.push(...r.data);
    if (r.data.length < PAGE) break;
  }
  return { ready: true, events: rows.length, scores: scoreLooks(rows.map((x) => ({ ...x, group: x.trade_group })), { halfLifeDays: HALF_LIFE_DAYS }) };
}

let kept: { at: number; v: UsageRead } | null = null;
let flying: Promise<UsageRead> | null = null;

/** The scores of every look owners have had an opinion on. Never throws; `fresh` skips the ten-minute memory (Super Admin's page). */
export async function usageScores(o: { fresh?: boolean } = {}): Promise<UsageRead> {
  if (!o.fresh && kept && Date.now() - kept.at < (kept.v.ready ? TTL : TTL_FAILED)) return kept.v;
  flying ??= read().catch(() => NONE).then((v) => { kept = { at: Date.now(), v }; flying = null; return v; });
  return flying;
}

export type WeakLooksView = { /** false = kit_look_events is not in the database yet. */ ready: boolean; /** Events read. */ events: number; /** Is KIT_USAGE_ORDER on? */ ordering: boolean; weak: LookScore[] };
/** Super Admin → Kit inbox → "Weak looks": the looks owners take back most (lib/kit-usage.ts weakLooks), worst first. Never throws. */
export async function weakLooksView(): Promise<WeakLooksView> {
  const u = await usageScores({ fresh: true }).catch(() => NONE);
  const r2 = (n: number) => Math.round(n * 100) / 100;
  return { ready: u.ready, events: Math.round(u.events), ordering: usageOrderOn(), weak: weakLooks(u.scores).slice(0, 40).map((s) => ({ ...s, kept: r2(s.kept), undone: r2(s.undone), replaced: r2(s.replaced), n: r2(s.n), score: r2(s.score) })) };
}
