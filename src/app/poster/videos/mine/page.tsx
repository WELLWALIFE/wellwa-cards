"use client";
// My videos — the ONE list of finished videos (owner, 31 Dec 2026, final review C4). Every kind stands here, newest first: reel,
// product video, Pro video, long video. Tap one to play it, send it on WhatsApp or save it; "Change it or make it again" opens the
// maker it came from (that is where a video is edited, remade or removed). The makers' own lists and the Videos tab of All my work
// lead here. Nothing is made, charged, posted or deleted on this page. The rules of the list: lib/my-videos.ts (tested).
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, LoaderCircle, Plus } from "lucide-react";
import { api } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { goBack } from "@/lib/nav-back";
import { WorkViewer } from "@/components/poster/work-viewer";
import { SORT_NAME, agoWords, myVideos, ofSort, sortTabs, type MyVideo, type VideoSort, type WorkItem } from "@/lib/my-videos";

export default function MyVideosPage() {
  const { lang } = useT(); const hi = lang !== "en";
  const router = useRouter();
  const [list, setList] = useState<MyVideo[] | null>(null);
  const [err, setErr] = useState(false);
  const [tab, setTab] = useState<"all" | VideoSort>("all");
  const [open, setOpen] = useState<MyVideo | null>(null);
  const [now, setNow] = useState(0);
  useEffect(() => {
    api<{ items?: WorkItem[] }>("/api/poster/library")
      .then((r) => { setNow(Date.now()); if (r.ok) setList(myVideos(r.data.items)); else { setErr(true); setList([]); } })
      .catch(() => { setErr(true); setList([]); });
  }, []);

  const tabs = sortTabs(list ?? []);
  const cur = tabs.some((t) => t.key === tab) ? tab : "all";
  const shown = ofSort(list ?? [], cur);
  const name = (k: "all" | VideoSort) => (k === "all" ? (hi ? "सब" : "All") : SORT_NAME[k][hi ? 1 : 0]);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => goBack(router, "/poster/videos")} className="text-muted" aria-label={hi ? "पीछे" : "Back"}><ChevronLeft className="h-5 w-5" /></button>
        <div className="min-w-0 flex-1"><h1 className="text-lg font-bold">{hi ? "मेरी videos" : "My videos"}</h1><p className="text-xs text-muted">{hi ? "आपकी बनाई हर video, एक जगह। नई सबसे ऊपर।" : "Every video you made, in one place. The newest first."}</p></div>
        <Link href="/poster/videos" className="inline-flex shrink-0 items-center gap-1 rounded-full grad-brand px-3 py-1.5 text-xs font-bold text-white"><Plus className="h-3.5 w-3.5" /> {hi ? "नई video" : "New video"}</Link>
      </div>
      {tabs.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto">
          {tabs.map((t) => <button key={t.key} type="button" onClick={() => setTab(t.key)} className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold ${cur === t.key ? "border-brand bg-brand-soft text-brand-ink" : "border-border text-muted"}`}>{name(t.key)} · {t.n}</button>)}
        </div>
      )}
      {list === null ? <div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>
        : err ? <p className="py-10 text-center text-sm text-muted">{hi ? "अभी नहीं खुल पाया। Internet देखकर फिर खोलें।" : "Could not load right now. Check your internet and open again."}</p>
        : !shown.length ? (
          <div className="rounded-2xl border border-dashed border-border p-6 text-center">
            <p className="text-sm font-semibold text-ink">{hi ? "अभी कोई video नहीं" : "No videos yet"}</p>
            <p className="mt-1 text-sm text-muted">{hi ? "आप जो भी video बनाते हैं वह पूरी होते ही यहाँ आ जाती है, ताकि बाद में फिर से भेज या download कर सकें।" : "Every video you make comes here as soon as it is ready, so you can send or download it again later."}</p>
            <Link href="/poster/videos" className="mt-4 inline-block rounded-xl grad-brand px-4 py-2.5 text-sm font-semibold text-white">{hi ? "पहली video बनाएँ" : "Make your first video"}</Link>
          </div>
        )
        : <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {shown.map((v) => (
              <button key={v.id} type="button" onClick={() => setOpen(v)} className="overflow-hidden rounded-xl border border-border text-left">
                <video src={`${v.url}#t=0.5`} muted playsInline preload="metadata" className="aspect-[4/5] w-full bg-black object-cover" />
                <div className="px-2 py-1.5"><p className="truncate text-xs font-semibold">🎬 {v.title}</p><p className="text-[10px] text-muted">{SORT_NAME[v.sort][hi ? 1 : 0]} · {agoWords(v.at, now, hi)}</p></div>
              </button>
            ))}
          </div>}
      {list !== null && !err && list.length > 0 && <p className="text-[11px] text-muted">{hi ? "जो video अभी बन रही है वह अपने बनाने वाले page पर दिखती है, और पूरी होते ही यहाँ आ जाती है।" : "A video that is still being made shows on the page that makes it, and comes here when it is ready."}</p>}
      {open && <WorkViewer item={open} hi={hi} onClose={() => setOpen(null)} makerLine={open.sort === "other" ? undefined : (hi ? "इसे बदलें या फिर से बनाएँ" : "Change it or make it again")} />}
    </div>
  );
}
