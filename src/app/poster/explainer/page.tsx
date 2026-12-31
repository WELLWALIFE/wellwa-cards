"use client";
// Long video from your own words: paste or type the text, the AI reads it out over your photos, and the video is
// exactly as long as the text (about 150 words a minute, up to 10 minutes). No AI writing — every word is yours.
import { useEffect, useMemo, useRef, useState } from "react";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { useT } from "@/lib/poster-i18n";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { VideoAbout } from "@/components/poster/video-about";
import { ChevronLeft, Clapperboard, Download, Eraser, ImagePlus, LoaderCircle, Mic, Pencil, Share2, Sparkles, X, Trash2, Volume2, Square, Wand2, WifiOff, Type, Music, BadgeCheck, ChevronRight, Check } from "lucide-react";
import { api, isLoggedIn, uploadImage, shareFile, downloadPoster, fileNameFrom, LANGS, uploadAudio } from "@/lib/poster-client";
import { compressToFile } from "@/lib/image-utils";
import { AddCredits } from "@/components/poster/add-credits";
import { confirmSpend } from "@/components/poster/confirm-spend";
import { VideoFeedback } from "@/components/poster/video-feedback";
import { goBack } from "@/lib/nav-back";
import { ownKey } from "@/lib/local-reset";
import { VideoSteps, CostLine } from "@/components/poster/video-steps";
import { EXPLAINER_MAX_MIN, explainerCredits, explainerMinutes, stripTags } from "@/lib/media/ad-pricing";
import { EXPLAINER_CREDITS_PER_MIN } from "@/lib/media/ad-pricing";
import { EL_VOICES, AUDIO_TAGS, EL_KEYS } from "@/lib/reel-voices";

