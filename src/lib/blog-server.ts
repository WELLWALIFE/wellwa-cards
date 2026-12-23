import "server-only";
// A business's blog (owner, 23 Dec 2026: "Blog aur Referral bhi bana do" — articles on the business's own address are what Google
// reads). Posts are records of the "blog" tool (lib/biz.ts, table biz_records); only the ones marked "live" are public.
import { headers } from "next/headers";
import { restAsService } from "@/lib/poster-server";
import { shopOpen } from "@/lib/mobile-server";
import type { BizRecord } from "@/lib/biz";

/** The visit came to the business's own domain (proxy.ts marks it). */
export const blogOwn = async () => (await headers()).get("x-blog-own") === "1";
export type BlogSite = { username: string; ownerId: string; biz: string; hi: boolean; /** where the blog lives for this visitor */ base: string; home: string };
export async function blogSite(raw: string): Promise<BlogSite | null> {
  const username = decodeURIComponent(raw).toLowerCase();
  if (!/^[a-z0-9._-]{2,40}$/.test(username)) return null;
  const card = (await restAsService<{ owner_id: string; active: boolean; data: { company?: string; name?: string; language?: string } | null }[]>(`cards?username=eq.${encodeURIComponent(username)}&select=owner_id,active,data&limit=1`)).data?.[0];
  if (!card?.active || !(await shopOpen(card.owner_id))) return null;
  // On the business's own domain the proxy sends /blog here and marks it, so links stay on that domain.
  const own = await blogOwn();
  return { username, ownerId: card.owner_id, biz: (card.data?.company || card.data?.name || "").trim(), hi: card.data?.language !== "en", base: own ? "/blog" : `/blog/${username}`, home: own ? "/" : `/c/${username}` };
}
const COLS = "id,title,day,data,created_at,updated_at";
export type BlogPost = Pick<BizRecord, "id" | "title" | "day" | "data" | "created_at" | "updated_at">;
export async function blogPosts(ownerId: string): Promise<BlogPost[]> {
  return (await restAsService<BlogPost[]>(`biz_records?owner_id=eq.${ownerId}&kind=eq.blog&status=eq.live&select=${COLS}&order=day.desc.nullslast,created_at.desc&limit=200`)).data ?? [];
}
export async function blogPost(ownerId: string, id: string): Promise<BlogPost | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return (await restAsService<BlogPost[]>(`biz_records?id=eq.${id}&owner_id=eq.${ownerId}&kind=eq.blog&status=eq.live&select=${COLS}&limit=1`)).data?.[0] ?? null;
}
export const blogDay = (p: BlogPost) => p.day || p.created_at.slice(0, 10);
export const niceDay = (d: string, hi: boolean) => new Date(`${d}T12:00:00`).toLocaleDateString(hi ? "hi-IN" : "en-IN", { day: "numeric", month: "long", year: "numeric" });
