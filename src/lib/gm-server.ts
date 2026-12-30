// AI Manager as the general manager (owner, 24 Dec 2026): reading the account's records, keeping the daily record, running the checks
// once a day, asking the owner, and doing what the owner said yes to. The rules and the words are in src/lib/gm-calc.ts. Called from the
// AI Manager's own 15-minute run (gmRun, src/lib/ai-manager.ts) and from /api/manager/gm. Before migration 0128 runs, or when a read
// fails or comes back cut short, every function here does nothing: it never concludes anything from records it could not read in full.
// Server only.
import { svc as rest } from "@/lib/service";
import { addDays } from "@/lib/ai-manager-calc";
import { cleanWatch, itemName, type Watch } from "@/lib/ai-manager-biz-calc";
// Types only: src/lib/ai-manager.ts calls this file, so nothing of it is loaded from here (its functions come in as "hands").
import type { loadAll, MgrDept, MgrPerson, MgrTask } from "@/lib/ai-manager";
import { booksByDay, briefText, byUrgency, cleanLimits, goalLine, goalName, goalPace, isQuiet, leadCheck, measure, moneyCheck, productCheck, propose, sayProposal, sayTodo, sayWhy, soldLines, sourceName, taskOf, weekCheck,
  type Action, type Base, type Books, type GmRaw, type Goal, type Insight, type ItemLine, type Limits, type Pace } from "@/lib/gm-calc";
import { cleanState, planForAnswers, type PlanState } from "@/lib/gm-plan";

type All = Awaited<ReturnType<typeof loadAll>>;
/** What it may do through the AI Manager: give work, find a department's people, send a piece of work, write to the owner. */
export type Hands = {
  giveWork: (all: All, to: { person: MgrPerson; dept?: MgrDept }[], title: string, details: string, dueAt: string | null) => Promise<MgrTask[]>;
  deptPeople: (all: All, deptId: string, everyone?: boolean) => MgrPerson[];
  sendTask: (all: All, task: MgrTask) => Promise<boolean>;
  /** on leave, absent or on the weekly off that day */
  away?: (all: All, person: MgrPerson, day: string) => boolean;
  tell?: (title: string, text: string) => Promise<boolean>;
};
export type ProposalRow = { id: string; owner_id: string; ref: string; area: string; kind: string; lane: string; data: Record<string, unknown>; action: Action; weight: number;
  status: "pending" | "done" | "rejected" | "failed" | "expired"; result: Record<string, unknown>; base: Partial<Base>; outcome: { value?: number; day?: string }; created_at: string; decided_at: string | null };
type Settings = { limits: Limits; /** the plan (lib/gm-plan.ts): kept inside the limits column, beside them */ plan: PlanState; insight: Insight | null; asked: { n: number; id: string }[]; check_day: string | null; brief_day: string | null; checked_at: string | null };
export type GoalRow = Goal & { pace: Pace };

const enc = encodeURIComponent, HOUR = 3600_000, DAY = 86_400_000;
const list = <T,>(r: { data: T[] | null } | null | undefined): T[] => (r && Array.isArray(r.data) ? r.data : []);
const istNow = (at = Date.now()) => { const d = new Date(at + 5.5 * HOUR); return { day: d.toISOString().slice(0, 10), hour: d.getUTCHours() }; };
const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);
const ago = (ms: number) => enc(new Date(Date.now() - ms).toISOString());
const quiet = { Prefer: "return=minimal" };

/** The database hands out 1000 rows at a time. null = a read failed, or there is more than `max` pages: never the same as "nothing there". */
async function pages<T>(path: string, max = 12): Promise<T[] | null> {
  const out: T[] = [];
  for (let i = 0; i < max; i += 1) {
    const r = await rest<T[]>(`${path}&limit=1000&offset=${i * 1000}`).catch(() => null);
    if (!r?.ok || !Array.isArray(r.data)) return null;
    out.push(...r.data);
    if (r.data.length < 1000) return out;
  }
  return null;
}
/** An exact count, or null when it cannot be read. */
async function count(path: string): Promise<number | null> {
  const r = await rest(`${path}&select=id&limit=1`, { headers: { Prefer: "count=exact" } }).catch(() => null);
  return r?.ok ? r.count : null;
}

