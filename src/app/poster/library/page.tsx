"use client";
// "My work" — every poster, photo and video the user made, in one place, with All / Posters / Photos / Videos
// (learned from Scalio's Library, Dec 2026). Tap a picture to see it big; Share / Save from there.
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, LoaderCircle, Share2, Download, X } from "lucide-react";
import { api } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { goBack } from "@/lib/nav-back";
import { shareFile, downloadPoster } from "@/lib/poster-client";

type Item = { id: string; type: "poster" | "photo" | "video" | "audio"; url: string; title: string; at: string; href?: string };
type Tab = "all" | "poster" | "photo" | "video";

export default function LibraryPage() {
  const { lang } = useT(); const hi = lang !== "en";
  const router = useRouter();
  const [items, setItems] = useState<Item[] | null>(null);
  const [err, setErr] = useState(false);
  const [tab, setTab] = useState<Tab>("all");
  const [open, setOpen] = useState<Item | null>(null);
  const [msg, setMsg] = useState("");
  const [now, setNow] = useState(0);
  useEffect(() => { api<{ items?: Item[] }>("/api/poster/library").then((r) => { setNow(Date.now()); if (r.ok) setItems(r.data.items ?? []); else { setErr(true); setItems([]); } }).catch(() => { setErr(true); setItems([]); }); }, []);

  const tabs: [Tab, string][] = [["all", hi ? "सब" : "All"], ["poster", "Posters"], ["photo", "Photos"], ["video", "Videos"]];
  const count = (t: Tab) => (items ?? []).filter((i) => t === "all" || i.type === t).length;
  const list = (items ?? []).filter((i) => tab === "all" || i.type === tab);
  const date = (s: string) => { const d = new Date(s); return isNaN(+d) ? "" : d.toLocaleDateString(hi ? "hi-IN" : "en-IN", { day: "numeric", month: "short" }); };
  // "13 min ago" and where it was made (learned from Scalio's Library, 19 Dec 2026)
  const ago = (s: string) => { const m = Math.floor((now - +new Date(s)) / 60000); if (!now || isNaN(m) || m < 0) return date(s); if (m < 60) return hi ? `${Math.max(1, m)} मिनट पहले` : `${Math.max(1, m)} min ago`; const h = Math.floor(m / 60); if (h < 24) return hi ? `${h} घंटे पहले` : `${h} h ago`; const d = Math.floor(h / 24); return d < 7 ? (hi ? `${d} दिन पहले` : `${d} d ago`) : date(s); };
  const SOURCE: Record<string, [string, string]> = { "/poster/photoshoot": ["Photoshoot", "Photoshoot"], "/poster/idea": ["Idea post", "Idea से post"], "/poster/history": ["Daily poster", "रोज़ का poster"], "/poster/reel": ["Reel", "Reel"], "/poster/explainer": ["Long video", "लंबा video"], "/poster/videos": ["Video", "Video"], "/poster/video": ["Product video", "Product video"], "/poster/video/real": ["Pro video", "Pro video"], "/poster/jingle": ["Jingle", "Jingle"] };
  const source = (i: Item) => { const s = SOURCE[i.href ?? ""]; return s ? (hi ? s[1] : s[0]) : ""; };
  const ext = (i: Item) => (i.type === "video" ? "mp4" : i.type === "audio" ? "mp3" : i.url.split("?")[0].split(".").pop() || "png");
  const mime = (i: Item) => (i.type === "video" ? "video/mp4" : i.type === "audio" ? "audio/mpeg" : "image/png");

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => goBack(router, "/poster")} className="text-muted" aria-label={hi ? "पीछे" : "Back"}><ChevronLeft className="h-5 w-5" /></button>
        <div><h1 className="text-lg font-bold">{hi ? "मेरा सारा काम" : "All my work"}</h1><p className="text-xs text-muted">{hi ? "जो भी posters, photos और videos बनाए — सब एक जगह" : "Every poster, photo and video you made — in one place"}</p></div>
      </div>
      <div className="flex gap-1.5 overflow-x-auto">
        {tabs.map(([k, l]) => <button key={k} type="button" onClick={() => setTab(k)} className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold ${tab === k ? "border-brand bg-brand-soft text-brand-ink" : "border-border text-muted"}`}>{l}{items ? ` · ${count(k)}` : ""}</button>)}
      </div>
      {items === null ? <div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>
        : err ? <p className="py-10 text-center text-sm text-muted">{hi ? "अभी नहीं खुल पाया। Internet देखकर फिर खोलें।" : "Could not load right now. Check your internet and open again."}</p>
        : !list.length ? (
          <div className="rounded-2xl border border-dashed border-border p-6 text-center">
            <p className="text-sm font-semibold text-ink">{tab === "poster" ? (hi ? "अभी कोई poster नहीं" : "No posters yet") : tab === "photo" ? (hi ? "अभी कोई photo नहीं" : "No photos yet") : tab === "video" ? (hi ? "अभी कोई video नहीं" : "No videos yet") : (hi ? "यहाँ अभी कुछ नहीं है" : "Nothing here yet")}</p>
            <p className="mt-1 text-sm text-muted">{hi ? "आप जो भी poster, photo या video बनाते हैं वह यहाँ अपने आप रहता है, ताकि बाद में फिर से भेज या download कर सकें।" : "Every poster, photo and video you make is kept here by itself, so you can send or download it again later."}</p>
            <Link href="/poster/create" className="mt-4 inline-block rounded-xl grad-brand px-4 py-2.5 text-sm font-semibold text-white">{tab === "photo" ? (hi ? "पहली photo बनाएँ" : "Make your first photo") : tab === "video" ? (hi ? "पहला video बनाएँ" : "Make your first video") : (hi ? "पहला poster बनाएँ" : "Make your first poster")}</Link>
          </div>
        )
        : <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {list.map((i) => (
              <button key={i.type + i.id} type="button" onClick={() => { setOpen(i); setMsg(""); }} className="overflow-hidden rounded-xl border border-border text-left">
                {i.type === "audio"
                  ? <div className="grid aspect-[4/5] w-full place-items-center grad-brand text-5xl text-white">🎵</div>
                  : i.type === "video"
                  ? <video src={`${i.url}#t=0.5`} muted playsInline preload="metadata" className="aspect-[4/5] w-full bg-black object-cover" />
                  /* eslint-disable-next-line @next/next/no-img-element */
                  : <img src={i.url} alt="" loading="lazy" className="aspect-[4/5] w-full bg-surface2 object-cover" />}
                <div className="px-2 py-1.5"><p className="truncate text-xs font-semibold">{i.type === "video" ? "🎬 " : i.type === "audio" ? "🎵 " : i.type === "photo" ? "📸 " : "🖼️ "}{i.title}</p><p className="text-[10px] text-muted">{source(i) ? `${source(i)} · ` : ""}{ago(i.at)}</p></div>
              </button>
            ))}
          </div>}
      {open && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-black/90 p-4" onClick={() => setOpen(null)}>
          <button type="button" className="absolute right-4 top-4 rounded-full bg-white/20 p-2 text-white" aria-label={hi ? "बंद करें" : "Close"}><X className="h-5 w-5" /></button>
          <div onClick={(e) => e.stopPropagation()} className="flex max-h-full w-full max-w-md flex-col gap-3">
            {open.type === "audio" ? <audio src={open.url} controls autoPlay className="w-full" />
              : open.type === "video" ? <video src={open.url} controls autoPlay playsInline className="max-h-[70dvh] w-full rounded-xl bg-black" />
              /* eslint-disable-next-line @next/next/no-img-element */
              : <img src={open.url} alt="" className="max-h-[70dvh] w-full rounded-xl object-contain" />}
            <div className="flex gap-2">
              <button type="button" onClick={async () => { const s = await shareFile(open.url, open.title, `shubhora.${ext(open)}`, mime(open)); setMsg(s === "failed" ? (hi ? "Share नहीं हुआ — Save करें।" : "Not shared — try Save.") : s === "shared" ? (hi ? "भेज दिया" : "Sent") : (hi ? "Phone में save हो गया" : "Saved to your phone")); }} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#25D366] px-3 py-3 text-sm font-bold text-white"><Share2 className="h-4 w-4" /> WhatsApp / Share</button>
              <button type="button" onClick={async () => { const ok = await downloadPoster(open.url, `shubhora.${ext(open)}`); setMsg(ok ? (hi ? "Phone में save हो गया" : "Saved to your phone") : (hi ? "Save नहीं हुआ — फिर try करें" : "Could not save — try again")); }} className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-3 text-sm font-semibold"><Download className="h-4 w-4" /> {hi ? "Save" : "Save"}</button>
            </div>
            {msg && <p className="text-center text-xs font-semibold text-white">{msg}</p>}
            {open.href && <Link href={open.href} className="text-center text-xs text-white/80 underline">{hi ? "यह जहाँ बना था वहाँ खोलें" : "Open where it was made"}</Link>}
          </div>
        </div>
      )}
    </div>
  );
}
