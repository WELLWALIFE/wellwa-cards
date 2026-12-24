import "server-only";
// The dates behind lib/plan-status.ts, read with the service key: one account (the app's strip and the plan page) or all (the daily job).
import { restAsService } from "@/lib/poster-server";
import { LIVE_STATES } from "@/lib/autopay";
import { PLAN_ROW_COLS, planStatus, type PlanRow, type PlanStatus } from "@/lib/plan-status";

export type Account = PlanRow & { id: string; full_name?: string | null; business?: string | null };
const PAGE = 1000;
/** Every row, a page at a time. A failed page throws: half a list must not look like the whole one. */
async function all<T>(path: string): Promise<T[]> {
  const out: T[] = [];
  for (let at = 0; ; at += PAGE) {
    const r = await restAsService<T[]>(`${path}&limit=${PAGE}&offset=${at}`);
    if (!r.ok || !Array.isArray(r.data)) throw new Error(`read failed (${r.status})`);
    out.push(...r.data);
    if (r.data.length < PAGE) return out;
  }
}

export async function accountStatus(uid: string, now = Date.now()): Promise<PlanStatus | null> {
  const [p, pay, auto] = await Promise.all([
    restAsService<Account[]>(`profiles?id=eq.${uid}&select=${PLAN_ROW_COLS}`),
    restAsService<{ created_at: string }[]>(`subscriptions?owner_id=eq.${uid}&status=eq.active&plan=in.(pro,team)&select=created_at&order=created_at.desc&limit=1`),
    restAsService<{ id: string }[]>(`saas_autopay?owner_id=eq.${uid}&status=in.(${LIVE_STATES.join(",")})&select=id&limit=1`),
  ]);
  const row = p.data?.[0];
  return p.ok && row ? planStatus(row, now, { lastPaid: pay.data?.[0]?.created_at, autopay: !!auto.data?.length }) : null;
}

export async function everyStatus(now = Date.now()): Promise<{ account: Account; status: PlanStatus }[]> {
  const svc = ["wa_ai", "crm", "posters", "google"].map((k) => `svc_${k}_until.not.is.null`).join(",");
  const [rows, pays, autos] = await Promise.all([
    all<Account>(`profiles?or=(plan.in.(pro,team),saas_expires_at.not.is.null,package_until.not.is.null,${svc})&select=${PLAN_ROW_COLS}&order=id`),
    all<{ owner_id: string; created_at: string }>(`subscriptions?status=eq.active&plan=in.(pro,team)&select=owner_id,created_at&order=created_at.asc,id`),
    all<{ owner_id: string }>(`saas_autopay?status=in.(${LIVE_STATES.join(",")})&select=owner_id&order=id`),
  ]);
  const last = new Map(pays.map((x) => [x.owner_id, x.created_at]));   // oldest first, so the newest stays
  const auto = new Set(autos.map((x) => x.owner_id));
  return rows.map((account) => ({ account, status: planStatus(account, now, { lastPaid: last.get(account.id), autopay: auto.has(account.id) }) }));
}
