import "server-only";
// The AI Manager's plan, server side (the rules and the figures: lib/gm-plan.ts). The state is kept in gm_settings.limits.plan; the
// plan's targets are rows of gm_goals whose title begins with "Plan · ", kept in step by planSync (after a plan is made, and once a
// day from the manager's own check, so the month and the quarter roll over by themselves). Nothing here writes to anybody.
import { svc as rest } from "@/lib/service";
import { geminiComplete } from "@/lib/gemini";
import { pickModel } from "@/lib/ai-usage";
import { addDays } from "@/lib/ai-manager-calc";
import { nativeLines } from "@/lib/gm-voice";
import { shopFacts } from "@/lib/shop-facts";
import { FESTIVALS } from "@/lib/festivals";
import { MAX_ASKED, askSystem, cleanFacts, cleanPlanWords, cleanQuestions, cleanState, factsText, festivalsIn, goalChanges, goalsWanted, isPlanGoal, leadsMonth, monthBefore, plainWords, planStart, planSystem, reviewLine, reviewOf, spans, suggestYear, weekText, wordsEnough,
  type History, type Plan, type PlanState, type Review } from "@/lib/gm-plan";

const HOUR = 3600_000;
const istDay = () => new Date(Date.now() + 5.5 * HOUR).toISOString().slice(0, 10);
const quiet = { Prefer: "return=minimal" };
type GoalRow = { id: string; kind: string; title: string; target: number; from_day: string; to_day: string };

/** null = the manager's own table is not there yet (migration 0128) or cannot be read: the caller does nothing. */
async function rawLimits(ownerId: string): Promise<Record<string, unknown> | null> {
  const r = await rest<{ limits: Record<string, unknown> | null }[]>(`gm_settings?owner_id=eq.${ownerId}&select=limits&limit=1`).catch(() => null);
  if (!r?.ok) return null;
  const l = Array.isArray(r.data) ? r.data[0]?.limits : null;
  return l && typeof l === "object" ? l : {};
}
export async function planState(ownerId: string): Promise<PlanState | null> {
  const l = await rawLimits(ownerId);
  return l ? cleanState(l.plan) : null;
}
/** The other limits are read again just before the write and kept as they stand: only the plan changes. */
async function saveState(ownerId: string, s: PlanState): Promise<boolean> {
  const l = await rawLimits(ownerId);
  if (!l) return false;
  return (await rest("gm_settings?on_conflict=owner_id", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ owner_id: ownerId, limits: { ...l, plan: cleanState(s) }, updated_at: new Date().toISOString() }) })).ok;
}

/** The last sixty full days of the daily record. null = it could not be read; days 0 = nothing on record yet. */
export async function historyOf(ownerId: string, day = istDay()): Promise<History> {
  const r = await rest<{ day: string; books: { sale?: number; leads?: number } | null }[]>(`gm_days?owner_id=eq.${ownerId}&day=gte.${addDays(day, -60)}&day=lt.${day}&select=day,books&order=day.asc&limit=100`).catch(() => null);
  if (!r?.ok || !Array.isArray(r.data)) return null;
  // The record begins on the first day that holds anything: empty days before it are not "days of no sale".
  const rows = r.data, first = rows.findIndex((d) => (Number(d.books?.sale) || 0) !== 0 || (Number(d.books?.leads) || 0) !== 0);
  if (first < 0) return { days: 0, sale: 0, leads: 0 };
  const live = rows.slice(first);
  return { days: live.length, sale: live.reduce((s, d) => s + (Number(d.books?.sale) || 0), 0), leads: live.reduce((s, d) => s + (Number(d.books?.leads) || 0), 0) };
}

