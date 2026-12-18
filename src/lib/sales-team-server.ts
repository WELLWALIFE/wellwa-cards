import "server-only";
// Sales team, server side (owner, 18 Dec 2026). See src/lib/sales-team.ts for the idea and migration 0115 for the tables.
// Everything goes through the service role; every caller (the /api/admin/v2/team routes) has already checked who is asking
// and which team they may touch.
//
// The team's "sales CRM" (the choice): the member-app CRM of ONE Shubhora account —
//   a franchise  → franchises.owner_user_id when set, else the franchise's first active panel login (a panel login IS a Shubhora
//                  account, so the franchise opens /poster/crm with the same mobile and password and sees every lead);
//   Shubhora     → the Super Admin who adds the first member (his own account), kept in sales_teams.crm_owner_id.
// A member is a crm_agents row there — made only when the franchise presses Confirm on the account found on the member's mobile
// (sign-up has no OTP, so a number alone is never trusted). Nobody types a join code. No login is ever made here and no message
// is sent: the page shows the words for the franchise to send himself.
import { svc } from "@/lib/service";
import { GST_PCT } from "@/lib/billing";
import { findAuthUser, phoneEmail } from "@/lib/admin-v2";
import { newJoinCode } from "@/lib/crm-server";
import {
  cleanIncentives, crmRoleOf, funnelOf, incentiveFor, mobileOfLogin, newMemberCode, salesByMember, emptyFunnel, visitMarks,
  type Funnel, type Incentives, type SaleLine, type SalesRole,
} from "@/lib/sales-team";

export const SALES_MIGRATION = "0115";
export const SETUP_ERROR = `Run migration ${SALES_MIGRATION} in Supabase first (Sales team needs it).`;
export const TEAM_LIMIT = 50;
const list = <T,>(r: { data: T[] | null }) => (Array.isArray(r.data) ? r.data : []);
/** The answer of a call made before migration 0115 ran: the table or column is not there yet. */
export const missingSetup = (r: { ok: boolean; status: number; text: string }) =>
  !r.ok && (r.status === 404 || /sales_team|sales_attributions|seller_id|PGRST20[0-9]|42P01|42703|schema cache|does not exist/i.test(r.text));

export type TeamRow = { id: string; franchise_id: string | null; crm_owner_id: string | null; incentives: unknown };
export type MemberRow = {
  id: string; franchise_id: string | null; name: string; phone: string; role: SalesRole; code: string; user_id: string | null;
  crm_agent_id: string | null; active: boolean; created_at: string; linked_at: string | null; removed_at: string | null;
  /** An account seen on this mobile, waiting for the franchise's Confirm (never access by itself). */
  found_user_id: string | null;
};
const M_COLS = "id,franchise_id,name,phone,role,code,user_id,crm_agent_id,active,created_at,linked_at,removed_at,found_user_id";
const frEq = (franchiseId: string | null) => (franchiseId ? `franchise_id=eq.${franchiseId}` : "franchise_id=is.null");

/** The team row, or null (no member was ever added), or "setup" when the migration has not run. */
export async function teamOf(franchiseId: string | null): Promise<TeamRow | null | "setup"> {
  const r = await svc<TeamRow[]>(`sales_teams?${frEq(franchiseId)}&select=id,franchise_id,crm_owner_id,incentives&limit=1`);
  if (missingSetup(r)) return "setup";
  return list(r)[0] ?? null;
}

