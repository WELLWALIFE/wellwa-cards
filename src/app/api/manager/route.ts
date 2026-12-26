// AI Manager (src/lib/ai-manager.ts). Bearer, the signed-in account's own manager only.
//   GET                                   → settings, companies, people, work, today's check-ins, reports, alerts
//   POST { action, ... }                  → settings | unit_add | unit_del | person_add | person_edit | person_del |
//                                           task_add | task_edit | task_del | money_add | money_del | due_add | due_paid |
//                                           due_del | checkin_now | report_now | dept_add | dept_edit | dept_del |
//                                           duty_add | duty_std | duty_edit | duty_del | att_set | pay_add | pay_del |
//                                           metric_add | metric_std | metric_edit | metric_del | number_set |
//                                           complaint_add | stock_add | stock_move | stock_edit | stock_del | leave_add |
//                                           leave_decide | pay_slip | kit_apply | unit_loc | ot_set |
//                                           self_add | self_done | self_del | job_add | job_give | ask | hello | watch
//   ask { question } → { answer } · hello = a first message to the owner's own number · watch = what it may find by itself
//   Its own WhatsApp number is linked in /api/manager/line.
//   Work (task_add) goes to people (person_ids) and / or departments (dept_ids: the head, or everyone with everyone:true); several
//   lines in title = several pieces of work. A person sits in any number of departments (person_add / person_edit: dept_ids).
import { NextResponse } from "next/server";
import { userFromRequest, restAsService } from "@/lib/poster-server";
import { cleanWatch } from "@/lib/ai-manager-biz-calc";
import { answerOwner, setOt, addPay, decideLeave, moveStock, slipText, sendOne, deptPeople, giveJob, giveWaiting, moveJob, giveWork, hideTeamFromCrm, showInCrm, istNow, loadAll, loadCrm, markAtt, setNumber, normPhone, runOwner, sendTask, type MgrDept, type MgrPerson } from "@/lib/ai-manager";
import { bizKit } from "@/lib/ai-manager-kits";
import { IN_CATS, OUT_CATS, citiesOf, jobKind, pickTech, JOB_EN, mgrLang, leaveOk, prevMonth, type AttStatus } from "@/lib/ai-manager-calc";
import { STD_METRICS } from "@/lib/ai-manager-depts";
import { stdDept } from "@/lib/ai-manager-depts";
import { addSelf, answerRing, partnerReady, partnerRow } from "@/lib/partner-server";

