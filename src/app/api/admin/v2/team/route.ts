// Admin v2 → My team (owner, 18 Dec 2026): a franchise's — or Shubhora's own — telecallers, sales executives and managers.
// src/lib/sales-team-server.ts does the work; src/lib/sales-team-access.ts decides which team the caller may see / change.
//   GET    ?franchise=<id>&month=YYYY-MM → { setup, write, team, members[], incentives, statement[], franchises[] }
//   POST   { name, phone, role }                         → add a member (an account on that mobile is shown, never linked by itself)
//   PATCH  { id, role?, name?, active?, op?: "recheck" | "confirm" } → change / switch off / on / look for the account again /
//                                                          confirm the account found (only this gives CRM access)
//   PATCH  { incentives: { telecaller: { type, value }, … } } → what the team pays per sale (numbers only)
//   DELETE ?id=                                          → remove (open leads go back to unassigned)
// Before migration 0115 runs GET answers { setup: false } and every write says to run it.
import { NextResponse } from "next/server";
import { audit } from "@/lib/admin-v2";
import { svc } from "@/lib/service";
import { SITE_URL } from "@/lib/site-url";
import { teamAccess } from "@/lib/sales-team-access";
import { SALES_ROLE_LABEL, inviteText, isSalesRole, memberCrmLink, memberSignupLink, monthBounds, salesByMember, tenDigits } from "@/lib/sales-team";
import {
  SETUP_ERROR, addMember, confirmMember, crmOwnerFor, foundAccounts, incentivesOf, leadCounts, memberById, membersOf, patchMember, recheckMember, removeMember,
  saveIncentives, statement, teamOf, teamSales, type MemberRow,
} from "@/lib/sales-team-server";

const list = <T,>(r: { data: T[] | null }) => (Array.isArray(r.data) ? r.data : []);
const teamName = (fr: { name: string } | null) => fr?.name || "Shubhora";

function shape(m: MemberRow, o: { franchiseCode: string | null; team: string; ownerId: string | null; found?: Map<string, { name: string; created_at: string }> }) {
  return {
    id: m.id, name: m.name, phone: m.phone, role: m.role, role_label: SALES_ROLE_LABEL[m.role], code: m.code, active: m.active, linked: !!m.user_id,
    // An account seen on the member's mobile, not confirmed yet: whose it is and when it was made (the franchise decides).
    found: !m.user_id && m.found_user_id ? (o.found?.get(m.found_user_id) ?? { name: "Account", created_at: "" }) : null,
    user_id: m.user_id, created_at: m.created_at, linked_at: m.linked_at,
    signup_link: memberSignupLink(SITE_URL, o.franchiseCode, m.code),
    crm_link: o.ownerId ? memberCrmLink(SITE_URL, o.ownerId) : "",
    invite: o.ownerId ? inviteText({ name: m.name, team: o.team, mobile: m.phone, linked: !!m.user_id, site: SITE_URL, crmOwnerId: o.ownerId }) : "",
  };
}

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const a = await teamAccess(request, q.get("franchise")); if (!a.ok) return a.res;
  const { me, franchiseId, franchise, write } = a;
  // The teams this login may look at (the filter on the page): Shubhora's staff → every franchise; a parent → its sub-franchises.
  const franchises = me.franchise
    ? ((me.franchise.subs ?? 0) > 0 ? list(await svc<{ id: string; code: string; name: string }[]>(`franchises?parent_id=eq.${me.franchise.id}&status=neq.ended&select=id,code,name&order=name&limit=500`)) : [])
    : list(await svc<{ id: string; code: string; name: string }[]>("franchises?status=neq.ended&select=id,code,name&order=name&limit=1000"));
  const base = { write, franchise, own: me.franchise ? { id: me.franchise.id, code: me.franchise.code, name: me.franchise.name } : null, franchises };
  const team = await teamOf(franchiseId);
  const all = team === "setup" ? "setup" : await membersOf(franchiseId, true);
  if (team === "setup" || all === "setup") return NextResponse.json({ ...base, setup: false, notice: SETUP_ERROR, members: [], statement: [], incentives: incentivesOf(null), crm_owner: null, month: monthBounds(q.get("month")).ym });
  const owner = await crmOwnerFor(franchiseId, team, write ? me.id : "");
  const live = all.filter((m) => !m.removed_at);
  const month = monthBounds(q.get("month"));
  const [counts, lines] = await Promise.all([
    owner ? leadCounts(owner.id, live.flatMap((m) => (m.user_id ? [m.user_id] : []))) : Promise.resolve(new Map<string, { all: number; open: number }>()),
    teamSales(franchiseId, all, month.start, month.end).catch(() => []),
  ]);
  const sold = salesByMember(lines);
  const inc = incentivesOf(team);
  const o = { franchiseCode: franchise?.code ?? null, team: teamName(franchise), ownerId: owner?.id ?? null, found: await foundAccounts(live) };
  return NextResponse.json({
    ...base, setup: true, month: month.ym, crm_owner: owner, incentives: inc,
    members: live.map((m) => ({ ...shape(m, o), leads: (m.user_id && counts.get(m.user_id)) || { all: 0, open: 0 }, sales: sold.get(m.id)?.count ?? 0, sales_paise: sold.get(m.id)?.netPaise ?? 0 })),
    statement: statement(all, lines, inc),
  });
}