type Job = { id: string; kind?: string; locked?: boolean; status: string; output_url: string | null; error: string | null; created_at: string; cost?: number; progress?: { text?: string } | null; input?: { title?: string } };
type MyProduct = { id: string; name: string; photo_url: string | null; photos?: { url: string; role?: string }[] };
type BrandProfile = { id: string; name: string; phone?: string | null; logo_url?: string | null; is_default?: boolean; layout?: { accent?: string } };
const MUSIC = [["calm-ambient", "Calm"], ["inspiring-motivational", "Inspiring"], ["upbeat-corporate", "Upbeat"], ["indian-sitar", "Indian"], ["festive-diwali", "Festive"]] as const;
// ElevenLabs voices only (owner, 29 Dec 2026: "वीडियो में जेमिनी वॉइस नहीं यूज करना चाहता").
const VOICES: readonly (readonly [string, string])[] = EL_VOICES.map((v) => [v.key, v.en] as const);
const OFFLINE = "No internet — please try again.";
// The same pattern as bridge/eleven.mjs TAG_RE, with a capture group so split() keeps the tags (odd pieces).
const TAG_SPLIT = /(\[(?:[a-z][a-z \-]{1,28})\]|<break\s+time="[0-9.]+s"\s*\/>)/gi;
const MOODS = [["expressive", "Expressive — more feeling"], ["natural", "Natural"], ["steady", "Steady — same tone"]] as const;
// Everything the owner filled in is kept on this device, so a refresh or a lost connection changes nothing (owner, 29 Dec 2026).
// Kept under this login's own name (lib/local-reset.ts ownKey), so another login on the same phone never sees it.
// The five parts as raised tabs (owner, 29 Dec 2026: "टैब्स टाइप बनाइए, उभरा हुआ लगे" — one flat page looked printed).
const TABS = [["Words", Type], ["Voice", Mic], ["Pictures", ImagePlus], ["Sound", Music], ["Logo", BadgeCheck]] as const;
const RAISED = "rounded-2xl border border-border bg-surface shadow-[0_1px_0_rgba(255,255,255,0.7)_inset,0_14px_34px_-14px_rgba(24,40,110,0.35)]";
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
  const [musicOn, setMusicOn] = useState(true);
  const [mood, setMood] = useState("natural");
  // The logo on the video: the chosen business's own logo unless the owner uploads another one or switches it off —
  // a video may be about anything, not only the business signed in (owner, 29 Dec 2026).
  const [showLogo, setShowLogo] = useState(true);
  const [tab, setTab] = useState(0);
  const [logoOwn, setLogoOwn] = useState("");
  const [logoBad, setLogoBad] = useState("");   // a logo file that no longer opens is not shown and not sent
  const [endCard, setEndCard] = useState(true);
  const [endLine, setEndLine] = useState("");
  const [tagBusy, setTagBusy] = useState(false);
  const [tagMsg, setTagMsg] = useState<{ t: string; ok: boolean } | null>(null);
  const [palette, setPalette] = useState(false);
  const [offline, setOffline] = useState(false);
  const [productUrls, setProductUrls] = useState<string[]>([]);
  const [drafted, setDrafted] = useState(false);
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
  const [makeErr, setMakeErr] = useState(""); const [voiceErr, setVoiceErr] = useState(""); const [photoErr, setPhotoErr] = useState(""); const [logoErr, setLogoErr] = useState("");
  // textErr: why "Make my video" did nothing for want of words — shown right under the words box (where the owner is taken), not down at the button.
  const [textErr, setTextErr] = useState("");
  const textErrRef = useRef<HTMLParagraphElement | null>(null);
  const scriptRef = useRef<HTMLTextAreaElement | null>(null);
  const tabsRef = useRef<HTMLDivElement | null>(null);
  const draftKey = useRef("");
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
  const words = stripTags(script).split(/\s+/).filter(Boolean).length;
  const tagCount = (script.match(TAG_SPLIT) || []).length;
  const logoPick = logoOwn || brand?.logo_url || "";
  const logoUrl = showLogo && logoPick !== logoBad ? logoPick : "";
  const live = jobs.find((j) => j.status === "queued" || j.status === "running") ?? null;
  const tooLong = ownVoice ? ownSeconds > EXPLAINER_MAX_MIN * 60 + 30 : minutes >= EXPLAINER_MAX_MIN && words > EXPLAINER_MAX_MIN * 170;
  const canMake = ownVoice ? ownSeconds >= 5 : words >= 25;

  async function refresh() {
    const r = await fetch("/api/media/jobs?kind=explainer", { cache: "no-store" }).then((x) => x.json()).catch(() => null);
    // No answer = no internet. The list on screen is left exactly as it was; the page asks again by itself.
    if (!r) { setOffline(true); return; }
    setOffline(false);
    setJobs(((r.jobs ?? []) as Job[]).filter((j) => j.kind === "explainer"));
    if (typeof r.credits === "number") setCredits(r.credits);
  }
  useEffect(() => { (async () => {
    if (!(await isLoggedIn())) { router.replace("/login?next=/poster/explainer"); return; }
    // The draft first, so the screen opens exactly as it was left.
    try {
      draftKey.current = ownKey("explainer.draft");
      const d = JSON.parse(localStorage.getItem(draftKey.current) || "null") as Record<string, unknown> | null;
      if (d) {
        const s = (k: string) => (typeof d[k] === "string" ? (d[k] as string) : null), b = (k: string) => (typeof d[k] === "boolean" ? (d[k] as boolean) : null);
        if (s("script") !== null) setScript(s("script")!.slice(0, 9000));
        if (s("title") !== null) setTitle(s("title")!.slice(0, 70));
        if (s("lang")) setLang(s("lang")!);
        if (s("voiceStyle") && (EL_KEYS as readonly string[]).includes(s("voiceStyle")!)) setVoiceStyle(s("voiceStyle")!);
        if (s("music")) setMusic(s("music")!);
        if (s("mood")) setMood(s("mood")!);
        if (s("logoOwn") !== null) setLogoOwn(s("logoOwn")!);
        if (s("endLine") !== null) setEndLine(s("endLine")!.slice(0, 60));
        for (const [k, set] of [["musicOn", setMusicOn], ["captions", setCaptions], ["autoTags", setAutoTags], ["wide", setWide], ["showLogo", setShowLogo], ["endCard", setEndCard]] as const) if (b(k) !== null) set(b(k)!);
        if (Array.isArray(d.photos)) setPhotos((d.photos as unknown[]).filter((u): u is string => typeof u === "string").slice(0, 12));
      }
    } catch { /* no draft */ }
    setDrafted(true);
    setReady(true); refresh();
    api<{ profiles?: BrandProfile[] }>("/api/poster/profiles")
      .then((r) => { const list = r.data.profiles ?? []; setProfiles(list); setBrandId((list.find((p) => p.is_default) ?? list[0])?.id ?? ""); })
      .catch(() => {});
    api<{ products?: MyProduct[] }>("/api/poster/products")
      .then((r) => { const urls = (r.data.products ?? []).flatMap((p) => [...(p.photos ?? []).map((x) => x.url), ...(p.photo_url ? [p.photo_url] : [])]).filter(Boolean);
        setProductUrls([...new Set(urls)].slice(0, 8)); })   // offered, never put in by themselves: the video may be about something else
      .catch(() => {});
  })(); }, [router]);
  useEffect(() => { if (!offline && !jobs.some((j) => j.status === "queued" || j.status === "running")) return; const t = setInterval(refresh, 6000); return () => clearInterval(t); }, [jobs, offline]);
  useEffect(() => {
    if (!drafted) return;
    try { localStorage.setItem(draftKey.current, JSON.stringify({ at: Date.now(), script, title, lang, voiceStyle, music, musicOn, mood, captions, autoTags, wide, photos, showLogo, logoOwn, endCard, endLine })); } catch { /* storage full or blocked */ }
  }, [drafted, script, title, lang, voiceStyle, music, musicOn, mood, captions, autoTags, wide, photos, showLogo, logoOwn, endCard, endLine]);
  // The words box grows with the text, so the coloured tags behind it always sit exactly under their words.
  useEffect(() => { const el = scriptRef.current; if (!el) return; el.style.height = "auto"; el.style.height = `${Math.max(224, el.scrollHeight)}px`; }, [script, ready, tab]);
  useEffect(() => { if (textErr) setTab(0); }, [textErr]);
  useEffect(() => { if (voiceErr) setTab(1); }, [voiceErr]);

  async function addLogo(file: File | null) {
    if (!file) return;
    setBusy("logo"); setLogoErr("");
    let u: string | null = null;
    try { u = await uploadImage(file, "logo"); } catch { u = null; }
    setBusy("");
    if (u) { setLogoOwn(u); setShowLogo(true); } else setLogoErr("This file could not be uploaded. Use a JPG or PNG picture under 12 MB and try again.");
  }

  /** The AI writes the voice directions INTO the text, where they can be seen, moved or deleted. Words are never changed. */
  async function autoTagNow() {
    if (words < 8) { setTagMsg({ t: "Write a few lines first.", ok: false }); return; }
    setTagBusy(true); setTagMsg(null);
    try {
      const r = await fetch("/api/media/explainer/tags", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ script, lang }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.script) { setTagMsg({ t: d.error || "Could not place the directions. Please try again.", ok: false }); return; }
      setScript(String(d.script).slice(0, 9000)); setAutoTags(true);
      setTagMsg({ t: `Done — directions placed in ${d.tagged} of ${d.paragraphs} paragraphs. They are the coloured words in your text. Delete any you do not want; your own words were not changed.`, ok: true });
    } catch { setTagMsg({ t: OFFLINE, ok: false }); }
    finally { setTagBusy(false); }
  }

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
        body: JSON.stringify({ script, title, lang, voiceStyle, music: musicOn ? music : "", photos, voiceUrl: ownVoice || undefined, audioSeconds: ownVoice ? ownSeconds : undefined, style: "images", captions, autoTags, voiceMood: mood, formats: [wide ? "wide" : "reel"],
          endCard: endCard && !!(logoUrl || endLine.trim() || title.trim()), endLine: endLine.trim(),
          brandName: brand?.name ?? "", phone: brand?.phone ?? "", logoUrl, accent: brand?.layout?.accent ?? "" }),
      }).then(async (x) => ({ ok: x.ok, status: x.status, data: (await x.json().catch(() => ({}))) as Record<string, unknown> }))
        .catch(() => ({ ok: false, status: 0, data: {} as Record<string, unknown> }));
      if (!r.ok) {
        setMakeErr(String(r.data.error ?? "") || (r.status === 0 ? OFFLINE : "Could not start the video."));
        if (r.status === 402) setNeedCredits(Math.max(20, Number(r.data.cost) || cost));
        return;
      }
      refresh();
      window.scrollTo({ top: 0, behavior: "smooth" }); // to the "being made" banner; the bottom of the page is the OLDEST video (owner, 29 Dec 2026: "make dabane par screen kahan aa gayi?")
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
  const box = "w-full rounded-lg border px-3 py-2.5 text-sm leading-relaxed outline-none min-h-56";
  const chip = (on: boolean) => `rounded-full border px-3 py-1.5 text-xs transition ${on ? "border-brand bg-brand-soft text-brand-ink font-semibold shadow-[0_3px_8px_-3px_rgba(47,91,245,0.45)]" : "border-border bg-surface shadow-[0_1px_2px_rgba(20,30,80,0.08)] hover:border-brand/50"}`;
  const panel = (i: number) => (tab === i ? `${RAISED} space-y-4 p-4` : "hidden");
  const tabDone = [canMake && !tooLong, true, true, true, true];
  const go = (i: number) => { setTab(i); tabsRef.current?.scrollIntoView({ block: "start", behavior: "smooth" }); };
  const head = (i: number, title: string, sub: string) => (
    <div className="flex items-center gap-2.5">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl grad-brand text-sm font-bold text-white shadow-[0_6px_14px_-6px_rgba(47,91,245,0.7)]">{i + 1}</span>
      <div className="min-w-0"><h2 className="text-base font-bold leading-tight">{title}</h2><p className="text-[11px] text-muted">{sub}</p></div>
    </div>
  );
  const nav = (i: number) => (
    <div className="flex items-center justify-between border-t border-border pt-3">
      {i > 0 ? <button type="button" onClick={() => go(i - 1)} className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-3.5 py-2 text-xs font-semibold shadow-[0_1px_2px_rgba(20,30,80,0.08)]"><ChevronLeft className="h-4 w-4" /> Back</button> : <span />}
      {i < TABS.length - 1
        ? <button type="button" onClick={() => go(i + 1)} className="inline-flex items-center gap-1 rounded-full grad-brand px-4 py-2 text-xs font-semibold text-white shadow-[0_8px_16px_-8px_rgba(47,91,245,0.8)]">Next: {TABS[i + 1][0]} <ChevronRight className="h-4 w-4" /></button>
        : <span className="text-[11px] font-semibold text-brand-ink">All set — press Make below</span>}
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => goBack(router, "/poster/videos")} className="text-muted"><ChevronLeft className="h-5 w-5" /></button>
        <h1 className="flex flex-1 items-center gap-1.5 text-lg font-bold"><Clapperboard className="h-5 w-5 text-brand" /> Long video</h1>
        {credits !== null && <span className="rounded-full bg-surface2 px-2.5 py-1 text-xs font-semibold text-muted">{credits} credits</span>}
      </div>
      <VideoAbout kind="long" />
      <VideoSteps step={canMake ? 3 : 2} hi={false} note={canMake ? "voice, pictures, sound, logo — then Make" : "your words (or a recording)"} />

      {offline && (
        <p className="flex items-start gap-2 rounded-xl border border-border bg-surface2 p-3 text-xs"><WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
          <span><b>No internet right now.</b> Nothing is lost: what you typed is saved on this device, and a video that is being made carries on at our end. This page catches up by itself when the internet is back.</span></p>
      )}
      {live && (
        <div className="space-y-1 rounded-2xl border border-brand bg-brand-soft p-3.5 shadow-[0_12px_24px_-14px_rgba(47,91,245,0.6)]">
          <p className="flex items-center gap-2 text-sm font-semibold text-brand-ink"><LoaderCircle className="h-4 w-4 animate-spin" /> Your video is being made{live.input?.title ? ` — ${live.input.title}` : ""}</p>
          <p className="text-xs text-brand-ink">{live.progress?.text || (live.status === "queued" ? "Waiting to start…" : "Working on it…")}</p>
          <p className="text-[11px] text-muted">It is made at our end, not on this device. Refresh, close this page or lose the internet — it carries on, and it will be here under Your videos.</p>
        </div>
      )}

      <div ref={tabsRef} role="tablist" aria-label="Parts of the video" className="grid scroll-mt-3 grid-cols-5 gap-1 rounded-2xl bg-surface2 p-1.5 shadow-[inset_0_2px_6px_rgba(20,30,80,0.12)]">
        {TABS.map(([label, Icon], i) => (
          <button key={label} type="button" role="tab" aria-selected={tab === i} onClick={() => setTab(i)}
            className={`relative flex flex-col items-center gap-1 rounded-xl px-1 py-2 text-[11px] font-semibold transition sm:flex-row sm:justify-center sm:gap-1.5 sm:text-xs ${tab === i
              ? "-translate-y-0.5 bg-surface text-brand-ink shadow-[0_10px_18px_-8px_rgba(24,40,110,0.45)] ring-1 ring-brand/30"
              : "text-muted hover:bg-surface/60"}`}>
            <Icon className={`h-4 w-4 ${tab === i ? "text-brand" : ""}`} />
            <span>{label}</span>
            {i === 0 && tabDone[0] && <Check className="absolute right-1 top-1 h-3 w-3 text-brand" />}
            {tab === i && <span className="absolute inset-x-3 -bottom-0.5 h-0.5 rounded-full grad-brand" />}
          </button>
        ))}
      </div>

      {/* 1 — WORDS */}
      <section className={panel(0)}>
        {head(0, "What the voice will say", "Write the exact words. The voice speaks them word for word — nothing is added or changed.")}
        <input className={inp} placeholder="Title on the opening card (optional)" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={70} />
        <div>
          <div className="relative">
            <div aria-hidden className={`${box} pointer-events-none absolute inset-0 overflow-hidden whitespace-pre-wrap break-words border-transparent bg-surface text-transparent`}>
              {script.split(TAG_SPLIT).map((s, i) => (i % 2 ? <mark key={i} className="rounded bg-brand-soft text-transparent ring-1 ring-brand/50">{s}</mark> : <span key={i}>{s}</span>))}{"\n"}
            </div>
            <textarea ref={scriptRef} className={`${box} relative block resize-none overflow-hidden border-border bg-transparent focus:border-brand`} placeholder={ownVoice
                ? "Optional — we listen to your recording and write the words down ourselves.\n\nPaste the text here only if you want the exact spellings of names and brands in the subtitles."
                : "Write here exactly what the voice should speak.\nWhatever you write is spoken word for word — this is not an instruction to the AI.\n\nLeave a blank line between topics.\n\nExample:\nNamaste, I am Rajesh from Sharma Sweets.\n\nWe have been making fresh sweets since 2012…"}
              value={script} onChange={(e) => { setScript(e.target.value.slice(0, 9000)); setTextErr(""); }} />
          </div>
          <div className="mt-1 flex flex-wrap justify-between gap-2 text-xs">
            <span className="text-muted">{ownVoice && ownSeconds > 0
              ? <>Recording: {ownSeconds < 60 ? `${Math.round(ownSeconds)} sec` : `${Math.floor(ownSeconds / 60)} min ${Math.round(ownSeconds % 60)} sec`}{words > 0 && <> · {words} words of text</>}</>
              : <>{words} words {words > 0 && <>· {minutes < 1 ? "under a minute" : `about ${Math.round(minutes * 10) / 10} minutes`}</>}{tagCount > 0 && <> · {tagCount} voice directions</>}</>}</span>
            <span className={tooLong ? "font-semibold text-danger" : "text-muted"}>{tooLong ? `Longer than ${EXPLAINER_MAX_MIN} minutes — please shorten it` : cost > 0 ? `${cost} credits` : ""}</span>
          </div>
          {textErr && (!canMake || tooLong) && <p ref={textErrRef} className="mt-1.5 rounded-lg border border-danger/40 bg-danger/10 px-2.5 py-1.5 text-xs font-semibold text-danger">{textErr}</p>}
          <p className="mt-1 text-[11px] text-muted"><b>The voice speaks exactly what is written here, word for word.</b> Saved on this device as you type — a refresh does not lose it.</p>
        </div>

        {!ownVoice && (
          <div className="rounded-xl border border-border bg-surface2 p-3 shadow-[inset_0_1px_3px_rgba(20,30,80,0.08)]">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold">
              <input type="checkbox" className="h-4 w-4 accent-[var(--brand)]" checked={autoTags} onChange={(e) => setAutoTags(e.target.checked)} />
              Direct the voice — where to pause, think, get excited
            </label>
            {autoTags ? (
              <div className="mt-2 space-y-2">
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" onClick={autoTagNow} disabled={tagBusy} className="inline-flex items-center gap-1.5 rounded-full border border-brand bg-brand-soft px-3 py-1.5 text-xs font-semibold text-brand-ink disabled:opacity-60">
                    {tagBusy ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />} {tagBusy ? "Placing…" : tagCount ? "Auto-tag again" : "Auto-tag — show me where"}
                  </button>
                  {tagCount > 0 && <button type="button" onClick={() => { setScript(script.split(/\n/).map((l) => stripTags(l)).join("\n")); setTagMsg(null); }} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs"><Eraser className="h-3.5 w-3.5" /> Remove all</button>}
                  <button type="button" onClick={() => setPalette(!palette)} className={chip(palette)}>Add one by hand</button>
                </div>
                {palette && <div className="flex flex-wrap gap-1.5">{AUDIO_TAGS.map((t) => <button key={t.tag} type="button" onClick={() => insertTag(t.tag)} className="rounded-full border border-border px-2.5 py-1 text-[11px]">{t.hi} · {t.en}</button>)}</div>}
                {tagMsg && <p className={`text-[11px] ${tagMsg.ok ? "text-brand-ink" : "font-semibold text-danger"}`}>{tagMsg.t}</p>}
                <p className="text-[11px] text-muted">{tagCount
                  ? "The coloured words in your text are directions. The voice follows them and never reads them out; subtitles never show them. Delete or move any of them like normal text."
                  : "Press Auto-tag to see the directions inside your text before you make the video. If you leave the text as it is, the AI still directs the voice while making it."}</p>
              </div>
            ) : <p className="mt-1 text-[11px] text-muted">Off — the voice reads your text plainly. Any direction left in the text is ignored.</p>}
          </div>
        )}
        {nav(0)}
      </section>

      {/* 2 — VOICE */}
      <section className={panel(1)}>
        {head(1, "Voice", "Who speaks, in which language, and how.")}
        <div><p className="mb-1 text-xs font-semibold text-muted">Language</p><div className="flex flex-wrap gap-1.5">{LANGS.map((l) => <button key={l.key} type="button" onClick={() => setLang(l.key)} className={chip(lang === l.key)}>{l.label}</button>)}</div></div>
        <div>
          <p className="mb-1 text-xs font-semibold text-muted">Who speaks <span className="font-normal">— tap to hear</span></p>
          {ownVoice ? (
            <div className="flex items-center gap-2 rounded-lg border border-brand bg-brand-soft px-3 py-2 text-xs">
              <Mic className="h-4 w-4 shrink-0 text-brand" />
              <span className="min-w-0 flex-1 truncate font-semibold text-brand-ink">{ownVoiceName || "Your own recording"}</span>
              <button type="button" onClick={() => { setOwnVoice(""); setOwnVoiceName(""); setOwnSeconds(0); setTextErr(""); }} className="shrink-0 text-muted" aria-label="Remove recording"><X className="h-4 w-4" /></button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5">{VOICES.map(([k, l]) => <button key={k} type="button" onClick={() => { setVoiceStyle(k); hear(k); }} className={`${chip(voiceStyle === k)} inline-flex items-center gap-1`}>{playing === k ? <Square className="h-3 w-3 fill-current" /> : <Volume2 className="h-3 w-3" />}{l}</button>)}</div>
          )}
        </div>
        {!ownVoice && (
          <div><p className="mb-1 text-xs font-semibold text-muted">How it speaks</p><div className="flex flex-wrap gap-1.5">{MOODS.map(([k, l]) => <button key={k} type="button" onClick={() => setMood(k)} className={chip(mood === k)}>{l}</button>)}</div></div>
        )}
        <div>
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-brand-ink">
            {busy === "voice" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Mic className="h-4 w-4" />}
            {ownVoice ? "Use a different recording" : "Or use my own recording (mp3)"}
            <input type="file" accept="audio/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; addVoice(f ?? null); }} />
          </label>
          {voiceErr && <p className="mt-1.5 rounded-lg border border-danger/40 bg-danger/10 px-2.5 py-1.5 text-xs font-semibold text-danger">{voiceErr}</p>}
          {ownVoice && <p className="mt-1 text-[11px] text-muted">Your recording is the voice, so the video is as long as your recording. We write down what you said and match the pictures to it.</p>}
        </div>
        {nav(1)}
      </section>

      {/* 3 — PICTURES */}
      <section className={panel(2)}>
        {head(2, "Pictures", "The AI makes them. Your own photos are optional.")}
        <p className="text-xs text-muted">The AI makes a new picture for each thing you say. Add photos only if you want your own shop, product or people to appear.</p>
        <div className="flex flex-wrap gap-2">
          {photos.map((u, i) => (
            <span key={u} className="relative h-16 w-16 overflow-hidden rounded-lg border border-border">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={u} alt="" className="h-full w-full object-cover" />
              <button type="button" onClick={() => setPhotos(photos.filter((_, k) => k !== i))} className="absolute right-0.5 top-0.5 rounded-full bg-black/60 p-0.5 text-white" aria-label="Remove photo"><X className="h-3 w-3" /></button>
            </span>
          ))}
          {photos.length < 12 && (
            <label className="grid h-16 w-16 cursor-pointer place-items-center rounded-lg border-2 border-dashed border-border text-muted">
              {busy === "img" ? <LoaderCircle className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
              <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; addPhoto(f ?? null); }} />
            </label>
          )}
        </div>
        {productUrls.some((u) => !photos.includes(u)) && <button type="button" onClick={() => setPhotos([...new Set([...photos, ...productUrls])].slice(0, 12))} className="text-xs font-semibold text-brand-ink underline">Add my product photos from My Shop</button>}
        {photoErr && <p className="rounded-lg border border-danger/40 bg-danger/10 px-2.5 py-1.5 text-xs font-semibold text-danger">{photoErr}</p>}
        {nav(2)}
      </section>

      {/* 4 — SOUND, SUBTITLES, SHAPE */}
      <section className={panel(3)}>
        {head(3, "Music, subtitles, shape", "Tick what you want in the video.")}
        <div>
          <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold"><input type="checkbox" className="h-4 w-4 accent-[var(--brand)]" checked={musicOn} onChange={(e) => setMusicOn(e.target.checked)} /> Music under the voice</label>
          {musicOn && <div className="mt-1.5 flex flex-wrap gap-1.5">{MUSIC.map(([k, l]) => <button key={k} type="button" onClick={() => setMusic(k)} className={chip(music === k)}>{l}</button>)}</div>}
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold"><input type="checkbox" className="h-4 w-4 accent-[var(--brand)]" checked={captions} onChange={(e) => setCaptions(e.target.checked)} /> Subtitles — the words appear as they are spoken</label>
        <div><p className="mb-1 text-xs font-semibold text-muted">Shape</p><div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={() => setWide(true)} className={chip(wide)}>Wide — YouTube, laptop</button>
          <button type="button" onClick={() => setWide(false)} className={chip(!wide)}>Tall — WhatsApp, Reels</button>
        </div><p className="mt-1 text-[11px] text-muted">The pictures are made in this shape, so pick it before you start.</p></div>
        {nav(3)}
      </section>

      {/* 5 — LOGO AND ENDING */}
      <section className={panel(4)}>
        {head(4, "Logo and ending", "Whose video it is, and how it closes.")}
        {profiles.length > 1 && (
          <div>
            <p className="mb-1 text-xs font-semibold text-muted">Whose logo and colour?</p>
            <div className="flex flex-wrap gap-1.5">{profiles.map((p) => <button key={p.id} type="button" onClick={() => { setBrandId(p.id); setLogoOwn(""); }} className={chip(p.id === brandId && !logoOwn)}>{p.name}</button>)}</div>
          </div>
        )}
        <div className="flex items-center gap-3">
          <span className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-lg border border-border bg-white">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {logoUrl ? <img src={logoUrl} alt="Logo" onError={() => setLogoBad(logoUrl)} className="h-full w-full object-contain" /> : <span className="text-[10px] text-muted">No logo</span>}
          </span>
          <div className="min-w-0 flex-1 space-y-1">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold"><input type="checkbox" className="h-4 w-4 accent-[var(--brand)]" checked={showLogo} onChange={(e) => setShowLogo(e.target.checked)} /> Show a logo on the video</label>
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
              <label className="inline-flex cursor-pointer items-center gap-1 font-semibold text-brand-ink underline">{busy === "logo" ? "Uploading…" : "Use a different logo"}
                <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; addLogo(f ?? null); }} /></label>
              {logoOwn && <button type="button" onClick={() => setLogoOwn("")} className="text-muted underline">Back to {brand?.name ? `${brand.name}'s` : "my"} logo</button>}
            </div>
          </div>
        </div>
        {logoErr && <p className="rounded-lg border border-danger/40 bg-danger/10 px-2.5 py-1.5 text-xs font-semibold text-danger">{logoErr}</p>}
        {showLogo && !!logoPick && logoPick === logoBad && <p className="text-[11px] font-semibold text-danger">This logo file could not be opened. Tap &quot;Use a different logo&quot; and upload it again.</p>}
        <p className="text-[11px] text-muted">The video can be about anything — your own business or somebody else&apos;s. Put the logo that belongs to it.</p>
        <div>
          <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold"><input type="checkbox" className="h-4 w-4 accent-[var(--brand)]" checked={endCard} onChange={(e) => setEndCard(e.target.checked)} /> Ending card — logo on top, one line under it</label>
          {endCard && <>
            <input className={`${inp} mt-1.5`} placeholder="Line on the ending card — e.g. shubhora.com or your phone number" value={endLine} onChange={(e) => setEndLine(e.target.value)} maxLength={60} />
            <p className="mt-1 text-[11px] text-muted">Your last sentence is spoken over this card. Left empty, the card shows the title.</p>
          </>}
        </div>
        {nav(4)}
      </section>

      {/* MAKE */}
      <div className={`${RAISED} space-y-3 p-4 ring-1 ring-brand/15`}>
        <p className="text-xs leading-relaxed text-muted">
          <b className="text-brand-ink">You are making:</b> {ownVoice ? "your own recording" : `${VOICES.find(([k]) => k === voiceStyle)?.[1] ?? "voice"}${autoTags ? ", directed" : ""}`} · {photos.length ? `AI pictures + ${photos.length} of your photos` : "AI pictures"} · {musicOn ? `${MUSIC.find(([k]) => k === music)?.[1] ?? ""} music` : "no music"} · {captions ? "subtitles" : "no subtitles"} · {wide ? "wide" : "tall"} · {logoUrl ? "logo" : "no logo"}{endCard ? " · ending card" : ""}
        </p>
        {makeErr && <p className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm font-semibold text-danger">{makeErr}</p>}
        {needCredits !== null && <AddCredits onDone={() => { setNeedCredits(null); setMakeErr(""); refresh(); }} />}
        <CostLine hi={false} cost={cost} balance={credits} range={cost > 0 ? `${cost} credits (${EXPLAINER_CREDITS_PER_MIN} a minute, at least 20)` : "20 credits at least — 10 a minute"} />
        <button type="button" onClick={make} disabled={!!busy || !!live}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl grad-brand py-3.5 text-base font-semibold text-white shadow-[0_14px_24px_-12px_rgba(47,91,245,0.9)] transition active:translate-y-px disabled:opacity-60">
          {busy === "make" ? <><LoaderCircle className="h-5 w-5 animate-spin" /> Starting…</> : live ? <>A video is being made — please wait</> : <><Sparkles className="h-5 w-5" /> Make my video{cost > 0 ? ` · ${cost} credits` : ""}</>}
        </button>
        <p className="text-center text-[11px] text-muted">A 3-minute video takes about 15 minutes. You can close this screen — it will be here in Your videos.</p>
      </div>

      {jobs.length > 0 && (
        <div className="space-y-2">
          {/* The finished videos of every kind have ONE list (final review C4): /poster/videos/mine. */}
          <p className="flex items-center justify-between gap-2 text-sm font-semibold">Your videos <Link href="/poster/videos/mine" className="text-xs text-brand-ink">All my videos →</Link></p>
          {jobs.map((j, jobIdx) => (
            <div key={j.id} className="space-y-2 rounded-xl border border-border p-3">
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{j.input?.title || "Long video"}</span>
                <span className="text-xs text-muted">{new Date(j.created_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
              </div>
              {(j.status === "queued" || j.status === "running") && (
                <div className="space-y-2">
                  <p className="flex items-center gap-2 text-sm text-muted"><LoaderCircle className="h-4 w-4 animate-spin" /> {j.progress?.text || (j.status === "queued" ? "Waiting to start…" : "Making your video…")}</p>
                  {j.locked ? <p className="rounded-lg bg-surface2 px-3 py-2 text-xs text-muted">{hiUi ? "अब यह बन रही है और रोकी नहीं जा सकती। थोड़ी देर में तैयार हो जाएगी।" : "It is being made now and cannot be stopped. It will be ready soon."}</p>
                    : <button type="button" onClick={() => stopJob(j)} disabled={stopping === j.id} className="w-full rounded-lg border border-border py-2 text-sm font-semibold disabled:opacity-60">{stopping === j.id ? "Stopping…" : "Stop this video"}</button>}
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
                  <video src={j.output_url} controls controlsList="nodownload" playsInline preload={jobIdx === 0 ? "auto" : "metadata"} className="w-full rounded-lg bg-black" />
                  {jobIdx === 0 && <VideoFeedback jobId={j.id} hi={false} />}
                  <div className="grid grid-cols-3 gap-2">
                    <button type="button" onClick={async () => { clearRow(j.id); setRow(j.id, "Opening share…", true); const r = await shareFile(j.output_url!, j.input?.title || "My video", "long-video.mp4", "video/mp4"); if (r === "shared") setRow(j.id, "Shared — pick WhatsApp in the sheet that opened.", true); else if (r === "downloaded") setRow(j.id, "Saved to your Downloads folder.", true); else setRow(j.id, "Not shared. Tap Share to try again, or tap Save.", true); }} className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#25D366] py-2.5 text-sm font-semibold text-white"><Share2 className="h-4 w-4" /> Share</button>
                    <button type="button" onClick={async () => { clearRow(j.id); setRow(j.id, "Downloading — check your Downloads folder…", true); const ok = await downloadPoster(j.output_url!, fileNameFrom(j.input?.title, "long-video")); if (ok) setRow(j.id, "Saved — check your Downloads folder.", true); else setRow(j.id, "Could not save — try again."); }} className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-border py-2.5 text-sm font-semibold"><Download className="h-4 w-4" /> Save</button>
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
