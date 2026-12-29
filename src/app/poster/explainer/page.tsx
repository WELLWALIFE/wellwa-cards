"use client";
// Long video from your own words: paste or type the text, the AI reads it out over your photos, and the video is
// exactly as long as the text (about 150 words a minute, up to 10 minutes). No AI writing — every word is yours.
import { useEffect, useMemo, useRef, useState } from "react";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { useT } from "@/lib/poster-i18n";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronLeft, Clapperboard, Download, ImagePlus, LoaderCircle, Mic, Pencil, Share2, Sparkles, X, Trash2, Volume2, Square } from "lucide-react";
import { api, isLoggedIn, uploadImage, shareFile, downloadPoster, LANGS, uploadAudio } from "@/lib/poster-client";
import { compressToFile } from "@/lib/image-utils";
import { AddCredits } from "@/components/poster/add-credits";
import { confirmSpend } from "@/components/poster/confirm-spend";
import { VideoFeedback } from "@/components/poster/video-feedback";
import { goBack } from "@/lib/nav-back";
import { VideoSteps, CostLine } from "@/components/poster/video-steps";
import { EXPLAINER_MAX_MIN, explainerCredits, explainerMinutes } from "@/lib/media/ad-pricing";
import { EXPLAINER_CREDITS_PER_MIN } from "@/lib/media/ad-pricing";
import { EL_VOICES, AUDIO_TAGS, EL_KEYS } from "@/lib/reel-voices";

type Job = { id: string; kind?: string; status: string; output_url: string | null; error: string | null; created_at: string; cost?: number; progress?: { text?: string } | null; input?: { title?: string } };
type MyProduct = { id: string; name: string; photo_url: string | null; photos?: { url: string; role?: string }[] };
type BrandProfile = { id: string; name: string; phone?: string | null; logo_url?: string | null; is_default?: boolean; layout?: { accent?: string } };
const MUSIC = [["", "No music"], ["calm-ambient", "Calm"], ["inspiring-motivational", "Inspiring"], ["upbeat-corporate", "Upbeat"], ["indian-sitar", "Indian"], ["festive-diwali", "Festive"]] as const;
// ElevenLabs voices only (owner, 29 Dec 2026: "वीडियो में जेमिनी वॉइस नहीं यूज करना चाहता").
const VOICES: readonly (readonly [string, string])[] = EL_VOICES.map((v) => [v.key, v.en] as const);
const OFFLINE = "No internet — please try again.";
const MONEY_BACK = "Your credits have been returned.";
function failLine(raw: string | null | undefined): string {
  const e = String(raw ?? "").toLowerCase();
  if (e.startsWith("paused")) return "Paused — the AI picture service is busy right now. Your video will continue by itself from where it stopped; your credits are safe.";
  if (e.includes("cancel")) return "You stopped this video. Any credits we did not use have been returned.";
  if (e.includes("try again in a few minutes")) return String(raw);   // the engine said exactly what happened
  if (/tts|voice|speech|audio/.test(e)) return `The voice could not be recorded. ${MONEY_BACK}`;
  if (/upload|ffmpeg|timeout|timed out|render|encode|finish/.test(e)) return `The video could not be finished. ${MONEY_BACK}`;
  return `Something went wrong. ${MONEY_BACK}`;
}

/** How long a recording is, read in the browser before it is sent — it sets the video's length and its price. */
function audioSeconds(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const a = new Audio();
    const done = (n: number) => { URL.revokeObjectURL(url); resolve(Number.isFinite(n) && n > 0 ? n : 0); };
    a.preload = "metadata";
    a.onloadedmetadata = () => done(a.duration);
    a.onerror = () => done(0);
    setTimeout(() => done(a.duration), 8000);
    a.src = url;
  });
}

