// Pure rules for the admin panel's writes (no database, no network — src/lib/admin-grants.test.mjs runs them):
//   userPatchPlan(body)   → which rights a PATCH /api/admin/users body needs (ALL of them), and one truthful audit line per change in it
//   grantProblem(...)     → why this caller may not give that role / those rights to a staff login (null = may)
//   selfChange(...)       → does a staff PATCH change the caller's own role or rights
import type { Right, Role } from "./admin-rights";

export type UserPatchBody = {
  email?: unknown; password?: unknown; plan?: unknown; months?: unknown; suspend?: unknown; cardYears?: unknown; demo?: unknown; mobile?: unknown; official?: unknown;
  package?: unknown; packageMonths?: unknown; packageNote?: unknown;
};
export type UserPatchPlan =
  | { error: string }
  | { needs: Right[][]; sensitive: boolean; planChange: boolean; audits: { action: string; after: Record<string, unknown> | null }[] };

/** The route applies EVERY field in the body, so the caller must hold the right for every one of them (review, 31 Dec 2026: the right was
 *  picked from one field — a plan-only login could send a password with a plan). `needs`: every entry must be met; an entry is met by any
 *  one of its rights. Mobile, V-Card years, the demo mark and the official mark are each done alone by the route (it answers right after):
 *  with anything else in the body the rest would be dropped without a word, so a mixed body is refused. */
export function userPatchPlan(body: UserPatchBody): UserPatchPlan {
  const has = {
    plan: !!body.plan, pkg: typeof body.package === "string", cardYears: body.cardYears !== undefined,
    suspend: typeof body.suspend === "boolean", mobile: body.mobile !== undefined, demo: typeof body.demo === "boolean",
    official: typeof body.official === "boolean", email: !!body.email, password: !!body.password,
  };
  const alone = [has.mobile, has.cardYears, has.official, has.demo].filter(Boolean).length;
  const together = has.plan || has.pkg || has.suspend || has.email || has.password;
  if (alone > 1 || (alone === 1 && together)) return { error: "Send the mobile, the V-Card years, the demo mark or the official mark alone, not with another change." };
  const planChange = has.plan || has.pkg || has.cardYears;
  const edit = has.email || has.password || has.mobile || has.demo || has.official;
  const needs: Right[][] = [];
  if (planChange) needs.push(["users.plan", "franchises.view"]);   // franchises.view: a franchise that may activate plans (the route checks that)
  if (has.suspend) needs.push(["users.block"]);
  if (edit || !needs.length) needs.push(["users.edit"]);
  const audits: { action: string; after: Record<string, unknown> | null }[] = [];
  if (has.pkg) audits.push({ action: "user.package", after: { package: body.package, packageMonths: body.packageMonths ?? null, packageNote: body.packageNote ?? "" } });
  if (has.plan) audits.push({ action: "user.plan", after: { plan: body.plan, months: body.months ?? null } });
  if (has.cardYears) audits.push({ action: "user.card_years", after: { cardYears: body.cardYears } });
  if (has.suspend) audits.push({ action: body.suspend ? "user.block" : "user.unblock", after: { suspend: body.suspend } });
  if (has.mobile) audits.push({ action: "user.mobile", after: { mobile: body.mobile } });
  if (has.demo) audits.push({ action: "user.demo", after: { demo: body.demo } });
  if (has.official) audits.push({ action: "user.official", after: { official: body.official } });
  if (has.email) audits.push({ action: "user.email", after: { email: body.email } });
  if (has.password) audits.push({ action: "user.password", after: null });   // the password itself is never written down
  if (!audits.length) audits.push({ action: "user.edit", after: null });
  return { needs, sensitive: has.suspend || has.password || has.email, planChange, audits };
}
/** The entries of `needs` this login does not meet. */
export const unmetNeeds = (rights: readonly string[], needs: Right[][]): Right[][] => needs.filter((n) => !n.some((r) => rights.includes(r)));

type Holder = { role: Role; rights: readonly Right[] };
/** May `caller` make a staff login `after` out of `before` (null = a new login)? A Super Admin may do anything here. Anyone else gives
 *  only rights they hold themselves (rights the person already had may stay), never Super Admin, and Admin only when they are an Admin:
 *  an Admin row opens the older /api/admin routes whatever its ticks say. Returns the reason, or null. */
export function grantProblem(caller: Holder, before: Holder | null, after: Holder): string | null {
  if (caller.role === "super_admin") return null;
  if (after.role === "super_admin" && before?.role !== "super_admin") return "Only a Super Admin can make a Super Admin.";
  if (after.role === "admin" && before?.role !== "admin" && caller.role !== "admin") return "Only a Super Admin or an Admin can make an Admin.";
  const had = before?.rights ?? [];
  const extra = after.rights.filter((r) => !had.includes(r) && !caller.rights.includes(r));
  return extra.length ? `You cannot give a right you do not have yourself (${extra.join(", ")}). Ask the Super Admin.` : null;
}
const sameSet = (a: readonly string[], b: readonly string[]) => { const x = new Set(a), y = new Set(b); return x.size === y.size && [...x].every((v) => y.has(v)); };
/** Does the change touch the role or the rights? (The page sends both with every save, so only a real difference counts.) */
export function selfChange(before: Holder, after: { role?: Role; rights?: readonly Right[] }): boolean {
  if (after.role !== undefined && after.role !== before.role) return true;
  return after.rights !== undefined && !sameSet(after.rights, before.rights);
}

/** Why a LOGIN (a session, not the emergency password or a handoff) may not go on yet: the same two tests requireAdmin() makes before it
 *  looks at any right. "mfa": 2-step is asked of this login (it has it set up, or the platform asks it of everyone) and the code was not
 *  entered this session. "password": it still has the password it was given. null = may go on. `enforceMfa`: admin_settings.enforce_mfa. */
export function sessionBlock(me: { via: string; mfaEnrolled: boolean; aal: string; mustChangePassword: boolean }, enforceMfa: boolean): "mfa" | "password" | null {
  if (me.via !== "session") return null;
  if ((enforceMfa || me.mfaEnrolled) && me.aal !== "aal2") return "mfa";
  return me.mustChangePassword ? "password" : null;
}
