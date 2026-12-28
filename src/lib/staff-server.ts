import "server-only";
// Staff logins, server side (lib/staff.ts has the ticks). A staff login is its own auth account whose app_metadata names the business
// (staff_owner) — only the service role can write that, so it is what is trusted; the team row says what is ticked and whether it is on.
import crypto from "node:crypto";
import { serviceHeaders, SUPA_URL } from "@/lib/admin-guard";
import { restAsService } from "@/lib/poster-server";
import { cleanTasks, newPassword, routeFor, staffEmail, type StaffTask } from "@/lib/staff";

const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const list = <T,>(r: { data: T[] | null }) => (Array.isArray(r.data) ? r.data : []);
export type StaffMe = { rowId: string; ownerId: string; userId: string; name: string; designation: string; phone: string; tasks: StaffTask[]; mustChange: boolean };
export type StaffRow = { id: string; owner_id: string; agent_user_id: string | null; name: string; phone: string; role: "agent" | "manager"; designation: string; email: string; tasks: string[] | null; active: boolean; must_change: boolean; last_login: string | null; created_at: string };
export const STAFF_COLS = "id,owner_id,agent_user_id,name,phone,role,designation,email,tasks,active,must_change,last_login,created_at";

/* The team row is read at most every 15 seconds per login, so a tick taken away or a login switched off works at once in practice. */
const memo = new Map<string, { at: number; v: StaffMe | null }>();
export function forgetStaff(userId: string | null | undefined) { if (userId) memo.delete(userId); }
export async function staffOf(userId: string, ownerId: string): Promise<StaffMe | null> {
  const hit = memo.get(userId);
  if (hit && Date.now() - hit.at < 15_000 && (!hit.v || hit.v.ownerId === ownerId)) return hit.v;
  const r = await restAsService<StaffRow[]>(`crm_agents?owner_id=eq.${ownerId}&agent_user_id=eq.${userId}&active=is.true&tasks=not.is.null&select=${STAFF_COLS}&limit=1`);
  if (!r.ok) return null;   // the database did not answer: closed, and asked again next time
  const x = list(r)[0];
  const v: StaffMe | null = x ? { rowId: x.id, ownerId, userId, name: x.name, designation: x.designation, phone: x.phone, tasks: cleanTasks(x.tasks), mustChange: x.must_change } : null;
  if (memo.size > 2000) memo.clear();
  memo.set(userId, { at: Date.now(), v });
  return v;
}

/* ---------------- working on the business's own screens (posters, website) ---------------- */
/* Those routes read and write as the account that owns the data. For a ticked staff login the server signs in as the business and keeps
 * that session here, in memory; it is never sent to the staff member's phone. */