/* ---------------- its own row ---------------- */
/** null = migration 0128 has not run (or the database is away): the caller does nothing. */
async function settingsOf(ownerId: string): Promise<Settings | null> {
  const r = await rest<Partial<Settings>[]>(`gm_settings?owner_id=eq.${ownerId}&limit=1`).catch(() => null);
  if (!r?.ok) return null;
  const row = list(r)[0] ?? {}, insight = row.insight as Insight | null | undefined;
  return { limits: cleanLimits(row.limits), plan: cleanState((row.limits as { plan?: unknown } | undefined)?.plan), insight: insight && insight.day && insight.products && insight.leads && insight.money ? insight : null,
    asked: (Array.isArray(row.asked) ? row.asked : []).filter((x) => x && isId(x.id) && Number.isFinite(Number(x.n))), check_day: row.check_day ?? null, brief_day: row.brief_day ?? null, checked_at: row.checked_at ?? null };
}
const saveSettings = (ownerId: string, patch: Record<string, unknown>) =>
  rest("gm_settings?on_conflict=owner_id", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ owner_id: ownerId, ...patch, updated_at: new Date().toISOString() }) });
/** The plan lives in the same column (lib/gm-plan-server.ts): it is read again and kept, so saving a limit never wipes it. */
export async function saveLimits(ownerId: string, v: unknown): Promise<boolean> {
  const r = await rest<{ limits: { plan?: unknown } | null }[]>(`gm_settings?owner_id=eq.${ownerId}&select=limits&limit=1`).catch(() => null);
  if (!r?.ok) return false;
  const plan = list(r)[0]?.limits?.plan;
  return (await saveSettings(ownerId, { limits: { ...cleanLimits(v), ...(plan ? { plan } : {}) } })).ok;
}

/* ---------------- reading the records ---------------- */
type ItemRow = { id: string; name: string; brand: string; model: string; variant: string; qty: number; low_qty: number; serial: boolean; cost_paise: number; created_at: string };
/** The last two months of bills, CRM sales and leads, the stock, what customers owe, the ads and the website's visits. null when any of
 *  the records could not be read in full. */
