// "Delete my account" (Google Play asks for it inside the app) — the part that decides and does it. The route
// (src/app/api/account/delete/route.ts) proves who is asking and hands in the outside services; nothing here reads a request, so the
// id that goes is always the one the route got from the login itself.
//
// Never deleted from here (the person is sent to support instead):
//   a staff login · the demo account · the company's own account · an admin / super-admin · a franchise owner or franchise login ·
//   a white-label brand's admin · a partner ID that has people under it or money in its wallet (or whose wallet cannot be read).
//
// Order of work, so that a failure never leaves a half-deleted account that still pays:
//   1. the monthly autopay is stopped. If that fails nothing is deleted (a deleted account must never be debited again).
//   2. what will be needed afterwards is read (the cards' links, the staff logins, the payment references).
//   3. the login itself is deleted. profiles.id → auth.users ON DELETE CASCADE, and every owner_id / user_id table points at profiles
//      (or auth.users) ON DELETE CASCADE, so the cards, website, customers, chats, bills, posters, plan and credits go with it.
//   4. what the database would have KEPT is removed by hand: see LEFT_BEHIND below, the staff logins (accounts of their own), the
//      WhatsApp links on the bridge, the partner record when the partner panel agrees.
//   5. one line in audit_log (no name, no number): the id, when, and the payment references, because invoices must outlive the account.
// Not done here, because nothing in the app can do it yet (reported to the owner): the files in storage (media/poster|crm|ai-media|quotes/<id>/,
// biz-docs/<id>/, the poster pictures on the server's disk) and the bridge's folder for this account (it only knows "log out").
import { forgetGood } from "@/lib/last-good";
import { SUPA_URL, serviceHeaders, svc } from "@/lib/service";

export type AuthUser = {
  id: string; email?: string | null;
  app_metadata?: Record<string, unknown> | null; user_metadata?: Record<string, unknown> | null;
  identities?: { provider?: string }[] | null;
};

/** Why an account cannot delete itself. `busy` = we could not find out right now (nothing is deleted on a guess). */
export type BlockCode = "staff" | "demo" | "official" | "admin" | "franchise" | "brand" | "partner" | "busy";
export type PartnerAnswer = { status: number; data: { code?: string; team?: number; directs?: number; walletPaise?: number | null } | null };

/** The outside services, handed in by the route (and by a stand-in in the test). */
export type Hands = {
  /** null = this server has no partner panel at all. status 404 = this account has no partner record. */
  partnerSummary: (id: string) => Promise<PartnerAnswer | null>;
  /** Stops a running monthly debit. ok:false = it could not be stopped. had = there was one. */
  cancelAutopay: (id: string) => Promise<{ ok: boolean; had: boolean }>;
  /** The WhatsApp link on the bridge ("manager" = the AI Manager's own number). Best effort. */
  bridgeLogout: (id: string, line?: "manager") => Promise<boolean>;
  /** The partner record: removed when the panel allows, else untied from this login. Returns what happened, in a word. */
  partnerRemove: (code: string, id: string) => Promise<string>;
  /** The website build still running for this account. */
  forgetJob: (id: string) => Promise<void>;
  isOwnerEmail: (email: string | null | undefined) => boolean;
};

/** Rows the database keeps when the login goes (no foreign key, or ON DELETE SET NULL) and that are about this account. */
export const LEFT_BEHIND: [string, string][] = [
  ["kit_look_events", "owner_id"],   // which website looks this owner kept or took back (no foreign key)
  ["wa_onboard", "user_id"],         // the "Hi on WhatsApp" set-up chat: the number and everything collected (SET NULL)
  ["google_checks", "user_id"],      // free Google checks asked while signed in, with the phone typed (SET NULL)
];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Does this login have a password to ask for? A Google-only login has none: it types DELETE only. */
export function needsPassword(u: AuthUser): boolean {
  const providers = (u.identities ?? []).map((i) => String(i?.provider ?? "")).filter(Boolean);
  if (!providers.length) return !!u.email;          // an old row without identities: it signed up with a password
  return providers.includes("email");
}