async function businessText(ownerId: string, about: string): Promise<string> {
  const { gmFacts } = await import("@/lib/gm-server");
  const [shop, gm] = await Promise.all([shopFacts(ownerId, about).catch(() => ({})), gmFacts(ownerId).catch(() => ({}))]);
  // The plan it is about to replace is not part of what it stands on.
  const { plan: _old, goals: _goals, ...rest2 } = gm as Record<string, unknown>;
  void _old; void _goals;
  return JSON.stringify({ ...shop, ...rest2 }).slice(0, 24_000);
}
const langOf = (hi: boolean) => (hi ? "Hindi (Devanagari)" : "simple Indian English");
async function askAi(ownerId: string, system: string, text: string, tag: string): Promise<unknown> {
  const key = process.env.GEMINI_API_KEY ?? "";
  if (!key) return null;
  const mind = await pickModel(ownerId, "deep");
  const r = await geminiComplete({ apiKey: key, system, contents: [{ role: "user", parts: [{ text }] }], json: true, temperature: 0.3, tag, model: mind.model, think: mind.think, owner: ownerId, maxOutputTokens: 2000 }).catch(() => null);
  if (!r || r.blocked || !r.text) return null;
  const t = r.text.replace(/^```(?:json)?|```$/g, "").trim(), a = t.indexOf("{"), z = t.lastIndexOf("}");
  if (a < 0 || z <= a) return null;
  try { return JSON.parse(t.slice(a, z + 1)); } catch { return null; }
}

/** Step 1: the owner's answers are kept, and the AI says what it still needs to know (none when it has enough, or cannot be reached). */
export async function saveFacts(ownerId: string, v: unknown, hi: boolean): Promise<PlanState | null> {
  const s = await planState(ownerId), facts = cleanFacts(v);
  if (!s || !facts) return null;
  const next: PlanState = { ...s, facts, asked: [], pending: [] };
  const raw = await askAi(ownerId, `${askSystem(langOf(hi), 3)}\n${nativeLines(hi ? "hi" : "en")}`, `FACTS\n${factsText(facts, [], await historyOf(ownerId), await businessText(ownerId, `${facts.best} ${facts.sources}`))}`, "gm-plan-ask");
  next.pending = cleanQuestions(raw, [], 3);
  return (await saveState(ownerId, next)) ? next : null;
}
/** Step 2: answers to the AI's questions. A question left empty is dropped, not asked again. Once, it may ask what the answers opened up. */
export async function saveAnswers(ownerId: string, answers: unknown, hi: boolean): Promise<PlanState | null> {
  const s = await planState(ownerId);
  if (!s?.facts) return null;
  const given = (Array.isArray(answers) ? answers : []).map((a) => (typeof a === "string" ? a.trim().slice(0, 400) : ""));
  const asked = [...s.asked, ...s.pending.map((q, i) => ({ q, a: given[i] ?? "" })).filter((x) => x.a)].slice(0, MAX_ASKED);
  const next: PlanState = { ...s, asked, pending: [] }, left = Math.min(2, MAX_ASKED - asked.length), first = s.asked.length === 0;
  if (first && left > 0 && asked.length > 0) {
    const raw = await askAi(ownerId, `${askSystem(langOf(hi), left)}\nYou have asked once already. Ask again ONLY if an answer opened something you must know to plan; otherwise return no questions.\n${nativeLines(hi ? "hi" : "en")}`,
      `FACTS\n${factsText(s.facts, asked, await historyOf(ownerId), await businessText(ownerId, `${s.facts.best} ${s.facts.sources}`))}`, "gm-plan-ask");
    next.pending = cleanQuestions(raw, asked, left);
  }
  return (await saveState(ownerId, next)) ? next : null;
}

