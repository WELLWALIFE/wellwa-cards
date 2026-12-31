"use client";
// "My work" — every poster and photo the user made, in one place, with All / Posters / Photos (learned from Scalio's Library,
// Dec 2026). Tap a picture to see it big; Share / Save from there.
// Since 31 Dec 2026 (final review C4):
//   - the finished videos have ONE list of their own, /poster/videos/mine: the "Videos" button here opens it and no video is
//     listed here a second time (a jingle is a tune, it stays under All);
//   - "Past posters" (/poster/history) showed the same daily posters a second time: it lands here on ?tab=poster. A daily poster
//     of the business that is open still opens with everything that page gave it (caption, sizes, status video, edit, post).
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, LoaderCircle } from "lucide-react";
import { api, isLoggedIn, currentProfileId, type Profile, type Poster } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { goBack } from "@/lib/nav-back";
import { PosterCard } from "@/components/poster/poster-card";
import { WorkViewer } from "@/components/poster/work-viewer";
import { MY_VIDEOS, agoWords, type WorkItem as Item } from "@/lib/my-videos";

type Tab = "all" | "poster" | "photo";
const DAILY = "/poster/history";   // what the library route calls a daily poster's maker

function Library() {
  const { t, lang } = useT(); const hi = lang !== "en";
  const router = useRouter();
  const asked = useSearchParams().get("tab");
  const [items, setItems] = useState<Item[] | null>(null);
  const [err, setErr] = useState(false);
  const [tab, setTab] = useState<Tab>(asked === "poster" || asked === "photo" ? asked : "all");
  const [open, setOpen] = useState<Item | null>(null);
  const [now, setNow] = useState(0);
  // The daily posters of the open business, whole (shares, caption, status video): what "Past posters" opened them with.
  const [daily, setDaily] = useState<{ name: string; posters: Poster[] }>({ name: "", posters: [] });
  useEffect(() => { api<{ items?: Item[] }>("/api/poster/library").then((r) => { setNow(Date.now()); if (r.ok) setItems(r.data.items ?? []); else { setErr(true); setItems([]); } }).catch(() => { setErr(true); setItems([]); }); }, []);
  useEffect(() => {
    (async () => {
      if (!(await isLoggedIn())) return;
      const pr = await api<{ profiles: Profile[] }>("/api/poster/profiles");
      const all = pr.data.profiles ?? [];
      const p = all.find((x) => x.id === currentProfileId()) ?? all.find((x) => x.is_default) ?? all[0];
      if (!p) return;
      const r = await api<{ posters: Poster[] }>(`/api/poster/history?profile=${p.id}`);
      setDaily({ name: p.name, posters: r.data.posters ?? [] });
    })().catch(() => { /* the plain picture still opens */ });
  }, []);

  const mine = (items ?? []).filter((i) => i.type !== "video");   // the videos have their own list
  const videos = (items ?? []).length - mine.length;
  const tabs: [Tab, string][] = [["all", hi ? "सब" : "All"], ["poster", "Posters"], ["photo", "Photos"]];
  const count = (k: Tab) => mine.filter((i) => k === "all" || i.type === k).length;
  const list = mine.filter((i) => tab === "all" || i.type === tab);
  // "13 min ago" and where it was made (learned from Scalio's Library, 19 Dec 2026)
  const SOURCE: Record<string, [string, string]> = { "/poster/photoshoot": ["Photoshoot", "Photoshoot"], "/poster/idea": ["Idea post", "Idea से post"], [DAILY]: ["Daily poster", "रोज़ का poster"], "/poster/jingle": ["Jingle", "Jingle"] };
  const source = (i: Item) => { const s = SOURCE[i.href ?? ""]; return s ? (hi ? s[1] : s[0]) : ""; };
  const whole = open && open.type === "poster" && open.href === DAILY ? daily.posters.find((p) => p.id === open.id) : undefined;

  // A daily poster, with all its tools. One Back per screen: this one returns to the list.
  if (open && whole) return (
    <div className="space-y-3">
      <button type="button" onClick={() => setOpen(null)} className="text-sm text-brand-ink">{t.back}</button>
      <PosterCard poster={whole} date={whole.for_date ?? ""} caption={`${whole.title} — ${daily.name}`} />
    </div>
  );
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => goBack(router, "/poster")} className="text-muted" aria-label={hi ? "पीछे" : "Back"}><ChevronLeft className="h-5 w-5" /></button>
        <div><h1 className="text-lg font-bold">{hi ? "मेरा सारा काम" : "All my work"}</h1><p className="text-xs text-muted">{hi ? "जो भी posters और photos बनाए — सब एक जगह। Videos की अपनी सूची है।" : "Every poster and photo you made — in one place. The videos have a list of their own."}</p></div>
      </div>
      <div className="flex gap-1.5 overflow-x-auto">
        {tabs.map(([k, l]) => <button key={k} type="button" onClick={() => setTab(k)} className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold ${tab === k ? "border-brand bg-brand-soft text-brand-ink" : "border-border text-muted"}`}>{l}{items ? ` · ${count(k)}` : ""}</button>)}
        <Link href={MY_VIDEOS} className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-brand-ink">{hi ? "मेरी videos" : "My videos"}{items ? ` · ${videos}` : ""} <ChevronRight className="h-3.5 w-3.5" /></Link>
      </div>
      {items === null ? <div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>
        : err ? <p className="py-10 text-center text-sm text-muted">{hi ? "अभी नहीं खुल पाया। Internet देखकर फिर खोलें।" : "Could not load right now. Check your internet and open again."}</p>
        : !list.length ? (
          <div className="rounded-2xl border border-dashed border-border p-6 text-center">
            <p className="text-sm font-semibold text-ink">{tab === "poster" ? (hi ? "अभी कोई poster नहीं" : "No posters yet") : tab === "photo" ? (hi ? "अभी कोई photo नहीं" : "No photos yet") : (hi ? "यहाँ अभी कुछ नहीं है" : "Nothing here yet")}</p>
            <p className="mt-1 text-sm text-muted">{hi ? "आप जो भी poster या photo बनाते हैं वह यहाँ अपने आप रहता है, ताकि बाद में फिर से भेज या download कर सकें।" : "Every poster and photo you make is kept here by itself, so you can send or download it again later."}</p>
            <Link href="/poster/create" className="mt-4 inline-block rounded-xl grad-brand px-4 py-2.5 text-sm font-semibold text-white">{tab === "photo" ? (hi ? "पहली photo बनाएँ" : "Make your first photo") : (hi ? "पहला poster बनाएँ" : "Make your first poster")}</Link>
          </div>
        )
        : <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {list.map((i) => (
              <button key={i.type + i.id} type="button" onClick={() => setOpen(i)} className="overflow-hidden rounded-xl border border-border text-left">
                {i.type === "audio"
                  ? <div className="grid aspect-[4/5] w-full place-items-center grad-brand text-5xl text-white">🎵</div>
                  /* eslint-disable-next-line @next/next/no-img-element */
                  : <img src={i.url} alt="" loading="lazy" className="aspect-[4/5] w-full bg-surface2 object-cover" />}
                <div className="px-2 py-1.5"><p className="truncate text-xs font-semibold">{i.type === "audio" ? "🎵 " : i.type === "photo" ? "📸 " : "🖼️ "}{i.title}</p><p className="text-[10px] text-muted">{source(i) ? `${source(i)} · ` : ""}{agoWords(i.at, now, hi)}</p></div>
              </button>
            ))}
          </div>}
      {open && <WorkViewer item={open} hi={hi} onClose={() => setOpen(null)} makerLine={open.href === DAILY ? undefined : (hi ? "यह जहाँ बना था वहाँ खोलें" : "Open where it was made")} />}
    </div>
  );
}

export default function LibraryPage() {
  return <Suspense fallback={<div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>}><Library /></Suspense>;
}