export async function loadRaw(ownerId: string, day: string): Promise<GmRaw | null> {
  const own = `owner_id=eq.${ownerId}`, since = enc(`${addDays(day, -62)}T00:00:00+05:30`);
  const [bills, sales, leads, items, units, unpaid, ads, cards] = await Promise.all([
    pages<GmRaw["bills"][number]>(`ms_bills?${own}&kind=in.(sale,return)&status=neq.cancelled&created_at=gte.${since}&order=created_at.desc,id&select=id,kind,customer_name,customer_phone,lines,total_paise,profit_paise,created_at`),
    pages<GmRaw["sales"][number]>(`crm_sales?${own}&status=neq.refunded&sold_at=gte.${since}&order=sold_at.desc,id&select=id,items,amount_paise,sold_at,lead:leads(name,phone)`),
    pages<GmRaw["leads"][number]>(`leads?${own}&tags=not.cs.%7Bpersonal%7D&created_at=gte.${since}&order=created_at.desc,id&select=id,source,src,ad_title,status,created_at,tags`),
    pages<ItemRow>(`ms_items?${own}&active=is.true&kind=neq.service&order=name.asc,id&select=id,name,brand,model,variant,qty,low_qty,serial,cost_paise,created_at`),
    pages<{ item_id: string }>(`ms_units?${own}&status=eq.in_stock&order=id&select=item_id`),
    pages<GmRaw["unpaid"][number]>(`ms_bills?${own}&kind=eq.sale&status=eq.open&balance_paise=gt.0&order=created_at.desc,id&select=balance_paise,created_at`),
    rest<GmRaw["ads"]>(`ad_campaigns?user_id=eq.${ownerId}&order=created_at.desc&limit=40&select=name,status,effective_status,ended_at,end_time,spend_paise,results`).catch(() => null),
    rest<{ username: string }[]>(`cards?${own}&select=username&limit=20`).catch(() => null),
  ]);
  if (!bills || !sales || !leads || !items || !units || !unpaid) return null;
  const inHand = new Map<string, number>();
  for (const u of units) inHand.set(u.item_id, (inHand.get(u.item_id) ?? 0) + 1);
  // Website visits: the last 7 full days and the 7 before (counted in the database; left out when they cannot be read).
  const names = list(cards).map((c) => c.username).filter((u) => /^[\w.-]+$/.test(u ?? "")), at = (n: number) => enc(`${addDays(day, n)}T00:00:00+05:30`);
  const views = (from: string, to: string) => count(`card_events?username=in.(${names.map((u) => enc(`"${u}"`)).join(",")})&kind=eq.view&created_at=gte.${from}&created_at=lt.${to}`);
  const [va, vb] = names.length ? await Promise.all([views(at(-7), at(0)), views(at(-14), at(-7))]) : [null, null];
  return { bills, leads, sales, unpaid, ads: list(ads), visits: va !== null && vb !== null ? { a: va, b: vb } : null,
    items: items.map((i) => ({ id: i.id, name: itemName({ name: i.name, brand: i.brand, model: i.model, variant: i.variant }), left: i.serial ? inHand.get(i.id) ?? 0 : Number(i.qty) || 0, low: Number(i.low_qty) || 0, cost: (Number(i.cost_paise) || 0) / 100, created_at: i.created_at })) };
}

/* ---------------- the check ---------------- */
const upsertDays = (rows: unknown[]) => rest("gm_days?on_conflict=owner_id,day", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(rows) });
/** Reads the records, writes the daily record (the last 60 days are counted again, so a bill cancelled later is not left standing; how
 *  things stood is kept for today only), runs the checks, and keeps what it proposes. Leads are compared over full days (up to last
 *  night), because today has only begun. team = there is somebody to give work to. */