const S = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return bad("Please log in.", 401);
  const all = await loadAll(me.id);
  await loadCrm(all).catch(() => {});      // the sales people's CRM figures (read only)
  return NextResponse.json(all);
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
        const was = (await loadAll(me.id)).settings, before = was.owner_phone;
        const hour = (v: unknown, d: number) => { const n = Math.round(Number(v)); return n >= 6 && n <= 23 ? n : d; };
        const phone = S(b.owner_phone, 20) ? normPhone(S(b.owner_phone, 20)) : "";
        if (S(b.owner_phone, 20) && !phone) return bad("Enter your WhatsApp number (10 digits).");
        if (phone && phone === was.line_phone) return bad("This is the AI Manager's own number. Enter your own number.");
        await write("mgr_settings?on_conflict=owner_id", "POST", { owner_id: me.id, enabled: b.enabled === true, checkin_hour: hour(b.checkin_hour, 19), report_hour: hour(b.report_hour, 21), ...(b.morning_hour !== undefined ? { morning_hour: hour(b.morning_hour, 9) } : {}),
          ...(b.att_proof !== undefined ? { att_proof: b.att_proof === "photo" || b.att_proof === "location" ? b.att_proof : "" } : {}),
          ...(b.attendance !== undefined ? { attendance: b.attendance !== false, paid_leaves: Math.max(0, Math.min(10, Math.round(Number(b.paid_leaves) || 0))) } : {}),
          approval_limit: Math.max(0, Math.min(10_000_000, Math.round(Number(b.approval_limit) || 10000))), owner_phone: phone, lang: mgrLang(S(b.lang, 12))?.code ?? "hi", updated_at: new Date().toISOString() });
        // The owner's own number is not a customer in the CRM (and the old one is one again, unless it is a team member's).
        const now = await loadAll(me.id);
        if (before && before !== phone && !now.people.some((p) => p.phone === before)) await showInCrm(me.id, before);
        await hideTeamFromCrm(now);
        // Switched on: the owner hears it on WhatsApp too, from the AI Manager's own number, with what comes next.
        if (b.enabled === true && !was.enabled && now.settings.line_phone && phone) {
          const at = (h: number) => `${((h + 11) % 12) + 1} बजे ${h < 12 ? "सुबह" : h < 16 ? "दोपहर" : h < 20 ? "शाम" : "रात"}`;
          await sendOne(me.id, phone, `✅ *AI Manager चालू हो गया*\nअब आपके लोगों को message जाएँगे।\n• काम देगा: ${at(now.settings.morning_hour)}\n• सबसे पूछेगा: ${at(now.settings.checkin_hour)}\n• आपको report: ${at(now.settings.report_hour)}\n\nकुछ भी पूछना हो या काम देना हो, यहीं लिखें या बोलें।`).catch(() => false);
        }
        break;
      }
      case "watch": await write("mgr_settings?on_conflict=owner_id", "POST", { owner_id: me.id, watch: cleanWatch(b.watch), updated_at: new Date().toISOString() }); break;
      case "ask": {
        const question = S(b.question, 500); if (question.length < 3) return bad("Write your question.");
        const all = await loadAll(me.id);
        return NextResponse.json({ ok: true, answer: (await answerOwner(all, question)).replace(/^🤖 \*AI Manager\*\n/, "") });
      }
      case "hello": {
        const all = await loadAll(me.id), to = all.settings.owner_phone;
        if (!to) return bad("Fill in your own WhatsApp number first.");
        const sent = await sendOne(me.id, to, "🙏 नमस्ते! मैं आपका *AI Manager* हूँ।\nइस number को \"AI Manager\" नाम से save कर लीजिए। काम देना हो, हिसाब पूछना हो या report चाहिए, यहीं लिखें या बोलें। जैसे:\n• \"इस महीने कितनी बिक्री हुई?\"\n• \"किसका काम देर से है?\"\n• \"report भेजो\"");
        return sent ? NextResponse.json({ ok: true, sent }) : bad("Could not send. Check that WhatsApp is linked.", 502);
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
        if (b.active !== false && phone === (await loadAll(me.id)).settings.line_phone) return bad("This is the AI Manager's own number, so it cannot message this person. Enter their own number.");
        const row = { name, phone, role: S(b.role, 60), duties: S(b.duties, 500), unit_id: isId(b.unit_id) ? b.unit_id : null, checkin: b.jobs_only === true ? false : b.checkin !== false, active: b.active !== false,
          // The cities a technician covers; jobs_only = an outside technician: jobs, but no attendance or evening question (migration 0123).
          ...(b.cities !== undefined ? { cities: citiesOf(S(b.cities, 600)).join(", "), jobs_only: b.jobs_only === true } : {}),
          ...(b.salary !== undefined ? { salary: Math.max(0, Math.min(10_000_000, Math.round(Number(b.salary) || 0))) } : {}),
          ...(b.lang !== undefined ? { lang: mgrLang(S(b.lang, 12))?.code ?? "" } : {}),
          ...(b.ot_rate !== undefined ? { ot_rate: Math.max(0, Math.min(100_000, Math.round((Number(b.ot_rate) || 0) * 100) / 100)) } : {}),
          ...(b.week_off !== undefined ? { week_off: Number(b.week_off) >= 0 && Number(b.week_off) <= 7 ? Math.round(Number(b.week_off)) : 0 } : {}) };
        let pid = isId(b.id) ? b.id : "";
        const all = Array.isArray(b.dept_ids) ? await loadAll(me.id) : null;
        const depts = all ? [...new Set((b.dept_ids as unknown[]).filter(isId))].map((id) => all.depts.find((x) => x.id === id)).filter((x): x is MgrDept => !!x).slice(0, 40) : [];
        if (!row.unit_id && depts[0]) row.unit_id = depts[0].unit_id;     // their company = their first department's
        if (b.action === "person_add") pid = ((await write("mgr_people", "POST", { owner_id: me.id, ...row })) as MgrPerson | null)?.id ?? "";
        else {
          if (!pid) return bad("Not found.");
          const old = (await restAsService<{ phone: string }[]>(`mgr_people?id=eq.${pid}&${own}&select=phone`)).data?.[0]?.phone ?? "";
          await write(`mgr_people?id=eq.${pid}&${own}`, "PATCH", row);
          if (old && old !== phone) await showInCrm(me.id, old);
        }
        await hideTeamFromCrm(await loadAll(me.id));     // staff, not a lead, in the CRM
        if (all && pid) {
          const keep = depts.map((x) => x.id);
          await write(`mgr_roles?person_id=eq.${pid}&${own}${keep.length ? `&dept_id=not.in.(${keep.join(",")})` : ""}`, "DELETE");
          if (keep.length) await write("mgr_roles?on_conflict=person_id,dept_id", "POST", keep.map((dept_id) => ({ owner_id: me.id, person_id: pid, dept_id })));
        }
        // Someone now covers a city that had jobs waiting: they go out at once.
        if (row.active && citiesOf(S(b.cities, 600)).length) { const n = await giveWaiting(await loadAll(me.id)); return NextResponse.json({ ok: true, waiting: n }); }
        break;
      }
      case "person_del": {
        if (!isId(b.id)) return bad("Not found.");
        // Their open installation / service jobs are the customers': they go back to waiting, not away with the person.
        await restAsService(`mgr_tasks?person_id=eq.${b.id}&${own}&city=neq.&status=in.(open,stuck)`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ person_id: null, status: "open", sent_at: null, nudges: 0, nudged_at: null }) });
        const gone = (await write(`mgr_people?id=eq.${b.id}&${own}`, "DELETE")) as { phone?: string } | null;
        if (gone?.phone && gone.phone !== (await loadAll(me.id)).settings.owner_phone) await showInCrm(me.id, gone.phone);
        break;
      }
      case "task_add": {
        const titles = String(b.title ?? "").split(/\r?\n/).map((x) => S(x.replace(/^\s*(\d+[.)]|[-•*])\s*/, ""), 200)).filter((x) => x.length >= 2).slice(0, 10);
        if (!titles.length) return bad("Write the work.");
        const due = S(b.due_at, 40); const dueAt = due && !Number.isNaN(Date.parse(due)) ? new Date(due).toISOString() : null;
        const all = await loadAll(me.id);
        const ids = (v: unknown) => [...new Set((Array.isArray(v) ? v : []).filter(isId))];
        const to: { person: MgrPerson; dept?: MgrDept }[] = [];
        for (const id of [...ids(b.person_ids), ...(isId(b.person_id) ? [b.person_id] : [])]) { const person = all.people.find((x) => x.id === id && x.active); if (person && !to.some((x) => x.person.id === id && !x.dept)) to.push({ person }); }
        const empty: string[] = [];
        for (const id of ids(b.dept_ids)) {
          const dept = all.depts.find((x) => x.id === id); if (!dept) continue;
          const who = deptPeople(all, id, b.everyone === true); if (!who.length) empty.push(dept.name);
          // Someone picked by name as well gets it once, as that department's work.
          for (const person of who) { const i = to.findIndex((x) => x.person.id === person.id && !x.dept); if (i >= 0) to[i] = { person, dept }; else to.push({ person, dept }); }
        }
        if (!to.length) return bad(empty.length ? `${empty.join(", ")}: no one is in this department yet. Add people to it first.` : "Pick who will do it.");
        if (to.length * titles.length > 80) return bad("Too many at once. Give it in two parts.");
        let sent = 0, made = 0;
        for (const title of titles) for (const t of await giveWork(all, to, title, S(b.details, 1000), dueAt, b.need_photo === true)) { made += 1; if (await sendTask(all, t)) sent += 1; }
        if (!made) return bad("Could not save. Try again.", 502);
        return NextResponse.json({ ok: true, sent: sent > 0, made, sentCount: sent, empty });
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
        await write("mgr_money", "POST", { owner_id: me.id, unit_id: isId(b.unit_id) ? b.unit_id : null, day: istNow().day, kind: b.kind === "in" ? "in" : "out", amount, note: S(b.note, 200), source: "owner",
          ...(b.category !== undefined ? { category: ((b.kind === "in" ? IN_CATS : OUT_CATS) as readonly string[]).includes(String(b.category)) ? String(b.category) : "" } : {}) });
        break;
      }
      case "money_del": if (!isId(b.id)) return bad("Not found."); await write(`mgr_money?id=eq.${b.id}&${own}`, "DELETE"); break;
      case "due_add": {
        const amount = Math.round(Number(b.amount) * 100) / 100; if (!(amount > 0)) return bad("Enter the amount.");
        const party = S(b.party, 80); if (party.length < 2) return bad("Whose money is it? Type the name.");
        const on = S(b.due_on, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(on)) return bad("Pick the date.");
        await write("mgr_dues", "POST", { owner_id: me.id, kind: b.kind === "receive" ? "receive" : "pay", party, amount, due_on: on, note: S(b.note, 200),
          // Their WhatsApp number and the owner's tick to remind them (only ever used for money owed to us).
          ...(b.phone !== undefined ? { phone: normPhone(S(b.phone, 20)), remind: b.kind === "receive" && b.remind === true && !!normPhone(S(b.phone, 20)) } : {}) });
        break;
      }
      case "due_paid": if (!isId(b.id)) return bad("Not found."); await write(`mgr_dues?id=eq.${b.id}&${own}`, "PATCH", { paid_at: new Date().toISOString() }); break;
      case "due_del": if (!isId(b.id)) return bad("Not found."); await write(`mgr_dues?id=eq.${b.id}&${own}`, "DELETE"); break;
      case "dept_add": {
        // kinds: standard departments ticked; name: the owner's own. with_duties adds each new standard department's usual fixed work.
        if (!isId(b.unit_id)) return bad("Pick the company.");
        const all = await loadAll(me.id);
        if (!all.units.some((u) => u.id === b.unit_id)) return bad("Pick the company.");
        const have = new Set(all.depts.filter((x) => x.unit_id === b.unit_id).map((x) => x.name.toLowerCase()));
        const want = [...(Array.isArray(b.kinds) ? b.kinds : []).map((k) => stdDept(String(k))).filter((x) => !!x).map((x) => ({ name: x!.en, kind: x!.kind })), ...(S(b.name, 60).length >= 2 ? [{ name: S(b.name, 60), kind: "" }] : [])]
          .filter((x, i, arr) => !have.has(x.name.toLowerCase()) && arr.findIndex((y) => y.name.toLowerCase() === x.name.toLowerCase()) === i).slice(0, 30);
        if (!want.length) return bad("Type the department's name, or it is already there.");
        const r = await restAsService<MgrDept[]>("mgr_depts", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(want.map((x) => ({ owner_id: me.id, unit_id: b.unit_id, ...x }))) });
        if (!r.ok) return bad(/does not exist|schema cache/i.test(r.text) ? "AI Manager is not set up yet (database step pending)." : "Could not save. Try again.", 502);
        const duties = b.with_duties === true ? (r.data ?? []).flatMap((dp) => (stdDept(dp.kind)?.duties ?? []).map((x) => ({ owner_id: me.id, dept_id: dp.id, title: x.title, freq: x.freq, on_day: x.freq === "daily" ? null : 1 }))) : [];
        if (duties.length) await write("mgr_duties", "POST", duties);
        break;
      }
      case "kit_apply": {
        // A ready setup for a kind of business: its teams, their usual fixed work and numbers — only what is not there yet.
        // Into the company given, or a new one with the name typed. Nothing is sent to anyone.
        const kit = bizKit(S(b.kit, 20)); if (!kit) return bad("Pick your kind of business.");
        const all = await loadAll(me.id);
        let unitId = isId(b.unit_id) && all.units.some((u) => u.id === b.unit_id) ? b.unit_id : "";
        if (!unitId) {
          const name = S(b.name, 80); if (name.length < 2) return bad("Type your business name.");
          const same = all.units.find((u) => u.name.toLowerCase() === name.toLowerCase());
          if (same) unitId = same.id;
          else {
            const u = await restAsService<{ id: string }[]>("mgr_units", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ owner_id: me.id, name, about: kit.en }) });
            if (!u.ok || !u.data?.[0]) return bad(/does not exist|schema cache/i.test(u.text) ? "AI Manager is not set up yet (database step pending)." : "Could not save. Try again.", 502);
            unitId = u.data[0].id;
          }
        }
        const have = new Map(all.depts.filter((x) => x.unit_id === unitId).map((x) => [x.name.toLowerCase(), x]));
        const fresh = kit.teams.filter((t) => !have.has(t.name.toLowerCase()));
        if (fresh.length) {
          const r = await restAsService<MgrDept[]>("mgr_depts", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(fresh.map((t) => ({ owner_id: me.id, unit_id: unitId, name: t.name, kind: t.kind }))) });
          if (!r.ok) return bad("Could not save. Try again.", 502);
          for (const x of r.data ?? []) have.set(x.name.toLowerCase(), x);
        }
        const duties: Record<string, unknown>[] = [], metrics: Record<string, unknown>[] = [];
        for (const t of kit.teams) {
          const dp = have.get(t.name.toLowerCase()); if (!dp) continue;
          for (const x of t.duties) if (!all.duties.some((y) => y.dept_id === dp.id && y.title === x.title))
            duties.push({ owner_id: me.id, dept_id: dp.id, title: x.title, freq: x.freq, on_day: x.freq === "daily" ? null : 1, ...(all.round4 ? { need_photo: x.photo === true } : {}) });   // the same keys on every row: PostgREST refuses a mixed insert
          if (all.round5) for (const x of t.metrics) if (!all.metrics.some((y) => y.dept_id === dp.id && y.name.toLowerCase() === x.name.toLowerCase()))
            metrics.push({ owner_id: me.id, dept_id: dp.id, name: x.name, unit: x.unit });
        }
        if (!fresh.length && !duties.length && !metrics.length) return bad("This setup is already there.");
        if (duties.length) await write("mgr_duties", "POST", duties);
        if (metrics.length) await write("mgr_metrics", "POST", metrics);
        return NextResponse.json({ ok: true, teams: fresh.length, duties: duties.length, metrics: metrics.length });
      }
      case "dept_edit": {
        if (!isId(b.id)) return bad("Not found.");
        await write(`mgr_depts?id=eq.${b.id}&${own}`, "PATCH", { ...(b.head_id !== undefined ? { head_id: isId(b.head_id) ? b.head_id : null } : {}), ...(S(b.name, 60).length >= 2 ? { name: S(b.name, 60) } : {}) });
        break;
      }
      case "dept_del": if (!isId(b.id)) return bad("Not found."); await write(`mgr_depts?id=eq.${b.id}&${own}`, "DELETE"); break;
      case "duty_add": {
        const title = S(b.title, 200); if (title.length < 2) return bad("Write the work.");
        const target = isId(b.dept_id) ? { dept_id: b.dept_id, person_id: null } : isId(b.person_id) ? { dept_id: null, person_id: b.person_id } : null;
        if (!target) return bad("Pick the department or the person.");
        const all = await loadAll(me.id);
        if (target.dept_id ? !all.depts.some((x) => x.id === target.dept_id) : !all.people.some((x) => x.id === target.person_id)) return bad("Pick the department or the person.");
        const freq = b.freq === "weekly" || b.freq === "monthly" ? b.freq : "daily", n = Math.round(Number(b.on_day));
        const on_day = freq === "weekly" ? (n >= 0 && n <= 6 ? n : 1) : freq === "monthly" ? (n >= 1 && n <= 28 ? n : 1) : null;
        await write("mgr_duties", "POST", { owner_id: me.id, ...target, title, freq, on_day, ...(b.need_photo === true ? { need_photo: true } : {}) });
        break;
      }
      case "duty_std": {
        // The usual fixed work of a standard department, the ones it does not have yet.
        if (!isId(b.dept_id)) return bad("Not found.");
        const all = await loadAll(me.id);
        const dp = all.depts.find((x) => x.id === b.dept_id); if (!dp) return bad("Not found.");
        const add = (stdDept(dp.kind)?.duties ?? []).filter((x) => !all.duties.some((y) => y.dept_id === dp.id && y.title === x.title));
        if (!add.length) return bad("Its usual work is already there.");
        await write("mgr_duties", "POST", add.map((x) => ({ owner_id: me.id, dept_id: dp.id, title: x.title, freq: x.freq, on_day: x.freq === "daily" ? null : 1 })));
        break;
      }
      case "duty_edit": if (!isId(b.id)) return bad("Not found."); await write(`mgr_duties?id=eq.${b.id}&${own}`, "PATCH", { active: b.active !== false }); break;
      case "duty_del": if (!isId(b.id)) return bad("Not found."); await write(`mgr_duties?id=eq.${b.id}&${own}`, "DELETE"); break;
      case "complaint_add": {
        const title = S(b.title, 200); if (title.length < 2) return bad("Write the complaint.");
        const all = await loadAll(me.id);
        const one = all.people.find((x) => x.id === b.person_id && x.active), dept = all.depts.find((x) => x.id === b.dept_id);
        const to = one ? [{ person: one }] : dept ? deptPeople(all, dept.id).map((person) => ({ person, dept })) : [];
        if (!to.length) return bad(dept ? "No one is in this department yet. Add people to it first." : "Pick who will handle it.");
        const made = await giveWork(all, to, title, S(b.details, 1000), null, b.need_photo === true, { customer: S(b.customer, 80), customer_phone: normPhone(S(b.customer_phone, 20)) });
        if (!made.length) return bad("Could not save. Try again.", 502);
        let sent = 0; for (const t of made) if (await sendTask(all, t)) sent += 1;
        return NextResponse.json({ ok: true, sent: sent > 0 });
      }
      case "job_add": {
        // An installation / service visit / complaint in a city: that city's technician gets it at once, else it waits for one.
        const city = citiesOf(S(b.city, 80)).join(", "), kind = jobKind(b.kind), customer = S(b.customer, 80), customer_phone = normPhone(S(b.customer_phone, 20));
        if (!city) return bad("Type the city.");
        if (S(b.customer_phone, 20) && !customer_phone) return bad("Enter the customer's number (10 digits).");
        if (!customer && !customer_phone) return bad("Type the customer's name or number.");
        const all = await loadAll(me.id);
        if (!all.round8) return bad("One database step is pending (migration 0123).");
        const due = S(b.due_at, 40), at = due && !Number.isNaN(Date.parse(due)) ? new Date(due).toISOString() : null;
        const got = await giveJob(all, { kind, city, customer, customer_phone, address: S(b.address, 300), title: S(b.title, 200) || JOB_EN[kind], due_at: at, need_photo: b.need_photo !== false, tell_customer: b.tell_customer === true });
        if (!got) return bad("Could not save. Try again.", 502);
        return NextResponse.json({ ok: true, sent: got.sent, tech: got.tech?.name ?? "" });
      }
      case "job_give": {
        // Another technician for a job, chosen by hand; without person_id, the city's own.
        if (!isId(b.id)) return bad("Not found.");
        const all = await loadAll(me.id), t = all.tasks.find((x) => x.id === b.id && !!x.city && x.status !== "done");
        if (!t) return bad("Not found.");
        const tech = isId(b.person_id) ? all.people.find((p) => p.id === b.person_id && p.active) : pickTech(all.people, t.city ?? "", all.tasks);
        if (!tech) return bad("No technician covers this city yet.");
        if (!(await moveJob(all, t, tech))) return bad("Could not save. Try again.", 502);
        return NextResponse.json({ ok: true, tech: tech.name });
      }
      case "stock_add": {
        const name = S(b.name, 60); if (name.length < 2) return bad("Type the item's name.");
        const num = (v: unknown) => Math.max(0, Math.min(1e9, Math.round((Number(v) || 0) * 100) / 100));
        await write("mgr_stock", "POST", { owner_id: me.id, unit_id: isId(b.unit_id) ? b.unit_id : null, name, unit: S(b.unit, 12), qty: num(b.qty), low_at: num(b.low_at) });
        break;
      }
      case "stock_move": {
        const delta = Math.round(Number(b.delta) * 100) / 100; if (!isId(b.id) || !Number.isFinite(delta) || !delta) return bad("Pick the item and enter how many.");
        const all = await loadAll(me.id);
        if (!(await moveStock(all, b.id, delta, null, S(b.note, 200)))) return bad("Could not save. Try again.", 502);
        break;
      }
      case "stock_edit": if (!isId(b.id)) return bad("Not found."); await write(`mgr_stock?id=eq.${b.id}&${own}`, "PATCH", { low_at: Math.max(0, Math.min(1e9, Number(b.low_at) || 0)) }); break;
      case "stock_del": if (!isId(b.id)) return bad("Not found."); await write(`mgr_stock?id=eq.${b.id}&${own}`, "DELETE"); break;
      case "leave_add": {
        // The owner gives leave directly: approved at once, the person is told.
        const from = S(b.from_day, 10), to = S(b.to_day, 10) || from, today = istNow().day;
        if (!isId(b.person_id) || !leaveOk(from, to, today)) return bad("Pick the person and the dates (today or later).");
        const all = await loadAll(me.id);
        if (!all.people.some((x) => x.id === b.person_id)) return bad("Pick the person.");
        const row = (await write("mgr_leaves", "POST", { owner_id: me.id, person_id: b.person_id, from_day: from, to_day: to, reason: S(b.reason, 200) })) as Parameters<typeof decideLeave>[1] | null;
        if (!row || !(await decideLeave(all, row, true))) return bad("Could not save. Try again.", 502);
        break;
      }
      case "leave_decide": {
        if (!isId(b.id)) return bad("Not found.");
        const all = await loadAll(me.id);
        const l = all.leaves.find((x) => x.id === b.id && x.status === "pending"); if (!l) return bad("This request is already answered.");
        if (!(await decideLeave(all, l, b.approve === true))) return bad("Could not save. Try again.", 502);
        break;
      }
      case "pay_slip": {
        // The month's salary slip, to the person's WhatsApp.
        if (!isId(b.person_id)) return bad("Pick the person.");
        const all = await loadAll(me.id);
        const p = all.people.find((x) => x.id === b.person_id); if (!p || !((p.salary ?? 0) > 0)) return bad("Fill this person's salary first.");
        const now = istNow().day.slice(0, 7), month = S(b.month, 7) === prevMonth(now) ? prevMonth(now) : now;
        if (!(await sendOne(me.id, p.phone, slipText(all, p, month)))) return bad("Could not send. Check that your WhatsApp is linked.", 502);
        break;
      }
      case "metric_add": {
        const name = S(b.name, 40); if (name.length < 2) return bad("Type what is counted, e.g. Calls.");
        if (!isId(b.dept_id)) return bad("Pick the department.");
        if (!(await loadAll(me.id)).depts.some((x) => x.id === b.dept_id)) return bad("Pick the department.");
        await write("mgr_metrics?on_conflict=dept_id,name", "POST", { owner_id: me.id, dept_id: b.dept_id, name, unit: b.unit === "₹" ? "₹" : "", target: Math.max(0, Math.min(1e11, Number(b.target) || 0)) });
        break;
      }
      case "metric_std": {
        // The usual numbers of a standard department, the ones it does not have yet.
        if (!isId(b.dept_id)) return bad("Not found.");
        const all = await loadAll(me.id);
        const dp = all.depts.find((x) => x.id === b.dept_id); if (!dp) return bad("Not found.");
        const add = (STD_METRICS[dp.kind] ?? []).filter((x) => !all.metrics.some((y) => y.dept_id === dp.id && y.name.toLowerCase() === x.name.toLowerCase()));
        if (!add.length) return bad("Its usual numbers are already there.");
        await write("mgr_metrics", "POST", add.map((x) => ({ owner_id: me.id, dept_id: dp.id, name: x.name, unit: x.unit })));
        break;
      }
      case "metric_edit": if (!isId(b.id)) return bad("Not found."); await write(`mgr_metrics?id=eq.${b.id}&${own}`, "PATCH", { target: Math.max(0, Math.min(1e11, Number(b.target) || 0)) }); break;
      case "metric_del": if (!isId(b.id)) return bad("Not found."); await write(`mgr_metrics?id=eq.${b.id}&${own}`, "DELETE"); break;
      case "number_set": {
        // The owner fills or corrects one person's number for today.
        const value = Number(b.value); if (!isId(b.metric_id) || !isId(b.person_id) || !Number.isFinite(value) || value < 0 || value >= 1e11) return bad("Pick the person and the number, and enter the value.");
        const all = await loadAll(me.id);
        if (!all.metrics.some((x) => x.id === b.metric_id) || !all.people.some((x) => x.id === b.person_id)) return bad("Not found.");
        if (!(await setNumber(all, b.metric_id, b.person_id, istNow().day, value, "owner"))) return bad("Could not save. Try again.", 502);
        break;
      }
      case "unit_loc": {
        // The workplace of a company (the owner taps it standing there); lat null clears it.
        if (!isId(b.id)) return bad("Not found.");
        const lat = Number(b.lat), lng = Number(b.lng), okLoc = b.lat != null && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
        if (b.lat != null && !okLoc) return bad("Could not read the location.");
        await write(`mgr_units?id=eq.${b.id}&${own}`, "PATCH", okLoc ? { lat, lng } : { lat: null, lng: null });
        break;
      }
      case "ot_set": {
        if (!isId(b.person_id)) return bad("Not found.");
        const all = await loadAll(me.id);
        const p = all.people.find((x) => x.id === b.person_id); if (!p) return bad("Not found.");
        const hours = Number(b.hours); if (!Number.isFinite(hours) || hours < 0 || hours > 16) return bad("Overtime is 0 to 16 hours.");
        if (!(await setOt(all, p, istNow().day, hours))) return bad("Could not save. Try again.", 502);
        break;
      }
      case "self_add": {
        // The owner's own work: once (with or without a time), or repeating daily / weekly / monthly with an hour to remind.
        // With the partner's columns (migration 0132) also: several clock times, weekdays, a last day and the kind (the Tell box sends
        // them); the row is then scheduled for the every-minute pass (src/lib/partner-server.ts). Before it: the old columns only.
        const title = S(b.title, 200); if (title.length < 2) return bad("Write the work.");
        const h = Math.round(Number(b.at_hour)), hour = b.at_hour !== "" && b.at_hour != null && h >= 5 && h <= 23 ? [`${h}:00`] : [];
        const made = await addSelf(me.id, { title, repeat: b.repeat, due: typeof b.due_at === "string" && !Number.isNaN(Date.parse(b.due_at)) ? new Date(b.due_at).toISOString() : "", on_day: b.on_day === "" || b.on_day == null ? undefined : Math.round(Number(b.on_day)),
          times: Array.isArray(b.times) && b.times.length ? b.times : hour, days: b.days, until: b.until, kind: b.kind });
        if (!made) return bad("Could not save. Try again.", 502);
        break;
      }
      case "self_done": {
        if (!isId(b.id)) return bad("Not found.");
        const x = await partnerRow(me.id, b.id); if (!x) return bad("Not found.");
        // With the partner's columns the done is also written in the week's record, and a ring that waits is closed.
        if (await partnerReady()) { await answerRing(me.id, x, "done", Date.now(), x.rung_slot ? {} : { slot: "" }); break; }
        await write(`mgr_self?id=eq.${b.id}&${own}`, "PATCH", x.repeat ? { done_day: istNow().day } : { done_at: new Date().toISOString() });
        break;
      }
      case "self_del": if (!isId(b.id)) return bad("Not found."); await write(`mgr_self?id=eq.${b.id}&${own}`, "DELETE"); break;
      case "att_set": {
        // One person's mark for a day (today when none is given); status "" takes the mark away.
        if (!isId(b.person_id)) return bad("Not found.");
        const today = istNow().day, day = /^\d{4}-\d{2}-\d{2}$/.test(S(b.day, 10)) && S(b.day, 10) <= today ? S(b.day, 10) : today;
        const all = await loadAll(me.id);
        const p = all.people.find((x) => x.id === b.person_id); if (!p) return bad("Not found.");
        if (b.status === "present" || b.status === "half" || b.status === "leave" || b.status === "absent") { if (!(await markAtt(all, p, day, b.status as AttStatus, "owner"))) return bad("Could not save. Try again.", 502); }
        else await write(`mgr_attendance?person_id=eq.${p.id}&day=eq.${day}&${own}`, "DELETE");
        break;
      }
      case "pay_add": {
        const amount = Math.round(Number(b.amount) * 100) / 100; if (!(amount > 0)) return bad("Enter the amount.");
        if (!isId(b.person_id)) return bad("Pick the person.");
        const all = await loadAll(me.id);
        const p = all.people.find((x) => x.id === b.person_id); if (!p) return bad("Pick the person.");
        const now = istNow().day.slice(0, 7), month = S(b.month, 7) === prevMonth(now) ? prevMonth(now) : now;
        if (!(await addPay(all, p, b.kind === "salary" ? "salary" : "advance", amount, month, S(b.note, 200)))) return bad("Could not save. Try again.", 502);
        break;
      }
      case "pay_del": {
        if (!isId(b.id)) return bad("Not found.");
        const row = (await write(`mgr_pay?id=eq.${b.id}&${own}`, "DELETE")) as { money_id?: string | null } | null;
        if (row?.money_id) await write(`mgr_money?id=eq.${row.money_id}&${own}`, "DELETE");     // its line in the money ledger too
        break;
      }
      case "checkin_now": return NextResponse.json({ ok: true, stats: await runOwner(me.id, { checkinNow: true }) });
      case "report_now": return NextResponse.json({ ok: true, stats: await runOwner(me.id, { reportNow: true }) });
      default: return bad("Unknown action.");
    }
  } catch (e) { return bad((e as Error).message || "Could not save.", 502); }
  return NextResponse.json({ ok: true });
}
