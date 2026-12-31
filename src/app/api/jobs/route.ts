// Orders & job cards (bearer; ?as= / body.as for a team workspace — the shop's staff logins).
//   GET  ?status=&q=&karigar=&phone=&mine=1&pool=1&view=today|pending → { jobs, role, me (rights), karigars, team, counts, setup }
//        pool: waiting on a step with nobody on it · view=today: due today or late (open) · view=pending: money still to come
//        counts: per status + mine, pool, today, late, pending, pendingPaise, trial (a trial today that is neither due today nor late)
//        more: the columns of migration 0161 are there (urgent, trial date, piece-rate): urgent jobs come on top
//   POST { customer_name, customer_phone, due_date?, advance?, details?, items: [{ item, work, details?, qty?, amount?,
//          karigar_id?, assigned_to?, measurement_id?, measure? }], urgent?, trial_date?, advance_mode? (cash|upi|card|bank) } → { jobs, shop }
//        (one job card per item, one shared order_ref; with "Auto start" each goes to its first step and that step's person is told)
import { NextResponse } from "next/server";
import { restAsService } from "@/lib/poster-server";
import { agentsFor } from "@/lib/crm-server";
import { isTeamMember } from "@/lib/crm-pro";
import { denied, forView, has, isUuid, jobCols, jobsCtx, jobsMoreReady, karigarCols, logEvent, measureRow, moveTo, nextNumber, ownFilter, personName, poolSteps, shopName } from "@/lib/jobs-server";
import { cleanPhone, flowFor, isDueToday, isLate, isPending, isStatus, toPaise, todayIso, type JobRow, type Karigar } from "@/lib/jobs";
import { isOwnMedia } from "@/lib/card-inputs";
import { cleanMode, isDay, isTrialToday, urgentFirst } from "@/lib/jobs-more";

const enc = encodeURIComponent;
const list = <T,>(r: { data: T[] | null }) => (Array.isArray(r.data) ? r.data : []);
const txt = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);

