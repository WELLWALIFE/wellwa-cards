// Staff (owner, 24 Dec 2026): one screen to add a person, tick their work and give them a login.
//   GET → { staff, known (in the AI Manager, no login yet), joined (the old way, with a code), modules, business, line }
//   POST { name, phone, designation, email, tasks, password? } → { staff, password } — the password is shown to the owner once, never kept
//   PATCH { id, name?, phone?, designation?, email?, tasks?, active?, password?: string | true } → { staff, password? }
//   DELETE ?id= → { ok } — the login is locked, their customers come back to the owner, their past work keeps their name
// Only the business's own login reaches this: a staff login is refused in userFromRequest.
import { NextResponse } from "next/server";
import { rateLimited } from "@/lib/api-security";
import { addonOn } from "@/lib/addons-server";
import { newJoinCode } from "@/lib/crm-server";
import { toE164 } from "@/lib/phone";
import { restAsService, userFromRequest } from "@/lib/poster-server";
import { cleanTasks, needsLogin, passwordProblem } from "@/lib/staff";
import { businessOf, linePhone, list, syncWork, workPeople } from "@/lib/staff-biz";
import { cleanLimits } from "@/lib/staff-limits";
import { createLogin, forgetStaff, lockLogin, makePassword, setLoginPassword, STAFF_COLS, usedElsewhere, type StaffRow } from "@/lib/staff-server";