type Owner = { id: string; name: string };
async function profileName(id: string): Promise<Owner | null> {
  const p = list(await svc<{ id: string; full_name: string | null; username: string | null }[]>(`profiles?id=eq.${id}&select=id,full_name,username&limit=1`))[0];
  return p ? { id: p.id, name: p.full_name || (p.username ? `@${p.username}` : "Account") } : null;
}
/** Whose CRM a team works in (see the top of this file), WITHOUT writing anything. null = there is no account to use yet. */
export async function crmOwnerFor(franchiseId: string | null, team: TeamRow | null, actorId: string): Promise<Owner | null> {
  if (team?.crm_owner_id) { const p = await profileName(team.crm_owner_id); if (p) return p; }
  if (!franchiseId) return actorId ? profileName(actorId) : null;
  const fr = list(await svc<{ owner_user_id: string | null }[]>(`franchises?id=eq.${franchiseId}&select=owner_user_id&limit=1`))[0];
  if (fr?.owner_user_id) { const p = await profileName(fr.owner_user_id); if (p) return p; }
  const logins = list(await svc<{ id: string }[]>(`admin_users?franchise_id=eq.${franchiseId}&active=is.true&select=id&order=created_at.asc&limit=5`));
  for (const l of logins) { const p = await profileName(l.id); if (p) return p; }
  return null;
}
/** The team row with its CRM owner fixed (made on the first member). */
async function ensureTeam(franchiseId: string | null, actorId: string): Promise<{ team: TeamRow; owner: Owner } | { error: string; setup?: boolean }> {
  const cur = await teamOf(franchiseId);
  if (cur === "setup") return { error: SETUP_ERROR, setup: true };
  const owner = await crmOwnerFor(franchiseId, cur, actorId);
  if (!owner) return { error: franchiseId ? "This franchise has no panel login yet. Create its login first (Franchises → the franchise → Logins) — the team works in that account's CRM." : "Log in to the panel with your own account (not the emergency password) to start Shubhora's team — the team works in your account's CRM." };
  if (cur && cur.crm_owner_id === owner.id) return { team: cur, owner };
  if (cur) {
    await svc(`sales_teams?id=eq.${cur.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ crm_owner_id: owner.id, updated_at: new Date().toISOString() }) });
    return { team: { ...cur, crm_owner_id: owner.id }, owner };
  }
  const made = await svc<TeamRow[]>("sales_teams", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ franchise_id: franchiseId, crm_owner_id: owner.id }) });
  const first = list(made).length ? list(made)[0] : null;
  const row: TeamRow | null | "setup" = first ?? (await teamOf(franchiseId));   // two people adding at once: the second reads the first's row
  if (!row || row === "setup") return missingSetup(made) ? { error: SETUP_ERROR, setup: true } : { error: "Could not start the team. Please try again." };
  return { team: row, owner };
}

export async function membersOf(franchiseId: string | null, withRemoved = false): Promise<MemberRow[] | "setup"> {
  const r = await svc<MemberRow[]>(`sales_team_members?${frEq(franchiseId)}${withRemoved ? "" : "&removed_at=is.null"}&select=${M_COLS}&order=created_at.asc&limit=500`);
  if (missingSetup(r)) return "setup";
  return list(r);
}
export async function memberById(id: string): Promise<MemberRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return list(await svc<MemberRow[]>(`sales_team_members?id=eq.${id}&select=${M_COLS}&limit=1`))[0] ?? null;
}

/* ---------------- the member's place in the sales CRM ---------------- */
// One rule (owner's review, 18 Dec 2026): a mobile is never trusted by itself — sign-up has no OTP, so anyone could make an
// account on a waiting member's number. An account on the member's mobile is only NOTED on the member (found_user_id); the
// franchise sees whose account it is and presses Confirm. Only that makes the crm_agents row. Until then: no row, no access.
type Agent = { id: string; agent_user_id: string | null; active: boolean };
/** Makes (or finds) the confirmed member's crm_agents row under the team's CRM owner. A row that already exists keeps its own
 *  on / off state — only the explicit switch-on (patchMember) turns an agent back on. */
async function ensureAgent(ownerId: string, m: Pick<MemberRow, "name" | "phone" | "role" | "crm_agent_id" | "active">, userId: string): Promise<string | null> {
  const body = { name: m.name, phone: `+91${m.phone}`, role: crmRoleOf(m.role), agent_user_id: userId, joined_at: new Date().toISOString() };
  // The account may already be in this CRM's team (joined earlier with a code): that row is used, never a second one.
  const have = list(await svc<Agent[]>(`crm_agents?owner_id=eq.${ownerId}&agent_user_id=eq.${userId}&select=id,agent_user_id,active&limit=1`))[0];
  const id = have ? have.id : m.crm_agent_id;
  if (id) {
    const up = await svc<Agent[]>(`crm_agents?id=eq.${id}&owner_id=eq.${ownerId}&select=id,agent_user_id,active`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify(body) });
    if (list(up).length) return id;
  }
  const made = await svc<Agent[]>("crm_agents?select=id,agent_user_id,active", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ owner_id: ownerId, join_code: newJoinCode(), active: m.active, ...body }) });
  const row = list(made);
  return row.length ? row[0].id : null;
}
/** A member's open leads and tasks go back to "nobody" (removed / switched off): the owner or the next member picks them up. */
export async function unassignOpenWork(ownerId: string, userId: string): Promise<number> {
  const r = await svc<{ id: string }[]>(`leads?owner_id=eq.${ownerId}&assigned_to=eq.${userId}&status=not.in.(converted,won,lost)&select=id`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ assigned_to: null }) });
  await svc(`crm_tasks?owner_id=eq.${ownerId}&assigned_to=eq.${userId}&done_at=is.null`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ assigned_to: null }) });
  return list(r).length;
}

/** Called when an account signs up or opens the CRM: a team that added this MOBILE is shown "Account found" — nothing more.
 *  No access is given here. One small read for a mobile login, nothing for an e-mail login; silent before migration 0115. */
export async function notePendingAccount(userId: string, email: string | null | undefined): Promise<number> {
  try {
    const mobile = mobileOfLogin(email);
    if (!mobile) return 0;
    const r = await svc<{ id: string }[]>(`sales_team_members?phone=eq.${mobile}&user_id=is.null&found_user_id=is.null&removed_at=is.null&select=id`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ found_user_id: userId }) });
    return list(r).length;
  } catch { return 0; }
}

export type MemberResult = { ok: true; member: MemberRow; owner: Owner } | { ok: false; error: string; setup?: boolean; status?: number };

export async function addMember(franchiseId: string | null, actorId: string, input: { name: string; phone: string; role: SalesRole }): Promise<MemberResult> {
  const t = await ensureTeam(franchiseId, actorId);
  if ("error" in t) return { ok: false, error: t.error, setup: t.setup, status: t.setup ? 503 : 409 };
  const cur = await membersOf(franchiseId);
  if (cur === "setup") return { ok: false, error: SETUP_ERROR, setup: true, status: 503 };
  if (cur.some((m) => m.phone === input.phone)) return { ok: false, error: "That mobile is already in this team.", status: 409 };
  if (cur.length >= TEAM_LIMIT) return { ok: false, error: `Team limit reached (${TEAM_LIMIT}). Remove someone first.`, status: 409 };
  // Does this mobile already have a Shubhora account? It is only noted: the franchise confirms it (see the top of this part).
  const acct = await findAuthUser(phoneEmail(input.phone));
  if (acct && acct.id === t.owner.id) return { ok: false, error: "That mobile is the team's own CRM account — it already sees every lead.", status: 409 };
  for (let i = 0; i < 4; i += 1) {   // a code that is taken (unique) is simply drawn again
    const r = await svc<MemberRow[]>(`sales_team_members?select=${M_COLS}`, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ franchise_id: franchiseId, name: input.name, phone: input.phone, role: input.role, code: newMemberCode(), added_by: actorId || null, found_user_id: acct ? acct.id : null }) });
    const rows = list(r);
    if (rows.length) return { ok: true, member: rows[0], owner: t.owner };
    if (missingSetup(r)) return { ok: false, error: SETUP_ERROR, setup: true, status: 503 };
    if (!/code/.test(r.text)) return { ok: false, error: /once_idx|duplicate/.test(r.text) ? "That mobile is already in this team." : "Could not add. Please try again.", status: 502 };
  }
  return { ok: false, error: "Could not add. Please try again.", status: 502 };
}

/** Confirm (the franchise's own click): the account found on the member's mobile becomes the member — the CRM row is made now. */
export async function confirmMember(m: MemberRow, ownerId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (m.user_id) return { ok: true };
  if (!m.active) return { ok: false, error: "This member is switched off. Switch them on first." };
  if (!m.found_user_id) return { ok: false, error: "No account on that mobile yet." };
  if (m.found_user_id === ownerId) return { ok: false, error: "That mobile is the team's own CRM account." };
  const agentId = await ensureAgent(ownerId, m, m.found_user_id);
  if (!agentId) return { ok: false, error: "Could not add the member to the sales CRM. Please try again." };
  const r = await svc(`sales_team_members?id=eq.${m.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ user_id: m.found_user_id, crm_agent_id: agentId, linked_at: new Date().toISOString() }) });
  if (r.ok) return { ok: true };
  // The member row did not save: the CRM row made a moment ago is taken back, so nobody has access without a confirmed member.
  if (agentId !== m.crm_agent_id) await svc(`crm_agents?id=eq.${agentId}&owner_id=eq.${ownerId}`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
  return { ok: false, error: "Could not save. Please try again." };
}

