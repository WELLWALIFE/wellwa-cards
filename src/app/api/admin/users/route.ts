// Super-admin user management (server-side, service-role).
//   GET    → real auth users + their cards, plan and subscription
//   PATCH  → update a user (email / password / plan / V-Card years)
//   DELETE → remove a user account
// Every call must carry the super-admin password in x-admin-key.

import { kindOf } from "@/lib/account-kind";
import { serviceHeaders, serviceConfigured, SUPA_URL } from "@/lib/admin-guard";
import { requireAdmin, audit, scopeOf, userInScope, holdsAdminLogin } from "@/lib/admin-v2";
import { RIGHTS } from "@/lib/admin-rights";
import { userPatchPlan, unmetNeeds } from "@/lib/admin-grants";
import { svc } from "@/lib/service";
import { partnerCall } from "@/lib/partner-link";

/** One partner ID as the partner panel reports it (action "members"). */
type PartnerRow = {
  code: string; username: string | null; name: string; mobile: string | null; email: string | null; status: "red" | "green";
  blocked: boolean; leg: "L" | "R" | null; suiteUserId: string | null; isRoot: boolean; joined: string;
  subValidUntil: string | null; sponsor: string | null; parent: string | null; directs: number;
};
const partnerOf = (p: PartnerRow) => ({
  code: p.code, username: p.username, status: p.status, blocked: p.blocked, leg: p.leg, isRoot: p.isRoot,
  sponsor: p.sponsor, parent: p.parent, directs: p.directs, subValidUntil: p.subValidUntil,
});

/** Every auth user, page by page (the admin API returns at most 1,000 a call). */
async function allAuthUsers(h: Record<string, string>): Promise<AuthUser[]> {
  const out: AuthUser[] = [];
  for (let page = 1; page <= 50; page++) {
    const r = await fetch(`${SUPA_URL}/auth/v1/admin/users?page=${page}&per_page=1000`, { headers: h, cache: "no-store" });
    if (!r.ok) { if (page === 1) throw new Error(`auth users: ${r.status}`); break; }
    const j = await r.json();
    const list: AuthUser[] = j.users ?? [];
    out.push(...list);
    if (list.length < 1000) break;
  }
  return out.filter((u) => !u.app_metadata?.staff_owner);   // a business's staff logins are not customers
}

type AuthUser = {
  id: string;
  email?: string;
  phone?: string;
  created_at?: string;
  last_sign_in_at?: string | null;
  user_metadata?: Record<string, unknown>;
  app_metadata?: { provider?: string; providers?: string[]; account_kind?: string; staff_owner?: string; addons?: Record<string, { on?: boolean }> };
};
const SITE = process.env.NEXT_PUBLIC_SITE_URL || "https://shubhora.com";

