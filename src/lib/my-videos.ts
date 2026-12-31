// "My videos": the ONE list of finished videos (owner, 31 Dec 2026, final review C4: five lists → one). Every maker kept a list of
// its own (Reel, Product / Pro video, the old five-step maker, Video from words, Long video) and "All my work" had a sixth tab; a
// finished video is now looked for in one place, app/poster/videos/mine. Each maker still shows its own videos while they are being
// made or changed (stop, try again, edit), with a line that opens this list.
// The rows come from GET /api/poster/library (finished videos of every kind, newest first). Read only: nothing is made, charged,
// posted or deleted from here. Pure; tested in my-videos.test.mjs.

export const MY_VIDEOS = "/poster/videos/mine";

/** One row of /api/poster/library. */
export type WorkItem = { id: string; type: "poster" | "photo" | "video" | "audio"; url: string; title: string; at: string; href?: string };
export type VideoSort = "reel" | "product" | "pro" | "long" | "other";
export type MyVideo = WorkItem & { sort: VideoSort };

/** The maker a finished video came from (the library route sets `href` to it) → which kind of video it is. */
const BY_MAKER: Record<string, VideoSort> = { "/poster/reel": "reel", "/poster/video": "product", "/poster/video/real": "pro", "/poster/explainer": "long" };
export const SORT_NAME: Record<VideoSort, [string, string]> = {
  reel: ["Reel", "Reel"], product: ["Product video", "Product video"], pro: ["Pro video", "Pro video"], long: ["Long video", "लंबा video"], other: ["Video", "Video"],
};
export const SORT_ORDER: VideoSort[] = ["reel", "product", "pro", "long", "other"];

export const sortOf = (href?: string): VideoSort => BY_MAKER[href ?? ""] ?? "other";

/** Only the finished videos (a jingle is a tune: it stays in All my work), newest first; a row with no file is left out. */
export function myVideos(items: readonly WorkItem[] | null | undefined): MyVideo[] {
  return (items ?? [])
    .filter((i) => i && i.type === "video" && typeof i.url === "string" && /^https?:\/\//.test(i.url))
    .map((i) => ({ ...i, sort: sortOf(i.href) }))
    .sort((a, b) => (b.at || "").localeCompare(a.at || ""));
}

/** The buttons on top: "All" and one for each kind that has a video. With one kind only there is nothing to choose: no buttons. */
export function sortTabs(list: readonly MyVideo[]): { key: "all" | VideoSort; n: number }[] {
  const have = SORT_ORDER.map((k) => ({ key: k, n: list.filter((v) => v.sort === k).length })).filter((x) => x.n > 0);
  return have.length < 2 ? [] : [{ key: "all" as const, n: list.length }, ...have];
}
export const ofSort = (list: readonly MyVideo[], tab: "all" | VideoSort): MyVideo[] => (tab === "all" ? [...list] : list.filter((v) => v.sort === tab));

/** "5 min ago", "3 h ago", "2 d ago", then the date. `now` = 0 (not known yet) or a clock that is behind gives the date. */
export function agoWords(at: string, now: number, hi: boolean): string {
  const t = +new Date(at);
  if (isNaN(t)) return "";
  const date = new Date(t).toLocaleDateString(hi ? "hi-IN" : "en-IN", { day: "numeric", month: "short" });
  const m = Math.floor((now - t) / 60000);
  if (!now || m < 0) return date;
  if (m < 60) return hi ? `${Math.max(1, m)} मिनट पहले` : `${Math.max(1, m)} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return hi ? `${h} घंटे पहले` : `${h} h ago`;
  const d = Math.floor(h / 24);
  return d < 7 ? (hi ? `${d} दिन पहले` : `${d} d ago`) : date;
}