const agentPath = (agentId: string, ownerId: string | null) => `crm_agents?id=eq.${agentId}${ownerId ? `&owner_id=eq.${ownerId}` : ""}`;

/** Role / name / on-off. Switching a member off takes them out of the CRM and frees their open leads. The CRM row is changed
 *  FIRST: if that fails nothing is marked, so the page never says "off" while the access is still there. */
export async function patchMember(m: MemberRow, ownerId: string | null, p: { role?: SalesRole; name?: string; active?: boolean }): Promise<{ ok: boolean; freed: number; error?: string }> {
  const patch: Record<string, unknown> = {}, agent: Record<string, unknown> = {};
  if (p.role && p.role !== m.role) { patch.role = p.role; agent.role = crmRoleOf(p.role); }
  if (typeof p.name === "string" && p.name && p.name !== m.name) { patch.name = p.name; agent.name = p.name; }
  if (typeof p.active === "boolean" && p.active !== m.active) { patch.active = p.active; agent.active = p.active; }
  if (!Object.keys(patch).length) return { ok: true, freed: 0 };
  if (m.crm_agent_id) {
    const a = await svc<{ id: string }[]>(`${agentPath(m.crm_agent_id, ownerId)}&select=id`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify(agent) });
    if (!a.ok || !list(a).length) return { ok: false, freed: 0, error: "Could not change the member in the sales CRM, so nothing was changed. Please try again." };
  }
  const r = await svc(`sales_team_members?id=eq.${m.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(patch) });
  if (!r.ok) return { ok: false, freed: 0, error: "The sales CRM was changed but the team list could not be saved. Press it again." };
  const freed = p.active === false && m.user_id && ownerId ? await unassignOpenWork(ownerId, m.user_id) : 0;
  return { ok: true, freed };
}

/** Remove: out of the CRM team FIRST (if that fails the member stays, with a clear error), then the member row is marked removed
 *  (kept for old sales and statements) and open leads go back to unassigned — round-robin in the CRM only shares NEW leads. */
export async function removeMember(m: MemberRow, ownerId: string | null): Promise<{ ok: boolean; freed: number; error?: string }> {
  if (m.crm_agent_id) {
    const d = await svc(agentPath(m.crm_agent_id, ownerId), { method: "DELETE", headers: { Prefer: "return=minimal" } });
    if (!d.ok) return { ok: false, freed: 0, error: "Could not take the member out of the sales CRM, so they were not removed. Please try again." };
  }
  const r = await svc(`sales_team_members?id=eq.${m.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ active: false, removed_at: new Date().toISOString(), crm_agent_id: null }) });
  if (!r.ok) return { ok: false, freed: 0, error: "They are out of the sales CRM, but the team list could not be saved. Press Remove again." };
  const freed = m.user_id && ownerId ? await unassignOpenWork(ownerId, m.user_id) : 0;
  return { ok: true, freed };
}