export async function GET(request: Request) {
  const p = new URL(request.url).searchParams;
  const c = await jobsCtx(request, p.get("as")); if (!c.ok) return c.res;
  const { me, scope, setup, access } = c;
  const [more, cols, kcols] = await Promise.all([jobsMoreReady(), jobCols(), karigarCols()]);
  const f = [`owner_id=eq.${scope.ownerId}`];
  const ors: string[] = [];   // PostgREST takes one "or" per query: two are joined under "and"
  const own = ownFilter(scope, setup);
  if (!has(access, "all_jobs")) ors.push(own);
  if (p.get("mine") === "1") f.push(`assigned_to=eq.${scope.userId}`);
  const pool = poolSteps(setup);
  if (p.get("pool") === "1") f.push("assigned_to=is.null", `status=in.(${pool.join(",") || "none"})`);
  const status = p.get("status");
  const view = p.get("view");
  // Today: due today or late; with the trial date (migration 0161) also the jobs whose trial is today.
  if (view === "today" && more) { f.push("status=not.in.(delivered,cancelled)"); ors.push(`and(due_date.lte.${todayIso()},status.neq.ready),trial_date.eq.${todayIso()}`); }
  else if (view === "today") f.push("status=not.in.(ready,delivered,cancelled)", `due_date=lte.${todayIso()}`);
  else if (view === "pending") f.push("status=neq.cancelled", "amount_paise=gt.0");
  else if (status === "open") f.push("status=not.in.(delivered,cancelled)");
  else if (isStatus(setup, status)) f.push(`status=eq.${status}`);
  const karigar = p.get("karigar"); if (isUuid(karigar)) f.push(`karigar_id=eq.${karigar}`);
  const phone = cleanPhone(p.get("phone")); if (phone) f.push(`customer_phone=eq.${enc(phone)}`);
  const q = txt(p.get("q"), 60).replace(/[(),*]/g, " ").trim();
  if (q) {
    const n = Number(q.replace(/^#/, ""));
    if (Number.isInteger(n) && n > 0 && q.replace(/^#/, "").length < 7) f.push(`number=eq.${n}`);
    else ors.push(`customer_name.ilike.*${enc(q)}*,customer_phone.ilike.*${enc(q.replace(/\D/g, "") || q)}*,item.ilike.*${enc(q)}*,work.ilike.*${enc(q)}*`);
  }
  if (ors.length === 1) f.push(`or=(${ors[0]})`);
  else if (ors.length > 1) f.push(`and=(${ors.map((o) => `or(${o})`).join(",")})`);
  const [jobs, karigars, team, all, mine, open] = await Promise.all([
    restAsService<JobRow[]>(`job_orders?${f.join("&")}&select=${cols}&order=created_at.desc&limit=300`),
    restAsService<Karigar[]>(`job_karigars?owner_id=eq.${scope.ownerId}&select=${kcols}&order=name`),
    agentsFor(me.token, scope.ownerId, scope.role === "agent" ? "manager" : scope.role).catch(() => []),
    restAsService<Pick<JobRow, "status" | "due_date" | "amount_paise" | "advance_paise" | "trial_date">[]>(`job_orders?owner_id=eq.${scope.ownerId}${has(access, "all_jobs") ? "" : `&or=(${own})`}&select=status,due_date,amount_paise,advance_paise${more ? ",trial_date" : ""}&limit=5000`),
    restAsService<{ id: string }[]>(`job_orders?owner_id=eq.${scope.ownerId}&assigned_to=eq.${scope.userId}&status=not.in.(ready,delivered,cancelled)&select=id&limit=500`),
    pool.length ? restAsService<{ id: string }[]>(`job_orders?owner_id=eq.${scope.ownerId}&assigned_to=is.null&status=in.(${pool.join(",")})&select=id&limit=500`) : Promise.resolve({ data: [] as { id: string }[] }),
  ]);
  const counts: Record<string, number> = { today: 0, late: 0, pending: 0, pendingPaise: 0, trial: 0 };
  const today = todayIso();
  for (const r of list(all)) {
    counts[r.status] = (counts[r.status] ?? 0) + 1;
    if (isLate(r, today)) counts.late += 1; else if (isDueToday(r, today)) counts.today += 1; else if (isTrialToday(r, today)) counts.trial += 1;
    if (has(access, "money") && isPending(r)) { counts.pending += 1; counts.pendingPaise += r.amount_paise - r.advance_paise; }
  }
  counts.mine = list(mine).length;
  counts.pool = list(open).length;
  // Late first, then by date; a view of the money shows only what is still to come.
  let rows = list(jobs);
  if (view === "pending") rows = rows.filter(isPending);
  if ((view || status) && status !== "delivered") rows.sort((a, b) => Number(isLate(b, today)) - Number(isLate(a, today)) || (a.due_date ?? "9").localeCompare(b.due_date ?? "9") || b.created_at.localeCompare(a.created_at));
  // Urgent work on top (only where the mark exists; without it the order is as it was).
  if (more) rows = urgentFirst(rows);
  return NextResponse.json({
    jobs: rows.map((j) => forView(access, j)), role: scope.role, me: { ...access, userId: scope.userId }, counts, setup, more,
    karigars: list(karigars).map((k) => (has(access, "money") ? k : { ...k, ...(k.rate_paise !== undefined ? { rate_paise: 0 } : {}) })),
    team: team.filter((a) => a.agent_user_id && a.active).map((a) => ({ id: a.agent_user_id as string, name: a.name || a.phone || "Team member", role: a.role })),
  });
}

export async function POST(request: Request) {
  const b = await request.json().catch(() => ({}));
  const c = await jobsCtx(request, typeof b.as === "string" ? b.as : null); if (!c.ok) return c.res;
  const { me, scope, setup, access } = c;
  if (!has(access, "book")) return denied("book orders");
  const customer_name = txt(b.customer_name, 80);
  const customer_phone = cleanPhone(b.customer_phone);
  if (!customer_name) return NextResponse.json({ error: "Write the customer's name." }, { status: 400 });
  if (b.customer_phone && !customer_phone) return NextResponse.json({ error: "That mobile number does not look right (10 digits)." }, { status: 400 });
  const items = (Array.isArray(b.items) ? b.items : []).slice(0, 20).filter((i: Record<string, unknown>) => txt(i?.item, 60) || txt(i?.work, 60));
  if (!items.length) return NextResponse.json({ error: "Add at least one item." }, { status: 400 });
  const due = typeof b.due_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.due_date) ? b.due_date : null;
  // Urgent and the trial date go on every job of the visit (kept only once migration 0161 has run).
  const [more, cols] = await Promise.all([jobsMoreReady(), jobCols()]);
  const extra = more ? { urgent: b.urgent === true, trial_date: isDay(b.trial_date) ? b.trial_date : null } : {};
  const advMode = cleanMode(b.advance_mode);
  // Everything the loop needs, fetched together (each awaited query is a ~300 ms trip).
  const [kRows, name0, number0, shop] = await Promise.all([
    restAsService<{ id: string }[]>(`job_karigars?owner_id=eq.${scope.ownerId}&select=id`),
    personName(me.id),
    nextNumber(scope.ownerId),
    shopName(scope.ownerId),
  ]);
  const karigarIds = new Set(list(kRows).map((k) => k.id));
  const byName = name0 || (scope.role === "owner" ? "Owner" : "Team");
  const order_ref = `O${Date.now().toString(36).toUpperCase()}`;
  const money = has(access, "money"), assign = has(access, "assign");
  let advanceLeft = money ? toPaise(b.advance) : 0;
  const made: JobRow[] = [];
  const told: string[] = [];
  let number = number0;
  let t = Date.now();   // explicit event times, so the history reads created → advance → step even though the rows are written together
  const at = () => new Date((t += 2)).toISOString();
  for (const it of items) {
    const chosen = assign && isUuid(it.assigned_to) && (await isTeamMember(scope.ownerId, it.assigned_to)) ? it.assigned_to : null;
    const karigar = assign && isUuid(it.karigar_id) && karigarIds.has(it.karigar_id) ? it.karigar_id : null;
    // The measurement taken while booking (items[].measure): saved first, so the job is cut from it.
    let measurementId: string | null = isUuid(it.measurement_id) ? it.measurement_id : null;
    if (it.measure && typeof it.measure === "object" && has(access, "measure")) {
      const mrow = measureRow(scope, { garment: it.item, ...it.measure }, customer_phone, customer_name, byName);
      if (mrow) {
        const mr = await restAsService<{ id: string }[]>(`job_measurements?select=id`, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(mrow) });
        measurementId = list(mr)[0]?.id ?? measurementId;
      }
    }
    const amount = money ? toPaise(it.amount) : 0;
    const adv = Math.min(advanceLeft, amount || advanceLeft); advanceLeft -= adv;
    const row = {
      owner_id: scope.ownerId, number, order_ref, customer_name, customer_phone,
      item: txt(it.item, 60), work: txt(it.work, 60), details: txt(it.details ?? b.details, 1000),
      qty: Math.max(1, Math.min(99, Number(it.qty) || 1)), due_date: due,
      amount_paise: amount, advance_paise: adv, karigar_id: karigar, assigned_to: chosen,
      measurement_id: measurementId, created_by: me.id, ...extra,
      // Photos of the cloth / the design (owner, 1 Nov 2026): only files this person uploaded to our media bucket, ≤ 6.
      photos: (Array.isArray(it.photos) ? it.photos : []).filter((u: unknown) => isOwnMedia(u, me.id)).slice(0, 6),
    };
    // Two people saving at the same moment can take the same number: try the next one.
    let saved: JobRow | null = null;
    for (let i = 0; i < 4 && !saved; i += 1) {
      const r = await restAsService<JobRow[]>(`job_orders?select=${cols}`, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...row, number }) });
      saved = list(r)[0] ?? null;
      if (!saved) { if (r.status === 409 || /duplicate|unique/i.test(r.text)) number += 1; else return NextResponse.json({ error: /job_orders/.test(r.text) ? "Orders are not set up yet — run migration 0076 in Supabase." : "Could not save the order. Please try again." }, { status: 502 }); }
    }
    if (!saved) return NextResponse.json({ error: "Could not save the order. Please try again." }, { status: 502 });
    const events: Promise<void>[] = [logEvent(scope, saved.id, { kind: "created", status: "received", at: at(), note: [saved.item, saved.work].filter(Boolean).join(" · ") }, byName)];
    if (adv > 0) events.push(logEvent(scope, saved.id, { kind: "payment", amount_paise: adv, at: at(), note: "Advance", status: advMode }, byName));
    // Auto start: straight to the item's first step; that step's person (or the one chosen here) gets it and is told.
    const first = flowFor(setup, saved.item)[1];
    const start = setup.autoStart && first && first !== "ready" ? moveTo(scope, setup, saved, first, byName, { assign: !chosen && !karigar, at: at() }) : null;
    const [r] = await Promise.all([start, ...events]);
    if (r?.job) saved = r.job;
    if (r?.told) told.push(`#${saved.number}: ${r.told}`);
    made.push(forView(access, saved));
    number += 1;
  }
  return NextResponse.json({ jobs: made, told, shop });
}