/** What the login's own record says, without asking anybody. */
export function blockFromLogin(u: AuthUser, isOwnerEmail: (e: string | null | undefined) => boolean): BlockCode | null {
  if (u.app_metadata?.staff_owner) return "staff";
  if (u.user_metadata?.is_demo === true) return "demo";
  if (u.app_metadata?.shubhora_official === true) return "official";
  if (isOwnerEmail(u.email)) return "admin";
  return null;
}

/** What the partner panel says about this ID. A wallet that is hidden (null) counts as money: we do not guess. */
export function blockFromPartner(p: PartnerAnswer | null): BlockCode | null {
  if (!p) return null;                               // no partner panel on this server
  if (p.status === 404) return null;                 // no partner record
  if (p.status < 200 || p.status >= 300 || !p.data) return "busy";
  const { team = 0, directs = 0, walletPaise } = p.data;
  if (Number(team) > 0 || Number(directs) > 0) return "partner";
  if (walletPaise === null || walletPaise === undefined || Number(walletPaise) > 0) return "partner";
  return null;
}

/** May this account delete itself? Reads the admin list, the franchises, the brand admins and the partner panel. */
export async function deleteBlock(u: AuthUser, hands: Pick<Hands, "partnerSummary" | "isOwnerEmail">): Promise<{ code: BlockCode | null; partnerCode: string }> {
  const own = blockFromLogin(u, hands.isOwnerEmail);
  if (own) return { code: own, partnerCode: "" };
  if (!UUID.test(u.id)) return { code: "busy", partnerCode: "" };
  // 404 = that table is not in this database: nobody can be in it. Any other failure: we do not know, so nothing is deleted.
  const has = async (q: string): Promise<boolean | null> => {
    const r = await svc<unknown[]>(q).catch(() => null);
    if (!r) return null;
    if (r.status === 404) return false;
    return r.ok && Array.isArray(r.data) ? r.data.length > 0 : null;
  };
  const admin = await has(`admin_users?id=eq.${u.id}&select=id&limit=1`);
  if (admin === null) return { code: "busy", partnerCode: "" };
  if (admin) return { code: "admin", partnerCode: "" };
  const fr = await has(`franchises?owner_user_id=eq.${u.id}&select=id&limit=1`);
  if (fr === null) return { code: "busy", partnerCode: "" };
  if (fr) return { code: "franchise", partnerCode: "" };
  const brand = await has(`brand_admins?user_id=eq.${u.id}&select=brand_id&limit=1`);
  if (brand === null) return { code: "busy", partnerCode: "" };
  if (brand) return { code: "brand", partnerCode: "" };
  const p = await hands.partnerSummary(u.id).catch(() => ({ status: 0, data: null }) as PartnerAnswer);
  return { code: blockFromPartner(p), partnerCode: p && p.status >= 200 && p.status < 300 ? String(p.data?.code ?? "") : "" };
}

export type DeleteResult =
  | { ok: true; done: Record<string, number | string> }
  | { ok: false; why: "blocked"; code: BlockCode }
  | { ok: false; why: "autopay" | "login" };

async function removeRows(q: string): Promise<number | string> {
  const r = await svc<unknown[]>(q, { method: "DELETE", headers: { Prefer: "return=representation" } }).catch(() => null);
  if (!r) return "failed";
  if (r.status === 404) return 0;
  return r.ok ? (Array.isArray(r.data) ? r.data.length : 0) : `failed ${r.status}`;
}