/** "Check again" on a waiting member: has that mobile made its account by now? Only notes it — Confirm is a separate click.
 *  A switched-off member is left alone. */
export async function recheckMember(m: MemberRow, ownerId: string): Promise<"linked" | "found" | "waiting" | "owner" | "off"> {
  if (m.user_id) return "linked";
  if (!m.active) return "off";
  const acct = await findAuthUser(phoneEmail(m.phone));
  if (!acct) return "waiting";
  if (acct.id === ownerId) return "owner";
  if (acct.id !== m.found_user_id) await svc(`sales_team_members?id=eq.${m.id}&user_id=is.null`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ found_user_id: acct.id }) });
  return "found";
}
/** The accounts found on waiting members' mobiles: whose they are and when they were made (what the franchise confirms). */
export async function foundAccounts(members: MemberRow[]): Promise<Map<string, { name: string; created_at: string }>> {
  const ids = [...new Set(members.flatMap((m) => (!m.user_id && m.found_user_id ? [m.found_user_id] : [])))];
  const out = new Map<string, { name: string; created_at: string }>();
  if (!ids.length) return out;
  for (const p of list(await svc<{ id: string; full_name: string | null; username: string | null; created_at: string }[]>(`profiles?id=in.(${ids.join(",")})&select=id,full_name,username,created_at`))) out.set(p.id, { name: p.full_name || (p.username ? `@${p.username}` : "No name yet"), created_at: p.created_at });
  return out;
}

