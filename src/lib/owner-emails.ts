// The platform owners' own addresses: where alarms are mailed, whose own account can't be deleted, and who becomes the first
// Super Admin of a new installation. NEVER let one in by this list alone: anybody can sign up with any address, unconfirmed.
// Who may open the admin panel stands in admin_users (lib/admin-v2.ts).
// ADMIN_EMAILS (comma separated) replaces the list on a server that wants a different one (server-only variable).
const fromEnv = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);

export const OWNER_EMAILS: readonly string[] = fromEnv.length ? fromEnv : ["wellwalife@gmail.com", "licuretech@gmail.com"];

export const isOwnerEmail = (email: string | null | undefined): boolean =>
  OWNER_EMAILS.includes(String(email ?? "").trim().toLowerCase());
