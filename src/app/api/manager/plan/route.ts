// The AI Manager's plan (lib/gm-plan.ts, lib/gm-plan-server.ts). Bearer, the signed-in account's own only.
//   GET → { missing: true } before migration 0128 · else { day, state, suggest, history_days, goals }
//         suggest = the yearly figure the record gives when the owner says "you decide" (null = too little on record);
//         goals = the plan's own goals with their pace (year, this quarter, this month, the month's leads).
//   POST { action: "facts", facts, hi }     → the owner's answers are kept; the AI's questions come back in state.pending
//   POST { action: "answers", answers, hi } → the answers to those; it may ask once more
//   POST { action: "make", hi }             → the plan; { plain: true } when the AI's own words could not be had
//   POST { action: "drop" }                 → the plan and its goals are taken away, the owner's answers stay
// Nothing here writes to anybody.
import { NextResponse } from "next/server";
import { userFromRequest } from "@/lib/poster-server";
import { rateLimited } from "@/lib/api-security";
import { gmState } from "@/lib/gm-server";
import { isPlanGoal, suggestYear } from "@/lib/gm-plan";
import { dropPlan, historyOf, makePlan, planState, saveAnswers, saveFacts } from "@/lib/gm-plan-server";

export const maxDuration = 60;
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

async function view(ownerId: string) {
  const [state, gm, h] = await Promise.all([planState(ownerId), gmState(ownerId), historyOf(ownerId)]);
  if (!state || gm.missing) return { missing: true as const };
  return { missing: false as const, day: gm.day, state, suggest: suggestYear(h), history_days: h?.days ?? 0, goals: gm.goals.filter(isPlanGoal) };
}

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return bad("Please log in.", 401);
  return NextResponse.json(await view(me.id));
}

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return bad("Please log in.", 401);
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>, hi = b.hi !== false;
  if (!(await planState(me.id))) return bad("This part is not set up yet (database step pending).", 503);
  // Each of these thinks with the deep model: a handful an hour is plenty for one plan.
  if (b.action !== "drop" && rateLimited(`gm-plan:${me.id}`, 12, 60 * 60_000)) return bad("Too many tries. Please wait a while and try again.", 429);
  let plain = false;
  switch (b.action) {
    case "facts": if (!(await saveFacts(me.id, b.facts, hi))) return bad("Could not save. Try again.", 502); break;
    case "answers": if (!(await saveAnswers(me.id, b.answers, hi))) return bad("Could not save. Try again.", 502); break;
    case "make": {
      const r = await makePlan(me.id, hi);
      if ("error" in r) return r.error === "no_figure" ? bad("Write what you want to sell in the year: there is too little on record yet to work it out for you.", 422) : r.error === "no_facts" ? bad("Answer the questions first.") : bad("Could not save. Try again.", 502);
      plain = r.plain; break;
    }
    case "drop": if (!(await dropPlan(me.id))) return bad("Could not save. Try again.", 502); break;
    default: return bad("Unknown action.");
  }
  return NextResponse.json({ ...(await view(me.id)), ...(plain ? { plain: true } : {}) });
}
