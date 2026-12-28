// Server-to-server calls into the partner panel (a separate app on the same VPS). Signed with LINK_SECRET —
// the same secret the panel uses for its calls into us (/api/link). Never imported by client code.
import crypto from "node:crypto";
import { SUPA_URL, serviceHeaders } from "@/lib/admin-guard";
import { kindOf, type AccountKind } from "@/lib/account-kind";

const URL_ = () => process.env.PARTNER_LINK_IN_URL || "http://127.0.0.1:3002/partners/api/link-in";
export const partnerLinked = () => !!process.env.LINK_SECRET;

export type PartnerSummary = { code: string; username: string | null; status: "red" | "green"; subValidUntil: string | null; team: number; teamGreen: number; teamToday?: number; directs: number; walletPaise: number | null; renewalsDue: number };

export async function partnerCall<T = Record<string, unknown>>(action: string, body: Record<string, unknown>, timeoutMs = 8000): Promise<{ ok: boolean; status: number; data: T & { error?: string } }> {
  const secret = process.env.LINK_SECRET ?? "";
  if (!secret) return { ok: false, status: 503, data: { error: "partner panel not linked" } as T & { error?: string } };
  // `action` and `ts` come last on purpose: a caller that spreads user-supplied fields into `body` can never replace them.
  const raw = JSON.stringify({ ...body, action, ts: Date.now() });
  const sig = crypto.createHmac("sha256", secret).update(raw).digest("hex");
  try {
    const r = await fetch(URL_(), { method: "POST", headers: { "content-type": "application/json", "x-link-signature": sig }, body: raw, cache: "no-store", signal: AbortSignal.timeout(timeoutMs) });
    const data = (await r.json().catch(() => ({}))) as T & { error?: string };
    return { ok: r.ok, status: r.status, data };
  } catch (e) {
    return { ok: false, status: 0, data: { error: String((e as Error).message ?? e).slice(0, 120) } as T & { error?: string } };
  }
}

/* ---------- the account ↔ partner record ---------- */

/** The account's partner record, when there is one, gets the new password too, so the old one stops working there as well. Best effort: it
 *  never fails the person's own change. (404 = no partner record, nothing to keep in step.) */
export async function syncPartnerPassword(userId: string, password: string, where: string): Promise<void> {
  if (!partnerLinked()) return;
  const r = await partnerCall("password_sync", { suiteUserId: userId, password }, 6000);
  if (!r.ok && r.status !== 404) console.error(`[${where}] partner password not synced`, userId, r.status, r.data.error);
}

/** Name, mobile and email as the account knows them — for the partner record. */
export async function accountIdentity(userId: string): Promise<{ name: string; mobile: string; email: string; meta: Record<string, unknown>; kind: AccountKind }> {
  const r = await fetch(`${SUPA_URL}/auth/v1/admin/users/${userId}`, { headers: serviceHeaders(), cache: "no-store" });
  const u = r.ok ? await r.json() : {};
  const md = (u.user_metadata ?? {}) as Record<string, unknown>;
  const email = String(u.email ?? "");
  const phoneEmail = /@phone\./.test(email) ? email.split("@")[0] : "";
  const mobile = String(md.phone ?? u.phone ?? phoneEmail ?? "").replace(/\D/g, "").slice(-10);
  let name = String(md.display_name ?? md.full_name ?? md.name ?? "").trim();
  if (!name) {
    const pr = await fetch(`${SUPA_URL}/rest/v1/poster_profiles?user_id=eq.${userId}&is_default=eq.true&select=name&limit=1`, { headers: serviceHeaders(), cache: "no-store" });
    name = String(((pr.ok ? await pr.json() : [])[0] ?? {}).name ?? "").trim();
  }
  return { name: name || "Shubhora member", mobile: mobile.length === 10 ? mobile : "", email: /@phone\./.test(email) ? "" : email, meta: md, kind: kindOf(u.app_metadata) };
}

/** Register (or re-find) the account's partner ID and remember its code on the account, so the app's partner
 *  buttons (Me page, "Pay in partner panel") know this person is a partner. Never throws. */
