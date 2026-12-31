"use client";
// One made thing, big: play or look, then WhatsApp / Share and Save. The same box for "All my work" (app/poster/library) and
// "My videos" (app/poster/videos/mine); it was written inside the Library page before. It only shows and hands out the file:
// nothing is made, posted or deleted here.
import { useState } from "react";
import Link from "next/link";
import { Download, Share2, X } from "lucide-react";
import { shareFile, downloadPoster } from "@/lib/poster-client";
import type { WorkItem } from "@/lib/my-videos";

const ext = (i: WorkItem) => (i.type === "video" ? "mp4" : i.type === "audio" ? "mp3" : i.url.split("?")[0].split(".").pop() || "png");
const mime = (i: WorkItem) => (i.type === "video" ? "video/mp4" : i.type === "audio" ? "audio/mpeg" : "image/png");

export function WorkViewer({ item, hi, onClose, makerLine }: { item: WorkItem; hi: boolean; onClose: () => void; /** the words of the link to where it was made; none = no link */ makerLine?: string }) {
  const [msg, setMsg] = useState("");
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-black/90 p-4" onClick={onClose}>
      <button type="button" className="absolute right-4 top-4 rounded-full bg-white/20 p-2 text-white" aria-label={hi ? "बंद करें" : "Close"}><X className="h-5 w-5" /></button>
      <div onClick={(e) => e.stopPropagation()} className="flex max-h-full w-full max-w-md flex-col gap-3">
        {item.type === "audio" ? <audio src={item.url} controls autoPlay className="w-full" />
          : item.type === "video" ? <video src={item.url} controls autoPlay playsInline className="max-h-[70dvh] w-full rounded-xl bg-black" />
          /* eslint-disable-next-line @next/next/no-img-element */
          : <img src={item.url} alt="" className="max-h-[70dvh] w-full rounded-xl object-contain" />}
        <div className="flex gap-2">
          <button type="button" onClick={async () => { const s = await shareFile(item.url, item.title, `shubhora.${ext(item)}`, mime(item)); setMsg(s === "failed" ? (hi ? "Share नहीं हुआ — Save करें।" : "Not shared — try Save.") : s === "shared" ? (hi ? "भेज दिया" : "Sent") : (hi ? "Phone में save हो गया" : "Saved to your phone")); }} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#25D366] px-3 py-3 text-sm font-bold text-white"><Share2 className="h-4 w-4" /> WhatsApp / Share</button>
          <button type="button" onClick={async () => { const ok = await downloadPoster(item.url, `shubhora.${ext(item)}`); setMsg(ok ? (hi ? "Phone में save हो गया" : "Saved to your phone") : (hi ? "Save नहीं हुआ — फिर try करें" : "Could not save — try again")); }} className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-3 text-sm font-semibold"><Download className="h-4 w-4" /> Save</button>
        </div>
        {msg && <p className="text-center text-xs font-semibold text-white">{msg}</p>}
        {item.href && makerLine && <Link href={item.href} className="text-center text-xs text-white/80 underline">{makerLine}</Link>}
      </div>
    </div>
  );
}