/** Leads each member holds in the sales CRM: all and still open. */
export async function leadCounts(ownerId: string, userIds: string[]): Promise<Map<string, { all: number; open: number }>> {
  const out = new Map<string, { all: number; open: number }>();
  if (!userIds.length) return out;
  const rows = list(await svc<{ assigned_to: string; status: string }[]>(`leads?owner_id=eq.${ownerId}&assigned_to=in.(${userIds.join(",")})&select=assigned_to,status&limit=20000`));
  for (const r of rows) {
    const c = out.get(r.assigned_to) ?? { all: 0, open: 0 };
    c.all += 1; if (!["converted", "won", "lost"].includes(r.status)) c.open += 1;
    out.set(r.assigned_to, c);
  }
  return out;
}

/* ---------------- part 2: who sold it ---------------- */
/** A sign-up that came by a member's link (/start?f=CODE&s=<member code>) is that member's customer — written once, for a NEW
 *  account only (an old customer opening the link changes nothing), and only inside the member's own franchise. Never throws. */
export async function attachSeller(userId: string, code: string): Promise<boolean> {
  try {
    if (!/^[A-Z0-9]{5,12}$/.test(code)) return false;
    const m = list(await svc<MemberRow[]>(`sales_team_members?code=eq.${code}&removed_at=is.null&active=is.true&select=${M_COLS}&limit=1`))[0];
    if (!m || m.user_id === userId) return false;
    const p = list(await svc<{ franchise_id: string | null; created_at: string }[]>(`profiles?id=eq.${userId}&select=franchise_id,created_at&limit=1`))[0];
    if (!p || (p.franchise_id ?? null) !== (m.franchise_id ?? null)) return false;
    if (Date.now() - Date.parse(p.created_at) > 3 * 86400000) return false;
    const r = await svc("sales_attributions", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify({ user_id: userId, member_id: m.id, franchise_id: m.franchise_id }) });
    return r.ok;
  } catch { return false; }
}
/** The member an account was sold by (for a payment link made for that account), or null. */
export async function sellerOfUser(userId: string): Promise<string | null> {
  const r = await svc<{ member_id: string | null }[]>(`sales_attributions?user_id=eq.${userId}&select=member_id&limit=1`);
  return list(r)[0]?.member_id ?? null;
}
/** user id → member (id, name) for the Users list. Empty before the migration. */
export async function sellersOfUsers(userIds: string[]): Promise<Map<string, { id: string; name: string }>> {
  const out = new Map<string, { id: string; name: string }>();
  for (let i = 0; i < userIds.length; i += 150) {
    const part = userIds.slice(i, i + 150);
    const rows = list(await svc<{ user_id: string; member_id: string | null; sales_team_members: { name: string } | null }[]>(`sales_attributions?user_id=in.(${part.join(",")})&select=user_id,member_id,sales_team_members(name)`));
    for (const r of rows) if (r.member_id) out.set(r.user_id, { id: r.member_id, name: r.sales_team_members?.name ?? "" });
  }
  return out;
}