export async function registerPartner(userId: string, username: string | null, referredBy: string | null, introducerHandle?: string | null, leg?: "L" | "R"): Promise<{ ok: boolean; code?: string; status?: string; error?: string }> {
  if (!partnerLinked()) return { ok: false, error: "not linked" };
  const me = await accountIdentity(userId);
  // A consumer or a pending account never gets a partner ID (it is made by the admin, with a sponsor and a place).
  if (me.kind !== "partner") return { ok: false, error: "not a partner account" };
  // `introducerHandle`: an older partner's SH code (no account username yet) — the panel resolves it itself.
  const r = await partnerCall<{ code?: string; username?: string | null; status?: string }>("register", {
    suiteUserId: userId, username, name: me.name, mobile: me.mobile || undefined, email: me.email || undefined,
    dob: typeof me.meta.dob === "string" ? me.meta.dob : undefined, gender: typeof me.meta.gender === "string" ? me.meta.gender : undefined,
    // No sponsor passed in: the one the sign-up link named (kept on the account) - never silently "under the company" when one is known.
    introducerSuiteUserId: referredBy ?? undefined, introducer: introducerHandle || (!referredBy && typeof me.meta.introduced_by === "string" ? me.meta.introduced_by.trim().slice(0, 40) : "") || undefined,
    // the side the link asked for (partner panel's left / right links); a retry without it reads the sign-up's choice
    leg: leg ?? (me.meta.introduced_leg === "L" || me.meta.introduced_leg === "R" ? me.meta.introduced_leg : undefined),
  });
  if (!r.ok) { console.error("[partner] register failed", r.status, r.data.error); return { ok: false, error: r.data.error }; }
  if (r.data.code && me.meta.associate_id !== r.data.code) {
    await fetch(`${SUPA_URL}/auth/v1/admin/users/${userId}`, { method: "PUT", headers: serviceHeaders(), body: JSON.stringify({ user_metadata: { ...me.meta, associate_id: r.data.code } }) }).catch(() => undefined);
  }
  return { ok: true, code: r.data.code, status: r.data.status };
}

/** A subscription paid inside the app: tell the partner panel so the ID turns green and the team earns.
 *  An account without a partner record yet is registered first (under the company when no introducer is known). */
export async function reportPaidToPartner(userId: string, p: { totalPaise: number; tier: string; ref: string }): Promise<{ ok: boolean; error?: string }> {
  if (!partnerLinked()) return { ok: false, error: "not linked" };
  // A consumer's payment is the company's own revenue: nothing goes to the partner panel and nobody is paid on it.
  if ((await accountIdentity(userId)).kind !== "partner") return { ok: true };
  let r = await partnerCall<{ ok?: boolean }>("paid", { suiteUserId: userId, totalPaise: p.totalPaise, tier: p.tier, ref: p.ref });
  if (r.status === 404) {
    const pr = await fetch(`${SUPA_URL}/rest/v1/profiles?id=eq.${userId}&select=username,referred_by&limit=1`, { headers: serviceHeaders(), cache: "no-store" });
    const prof = ((pr.ok ? await pr.json() : [])[0] ?? {}) as { username?: string | null; referred_by?: string | null };
    const reg = await registerPartner(userId, prof.username ?? null, prof.referred_by ?? null);
    if (reg.ok) r = await partnerCall<{ ok?: boolean }>("paid", { suiteUserId: userId, totalPaise: p.totalPaise, tier: p.tier, ref: p.ref });
  }
  if (!r.ok) console.error("[partner] paid not recorded", userId, p.ref, r.status, r.data.error);
  return { ok: r.ok, error: r.ok ? undefined : r.data.error };
}


/** The admin makes an account a partner (owner, 17 Oct 2026): a partner ID with the sponsor and the place the admin chose, tied to the account.
 *  The caller has already marked the account a partner. Strict: an unknown sponsor or place is an error, never "under the company". */
export async function makePartnerId(userId: string, o: { sponsor: string; leg: "L" | "R"; parent?: string }): Promise<{ ok: boolean; code?: string; error?: string }> {
  if (!partnerLinked()) return { ok: false, error: "partner panel not linked" };
  const me = await accountIdentity(userId);
  const pr = await fetch(`${SUPA_URL}/rest/v1/profiles?id=eq.${userId}&select=username&limit=1`, { headers: serviceHeaders(), cache: "no-store" });
  const username = String(((pr.ok ? await pr.json() : [])[0] ?? {}).username ?? "") || null;
  const r = await partnerCall<{ code?: string; error?: string }>("register", {
    suiteUserId: userId, username, name: me.name, mobile: me.mobile || undefined, email: me.email || undefined,
    dob: typeof me.meta.dob === "string" ? me.meta.dob : undefined, gender: typeof me.meta.gender === "string" ? me.meta.gender : undefined,
    introducer: o.sponsor, leg: o.leg, parent: o.parent || undefined, strict: true,
  });
  if (!r.ok || !r.data.code) return { ok: false, error: r.data.error ?? `partner panel answered ${r.status}` };
  if (me.meta.associate_id !== r.data.code) {
    await fetch(`${SUPA_URL}/auth/v1/admin/users/${userId}`, { method: "PUT", headers: serviceHeaders(), body: JSON.stringify({ user_metadata: { ...me.meta, associate_id: r.data.code } }) }).catch(() => undefined);
  }
  return { ok: true, code: r.data.code };
}
