// Staff leaderboard (29 Dec 2026): per person, per day / week / month — calls made, connected, minutes on the phone, leads converted,
// bills made and their money. Read from what exists already: crm_calls (every call of the CRM and the Android app, agent_id = who),
// leads (status converted/won, assigned_to = whose), ms_bills (created_by = who made the bill; Bills & accounts). Nothing new is written.
// aggregateBoard is pure (tested in staff-board.test.mjs); staffBoard fetches and names the people (crm_agents, lib/crm-server.ts).
import { restAsService } from "@/lib/poster-server";
import type { Scope } from "@/lib/crm-server";

export type By = "day" | "week" | "month";
export type CallIn = { agent_id: string | null; outcome: string; seconds: number; started_at: string; status?: string };
export type LeadIn = { assigned_to: string | null; status: string; updated_at: string; value_paise?: number | null };
export type BillIn = { created_by: string | null; total_paise: number; created_at: string; status?: string; kind?: string };
export type Cell = { who: string; period: string; calls: number; connected: number; seconds: number; converted: number; bills: number; billed_paise: number };
export type Board = { by: By; periods: string[]; people: { id: string; name: string }[]; cells: Cell[]; totals: Record<string, Omit<Cell, "who" | "period">> };

const IST = 330;
/** The day in India, "YYYY-MM-DD". */
export const istDay = (iso: string) => new Date(Date.parse(iso) + IST * 60_000).toISOString().slice(0, 10);
/** The period a moment falls in: the day; the Monday of its week; "YYYY-MM". */
export function periodOf(iso: string, by: By): string {
  const d = new Date(Date.parse(iso) + IST * 60_000);
  if (by === "day") return d.toISOString().slice(0, 10);
  if (by === "month") return d.toISOString().slice(0, 7);
  const dow = (d.getUTCDay() + 6) % 7;   // Monday = 0
  d.setUTCDate(d.getUTCDate() - dow);
  return d.toISOString().slice(0, 10);
}
/** Someone with no id (the owner's own tap-to-call, a bill made by the owner) is the owner. */
const whoOf = (id: string | null | undefined, ownerId: string) => (id && /^[0-9a-f-]{36}$/i.test(id) ? id : ownerId);
const empty = (who: string, period: string): Cell => ({ who, period, calls: 0, connected: 0, seconds: 0, converted: 0, bills: 0, billed_paise: 0 });

export function aggregateBoard(ownerId: string, by: By, rows: { calls: CallIn[]; leads: LeadIn[]; bills: BillIn[] }): Omit<Board, "people"> {
  const m = new Map<string, Cell>();
  const at = (who: string, period: string) => { const k = `${who}|${period}`; let c = m.get(k); if (!c) { c = empty(who, period); m.set(k, c); } return c; };
  for (const c of rows.calls) {
    if (c.status && c.status !== "done") continue;
    const cell = at(whoOf(c.agent_id, ownerId), periodOf(c.started_at, by));
    cell.calls += 1;
    if (c.outcome === "connected") { cell.connected += 1; cell.seconds += Math.max(0, Number(c.seconds) || 0); }
  }
  for (const l of rows.leads) if (l.status === "converted" || l.status === "won") at(whoOf(l.assigned_to, ownerId), periodOf(l.updated_at, by)).converted += 1;
  for (const b of rows.bills) {
    if (b.status === "cancelled" || (b.kind && b.kind !== "sale")) continue;
    const cell = at(whoOf(b.created_by, ownerId), periodOf(b.created_at, by));
    cell.bills += 1; cell.billed_paise += Math.max(0, Number(b.total_paise) || 0);
  }
  const cells = [...m.values()].sort((a, b) => (a.period < b.period ? 1 : a.period > b.period ? -1 : b.billed_paise - a.billed_paise || b.connected - a.connected || b.calls - a.calls));
  const periods = [...new Set(cells.map((c) => c.period))].sort().reverse();
  const totals: Board["totals"] = {};
  for (const c of cells) {
    const t = totals[c.who] ?? (totals[c.who] = { calls: 0, connected: 0, seconds: 0, converted: 0, bills: 0, billed_paise: 0 });
    t.calls += c.calls; t.connected += c.connected; t.seconds += c.seconds; t.converted += c.converted; t.bills += c.bills; t.billed_paise += c.billed_paise;
  }
  return { by, periods, cells, totals };
}

const list = <T,>(r: { data: T[] | null }): T[] => (Array.isArray(r.data) ? r.data : []);
const enc = encodeURIComponent;
/** The board of the last `days` days. An agent sees only their own column. A table that is not there (a shop without bills) counts as empty. */
export async function staffBoard(scope: Scope, by: By, days: number): Promise<Board> {
  const since = enc(new Date(Date.now() - days * 86400000).toISOString());
  const own = scope.role === "agent";
  const [calls, leads, bills, team, owner] = await Promise.all([
    restAsService<CallIn[]>(`crm_calls?owner_id=eq.${scope.ownerId}${own ? `&agent_id=eq.${scope.userId}` : ""}&status=eq.done&started_at=gte.${since}&select=agent_id,outcome,seconds,started_at&limit=10000`).catch(() => ({ data: null })),
    restAsService<LeadIn[]>(`leads?owner_id=eq.${scope.ownerId}${own ? `&assigned_to=eq.${scope.userId}` : ""}&status=in.(converted,won)&updated_at=gte.${since}&select=assigned_to,status,updated_at&limit=10000`).catch(() => ({ data: null })),
    restAsService<BillIn[]>(`ms_bills?owner_id=eq.${scope.ownerId}${own ? `&created_by=eq.${scope.userId}` : ""}&kind=eq.sale&status=neq.cancelled&created_at=gte.${since}&select=created_by,total_paise,created_at,status,kind&limit=10000`).catch(() => ({ data: null })),
    restAsService<{ agent_user_id: string | null; name: string }[]>(`crm_agents?owner_id=eq.${scope.ownerId}&select=agent_user_id,name`).catch(() => ({ data: null })),
    restAsService<{ full_name: string | null; business: string | null }[]>(`profiles?id=eq.${scope.ownerId}&select=full_name,business&limit=1`).catch(() => ({ data: null })),
  ]);
  const board = aggregateBoard(scope.ownerId, by, { calls: list(calls), leads: list(leads), bills: list(bills) });
  const names = new Map<string, string>();
  for (const a of list(team)) if (a.agent_user_id) names.set(a.agent_user_id, a.name);
  const o = list(owner)[0];
  names.set(scope.ownerId, o?.business || o?.full_name || "Owner");
  const ids = [...new Set([...Object.keys(board.totals), ...(own ? [scope.userId] : [scope.ownerId, ...names.keys()])])];
  const people = ids.map((id) => ({ id, name: names.get(id) ?? "Staff" })).filter((p) => !own || p.id === scope.userId);
  return { ...board, people };
}