export async function GET(request: Request) {
  const g = await requireAdmin(request, "users.view"); if (!g.ok) return g.res;
  const { me } = g;
  if (!serviceConfigured()) return Response.json({ users: [], configured: false });
  // A franchise login sees only the users of its franchise (Admin v2); nobody else's, and no partner-panel-only IDs.
  const scope = scopeOf(me);

  try {
    const h = serviceHeaders();
    const [authUsers, cRes, sRes, crRes, ppRes, prRes, pm] = await Promise.all([
      allAuthUsers(h),
      fetch(`${SUPA_URL}/rest/v1/cards?select=id,username,owner_id,active,data`, { headers: h, cache: "no-store" }),
      fetch(`${SUPA_URL}/rest/v1/subscriptions?select=*&order=created_at.desc`, { headers: h, cache: "no-store" }).catch(() => null),   // newest first: find() below takes it
      fetch(`${SUPA_URL}/rest/v1/user_credits?select=user_id,balance`, { headers: h, cache: "no-store" }).catch(() => null),
      fetch(`${SUPA_URL}/rest/v1/poster_profiles?select=user_id,name,phone,is_default`, { headers: h, cache: "no-store" }).catch(() => null),
      fetch(`${SUPA_URL}/rest/v1/profiles?select=id,username,full_name,plan,plan_expires_at,poster_plan,poster_plan_expires_at,franchise_id,package,package_until,package_note`, { headers: h, cache: "no-store" }).catch(() => null),
      scope ? Promise.resolve({ ok: false, status: 0, data: { error: "scoped" } } as Awaited<ReturnType<typeof partnerCall<{ members?: PartnerRow[] }>>>) : partnerCall<{ members?: PartnerRow[] }>("members", {}, 15000),
    ]);
    const franchises = new Map((await svc<{ id: string; code: string }[]>("franchises?select=id,code")).data?.map((f) => [f.id, f.code]) ?? []);
    // Sales team (owner, 18 Dec 2026): the team member whose link signed the user up. No rows before migration 0115.
    const soldRows = (await svc<{ user_id: string; sales_team_members: { name: string } | null }[]>("sales_attributions?select=user_id,sales_team_members(name)&limit=20000")).data;
    const soldBy = new Map((Array.isArray(soldRows) ? soldRows : []).filter((a) => a?.sales_team_members?.name).map((a) => [a.user_id, a.sales_team_members!.name]));
    const partners: PartnerRow[] = pm.ok && Array.isArray(pm.data.members) ? pm.data.members : [];
    const partnerByUser = new Map(partners.filter((p) => p.suiteUserId).map((p) => [p.suiteUserId as string, p]));
    const pprofiles: { user_id: string; name: string; phone: string | null; is_default: boolean }[] = ppRes && ppRes.ok ? await ppRes.json() : [];
    const profileRowsAll: { id: string; username?: string | null; full_name: string | null; plan: string; plan_expires_at: string | null; poster_plan: string | null; poster_plan_expires_at: string | null; franchise_id?: string | null; package?: string | null; package_until?: string | null; package_note?: string | null }[] = prRes && prRes.ok ? await prRes.json() : [];
    const inScope = new Set(profileRowsAll.filter((p) => !scope || (!!p.franchise_id && scope.includes(p.franchise_id))).map((p) => p.id));
    const profileRows = profileRowsAll;

    const cards: { id: string; username: string; owner_id: string; active: boolean; data?: { plan?: string } }[] =
      cRes.ok ? await cRes.json() : [];
    const subs: { owner_id?: string; user_id?: string; plan?: string; status?: string; current_end?: string | null; amount?: number | null }[] =
      sRes && sRes.ok ? await sRes.json() : [];
    const credits: { user_id: string; balance: number }[] = crRes && crRes.ok ? await crRes.json() : [];

    const users = authUsers.filter((u) => !scope || inScope.has(u.id)).map((u) => {
      const mine = cards.filter((c) => c.owner_id === u.id);
      const sub = subs.find((s) => (s.owner_id ?? s.user_id) === u.id);
      const plan = sub?.plan ?? mine[0]?.data?.plan ?? "free";
      const pp = pprofiles.filter((x) => x.user_id === u.id);
      const pr = profileRows.find((x) => x.id === u.id);
      const partner = partnerByUser.get(u.id) ?? null;
      return {
        id: u.id,
        kind: "account" as const,
        username: pr?.username ?? partner?.username ?? null,
        partner: partner ? partnerOf(partner) : null,
        email: u.email ?? "",
        contactEmail: String(u.user_metadata?.contact_email ?? ""),
        phone: u.phone ?? pp.find((x) => x.is_default)?.phone ?? pp[0]?.phone ?? "",
        // Every mobile this account is known by (login address, auth phone, metadata, poster profiles, partner ID),
        // as 10-digit strings — so a number can be searched and "where else is this number?" answered (10 Oct 2026).
        phones: [...new Set([
          (u.email ?? "").match(/^p91(\d{10})@phone\./i)?.[1] ?? "",
          String(u.phone ?? "").replace(/\D/g, "").slice(-10),
          String(u.user_metadata?.phone ?? "").replace(/\D/g, "").slice(-10),
          ...pp.map((x) => String(x.phone ?? "").replace(/\D/g, "").slice(-10)),
          String(partnerByUser.get(u.id)?.mobile ?? "").replace(/\D/g, "").slice(-10),
        ].filter((d) => d.length === 10))],
        provider: (u.app_metadata?.providers ?? [u.app_metadata?.provider]).filter(Boolean).join(", ") || (u.phone ? "phone" : "email"),
        posterProfiles: pp.map((x) => x.name),
        posterPlan: pr?.poster_plan ?? "free",
        planExpires: (pr?.plan_expires_at ?? "").slice(0, 10),
        package: pr?.package ?? "", packageUntil: (pr?.package_until ?? "").slice(0, 10), packageNote: pr?.package_note ?? "",
        name: (u.user_metadata?.name as string) || (u.user_metadata?.full_name as string) || pr?.full_name || pp.find((x) => x.is_default)?.name || pp[0]?.name || (u.email ?? "").split("@")[0] || (u.phone ? `+${u.phone}` : "user"),
        associate: (u.user_metadata?.associate_id as string) || "",
        accountKind: kindOf(u.app_metadata),
        franchiseId: pr?.franchise_id ?? null,
        franchise: pr?.franchise_id ? franchises.get(pr.franchise_id) ?? "" : "",
        soldBy: soldBy.get(u.id) ?? "",
        // Advanced features switched on for this account (see src/lib/addons.ts)
        addons: Object.entries(u.app_metadata?.addons ?? {}).filter(([, v]) => v?.on === true).map(([k]) => k),
        joined: (u.created_at ?? "").slice(0, 10),
        joinedAt: u.created_at ?? "",
        lastSeen: u.last_sign_in_at ? u.last_sign_in_at.slice(0, 10) : "",
        cards: mine.length,
        usernames: mine.map((c) => c.username),
        plan: pr?.plan ?? plan,
        subscription: sub
          // The table keeps paise (migration 0003); this page shows rupees.
          ? { plan: sub.plan ?? plan, status: sub.status ?? "active", renews: (sub.current_end ?? "").slice(0, 10), amount: sub.amount == null ? null : Math.round(Number(sub.amount) / 100) }
          : null,
        status: mine.length > 0 && mine.every((c) => c.active === false) ? "suspended" : "active",
        credits: credits.find((c) => c.user_id === u.id)?.balance ?? 0,
      };
    });


    // Partner IDs with no app account — the company's root ID, and any ID made by hand in Staff Admin. Listed too
    // (owner's call, 24 Sep 2026: "every user, even the root ID"), marked so nobody tries app actions on them.
    const known = new Set(authUsers.map((u) => u.id));
    const partnerOnly = (scope ? [] : partners.filter((p) => !p.suiteUserId || !known.has(p.suiteUserId))).map((p) => ({
      id: `partner:${p.code}`,
      kind: "partner" as const,
      username: p.username,
      partner: partnerOf(p),
      email: p.email ?? "",
      phone: p.mobile ?? "",
      provider: p.isRoot ? "company root ID" : "partner panel only",
      posterProfiles: [] as string[],
      posterPlan: "free",
      planExpires: "",
      name: p.name,
      associate: p.code,
      joined: p.joined,
      joinedAt: p.joined,
      lastSeen: "",
      cards: 0,
      usernames: [] as string[],
      plan: "free",
      subscription: null,
      status: p.blocked ? "suspended" : "active",
      credits: 0,
    }));

    return Response.json({
      // Newest first everywhere (owner's call, 27 Sep 2026) — by the exact sign-up time, so the same day is in order too;
      // the company root ID, the oldest of all, ends up at the bottom.
      users: [...users, ...partnerOnly].sort((a, b) => (b.joinedAt || "").localeCompare(a.joinedAt || "")),
      configured: true, subsTable: Boolean(sRes && sRes.ok),
      // A franchise login never loads partner-panel IDs (by design), so that is not an error to warn about (18 Nov 2026).
      partnerLinked: pm.ok || !!scope, partnerError: pm.ok || scope ? null : pm.data.error ?? `status ${pm.status}`,
      me: { role: me.role, rights: me.rights, franchise: me.franchise }, franchises: [...franchises.entries()].map(([id, code]) => ({ id, code })),
    });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "failed" }, { status: 500 });
  }
}

