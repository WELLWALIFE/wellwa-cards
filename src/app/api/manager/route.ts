// AI Manager (src/lib/ai-manager.ts). Bearer, the signed-in account's own manager only.
//   GET                                   → settings, companies, people, work, today's check-ins, reports, alerts
//   POST { action, ... }                  → settings | unit_add | unit_del | person_add | person_edit | person_del |
//                                           task_add | task_edit | task_del | money_add | money_del | due_add | due_paid |
//                                           due_del | checkin_now | report_now
import { NextResponse } from "next/server";
import { userFromRequest, restAsService } from "@/lib/poster-server";
import { istNow, loadAll, normPhone, runOwner, sendTask, type MgrTask } from "@/lib/ai-manager";

const S = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return bad("Please log in.", 401);
  return NextResponse.json(await loadAll(me.id));
}

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return bad("Please log in.", 401);
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const own = `owner_id=eq.${me.id}`;
  const write = async (path: string, method: string, body?: unknown) => {
    // on_conflict in the path = save over the existing row (the settings row is saved many times).
    const r = await restAsService<unknown[]>(path, { method, headers: { Prefer: path.includes("on_conflict=") ? "return=representation,resolution=merge-duplicates" : "return=representation" }, body: body === undefined ? undefined : JSON.stringify(body) });
    if (!r.ok) throw new Error(/duplicate|unique/i.test(r.text) ? "This number is already added." : /does not exist|schema cache/i.test(r.text) ? "AI Manager is not set up yet (database step pending)." : "Could not save. Try again.");
    return Array.isArray(r.data) ? r.data[0] : null;
  };
  try {
    switch (b.action) {
      case "settings": {
        const hour = (v: unknown, d: number) => { const n = Math.round(Number(v)); return n >= 6 && n <= 23 ? n : d; };
        const phone = S(b.owner_phone, 20) ? normPhone(S(b.owner_phone, 20)) : "";
        if (S(b.owner_phone, 20) && !phone) return bad("Enter your WhatsApp number (10 digits).");
        await write("mgr_settings?on_conflict=owner_id", "POST", { owner_id: me.id, enabled: b.enabled === true, checkin_hour: hour(b.checkin_hour, 19), report_hour: hour(b.report_hour, 21), ...(b.morning_hour !== undefined ? { morning_hour: hour(b.morning_hour, 9) } : {}),
          approval_limit: Math.max(0, Math.min(10_000_000, Math.round(Number(b.approval_limit) || 10000))), owner_phone: phone, lang: b.lang === "en" ? "en" : "hi", updated_at: new Date().toISOString() });
        break;
      }
      case "unit_add": {
        const name = S(b.name, 80); if (name.length < 2) return bad("Type the company name.");
        await write("mgr_units", "POST", { owner_id: me.id, name, about: S(b.about, 300) });
        break;
      }
      case "unit_del": if (!isId(b.id)) return bad("Not found."); await write(`mgr_units?id=eq.${b.id}&${own}`, "DELETE"); break;
      case "person_add":
      case "person_edit": {
        const name = S(b.name, 80), phone = normPhone(S(b.phone, 20));
        if (name.length < 2) return bad("Type the name.");
        if (!phone) return bad("Enter their WhatsApp number (10 digits).");
        const row = { name, phone, role: S(b.role, 60), duties: S(b.duties, 500), unit_id: isId(b.unit_id) ? b.unit_id : null, checkin: b.checkin !== false, active: b.active !== false };
        if (b.action === "person_add") await write("mgr_people", "POST", { owner_id: me.id, ...row });
        else { if (!isId(b.id)) return bad("Not found."); await write(`mgr_people?id=eq.${b.id}&${own}`, "PATCH", row); }
        break;
      }
      case "person_del": if (!isId(b.id)) return bad("Not found."); await write(`mgr_people?id=eq.${b.id}&${own}`, "DELETE"); break;
      case "task_add": {
        const title = S(b.title, 200); if (title.length < 2) return bad("Write the work.");
        if (!isId(b.person_id)) return bad("Pick who will do it.");
        const due = S(b.due_at, 40); const dueAt = due && !Number.isNaN(Date.parse(due)) ? new Date(due).toISOString() : null;
        const all = await loadAll(me.id);
        const p = all.people.find((x) => x.id === b.person_id); if (!p) return bad("Pick who will do it.");
        const t = (await write("mgr_tasks", "POST", { owner_id: me.id, person_id: p.id, unit_id: p.unit_id, title, details: S(b.details, 1000), due_at: dueAt })) as MgrTask | null;
        const sent = t ? await sendTask(all, t) : false;
        return NextResponse.json({ ok: true, sent });
      }
      case "task_edit": {
        if (!isId(b.id)) return bad("Not found.");
        const status = b.status === "done" || b.status === "stuck" || b.status === "open" ? b.status : undefined;
        await write(`mgr_tasks?id=eq.${b.id}&${own}`, "PATCH", { ...(status ? { status, done_at: status === "done" ? new Date().toISOString() : null } : {}), ...(typeof b.title === "string" ? { title: S(b.title, 200) } : {}) });
        break;
      }
      case "task_del": if (!isId(b.id)) return bad("Not found."); await write(`mgr_tasks?id=eq.${b.id}&${own}`, "DELETE"); break;
      case "money_add": {
        const amount = Math.round(Number(b.amount) * 100) / 100; if (!(amount > 0)) return bad("Enter the amount.");
        await write("mgr_money", "POST", { owner_id: me.id, unit_id: isId(b.unit_id) ? b.unit_id : null, day: istNow().day, kind: b.kind === "in" ? "in" : "out", amount, note: S(b.note, 200), source: "owner" });
        break;
      }
      case "money_del": if (!isId(b.id)) return bad("Not found."); await write(`mgr_money?id=eq.${b.id}&${own}`, "DELETE"); break;
      case "due_add": {
        const amount = Math.round(Number(b.amount) * 100) / 100; if (!(amount > 0)) return bad("Enter the amount.");
        const party = S(b.party, 80); if (party.length < 2) return bad("Whose money is it? Type the name.");
        const on = S(b.due_on, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(on)) return bad("Pick the date.");
        await write("mgr_dues", "POST", { owner_id: me.id, kind: b.kind === "receive" ? "receive" : "pay", party, amount, due_on: on, note: S(b.note, 200) });
        break;
      }
      case "due_paid": if (!isId(b.id)) return bad("Not found."); await write(`mgr_dues?id=eq.${b.id}&${own}`, "PATCH", { paid_at: new Date().toISOString() }); break;
      case "due_del": if (!isId(b.id)) return bad("Not found."); await write(`mgr_dues?id=eq.${b.id}&${own}`, "DELETE"); break;
      case "checkin_now": return NextResponse.json({ ok: true, stats: await runOwner(me.id, { checkinNow: true }) });
      case "report_now": return NextResponse.json({ ok: true, stats: await runOwner(me.id, { reportNow: true }) });
      default: return bad("Unknown action.");
    }
  } catch (e) { return bad((e as Error).message || "Could not save.", 502); }
  return NextResponse.json({ ok: true });
}
