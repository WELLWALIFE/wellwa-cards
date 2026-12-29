"use client";
import { useEffect, useRef, useState } from "react";
import { Share2, Download, LoaderCircle, Check, Clapperboard, Ellipsis, Pencil, Music2, Mic, RefreshCw, Send } from "lucide-react";
import { api, sharePoster, downloadPoster, shareFile, type Poster, type Profile } from "@/lib/poster-client";
import { SocialPostButton } from "@/components/poster/social-post";
import { CaptionBox } from "@/components/poster/caption-box";
import { VersionsBox } from "@/components/poster/versions-box";
import { PosterEditor, type DayOverrides, type PosterWords } from "@/components/poster/poster-editor";
// design (Colourful / Gold) is picked in the editor (PosterEditor → Design)
import { LANGS } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { SIZES, SIZE_KEYS, sizeFileName, sizeUrl, type SizeKey } from "@/lib/poster-sizes";

/** Which picture the poster used, in the owner's words. */
function photoWords(p: string, en: boolean) {
  const m: Record<string, [string, string]> = { product: ["your product's photo", "आपके प्रोडक्ट की फ़ोटो"], own: ["your own photo", "आपकी अपनी फ़ोटो"], stock: ["a real photo of your trade (change it in Edit → Photo)", "आपके काम की असली फ़ोटो (बदलें → फ़ोटो में बदलें)"], card: ["your digital card", "आपका डिजिटल कार्ड"], ai: ["made by AI from your plan", "आपकी प्लान से AI ने बनाई"] };
  return (m[p] ?? ["", ""])[en ? 0 : 1];
}
/** The AI voice on the status video (owner's call, 29 Sep 2026: voice on, 10–15 s, length follows the line); mirrors bridge/poster-video.mjs VOICE_ENABLED. */
const VOICE = true;
const MUSIC = [{ key: "soft", hi: "हल्का", en: "Soft" }, { key: "festive", hi: "त्योहार वाला", en: "Festive" }, { key: "calm", hi: "शांत", en: "Calm" }, { key: "upbeat", hi: "जोशीला", en: "Lively" }, { key: "inspiring", hi: "हौसला बढ़ाने वाला", en: "Inspiring" }, { key: "none", hi: "बिना म्यूज़िक", en: "No music" }];

