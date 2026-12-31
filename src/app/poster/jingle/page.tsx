"use client";
// The brand jingle (a paid step, the price said first): two lines about the shop (the AI writes them, the owner changes them), a reel
// voice, a music bed → a 10–20 s mp3. It becomes the sound of the shop's reels ("My jingle" in the reel's music), a ringtone or
// caller tune to download, and sits in All my work. Half-made choices are kept on this phone until the jingle is made.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { VideoAbout } from "@/components/poster/video-about";
import { useRouter } from "next/navigation";
import { ChevronLeft, LoaderCircle, Download, Sparkles, Play, Pause, Music, Film } from "lucide-react";
import { api, shareFile, downloadPoster } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { Guide } from "@/components/poster/guide";
import { AddCredits } from "@/components/poster/add-credits";
import { CreditsShort } from "@/components/poster/credits-short";
import { confirmSpend } from "@/components/poster/confirm-spend";
import { goBack } from "@/lib/nav-back";
import { DoneButtons } from "@/components/poster/done-buttons";

type Data = { credits: number; have: number | null; brand: { name: string; lang: string; category: string }; lines: string[]; aiWrote: boolean; voices: { key: string; hi: string; en: string }[]; music: { key: string; name: string; url: string }[]; jingles: { id: string; url: string; at: string }[]; error?: string; code?: string };
type Made = { ok: true; id: string; url: string; seconds?: number; waiting?: true; cost: number };
const DRAFT = "akp-jingle-draft";

