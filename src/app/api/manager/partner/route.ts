// AI Manager, the caring partner (src/lib/partner-server.ts): the owner's own reminders and how much the manager speaks.
// Bearer, the signed-in OWNER only (a staff login gets 403: these are the owner's own medicine, food, sleep and work).
//   GET ?name=1          → { name } only (the round button on every screen)
//   GET                  → { ready (migration 0132 has run), name, named, speak, items (each with its next ring), today (slots in time
//                            order with their state), ringing (rings that wait for an answer), week, has_phone, wa (WhatsApp can carry a ring now) }
//   POST { action, ... } → add { title, kind, repeat, times, days, on_day, until, due } | edit { id, …the same } | pause { id } | resume { id } |
//                          delete { id } | done / skip { id, ring: true (the ring that waits) or hm: "HH:MM" | "" (one of today's rows) } |
//                          later { id } (the ring that waits: again in 10 minutes) | speak { speak: off|less|normal|more } | name { name } |
//                          own { notes, stock, pieces, price, pct, day, team } (small work without asking; only what is sent changes)
//   Every POST answers with the fresh state. Before migration 0132: add, delete and done work the old way; the rest says so plainly.
import { NextResponse } from "next/server";
import { userFromRequest, restAsService } from "@/lib/poster-server";
import { SPEAKS, VOICES, managerName, type Limits, type MgrVoice, type Speak } from "@/lib/gm-calc";
import { cleanOwn } from "@/lib/gm-own-calc";
import { saveLimits } from "@/lib/gm-server";
import { cleanTime, istDayOf, type RingAnswer } from "@/lib/partner-calc";
import { addSelf, answerRing, editSelf, partnerOwner, partnerReady, partnerRow, partnerState, pauseSelf, waCarries } from "@/lib/partner-server";

export const maxDuration = 30;

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);
/** Small work without asking: the limits, and the older switch for the team's work beside them. */
const ownPart = (l: Limits) => ({ own: l.own, team: l.auto_team });
const state = async (ownerId: string) => { const [s, o] = await Promise.all([partnerState(ownerId), partnerOwner(ownerId)]); return { ...s, wa: await waCarries(o), ...ownPart(o.limits) }; };

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return bad("Please log in.", 401);
  if (me.staff) return bad("Only the owner can open this.", 403);
  // ?name=1: only its name, for the round button on every screen (two small reads, nothing else).
  if (new URL(request.url).searchParams.get("name")) { const l = (await partnerOwner(me.id)).limits; return NextResponse.json({ name: managerName(l), voice: l.voice }); }
  const s = await state(me.id);
  return s.ok ? NextResponse.json(s) : bad("Could not load. Try again.", 502);
}

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return bad("Please log in.", 401);
  if (me.staff) return bad("Only the owner can do this.", 403);
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const ready = await partnerReady(), now = Date.now();
  const later = () => bad("This will work in a little while. Please try again later.", 409);
  const input = { title: b.title, kind: b.kind, repeat: b.repeat, times: b.times, days: b.days, on_day: b.on_day, until: b.until, due: b.due };
  switch (b.action) {
    case "add": {
      if (String(b.title ?? "").trim().length < 2) return bad("Write what to remind you of.");
      if (!(await addSelf(me.id, input, now))) return bad("Could not save. Try again.", 502);
      break;
    }
    case "edit": {
      if (!isId(b.id)) return bad("Not found.");
      if (String(b.title ?? "").trim().length < 2) return bad("Write what to remind you of.");
      if (!(await editSelf(me.id, b.id, input, now))) return bad("Could not save. Try again.", 502);
      break;
    }
    case "pause": case "resume": {
      if (!ready) return later();
      if (!isId(b.id) || !(await pauseSelf(me.id, b.id, b.action === "pause", now))) return bad("Could not save. Try again.", 502);
      break;
    }
    case "delete": {
      if (!isId(b.id)) return bad("Not found.");
      const r = await restAsService(`mgr_self?id=eq.${b.id}&owner_id=eq.${me.id}`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
      if (!r.ok) return bad("Could not remove. Try again.", 502);
      break;
    }
    case "done": case "skip": case "later": {
      const what = b.action as RingAnswer, x = await partnerRow(me.id, String(b.id ?? ""));
      if (!x) return bad("Not found.");
      if (!ready) {
        // The old way: one mark a day for repeating work, done for good for one-time work.
        if (what !== "done") return later();
        const r = await restAsService(`mgr_self?id=eq.${x.id}&owner_id=eq.${me.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(x.repeat ? { done_day: istDayOf(now) } : { done_at: new Date(now).toISOString() }) });
        if (!r.ok) return bad("Could not save. Try again.", 502);
        break;
      }
      const hm = typeof b.hm === "string" ? cleanTime(b.hm) : "", ring = b.ring === true || what === "later";
      if (ring && !x.rung_slot) break;                                     // already answered (the other phone, or WhatsApp): the fresh state shows it
      // false = answered in the same moment elsewhere: not an error, the fresh state shows what stands.
      await answerRing(me.id, x, what, now, ring ? {} : { slot: hm ? `${istDayOf(now)} ${hm}` : "" });
      break;
    }
    case "speak": case "name": case "voice": {
      const o = await partnerOwner(me.id);
      if (b.action === "speak" && !SPEAKS.includes(b.speak as Speak)) return bad("Choose one.");
      if (b.action === "voice" && !VOICES.includes(b.voice as MgrVoice)) return bad("Choose one.");
      // Every other limit stays as it is (quiet hours, advice on WhatsApp, …).
      const next = b.action === "speak" ? { ...o.limits, speak: b.speak } : b.action === "voice" ? { ...o.limits, voice: b.voice } : { ...o.limits, mgr_name: b.name };
      if (!(await saveLimits(me.id, next))) return bad("Could not save. Try again.", 502);
      break;
    }
    case "own": {
      const o = await partnerOwner(me.id), sent = Object.fromEntries(["notes", "stock", "pieces", "price", "pct", "day"].filter((k) => k in b).map((k) => [k, b[k]]));
      if (!(await saveLimits(me.id, { ...o.limits, own: cleanOwn({ ...o.limits.own, ...sent }), ...(typeof b.team === "boolean" ? { auto_team: b.team } : {}) }))) return bad("Could not save. Try again.", 502);
      break;
    }
    default: return bad("Unknown action.");
  }
  // (Without "wa": asking the WhatsApp line takes a moment, and a tap must answer at once. The screen keeps what GET told it.)
  const [fresh, o] = await Promise.all([partnerState(me.id), partnerOwner(me.id)]);
  return NextResponse.json({ ...fresh, ...ownPart(o.limits), ok: true });
}