export async function gmCheck(ownerId: string, watch: Watch, lowKnown: string[], team: boolean): Promise<{ insight: Insight; fresh: ProposalRow[] } | null> {
  if (!(await settingsOf(ownerId))) return null;
  const { day } = istNow(), stamp = new Date().toISOString(), mine = `gm_proposals?owner_id=eq.${ownerId}`;
  const raw = await loadRaw(ownerId, day);
  if (!raw) return null;
  // On how many of the last 30 days each item stood at zero.
  const seen = list(await rest<{ state: { out?: string[] } | null }[]>(`gm_days?owner_id=eq.${ownerId}&day=gte.${addDays(day, -30)}&day=lt.${day}&select=state&limit=40`).catch(() => null));
  const outDays: Record<string, number> = {};
  for (const d of seen) for (const k of Array.isArray(d.state?.out) ? d.state.out : []) outDays[k] = (outDays[k] ?? 0) + 1;
  const books = booksByDay(raw, addDays(day, -60), day);
  const insight: Insight = { day, products: productCheck(raw, day, outDays), leads: leadCheck(raw, addDays(day, -1), Date.now()), money: moneyCheck(raw, books, day), week: weekCheck(raw, books, addDays(day, -1)) };

  const sold = new Set(soldLines(raw).map((s) => s.key)), google = list(await rest<{ rating: number | null; review_count: number | null }[]>(`google_accounts?user_id=eq.${ownerId}&select=rating,review_count&limit=1`).catch(() => null))[0];
  // The day's health score is written by gm-learn-server; this check writes the whole state again, so it carries the score over.
  const kept = Number(list(await rest<{ state: { health?: number } | null }[]>(`gm_days?owner_id=eq.${ownerId}&day=eq.${day}&select=state&limit=1`).catch(() => null))[0]?.state?.health);
  const state = { ...(Number.isFinite(kept) ? { health: kept } : {}), owed: insight.money.owed, old_owed: insight.money.oldOwed, out: raw.items.filter((i) => i.left <= 0 && sold.has(`i:${i.id}`)).map((i) => `i:${i.id}`).slice(0, 200),
    low: raw.items.filter((i) => i.low > 0 && i.left <= i.low).length, stock_value: Math.round(raw.items.reduce((s, i) => s + Math.max(0, i.left) * i.cost, 0)),
    ads_live: raw.ads.filter((a) => String(a.effective_status || a.status).toUpperCase() === "ACTIVE" && !a.ended_at).length, ads_spend: Math.round(raw.ads.reduce((s, a) => s + (Number(a.spend_paise) || 0), 0) / 100), ads_results: raw.ads.reduce((s, a) => s + (Number(a.results) || 0), 0),
    visits_7d: raw.visits?.a ?? null, rating: google?.rating ?? null, reviews: google?.review_count ?? null };
  const past = Object.entries(books).filter(([d]) => d !== day).map(([d, b]) => ({ owner_id: ownerId, day: d, books: b, updated_at: stamp }));
  if (past.length) await upsertDays(past);
  await upsertDays([{ owner_id: ownerId, day, books: books[day], state, updated_at: stamp }]);

  // What it proposes: only what is not there yet, five new ones a day at most, and none while ten still wait for an answer.
  // An item under its own low mark is the "stock" switch's to give (once a month, a few a day): it is not brought here as well.
  const covered = team && watch.stock ? raw.items.filter((i) => i.low > 0 && i.left <= i.low).map((i) => `i:${i.id}`) : [];
  const want = propose(insight, watch, [...lowKnown, ...covered], team);
  let fresh: ProposalRow[] = [];
  if (want.length) {
    const [had, waiting] = await Promise.all([rest<{ ref: string }[]>(`${mine}&created_at=gte.${ago(75 * DAY)}&select=ref&limit=3000`).catch(() => null), count(`${mine}&status=eq.pending`)]);
    const known = new Set(list(had).map((x) => x.ref));
    const rows = had?.ok && waiting !== null && waiting < 10 ? want.map((p) => ({ ...p, ref: p.ref.slice(0, 200) })).filter((p) => !known.has(p.ref)).slice(0, 5)
      .map((p) => ({ owner_id: ownerId, ref: p.ref, area: p.area, kind: p.kind, lane: p.lane, data: p.data, action: p.action, weight: Math.round(p.weight), base: p.base ?? {} })) : [];
    if (rows.length) fresh = list(await rest<ProposalRow[]>("gm_proposals?on_conflict=owner_id,ref", { method: "POST", headers: { Prefer: "return=representation,resolution=ignore-duplicates" }, body: JSON.stringify(rows) }).catch(() => null));
  }
  // Two weeks without an answer: it is taken away (the next month may bring it again). A yes that broke off half way is closed as failed.
  await rest(`${mine}&status=eq.pending&created_at=lt.${ago(14 * DAY)}`, { method: "PATCH", headers: quiet, body: JSON.stringify({ status: "expired" }) }).catch(() => null);
  await rest(`${mine}&status=eq.pending&decided_at=lt.${ago(10 * 60_000)}`, { method: "PATCH", headers: quiet, body: JSON.stringify({ status: "failed" }) }).catch(() => null);
  // What its earlier steps changed: the same count, taken again.
  const done = list(await rest<Pick<ProposalRow, "id" | "base" | "outcome">[]>(`${mine}&status=eq.done&decided_at=gte.${ago(60 * DAY)}&select=id,base,outcome&limit=200`).catch(() => null));
  for (const p of done.filter((x) => typeof x.outcome?.value !== "number")) { const m = measure(p.base, insight); if (m) await rest(`gm_proposals?id=eq.${p.id}&owner_id=eq.${ownerId}`, { method: "PATCH", headers: quiet, body: JSON.stringify({ outcome: m }) }).catch(() => null); }
  // The per-item counts are only for the measuring above: they are not kept.
  await saveSettings(ownerId, { insight: { ...insight, products: { ...insight.products, units: {} } }, checked_at: stamp });
  // The plan's month and quarter roll over by themselves (lib/gm-plan-server.ts); nothing is written to anybody.
  await import("@/lib/gm-plan-server").then((m) => m.planSync(ownerId, day)).catch(() => null);
  return { insight, fresh };
}

