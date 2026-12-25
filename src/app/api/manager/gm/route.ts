// AI Manager as the general manager (src/lib/gm-server.ts). Bearer, the signed-in account's own only.
//   GET                   → { missing: true } before migration 0128 · else { day, limits, insight, checked_at, goals (each with its pace), proposals }
//   POST { action, ... }  → check | decide { id, approve } | goal_add { kind, title, target, from_day, to_day } | goal_done { id, done } |
//                           goal_del { id } | limits { quiet_from, quiet_to, brief, auto_team, care }
//   Every POST answers with the fresh state; decide also with `row`: the proposal as it now stands (what was done).
//   A yes gives the work through the AI Manager (to the right person on WhatsApp, or into the owner's own work when there is nobody).
import { NextResponse } from "next/server";
import { userFromRequest, restAsService } from "@/lib/poster-server";
import { rateLimited } from "@/lib/api-security";
import { away, deptPeople, giveWork, istNow, loadAll, sendTask } from "@/lib/ai-manager";
import { cleanGoal } from "@/lib/gm-calc";
import { gmCheckNow, gmDecideById, gmState, saveLimits, type Hands, type ProposalRow } from "@/lib/gm-server";
import { careNames } from "@/lib/care-alert";

export const maxDuration = 60;

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);
const hands: Hands = { giveWork, deptPeople, sendTask, away };

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return bad("Please log in.", 401);
  // care_people: who a customer's complaint would go to now (the switch "to customer care" says so on the screen).
  return NextResponse.json({ ...(await gmState(me.id)), care_people: await careNames(me.id).catch(() => []) });
}

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return bad("Please log in.", 401);
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const state = await gmState(me.id);
  if (state.missing) return bad("This part is not set up yet (database step pending).", 503);
  const own = `owner_id=eq.${me.id}`, quiet = { headers: { Prefer: "return=minimal" } };
  let row: ProposalRow | null = null;
  switch (b.action) {
    case "check": {
      // The whole two months of records are read: a few times in ten minutes is enough.
      if (rateLimited(`gm-check:${me.id}`, 4, 10 * 60_000)) return bad("Checked a moment ago. Try again in a few minutes.", 429);
      if (!(await gmCheckNow(await loadAll(me.id)))) return bad("Could not read your records just now. Try again.", 502);
      break;
    }
    case "decide": {
      if (!isId(b.id)) return bad("Not found.");
      row = await gmDecideById(await loadAll(me.id), b.id, b.approve === true, hands);
      if (!row) return bad("This one is already answered.", 409);
      break;
    }
    case "goal_add": {
      const g = cleanGoal(b, istNow().day);
      if ("error" in g) return bad(g.error);
      if (state.goals.length >= 20) return bad("Twenty goals at most. Remove an old one first.");
      if (!(await restAsService("gm_goals", { method: "POST", ...quiet, body: JSON.stringify({ owner_id: me.id, ...g.goal }) })).ok) return bad("Could not save. Try again.", 502);
      break;
    }
    case "goal_done":
      if (!isId(b.id)) return bad("Not found.");
      await restAsService(`gm_goals?id=eq.${b.id}&${own}`, { method: "PATCH", ...quiet, body: JSON.stringify({ done_at: b.done === false ? null : new Date().toISOString() }) });
      break;
    case "goal_del":
      if (!isId(b.id)) return bad("Not found.");
      await restAsService(`gm_goals?id=eq.${b.id}&${own}`, { method: "DELETE", ...quiet });
      break;
    case "limits":
      if (!(await saveLimits(me.id, b))) return bad("Could not save. Try again.", 502);
      break;
    default: return bad("Unknown action.");
  }
  return NextResponse.json({ ok: true, row, ...(await gmState(me.id)) });
}
