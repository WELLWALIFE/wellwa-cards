// The AI Manager's standing rules (src/lib/gm-rules-server.ts), for the list on the Work page. They are made by telling the manager.
// Bearer, the signed-in OWNER only.
//   GET                                     → { ready (migration 0138 has run), rules }
//   POST { action: pause|resume|delete|run|when, id, … } → { rules }   run = prepare the answer now, on the screen only;
//        when { repeat, times, days, on_day, until } = the same rule at another time
import { NextResponse } from "next/server";
import { userFromRequest } from "@/lib/poster-server";
import { rateLimited } from "@/lib/api-security";
import { editRule, pauseRule, removeRule, rulesOf, rulesReady, runRuleNow } from "@/lib/gm-rules-server";

export const maxDuration = 60;
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return bad("Please log in.", 401);
  if (me.staff) return bad("Only the owner can open this.", 403);
  const ready = await rulesReady();
  return NextResponse.json({ ready, rules: ready ? await rulesOf(me.id) : [] });
}
export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return bad("Please log in.", 401);
  if (me.staff) return bad("Only the owner can do this.", 403);
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>, id = typeof b.id === "string" && /^[0-9a-f-]{36}$/i.test(b.id) ? b.id : "";
  if (!id) return bad("Bad request.");
  let ok: unknown;
  if (b.action === "pause" || b.action === "resume") ok = await pauseRule(me.id, id, b.action === "pause");
  else if (b.action === "delete") ok = await removeRule(me.id, id);
  else if (b.action === "when") { const old = (await rulesOf(me.id)).find((r) => r.id === id); ok = old && (await editRule(me.id, id, { ...old, repeat: b.repeat, times: b.times, days: b.days, on_day: b.on_day, until: b.until ?? old.until_day })); }
  else if (b.action === "run") {
    if (rateLimited(`gm-rule-run:${me.id}`, 15, 60 * 60_000)) return bad("Too many at once. Try again in an hour.", 429);
    ok = await runRuleNow(me.id, id);
  } else return bad("Bad request.");
  return ok ? NextResponse.json({ ok: true, rules: await rulesOf(me.id) }) : bad("This did not go through. Try again.", 409);
}