type OwnerPass = { token: string; email: string; until: number };
const passes = new Map<string, Promise<OwnerPass | null>>();
async function makePass(ownerId: string): Promise<OwnerPass | null> {
  const u = await fetch(`${SUPA_URL}/auth/v1/admin/users/${ownerId}`, { headers: serviceHeaders(), cache: "no-store" });
  const email = u.ok ? String(((await u.json()) as { email?: string }).email ?? "") : "";
  if (!email) return null;
  const g = await fetch(`${SUPA_URL}/auth/v1/admin/generate_link`, { method: "POST", headers: serviceHeaders(), body: JSON.stringify({ type: "magiclink", email }), cache: "no-store" });
  const j = (await g.json().catch(() => ({}))) as { hashed_token?: string; properties?: { hashed_token?: string } };
  const hash = j.hashed_token ?? j.properties?.hashed_token;
  if (!g.ok || !hash) return null;
  const v = await fetch(`${SUPA_URL}/auth/v1/verify`, { method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" }, body: JSON.stringify({ type: "magiclink", token_hash: hash }), cache: "no-store" });
  const s = (await v.json().catch(() => ({}))) as { access_token?: string; expires_in?: number };
  return v.ok && s.access_token ? { token: s.access_token, email, until: Date.now() + ((s.expires_in ?? 3600) - 300) * 1000 } : null;
}
async function ownerPass(ownerId: string): Promise<OwnerPass | null> {
  const kept = await passes.get(ownerId)?.catch(() => null);
  if (kept && kept.until > Date.now()) return kept;
  const p = makePass(ownerId).catch(() => null);
  passes.set(ownerId, p);
  const v = await p;
  if (!v) passes.delete(ownerId);
  return v;
}

export type Caller = { id: string; token: string; email?: string; staff?: StaffMe };
/** Who a staff login is for this route: themselves inside the business, the business itself, or nobody (not ticked). */
export async function staffCaller(request: Request, who: { id: string; email?: string; staffOwner: string }, token: string): Promise<Caller | null> {
  const staff = await staffOf(who.id, who.staffOwner);
  if (!staff) return null;
  const as = routeFor(new URL(request.url).pathname, request.method, staff.tasks);
  if (!as) return null;
  if (as === "staff") return { id: who.id, token, email: who.email, staff };
  const pass = await ownerPass(staff.ownerId);
  return pass ? { id: staff.ownerId, token: pass.token, email: pass.email, staff } : null;
}

/* ---------------- the login account ---------------- */
export const makePassword = () => newPassword((n) => crypto.randomInt(n));
type AuthUser = { id: string; app_metadata?: { staff_owner?: string } };
export async function createLogin(ownerId: string, rowId: string, name: string, password: string): Promise<string | null> {
  const r = await fetch(`${SUPA_URL}/auth/v1/admin/users`, { method: "POST", headers: serviceHeaders(), cache: "no-store",
    body: JSON.stringify({ email: staffEmail(rowId), password, email_confirm: true, user_metadata: { full_name: name }, app_metadata: { staff_owner: ownerId, account_kind: "consumer" } }) });
  const u = (await r.json().catch(() => ({}))) as AuthUser;
  if (!r.ok || !u.id) { console.error("[staff] create login", r.status); return null; }
  await restAsService(`profiles?id=eq.${u.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ staff_of: ownerId }) });
  return u.id;
}
/** Is this really a login that was made here for this business? The team row alone is not proof (the owner can write to it), so nothing is
 *  ever changed on an account whose own record does not say so. */
async function isOurs(userId: string, ownerId: string): Promise<boolean> {
  const r = await fetch(`${SUPA_URL}/auth/v1/admin/users/${userId}`, { headers: serviceHeaders(), cache: "no-store" });
  return r.ok && ((await r.json()) as AuthUser).app_metadata?.staff_owner === ownerId;
}
async function putUser(userId: string, body: Record<string, unknown>): Promise<boolean> {
  return (await fetch(`${SUPA_URL}/auth/v1/admin/users/${userId}`, { method: "PUT", headers: serviceHeaders(), body: JSON.stringify(body), cache: "no-store" })).ok;
}
/** Takes the login off for good (its account stays, locked, so the work they did keeps their name). */
export async function lockLogin(userId: string, ownerId: string): Promise<boolean> {
  return (await isOurs(userId, ownerId)) && putUser(userId, { password: crypto.randomBytes(24).toString("base64url"), ban_duration: "876000h" });
}
/** Sets a password and signs every phone out. Returns the new session, for a person changing their own. */
export async function setLoginPassword(rowId: string, userId: string, ownerId: string, password: string, keep = false): Promise<{ ok: boolean; session?: Session }> {
  if (!(await isOurs(userId, ownerId)) || !(await putUser(userId, { password }))) return { ok: false };
  const s = await tryLogin(rowId, password);
  if (s) await fetch(`${SUPA_URL}/auth/v1/logout?scope=${keep ? "others" : "global"}`, { method: "POST", headers: { apikey: ANON, Authorization: `Bearer ${s.access_token}` }, cache: "no-store" }).catch(() => null);
  return { ok: true, session: keep && s ? s : undefined };
}
export type Session = { access_token: string; refresh_token: string };
/** The session, or null for a wrong password. `onBusy` is called when the login service gave no real answer (a limit, a fault). */
export async function tryLogin(rowId: string, password: string, onBusy?: () => void): Promise<Session | null> {
  const r = await fetch(`${SUPA_URL}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" }, body: JSON.stringify({ email: staffEmail(rowId), password }), cache: "no-store" }).catch(() => null);
  if (!r || r.status === 429 || r.status >= 500) { onBusy?.(); return null; }
  const j = (await r.json().catch(() => ({}))) as Partial<Session>;
  return r.ok && j.access_token && j.refresh_token ? { access_token: j.access_token, refresh_token: j.refresh_token } : null;
}
/** The mobile's staff rows in every business that has a login and is on. */
export async function rowsOfPhone(phone: string): Promise<StaffRow[]> {
  return list(await restAsService<StaffRow[]>(`crm_agents?phone=eq.${encodeURIComponent(phone)}&tasks=not.is.null&active=is.true&agent_user_id=not.is.null&select=${STAFF_COLS}&order=created_at.desc&limit=10`));
}
/** The password decides which business opens, so the same person may not have one password in two of them. */
export async function usedElsewhere(phone: string, password: string, exceptRow: string): Promise<boolean> {
  for (const r of await rowsOfPhone(phone)) if (r.id !== exceptRow && (await tryLogin(r.id, password))) return true;
  return false;
}
