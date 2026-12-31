// Shared guard for the /api/admin/* routes. A call is allowed when it carries
// EITHER the super-admin password (x-admin-key) OR the Supabase access token of a
// login with an active Super Admin / Admin row (x-owner-token) — the panel
// unlocks both ways, so the APIs must accept both. An owner's e-mail address alone
// opens nothing: see mayBeFirst() in admin-v2.ts.

import { timingSafeEqual } from "node:crypto";
import { verifyAdminToken, type AdminScope } from "./admin-token";

export type { AdminScope };

import { identify as identifyV2, ownerSession, getSettings, audit as auditV2, type AuditTarget } from "./admin-v2";
import { sessionBlock } from "./admin-grants";
import { SUPA_URL, serviceHeaders, serviceConfigured } from "./service";
export { SUPA_URL, serviceHeaders, serviceConfigured };

/** What the x-admin-key header grants, and who it says is holding it. */
function keyHolder(request: Request): { scope: AdminScope; sub: string } | null {
  const sent = request.headers.get("x-admin-key") ?? "";
  const expected = process.env.SUPER_ADMIN_PASSWORD ?? "";
  // Constant-time compare: this key opens every /api/admin route (owner's review, 28 Sep 2026).
  const a = Buffer.from(sent), b = Buffer.from(expected);
  if (a.length > 0 && b.length > 0 && a.length === b.length && timingSafeEqual(a, b)) return { scope: "all", sub: "owner" };
  // Or a session token issued when someone came in from the associate admin. The owner's opens everything;
  // a Staff Admin member sent over to help a card holder carries scope "support" and opens only Live help.
  if (!sent.startsWith("v1.")) return null;
  return verifyAdminToken(sent, "session");
}

function passwordOk(request: Request): boolean {
  return keyHolder(request)?.scope === "all";
}

async function ownerTokenOk(request: Request): Promise<boolean> {
  return !!(request.headers.get("x-owner-token") ?? "") && (await ownerSession(request));
}

/** Synchronous password-only check (kept for simple routes). */
export function adminKeyOk(request: Request): boolean {
  return passwordOk(request);
}

/** Full check — password OR verified owner session. Prefer this.
 *  This stays FULL admin: a support-scoped staff session is not allowed through here, so every existing
 *  /api/admin route keeps meaning "the platform owner only". */
export async function adminAllowed(request: Request): Promise<boolean> {
  if (passwordOk(request)) return true;
  const owner = await ownerTokenOk(request);
  // Admin v2 (31 Oct 2026): a Super Admin or Admin login opens every legacy route too; finer roles only the routes
  // that check their rights with requireAdmin().
  const me = await identifyV2(request).catch(() => null);
  if (!owner && !(me && (me.role === "super_admin" || me.role === "admin"))) return false;
  // A login (not the emergency password, not a handoff) passes the same two tests requireAdmin() makes of it, and nothing more:
  // its 2-step code when it has 2-step set up (or the platform asks it of everyone), and its own password in place of the one it was
  // given (review, 31 Dec 2026: these routes let a login in before either). No identity for an owner's session cannot happen (the
  // owner test reads the same one); it is let through as before.
  if (me?.via === "session") {
    const enforce = await getSettings().then((s) => s.enforce_mfa).catch(() => false);
    if (sessionBlock(me, enforce)) return false;
  }
  return true;
}

/** One audit line from a route that asks adminAllowed() (it gets no identity back): who is found the same way; never throws. */
export async function auditFor(request: Request, action: string, t: AuditTarget = {}): Promise<void> {
  const me = await identifyV2(request).catch(() => null);
  await auditV2(me, action, t, request);
}

/** Who is calling and how much they may do: "all" for the owner, "support" for a Staff Admin member sent
 *  over for Live help, null for nobody. `sub` is the name the staff handoff was minted for — trust that over
 *  anything the browser sends, so a staff member cannot help under someone else's name. */
export async function adminIdentity(request: Request): Promise<{ scope: AdminScope; sub: string } | null> {
  const fromKey = keyHolder(request);
  if (fromKey?.scope === "all") return fromKey;
  if (await ownerTokenOk(request)) return { scope: "all", sub: "owner" };
  const me = await identifyV2(request).catch(() => null);
  if (me && (me.role === "super_admin" || me.role === "admin")) return { scope: "all", sub: me.email || me.name };
  if (me && me.rights.includes("support.live")) return { scope: "support", sub: me.name || me.email };
  return fromKey;                                  // support-scoped, or null
}

export async function adminScope(request: Request): Promise<AdminScope | null> {
  return (await adminIdentity(request))?.scope ?? null;
}

/** A route an owner may use and a support-scoped staff member may use too. */
export async function adminAllowedFor(request: Request, need: AdminScope): Promise<boolean> {
  const have = await adminScope(request);
  return have === "all" || have === need;
}
