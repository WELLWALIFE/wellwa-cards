import "server-only";
// The owner's Google sign-ins for work other than a linked profile (table google_work, migration 0139): 'profile' = a login on which a
// Business Profile is being made, 'files' = the Forms and Sheets the app makes. google_accounts stays for a linked profile only:
// everything that posts to Google reads that one.
import { restAsService } from "@/lib/poster-server";
import { googleCreds, platformCreds, refreshTokens, type Creds } from "@/lib/google-server";

export type WorkKind = "profile" | "files";
export type WorkRow = { owner_id: string; kind: WorkKind; access_token: string; refresh_token: string; token_expires_at: string | null; status: "ok" | "reconnect"; data: Record<string, unknown> };
/** A profile is made with the owner's own Google client when they set one up, as linking does; files always with Shubhora's. */
export const workCreds = (ownerId: string, kind: WorkKind): Promise<Creds> => (kind === "profile" ? googleCreds(ownerId) : platformCreds());

/** null = no sign-in; "none" = the table is not there yet. */
export async function workRow(ownerId: string, kind: WorkKind): Promise<WorkRow | null | "none"> {
  const r = await restAsService<WorkRow[]>(`google_work?owner_id=eq.${ownerId}&kind=eq.${kind}&select=owner_id,kind,access_token,refresh_token,token_expires_at,status,data`);
  return Array.isArray(r.data) ? r.data[0] ?? null : "none";
}
export const patchWork = (ownerId: string, kind: WorkKind, patch: Record<string, unknown>) =>
  restAsService(`google_work?owner_id=eq.${ownerId}&kind=eq.${kind}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ ...patch, updated_at: new Date().toISOString() }) });
/** After Google sent the owner back: the sign-in is kept, what was made before stays known. */
export async function saveWork(ownerId: string, kind: WorkKind, t: { access_token: string; refresh_token?: string; expires_in: number }): Promise<boolean> {
  const old = await workRow(ownerId, kind);
  if (old === "none") return false;
  const row = { access_token: t.access_token, refresh_token: t.refresh_token ?? old?.refresh_token ?? "", token_expires_at: new Date(Date.now() + t.expires_in * 1000).toISOString(), status: "ok" };
  const r = old ? await patchWork(ownerId, kind, row) : await restAsService("google_work", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ owner_id: ownerId, kind, ...row }) });
  return r.ok;
}
export async function workToken(row: WorkRow): Promise<string> {
  if (row.access_token && (row.token_expires_at ? Date.parse(row.token_expires_at) : 0) - Date.now() > 60_000) return row.access_token;
  if (!row.refresh_token) throw new Error("Google needs to be reconnected.");
  try {
    const t = await refreshTokens(await workCreds(row.owner_id, row.kind), row.refresh_token);
    await patchWork(row.owner_id, row.kind, { access_token: t.access_token, token_expires_at: new Date(Date.now() + t.expires_in * 1000).toISOString(), status: "ok" });
    return t.access_token;
  } catch (e) { if (/invalid_grant|expired|revoked/i.test((e as Error).message)) await patchWork(row.owner_id, row.kind, { status: "reconnect" }); throw e; }
}
/** One call to a Google API; a refusal carries what Google said about each field, not only "invalid argument". */
export async function gcall<T>(url: string, token: string, method: "GET" | "POST" | "PATCH" = "GET", body?: unknown): Promise<T> {
  const r = await fetch(url, { method, headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined, cache: "no-store", signal: AbortSignal.timeout(25_000) });
  const j = await r.json().catch(() => ({}));
  if (r.ok) return j as T;
  type D = { fieldViolations?: { field?: string; description?: string }[]; errorDetails?: { field?: string; message?: string }[]; reason?: string; metadata?: Record<string, string> };
  const more = ((j.error?.details ?? []) as D[]).flatMap((d) => [...(d.fieldViolations ?? []).map((v) => `${v.field ?? ""} ${v.description ?? ""}`), ...(d.errorDetails ?? []).map((v) => `${v.field ?? ""} ${v.message ?? ""}`), ...(d.reason ? [`${d.reason} ${Object.values(d.metadata ?? {}).join(" ")}`] : [])]).join("; ");
  throw new Error([more, j.error?.message || `Google ${r.status}`].filter(Boolean).join(" · ").slice(0, 600));
}