/** Deletes the account `u.id`. The caller has already proved that the request comes from this login (DELETE typed, password checked). */
export async function deleteAccount(u: AuthUser, hands: Hands, when: Date = new Date()): Promise<DeleteResult> {
  const id = u.id;
  const block = await deleteBlock(u, hands);
  if (block.code) return { ok: false, why: "blocked", code: block.code };
  const done: Record<string, number | string> = {};

  // 1. no debit after the account is gone
  const pay = await hands.cancelAutopay(id).catch(() => ({ ok: false, had: true }));
  if (!pay.ok) return { ok: false, why: "autopay" };
  if (pay.had) done.autopay = "stopped";

  // 2. read what is needed after the login is gone
  const cards = await svc<{ username: string | null }[]>(`cards?owner_id=eq.${id}&select=username`).catch(() => null);
  const slugs = (Array.isArray(cards?.data) ? cards!.data! : []).map((c) => String(c.username ?? "").replace(/[^a-z0-9_.-]/gi, "")).filter(Boolean);
  const staffIds = new Set<string>();
  const sp = await svc<{ id: string }[]>(`profiles?staff_of=eq.${id}&select=id`).catch(() => null);
  for (const r of Array.isArray(sp?.data) ? sp!.data! : []) if (UUID.test(r.id)) staffIds.add(r.id);
  const sa = await svc<{ agent_user_id: string | null }[]>(`crm_agents?owner_id=eq.${id}&tasks=not.is.null&agent_user_id=not.is.null&select=agent_user_id`).catch(() => null);
  for (const r of Array.isArray(sa?.data) ? sa!.data! : []) if (r.agent_user_id && UUID.test(r.agent_user_id)) staffIds.add(r.agent_user_id);
  staffIds.delete(id);
  const paid = await svc<{ provider_ref: string | null; amount: number | null; created_at: string | null; plan: string | null }[]>(`subscriptions?owner_id=eq.${id}&select=provider_ref,amount,created_at,plan&order=created_at.desc&limit=200`).catch(() => null);
  const trail = (Array.isArray(paid?.data) ? paid!.data! : []).filter((p) => p.provider_ref).map((p) => ({ ref: p.provider_ref, paise: p.amount, at: p.created_at, plan: p.plan }));

  await hands.forgetJob(id).catch(() => undefined);
  // The WhatsApp numbers are logged out while the account still exists (the bridge may ask about it).
  if (await hands.bridgeLogout(id).catch(() => false)) done.whatsapp = "logged out";
  if (await hands.bridgeLogout(id, "manager").catch(() => false)) done.manager_whatsapp = "logged out";

  // 3. the login. Everything that points at it goes with it.
  const del = await fetch(`${SUPA_URL}/auth/v1/admin/users/${id}`, { method: "DELETE", headers: serviceHeaders(), cache: "no-store" }).catch(() => null);
  if (!del || (!del.ok && del.status !== 404)) {
    console.error("[account-delete] the login could not be deleted", id, del?.status ?? "no answer");
    return { ok: false, why: "login" };
  }
  done.login = "deleted";

  // 4. what the database keeps by itself
  let staff = 0;
  for (const sid of staffIds) {
    // Only a login whose own record names this business: the team row alone is not proof (the owner can write to it).
    const r = await fetch(`${SUPA_URL}/auth/v1/admin/users/${sid}`, { headers: serviceHeaders(), cache: "no-store" }).catch(() => null);
    const s = r?.ok ? ((await r.json().catch(() => ({}))) as AuthUser) : null;
    if (s?.app_metadata?.staff_owner !== id) continue;
    const d = await fetch(`${SUPA_URL}/auth/v1/admin/users/${sid}`, { method: "DELETE", headers: serviceHeaders(), cache: "no-store" }).catch(() => null);
    if (d?.ok) staff++; else done.staff_logins_failed = (Number(done.staff_logins_failed) || 0) + 1;
  }
  if (staff) done.staff_logins = staff;
  if (slugs.length) {
    const list = slugs.map((s) => `"${s}"`).join(",");
    await forgetGood(slugs.flatMap((s) => [`card:${s}`, `domain:${s}`]));
    for (const t of ["card_events", "card_translations"]) { const n = await removeRows(`${t}?username=in.(${list})`); if (n) done[t] = n; }
  }
  for (const [table, col] of LEFT_BEHIND) { const n = await removeRows(`${table}?${col}=eq.${id}`); if (n) done[table] = n; }
  if (block.partnerCode) done.partner_record = await hands.partnerRemove(block.partnerCode, id).catch(() => "not reached");

  // 5. one line that outlives the account: who (the id only), when, and the payment references.
  const row = {
    actor_id: id, actor_role: "user", action: "account.delete", target_type: "user", target_id: id,
    before: { payments: trail }, after: done, note: `self-delete ${when.toISOString()}`,
  };
  const a = await svc("audit_log", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify(row) }).catch(() => null);
  if (!a?.ok) console.log(`[account-delete] ${id} ${when.toISOString()}`);
  return { ok: true, done };
}