/* ---------------- goals ---------------- */
async function goalsOf(ownerId: string, day: string): Promise<GoalRow[]> {
  const gs = list(await rest<Goal[]>(`gm_goals?owner_id=eq.${ownerId}&order=to_day.asc,created_at.asc&limit=30`).catch(() => null)).map((g) => ({ ...g, target: Number(g.target) || 0 }));
  if (!gs.some((g) => g.kind !== "other")) return gs.map((g) => ({ ...g, pace: goalPace(g, {}, day) }));
  const from = gs.reduce((m, g) => (g.from_day < m ? g.from_day : m), day);
  const days = list(await rest<{ day: string; books: Books }[]>(`gm_days?owner_id=eq.${ownerId}&day=gte.${from}&select=day,books&order=day.asc&limit=500`).catch(() => null));
  const books = Object.fromEntries(days.map((d) => [d.day, d.books]));
  return gs.map((g) => ({ ...g, pace: goalPace(g, books, day) }));
}

/* ---------------- the screen ---------------- */
const tidy = (p: ProposalRow): ProposalRow => ({ ...p, weight: Number(p.weight) || 0, data: p.data ?? {}, result: p.result ?? {}, base: p.base ?? {}, outcome: p.outcome ?? {} });
export async function gmState(ownerId: string) {
  const s = await settingsOf(ownerId);
  if (!s) return { missing: true as const };
  const { day } = istNow();
  const [goals, props] = await Promise.all([goalsOf(ownerId, day), rest<ProposalRow[]>(`gm_proposals?owner_id=eq.${ownerId}&order=created_at.desc&limit=60`).catch(() => null)]);
  return { missing: false as const, day, limits: s.limits, insight: s.insight, checked_at: s.checked_at, goals, proposals: list(props).map(tidy).sort(byUrgency) };
}
export type GmState = Awaited<ReturnType<typeof gmState>>;

/** For the AI that answers the owner's questions ("what sells the most, and why?"): the daily check, in words. {} before the first check. */
export async function gmFacts(ownerId: string): Promise<Record<string, unknown>> {
  const s = await settingsOf(ownerId);
  if (!s) return {};
  const { day } = istNow(), plan = planForAnswers(s.plan, day);
  if (!s.insight) return plan;
  const P = s.insight.products, L = s.insight.leads;
  const line = (x: ItemLine) => ({ name: x.name, sold_30d: x.units, sold_30d_before: x.was, rupees_30d: x.rupees, rupees_30d_before: x.wasRupees, ...(x.left !== null ? { left_in_stock: x.left } : {}),
    ...(x.why.length ? { why: x.why.map((w) => sayWhy(w, false)) } : {}), ...(x.todo.length ? { what_to_do: x.todo.map((w) => sayTodo(w, false)) } : {}) });
  const goals = (await goalsOf(ownerId, day)).filter((g) => g.kind !== "other" && !g.pace.over && !g.pace.early).slice(0, 5)
    .map((g) => ({ goal: g.title || goalName(g.kind, false), from: g.from_day, by: g.to_day, target: g.target, done: g.pace.done, behind: g.pace.behind, days_left: g.pace.daysLeft, needed_a_day: g.pace.perDay }));
  return {
    what_sells: { checked_on: s.insight.day, sale_30d: P.total, sale_30d_before: P.wasTotal, sells_most: P.top.map(line), sells_less_than_before: P.falling.map(line), about_to_run_out: P.runout.map(line), picking_up: P.rising.map(line),
      not_sold_in_60_days: { items: P.deadCount, worth: P.deadValue, names: P.dead.map((d) => d.name) }, bought_together: P.pairs.map((x) => `${x.a} + ${x.b} (${x.n} bills)`) },
    leads_by_source: { last_7_days: L.a, the_7_before: L.b, why_fewer: L.why.map((w) => sayWhy(w, false)), what_to_do: (L.todo ?? []).map((w) => sayTodo(w, false)), not_spoken_to: L.untouched,
      sources: L.sources.map((x) => ({ from: sourceName(x.key, false), last_7_days: x.a, the_7_before: x.b, last_30_days: x.m, became_customers: x.won, out_of: x.all })) },
    ...(goals.length ? { goals } : {}),
    ...plan,
  };
}