const MAX = 500;
const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);
const S = (v: unknown, n: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const view = (r: StaffRow, working?: boolean) => {
  const t = cleanTasks(r.tasks).filter((x) => x !== "work");
  const on = working ?? (r.tasks ?? []).includes("work");
  return { id: r.id, name: r.name, phone: r.phone, designation: r.designation, email: r.email, tasks: on ? [...t, "work"] : t, active: r.active, login: !!r.agent_user_id, mustChange: r.must_change, lastLogin: r.last_login };
};
const rowOf = async (ownerId: string, id: string) => list(await restAsService<StaffRow[]>(`crm_agents?id=eq.${id}&owner_id=eq.${ownerId}&tasks=not.is.null&select=${STAFF_COLS}&limit=1`))[0] ?? null;
const patchRow = async (ownerId: string, id: string, body: Record<string, unknown>) => {
  const r = await restAsService<StaffRow[]>(`crm_agents?id=eq.${id}&owner_id=eq.${ownerId}&select=${STAFF_COLS}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify(body) });
  return { row: list(r)[0] ?? null, status: r.status };
};

export async function GET(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return bad("Please log in.", 401);
  const [r, people, orders, jewellery, business, line] = await Promise.all([
    restAsService<StaffRow[]>(`crm_agents?owner_id=eq.${me.id}&select=${STAFF_COLS}&order=created_at&limit=${MAX + 50}`),
    workPeople(me.id), addonOn(me.id, "orders").catch(() => false), addonOn(me.id, "jewellery").catch(() => false), businessOf(me.id), linePhone(me.id),
  ]);
  if (!r.ok) return bad("database", 503);
  const rows = list(r).filter((x) => x.tasks), phones = new Set(rows.map((x) => x.phone));
  // Their own limits, read apart (the column comes with migration 0154; without it every row simply has none).
  const lim = await restAsService<{ id: string; limits: unknown }[]>(`crm_agents?owner_id=eq.${me.id}&limits=not.is.null&select=id,limits&limit=${MAX + 50}`).catch(() => null);
  const limitsOf = new Map((lim?.ok ? list(lim) : []).map((x) => [x.id, x.limits]));
  return NextResponse.json({
    limitsReady: !!lim?.ok,
    staff: rows.map((x) => { const p = people.find((q) => q.phone === x.phone); return { ...view(x, p ? p.active && x.active : undefined), limits: limitsOf.get(x.id) ?? null }; }),
    known: people.filter((p) => p.active && !phones.has(p.phone)).map((p) => ({ name: p.name, phone: p.phone, designation: p.role })),
    joined: list(r).filter((x) => !x.tasks).map((x) => ({ name: x.name, phone: x.phone, active: x.active, joined: !!x.agent_user_id })),
    modules: { orders, jewellery }, business, line,
  });
}

export async function POST(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return bad("Please log in.", 401);
  if (rateLimited(`staff-add:${me.id}`, 60, 60 * 60_000)) return bad("wait", 429);
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const name = S(b.name, 60), phone = toE164(S(b.phone, 20)), designation = S(b.designation, 40), email = S(b.email, 120).toLowerCase(), tasks = cleanTasks(b.tasks);
  if (name.length < 2) return bad("name");
  if (!phone) return bad("phone");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return bad("email");
  if (!tasks.length) return bad("tasks");
  if (tasks.includes("work") && phone === (await linePhone(me.id))) return bad("line");
  const have = list(await restAsService<{ id: string; phone: string; tasks: string[] | null }[]>(`crm_agents?owner_id=eq.${me.id}&select=id,phone,tasks&limit=${MAX + 50}`)).filter((x) => x.tasks);
  if (have.some((x) => x.phone === phone)) return bad("have");
  if (have.length >= MAX) return bad("full");
  const own = typeof b.password === "string" ? b.password.trim() : "";
  const login = needsLogin(tasks), password = own || makePassword();
  if (login) { const p = passwordProblem(password, phone); if (p) return bad(p); if (await usedElsewhere(phone, password, "")) return bad("easy"); }

  const made = await restAsService<StaffRow[]>(`crm_agents?select=${STAFF_COLS}`, { method: "POST", headers: { Prefer: "return=representation" },
    body: JSON.stringify({ owner_id: me.id, name, phone, designation, email, tasks, role: tasks.includes("crm_all") ? "manager" : "agent", join_code: `S${newJoinCode()}${newJoinCode()}`, must_change: login }) });
  let row = list(made)[0];
  if (!row) return made.status === 409 ? bad("have") : bad("failed", 502);
  if (login) {
    const uid = await createLogin(me.id, row.id, name, password);
    const linked = uid ? (await patchRow(me.id, row.id, { agent_user_id: uid, joined_at: new Date().toISOString() })).row : null;
    // Half a login is worse than none: take the row back, so the owner can simply try again.
    if (!linked) { if (uid) await lockLogin(uid, me.id); await restAsService(`crm_agents?id=eq.${row.id}&owner_id=eq.${me.id}`, { method: "DELETE", headers: { Prefer: "return=minimal" } }); return bad("failed", 502); }
    row = linked;
  }
  const work = !tasks.includes("work") || (await syncWork(me.id, { name, phone, designation }, true));
  return NextResponse.json({ staff: view(row, work && tasks.includes("work")), password: login ? password : "", workFailed: !work });
}

export async function PATCH(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return bad("Please log in.", 401);
  if (rateLimited(`staff-edit:${me.id}`, 200, 60 * 60_000)) return bad("wait", 429);
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const old = isId(b.id) ? await rowOf(me.id, b.id) : null;
  if (!old) return bad("gone", 404);
  const patch: Record<string, unknown> = {};
  if (b.name !== undefined) { const v = S(b.name, 60); if (v.length < 2) return bad("name"); patch.name = v; }
  if (b.phone !== undefined) { const v = toE164(S(b.phone, 20)); if (!v) return bad("phone"); patch.phone = v; }
  if (b.designation !== undefined) patch.designation = S(b.designation, 40);
  if (b.email !== undefined) { const v = S(b.email, 120).toLowerCase(); if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return bad("email"); patch.email = v; }
  if (typeof b.active === "boolean") patch.active = b.active;
  // Their own limits (discount up to X, see purchase cost; lib/staff-limits.ts, migration 0154): null clears them.
  if (b.limits !== undefined) patch.limits = cleanLimits(b.limits);
  let tasks = cleanTasks(old.tasks);
  if (b.tasks !== undefined) { tasks = cleanTasks(b.tasks); if (!tasks.length) return bad("tasks"); patch.tasks = tasks; patch.role = tasks.includes("crm_all") ? "manager" : "agent"; }
  const phone = String(patch.phone ?? old.phone), active = typeof patch.active === "boolean" ? patch.active : old.active;
  if (tasks.includes("work") && phone === (await linePhone(me.id))) return bad("line");

  // A new password: typed by the owner, or made here (true). A person whose first in-app tick comes now gets their login with it.
  const first = needsLogin(tasks) && !old.agent_user_id;
  let password = typeof b.password === "string" ? b.password.trim() : b.password === true || first ? makePassword() : "";
  if (!needsLogin(tasks)) password = "";
  if (password) {
    const p = passwordProblem(password, phone); if (p) return bad(p);
    if (await usedElsewhere(phone, password, old.id)) return bad("easy");
    if (first) { const uid = await createLogin(me.id, old.id, String(patch.name ?? old.name), password); if (!uid) return bad("failed", 502); patch.agent_user_id = uid; patch.joined_at = new Date().toISOString(); }
    else if (!(await setLoginPassword(old.id, old.agent_user_id!, me.id, password)).ok) return bad("failed", 502);
    patch.must_change = true;
  }
  const done = Object.keys(patch).length ? await patchRow(me.id, old.id, patch) : { row: old, status: 200 };
  if (!done.row) return done.status === 409 ? bad("have") : bad("failed", 502);
  forgetStaff(done.row.agent_user_id);
  const person = b.tasks !== undefined || patch.phone || patch.name || typeof patch.active === "boolean";
  const work = !person || (await syncWork(me.id, { name: done.row.name, phone, designation: done.row.designation, oldPhone: old.phone }, active && tasks.includes("work")));
  return NextResponse.json({ staff: view(done.row), password, workFailed: !work });
}

export async function DELETE(request: Request) {
  const me = await userFromRequest(request);
  if (!me) return bad("Please log in.", 401);
  const id = new URL(request.url).searchParams.get("id");
  const old = isId(id) ? await rowOf(me.id, id) : null;
  if (!old) return bad("gone", 404);
  // First the row (the access ends with it), then the rest.
  const r = await restAsService(`crm_agents?id=eq.${old.id}&owner_id=eq.${me.id}`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
  if (!r.ok) return bad("failed", 502);
  forgetStaff(old.agent_user_id);
  if (old.agent_user_id) {
    await lockLogin(old.agent_user_id, me.id).catch(() => false);
    await restAsService(`leads?owner_id=eq.${me.id}&assigned_to=eq.${old.agent_user_id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ assigned_to: null }) });
  }
  await syncWork(me.id, { name: old.name, phone: old.phone, designation: old.designation }, false);
  return NextResponse.json({ ok: true });
}