/** POST { action: "login_as", id } → for email accounts a one-click magic link (open it in a private window);
 *  an account with no e-mail address is refused: its own password is never replaced. */
export async function POST(request: Request) {
  const g = await requireAdmin(request, "users.login_as", { sensitive: true }); if (!g.ok) return g.res;
  if (!serviceConfigured()) return Response.json({ error: "service key missing" }, { status: 400 });
  const b = (await request.json().catch(() => ({}))) as { action?: string; id?: string; reason?: string };
  if (b.action !== "login_as" || !b.id) return Response.json({ error: "bad request" }, { status: 400 });
  if (!(await userInScope(g.me, b.id))) return Response.json({ error: "That user is outside your scope." }, { status: 403 });
  const held = await holdsAdminLogin(g.me, b.id); if (held) return held;
  await audit(g.me, "user.login_as", { type: "user", id: b.id, note: String(b.reason ?? "").slice(0, 200) }, request);
  const h = serviceHeaders();
  const ur = await fetch(`${SUPA_URL}/auth/v1/admin/users/${b.id}`, { headers: h, cache: "no-store" });
  if (!ur.ok) return Response.json({ error: "user not found" }, { status: 404 });
  const u = (await ur.json()) as AuthUser;
  if (u.email) {
    const r = await fetch(`${SUPA_URL}/auth/v1/admin/generate_link`, { method: "POST", headers: h, body: JSON.stringify({ type: "magiclink", email: u.email, options: { redirect_to: `${SITE}/poster` } }) });
    const j = await r.json().catch(() => ({}));
    const hashed: string = j.hashed_token ?? j.properties?.hashed_token ?? "";
    if (!r.ok || (!hashed && !j.action_link)) return Response.json({ error: j.msg || j.error_description || "could not create link" }, { status: 400 });
    // Our own sign-in page redeems the token in the browser (verifyOtp) and opens the app as that user — the raw
    // Supabase link only landed on the website's home page (redirect settings), never inside the account.
    const md = u.user_metadata ?? {};
    const who = String(md.display_name ?? md.full_name ?? md.name ?? u.email ?? "").slice(0, 60);
    const link = hashed ? `${SITE}/auth/as?t=${encodeURIComponent(hashed)}&n=${encodeURIComponent(who)}` : j.action_link;
    return Response.json({ ok: true, mode: "link", email: u.email, link });
  }
  // An account with no e-mail address cannot be opened by a link. Until 31 Dec 2026 a temporary password was set here: it REPLACED the
  // person's own password, and they could not log in again. Nothing is changed on the account now.
  return Response.json({ error: "This account has no e-mail login, so it cannot be opened from here without replacing the person's own password. Nothing was changed. Use Live help, or ask the person." }, { status: 409 });
}

