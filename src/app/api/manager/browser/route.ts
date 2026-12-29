// The AI Manager's live-window browser (src/lib/live-browser.ts). Bearer, the signed-in owner's own account only.
//   GET                → { key, shop, ready, max, used, tasks }: the switches, today's count, what the browser did (newest first)
//   GET ?id=<task id>  → { task }: that job as it stands now (the provider is asked while it runs; past 20 minutes it is stopped)
//   POST { action: "switch", on }   → the shop's own switch (503 "being switched on" before migration 0156)
//   POST { action: "stop", id }     → the red Stop button
//   POST { action: "look", id }     → the same as GET ?id=
// A job is only ever STARTED by the AI Manager itself (the "browse" kind in src/lib/gm-tell-server.ts), never from here.
import { NextResponse } from "next/server";
import { userFromRequest } from "@/lib/poster-server";
import { rateLimited } from "@/lib/api-security";
import { browserGate, browserTasks, lookBrowserTask, setBrowserSwitch, stopBrowserTask, todayCount, TASKS_A_DAY } from "@/lib/live-browser";

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return bad("Please log in.", 401);
  // The popup looks every few seconds while a job runs: a day's worth, not a loop's.
  if (rateLimited(`browser-look:${me.id}`, 1200, 60 * 60_000)) return bad("Too many requests. Try again in a little while.", 429);
  const id = new URL(request.url).searchParams.get("id");
  if (id) {
    if (!isId(id)) return bad("Not found.", 404);
    const task = await lookBrowserTask(me.id, id);
    return task ? NextResponse.json({ task }) : bad("Not found.", 404);
  }
  const [gate, tasks, used] = await Promise.all([browserGate(me.id), browserTasks(me.id, 20), todayCount(me.id)]);
  return NextResponse.json({ ...gate, max: TASKS_A_DAY, used, tasks });
}

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return bad("Please log in.", 401);
  if (rateLimited(`browser-do:${me.id}`, 300, 60 * 60_000)) return bad("Too many requests. Try again in a little while.", 429);
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  if (b.action === "switch") {
    const gate = await browserGate(me.id);
    if (!gate.ready) return bad("The live browser is being switched on (one database step is pending).", 503);
    if (b.on === true && !gate.key) return bad("The live browser comes after the owner's browser account is opened.", 409);
    if (!(await setBrowserSwitch(me.id, b.on === true))) return bad("Could not save. Try again.", 502);
    return NextResponse.json({ ok: true, shop: b.on === true });
  }
  if (!isId(b.id)) return bad("Not found.", 404);
  const task = b.action === "stop" ? await stopBrowserTask(me.id, b.id) : b.action === "look" ? await lookBrowserTask(me.id, b.id) : undefined;
  if (task === undefined) return bad("Unknown action.");
  return task ? NextResponse.json({ ok: true, task }) : bad("Not found.", 404);
}
