"use client";
// One scene of a reel on the "देखो" step (owner, 25 Dec 2026): its picture, its words, and everything that can be done to them —
// upload a photo, take one already added, let AI draw one, a stock clip, or remove the scene. Nothing here is charged; a picture
// our AI made costs 1 credit only when the reel with it is made.
import { useState } from "react";
import { ImagePlus, LoaderCircle, Pencil, Play, RotateCw, Sparkles, Trash2, Film, X } from "lucide-react";
import { SCENE_MAX_WORDS, countWords } from "@/lib/reel-script";

type SceneLike = { text: string; image: string; source?: string; ai_prompt?: string; missed?: boolean; focus?: number; clip?: { url: string; thumb: string } };
type Props = {
  n: number; s: SceneLike; hi: boolean; gallery: string[]; productPhotos: string[];
  busy: "" | "clip" | "draw" | "upload"; err?: string; playing: boolean; canRemove: boolean;
  onText: (t: string) => void; onPlay: (on: boolean) => void; onUpload: (f: File) => void; onPick: (url: string) => void;
  onDraw: (wish: string, withProduct: boolean) => void; onClip: () => void; onRemove: () => void; onFocus: (x?: number) => void;
};

export function ReelScene({ n, s, hi, gallery, productPhotos, busy, err, playing, canRemove, onText, onPlay, onUpload, onPick, onDraw, onClip, onRemove, onFocus }: Props) {
  const [open, setOpen] = useState(false);
  const [wish, setWish] = useState("");
  const [withProduct, setWithProduct] = useState(productPhotos.length > 0);
  // A photo that is not upright is shown as the reel shows it: whole, or the part the owner chose filling the screen.
  const [shape, setShape] = useState<{ src: string; wide: boolean }>({ src: "", wide: false });
  const wide = shape.src === s.image && shape.wide, filled = wide && typeof s.focus === "number";
  const long = countWords(s.text) > SCENE_MAX_WORDS;
  const act = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-border px-2 py-2 text-xs font-semibold disabled:opacity-50";
  return (
    <div className="rounded-xl border border-border p-2.5 focus-within:border-brand" data-scene={n}>
      <div className="flex gap-3">
        <div className="w-24 shrink-0 space-y-1.5">
          <div className="relative aspect-[9/16] overflow-hidden rounded-lg bg-surface2">
            {busy ? <div className="grid h-full place-items-center p-1 text-center"><span><LoaderCircle className="mx-auto h-5 w-5 animate-spin text-muted" /><span className="mt-1 block text-[10px] text-muted">{busy === "draw" ? (hi ? "AI picture बना रहा है…" : "AI is drawing…") : busy === "clip" ? (hi ? "Clip ढूँढ रहे…" : "Finding…") : (hi ? "Photo जुड़ रही…" : "Adding…")}</span></span></div>
              : s.image ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={s.image} alt="" onLoad={(e) => { const i = e.currentTarget; setShape({ src: s.image, wide: i.naturalWidth / Math.max(1, i.naturalHeight) > 0.62 }); }} className={`h-full w-full ${wide && !filled ? "object-contain" : "object-cover"}`} style={filled ? { objectPosition: `${(s.focus ?? 0.5) * 100}% 50%` } : undefined} />
              : s.clip && playing ? <video src={s.clip.url} poster={s.clip.thumb} autoPlay muted loop playsInline onClick={() => onPlay(false)} className="h-full w-full object-cover" />
              : s.clip ? <button type="button" onClick={() => onPlay(true)} aria-label={hi ? "Clip चलाकर देखें" : "Play the clip"} className="block h-full w-full">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={s.clip.thumb} alt="" className="h-full w-full object-cover" /><span className="absolute inset-0 grid place-items-center"><span className="grid h-8 w-8 place-items-center rounded-full bg-black/55"><Play className="h-4 w-4 text-white" /></span></span></button>
              : <button type="button" onClick={() => setOpen(true)} className="grid h-full w-full place-items-center text-center text-[11px] font-semibold text-muted"><span><ImagePlus className="mx-auto mb-1 h-5 w-5" />{hi ? "Picture चुनें" : "Choose a picture"}</span></button>}
          </div>
          <button type="button" onClick={() => setOpen((x) => !x)} disabled={!!busy} aria-expanded={open} className={`${act} w-full ${open ? "border-brand bg-brand-soft text-brand-ink" : "text-brand-ink"}`}>{open ? <X className="h-3.5 w-3.5" /> : <Pencil className="h-3.5 w-3.5" />}{open ? (hi ? "बंद" : "Close") : (hi ? "बदलें" : "Change")}</button>
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-center justify-between"><span className="text-xs font-bold text-brand-ink">Scene {n}</span>{canRemove && <button type="button" onClick={onRemove} disabled={!!busy} aria-label={hi ? `Scene ${n} हटाएँ` : `Remove scene ${n}`} className="grid h-8 w-8 place-items-center rounded-lg text-muted disabled:opacity-40"><Trash2 className="h-4 w-4" /></button>}</div>
          <textarea rows={5} value={s.text} maxLength={200} aria-label={hi ? `Scene ${n} के शब्द` : `Words of scene ${n}`} placeholder={hi ? "यहाँ क्या बोला जाए?" : "What is said here?"} onChange={(e) => onText(e.target.value)} className="w-full flex-1 resize-none bg-transparent text-[15px] leading-snug outline-none" />
          {long && <p className="text-[11px] font-semibold text-danger">{hi ? `लाइन लंबी है — ${SCENE_MAX_WORDS} शब्द तक रखें।` : `This line is long — keep it under ${SCENE_MAX_WORDS} words.`}</p>}
        </div>
      </div>
      {wide && !busy && (
        <div className="mt-2.5 rounded-lg bg-surface2 px-2.5 py-1.5">
          <label className="flex min-h-9 items-center gap-2 text-xs font-semibold"><input type="checkbox" checked={filled} onChange={(e) => onFocus(e.target.checked ? 0.5 : undefined)} className="h-4 w-4" /> {hi ? "Photo पूरी screen पर भरें" : "Fill the screen with this photo"}</label>
          {filled && <label className="flex min-h-9 items-center gap-2 text-xs text-muted"><span className="shrink-0">{hi ? "कौन-सा हिस्सा दिखे" : "Which part shows"}</span><input type="range" min={0} max={100} value={Math.round((s.focus ?? 0.5) * 100)} onChange={(e) => onFocus(Number(e.target.value) / 100)} className="h-6 min-w-0 flex-1 accent-brand" /></label>}
        </div>
      )}
      {err && <p className="mt-2 text-xs font-semibold text-danger">{err}</p>}
      {open && !busy && (
        <div className="mt-3 space-y-3 border-t border-border pt-3">
          <div className="grid grid-cols-2 gap-2">
            <label className={`${act} cursor-pointer`}><ImagePlus className="h-4 w-4" /> {hi ? "अपनी photo" : "Your photo"}<input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) { setOpen(false); onUpload(f); } }} /></label>
            <button type="button" onClick={() => { setOpen(false); onClip(); }} className={act}>{s.clip && !s.image ? <RotateCw className="h-4 w-4" /> : <Film className="h-4 w-4" />} {s.clip && !s.image ? (hi ? "दूसरा clip" : "Another clip") : (hi ? "Video clip · free" : "Video clip · free")}</button>
          </div>
          {gallery.length > 0 && <div className="flex gap-2 overflow-x-auto pb-1">{gallery.map((u) => <button key={u} type="button" onClick={() => { setOpen(false); onPick(u); }} aria-label={hi ? "यह photo लगाएँ" : "Use this photo"} className={`h-16 w-12 shrink-0 overflow-hidden rounded-md border-2 ${s.image === u ? "border-brand" : "border-border"}`}>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={u} alt="" className="h-full w-full object-cover" /></button>)}</div>}
          <div className="space-y-2 rounded-lg bg-ai-soft/40 p-2.5">
            <textarea rows={2} value={wish} maxLength={300} onChange={(e) => setWish(e.target.value)} placeholder={hi ? "Picture में क्या दिखे? जैसे: माँ रसोई में बच्चे को पानी दे रही है (खाली छोड़ें तो AI खुद सोचेगा)" : "What should the picture show? (leave empty and AI decides)"} className="w-full resize-none rounded-lg border border-border bg-surface px-2.5 py-2 text-sm outline-none focus:border-brand" />
            {productPhotos.length > 0 && <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={withProduct} onChange={(e) => setWithProduct(e.target.checked)} className="h-4 w-4" /> {hi ? "मेरा product भी दिखे" : "Show my product in it"}</label>}
            <button type="button" onClick={() => { setOpen(false); onDraw(wish.trim(), withProduct); }} className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-ai px-3 py-2 text-sm font-bold text-white"><Sparkles className="h-4 w-4" /> {hi ? "AI से picture बनाओ · 1 credit" : "Make it with AI · 1 credit"}</button>
          </div>
        </div>
      )}
    </div>
  );
}