/* ---------------- a yes or a no ---------------- */
const hasTeam = (all: All) => all.settings.enabled && all.people.some((p) => p.active && !p.jobs_only);
/** The least loaded person of the first of these kinds of department that has somebody: first those at work today; anyone = else one who
 *  is away today too (the owner said yes, so it is given as the owner would give it). */
function pick(all: All, kinds: string[], hands: Hands, day: string, anyone: boolean): { person: MgrPerson; dept: MgrDept } | null {
  const load = (id: string) => all.tasks.filter((t) => t.person_id === id && t.status === "open").length;
  for (const here of anyone ? [true, false] : [true]) for (const kind of kinds) for (const dept of all.depts.filter((d) => d.kind === kind)) {
    const who = hands.deptPeople(all, dept.id).filter((p) => !p.jobs_only && (!here || !hands.away?.(all, p, day))).sort((a, b) => load(a.id) - load(b.id))[0];
    if (who) return { person: who, dept };
  }
  return null;
}
/** The owner's yes: the work goes to the right person (told on WhatsApp at once), or into the owner's own work when there is nobody, or
 *  the switch is turned on. A no is kept, so the same thing is not brought again this month. One answer only: a second tap does nothing.
 *  auto = without asking (the owner allowed that): only when somebody is at work today to take it; else it waits for the owner. */