export default function JinglePage() {
  const { lang } = useT(); const hi = lang !== "en";
  const router = useRouter();
  const [d, setD] = useState<Data | null>(null);
  const [lines, setLines] = useState<string[]>(["", ""]);
  const [voice, setVoice] = useState("el-anika");
  const [music, setMusic] = useState("");
  const [busy, setBusy] = useState<"" | "ai" | "make">("");
  const [err, setErr] = useState("");
  const [need, setNeed] = useState<number | null>(null);
  const [made, setMade] = useState<Made | null>(null);
  const [noProfile, setNoProfile] = useState(false);
  const [playing, setPlaying] = useState("");
  const [acting, setActing] = useState<"" | "share" | "save">("");   // the newest jingle's Share / Save
  const [fileMsg, setFileMsg] = useState("");
  const audio = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    let draft: { lines?: string[]; voice?: string; music?: string } | null = null;
    try { draft = JSON.parse(localStorage.getItem(DRAFT) || "null"); } catch { /* none */ }
    api<Data>("/api/poster/jingle").then((r) => {
      if (r.ok) { setD(r.data); setLines(draft?.lines?.length === 2 && draft.lines.some(Boolean) ? draft.lines : r.data.lines); if (draft?.voice) setVoice(draft.voice); if (draft?.music !== undefined) setMusic(draft.music); else setMusic(r.data.music[0]?.key ?? ""); }
      else if (r.status === 404 && r.data?.code === "no_profile") setNoProfile(true); else setErr(r.data?.error || (hi ? "अभी नहीं खुल पाया।" : "Could not load right now."));
    }).catch(() => setErr(hi ? "अभी नहीं खुल पाया।" : "Could not load right now."));
  }, [hi]);
  useEffect(() => { if (d) try { localStorage.setItem(DRAFT, JSON.stringify({ lines, voice, music })); } catch { /* full */ } }, [d, lines, voice, music]);

  function hear(key: string, url: string) {
    if (playing === key) { audio.current?.pause(); setPlaying(""); return; }
    audio.current?.pause();
    const a = new Audio(url); audio.current = a; a.onended = () => setPlaying(""); a.play().then(() => setPlaying(key)).catch(() => setPlaying(""));
  }
  async function writeAgain() {
    setBusy("ai"); setErr("");
    const r = await api<Data>("/api/poster/jingle?write=1", { fresh: true }).catch(() => null);
    setBusy("");
    if (r?.ok && r.data.aiWrote) setLines(r.data.lines); else setErr(hi ? "AI अभी नहीं लिख पाया — अपनी lines लिखें।" : "The AI could not write now — type your own lines.");
  }
  const ready = lines.every((l) => l.trim().length >= 3);
  async function make() {
    if (!d || !ready) { setErr(hi ? "दोनों lines लिखें।" : "Write both lines."); return; }
    setErr(""); setNeed(null);
    if (!(await confirmSpend({ cost: d.credits, have: d.have, hi, what: hi ? "Jingle बनाएँ?" : "Make the jingle?" }))) return;
    setBusy("make");
    const r = await api<Made & { error?: string; cost?: number }>("/api/poster/jingle", { method: "POST", json: { lines, voice, music } }).catch(() => null);
    setBusy("");
    if (!r) { setErr(hi ? "नहीं बन पाया। फिर try करें।" : "Could not make it. Please try again."); return; }
    if (r.status === 402) { setNeed(r.data.cost ?? d.credits); setErr(r.data.error || ""); return; }
    if (!r.ok) { setErr(r.data.error || (hi ? "नहीं बन पाया। Credits वापस आ गए।" : "Could not make it. Your credits came back.")); return; }
    setMade(r.data); try { localStorage.removeItem(DRAFT); } catch { /* fine */ }
    if (r.data.url) { setD((x) => (x ? { ...x, have: typeof x.have === "number" ? x.have - r.data.cost : x.have, jingles: [{ id: r.data.id, url: r.data.url, at: new Date().toISOString() }, ...x.jingles] } : x)); hear(`j-${r.data.id}`, r.data.url); }
  }
  const mp3Name = `${(d?.brand.name || "shubhora").replace(/[^\w\u0900-\u097F]+/g, "-")}-jingle.mp3`;
  const date = (s: string) => { const t = new Date(s); return isNaN(+t) ? "" : t.toLocaleDateString(hi ? "hi-IN" : "en-IN", { day: "numeric", month: "short" }); };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => goBack(router, "/poster/create")} className="text-muted" aria-label={hi ? "पीछे" : "Back"}><ChevronLeft className="h-5 w-5" /></button>
        <div><h1 className="text-lg font-bold">{hi ? "Brand jingle" : "Brand jingle"}</h1><p className="text-xs text-muted">{hi ? "आपकी दुकान की अपनी धुन — reels का sound, ringtone, caller tune" : "Your shop's own tune — the sound of your reels, a ringtone, a caller tune"}</p></div>
      </div>
      <VideoAbout kind="jingle" hi={hi} />
      <Guide hi="दो lines, एक आवाज़ और music — 10 से 20 सेकंड का jingle बन जाता है। यही आपकी हर reel के पीछे बज सकता है और phone की ringtone या caller tune बन सकता है। AI lines लिखता है, आप बदल सकते हैं।" en="Two lines, a voice and music make a 10–20 second jingle. It can play behind every reel of yours and be your ringtone or caller tune. The AI writes the lines; you can change them." />
      {noProfile && <div className="rounded-2xl border border-border bg-surface shadow-[0_1px_0_rgba(255,255,255,0.7)_inset,0_14px_34px_-14px_rgba(24,40,110,0.35)] p-4 text-sm"><p>{hi ? "पहले अपना business profile बनाएँ — नाम और काम वहीं से आते हैं।" : "Make your business profile first — the name and the trade come from there."}</p><Link href="/poster/brand/setup" className="mt-2 inline-block rounded-xl grad-brand px-4 py-2 text-sm font-semibold text-white">{hi ? "Logo और brand" : "Logo and brand"}</Link></div>}
      {!d && !noProfile && !err && <div className="grid place-items-center py-16"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>}
      {d && (
        <>
          <section className="space-y-2 rounded-2xl border border-border bg-surface shadow-[0_1px_0_rgba(255,255,255,0.7)_inset,0_14px_34px_-14px_rgba(24,40,110,0.35)] p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold">{hi ? "Jingle के शब्द" : "The words"} <span className="text-xs font-normal text-muted">{hi ? "— दो lines, 70 अक्षर तक" : "— two lines, up to 70 letters"}</span></p>
              <button type="button" disabled={!!busy} onClick={writeAgain} className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-ai disabled:opacity-50">{busy === "ai" ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />} {hi ? "AI से लिखवाएँ" : "AI writes it"}</button>
            </div>
            {[0, 1].map((i) => <input key={i} value={lines[i] ?? ""} maxLength={70} onChange={(e) => setLines((l) => l.map((x, j) => (j === i ? e.target.value : x)))} placeholder={i === 0 ? (hi ? `${d.brand.name} — भरोसे का नाम` : `${d.brand.name} — a name you trust`) : (hi ? "आज ही आइए, या call कीजिए!" : "Come today, or call us now!")} className="w-full rounded-xl border border-border bg-surface2/50 px-3 py-2 text-sm outline-none focus:border-brand" />)}
          </section>
          <section className="space-y-2 rounded-2xl border border-border bg-surface shadow-[0_1px_0_rgba(255,255,255,0.7)_inset,0_14px_34px_-14px_rgba(24,40,110,0.35)] p-3">
            <p className="text-xs font-semibold text-muted">{hi ? "आवाज़ — tap करके सुनें" : "Voice — tap to hear"}</p>
            <div className="flex flex-wrap gap-1.5">{d.voices.map((v) => <button key={v.key} type="button" onClick={() => { setVoice(v.key); hear(`v-${v.key}`, `/voices/${v.key}.mp3`); }} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${voice === v.key ? "border-brand bg-brand-soft text-brand-ink" : "border-border text-muted"}`}>{playing === `v-${v.key}` ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}{hi ? v.hi : v.en}</button>)}</div>
            <p className="pt-1 text-xs font-semibold text-muted">{hi ? "Music" : "Music"}</p>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" onClick={() => { setMusic(""); audio.current?.pause(); setPlaying(""); }} className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${music === "" ? "border-brand bg-brand-soft text-brand-ink" : "border-border text-muted"}`}>{hi ? "सिर्फ़ आवाज़" : "Voice only"}</button>
              {d.music.map((m) => <button key={m.key} type="button" onClick={() => { setMusic(m.key); hear(`m-${m.key}`, m.url); }} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${music === m.key ? "border-brand bg-brand-soft text-brand-ink" : "border-border text-muted"}`}>{playing === `m-${m.key}` ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}{m.name}</button>)}
            </div>
            {!d.music.length && <p className="text-[11px] text-muted">{hi ? "Music अभी नहीं मिल रहा। Jingle सिर्फ़ आवाज़ में बनेगा।" : "Music is not available right now. The jingle will be voice only."}</p>}
          </section>

          {err && <p className="text-sm font-semibold text-red-600">{err}</p>}
          {need !== null && <AddCredits need={need} have={d.have ?? undefined} onDone={() => { setNeed(null); api<Data>("/api/poster/jingle", { fresh: true }).then((r) => { if (r.ok) setD(r.data); }).catch(() => null); }} />}
          {need === null && <CreditsShort cost={d.credits} have={d.have} hi={hi} onAdd={() => setNeed(d.credits)} />}
          <button type="button" disabled={!!busy || !ready} onClick={make} className="inline-flex w-full items-center justify-center gap-2 rounded-xl grad-brand px-4 py-3 text-sm font-bold text-white disabled:opacity-50">{busy === "make" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Music className="h-4 w-4" />} {hi ? `Jingle बनाएँ · ${d.credits} credits` : `Make the jingle · ${d.credits} credits`}</button>
          <p className="text-center text-[11px] text-muted">{hi ? `अभी आपके पास ${d.have ?? "—"} credits · न बने तो credits वापस` : `You have ${d.have ?? "—"} credits · returned if it cannot be made`}</p>
          {busy === "make" && <p className="text-center text-xs text-muted">{hi ? "आवाज़ record हो रही है, फिर music मिल रहा है… करीब एक मिनट" : "Recording the voice, then mixing the music… about a minute"}</p>}
          {made?.waiting && <p className="rounded-xl bg-brand-soft/60 p-3 text-sm">{hi ? "Jingle बन रहा है। कुछ मिनट में यहाँ और \"मेरा सारा काम\" में दिखेगा।" : "The jingle is being made (by the worker). In a few minutes it appears here and in All my work."}</p>}

          {d.jingles.length > 0 && (
            <section className="space-y-2">
              <p className="text-sm font-semibold">{hi ? "मेरे jingles" : "My jingles"}</p>
              {d.jingles.map((j, i) => (
                <div key={j.id} className="space-y-2 rounded-xl border border-border bg-surface p-2.5">
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => hear(`j-${j.id}`, j.url)} className="grid h-9 w-9 shrink-0 place-items-center rounded-full grad-brand text-white" aria-label={hi ? "सुनें" : "Play"}>{playing === `j-${j.id}` ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}</button>
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{d.brand.name} jingle{i === 0 ? (hi ? " · नया" : " · newest") : ""}</p><p className="text-[11px] text-muted">{date(j.at)}</p></div>
                  {i > 0 && <a href={j.url} download={mp3Name} className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold"><Download className="h-3.5 w-3.5" /> {hi ? "Ringtone" : "Ringtone"}</a>}
                </div>
                {/* The newest jingle: the same buttons as after every maker (final review D9). A tune cannot be posted on
                    Facebook / Instagram by itself, so "Post now" is left out here; Save gives the mp3 (ringtone, caller tune). */}
                {i === 0 && <DoneButtons hi={hi}
                  share={{ busy: acting === "share", onClick: async () => { setActing("share"); setFileMsg(""); const r = await shareFile(j.url, `${d.brand.name} jingle`, mp3Name, "audio/mpeg"); setFileMsg(r === "failed" ? (hi ? "Share नहीं हुआ। फिर से दबाएँ, या Save करें दबाएँ।" : "Not shared. Tap it again, or tap Save.") : r === "downloaded" ? (hi ? "Phone में save हो गया" : "Saved to your phone") : ""); setActing(""); } }}
                  save={{ busy: acting === "save", onClick: async () => { setActing("save"); setFileMsg(""); const ok = await downloadPoster(j.url, mp3Name); setFileMsg(ok ? (hi ? "Phone में save हो गया" : "Saved to your phone") : (hi ? "Save नहीं हुआ — फिर try करें" : "Could not save — try again")); setActing(""); } }}>
                  {fileMsg && <p className="text-[11px] text-muted">{fileMsg}</p>}
                </DoneButtons>}
                </div>
              ))}
              <div className="rounded-2xl border border-border bg-surface shadow-[0_1px_0_rgba(255,255,255,0.7)_inset,0_14px_34px_-14px_rgba(24,40,110,0.35)] p-3 text-sm">
                <p className="font-semibold"><Film className="mr-1 inline h-4 w-4" /> {hi ? "Reels में यही बजे" : "Play it behind your reels"}</p>
                <p className="mt-1 text-xs text-muted">{hi ? "Reel बनाते समय \"और बदलें → Music\" में \"मेरा jingle\" चुनें — सबसे नया jingle reel के पीछे बजेगा।" : "When making a reel, pick \"My jingle\" under More options → Music — the newest jingle plays behind it."}</p>
                <p className="mt-1 text-xs text-muted">{hi ? "Ringtone: mp3 download करके phone की Settings → Sound → Ringtone में चुनें। Caller tune: अपने operator के app में यही file upload करें (जहाँ वो लेता है)।" : "Ringtone: download the mp3 and pick it in Settings → Sound → Ringtone. Caller tune: upload the same file in your operator's app (where it accepts one)."}</p>
                <Link href="/poster/reel" className="mt-2 inline-block rounded-xl border border-brand px-3 py-1.5 text-xs font-semibold text-brand">{hi ? "Reel बनाएँ" : "Make a reel"}</Link>
              </div>
            </section>
          )}
        </>
      )}
      {err && !d && <p className="text-sm text-muted">{err}</p>}
    </div>
  );
}