export async function POST(request: Request) {
  const b = (await request.json().catch(() => ({}))) as { franchise?: string; name?: unknown; phone?: unknown; role?: unknown };
  const a = await teamAccess(request, b.franchise); if (!a.ok) return a.res;
  if (!a.write) return NextResponse.json({ error: "You can only look at this team." }, { status: 403 });
  const name = String(b.name ?? "").trim().replace(/\s+/g, " ").slice(0, 60), phone = tenDigits(b.phone);
  if (!name) return NextResponse.json({ error: "Type the member's name." }, { status: 400 });
  if (!phone) return NextResponse.json({ error: "Type a 10-digit mobile number." }, { status: 400 });
  if (!isSalesRole(b.role)) return NextResponse.json({ error: "Choose the role." }, { status: 400 });
  const r = await addMember(a.franchiseId, a.me.id, { name, phone, role: b.role });
  if (!r.ok) return NextResponse.json({ error: r.error, setup: r.setup ? false : undefined }, { status: r.status ?? 400 });
  await audit(a.me, "team.add", { type: "team", id: r.member.id, label: `${name} · ${phone}`, after: { role: b.role, account_found: !!r.member.found_user_id, franchise: a.franchise?.code ?? null } }, request);
  return NextResponse.json({ ok: true, member: shape(r.member, { franchiseCode: a.franchise?.code ?? null, team: teamName(a.franchise), ownerId: r.owner.id, found: await foundAccounts([r.member]) }) });
}

/** The member, only when it is in the team the caller may change. */
async function ownMember(request: Request, franchise: string | null | undefined, id: unknown) {
  const a = await teamAccess(request, franchise); if (!a.ok) return { ok: false as const, res: a.res };
  if (!a.write) return { ok: false as const, res: NextResponse.json({ error: "You can only look at this team." }, { status: 403 }) };
  const m = await memberById(String(id ?? ""));
  if (!m || m.removed_at || (m.franchise_id ?? null) !== a.franchiseId) return { ok: false as const, res: NextResponse.json({ error: "Member not found in your team." }, { status: 404 }) };
  const team = await teamOf(a.franchiseId);
  return { ok: true as const, a, m, ownerId: team && team !== "setup" ? team.crm_owner_id : null };
}

export async function PATCH(request: Request) {
  const b = (await request.json().catch(() => ({}))) as { franchise?: string; id?: unknown; role?: unknown; name?: unknown; active?: unknown; op?: unknown; incentives?: unknown };
  if (b.incentives !== undefined) {
    const a = await teamAccess(request, b.franchise); if (!a.ok) return a.res;
    if (!a.write) return NextResponse.json({ error: "You can only look at this team." }, { status: 403 });
    const r = await saveIncentives(a.franchiseId, a.me.id, b.incentives);
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.setup ? 503 : 409 });
    await audit(a.me, "team.incentives", { type: "team", id: a.franchiseId ?? "shubhora", label: a.franchise?.code ?? "Shubhora", after: r.incentives }, request);
    return NextResponse.json({ ok: true, incentives: r.incentives });
  }
  const x = await ownMember(request, b.franchise, b.id); if (!x.ok) return x.res;
  const { a, m, ownerId } = x;
  if (b.op === "recheck" || b.op === "confirm") {
    if (!ownerId) return NextResponse.json({ error: "The team has no CRM account yet." }, { status: 409 });
    if (b.op === "recheck") return NextResponse.json({ ok: true, state: await recheckMember(m, ownerId) });
    // Confirm: the caller has seen whose account is on the mobile and says it is the member. Only now the CRM row is made.
    const c = await confirmMember(m, ownerId);
    if (!c.ok) return NextResponse.json({ error: c.error }, { status: 409 });
    await audit(a.me, "team.confirm", { type: "team", id: m.id, label: `${m.name} · ${m.phone}`, after: { user_id: m.found_user_id } }, request);
    return NextResponse.json({ ok: true, state: "linked" });
  }
  if (b.role !== undefined && !isSalesRole(b.role)) return NextResponse.json({ error: "Choose the role." }, { status: 400 });
  const p = { role: isSalesRole(b.role) ? b.role : undefined, name: typeof b.name === "string" ? b.name.trim().replace(/\s+/g, " ").slice(0, 60) : undefined, active: typeof b.active === "boolean" ? b.active : undefined };
  const r = await patchMember(m, ownerId, p);
  if (!r.ok) return NextResponse.json({ error: r.error || "Could not save. Please try again." }, { status: 502 });
  await audit(a.me, p.active === false ? "team.off" : p.active === true ? "team.on" : "team.edit", { type: "team", id: m.id, label: `${m.name} · ${m.phone}`, before: { role: m.role, active: m.active }, after: { role: p.role ?? m.role, active: p.active ?? m.active }, note: r.freed ? `${r.freed} open leads unassigned` : "" }, request);
  return NextResponse.json({ ok: true, freed: r.freed });
}

export async function DELETE(request: Request) {
  const q = new URL(request.url).searchParams;
  const x = await ownMember(request, q.get("franchise"), q.get("id")); if (!x.ok) return x.res;
  const { a, m, ownerId } = x;
  const r = await removeMember(m, ownerId);
  if (!r.ok) return NextResponse.json({ error: r.error || "Could not remove. Please try again." }, { status: 502 });
  await audit(a.me, "team.remove", { type: "team", id: m.id, label: `${m.name} · ${m.phone}`, note: r.freed ? `${r.freed} open leads unassigned` : "" }, request);
  return NextResponse.json({ ok: true, freed: r.freed });
}