export async function gmDecide(all: All, p: ProposalRow, approve: boolean, hands: Hands, auto = false): Promise<ProposalRow | null> {
  const ownerId = all.settings.owner_id, stamp = new Date().toISOString(), mine = `gm_proposals?id=eq.${p.id}&owner_id=eq.${ownerId}`;
  const act = p.action, work = taskOf(p);
  const to = approve && act?.type === "task" && hasTeam(all) ? pick(all, Array.isArray(act.to) ? act.to : [], hands, istNow().day, !auto) : null;
  if (auto && !to) return null;
  const took = list(await rest<ProposalRow[]>(`${mine}&status=eq.pending&decided_at=is.null`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ decided_at: stamp }) }).catch(() => null));
  if (!took.length) return null;
  const close = async (status: ProposalRow["status"], result: Record<string, unknown>) => {
    await rest(mine, { method: "PATCH", headers: quiet, body: JSON.stringify({ status, result }) });
    return { ...tidy(took[0]), status, result };
  };
  if (!approve) return close("rejected", {});
  let result: Record<string, unknown> | null = null;
  try {
    if (act?.type === "watch" && (act.key === "leads" || act.key === "payments")) {
      const r = await rest("mgr_settings?on_conflict=owner_id", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ owner_id: ownerId, watch: { ...cleanWatch(all.settings.watch), [act.key]: true, set: true }, updated_at: stamp }) });
      if (r.ok) result = { watch: act.key };
    } else {
      if (to && act?.type === "task") {
        const hours = Math.min(168, Math.max(1, Number(act.hours) || 24));
        const made = await hands.giveWork(all, [to], work.title, work.details, new Date(Date.now() + hours * HOUR).toISOString());
        for (const t of made) await hands.sendTask(all, t).catch(() => false);
        if (made.length) result = { who: to.person.name, dept: to.dept.name };
      }
      // Nobody to give it to (or it was the owner's from the start): it goes into the owner's own work.
      if (!result && (await rest("mgr_self", { method: "POST", headers: quiet, body: JSON.stringify({ owner_id: ownerId, title: work.title.slice(0, 200), due_at: null, repeat: "" }) })).ok) result = { self: true };
    }
  } catch { result = null; }
  return close(result ? "done" : "failed", { ...(result ?? {}), ...(auto ? { auto: true } : {}) });
}
/** What was done, as one line for the owner (Hindi; translated as it goes out). */
export function resultLine(p: ProposalRow): string {
  const title = sayProposal(p, true).title, r = p.result ?? {};
  if (p.status === "rejected") return `👍 ठीक है, ये नहीं करूँगा: ${title}`;
  if (p.status !== "done") return `⚠️ ये नहीं हो पाया: ${title}`;
  if (r.watch) return `✅ आगे से ${r.watch === "leads" ? "नई lead" : "वसूली"} का काम अपने आप टीम को दूँगा।`;
  return r.who ? `✅ ${String(r.who)} को काम दे दिया: ${taskOf(p).title}` : `✅ आपके अपने काम में जोड़ दिया: ${taskOf(p).title}`;
}
const pendingById = async (ownerId: string, ids: string[]) => (ids.length ? list(await rest<ProposalRow[]>(`gm_proposals?owner_id=eq.${ownerId}&status=eq.pending&decided_at=is.null&id=in.(${ids.join(",")})&limit=20`).catch(() => null)).map(tidy) : []);
/** The numbered advice of the last WhatsApp message that still waits (for the AI that reads the owner's reply). */
export async function gmWaiting(ownerId: string): Promise<{ n: number; title: string }[]> {
  const s = await settingsOf(ownerId);
  if (!s?.asked.length) return [];
  const rows = await pendingById(ownerId, s.asked.map((x) => x.id));
  return s.asked.flatMap((a) => { const p = rows.find((x) => x.id === a.id); return p ? [{ n: Number(a.n), title: sayProposal(p, true).title }] : []; });
}
/** The owner answered a numbered piece of advice on WhatsApp. "" when that number waits for nothing. */
export async function gmAnswer(all: All, n: number, approve: boolean, hands: Hands): Promise<string> {
  const ownerId = all.settings.owner_id, s = await settingsOf(ownerId), id = s?.asked.find((x) => Number(x.n) === Math.round(Number(n)))?.id;
  const p = id ? (await pendingById(ownerId, [id]))[0] : null, done = p ? await gmDecide(all, p, approve, hands) : null;
  return done ? resultLine(done) : "";
}
/** By its id, from the screen. */
export async function gmDecideById(all: All, id: string, approve: boolean, hands: Hands): Promise<ProposalRow | null> {
  const p = isId(id) ? (await pendingById(all.settings.owner_id, [id]))[0] : null;
  return p ? gmDecide(all, p, approve, hands) : null;
}

/* ---------------- once a day, by itself ---------------- */
const lowGiven = (all: All) => all.tasks.filter((t) => typeof t.ref === "string" && t.ref.startsWith("low:")).map((t) => `i:${String(t.ref).split(":")[1]}`);
/** From the screen: check now (nothing is written to the owner; they are looking at it). */
export const gmCheckNow = (all: All) => gmCheck(all.settings.owner_id, cleanWatch(all.settings.watch), cleanWatch(all.settings.watch).stock ? lowGiven(all) : [], hasTeam(all));
// A check that failed is tried again an hour later, not every 15 minutes; and only a few accounts are checked in one run.
const TRIED = new Map<string, number>(), STARTED: number[] = [];
/** Every 15 minutes from the AI Manager's run; the work is done once a day, from the morning hour and outside the owner's quiet hours:
 *  the check, work for the team without asking (only when the owner allowed that), and one message to the owner with the new advice
 *  and how the goals stand. Returns how many new proposals were made. */
