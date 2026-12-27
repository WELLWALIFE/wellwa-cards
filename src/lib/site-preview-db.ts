import "server-only";
// The site_previews table (migration 0117), read by the service role only. A small module of its own so the order state
// (lib/site-order-server.ts) and the preview's own server part (lib/site-preview-server.ts) both read it without importing each other.
// Before the migration every read answers "not ready" and the preview is simply not offered.
import { restAsService } from "@/lib/poster-server";
import type { SitePkg } from "@/lib/site-order";

export type PreviewBuilt = { card?: Record<string, unknown> & { site?: Record<string, unknown> }; looks?: unknown[]; /** Made from a template (lib/template-preview-server.ts): which design of how many. */ template?: { key: string; n: number; of: number } };
export type PreviewRow = {
  user_id: string; token: string; mobile: string; biz_phone: string; franchise_id: string | null; ip: string; plan: SitePkg;
  tries: number; created_at: string; built_at: string | null; until: string | null; paid_at: string | null;
  reminders: number; last_reminded_at: string | null; last_error: string;
  design?: { key: string; n: number; of: number } | null;
};
/** Every column but the made website (kept out of the lists and the order state: it is large). */
export const PREVIEW_COLS = "user_id,token,mobile,biz_phone,franchise_id,ip,plan,tries,created_at,built_at,until,paid_at,reminders,last_reminded_at,last_error,design:data->template";

/** The account's preview row; `ready: false` when the table is not there yet (migration 0117 not run). */
export async function previewRowOf(uid: string): Promise<{ ready: boolean; row: PreviewRow | null }> {
  if (!/^[0-9a-f-]{36}$/i.test(uid)) return { ready: false, row: null };
  const r = await restAsService<PreviewRow[]>(`site_previews?user_id=eq.${uid}&select=${PREVIEW_COLS}&limit=1`).catch(() => null);
  if (!r?.ok || !Array.isArray(r.data)) return { ready: false, row: null };
  return { ready: true, row: r.data[0] ?? null };
}

/** The made website of a preview (the build's card and looks), or null. */
export async function previewBuiltOf(uid: string): Promise<PreviewBuilt | null> {
  const r = await restAsService<{ data: PreviewBuilt | null }[]>(`site_previews?user_id=eq.${uid}&select=data&limit=1`).catch(() => null);
  const d = r?.ok && Array.isArray(r.data) ? r.data[0]?.data : null;
  return d && typeof d === "object" && d.card ? d : null;
}

/** /preview/<token>'s row. */
export async function previewRowByToken(token: string): Promise<PreviewRow | null> {
  if (!/^[A-Za-z0-9_-]{24,64}$/.test(token)) return null;
  const r = await restAsService<PreviewRow[]>(`site_previews?token=eq.${encodeURIComponent(token)}&select=${PREVIEW_COLS}&limit=1`).catch(() => null);
  return r?.ok && Array.isArray(r.data) ? r.data[0] ?? null : null;
}
