// "My work" — everything the signed-in user made, in one list (learned from Scalio's Library, Dec 2026):
// finished videos (media_jobs), product photoshoot pictures (storage poster/<uid>/photoshoot-*), idea posts (idea-*) and posters (posters
// of the user's own profiles). Newest first, at most 60 of each. Read only.
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/api-security";
import { getAdminSupabase } from "@/lib/supabase/admin";

type Item = { id: string; type: "poster" | "photo" | "video" | "audio"; url: string; thumb?: string; title: string; at: string; href?: string };

export async function GET() {
  const session = await requireUser();
  if (!session) return NextResponse.json({ error: "sign in required" }, { status: 401 });
  const admin = getAdminSupabase();
  if (!admin) return NextResponse.json({ error: "service unavailable" }, { status: 503 });
  const uid = session.user.id;
  const pub = (k: string) => admin.storage.from("media").getPublicUrl(k).data.publicUrl;

  const [jobs, files, profs] = await Promise.all([
    session.supabase.from("media_jobs").select("id, kind, output_url, created_at, input").eq("status", "done").not("output_url", "is", null).order("created_at", { ascending: false }).limit(60),
    admin.storage.from("media").list(`poster/${uid}`, { limit: 1000, sortBy: { column: "created_at", order: "desc" } }),
    session.supabase.from("poster_profiles").select("id").eq("user_id", uid),
  ]);
  const ids = (profs.data ?? []).map((p: { id: string }) => p.id);
  // Posters live on the server disk for 30 days (scripts/cleanup-30d.mjs), so older rows would show a broken picture.
  const since = new Date(Date.now() - 29 * 86_400_000).toISOString().slice(0, 10);
  const posters = ids.length ? await admin.from("posters").select("id, url, title, for_date, created_at").in("profile_id", ids).gte("for_date", since).order("created_at", { ascending: false }).limit(60) : { data: [] };

  const items: Item[] = [];
  // An "ad" job is a reel (tier stock), a film-like video (realistic) or a product video (anything else): each has its own maker and list.
  const href = (k: string, tier?: string) => (k === "explainer" ? "/poster/explainer" : k === "ad" ? (tier === "stock" ? "/poster/reel" : tier === "realistic" ? "/poster/video/real" : "/poster/video") : k === "jingle" ? "/poster/jingle" : "/poster/videos");
  const jingleIds = new Set<string>();
  for (const j of (jobs.data ?? []) as { id: string; kind: string; output_url: string; created_at: string; input?: { title?: string; product?: string; topic?: string; tier?: string } }[]) {
    if (j.kind === "jingle") jingleIds.add(j.id);
    items.push({ id: j.id, type: j.kind === "jingle" ? "audio" : "video", url: j.output_url, title: j.input?.title || j.input?.product || j.input?.topic || (j.kind === "jingle" ? "Jingle" : "Video"), at: j.created_at, href: href(j.kind, j.input?.tier) });
  }
  // A jingle made before migration 0151 has no job row: the file itself is listed (the mp3 sits in the same folder).
  for (const f of (files.data ?? []).filter((f) => /^jingle-.+\.mp3$/.test(f.name) && !jingleIds.has(f.name.slice(7, -4))).slice(0, 12))
    items.push({ id: f.name, type: "audio", url: pub(`poster/${uid}/${f.name}`), title: "Jingle", at: f.created_at ?? "", href: "/poster/jingle" });
  for (const f of (files.data ?? []).filter((f) => f.name.startsWith("idea-")).slice(0, 60))
    items.push({ id: f.name, type: "poster", url: pub(`poster/${uid}/${f.name}`), title: "My idea post", at: f.created_at ?? "", href: "/poster/idea" });
  for (const f of (files.data ?? []).filter((f) => f.name.startsWith("photoshoot-")).slice(0, 60))
    items.push({ id: f.name, type: "photo", url: pub(`poster/${uid}/${f.name}`), title: f.name.replace(/^photoshoot-/, "").replace(/-\d+\.\w+$/, "").replace(/-/g, " "), at: f.created_at ?? "", href: "/poster/photoshoot" });
  for (const p of (posters.data ?? []) as { id: string; url: string; title: string; for_date: string; created_at: string }[])
    if (p.url) items.push({ id: p.id, type: "poster", url: p.url, title: p.title || p.for_date, at: p.created_at || p.for_date, href: "/poster/history" });
  items.sort((a, b) => (b.at || "").localeCompare(a.at || ""));
  return NextResponse.json({ items });
}