export type Made = { state: PlanState; /** the AI's own words could not be had: the plain ones stand in */ plain: boolean } | { error: "no_facts" | "no_figure" | "not_saved" };
/** Step 3: the plan. The figures here, the words from the AI (the plain ones when it gives none that can be trusted). */
export async function makePlan(ownerId: string, hi: boolean): Promise<Made> {
  const s = await planState(ownerId);
  if (!s?.facts) return { error: "no_facts" };
  const day = istDay(), h = await historyOf(ownerId, day), f = s.facts;
  const yearSale = f.year_sale || suggestYear(h);
  // No goal from the owner and too little on record: there is nothing true to build a figure on, so none is made up.
  if (!yearSale) return { error: "no_figure" };
  const start = planStart(day), sp = spans(start, yearSale, f.busy, f.slow);
  const known = factsText(f, s.asked, h, await businessText(ownerId, `${f.best} ${f.sources}`), festivalsIn(FESTIVALS, sp.quarters[0].from, sp.quarters[0].to));
  const raw = await askAi(ownerId, `${planSystem(langOf(hi))}\n${nativeLines(hi ? "hi" : "en")}`,
    `FACTS\n${known}\n\nTHE TARGETS (already worked out; do not repeat the figures): the twelve months from ${sp.year.from} to ${sp.year.to}; the first quarter ${sp.quarters[0].from} to ${sp.quarters[0].to}; the first month ${sp.months[0].from} to ${sp.months[0].to}.`, "gm-plan-make");
  const got = cleanPlanWords(raw, known), plain = !wordsEnough(got);
  const plan: Plan = { made: day, start, ...sp, leads_month: leadsMonth(h), basis: f.year_sale ? "owner" : "record", words: plain ? plainWords(hi) : got };
  const state: PlanState = { ...s, pending: [], plan };
  if (!(await saveState(ownerId, state))) return { error: "not_saved" };
  await planSync(ownerId, day).catch(() => null);
  return { state, plain };
}
/** The plan is taken away, with the goals it made. The owner's answers stay, so a new plan needs no typing again. */
export async function dropPlan(ownerId: string): Promise<PlanState | null> {
  const s = await planState(ownerId);
  if (!s) return null;
  const next: PlanState = { ...s, plan: null };
  if (!(await saveState(ownerId, next))) return null;
  await planSync(ownerId).catch(() => null);
  return next;
}

/** The plan month that ended, against the record. null = the first month, no plan, or the record of that month cannot be read. */
export async function lastMonth(ownerId: string, plan: Plan | null, day = istDay()): Promise<Review | null> {
  const m = plan ? monthBefore(plan, day) : null;
  if (!m) return null;
  const r = await rest<{ books: { sale?: number } | null }[]>(`gm_days?owner_id=eq.${ownerId}&day=gte.${m.from}&day=lte.${m.to}&select=books&limit=40`).catch(() => null);
  if (!r?.ok || !Array.isArray(r.data) || !r.data.length) return null;
  return reviewOf(m, r.data.reduce((s, d) => s + (Number(d.books?.sale) || 0), 0));
}
/** The festivals of the next six weeks, for the plan's screen. */
export const festivalsSoon = (day = istDay()) => festivalsIn(FESTIVALS, day, addDays(day, 45), 5);
/** What the plan adds to the manager's morning message (it goes only when the owner has "advice on WhatsApp" on): on Monday the
 *  week's work, on the first day of a plan month how the last one ended. [] on other days, without a plan, or when unreadable. */
export async function planBrief(ownerId: string, day = istDay()): Promise<string[]> {
  const s = await planState(ownerId), p = s?.plan;
  if (!p) return [];
  const out: string[] = [];
  if (p.months.some((m) => m.from === day)) { const r = await lastMonth(ownerId, p, day); if (r) out.push(`📅 ${reviewLine(r, true)}`); }
  if (new Date(`${day}T00:00:00Z`).getUTCDay() === 1) { const w = weekText(p, day, FESTIVALS); if (w) out.push(w); }
  return out;
}

/** The plan's rows in gm_goals are made to be exactly what the plan wants today: the year, this quarter, this month. Safe to run any
 *  number of times. The owner's own goals are never read as the plan's. false = something could not be read or written. */
export async function planSync(ownerId: string, day = istDay()): Promise<boolean> {
  const s = await planState(ownerId);
  if (!s) return false;
  const have = await rest<GoalRow[]>(`gm_goals?owner_id=eq.${ownerId}&select=id,kind,title,target,from_day,to_day&limit=100`).catch(() => null);
  if (!have?.ok || !Array.isArray(have.data)) return false;
  if (!s.plan && !have.data.some(isPlanGoal)) return true;
  const { add, drop } = goalChanges(have.data.map((g) => ({ ...g, target: Number(g.target) || 0 })), s.plan ? goalsWanted(s.plan, day) : []);
  let ok = true;
  if (drop.length) ok = (await rest(`gm_goals?owner_id=eq.${ownerId}&id=in.(${drop.join(",")})`, { method: "DELETE", headers: quiet })).ok && ok;
  if (add.length) ok = (await rest("gm_goals", { method: "POST", headers: quiet, body: JSON.stringify(add.map((g) => ({ owner_id: ownerId, ...g }))) })).ok && ok;
  return ok;
}