export async function PATCH(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    id?: string; email?: string; password?: string; plan?: string; months?: number; suspend?: boolean; cardYears?: number; demo?: boolean; mobile?: string; official?: boolean;
    /** The package (migration 0087): "" | site_standard | site_premium | custom, for packageMonths (12 by default), with a note. */
    package?: string; packageMonths?: number; packageNote?: string;
  };
  const { id, email, password, plan, months, suspend, cardYears, demo, mobile, official } = body;
  const pkg = typeof body.package === "string" ? body.package : undefined;
  // Which rights the change needs (Admin v2): the plan / card years → users.plan; block → users.block; the rest → users.edit. EVERY field
  // in the body is applied below, so the login must hold the right for every one of them (userPatchPlan; review, 31 Dec 2026).
  // A franchise with "May activate plans for its users" (Super Admin → Franchise → Profile) may give a plan by hand — for a payment it
  // took in cash / UPI, or agreed to collect later (owner, 5 Nov 2026). Only pro / free, at most 12 months; every change is audited.
  const want = userPatchPlan(body);
  if ("error" in want) return Response.json({ error: want.error }, { status: 400 });
  const g = await requireAdmin(request, undefined, { sensitive: want.sensitive }); if (!g.ok) return g.res;
  const unmet = unmetNeeds(g.me.rights, want.needs);
  if (unmet.length) return Response.json({ error: `You do not have the right to do this (${unmet.map((n) => n.map((r) => RIGHTS.find((x) => x.key === r)?.label ?? r).join(" / ")).join(", ")}). Ask the Super Admin.`, code: "forbidden" }, { status: 403 });
  if (want.planChange && !g.me.rights.includes("users.plan")) {
    if (!g.me.franchise?.canActivate) return Response.json({ error: "Only Shubhora activates plans for your users. Ask for \"May activate plans\" on your franchise, or send a payment link." }, { status: 403 });
    if (cardYears !== undefined || (plan && !["free", "pro"].includes(plan)) || (months !== undefined && Number(months) > 12) || (body.packageMonths !== undefined && Number(body.packageMonths) > 12)) return Response.json({ error: "A franchise can set Free or Pro, for up to 12 months." }, { status: 403 });
    if (pkg === "custom") return Response.json({ error: "Custom Solutions is marked by Shubhora only." }, { status: 403 });
  }
  if (pkg !== undefined && !["", "site_standard", "site_premium", "custom"].includes(pkg)) return Response.json({ error: "unknown package" }, { status: 400 });
  if (!serviceConfigured()) return Response.json({ error: "service key missing" }, { status: 400 });
  if (!id) return Response.json({ error: "id required" }, { status: 400 });
  if (!(await userInScope(g.me, id))) return Response.json({ error: "That user is outside your scope." }, { status: 403 });
  if (email || password || mobile !== undefined || typeof suspend === "boolean") { const held = await holdsAdminLogin(g.me, id); if (held) return held; }
  if (plan && !["free", "pro", "team"].includes(plan)) return Response.json({ error: "unknown plan" }, { status: 400 });
  // One line for each change in the body (a password with a plan was written down as a plan only); the password itself never.
  for (const a of want.audits) await audit(g.me, a.action, { type: "user", id, after: a.after }, request);

  const h = serviceHeaders();
  // Change the login mobile (owner's call, 10 Oct 2026): a mobile account signs in as p91XXXXXXXXXX@phone.neuraledge.me,
  // so the new number becomes that address (and the metadata phone the app shows). The number must be free. The
  // poster profiles' phone and the live cards' Call / WhatsApp buttons that carried the old number follow it.
  if (mobile !== undefined) {
    const digits = String(mobile).replace(/\D/g, "").replace(/^(91|0)(?=[6-9]\d{9}$)/, "");
    if (!/^[6-9]\d{9}$/.test(digits)) return Response.json({ error: "Enter a valid 10-digit Indian mobile number." }, { status: 400 });
    const ur = await fetch(`${SUPA_URL}/auth/v1/admin/users/${id}`, { headers: h, cache: "no-store" });
    if (!ur.ok) return Response.json({ error: "user not found" }, { status: 404 });
    const u = (await ur.json()) as { email?: string; user_metadata?: Record<string, unknown> };
    const md = { ...(u.user_metadata ?? {}) };
    const oldDigits = (String(u.email ?? "").match(/^p91(\d{10})@phone\./)?.[1] ?? String(md.phone ?? "").replace(/\D/g, "").slice(-10)) || "";
    if (digits === oldDigits) return Response.json({ ok: true, mobile: digits, unchanged: true });
    const taken = await fetch(`${SUPA_URL}/rest/v1/rpc/signup_taken`, { method: "POST", headers: h, cache: "no-store", body: JSON.stringify({ p_mobile: digits, p_email: "" }) })
      .then((r) => (r.ok ? r.json() : {})).catch(() => ({})) as { mobile?: boolean };
    if (taken.mobile) return Response.json({ error: `+91 ${digits} is already registered on another account.` }, { status: 409 });
    const newEmail = `p91${digits}@phone.neuraledge.me`;
    const wasMobile = /@phone\./.test(String(u.email ?? ""));
    const r = await fetch(`${SUPA_URL}/auth/v1/admin/users/${id}`, {
      method: "PUT", headers: h,
      // An email account keeps its email as the login and only gets the new mobile in its details.
      body: JSON.stringify({ ...(wasMobile ? { email: newEmail, email_confirm: true } : {}), user_metadata: { ...md, phone: `+91${digits}` } }),
    });
    if (!r.ok) return Response.json({ error: (await r.json().catch(() => ({})))?.msg ?? "could not change the mobile" }, { status: 400 });
    // Best effort: the poster profiles and the live cards' buttons that showed the old number.
    await fetch(`${SUPA_URL}/rest/v1/poster_profiles?user_id=eq.${id}${oldDigits ? `&phone=like.*${oldDigits}` : ""}`, { method: "PATCH", headers: { ...h, Prefer: "return=minimal" }, body: JSON.stringify({ phone: digits }) }).catch(() => undefined);
    if (oldDigits) {
      const cr = await fetch(`${SUPA_URL}/rest/v1/cards?owner_id=eq.${id}&select=id,data`, { headers: h, cache: "no-store" });
      const cards: { id: string; data: { links?: { type: string; value: string }[] } }[] = cr.ok ? await cr.json() : [];
      for (const c of cards) {
        const links = c.data?.links ?? [];
        if (!links.some((l) => (l.type === "phone" || l.type === "whatsapp") && String(l.value ?? "").replace(/\D/g, "").endsWith(oldDigits))) continue;
        const data = { ...c.data, links: links.map((l) => ((l.type === "phone" || l.type === "whatsapp") && String(l.value ?? "").replace(/\D/g, "").endsWith(oldDigits) ? { ...l, value: `+91${digits}` } : l)) };
        await fetch(`${SUPA_URL}/rest/v1/cards?id=eq.${c.id}`, { method: "PATCH", headers: { ...h, Prefer: "return=minimal" }, body: JSON.stringify({ data }) }).catch(() => undefined);
      }
    }
    return Response.json({ ok: true, mobile: digits, login: wasMobile ? newEmail : u.email });
  }
  // V-Card years by hand (a ₹1,499 renewal paid in cash / offline): from the later of today and the current end.
  // Not partner business — nothing is reported to the partner panel.
  if (cardYears !== undefined) {
    const years = Math.round(Number(cardYears));
    if (!(years >= 1 && years <= 5)) return Response.json({ error: "cardYears must be 1 to 5" }, { status: 400 });
    const r = await fetch(`${SUPA_URL}/rest/v1/rpc/admin_extend_card`, { method: "POST", headers: h, body: JSON.stringify({ p_user: id, p_years: years }) });
    if (!r.ok) return Response.json({ error: `Could not extend the V-Card: ${await r.text()}` }, { status: 400 });
    return Response.json({ ok: true, cardUntil: await r.json() });
  }
  // Shubhora's own account (owner, 20 Nov 2026): its Shubhora website introduces itself as the company, not as a partner
  // (api/me/shubhora-role). In app_metadata — a login cannot write that for itself. The admin PUT merges top-level keys.
  if (typeof official === "boolean") {
    if (g.me.franchise) return Response.json({ error: "Only Shubhora can mark the official account." }, { status: 403 });
    const r = await fetch(`${SUPA_URL}/auth/v1/admin/users/${id}`, { method: "PUT", headers: h, body: JSON.stringify({ app_metadata: { shubhora_official: official } }) });
    if (!r.ok) return Response.json({ error: "could not set the official mark" }, { status: 400 });
    return Response.json({ ok: true, official });
  }
  // Demo account (owner's call, 2 Oct 2026): the "Reset demo" pill appears in the app for this login, and it may wipe
  // itself back to fresh after every demo. The flag sits in user_metadata next to the name and mobile.
  if (typeof demo === "boolean") {
    const ur = await fetch(`${SUPA_URL}/auth/v1/admin/users/${id}`, { headers: h, cache: "no-store" });
    if (!ur.ok) return Response.json({ error: "user not found" }, { status: 404 });
    const u = (await ur.json()) as { user_metadata?: Record<string, unknown> };
    const md = { ...(u.user_metadata ?? {}) };
    if (demo) md.is_demo = true; else md.is_demo = null;   // null: user_metadata is merged, a missing key would stay
    const r = await fetch(`${SUPA_URL}/auth/v1/admin/users/${id}`, { method: "PUT", headers: h, body: JSON.stringify({ user_metadata: md }) });
    if (!r.ok) return Response.json({ error: "could not set the demo flag" }, { status: 400 });
    return Response.json({ ok: true, demo });
  }
  try {
    const patch: Record<string, unknown> = {};
    if (email) patch.email = email;
    if (password) patch.password = password;
    if (Object.keys(patch).length) {
      const r = await fetch(`${SUPA_URL}/auth/v1/admin/users/${id}`, {
        method: "PUT", headers: h, body: JSON.stringify(patch),
      });
      if (!r.ok) return Response.json({ error: (await r.json())?.msg ?? "update failed" }, { status: 400 });
    }
    // Suspend/reinstate every card this user owns — the public page, lead
    // capture and the WhatsApp bot all read the same `active` column, so
    // this is a real platform-wide kill switch, not a cosmetic flag.
    if (typeof suspend === "boolean") {
      const cr = await fetch(`${SUPA_URL}/rest/v1/cards?owner_id=eq.${id}&select=id`, { headers: h });
      const cards: { id: string }[] = cr.ok ? await cr.json() : [];
      await Promise.all(cards.map((c) =>
        fetch(`${SUPA_URL}/rest/v1/cards?id=eq.${c.id}`, {
          method: "PATCH", headers: h,
          body: JSON.stringify({ active: !suspend }),
        }),
      ));
    }
    // profiles.plan + plan_expires_at is what my_plan() reads, and my_plan() is what every paid screen asks —
    // AI Studio, Studio, WhatsApp, Analytics. Writing only cards.data.plan (below) left all of those locked, so a
    // plan given here did nothing. Both are written now: the profile decides access, the card carries the label.
    // The package (owner, 5 Nov 2026): website + V-Card for its months (12 by default); the Growth features get one month free when
    // the account has no running plan — the same as a paid website purchase on the site. Clearing the package leaves the plan alone.
    // 16 Nov 2026 (owner, the deck): the free Growth month comes with Website Premium only.
    if (pkg !== undefined) {
      const pm = Math.min(24, Math.max(1, Math.round(Number(body.packageMonths) || 12)));
      const until = new Date(); until.setMonth(until.getMonth() + pm);
      const note = String(body.packageNote ?? "").trim().slice(0, 500);
      const pr = await fetch(`${SUPA_URL}/rest/v1/profiles?id=eq.${id}`, {
        method: "PATCH", headers: { ...h, Prefer: "return=representation" },
        body: JSON.stringify(pkg ? { package: pkg, package_until: until.toISOString(), package_note: note } : { package: "", package_until: null, package_note: note }),
      });
      if (!pr.ok) return Response.json({ error: /package/.test(await pr.text()) ? "Run migration 0087 in Supabase (profile package)." : "Could not set the package." }, { status: 400 });
      if (pkg === "site_premium" && !plan) {
        const cur = ((await pr.json()) as { plan?: string; plan_expires_at?: string | null }[])[0];
        const running = cur?.plan && cur.plan !== "free" && cur.plan_expires_at && new Date(cur.plan_expires_at) > new Date();
        if (!running) {
          const free = new Date(); free.setMonth(free.getMonth() + 1);
          await fetch(`${SUPA_URL}/rest/v1/profiles?id=eq.${id}`, { method: "PATCH", headers: { ...h, Prefer: "return=minimal" }, body: JSON.stringify({ plan: "pro", plan_expires_at: free.toISOString(), plan_source: "admin" }) });
        }
      }
    }
    if (plan) {
      const paidMonths = Math.min(24, Math.max(1, Math.round(Number(months) || 1)));
      const until = new Date(); until.setMonth(until.getMonth() + paidMonths);
      const pr = await fetch(`${SUPA_URL}/rest/v1/profiles?id=eq.${id}`, {
        method: "PATCH", headers: { ...h, Prefer: "return=minimal" },
        body: JSON.stringify(plan === "free"
          ? { plan: "free", plan_expires_at: null, plan_source: "admin" }
          : { plan, plan_expires_at: until.toISOString(), plan_source: "admin" }),
      });
      if (!pr.ok) return Response.json({ error: `Could not set the plan: ${await pr.text()}` }, { status: 400 });
    }
    // The same plan on the user's cards (data.plan), which the public page and the WhatsApp bridge read.
    if (plan) {
      const cr = await fetch(`${SUPA_URL}/rest/v1/cards?owner_id=eq.${id}&select=id,data`, { headers: h });
      const cards: { id: string; data: Record<string, unknown> }[] = cr.ok ? await cr.json() : [];
      await Promise.all(cards.map((c) =>
        fetch(`${SUPA_URL}/rest/v1/cards?id=eq.${c.id}`, {
          method: "PATCH", headers: h,
          body: JSON.stringify({ data: { ...c.data, plan } }),
        }),
      ));
    }
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "failed" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const g = await requireAdmin(request, "users.delete", { sensitive: true }); if (!g.ok) return g.res;
  if (!serviceConfigured()) return Response.json({ error: "service key missing" }, { status: 400 });

  const { id } = (await request.json()) as { id?: string };
  if (!id) return Response.json({ error: "id required" }, { status: 400 });
  if (!(await userInScope(g.me, id))) return Response.json({ error: "That user is outside your scope." }, { status: 403 });
  const who = (await svc<{ full_name: string | null; username: string | null }[]>(`profiles?id=eq.${id}&select=full_name,username&limit=1`)).data?.[0];
  await audit(g.me, "user.delete", { type: "user", id, label: who ? `${who.full_name ?? ""} @${who.username ?? ""}` : "" }, request);

  try {
    const r = await fetch(`${SUPA_URL}/auth/v1/admin/users/${id}`, {
      method: "DELETE", headers: serviceHeaders(),
    });
    if (!r.ok) return Response.json({ error: "delete failed" }, { status: 400 });
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "failed" }, { status: 500 });
  }
}
