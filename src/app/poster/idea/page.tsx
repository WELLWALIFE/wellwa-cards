"use client";
// "A post from my idea" (19 Dec 2026, learned from Scalio's Post Maker): one line of idea → an AI poster with the
// business's own logo, name and number, plus a ready caption. Extra to the daily plan; it lands in "All my work".
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, ChevronLeft, Sparkles, Download, Share2, Copy, ImagePlus, X, Check } from "lucide-react";
import { api, isLoggedIn, currentProfileId, uploadImage, shareFile, downloadPoster, type Profile } from "@/lib/poster-client";
import { compressToFile } from "@/lib/image-utils";
import { useT } from "@/lib/poster-i18n";
import { AddCredits } from "@/components/poster/add-credits";
import { CreditsShort } from "@/components/poster/credits-short";
import { confirmSpend } from "@/components/poster/confirm-spend";
import { goBack } from "@/lib/nav-back";

type MyProduct = { id: string; name: string; photo_url: string | null };
type Result = { url: string; caption: string; hashtags: string[] };

export default function IdeaPostPage() {
  const router = useRouter();
  const { lang } = useT(); const hi = lang !== "en";
  const [ready, setReady] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [products, setProducts] = useState<MyProduct[]>([]);
  const [credits, setCredits] = useState<number | null>(null);
  const [price, setPrice] = useState(2);
  const [idea, setIdea] = useState("");
  const [photo, setPhoto] = useState("");
  const [photoBusy, setPhotoBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [needCredits, setNeedCredits] = useState<number | null>(null);
  const [results, setResults] = useState<Result[]>([]);
  const [copied, setCopied] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const loadCredits = () => api<{ price: number; credits: number }>("/api/poster/idea", { fresh: true }).then((r) => { if (r.ok) { setCredits(r.data.credits); setPrice(r.data.price); } }).catch(() => {});
  useEffect(() => { void (async () => {
    if (!(await isLoggedIn())) { router.replace("/login?next=/poster/idea"); return; }
    const r = await api<{ profiles: Profile[] }>("/api/poster/profiles"); const list = r.data.profiles ?? [];
    setProfile(list.find((x) => x.id === currentProfileId()) ?? list.find((x) => x.is_default) ?? list[0] ?? null);
    // From Create (27 Dec 2026): the line typed there. Nothing is made until "Make" is pressed.
    const typed = new URLSearchParams(window.location.search).get("idea"); if (typed) setIdea((x) => x || typed.slice(0, 300));
    setReady(true);
    void loadCredits();
    api<{ products?: MyProduct[] }>("/api/poster/products").then((x) => setProducts((x.data.products ?? []).filter((p) => p.photo_url))).catch(() => {});
  })(); }, [router]);

  const EXAMPLES = hi
    ? ["इस रविवार 20% की छूट", "नया stock आ गया है", "नए साल की शुभकामनाएँ और offer", "Free home demo बुक करें", "हमारे 10 साल पूरे"]
    : ["20% off this Sunday", "New stock has arrived", "New Year wishes with an offer", "Book a free home demo", "We complete 10 years"];

  async function pickPhoto(file: File | null) {
    if (!file) return; setPhotoBusy(true); setErr("");
    let u: string | null = null;
    try { u = await uploadImage(await compressToFile(file, "idea.jpg"), "photo"); } catch { u = null; }
    setPhotoBusy(false);
    if (u) setPhoto(u); else setErr(hi ? "Photo नहीं चढ़ पाई। फिर से कोशिश करें।" : "Could not add the photo. Please try again.");
  }

  async function make() {
    if (!profile || idea.trim().length < 3) { setErr(hi ? "अपना idea कुछ शब्दों में लिखें।" : "Write your idea in a few words."); return; }
    if (!(await confirmSpend({ cost: price, have: credits, hi, what: hi ? "यह post बनाएँ?" : "Make this post?" }))) return;
    setBusy(true); setErr("");
    const r = await api<{ url?: string; caption?: string; hashtags?: string[]; credits?: number; error?: string; message?: string }>("/api/poster/idea", { method: "POST", json: { profile: profile.id, idea, photo } });
    setBusy(false);
    if (typeof r.data.credits === "number") setCredits(r.data.credits);
    if (r.status === 402 && r.data.error === "credits") { setNeedCredits(price); return; }
    if (!r.ok || !r.data.url) { setErr(r.data.message || r.data.error || (hi ? "Post नहीं बन पाया। Credits वापस आ गए।" : "The post could not be made. Your credits are returned.")); return; }
    setResults((x) => [{ url: r.data.url!, caption: r.data.caption ?? "", hashtags: r.data.hashtags ?? [] }, ...x]);
  }

  const fullText = (x: Result) => [x.caption, x.hashtags.join(" ")].filter(Boolean).join("\n\n");
  async function copy(x: Result) { try { await navigator.clipboard.writeText(fullText(x)); setCopied(x.url); setTimeout(() => setCopied(""), 2000); } catch { /* clipboard off */ } }

  if (!ready) return <div className="py-24 grid place-items-center"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
  const chip = "rounded-full border border-border bg-surface px-3 py-1.5 text-xs";

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => goBack(router, "/poster/create")} aria-label={hi ? "पीछे" : "Back"} className="text-muted"><ChevronLeft className="h-5 w-5" /></button>
        <h1 className="text-lg font-bold flex-1">✍️ {hi ? "अपने idea से post" : "A post from my idea"}</h1>
      </div>
      <p className="text-sm text-muted">{hi ? "एक line में लिखें क्या बताना है — AI poster के शब्द, design और caption बनाएगा। आपका logo, नाम और नंबर अपने-आप लगेगा।" : "Write in one line what to say — the AI makes the poster's words, design and caption. Your logo, name and number go on by themselves."}</p>

      <div className="rounded-xl border border-border p-3 space-y-3">
        <textarea value={idea} onChange={(e) => setIdea(e.target.value)} maxLength={300} rows={3} placeholder={hi ? "जैसे: इस रविवार सभी RO पर 20% की छूट" : "e.g. 20% off on all ROs this Sunday"} className="w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-sm outline-none focus:border-brand" />
        <div className="flex flex-wrap gap-1.5">{EXAMPLES.map((x) => <button key={x} type="button" onClick={() => setIdea(x)} className={chip}>{x}</button>)}</div>

        <div>
          <p className="text-sm font-semibold mb-1">{hi ? "Photo (ज़रूरी नहीं)" : "Photo (optional)"}</p>
          <p className="text-xs text-muted mb-1.5">{hi ? "अपने product या दुकान की photo दें — AI उसी को poster में लगाएगा। न दें तो AI ख़ुद scene बनाएगा।" : "Give a photo of your product or shop — the AI puts that one on the poster. Without one the AI makes the scene."}</p>
          {photo ? (
            <div className="relative inline-block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo} alt="" className="h-24 w-24 rounded-lg border border-border object-cover" />
              <button type="button" onClick={() => setPhoto("")} aria-label={hi ? "हटाएँ" : "Remove"} className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full bg-danger text-white"><X className="h-3.5 w-3.5" /></button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              <button type="button" onClick={() => fileRef.current?.click()} disabled={photoBusy} className={`${chip} inline-flex items-center gap-1`}>{photoBusy ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />}{hi ? "Photo डालें" : "Add a photo"}</button>
              {products.slice(0, 8).map((p) => <button key={p.id} type="button" onClick={() => setPhoto(p.photo_url!)} className={chip}>📦 {p.name}</button>)}
            </div>
          )}
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { void pickPhoto(e.target.files?.[0] ?? null); e.target.value = ""; }} />
        </div>

        {err && <p className="text-sm text-danger">{err}</p>}
        {needCredits === null && <CreditsShort cost={price} have={credits} hi={hi} onAdd={() => setNeedCredits(price)} />}
        <button type="button" onClick={() => void make()} disabled={busy || photoBusy} className="w-full inline-flex items-center justify-center gap-2 rounded-xl grad-brand px-4 py-3 text-sm font-semibold text-white disabled:opacity-60">
          {busy ? <><LoaderCircle className="h-4 w-4 animate-spin" />{hi ? "बन रहा है… (लगभग 1 मिनट)" : "Making… (about a minute)"}</> : <><Sparkles className="h-4 w-4" />{hi ? `Post बनाओ · ${price} credits` : `Make the post · ${price} credits`}{credits !== null ? (hi ? ` (आपके पास ${credits})` : ` (you have ${credits})`) : ""}</>}
        </button>
        {needCredits !== null && <AddCredits need={needCredits} have={credits ?? 0} onDone={() => { setNeedCredits(null); void loadCredits(); }} />}
      </div>

      {results.map((x, i) => (
        <div key={x.url} className="rounded-xl border border-border p-3 space-y-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={x.url} alt="" className="mx-auto w-full max-w-sm rounded-lg border border-border" />
          {x.caption && <p className="whitespace-pre-line rounded-lg bg-surface2 p-2.5 text-sm">{fullText(x)}</p>}
          <div className="grid grid-cols-3 gap-2">
            <button type="button" onClick={() => void shareFile(x.url, fullText(x), `post-${i + 1}.jpg`, "image/jpeg")} className="inline-flex items-center justify-center gap-1.5 rounded-xl grad-brand px-3 py-2.5 text-sm font-semibold text-white"><Share2 className="h-4 w-4" />{hi ? "Share" : "Share"}</button>
            <button type="button" onClick={() => void downloadPoster(x.url, `post-${i + 1}.jpg`)} className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border px-3 py-2.5 text-sm font-semibold"><Download className="h-4 w-4" />{hi ? "Save" : "Save"}</button>
            <button type="button" onClick={() => void copy(x)} className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border px-3 py-2.5 text-sm font-semibold">{copied === x.url ? <Check className="h-4 w-4 text-good" /> : <Copy className="h-4 w-4" />}{hi ? "Caption" : "Caption"}</button>
          </div>
          {i === 0 && <p className="text-center text-[11px] text-muted">{hi ? "पसंद नहीं आया? idea थोड़ा बदलकर फिर बनाइए। यह \"मेरा सारा काम\" में भी रहेगा।" : "Not right? Change the idea a little and make it again. It also stays in \"All my work\"."}</p>}
        </div>
      ))}
    </div>
  );
}
