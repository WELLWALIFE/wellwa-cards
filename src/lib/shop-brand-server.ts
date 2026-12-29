// What the sticker pack and the jingle need of a shop, in one read: its default poster profile (name, logo, colours, trade, language)
// and the media bucket (list, upload, public address). Server only; shared by api/poster/stickers and api/poster/jingle.
import { SUPA_URL, serviceHeaders } from "@/lib/admin-guard";
import { restAsUser } from "@/lib/poster-server";
import { categoryOf } from "@/lib/poster-categories";

export type ShopBrand = { profileId: string; name: string; tagline: string; logo_url: string; lang: string; city: string; category: string; categoryName: string; group: string; accent: string; palette: string[]; usps: string[] };
type Row = { id: string; name: string; tagline: string | null; logo_url: string | null; lang: string | null; city: string | null; category: string | null; layout: Record<string, unknown> | null };
const HEX6 = /^#[0-9a-f]{6}$/i;

/** The caller's default profile (or the newest), read as the caller (RLS). Null when there is none yet. */
export async function shopBrand(token: string, userId: string): Promise<ShopBrand | null> {
  const r = await restAsUser<Row[]>(token, `poster_profiles?user_id=eq.${userId}&select=id,name,tagline,logo_url,lang,city,category,layout&order=is_default.desc,updated_at.desc&limit=1`).catch(() => null);
  const p = r?.data?.[0];
  if (!p) return null;
  const L = p.layout ?? {}, cat = categoryOf(p.category ?? "");
  const palette = (Array.isArray(L.palette) ? L.palette : []).map(String).filter((h) => HEX6.test(h)).slice(0, 3);
  const accent = HEX6.test(String(L.accent ?? "")) ? String(L.accent) : palette[0] || cat?.accent || "";
  return {
    profileId: p.id, name: p.name || "", tagline: p.tagline ?? "", logo_url: p.logo_url ?? "", lang: p.lang || "hi", city: p.city ?? "", category: p.category ?? "",
    categoryName: cat ? (p.lang === "en" ? cat.en : cat.hi) : "", group: cat?.group ?? "", accent, palette,
    usps: (Array.isArray(L.usps) ? L.usps : []).map((u) => (typeof u === "string" ? u.trim() : "")).filter(Boolean).slice(0, 4),
  };
}

export const mediaUrl = (key: string) => `${SUPA_URL}/storage/v1/object/public/media/${key}`;
export type MediaFile = { name: string; created_at: string; updated_at: string; size: number };
/** The files under a prefix of the media bucket, newest first. */
export async function listMedia(prefix: string, limit = 100): Promise<MediaFile[]> {
  const r = await fetch(`${SUPA_URL}/storage/v1/object/list/media`, { method: "POST", headers: serviceHeaders(), body: JSON.stringify({ prefix, limit, offset: 0, sortBy: { column: "created_at", order: "desc" } }), cache: "no-store" }).catch(() => null);
  if (!r?.ok) return [];
  const rows = (await r.json().catch(() => [])) as { name: string; created_at?: string; updated_at?: string; metadata?: { size?: number } }[];
  return rows.filter((f) => f.name && !f.name.endsWith("/")).map((f) => ({ name: f.name, created_at: f.created_at ?? "", updated_at: f.updated_at ?? f.created_at ?? "", size: Number(f.metadata?.size) || 0 }));
}
/** Writes bytes at a key (over an older file of the same name); the public address, or "" when the bucket refused. */
export async function uploadMedia(key: string, bytes: Uint8Array, contentType: string, cache = "max-age=31536000"): Promise<string> {
  const r = await fetch(`${SUPA_URL}/storage/v1/object/media/${key}`, { method: "POST", headers: { ...serviceHeaders(), "Content-Type": contentType, "x-upsert": "true", "Cache-Control": cache }, body: new Uint8Array(bytes) as BodyInit }).catch(() => null);
  return r?.ok ? mediaUrl(key) : "";
}
/** Reads a file of our own bucket (a logo), or null. */
export async function readOwnMedia(url: string, userId: string, maxBytes = 4 * 1024 * 1024): Promise<Buffer | null> {
  if (!/^https?:\/\//.test(url) || !url.includes(`/media/poster/${userId}/`)) return null;
  const r = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(15_000) }).catch(() => null);
  if (!r?.ok) return null;
  const b = Buffer.from(await r.arrayBuffer());
  return b.length && b.length <= maxBytes ? b : null;
}
/** The caller's credit balance (rpc my_credits), or null when it could not be read. */
export async function myCredits(token: string): Promise<number | null> {
  const r = await restAsUser<number>(token, "rpc/my_credits", { method: "POST", body: "{}" }).catch(() => null);
  return r?.ok && typeof r.data === "number" ? r.data : null;
}