export default function LongVideo() {
  const router = useRouter();
  const { lang: uiLang } = useT(); const hiUi = uiLang !== "en";   // only for the "are you sure" sheet
  const [ready, setReady] = useState(false);
  const [script, setScript] = useState("");
  const [title, setTitle] = useState("");
  const [lang, setLang] = useState("hinglish");
  const [voiceStyle, setVoiceStyle] = useState("el-raju");
  const [music, setMusic] = useState("calm-ambient");
  const [captions, setCaptions] = useState(true);
  const [autoTags, setAutoTags] = useState(true);   // the AI directs the ElevenLabs voice (owner, 29 Dec 2026: "ऑटो होना चाहिए")
  const [wide, setWide] = useState(true);
  const [photos, setPhotos] = useState<string[]>([]);
  // Whose video this is. Somebody with two businesses should not have to switch their default profile to make a
  // video for the second one — the name, number and logo on the video follow whichever brand is picked here.
  const [profiles, setProfiles] = useState<BrandProfile[]>([]);
  const [brandId, setBrandId] = useState("");
  const [busy, setBusy] = useState("");
  // Every message sits next to the control that caused it: makeErr right above "Make my video", voiceErr under the recording link,
  // photoErr under the photo strip. Job rows keep their own line (and their own credit packs).
  const [makeErr, setMakeErr] = useState(""); const [voiceErr, setVoiceErr] = useState(""); const [photoErr, setPhotoErr] = useState("");
  // textErr: why "Make my video" did nothing for want of words — shown right under the words box (where the owner is taken), not down at the button.
  const [textErr, setTextErr] = useState("");
  const textErrRef = useRef<HTMLParagraphElement | null>(null);
  const scriptRef = useRef<HTMLTextAreaElement | null>(null);
  // Every voice has a short sample at /voices/<key>.mp3 (public/voices) — tap a voice to hear it (owner, 29 Dec 2026).
  const sample = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState("");
  function hear(key: string) {
    if (!sample.current) { sample.current = new Audio(); sample.current.onended = () => setPlaying(""); }
    if (playing === key) { sample.current.pause(); setPlaying(""); return; }
    sample.current.src = `/voices/${key}.mp3`; sample.current.currentTime = 0;
    sample.current.play().then(() => setPlaying(key)).catch(() => setPlaying(""));
  }
  useEffect(() => () => { sample.current?.pause(); }, []);
  /** Drops an audio tag where the cursor is in the words box (owner, 29 Dec 2026: "कहाँ रुकना है, कहाँ thoughtful"). */
  function insertTag(tag: string) {
    const el = scriptRef.current;
    const at = el ? el.selectionStart ?? script.length : script.length;
    const before = script.slice(0, at), after = script.slice(at);
    const next = `${before}${before && !/\s$/.test(before) ? " " : ""}${tag} ${after.replace(/^\s+/, "")}`.slice(0, 9000);
    setScript(next);
    requestAnimationFrame(() => { if (el) { el.focus(); const p = Math.min(next.length, at + tag.length + 2); el.setSelectionRange(p, p); } });
  }
  const [needCredits, setNeedCredits] = useState<number | null>(null);
  const [credits, setCredits] = useState<number | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [ownVoice, setOwnVoice] = useState("");
  const [ownVoiceName, setOwnVoiceName] = useState("");
  const [ownSeconds, setOwnSeconds] = useState(0);        // the recording's length, measured in the browser
  const [stopping, setStopping] = useState("");
  const [deleting, setDeleting] = useState("");
  const [retrying, setRetrying] = useState("");
  const [rowMsg, setRowMsg] = useState<Record<string, { t: string; ok: boolean }>>({});
  const [rowNeed, setRowNeed] = useState<{ id: string; cost: number | null } | null>(null);   // credit packs under the job row whose "Try again" was refused
  const setRow = (id: string, t: string, ok = false) => setRowMsg((m) => ({ ...m, [id]: { t, ok } }));
  const clearRow = (id: string) => { setRowMsg((m) => { const n = { ...m }; delete n[id]; return n; }); setRowNeed((x) => (x?.id === id ? null : x)); };

  const brand = useMemo(() => profiles.find((p) => p.id === brandId) ?? null, [profiles, brandId]);
  // With a recording, the recording sets the length and the price; the text (if any) only helps the spelling.
  const audioMinutes = ownVoice && ownSeconds > 0 ? Math.min(EXPLAINER_MAX_MIN, Math.max(0.5, ownSeconds / 60)) : 0;
  const minutes = useMemo(() => (audioMinutes ? audioMinutes : explainerMinutes(script)), [script, audioMinutes]);
  const cost = useMemo(() => (audioMinutes ? Math.max(20, Math.ceil(audioMinutes) * 10) : explainerCredits(script)), [script, audioMinutes]);
  const words = script.trim().split(/\s+/).filter(Boolean).length;
  const tooLong = ownVoice ? ownSeconds > EXPLAINER_MAX_MIN * 60 + 30 : minutes >= EXPLAINER_MAX_MIN && words > EXPLAINER_MAX_MIN * 170;
  const canMake = ownVoice ? ownSeconds >= 5 : words >= 25;

  async function refresh() {
    const r = await fetch("/api/media/jobs?kind=explainer", { cache: "no-store" }).then((x) => x.json()).catch(() => ({}));
    setJobs(((r.jobs ?? []) as Job[]).filter((j) => j.kind === "explainer"));
    if (typeof r.credits === "number") setCredits(r.credits);
  }
  useEffect(() => { (async () => {
    if (!(await isLoggedIn())) { router.replace("/login?next=/poster/explainer"); return; }
    setReady(true); refresh();
    api<{ profiles?: BrandProfile[] }>("/api/poster/profiles")
      .then((r) => { const list = r.data.profiles ?? []; setProfiles(list); setBrandId((list.find((p) => p.is_default) ?? list[0])?.id ?? ""); })
      .catch(() => {});
    api<{ products?: MyProduct[] }>("/api/poster/products")
      .then((r) => { const urls = (r.data.products ?? []).flatMap((p) => [...(p.photos ?? []).map((x) => x.url), ...(p.photo_url ? [p.photo_url] : [])]).filter(Boolean);
        setPhotos((g) => (g.length ? g : [...new Set(urls)].slice(0, 8))); })
      .catch(() => {});
  })(); }, [router]);
  useEffect(() => { if (!jobs.some((j) => j.status === "queued" || j.status === "running")) return; const t = setInterval(refresh, 6000); return () => clearInterval(t); }, [jobs]);

  async function addPhoto(file: File | null) {
    if (!file || photos.length >= 12) return;
    setBusy("img"); setPhotoErr("");
    let u: string | null = null;
    try { u = await uploadImage(await compressToFile(file, "slide.jpg", 1600, 0.86), "product"); } catch { u = null; }
    setBusy("");
    if (u) setPhotos((g) => [...g, u!].slice(0, 12)); else setPhotoErr("Could not upload the photo. Please try again.");
  }

  async function addVoice(file: File | null) {
    if (!file) return;
    setBusy("voice"); setVoiceErr("");
    let r: { url?: string; error?: string } = {};
    try { r = await uploadAudio(file); } catch { r = { error: OFFLINE }; }
    setBusy("");
    if (!r.url) { setVoiceErr(r.error || "Could not upload that recording."); return; }
    setTextErr(""); setMakeErr("");
    setOwnVoice(r.url); setOwnVoiceName(file.name.replace(/\.[^.]+$/, "").slice(0, 48));
    setOwnSeconds(await audioSeconds(file));
  }

  async function make() {
    // The button is never silently dead: say what is missing right under the words box and bring that message on screen.
    if (!canMake || tooLong) {
      setMakeErr("");
      setTextErr(tooLong ? `The words are longer than ${EXPLAINER_MAX_MIN} minutes. Please shorten them.`
        : ownVoice ? "Your recording is too short (under 5 seconds). Add a longer one." : "Write at least 25 words first, or add your own recording.");
      setTimeout(() => textErrRef.current?.scrollIntoView({ block: "center", behavior: "smooth" }), 30);
      return;
    }
    if (!(await confirmSpend({ cost, have: credits, what: "Start making the video?" }))) return;
    setBusy("make"); setMakeErr(""); setTextErr(""); setNeedCredits(null);
    try {
      const r = await fetch("/api/media/explainer", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ script, title, lang, voiceStyle, music, photos, voiceUrl: ownVoice || undefined, audioSeconds: ownVoice ? ownSeconds : undefined, style: "images", captions, autoTags, formats: [wide ? "wide" : "reel"],
          brandName: brand?.name ?? "", phone: brand?.phone ?? "", logoUrl: brand?.logo_url ?? "", accent: brand?.layout?.accent ?? "" }),
      }).then(async (x) => ({ ok: x.ok, status: x.status, data: (await x.json().catch(() => ({}))) as Record<string, unknown> }))
        .catch(() => ({ ok: false, status: 0, data: {} as Record<string, unknown> }));
      if (!r.ok) {
        setMakeErr(String(r.data.error ?? "") || (r.status === 0 ? OFFLINE : "Could not start the video."));
        if (r.status === 402) setNeedCredits(Math.max(20, Number(r.data.cost) || cost));
        return;
      }
      refresh();
      window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
    } finally { setBusy(""); }
  }

  // Same video, same job, no second charge: the worker still has the recordings and slides it finished last time,
  // so this carries on rather than starting the script over.
  async function retryJob(j: Job) {
    setRetrying(j.id); clearRow(j.id);
    try {
      const r = await fetch("/api/media/jobs", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: j.id }) });
      const d = await r.json().catch(() => ({}));
      // A refused retry (402) shows its credit packs right under THIS video, not in the Make form far above.
      if (!r.ok) { setRow(j.id, d.error || "Could not start it again."); if (r.status === 402) setRowNeed({ id: j.id, cost: Number(d.cost) || null }); return; }
      refresh();
    } catch { setRow(j.id, OFFLINE); }
    finally { setRetrying(""); }
  }

  async function stopJob(j: Job) {
    if (!(await confirmSheet({ title: hiUi ? "ये video रोक दें?" : "Stop this video?", body: hiUi ? "जो credits अभी इस्तेमाल नहीं हुए, वे आपको वापस मिल जाएँगे।" : "The credits we have not used yet come back to you.", ok: hiUi ? "रोक दें" : "Stop", hi: hiUi }))) return;
    setStopping(j.id); clearRow(j.id);
    try {
      const r = await fetch(`/api/media/jobs?id=${j.id}`, { method: "DELETE" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setRow(j.id, d.error || "Could not stop it. Please try again."); return; }
      const refunded = typeof d.refunded === "number" ? d.refunded : null;
      setRow(j.id, refunded === null ? "Stopped. Any credits we did not use have been returned." : refunded > 0 ? `Stopped — ${refunded} credits returned.` : "Stopped.", true);
      refresh();
    } catch { setRow(j.id, "Could not stop it. Please try again."); }
    finally { setStopping(""); }
  }
  // Gone for good: the video file and the row. Asked for, and confirmed, because there is no undo.
  async function deleteJob(j: Job) {
    if (!(await confirmSheet({ title: hiUi ? "ये video delete कर दें?" : "Delete this video?", body: hiUi ? "यह वापस नहीं आएगी।" : "It cannot be brought back.", ok: hiUi ? "Delete करें" : "Delete", danger: true, hi: hiUi }))) return;
    setDeleting(j.id); clearRow(j.id);
    try {
      const r = await fetch(`/api/media/jobs?id=${j.id}`, { method: "DELETE" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setRow(j.id, d.error || "Could not delete it. Please try again."); return; }
      setJobs((list) => list.filter((x) => x.id !== j.id));
    } catch { setRow(j.id, "Could not delete it. Please try again."); }
    finally { setDeleting(""); }
  }


  if (!ready) return <div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
  const inp = "w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-sm outline-none focus:border-brand";
  const chip = (on: boolean) => `rounded-full border px-3 py-1.5 text-xs ${on ? "border-brand bg-brand-soft text-brand-ink font-semibold" : "border-border"}`;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => goBack(router, "/poster/videos")} className="text-muted"><ChevronLeft className="h-5 w-5" /></button>
        <h1 className="flex flex-1 items-center gap-1.5 text-lg font-bold"><Clapperboard className="h-5 w-5 text-brand" /> Long video</h1>
        {credits !== null && <span className="rounded-full bg-surface2 px-2.5 py-1 text-xs font-semibold text-muted">{credits} credits</span>}
      </div>
      <VideoSteps step={canMake ? 3 : 2} hi={false} note={canMake ? "subtitles, pictures, voice — then Make" : "your words (or a recording)"} />
      <p className="text-xs text-muted">Write or paste what you want to say. The AI reads it in your language over your photos. The video is as long as your text — up to {EXPLAINER_MAX_MIN} minutes.</p>

      <div className="space-y-3 rounded-xl border border-border p-3">
        {profiles.length > 1 && (
          <div>
            <p className="mb-1 text-xs font-semibold text-muted">Which business is this video for?</p>
            <div className="flex flex-wrap gap-1.5">
              {profiles.map((p) => <button key={p.id} type="button" onClick={() => setBrandId(p.id)} className={chip(p.id === brandId)}>{p.name}</button>)}
            </div>
            <p className="mt-1 text-[11px] text-muted">Its name, phone number and logo go on the video.</p>
          </div>
        )}
        <input className={inp} placeholder="Title on the first slide (optional)" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={70} />
        <div>
          <textarea ref={scriptRef} className={`${inp} min-h-56 leading-relaxed`} placeholder={ownVoice
              ? "Optional — we listen to your recording and write the words down ourselves.\n\nPaste the text here only if you want the exact spellings of names and brands in the subtitles."
              : "What do you want to say?\n\nLeave a blank line between topics — each one becomes a slide.\n\nExample:\nNamaste, I am Rajesh from Sharma Sweets.\n\nWe have been making fresh sweets since 2012…"}
            value={script} onChange={(e) => { setScript(e.target.value.slice(0, 9000)); setTextErr(""); }} />
          <div className="mt-1 flex flex-wrap justify-between gap-2 text-xs">
            <span className="text-muted">{ownVoice && ownSeconds > 0
              ? <>Recording: {ownSeconds < 60 ? `${Math.round(ownSeconds)} sec` : `${Math.floor(ownSeconds / 60)} min ${Math.round(ownSeconds % 60)} sec`}{words > 0 && <> · {words} words of text</>}</>
              : <>{words} words {words > 0 && <>· {minutes < 1 ? "under a minute" : `about ${Math.round(minutes * 10) / 10} minutes`}</>}</>}</span>
            <span className={tooLong ? "font-semibold text-danger" : "text-muted"}>{tooLong ? `Longer than ${EXPLAINER_MAX_MIN} minutes — please shorten it` : cost > 0 ? `${cost} credits` : ""}</span>
          </div>
          {textErr && (!canMake || tooLong) && <p ref={textErrRef} className="mt-1.5 rounded-lg border border-danger/40 bg-danger/10 px-2.5 py-1.5 text-xs font-semibold text-danger">{textErr}</p>}
        </div>

        <div>
          <p className="mb-1 text-xs font-semibold text-muted">Subtitles</p>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={() => setCaptions(true)} className={chip(captions)}>On — words appear as they are spoken</button>
            <button type="button" onClick={() => setCaptions(false)} className={chip(!captions)}>Off</button>
          </div>
          <p className="mt-1 text-[11px] text-muted">Every video is made the same careful way: an AI picture that matches each point, your own photos where they fit, a slow camera move on each picture, and smooth changes that follow the voice.</p>
        </div>

        <div><p className="mb-1 text-xs font-semibold text-muted">Language of the voice</p><div className="flex flex-wrap gap-1.5">{LANGS.map((l) => <button key={l.key} type="button" onClick={() => setLang(l.key)} className={chip(lang === l.key)}>{l.label}</button>)}</div></div>
        <div>
          <p className="mb-1 text-xs font-semibold text-muted">Voice</p>
          {ownVoice ? (
            <div className="flex items-center gap-2 rounded-lg border border-brand bg-brand-soft px-3 py-2 text-xs">
              <Mic className="h-4 w-4 shrink-0 text-brand" />
              <span className="min-w-0 flex-1 truncate font-semibold text-brand-ink">{ownVoiceName || "Your own recording"}</span>
              <button type="button" onClick={() => { setOwnVoice(""); setOwnVoiceName(""); setOwnSeconds(0); setTextErr(""); }} className="shrink-0 text-muted" aria-label="Remove"><X className="h-4 w-4" /></button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5">{VOICES.map(([k, l]) => <button key={k} type="button" onClick={() => { setVoiceStyle(k); hear(k); }} className={`${chip(voiceStyle === k)} inline-flex items-center gap-1`}>{playing === k ? <Square className="h-3 w-3 fill-current" /> : <Volume2 className="h-3 w-3" />}{l}</button>)}</div>
          )}
          {!ownVoice && <p className="mt-1 text-[11px] text-muted">Tap a voice to hear it. These are ElevenLabs voices.</p>}
          {!ownVoice && (EL_KEYS as readonly string[]).includes(voiceStyle) && (
            <div className="mt-2 rounded-lg border border-border bg-surface2 px-2.5 py-2">
              <p className="mb-1 text-[11px] font-semibold text-muted">Direction for the voice — where to pause, think, get excited</p>
              <div className="flex flex-wrap gap-1.5">
                <button type="button" onClick={() => setAutoTags(true)} className={chip(autoTags)}>Auto — the AI decides</button>
                <button type="button" onClick={() => setAutoTags(false)} className={chip(!autoTags)}>I will place them</button>
              </div>
              {autoTags
                ? <p className="mt-1 text-[11px] text-muted">You do nothing. The AI reads your text and tells the voice where to pause, sound thoughtful or excited. Your words are never changed, and subtitles never show the directions.</p>
                : <><p className="mb-1 mt-1.5 text-[11px] text-muted">Tap one to drop it where your cursor is in the text. Nobody hears the tag; the voice follows it.</p>
                  <div className="flex flex-wrap gap-1.5">{AUDIO_TAGS.map((t) => <button key={t.tag} type="button" onClick={() => insertTag(t.tag)} className="rounded-full border border-border px-2.5 py-1 text-[11px]">{t.hi} · {t.en}</button>)}</div></>}
            </div>
          )}
          <label className="mt-1.5 inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-brand-ink">
            {busy === "voice" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Mic className="h-4 w-4" />}
            {ownVoice ? "Use a different recording" : "Or use my own recording (mp3)"}
            <input type="file" accept="audio/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; addVoice(f ?? null); }} />
          </label>
          {voiceErr && <p className="mt-1.5 rounded-lg border border-danger/40 bg-danger/10 px-2.5 py-1.5 text-xs font-semibold text-danger">{voiceErr}</p>}
          <p className="mt-1 text-[11px] text-muted">{ownVoice
            ? "Your recording is the voice of the video, so the video is as long as your recording. You do not need to type anything. We write down what you said and match the pictures to it."
            : "Did you record it yourself, or make it somewhere else? Add it here. We put pictures, photos and music with it."}</p>
        </div>
        <div><p className="mb-1 text-xs font-semibold text-muted">Music</p><div className="flex flex-wrap gap-1.5">{MUSIC.map(([k, l]) => <button key={k || "none"} type="button" onClick={() => setMusic(k)} className={chip(music === k)}>{l}</button>)}</div></div>
        <div><p className="mb-1 text-xs font-semibold text-muted">Shape</p><div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={() => setWide(true)} className={chip(wide)}>Wide — YouTube, laptop</button>
          <button type="button" onClick={() => setWide(false)} className={chip(!wide)}>Tall — WhatsApp, Reels</button>
        </div>
        <p className="mt-1 text-[11px] text-muted">The pictures are made in this shape, so pick it before you start.</p></div>

        <div>
          <p className="mb-1 text-xs font-semibold text-muted">Your photos <span className="font-normal">— shown one after another while the voice speaks</span></p>
          <div className="flex flex-wrap gap-2">
            {photos.map((u, i) => (
              <span key={u} className="relative h-16 w-16 overflow-hidden rounded-lg border border-border">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={u} alt="" className="h-full w-full object-cover" />
                <button type="button" onClick={() => setPhotos(photos.filter((_, k) => k !== i))} className="absolute right-0.5 top-0.5 rounded-full bg-black/60 p-0.5 text-white" aria-label="Remove"><X className="h-3 w-3" /></button>
              </span>
            ))}
            {photos.length < 12 && (
              <label className="grid h-16 w-16 cursor-pointer place-items-center rounded-lg border-2 border-dashed border-border text-muted">
                {busy === "img" ? <LoaderCircle className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
                <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; addPhoto(f ?? null); }} />
              </label>
            )}
          </div>
          {photoErr && <p className="mt-1.5 rounded-lg border border-danger/40 bg-danger/10 px-2.5 py-1.5 text-xs font-semibold text-danger">{photoErr}</p>}
          <p className="mt-1 text-[11px] text-muted">No photos? That is fine. Each slide shows your words on a clean background with your name.</p>
        </div>

        {makeErr && <p className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm font-semibold text-danger">{makeErr}</p>}
        {needCredits !== null && <AddCredits onDone={() => { setNeedCredits(null); setMakeErr(""); refresh(); }} />}
        <CostLine hi={false} cost={cost} balance={credits} range={cost > 0 ? `${cost} credits (${EXPLAINER_CREDITS_PER_MIN} a minute, at least 20)` : "20 credits at least — 10 a minute"} />
        <button type="button" onClick={make} disabled={!!busy}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl grad-brand py-3.5 text-base font-semibold text-white disabled:opacity-60">
          {busy === "make" ? <><LoaderCircle className="h-5 w-5 animate-spin" /> Starting…</> : <><Sparkles className="h-5 w-5" /> Make my video{cost > 0 ? ` · ${cost} credits` : ""}</>}
        </button>
        <p className="text-center text-[11px] text-muted">A 10-minute video takes about 10–15 minutes to make. You can close this screen — it will be here in Your videos.</p>
      </div>

      {jobs.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-semibold">Your videos</p>
          {jobs.map((j, jobIdx) => (
            <div key={j.id} className="space-y-2 rounded-xl border border-border p-3">
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{j.input?.title || "Long video"}</span>
                <span className="text-xs text-muted">{new Date(j.created_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
              </div>
              {(j.status === "queued" || j.status === "running") && (
                <div className="space-y-2">
                  <p className="flex items-center gap-2 text-sm text-muted"><LoaderCircle className="h-4 w-4 animate-spin" /> {j.progress?.text || (j.status === "queued" ? "Waiting to start…" : "Making your video…")}</p>
                  <button type="button" onClick={() => stopJob(j)} disabled={stopping === j.id} className="w-full rounded-lg border border-border py-2 text-sm font-semibold disabled:opacity-60">{stopping === j.id ? "Stopping…" : "Stop this video"}</button>
                </div>
              )}
              {j.status === "failed" && (
                <div className="space-y-2">
                  <p className={`text-sm ${/^PAUSED/.test(String(j.error ?? "")) ? "text-muted" : "text-danger"}`}>{failLine(j.error)}</p>
                  {!/cancel/i.test(String(j.error ?? "")) && (
                    <button type="button" onClick={() => retryJob(j)} disabled={retrying === j.id}
                      className="w-full rounded-lg border border-border py-2 text-sm font-semibold disabled:opacity-60">
                      {retrying === j.id ? "Starting again…" : /^PAUSED/.test(String(j.error ?? "")) ? "Continue now (free)" : "Try again — carries on from where it stopped"}
                    </button>
                  )}
                  <button type="button" onClick={() => deleteJob(j)} disabled={deleting === j.id} className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-border py-2 text-sm font-semibold text-danger disabled:opacity-60"><Trash2 className="h-4 w-4" /> {deleting === j.id ? "Deleting…" : "Delete"}</button>
                </div>
              )}
              {j.status === "done" && j.output_url && (
                <div className="space-y-2">
                  <video src={j.output_url} controls playsInline preload={jobIdx === 0 ? "auto" : "metadata"} className="w-full rounded-lg bg-black" />
                  {jobIdx === 0 && <VideoFeedback jobId={j.id} hi={false} />}
                  <div className="grid grid-cols-3 gap-2">
                    <button type="button" onClick={async () => { clearRow(j.id); setRow(j.id, "Opening share…", true); const r = await shareFile(j.output_url!, j.input?.title || "My video", "long-video.mp4", "video/mp4"); if (r === "shared") setRow(j.id, "Shared — pick WhatsApp in the sheet that opened.", true); else if (r === "downloaded") setRow(j.id, "Saved to your Downloads folder.", true); else setRow(j.id, "Not shared. Tap Share to try again, or tap Save.", true); }} className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#25D366] py-2.5 text-sm font-semibold text-white"><Share2 className="h-4 w-4" /> Share</button>
                    <button type="button" onClick={async () => { clearRow(j.id); setRow(j.id, "Downloading — check your Downloads folder…", true); const ok = await downloadPoster(j.output_url!, "long-video.mp4"); if (ok) setRow(j.id, "Saved — check your Downloads folder.", true); else setRow(j.id, "Could not save — try again."); }} className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-border py-2.5 text-sm font-semibold"><Download className="h-4 w-4" /> Save</button>
                    <button type="button" onClick={() => deleteJob(j)} disabled={deleting === j.id} className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-border py-2.5 text-sm font-semibold text-danger disabled:opacity-60"><Trash2 className="h-4 w-4" /> {deleting === j.id ? "…" : "Delete"}</button>
                  </div>
                  {rowMsg[j.id] && <p className={`text-xs ${rowMsg[j.id].ok ? "text-muted" : "font-semibold text-danger"}`}>{rowMsg[j.id].t}</p>}
                  {/* Scene by scene: pictures, headings, words, voice. Only the scenes touched are made again. */}
                  <Link href={`/poster/explainer/edit?id=${j.id}`} className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-brand bg-brand-soft py-2.5 text-sm font-semibold text-brand-ink"><Pencil className="h-4 w-4" /> Edit — change a picture, heading or words</Link>
                  {j.progress?.text && /edit/i.test(j.progress.text) && <p className="text-xs text-muted">{j.progress.text}</p>}
                </div>
              )}
              {j.status !== "done" && rowMsg[j.id] && <p className={`text-xs ${rowMsg[j.id].ok ? "text-muted" : "font-semibold text-danger"}`}>{rowMsg[j.id].t}</p>}
              {rowNeed?.id === j.id && <AddCredits need={rowNeed.cost ?? undefined} have={credits ?? 0} onDone={() => { clearRow(j.id); refresh(); }} />}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