export async function gmRun(all: All, hands: Hands): Promise<number> {
  const ownerId = all.settings.owner_id, { day, hour } = istNow(), now = Date.now();
  if (!all.settings.enabled || hour < all.settings.morning_hour || hour >= 21) return 0;
  if (now - (TRIED.get(ownerId) ?? 0) < HOUR) return 0;
  const s = await settingsOf(ownerId);
  if (!s || s.check_day === day) { TRIED.set(ownerId, now); return 0; }
  if (s.limits.brief && isQuiet(s.limits, hour)) return 0;
  while (STARTED.length && now - STARTED[0] > 10 * 60_000) STARTED.shift();
  if (STARTED.length >= 6) return 0;
  STARTED.push(now); TRIED.set(ownerId, now);
  const got = await gmCheckNow(all);
  if (!got) return 0;
  await saveSettings(ownerId, { check_day: day });
  let fresh = got.fresh.map(tidy).sort(byUrgency);
  if (s.limits.auto_team) for (const p of fresh.filter((x) => x.lane === "team" && x.action?.type === "task")) { const d = await gmDecide(all, p, true, hands, true); if (d) fresh = fresh.map((x) => (x.id === d.id ? d : x)); }
  const ask = fresh.filter((p) => p.status === "pending").slice(0, 3).map((p, i) => ({ n: i + 1, p })), did = fresh.filter((p) => p.status === "done");
  // The goals: with the advice, and on Monday by themselves.
  const goals = (await goalsOf(ownerId, day)).filter((g) => g.kind !== "other" && !g.pace.over && !g.pace.early).slice(0, 3);
  const lines = goals.length && (ask.length || did.length || new Date(`${day}T00:00:00Z`).getUTCDay() === 1) ? goals.map((g) => goalLine(g, g.pace)) : [];
  // The plan: Monday's work of the week, and on the first of a plan month how the last one ended (lib/gm-plan-server.ts).
  const planLines = s.limits.brief ? await import("@/lib/gm-plan-server").then((m) => m.planBrief(ownerId, day)).catch(() => [] as string[]) : [];
  if ((ask.length || did.length || lines.length || planLines.length) && s.limits.brief && hands.tell && s.brief_day !== day) {
    const more = Math.max(0, ((await count(`gm_proposals?owner_id=eq.${ownerId}&status=eq.pending`)) ?? ask.length) - ask.length);
    const text = [ask.length ? briefText(ask, more) : "🧠 *AI Manager*", did.length ? `🤖 ये काम मैंने टीम को दे दिए:\n${did.map((p) => `• ${resultLine(p).replace(/^✅ /, "")}`).join("\n")}` : "", lines.join("\n"), planLines.join("\n\n")].filter(Boolean).join("\n\n");
    await hands.tell("🧠 AI Manager की सलाह", text).catch(() => false);
    await saveSettings(ownerId, { brief_day: day, ...(ask.length ? { asked: ask.map(({ n, p }) => ({ n, id: p.id })) } : {}) });
  }
  return fresh.length;
}
/** For the night report: how the goals stand, and how much advice waits for an answer. Only when the owner has its advice on WhatsApp. */
export async function gmReportLines(ownerId: string): Promise<string[]> {
  if (!(await settingsOf(ownerId))?.limits.brief) return [];      // advice on WhatsApp is off: it stays on the screen
  const { day } = istNow();
  const [goals, waiting] = await Promise.all([goalsOf(ownerId, day), count(`gm_proposals?owner_id=eq.${ownerId}&status=eq.pending`)]);
  const live = goals.filter((g) => g.kind !== "other" && !g.pace.over && !g.pace.early).slice(0, 3);
  return [...(live.length ? ["\n*🎯 लक्ष्य*", ...live.map((g) => goalLine(g, g.pace).replace(/^🎯 /, "• "))] : []), ...(waiting ? [`\n🧠 मेरी ${waiting} सलाह आपकी हाँ या ना के इंतज़ार में हैं (AI Manager की screen पर)।`] : [])];
}