export function PosterCard({ poster, date, caption, profile, style, restyling, onEdited, plan, dayOverrides, words, why, compact = false }: {
  poster: Poster; date: string; caption: string; profile?: Profile | null; style?: string; restyling?: boolean; onEdited?: (design?: string, kept?: boolean) => void | Promise<void>; plan?: string; dayOverrides?: DayOverrides | null; words?: PosterWords | null; why?: string;
  /** Home: the picture, Share, and Edit · Post · More in one row; everything else is behind the last two. */ compact?: boolean;
}) {
  const [state, setState] = useState<"" | "sharing" | "shared" | "downloaded" | "saving" | "saved" | "failed">("");
  const [editing, setEditing] = useState(false);
  const [sizing, setSizing] = useState<SizeKey | "">("");
  const [panel, setPanel] = useState<"" | "post" | "more">("");
  // Which of the two buttons ("share" / "save") the last failure belongs to: its message is shown under that button only.
  const [failAt, setFailAt] = useState<"" | "share" | "save">("");
  const [video, setVideo] = useState<{ open: boolean; url: string; music: string; busy: boolean; err: string; sharing: boolean; voiceOn: boolean; gender: string; script: string; scriptBusy: boolean; withName: boolean; withPhone: boolean; loaded: boolean; lang: string }>({ open: false, url: poster.video_url ?? "", music: poster.music || "soft", busy: false, err: "", sharing: false, voiceOn: false, gender: "female", script: "", scriptBusy: false, withName: false, withPhone: false, loaded: false, lang: "hi" });
  const { t, lang } = useT(); const en = lang === "en";
  const [bump, setBump] = useState(0);
  // The file's own timestamp keys the picture, so a poster made again under the same name is never the cached old one.
  const src = `${poster.url}?v=${poster.v || `${encodeURIComponent(date)}-${style ?? ""}`}${bump ? `-${bump}` : ""}`;

  /** The WhatsApp share sends the status VIDEO — voice and music — whenever one exists (owner's call, 6 Oct 2026: "WhatsApp
   *  par jo image jaati hai usme voice nahi ja rahi"); the plain picture only when no video has been made yet. */
  async function share() {
    if (video.url) {
      setState("sharing");
      setFailAt("");
      const r = await shareVideo();
      if (r !== "failed") api("/api/poster/share", { method: "POST", json: { id: poster.id } }).catch(() => {});
      if (r === "failed") setFailAt("share");
      setState(r === "shared" ? "shared" : r === "downloaded" ? "downloaded" : "failed");
      setTimeout(() => setState(""), 2500);
      return;
    }
    await shareImage();
  }
  async function shareImage() {
    setState("sharing"); setFailAt("");
    const r = await sharePoster(src, caption);
    if (r !== "failed") api("/api/poster/share", { method: "POST", json: { id: poster.id } }).catch(() => {});
    if (r === "failed") setFailAt("share");
    setState(r === "shared" ? "shared" : r === "downloaded" ? "downloaded" : "failed");
    setTimeout(() => setState(""), 2500);
  }
  async function save() {
    setState("saving"); setFailAt("");
    const ok = await downloadPoster(src, `shubhora-${date}.jpg`);
    if (!ok) setFailAt("save");
    setState(ok ? "saved" : "failed"); setTimeout(() => setState(""), 2500);
  }
  /** Captions and the three openings for the status video (lib/media/captions.ts, /api/poster/video/captions): nothing costs. */
  const [caps, setCaps] = useState<{ busy: boolean; hooks: { kind: string; text: string }[]; music: string[] }>({ busy: false, hooks: [], music: [] });
  async function askCaptions() {
    const r = await api<{ srt?: string; hooks?: { kind: string; text: string }[]; music?: string[] }>(`/api/poster/video/captions?poster=${poster.id}&script=${encodeURIComponent(video.script.trim().slice(0, 600))}`, { fresh: true }).catch(() => null);
    return r?.ok ? r.data : null;
  }
  async function captionsFile() {
    if (caps.busy) return; setCaps((c) => ({ ...c, busy: true }));
    const d = await askCaptions();
    if (d?.srt) {
      try { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([d.srt], { type: "application/x-subrip" })); a.download = `shubhora-${date}.srt`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 500); } catch { /* the words are on the screen */ }
    }
    setCaps({ busy: false, hooks: d?.hooks ?? caps.hooks, music: d?.music ?? caps.music });
  }
  async function openings() {
    if (caps.busy) return; setCaps((c) => ({ ...c, busy: true }));
    const d = await askCaptions();
    setCaps({ busy: false, hooks: d?.hooks ?? [], music: d?.music ?? [] });
  }
  /** The same poster on a story, cover, A4 or card-back canvas (lib/poster-sizes.ts): drawn by the server when asked, saved like the picture. */
  async function saveSize(k: SizeKey) {
    const url = sizeUrl(src, k); if (!url || sizing) return;
    setSizing(k); setFailAt("");
    const ok = await downloadPoster(url, sizeFileName(date, k));
    if (!ok) { setFailAt("save"); setState("failed"); setTimeout(() => setState(""), 2500); }
    setSizing("");
  }
  async function openVideo() {
    setVideo((v) => ({ ...v, open: true }));
    if (video.loaded) return;
    setVideo((v) => ({ ...v, scriptBusy: true }));
    const r = await api<{ script: string; gender: string; voice_on: boolean; video_url: string; current_music: string; lang: string }>(`/api/poster/video?poster=${poster.id}`);
    setVideo((v) => ({ ...v, scriptBusy: false, loaded: true, script: r.ok ? r.data.script : "", lang: r.ok && r.data.lang ? r.data.lang : v.lang, gender: r.ok ? r.data.gender : "female", voiceOn: VOICE && r.ok ? r.data.voice_on : false, url: r.ok && r.data.video_url ? r.data.video_url : v.url, music: r.ok ? r.data.current_music : v.music }));
  }
  async function freshScript(withName = video.withName, withPhone = video.withPhone, lang = video.lang) {
    setVideo((v) => ({ ...v, scriptBusy: true, withName, withPhone, lang }));
    const r = await api<{ script: string }>(`/api/poster/video?poster=${poster.id}&fresh=1&lang=${lang}${withName ? "&name=1" : ""}${withPhone ? "&phone=1" : ""}`);
    setVideo((v) => ({ ...v, scriptBusy: false, script: r.ok && r.data.script ? r.data.script : v.script }));
  }
  async function makeVideo(music = video.music) {
    setVideo((v) => ({ ...v, open: true, busy: true, err: "", music }));
    const r = await api<{ video_url?: string; error?: string; message?: string }>("/api/poster/video", { method: "POST", json: { poster_id: poster.id, music, voice: { on: video.voiceOn, gender: video.gender, text: video.script, lang: video.lang } } });
    setVideo((v) => ({ ...v, busy: false, url: r.ok ? r.data.video_url ?? "" : v.url, err: r.ok ? "" : (r.data.message || r.data.error || (en ? "Could not make the video. Please try again." : "वीडियो नहीं बन पाया। फिर से कोशिश करें।")) }));
  }
  // The finished video is fetched in the background the moment it exists, so a tap on Share hands the FILE to
  // WhatsApp (voice + music included) instead of a link — see shareFile.
  const videoBlob = useRef<{ url: string; blob: Blob } | null>(null);
  useEffect(() => {
    const u = video.url;
    if (!u || videoBlob.current?.url === u) return;
    let gone = false;
    fetch(`${u}?v=${date}`, { cache: "no-store" }).then((r) => (r.ok ? r.blob() : null)).then((b) => { if (!gone && b) videoBlob.current = { url: u, blob: b }; }).catch(() => {});
    return () => { gone = true; };
  }, [video.url, date]);
  async function shareVideo() {
    setVideo((v) => ({ ...v, sharing: true }));
    const ready = videoBlob.current?.url === video.url ? videoBlob.current.blob : null;
    const r = await shareFile(`${video.url}?v=${date}`, caption, `shubhora-${date}.mp4`, "video/mp4", ready);
    setVideo((v) => ({ ...v, sharing: false, err: r === "downloaded" ? (en ? "Video saved — post it to Status from your gallery." : "वीडियो सेव हो गया — गैलरी से Status पर लगाएँ।") : r === "failed" ? (en ? "Could not share the video. Please try again." : "वीडियो भेज नहीं पाए। फिर से कोशिश करें।") : "" }));
    return r;
  }

  // The pieces, each drawn the same way in both layouts.
  const whyBox = <>
      {(why || words?.photo) && (
        <div className="rounded-xl bg-surface2 px-3 py-2 text-xs text-muted">
          {why && <p><b className="text-ink">💡 {en ? "Why this post: " : "यह पोस्ट क्यों: "}</b>{why}</p>}
          {words?.photo && <p className={why ? "mt-0.5" : ""}><b className="text-ink">🖼️ {en ? "Photo: " : "फ़ोटो: "}</b>{photoWords(words.photo, en)}</p>}
        </div>
      )}
  </>;
  const shareButton = <>
      <button type="button" onClick={share} disabled={state === "sharing"} className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 py-3.5 text-base font-semibold text-white disabled:opacity-70">
        {state === "sharing" ? <LoaderCircle className="h-5 w-5 animate-spin" /> : state === "shared" ? <Check className="h-5 w-5" /> : <Share2 className="h-5 w-5" />}
        {state === "shared" ? t.sent : state === "downloaded" ? t.downloaded : state === "failed" && failAt === "share" ? "❌" : video.url ? (en ? "Share on WhatsApp — video with voice" : "WhatsApp पर भेजें — आवाज़ वाला वीडियो") : t.shareWa}
      </button>
      {state === "failed" && failAt === "share" && <p role="alert" className="-mt-1 text-center text-xs font-semibold text-danger">{en ? "Could not share. Please try again." : "भेज नहीं पाए। फिर से कोशिश करें।"}</p>}
  </>;
  const pictureOnly = <>
      {video.url && <button type="button" onClick={shareImage} disabled={state === "sharing"} className="-mt-1 w-full text-center text-xs font-semibold text-muted underline">{en ? "Share the picture only" : "सिर्फ़ तस्वीर भेजें"}</button>}
  </>;
  const videoButton = (
        <button type="button" onClick={openVideo} className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2.5 text-sm font-semibold text-ink">
          <Clapperboard className="h-4 w-4 text-brand" /> {en ? "Status video" : "स्टेटस वीडियो"}{plan === "free" && <span className="rounded-full bg-good/15 px-1.5 text-[10px] text-good">FREE</span>}
        </button>
  );
  const saveButton = <>
      <button type="button" onClick={save} disabled={state === "saving"} className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-border px-3 py-2.5 text-sm font-medium disabled:opacity-60">
        {state === "saving" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : state === "saved" ? <Check className="h-4 w-4 text-good" /> : <Download className="h-4 w-4" />} {state === "saved" ? t.downloaded : t.download}
      </button>
      {state === "failed" && failAt === "save" && <p role="alert" className="-mt-1 text-center text-xs font-semibold text-danger">{en ? "Could not save the picture. Please try again." : "तस्वीर सेव नहीं हुई। फिर से कोशिश करें।"}</p>}
      {sizeUrl(src, "story") && <div className="rounded-xl border border-border bg-surface px-3 py-2">
        <p className="text-[11px] font-semibold text-muted">{en ? "Same poster, other sizes (no new picture is made):" : "यही poster, दूसरे size में (नई तस्वीर नहीं बनती):"}</p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {SIZE_KEYS.map((k) => <button key={k} type="button" disabled={sizing !== ""} onClick={() => void saveSize(k)} className="inline-flex min-h-8 items-center gap-1 rounded-full border border-border px-2.5 text-[12px] font-semibold disabled:opacity-60">{sizing === k ? <LoaderCircle className="h-3 w-3 animate-spin" /> : <Download className="h-3 w-3 text-brand" />} {en ? SIZES[k].en : SIZES[k].hi}</button>)}
        </div>
      </div>}
  </>;
  const captionAndOld = <>
      <CaptionBox posterId={poster.id} hi={!en} />
      {profile && onEdited && plan !== "free" && <VersionsBox profileId={profile.id} date={date} hi={!en} onKept={() => onEdited(undefined, true)} />}
  </>;
  const small = (on: boolean) => `inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-2 text-sm font-semibold disabled:opacity-60 ${on ? "border-brand bg-brand-soft text-brand-ink" : "border-border bg-surface text-ink"}`;

  return (
    <div className="space-y-3">
      <div className="relative rounded-2xl overflow-hidden border border-border bg-surface2 shadow-card">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={poster.title} className={`w-full aspect-[4/5] object-cover transition-opacity ${restyling ? "opacity-50" : ""}`} />
        {restyling && <div className="absolute inset-0 grid place-items-center"><LoaderCircle className="h-8 w-8 animate-spin text-white drop-shadow" /></div>}
        {profile && onEdited && <button type="button" onClick={() => setEditing(true)} className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/55 px-2.5 py-1.5 text-xs font-semibold text-white backdrop-blur"><Pencil className="h-3.5 w-3.5" /> {en ? "Edit" : "बदलें"}</button>}
      </div>

      {compact ? (<>
        {shareButton}
        <div className={`grid gap-2 ${profile && onEdited ? "grid-cols-3" : "grid-cols-2"}`}>
          {profile && onEdited && <button type="button" disabled={restyling} onClick={() => setEditing(true)} className={small(false)}><Pencil className="h-4 w-4 text-brand" /> {en ? "Edit" : "बदलें"}</button>}
          <button type="button" aria-expanded={panel === "post"} onClick={() => setPanel(panel === "post" ? "" : "post")} className={small(panel === "post")}><Send className="h-4 w-4 text-brand" /> {en ? "Post to" : "Post करें"}</button>
          <button type="button" aria-expanded={panel === "more"} onClick={() => setPanel(panel === "more" ? "" : "more")} className={small(panel === "more")}><Ellipsis className="h-4 w-4 text-brand" /> {en ? "More" : "और"}</button>
        </div>
        {panel === "post" && <SocialPostButton posterId={poster.id} />}
        {panel === "more" && <>
          {pictureOnly}
          <div className="grid grid-cols-2 gap-2">{videoButton}{saveButton}</div>
          {captionAndOld}
          {whyBox}
        </>}
      </>) : (<>
        {whyBox}
      {profile && onEdited && (
        <button type="button" disabled={restyling} onClick={() => setEditing(true)} className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-brand/40 bg-brand-soft px-3 py-2.5 text-sm font-semibold text-brand-ink disabled:opacity-60">
          <Pencil className="h-4 w-4" /> {en ? "Edit — words, photo, colour, design" : "बदलें — शब्द, फ़ोटो, रंग, डिज़ाइन"}
        </button>
      )}
        {shareButton}
        {pictureOnly}
        <div className="grid grid-cols-2 gap-2">
          {videoButton}
          <SocialPostButton posterId={poster.id} />
        </div>
        {saveButton}
        {captionAndOld}
      </>)}

      {video.open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 md:items-center" onClick={() => setVideo((v) => ({ ...v, open: false }))}>
          <div className="w-full max-w-md rounded-t-3xl bg-surface p-4 md:rounded-3xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="mb-2 text-base font-bold">🎬 {en ? "Status video (10 s)" : "स्टेटस वीडियो (10 सेकंड)"}</h3>
            <div className="mx-auto aspect-[9/16] max-h-[52dvh] overflow-hidden rounded-2xl bg-black">
              {video.busy ? <div className="grid h-full place-items-center text-white/80"><div className="text-center text-sm"><LoaderCircle className="mx-auto mb-2 h-6 w-6 animate-spin" />{en ? "Making your video…" : "आपका वीडियो बन रहा है…"}</div></div>
                : video.url ? <video src={`${video.url}?v=${date}-${video.music}-${video.voiceOn ? 1 : 0}`} className="h-full w-full" controls autoPlay playsInline loop /> : <div className="grid h-full place-items-center px-6 text-center text-sm text-white/70">{video.err || (en ? "Choose music & voice, then tap Make video" : "म्यूज़िक और आवाज़ चुनें, फिर 'वीडियो बनाएँ' दबाएँ")}</div>}
            </div>
            {VOICE && <div className="mt-3 rounded-xl border border-border p-2.5 text-xs">
              <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={video.voiceOn} disabled={plan === "free"} onChange={(e) => setVideo((v) => ({ ...v, voiceOn: e.target.checked }))} /><Mic className="h-3.5 w-3.5 text-brand" /> {en ? "Voice wish (AI voice)" : "आवाज़ में शुभकामना (AI की आवाज़)"}{plan === "free" && <span className="rounded-full bg-[#12144a] px-1.5 text-[10px] text-white">Growth Plan</span>}</label>
              {video.voiceOn && (
                <div className="mt-2 space-y-2">
                  <div className="flex flex-wrap gap-1">{LANGS.map((l) => <button key={l.key} type="button" disabled={video.scriptBusy} onClick={() => freshScript(video.withName, video.withPhone, l.key)} className={`rounded-full border px-2 py-0.5 ${video.lang === l.key ? "border-brand bg-brand-soft text-brand-ink font-semibold" : "border-border text-muted"}`}>{l.label}</button>)}</div>
                  <div className="flex flex-wrap gap-1.5">{([["female", en ? "Woman 1" : "महिला 1"], ["female2", en ? "Woman 2" : "महिला 2"], ["male", en ? "Man 1" : "पुरुष 1"], ["male2", en ? "Man 2" : "पुरुष 2"]] as const).map(([k, l]) => <button key={k} type="button" onClick={() => setVideo((v) => ({ ...v, gender: k }))} className={`rounded-full border px-2 py-0.5 ${video.gender === k ? "border-brand bg-brand-soft text-brand-ink font-semibold" : "border-border text-muted"}`}>{l}</button>)}</div>
                  <textarea value={video.script} onChange={(e) => setVideo((v) => ({ ...v, script: e.target.value }))} rows={3} placeholder={video.scriptBusy ? (en ? "Writing…" : "लिख रहे हैं…") : (en ? "What the voice says" : "आवाज़ क्या बोलेगी")} className="w-full rounded-lg border border-border bg-surface px-2.5 py-2 text-sm" />
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1"><input type="checkbox" checked={video.withName} onChange={(e) => freshScript(e.target.checked, video.withPhone)} /> {en ? "Say my name" : "मेरा नाम बोले"}</label>
                    <label className="inline-flex items-center gap-1"><input type="checkbox" checked={video.withPhone} onChange={(e) => freshScript(video.withName, e.target.checked)} /> {en ? "Say my phone number" : "फ़ोन नंबर बोले"}</label>
                    <button type="button" disabled={video.scriptBusy} onClick={() => freshScript()} className="ml-auto inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-muted"><RefreshCw className={`h-3 w-3 ${video.scriptBusy ? "animate-spin" : ""}`} /> {en ? "New words" : "नए शब्द"}</button>
                  </div>
                  <p className="text-[11px] text-faint">{en ? "Usually: a wish and your business name only (people who see it already know you). The music gets softer when the voice speaks." : "आम तौर पर: शुभकामना और सिर्फ़ आपके business का नाम (देखने वाले आपको जानते हैं)। आवाज़ बोलते समय म्यूज़िक अपने-आप धीमा हो जाता है।"}</p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button type="button" disabled={caps.busy || video.script.trim().length < 3} onClick={() => void captionsFile()} className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 font-semibold text-ink disabled:opacity-60">{caps.busy ? <LoaderCircle className="h-3 w-3 animate-spin" /> : <Download className="h-3 w-3 text-brand" />} {en ? "Captions file (.srt)" : "Captions file (.srt)"}</button>
                    <button type="button" disabled={caps.busy} onClick={() => void openings()} className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-muted">{en ? "Try an opening line" : "शुरुआत की line आज़माएँ"}</button>
                  </div>
                  {caps.hooks.length > 0 && <div className="space-y-1">
                    {caps.hooks.map((h) => <button key={h.kind} type="button" onClick={() => setVideo((v) => ({ ...v, script: `${h.text} ${v.script.replace(/^.*?[।.!?]\s*/, "")}`.trim() }))} className="block w-full rounded-lg border border-dashed border-border px-2 py-1 text-left text-[11px] text-ink">{h.text}</button>)}
                    <p className="text-[10px] text-faint">{en ? "Tap one: it becomes the first line. Post the three on three days and keep the one that brings calls." : "एक पर tap करें: वह पहली line बन जाती है। तीनों को तीन दिन post करें, जो call लाए वही रखें।"}</p>
                  </div>}
                  {caps.music.length > 0 && <ul className="list-disc space-y-0.5 pl-4 text-[10px] text-faint">{caps.music.map((m) => <li key={m}>{m}</li>)}</ul>}
                </div>
              )}
            </div>}
            {video.err && !video.busy && <p className="mt-2 text-xs text-danger">{video.err}</p>}
            <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs"><Music2 className="h-3.5 w-3.5 text-muted" />
              {MUSIC.map((m) => <button key={m.key} type="button" disabled={video.busy} onClick={() => setVideo((v) => ({ ...v, music: m.key }))} className={`rounded-full border px-2.5 py-1 ${video.music === m.key ? "border-brand bg-brand-soft text-brand-ink font-semibold" : "border-border text-muted"}`}>{en ? m.en : m.hi}</button>)}
            </div>
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={() => setVideo((v) => ({ ...v, open: false }))} className="rounded-xl border border-border px-3 py-2.5 text-sm text-muted">{en ? "Close" : "बंद"}</button>
              <button type="button" disabled={video.busy || (video.voiceOn && video.script.trim().length < 3)} onClick={() => makeVideo()} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl grad-brand px-3 py-2.5 text-sm font-semibold text-white disabled:opacity-60"><Clapperboard className="h-4 w-4" /> {en ? "Make video" : "वीडियो बनाएँ"}</button>
              <button type="button" disabled={!video.url || video.busy || video.sharing} onClick={shareVideo} className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">{video.sharing ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Share2 className="h-4 w-4" />} {en ? "Share" : "Share"}</button>
            </div>
          </div>
        </div>
      )}
      {editing && profile && onEdited && <PosterEditor profile={profile} date={date} dayOverrides={dayOverrides} words={words} src={src} design={style} onClose={() => setEditing(false)} onSaved={async (design) => { setEditing(false); await onEdited(design); setBump(Date.now()); }} onKept={async () => { setEditing(false); await onEdited(undefined, true); setBump(Date.now()); }} />}
    </div>
  );
}