const net = (paise: number) => Math.round((Number(paise) || 0) / (1 + GST_PCT / 100));
/** Every paid payment of the period that counts for a member of this team (amounts WITHOUT GST, like the commission):
 *  a payment link made for the member, or any payment of an account the member signed up. One payment is counted once. */
export async function teamSales(franchiseId: string | null, members: MemberRow[], start: string, end: string): Promise<SaleLine[]> {
  const ids = members.map((m) => m.id);
  if (!ids.length) return [];
  const enc = encodeURIComponent;
  const att = list(await svc<{ user_id: string; member_id: string }[]>(`sales_attributions?member_id=in.(${ids.join(",")})&select=user_id,member_id&limit=20000`));
  const byUser = new Map(att.map((a) => [a.user_id, a.member_id]));
  const lines: SaleLine[] = [];
  type Req = { owner_id: string; seller_id: string | null; amount_paise: number; payment_id: string | null; paid_at: string };
  const when = `status=eq.paid&paid_at=gte.${enc(start)}&paid_at=lt.${enc(end)}&select=owner_id,seller_id,amount_paise,payment_id,paid_at&limit=5000`;
  // Links made for a member first: the name on the link wins over who signed the account up.
  for (const r of list(await svc<Req[]>(`payment_requests?seller_id=in.(${ids.join(",")})&${when}`))) if (r.seller_id) lines.push({ memberId: r.seller_id, ref: r.payment_id ?? "", netPaise: net(r.amount_paise), at: r.paid_at, userId: r.owner_id });
  if (byUser.size) {
    if (franchiseId) {
      // A franchise's users: every verified payment is already one line in its ledger (base = the amount without GST).
      const led = list(await svc<{ user_id: string | null; base_paise: number | null; payment_ref: string; note: string; at: string }[]>(`franchise_ledger?franchise_id=eq.${franchiseId}&kind=eq.earning&at=gte.${enc(start)}&at=lt.${enc(end)}&select=user_id,base_paise,payment_ref,note,at&limit=20000`));
      for (const l of led) { const m = l.user_id ? byUser.get(l.user_id) : undefined; if (m && !l.note.startsWith("Override")) lines.push({ memberId: m, ref: l.payment_ref, netPaise: Number(l.base_paise) || 0, at: l.at, userId: l.user_id ?? undefined }); }
    } else {
      // Shubhora's own customers have no ledger: their plan payments (subscriptions) and paid links are read.
      const subs = list(await svc<{ owner_id: string; amount: number | null; provider_ref: string | null; created_at: string }[]>(`subscriptions?created_at=gte.${enc(start)}&created_at=lt.${enc(end)}&select=owner_id,amount,provider_ref,created_at&limit=10000`));
      for (const s of subs) { const m = byUser.get(s.owner_id); if (m && s.amount) lines.push({ memberId: m, ref: s.provider_ref ?? "", netPaise: net(s.amount), at: s.created_at, userId: s.owner_id }); }
      const users = [...byUser.keys()];
      for (let i = 0; i < users.length; i += 150) {
        for (const r of list(await svc<Req[]>(`payment_requests?owner_id=in.(${users.slice(i, i + 150).join(",")})&${when}`))) { const m = byUser.get(r.owner_id); if (m) lines.push({ memberId: m, ref: r.payment_id ?? "", netPaise: net(r.amount_paise), at: r.paid_at, userId: r.owner_id }); }
      }
    }
  }
  return lines;
}
export const incentivesOf = (team: TeamRow | null): Incentives => cleanIncentives(team?.incentives);
export async function saveIncentives(franchiseId: string | null, actorId: string, v: unknown): Promise<{ ok: true; incentives: Incentives } | { ok: false; error: string; setup?: boolean }> {
  const t = await ensureTeam(franchiseId, actorId);
  if ("error" in t) return { ok: false, error: t.error, setup: t.setup };
  const incentives = cleanIncentives(v);
  const r = await svc(`sales_teams?id=eq.${t.team.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ incentives, updated_at: new Date().toISOString() }) });
  return r.ok ? { ok: true, incentives } : { ok: false, error: "Could not save. Please try again." };
}
export type StatementRow = { id: string; name: string; role: SalesRole; active: boolean; removed: boolean; sales: number; netPaise: number; incentivePaise: number };
/** The month's numbers per member: sales, their worth without GST, and the incentive the team's own rule gives. Read-only. */
export function statement(members: MemberRow[], lines: SaleLine[], inc: Incentives): StatementRow[] {
  const by = salesByMember(lines);
  return members.map((m) => {
    const s = by.get(m.id) ?? { count: 0, netPaise: 0 };
    return { id: m.id, name: m.name, role: m.role, active: m.active, removed: !!m.removed_at, sales: s.count, netPaise: s.netPaise, incentivePaise: incentiveFor(inc[m.role], s.count, s.netPaise) };
  }).filter((r) => !r.removed || r.sales > 0);
}

/* ---------------- part 3: funnel ---------------- */
export type FunnelRow = { id: string; name: string; role: SalesRole | null; funnel: Funnel };
/** Leads that CAME IN since `since` in the team's sales CRM, per member holding them: how far each has come. */
export async function teamFunnel(ownerId: string, members: MemberRow[], since: string): Promise<{ rows: FunnelRow[]; total: Funnel }> {
  const enc = encodeURIComponent;
  const [leads, calls, visits] = await Promise.all([
    svc<{ id: string; status: string; assigned_to: string | null }[]>(`leads?owner_id=eq.${ownerId}&created_at=gte.${enc(since)}&select=id,status,assigned_to&limit=10000`),
    svc<{ lead_id: string | null }[]>(`crm_calls?owner_id=eq.${ownerId}&started_at=gte.${enc(since)}&direction=eq.out&select=lead_id&limit=20000`),
    // Every stage change is one lead_events line ("Stage → visit fixed"), whoever made it and from which screen (lead sheet, call
    // outcome, bulk): the visit steps are counted from those lines, so a lead that went on to "Won" keeps its visit.
    svc<{ lead_id: string | null; text: string }[]>(`lead_events?owner_id=eq.${ownerId}&kind=eq.status&created_at=gte.${enc(since)}&text=ilike.*visit*&select=lead_id,text&limit=20000`),
  ]);
  const called = new Set(list(calls).map((c) => c.lead_id));
  const { fixed, done } = visitMarks(list(visits));
  const groups = new Map<string, { status: string; called: boolean; visitFixed: boolean; visitDone: boolean }[]>();
  const all: { status: string; called: boolean; visitFixed: boolean; visitDone: boolean }[] = [];
  for (const l of list(leads)) {
    const row = { status: l.status, called: called.has(l.id), visitFixed: fixed.has(l.id), visitDone: done.has(l.id) };
    all.push(row);
    const k = l.assigned_to ?? "";
    groups.set(k, [...(groups.get(k) ?? []), row]);
  }
  const rows: FunnelRow[] = [];
  const known = new Set<string>();
  for (const m of members) if (m.user_id && !known.has(m.user_id)) { known.add(m.user_id); const g = groups.get(m.user_id); if (g || !m.removed_at) rows.push({ id: m.id, name: m.name, role: m.role, funnel: g ? funnelOf(g) : emptyFunnel() }); }
  // Leads nobody holds, and leads held by the CRM's owner or someone outside this list, in one "Not given to a member" row.
  const rest = [...groups.entries()].filter(([k]) => !known.has(k)).flatMap(([, g]) => g);
  if (rest.length) rows.push({ id: "", name: "Not given to a member", role: null, funnel: funnelOf(rest) });
  return { rows, total: funnelOf(all) };
}
