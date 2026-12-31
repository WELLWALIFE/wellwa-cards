"use client";
// Reel — ONE page, four steps (owner, 27 Oct 2026: "profactional flow"): चुनो → देखो → बन रही है → तैयार.
//   1. Choose: your own words (they are said as written) or a kind for the AI to write; product, photos, language.
//   2. See the words BEFORE anything is made: every line can be tapped and changed, or rewritten; "और बदलें" holds
//      length and music; each scene's picture is changed on the scene itself (25 Dec 2026). No second "Advanced" page and nothing asked twice.
//   3. Making: the worker's stages (voice → clips → join → ready); the screen may be closed.
//   4. Ready: the reel big, with WhatsApp / Download / Boost / caption copy / make another.
// "मेरी reels" is its own tab. ?edit=<jobId> opens a made reel's words at step 2 (Change & make again).
import { useCallback, useEffect, useRef, useState } from "react";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { MadeVideoPost } from "@/components/poster/made-video-post";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { VideoAbout } from "@/components/poster/video-about";
import { LoaderCircle, ChevronLeft, Download, Share2, Clapperboard, Trash2, Check, Copy, ChevronDown, Pencil, RotateCw, ImagePlus, Plus, ArrowRight, Play, Pause } from "lucide-react";
import { api, isLoggedIn, shareFile, downloadPoster, fileNameFrom, uploadImage, LANGS, currentProfileId } from "@/lib/poster-client";
import { compressToFile } from "@/lib/image-utils";
import { AddCredits } from "@/components/poster/add-credits";
import { CreditsShort } from "@/components/poster/credits-short";
import { confirmSpend } from "@/components/poster/confirm-spend";
import { VideoFeedback } from "@/components/poster/video-feedback";
import { goBack } from "@/lib/nav-back";
import { useT } from "@/lib/poster-i18n";
import { ownKey } from "@/lib/local-reset";
import { REEL_KINDS as KINDS, type ReelKind } from "@/lib/reel-kinds";
import { ReelMaking } from "@/components/poster/reel-making";
import { BrandPick, type BrandChoice } from "@/components/poster/brand-pick";
import { reelCredits, PRESENTER_CREDITS } from "@/lib/media/ad-pricing";
import { ReelScene } from "@/components/poster/reel-scene";
import { EL_VOICES } from "@/lib/reel-voices";
import { ReelEndCard, useEndCard } from "@/components/poster/reel-end-card";
import { REEL_MAX_SCENES, REEL_MAX_WORDS, countWords, lengthFor, scriptProblem, splitScript } from "@/lib/reel-script";

/** A stock clip the owner saw in the scene preview; the engine uses exactly this one. */
type Clip = { id: number; url: string; thumb: string; credit: string; dur: number };
type Scene = { text: string; caption_text: string; search: string; image: string; search_alt?: string; text_en?: string; ai_prompt?: string; source?: "auto" | "stock" | "ai" | "image" | "presenter"; clip?: Clip; missed?: boolean; focus?: number }; // focus = which part of a wide photo fills the screen (0 left … 1 right); none = the whole photo
/** A person who talks to camera in the reel (owner, 12 Dec 2026): one of our Indian faces, or the owner's own photo. */
type Presenter = { photo: string; thumb: string; name: string };
type Actor = { key: string; name: string; gender: string; voice: string; url: string; thumb: string };
type Plan = { title: string; scenes: Scene[]; cta: string; caption: string; placed?: string; original?: string; polished?: boolean }; // placed = the photos of step 1 already put in; original = what the owner wrote, polished = the AI cleaned it up
type Job = { id: string; locked?: boolean; status: string; stage?: string | null; output_url: string | null; error: string | null; created_at: string; cost?: number; progress?: { text?: string } | null; input?: { tier?: string; product?: string; caption?: string; duration_sec?: number; topic?: string; scenes?: Scene[]; cta?: string; lang?: string; length?: number; voiceStyle?: string; music?: string; captions?: string; own_words?: boolean; presenter?: { photo?: string; name?: string } } };
type MyProduct = { id: string; name: string; brand?: string | null; category?: string; photo_url?: string | null; photos?: { url: string; role?: string }[] };
type ReelDraft = { at: number; stage: "choose" | "review" | "track"; kind: ReelKind; productId: string; note: string; lang: string; length: number; voiceStyle: string; music: string; subs: boolean; gallery: string[]; plan: Plan | null; editing: boolean; trackId: string; presenter?: Presenter | null; mode?: "own" | "ai"; ownText?: string; fill?: "ai" | "clip"; uploads?: string[] };
type PlanDayIdea = { date: string; kind: string; hook: string; caption: string; product_id: string | null };
// The talking presenter is hidden until its lip-sync works live (owner, 18 Dec 2026: the face came out as a still photo).
const PRESENTER_ON = false;
/** A plan day's kind → the reel kind closest to it. */
const REEL_OF: Record<string, ReelKind> = { product: "benefit", offer: "offer", tip: "tip", testimonial: "review", festival: "festival", trust: "benefit", about: "story", greeting: "story" };
type Reply = { ok: boolean; status: number; data: Record<string, unknown> };
// A dropped mobile connection makes fetch() reject; without the catch the button would spin for ever.
const post = (body: unknown): Promise<Reply> =>
  fetch("/api/media/reel-maker", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
    .then(async (r) => ({ ok: r.ok, status: r.status, data: (await r.json().catch(() => ({}))) as Record<string, unknown> }))
    .catch(() => ({ ok: false, status: 0, data: {} as Record<string, unknown> }));

const MAIN_LANGS = ["hi", "hinglish", "en"];
const MUSIC = ["", "calm-ambient", "upbeat-corporate", "inspiring-motivational", "energetic-promo", "indian-sitar", "festive-diwali"];
// "jingle" = the shop's own jingle (/poster/jingle): the chip shows only when one exists; the job carries its address (reel-maker route).
const MUSIC_NAMES: Record<string, [string, string]> = { "": ["कोई नहीं", "None"], jingle: ["🎵 मेरा jingle", "🎵 My jingle"], "calm-ambient": ["शांत", "Calm"], "upbeat-corporate": ["खुशनुमा", "Lively"], "inspiring-motivational": ["जोश भरा", "Inspiring"], "energetic-promo": ["तेज़", "Energetic"], "indian-sitar": ["सितार", "Sitar"], "festive-diwali": ["त्योहार", "Festive"] };
// Every voice has a short sample at /voices/<key>.mp3 (public/voices); the first four are shown, the rest on "और".
const VOICES: [string, string, string][] = [["warmf", "महिला · मीठी", "Woman · warm"], ["youthful", "महिला · युवा", "Woman · young"], ["warm", "पुरुष · मीठी", "Man · warm"], ["clear", "पुरुष · साफ़", "Man · clear"],
  ["calm", "महिला · शांत", "Woman · calm"], ["soft", "महिला · कोमल", "Woman · soft"], ["lively", "महिला · जोशीली", "Woman · lively"], ["mature", "महिला · अनुभवी", "Woman · mature"], ["gentle", "महिला · धीमी", "Woman · gentle"],
  ["deep", "पुरुष · भारी", "Man · deep"], ["friendly", "पुरुष · दोस्ताना", "Man · friendly"], ["smooth", "पुरुष · मुलायम", "Man · smooth"], ["expert", "पुरुष · जानकार", "Man · expert"]];
// The stages bridge/stock-reel.mjs reports: queued → voice → clips → assemble → done.
const STEPS = [{ k: "voice", hi: "आवाज़", en: "Voice" }, { k: "clips", hi: "Clips", en: "Clips" }, { k: "assemble", hi: "जोड़ना", en: "Join" }, { k: "done", hi: "तैयार", en: "Ready" }];
const MONEY_BACK = "Your credits have been returned.";
function failLine(raw: string | null | undefined, hi: boolean): string {
  const e = String(raw ?? "").toLowerCase();
  if (e.includes("cancel")) return hi ? "आपने ये reel रोक दी। बचे credits वापस आ गए।" : "You stopped this reel. Any credits we did not use have been returned.";
  if (/tts|voice|speech|audio/.test(e)) return hi ? "आवाज़ record नहीं हो पाई। Credits वापस आ गए।" : `The voice could not be recorded. ${MONEY_BACK}`;
  if (/upload/.test(e)) return hi ? "Reel बन गई थी, पर save नहीं हो पाई। “बदलकर फिर बनाओ” से उन्हीं शब्दों से फिर बनाइए।" : "The reel was made but could not be saved. Use “Change & make again” to make it with the same words.";
  if (/clip|stock|image|photo|veo|kling|fal|pexels/.test(e)) return hi ? "एक scene की picture नहीं मिली। Credits वापस आ गए।" : `We could not get a picture for one scene. ${MONEY_BACK}`;
  return hi ? "Reel बन नहीं पाई। Credits वापस आ गए।" : `The reel could not be finished. ${MONEY_BACK}`;
}
const busyJob = (j: Job) => j.status === "queued" || j.status === "running";

export default function Reel() {
  const router = useRouter();
  const { lang: ui } = useT(); const hi = ui !== "en";
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<"make" | "mine">("make");
  const [stage, setStage] = useState<"choose" | "review" | "track">("choose");
  // step 1
  const [kind, setKind] = useState<ReelKind>("tip");
  const [business, setBusiness] = useState(""); const [category, setCategory] = useState(""); const [profilePhone, setProfilePhone] = useState(""); const [profileId, setProfileId] = useState(""); const [brandName, setBrandName] = useState("");
  // Who the reel says it is from (owner, 27 Oct 2026: "company Licure Technology, but I promote the brand AlkaFresh").
  const [firm, setFirm] = useState(""); const [logoUrl, setLogoUrl] = useState(""); const [useLogo, setUseLogo] = useState(true);
  const end = useEndCard(profileId, profilePhone); const phone = end.shownPhone;
  const [productId, setProductId] = useState(""); const [products, setProducts] = useState<MyProduct[]>([]);
  const [note, setNote] = useState("");
  // Who writes the words (owner, 25 Dec 2026: "hame kya bulwana hai wo hum likh ke de"), and what fills a scene with no photo.
  const [mode, setMode] = useState<"own" | "ai">("own"); const [ownText, setOwnText] = useState(""); const [fill, setFill] = useState<"ai" | "clip">("ai");
  const [uploads, setUploads] = useState<string[]>([]); // the photos added on the first step, in order (gallery = everything to pick from on step 2)
  const [drawing, setDrawing] = useState<Record<number, "draw" | "upload">>({}); const [sceneErr, setSceneErr] = useState<Record<number, string>>({});
  /** The month plan's next posts as ready reel ideas (owner, 2 Nov 2026 — better than a video agent's chat: the ideas are already written
   *  for this business; one tap fills the kind, the product and the words). `fromDay` = the plan day the reel is being made from. */
  const [planDays, setPlanDays] = useState<PlanDayIdea[]>([]);
  const [fromDay, setFromDay] = useState("");
  const [lang, setLang] = useState("hi"); const [moreLangs, setMoreLangs] = useState(false);
  // step 2
  const [plan, setPlan] = useState<Plan | null>(null);
  const [length, setLength] = useState(15); const [voiceStyle, setVoiceStyle] = useState("el-anika"); const [music, setMusic] = useState("calm-ambient");
  const [jingleUrl, setJingleUrl] = useState("");   // the shop's newest jingle, when it has one
  useEffect(() => { fetch("/api/poster/jingle/latest", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((j) => { if (j?.url) setJingleUrl(j.url); }).catch(() => {}); }, []);
  const [gallery, setGallery] = useState<string[]>([]); const [more, setMore] = useState(false);
  // Hear before choosing (owner, 27 Oct 2026): one player for voice samples and music; tapping a chip picks it and plays it.
  const audio = useRef<HTMLAudioElement | null>(null); const [playing, setPlaying] = useState(""); const [allVoices, setAllVoices] = useState(false);
  const [draftReady, setDraftReady] = useState(false); const draftKey = useRef(""); /* this login's own half-made reel */
  const [subs, setSubs] = useState(true); /* the moving words (subtitles) under the picture */ const [editing, setEditing] = useState(false);
  // step 3 / 4
  const [trackId, setTrackId] = useState("");
  // shared
  const [busy, setBusy] = useState<"" | "plan" | "create" | "img">("");
  const [err, setErr] = useState(""); const [needCredits, setNeedCredits] = useState<number | null>(null); const [credits, setCredits] = useState<number | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [acting, setActing] = useState(""); const [rowMsg, setRowMsg] = useState<Record<string, { t: string; ok: boolean }>>({});
  const [copied, setCopied] = useState("");
  const topRef = useRef<HTMLDivElement | null>(null);
  // Scene preview (owner, 11 Dec 2026): each scene's picture is shown before the reel is paid for.
  const [finding, setFinding] = useState<Record<number, boolean>>({}); const [playScene, setPlayScene] = useState(-1);
  const planRef = useRef<Plan | null>(null); planRef.current = plan;
  const planGen = useRef(0); const shown = useRef<Set<number>>(new Set());
  const [presenter, setPresenter] = useState<Presenter | null>(null); const [actors, setActors] = useState<Actor[]>([]); const [pickFace, setPickFace] = useState(false);
  useEffect(() => { if (!pickFace || actors.length) return; fetch("/studio/actors/actors.json", { cache: "force-cache" }).then((r) => (r.ok ? r.json() : [])).then(setActors).catch(() => setActors([])); }, [pickFace, actors.length]);
  // The logo and the name come from the same picker as the Product / Pro video (one place, remembered).
  const onBrand = useCallback((c: BrandChoice) => { setBrandName(c.name); setLogoUrl(c.logo); setUseLogo(!!c.logo); }, []);

  async function refresh() { const r = await fetch("/api/media/jobs?kind=ad", { cache: "no-store" }).then((x) => x.json()).catch(() => ({})); setJobs(((r.jobs ?? []) as Job[]).filter((j) => j.input?.tier === "stock")); if (typeof r.credits === "number") setCredits(r.credits); }
  const toTop = () => setTimeout(() => topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);

  useEffect(() => { (async () => {
    if (!(await isLoggedIn())) { router.replace("/login?next=/poster/reel"); return; }
    draftKey.current = ownKey("reel.draft");
    const q = new URLSearchParams(window.location.search);
    const [, pr, pp] = await Promise.all([
      refresh(),
      api<{ products?: MyProduct[] }>("/api/poster/products").catch(() => null),
      api<{ profiles?: { id: string; name: string; tagline?: string; phone?: string; is_default?: boolean; category?: string; logo_url?: string | null }[] }>("/api/poster/profiles").catch(() => null),
    ]);
    setProducts(pr?.data.products ?? []);
    // The business name, phone and trade come from the profile — nothing to type on a normal day.
    // The business chosen in the app (the same one the month plan shows), else the default one.
    const list = pp?.data.profiles ?? [];
    const p = list.find((x) => x.id === currentProfileId()) ?? list.find((x) => x.is_default) ?? list[0];
    if (p) { setBusiness(p.name); setFirm(p.name); setProfilePhone(p.phone || ""); setProfileId(p.id); setCategory(p.category || ""); setLogoUrl(p.logo_url || ""); }
    // The logo and the name are chosen in <BrandPick> (shared with the videos, remembered on this phone).
    // Change & make again: a made reel's words, straight at step 2.
    const editId = q.get("edit");
    if (editId) {
      const r = await fetch(`/api/media/jobs?id=${encodeURIComponent(editId)}`, { cache: "no-store" }).then((x) => x.json()).catch(() => ({}));
      if (r.job) openEdit(r.job as Job);
    }
    if (q.get("tab") === "mine") setTab("mine");
    // Where the owner left off comes back after a refresh (owner, 27 Oct 2026). A "Change & make again" link wins.
    if (!editId) try {
      const d = JSON.parse(localStorage.getItem(draftKey.current) || "null") as ReelDraft | null;
      if (d && Date.now() - (d.at || 0) < 3 * 86400_000) {
        if (d.kind && KINDS.some((x) => x.k === d.kind)) setKind(d.kind);
        if (d.productId && (pr?.data.products ?? []).some((x) => x.id === d.productId)) setProductId(d.productId);
        setNote(d.note ?? ""); if (d.lang) setLang(d.lang); if (d.length) setLength(d.length); if (d.voiceStyle) setVoiceStyle(d.voiceStyle); if (d.music !== undefined) setMusic(d.music); if (typeof d.subs === "boolean") setSubs(d.subs);
        if (d.mode) setMode(d.mode); else if (d.plan) setMode("ai"); if (d.ownText) setOwnText(d.ownText); if (d.fill) setFill(d.fill); if (d.uploads) setUploads(d.uploads);
        if (d.gallery) setGallery(d.gallery); if (d.editing) setEditing(true); if (d.presenter?.photo) setPresenter(d.presenter);
        if (d.plan?.scenes?.length) { setPlan(d.mode === "own" && d.plan.original === undefined ? { ...d.plan, original: d.plan.scenes.map((x) => x.text).join(" "), polished: false } : d.plan); if (d.stage === "review" || d.stage === "track") setStage(d.stage); }
        if (d.stage === "track" && d.trackId) setTrackId(d.trackId);
      }
    } catch { /* private window */ }
    // The plan's next posts (this month, and the next one near its end) — as one-tap ideas; ?date= (Make a reel of this, from the
    // month plan) opens with that day already filled in.
    if (p?.id) {
      const ist = (n: number) => new Date(Date.now() + 5.5 * 3600e3 + n * 86400e3).toISOString().slice(0, 10);
      const want = /^\d{4}-\d{2}-\d{2}$/.test(q.get("date") ?? "") ? q.get("date")! : "";
      const months = [...new Set([ist(0).slice(0, 7), ist(12).slice(0, 7), ...(want ? [want.slice(0, 7)] : [])])];
      type E = { for_date: string; kind: string; product_id: string | null; overrides?: { title?: string } | null; brief?: { hook?: string; caption?: string } | null };
      const all = (await Promise.all(months.map((m) => api<{ entries?: E[] }>(`/api/poster/calendar?profile=${p.id}&month=${m}`).then((r) => (r.ok ? r.data.entries ?? [] : [])).catch(() => [] as E[])))).flat();
      const ideas: PlanDayIdea[] = all.filter((e) => e.kind !== "skip" && (e.brief?.hook || e.overrides?.title)).map((e) => ({ date: e.for_date, kind: e.kind, hook: (e.brief?.hook || e.overrides?.title || "").trim(), caption: (e.brief?.caption || "").trim(), product_id: e.product_id }));
      setPlanDays(ideas.filter((x) => x.date >= ist(0)).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3));
      const hit = want ? ideas.find((x) => x.date === want) : null;
      if (hit) applyDay(hit, pr?.data.products ?? []);
    }
    // From the video door's "AI asks" helper (Dec 2026): ?kind=offer for an ad, ?presenter=1 when a speaking person was asked for.
    const qk = q.get("kind"); if (qk && KINDS.some((x) => x.k === qk)) { setKind(qk as ReelKind); setMode("ai"); }
    // From Create (27 Dec 2026): ?about= is what the reel is about; the AI writes the words. An unfinished reel stays one tap away.
    const say = q.get("about"); if (say) { setNote(say.slice(0, 300)); setMode("ai"); setStage("choose"); }
    if (PRESENTER_ON && q.get("presenter") === "1") setPickFace(true);
    setDraftReady(true);
    setReady(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once on open; openEdit only sets state
  })(); }, [router]);
  // Every change is kept on this phone, so a refresh never sends the owner back to step 1.
  useEffect(() => {
    if (!draftReady) return;
    const t = setTimeout(() => { try { localStorage.setItem(draftKey.current, JSON.stringify({ at: Date.now(), stage, kind, productId, note, lang, length, voiceStyle, music, subs, gallery, plan, editing, trackId, presenter, mode, ownText, fill, uploads } satisfies ReelDraft)); } catch { /* full or private */ } }, 400);
    return () => clearTimeout(t);
  }, [draftReady, stage, kind, productId, note, lang, length, voiceStyle, music, subs, gallery, plan, editing, trackId, presenter, mode, ownText, fill, uploads]);
  useEffect(() => { if (!jobs.some(busyJob)) return; const t = setInterval(refresh, 5000); return () => clearInterval(t); }, [jobs]);

  function applyDay(d: PlanDayIdea, list: MyProduct[] = products) {
    setFromDay(d.date); setMode("ai");
    setKind(REEL_OF[d.kind] ?? "tip");
    setProductId(d.product_id && list.some((x) => x.id === d.product_id) ? d.product_id : "");
    const first = d.caption.split("\n").map((l) => l.trim()).find(Boolean) ?? "";
    setNote([d.hook, first && first !== d.hook ? first : ""].filter(Boolean).join(" — ").slice(0, 200));
    setPlan(null); setStage("choose"); setEditing(false); setErr("");
  }
  const product = products.find((p) => p.id === productId);
  const making = jobs.some(busyJob);
  const form = (len = length) => ({ type: kind, logoUrl: useLogo ? logoUrl : "", business: product?.name || brandName || business, category: product?.category || category, topic: kind === "offer" ? "" : note, offer: kind === "offer" ? note : "", phone, website: end.shownWeb, site: end.site, brandName, lang, length: len, voiceStyle, music, captions: subs ? "words" : "off", product_id: productId });

  const own = mode === "own";
  /** The chosen product's own photos (not the "in use" ones): the AI draws the real product from these. */
  const okPhoto = (u: string) => /^https:\/\/.+\/storage\/v1\/object\/public\/media\//.test(u);
  const productPhotos = product ? [...new Set([...(product.photos ?? []).filter((x) => x.role !== "context").map((x) => x.url), ...(product.photo_url ? [product.photo_url] : [])])].filter(okPhoto).slice(0, 2) : [];
  /** The words' length sets the price: the same count as the server (reel-script.ts). */
  const lenOf = (p: Plan) => lengthFor(p.scenes.map((x) => x.text), p.cta, own ? 10 : length);

  const wordsOf = (p: Plan) => p.scenes.map((x) => x.text.trim()).filter(Boolean).join(" ");
  /** Step 2 → 1: the box shows the words as they are now, so a word changed on a scene (or a made reel's words) is never lost. */
  function backToChoose() { if (plan && (own || editing)) { setOwnText(wordsOf(plan)); setMode("own"); } setStage("choose"); }

  /** Step 1 → 2: the AI makes the owner's words smooth to hear, or writes them itself; nothing is made yet.
   *  `asWritten` = the owner's own text, to be used exactly as written ("Keep my words"); `polish` = the text to clean up when it is not the one in the box. */
  async function writeWords(len = length, asWritten?: string, polish?: string) {
    const text = asWritten ?? polish ?? ownText;
    if ((product?.name || business).trim().length < 2) { setErr(hi ? "पहले अपने business का नाम लिखें।" : "Write your business name first."); return; }
    if (own) {
      // Too many words are no problem on the way in: the AI brings them down to 30 seconds. Kept as written, they must fit.
      const p = scriptProblem(splitScript(text)), bad = p === "empty" || asWritten !== undefined ? p : "";
      if (bad) { setErr(bad === "empty" ? (hi ? "पहले लिखें कि reel में क्या बोलना है।" : "First write what the reel should say.") : (hi ? `शब्द ज़्यादा हैं — ${REEL_MAX_WORDS} शब्द (30 सेकंड) तक रखें।` : `Too many words — keep it to ${REEL_MAX_WORDS} (30 seconds).`)); return; }
    }
    // Nothing changed on step 1: the same scenes, with the pictures and closing line chosen there.
    if (own && asWritten === undefined && plan && stage === "choose" && ownText.trim() === wordsOf(plan) && uploads.join("|") === (plan.placed ?? "")) { setErr(""); previewAll(plan, fill); setStage("review"); toTop(); return; }
    setErr(""); setNeedCredits(null); setBusy("plan");
    try {
      const r = await post({ action: "plan", ...form(len), ...(own ? { own_text: text, exact: asWritten !== undefined } : {}) });
      if (r.status === 402) { const need = Math.max(1, Number(r.data.cost) || reelCredits(len)); setErr(hi ? `Credits कम हैं — इस reel के ${need} credits लगेंगे।` : `Not enough credits — this reel needs ${need}.`); setNeedCredits(need); return; }
      if (r.data.code === "long" || r.data.code === "line") { setErr(hi ? `शब्द ज़्यादा हैं — ${REEL_MAX_WORDS} शब्द (30 सेकंड) तक रखें।` : `Too many words — keep it to ${REEL_MAX_WORDS} (30 seconds).`); return; }
      if (!r.ok) { setErr(r.status === 0 ? (hi ? "Internet नहीं है — फिर try करें।" : "No internet — please try again.") : (hi ? "शब्द नहीं लिखे जा सके। फिर try करें।" : "Could not write the words. Please try again.")); return; }
      // Photos added on the first step go in from the first scene on, in their order. Without any, the product's own photos
      // go in after the opening one by themselves (owner's review, 11 Dec 2026: a stock clip showed another company's scooter
      // while the owner's own scooters sat in My products). Every photo is used once; the rest is filled by AI or clips.
      const mine = (product ? [...(product.photos ?? []).filter((x) => x.role !== "context").map((x) => x.url), ...(product.photo_url ? [product.photo_url] : [])]
        : products.map((p) => p.photo_url || p.photos?.find((x) => x.role !== "context")?.url || "")).filter(okPhoto);
      const added = plan && uploads.join("|") === (plan.placed ?? "") ? [] : uploads, pics = [...new Set(mine)].slice(0, 8);
      const p0 = r.data.plan as Plan;
      p0.scenes = p0.scenes.map((s, i) => { const u = added.length ? added[i] : i > 0 ? pics[i - 1] : ""; return u && !s.image ? { ...s, image: u, source: "image" as const } : s; });
      // Back to step 1 and forward again: a line that did not change keeps the picture it had (nothing is drawn twice).
      // The owner's own changed line keeps the picture of its place too, as long as the number of scenes is the same.
      const had = new Map((plan?.scenes ?? []).filter((x) => x.image || x.clip).map((x) => [x.text, x]));
      p0.scenes = p0.scenes.map((s, i) => { const at = plan?.scenes.length === p0.scenes.length ? plan.scenes[i] : undefined, o = had.get(s.text) ?? (own && at && (at.image || at.clip) ? at : undefined); return o && !added[i] ? { ...s, image: o.image, clip: o.clip, source: o.source, focus: o.focus } : s; });
      p0.placed = uploads.join("|");
      if (own) { setLength(Number(r.data.length) || 15); if (plan?.cta) p0.cta = plan.cta; p0.original = text; p0.polished = r.data.polished === true; }
      if (presenter && p0.scenes[0]) p0.scenes[0] = { ...p0.scenes[0], source: "presenter", image: "", clip: undefined };
      setPlan(p0); setEditing(false); setSceneErr({}); previewAll(p0, fill);
      if (stage !== "review") {
        if (!own) setMusic(KINDS.find((x) => x.k === kind)!.music);
        setGallery((g) => [...new Set([...uploads, ...g, ...pics])].slice(0, 16));
        setStage("review"); toTop();
      }
    } finally { setBusy(""); }
  }
  /** Step 2 → 3: the reel is queued. */
  async function make() {
    if (!plan) return;
    const bad = plan.scenes.some((x) => !x.text.trim()) ? "blank" : scriptProblem(plan.scenes.map((x) => x.text), plan.cta);
    if (bad) { setErr(bad === "blank" || bad === "empty" ? (hi ? "एक scene में शब्द नहीं हैं — लिखें, या वह scene हटा दें।" : "One scene has no words — write them, or remove that scene.") : bad === "line" ? (hi ? "एक लाइन बहुत लंबी है — उसे छोटा करें।" : "One line is too long — please shorten it.") : (hi ? "शब्द 30 सेकंड से ज़्यादा हैं — थोड़ा छोटा करें।" : "The words are longer than 30 seconds — please shorten them.")); return; }
    if (!(await confirmSpend({ cost, maxCost: nAuto ? cost + nAuto : undefined, have: credits, hi, what: hi ? "Reel बनाना शुरू करें?" : "Start making the reel?" }))) return;
    setErr(""); setNeedCredits(null); setBusy("create");
    try {
      const r = await post({ action: "create", ...form(own ? 10 : length), own_words: own, title: plan.title, scenes: plan.scenes, cta: plan.cta, caption: plan.caption, presenter: nTalk ? { photo: presenter!.photo, name: presenter!.name } : undefined });
      if (!r.ok) {
        setErr(r.status === 429 ? (hi ? "एक video पहले से बन रही है — उसके पूरा होने तक रुकिए।" : "A video is already being made — please wait for it to finish.")
          : r.status === 402 ? (hi ? `Credits कम हैं — इस reel के ${Number(r.data.cost) || cost} credits लगेंगे। Credits जोड़ें${nAi ? ", या AI वाले scene को Clip पर करें" : ""}।` : `Not enough credits — this reel needs ${Number(r.data.cost) || cost}. Add credits${nAi ? ", or switch the AI scenes to clips" : ""}.`)
          : r.status === 0 ? (hi ? "Internet नहीं है — फिर try करें।" : "No internet — please try again.") : (hi ? "शुरू नहीं हो पाई। फिर try करें।" : "Could not start. Please try again."));
        if (r.status === 402) setNeedCredits(Math.max(1, Number(r.data.cost) || 1));
        return;
      }
      if (typeof r.data.credits === "number") setCredits(r.data.credits);
      setTrackId(String(r.data.jobId ?? "")); setStage("track"); await refresh(); toTop();
    } finally { setBusy(""); }
  }
  /** Change & make again (owner, 27 Oct 2026: "reel banane ke baad agar user edit karna chahe"): a made reel's
   *  words, picture choices, voice, music and subtitles come back at step 2, right here — no reload. */
  function openEdit(j: Job) {
    const inp = j.input;
    if (!inp?.scenes?.length) { setRowMsg((m) => ({ ...m, [j.id]: { t: hi ? "इस reel के शब्द save नहीं हैं — नई reel बनाइए।" : "This reel's words were not saved — please make a new one.", ok: false } })); return; }
    const scenes = inp.scenes.map((x) => ({ ...x, source: x.source ?? (x.image ? "image" : "auto") })) as Scene[];
    const p1 = { title: inp.product || "Reel", scenes, cta: inp.cta ?? "", caption: inp.caption ?? "", ...(inp.own_words ? { original: scenes.map((x) => x.text).join(" "), polished: false } : {}) }; setPlan(p1); previewAll(p1, "clip"); setMode(inp.own_words ? "own" : "ai"); setUploads([]); setSceneErr({});
    if (inp.lang) setLang(inp.lang);
    setPresenter(inp.presenter?.photo ? { photo: inp.presenter.photo, thumb: inp.presenter.photo.replace(/\.jpg$/, "-thumb.jpg").replace(/^(https:.*)-thumb\.jpg$/, "$1.jpg"), name: inp.presenter.name || "" } : null);
    if (inp.length) setLength(Number(inp.length));
    if (inp.voiceStyle) setVoiceStyle(inp.voiceStyle);
    if (inp.music !== undefined) setMusic(inp.music);
    setSubs(inp.captions !== "off");
    if (inp.product) setBusiness(inp.product);
    setGallery((g) => [...new Set([...scenes.map((s) => s.image).filter(Boolean), ...g])].slice(0, 8));
    setEditing(true); setErr(""); setTab("make"); setStage("review"); toTop();
  }
  function again() { setStage("choose"); setPlan(null); setTrackId(""); setNote(""); setOwnText(""); setGallery([]); setUploads([]); setSceneErr({}); setErr(""); setEditing(false); setMore(false); try { localStorage.removeItem(draftKey.current); } catch { /* private window */ } toTop(); }
  function relength(n: number) { if (n === length || busy) return; setLength(n); writeWords(n); }
  const setScene = (i: number, p: Partial<Scene>) => setPlan((cur) => (cur ? { ...cur, scenes: cur.scenes.map((s, k) => (k === i ? { ...s, ...(p.image !== undefined && p.image !== s.image ? { focus: undefined } : {}), ...p } : s)) } : cur));
  /** The clip the engine would use for one line — free, nothing is paid yet. */
  async function findFor(sc: Scene, exclude: number[]): Promise<Clip | null> {
    const r = await post({ action: "preview", scene: { search: sc.search, search_alt: sc.search_alt, text: sc.text, text_en: sc.text_en, caption_text: sc.caption_text }, exclude });
    const c = r.ok ? (r.data.clip as Clip | null) : null;
    if (c?.id) shown.current.add(c.id);
    return c?.url ? c : null;
  }
  const wantsClip = (s: Scene) => !s.image && (s.source ?? "auto") !== "ai" && s.source !== "presenter";
  /** Choose (or drop) the person who talks: the opening scene talks; the voice follows the face. */
  function choosePresenter(p: Presenter | null, voice?: string) {
    setPresenter(p); setPickFace(false); if (voice) setVoiceStyle(voice);
    const cur = planRef.current; if (!cur) return;
    if (p) setPlan({ ...cur, scenes: cur.scenes.map((s, i) => (i === 0 && s.source !== "presenter" ? { ...s, source: "presenter", image: "", clip: undefined, missed: false } : s)) });
    else { const back = { ...cur, scenes: cur.scenes.map((s) => (s.source === "presenter" ? { ...s, source: "auto" as const } : s)) }; setPlan(back); previewAll(back, "clip"); }
  }
  /** One scene talks / stops talking (two at most). */
  function toggleTalk(i: number) {
    const cur = planRef.current; if (!cur || !presenter) return;
    const on = cur.scenes[i].source === "presenter";
    if (!on && cur.scenes.filter((s) => s.source === "presenter").length >= 2) { setErr(hi ? "Presenter ज़्यादा से ज़्यादा 2 scene में बोलता है — बाकी में आपका product दिखता है।" : "The presenter talks in 2 scenes at most — the others show your product."); return; }
    setErr("");
    setScene(i, on ? { source: "auto" } : { source: "presenter", image: "", clip: undefined, missed: false });
    if (on) setTimeout(() => another(i), 0);
  }
  async function ownFace(file: File | null) {
    if (!file) return; setBusy("img"); setErr("");
    try { const u = await uploadImage(await compressToFile(file, "presenter.jpg"), "product"); if (u) choosePresenter({ photo: u, thumb: u, name: hi ? "आप" : "You" }); else setErr(hi ? "Photo नहीं जुड़ी। फिर try करें।" : "Could not add the photo."); }
    catch { setErr(hi ? "Photo नहीं जुड़ी। फिर try करें।" : "Could not add the photo."); }
    finally { setBusy(""); }
  }
  /** Fresh words → a picture for every scene that has none yet (in parallel), then no clip twice. */
  async function previewAll(p: Plan, how: "ai" | "clip") {
    planRef.current = p; // the screen has not drawn this plan yet, and the pictures below read it from here
    setDrawing({});
    const gen = ++planGen.current; shown.current = new Set(p.scenes.map((s) => s.clip?.id ?? 0).filter(Boolean)); setPlayScene(-1);
    const todo = p.scenes.map((s, i) => i).filter((i) => wantsClip(p.scenes[i]) && !p.scenes[i].clip);
    if (!todo.length) return;
    if (how === "ai") { // two at a time; one that fails gets a free clip instead
      setDrawing(Object.fromEntries(todo.map((i) => [i, "draw" as const])));
      const left = [...todo];
      await Promise.all([0, 1].map(async () => { for (let i = left.shift(); i !== undefined; i = left.shift()) { if (gen !== planGen.current) return; if (!(await draw(i, "", i > 0, gen)) && gen === planGen.current) await another(i); } }));
      return;
    }
    setFinding(Object.fromEntries(todo.map((i) => [i, true])));
    const got = await Promise.all(todo.map((i) => findFor(p.scenes[i], [...shown.current]).catch(() => null)));
    // Two scenes may have picked the same clip in parallel: the later one looks again.
    const taken = new Set(p.scenes.map((s) => s.clip?.id ?? 0).filter(Boolean));
    for (const [k, i] of todo.entries()) {
      if (gen !== planGen.current) return;
      let c = got[k];
      if (c && taken.has(c.id)) c = await findFor(p.scenes[i], [...shown.current, ...taken]).catch(() => null);
      if (c) taken.add(c.id);
      setScene(i, c ? { clip: c, source: "stock", missed: false } : { source: "ai", missed: true, clip: undefined });
      setFinding((f) => ({ ...f, [i]: false }));
    }
  }
  /** "दूसरा" — another clip for one scene, never one already shown in this reel. */
  async function another(i: number) {
    const cur = planRef.current?.scenes[i]; if (!cur || finding[i]) return;
    const gen = planGen.current; setFinding((f) => ({ ...f, [i]: true })); if (playScene === i) setPlayScene(-1);
    const others = (planRef.current?.scenes ?? []).map((s) => s.clip?.id ?? 0).filter(Boolean);
    const c = await findFor({ ...cur, image: "" }, [...shown.current, ...others]).catch(() => null);
    if (gen === planGen.current) {
      if (c) setScene(i, { clip: c, image: "", source: "stock", missed: false });
      else { setScene(i, { image: "", source: "ai", missed: true, clip: undefined }); setErr(hi ? `Scene ${i + 1} के लिए और clip नहीं मिला — AI picture बनेगी, या "और बदलें" में अपनी photo लगाएँ।` : `No other clip for scene ${i + 1} — an AI picture will be made, or use your own photo under "More options".`); }
    }
    setFinding((f) => ({ ...f, [i]: false }));
  }
  /** AI draws one scene's picture. Free to look at; 1 credit when the reel is made with it. */
  async function draw(i: number, wish: string, withProduct: boolean, gen = planGen.current): Promise<boolean> {
    const sc = planRef.current?.scenes[i]; if (!sc) return false;
    setDrawing((d) => ({ ...d, [i]: "draw" })); setSceneErr((e) => ({ ...e, [i]: "" }));
    const r = await post({ action: "picture", length: 10, scene: { text: sc.text, text_en: sc.text_en, ai_prompt: sc.ai_prompt }, wish, business: product?.name || brandName || business, photos: withProduct ? productPhotos : [] });
    if (gen !== planGen.current) return false; // new words were asked for meanwhile
    setDrawing((d) => { const n = { ...d }; delete n[i]; return n; });
    const url = r.ok ? String(r.data.url ?? "") : "";
    if (url) { setScene(i, { image: url, source: "image", missed: false }); setGallery((g) => [url, ...g].slice(0, 16)); return true; }
    setSceneErr((e) => ({ ...e, [i]: r.data.code === "wait" ? (hi ? "अभी बहुत pictures बन चुकी हैं — थोड़ी देर बाद, या अपनी photo लगाएँ।" : "Many pictures were made just now — wait a little, or use your photo.") : r.status === 402 ? (hi ? "Credits कम हैं।" : "Not enough credits.") : (hi ? "AI picture नहीं बनी — फिर try करें या अपनी photo लगाएँ।" : "The AI picture was not made — try again or use your photo.") }));
    return false;
  }
  /** The owner's photo straight into one scene. */
  async function uploadFor(i: number, file: File) {
    const gen = planGen.current; setDrawing((d) => ({ ...d, [i]: "upload" })); setSceneErr((e) => ({ ...e, [i]: "" }));
    const u = await compressToFile(file, "reel.jpg", 1920).then((f) => uploadImage(f, "product")).catch(() => null);
    if (gen !== planGen.current) return;
    setDrawing((d) => { const n = { ...d }; delete n[i]; return n; });
    if (u) { setScene(i, { image: u, source: "image", missed: false }); setGallery((g) => [u, ...g].slice(0, 16)); }
    else setSceneErr((e) => ({ ...e, [i]: hi ? "Photo नहीं जुड़ी। फिर try करें।" : "Could not add the photo." }));
  }
  const addScene = () => setPlan((cur) => (cur && cur.scenes.length < REEL_MAX_SCENES ? { ...cur, scenes: [...cur.scenes, { text: "", caption_text: "", search: "", image: "", source: "auto" }] } : cur));
  const removeScene = (i: number) => { setSceneErr({}); setPlayScene(-1); setPlan((cur) => (cur && cur.scenes.length > 1 ? { ...cur, scenes: cur.scenes.filter((_, k) => k !== i) } : cur)); };
  /** Photos chosen on the first step — several at once. */
  async function addImages(files: FileList | null) {
    const list = [...(files ?? [])].slice(0, 10); if (!list.length) return;
    setBusy("img"); setErr("");
    try {
      const got = await Promise.all(list.map((f) => compressToFile(f, "reel.jpg", 1920).then((x) => uploadImage(x, "product")).catch(() => null)));
      const ok = got.filter((u): u is string => !!u);
      setUploads((g) => [...new Set([...g, ...ok])].slice(0, 10));
      if (ok.length < list.length) setErr(hi ? `${list.length - ok.length} photo नहीं जुड़ी। फिर try करें।` : `${list.length - ok.length} photo(s) could not be added.`);
    } finally { setBusy(""); }
  }
  async function stopOrDelete(j: Job) {
    const stop = busyJob(j);
    if (!(await confirmSheet(stop ? { title: hi ? "ये reel रोक दें?" : "Stop this reel?", ok: hi ? "रोक दें" : "Stop", hi } : { title: hi ? "ये reel delete कर दें?" : "Delete this reel?", body: hi ? "यह वापस नहीं आएगी।" : "It cannot be brought back.", ok: hi ? "Delete करें" : "Delete", danger: true, hi }))) return;
    setActing(j.id + "x");
    try { const r = await fetch(`/api/media/jobs?id=${j.id}`, { method: "DELETE" }); if (!r.ok) { setRowMsg((m) => ({ ...m, [j.id]: { t: hi ? "नहीं हो पाया। फिर try करें।" : "Could not do that. Please try again.", ok: false } })); return; } if (stop) { refresh(); if (j.id === trackId) setStage("review"); } else setJobs((l) => l.filter((x) => x.id !== j.id)); }
    finally { setActing(""); }
  }
  async function share(j: Job) { setActing(j.id); const s = await shareFile(j.output_url!, j.input?.caption ?? "", `reel-${j.id.slice(0, 8)}.mp4`, "video/mp4"); setRowMsg((m) => ({ ...m, [j.id]: s === "failed" ? { t: hi ? "Share नहीं हुआ — Download करें।" : "Not shared — try Download.", ok: false } : { t: s === "shared" ? (hi ? "भेज दिया" : "Sent") : (hi ? "Phone में save हो गई" : "Saved to your phone"), ok: true } })); setActing(""); }
  async function download(j: Job) { setActing(j.id + "d"); const ok = await downloadPoster(j.output_url!, fileNameFrom(j.input?.product, "reel")); setRowMsg((m) => ({ ...m, [j.id]: ok ? { t: hi ? "Phone में save हो गई" : "Saved to your phone", ok: true } : { t: hi ? "Save नहीं हुई — फिर try करें" : "Could not save — try again", ok: false } })); setActing(""); }
  async function copyCaption(j: Job) { try { await navigator.clipboard.writeText(j.input?.caption ?? ""); setCopied(j.id); setTimeout(() => setCopied(""), 1500); } catch { /* ignore */ } }

  function hear(key: string, url: string) {
    if (!audio.current) { audio.current = new Audio(); audio.current.onended = () => setPlaying(""); }
    if (playing === key) { audio.current.pause(); setPlaying(""); return; }
    audio.current.src = url; audio.current.currentTime = 0;
    audio.current.play().then(() => setPlaying(key)).catch(() => setPlaying(""));
  }
  useEffect(() => () => { audio.current?.pause(); }, []);
  if (!ready) return <div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
  const inp = "w-full rounded-xl border border-border bg-surface px-3 py-3 text-[15px] outline-none focus:border-brand";
  const chip = (on: boolean) => `shrink-0 rounded-full border px-3.5 py-2 text-sm ${on ? "border-brand bg-brand-soft text-brand-ink font-semibold" : "border-border"}`;
  const small = (on: boolean) => `shrink-0 rounded-full border px-3 py-1.5 text-xs ${on ? "border-brand bg-brand-soft text-brand-ink font-semibold" : "border-border"}`;
  const label = "mb-2 flex items-center gap-2 text-sm font-semibold";
  const num = (n: number) => <span className="grid h-5 w-5 place-items-center rounded-full bg-brand text-[11px] font-bold text-white">{n}</span>;
  const langs = LANGS.filter((l) => moreLangs || MAIN_LANGS.includes(l.key) || l.key === lang);
  const k = KINDS.find((x) => x.k === kind)!;
  const langName = LANGS.find((l) => l.key === lang)?.label ?? lang;
  const when = (d: string) => new Date(d).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "numeric", minute: "2-digit" });
  // AI pictures: the ones to be drawn, and the ones already seen (a picture paid for in an earlier reel is free now).
  const isMade = (u: string) => /\/reel-pic-[\d-]+\./.test(u);
  const paidPics = new Set(jobs.filter((j) => j.status === "done").flatMap((j) => (j.input?.scenes ?? []).map((x) => x.image)));
  const nAi = plan ? plan.scenes.filter((x) => !x.image && x.source === "ai").length + new Set(plan.scenes.map((x) => x.image).filter((u) => u && isMade(u) && !paidPics.has(u))).size : 0;
  const nAuto = plan ? plan.scenes.filter((x) => !x.image && (x.source ?? "auto") === "auto").length : 0;
  const nTalk = PRESENTER_ON && presenter && plan ? plan.scenes.filter((x) => x.source === "presenter").length : 0;
  const len = plan ? lenOf(plan) : length;
  const drawingAny = Object.keys(drawing).length > 0 || Object.values(finding).some(Boolean);
  const ownParts = own ? splitScript(ownText) : [], ownBad = own && ownText.trim() ? scriptProblem(ownParts) : "";
  const cost = reelCredits(len) + nAi + (nTalk ? PRESENTER_CREDITS : 0); // the reel's own price (1 credit a second) + 1 per AI picture + the talking presenter
  const tracked = jobs.find((j) => j.id === trackId);
  const made = jobs.filter((j) => j.status === "done").length; // the number on the tab: only what was really made (owner, 25 Dec 2026)
  const flow = stage === "choose" ? 0 : stage === "review" ? 1 : tracked?.status === "done" ? 3 : 2;
  const FLOW = hi ? ["चुनो", "देखो", "बन रही", "तैयार"] : ["Choose", "Check", "Making", "Ready"];

  const errBox = err ? <p className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm font-semibold text-danger">{err}</p> : null;

  /** A made / making reel — step 3-4 (big) and the "मेरी reels" list. A plain function, not a component, so the
   *  playing video is not re-mounted on every poll. */
  const reelCard = (j: Job, big = false) => (
    <div key={j.id} className="space-y-3 rounded-2xl border border-border bg-surface shadow-[0_1px_0_rgba(255,255,255,0.7)_inset,0_14px_34px_-14px_rgba(24,40,110,0.35)] p-3">
      <div className="flex items-start justify-between gap-2"><div className="min-w-0"><b className="block truncate text-sm">{j.input?.product ?? "Reel"}</b><span className="text-[11px] text-muted">{when(j.created_at)}{j.input?.duration_sec ? ` · ${Math.round(j.input.duration_sec)} ${hi ? "सेकंड" : "s"}` : ""}</span></div><span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${j.status === "done" ? "bg-good/10 text-good" : j.status === "failed" ? "bg-danger/10 text-danger" : "bg-brand-soft text-brand-ink"}`}>{j.status === "done" ? (hi ? "✓ तैयार" : "✓ ready") : j.status === "failed" ? (hi ? "नहीं बनी" : "not made") : (hi ? "बन रही है" : "Making")}</span></div>
      {busyJob(j) && (<>
        {big ? <ReelMaking stage={j.status === "running" ? j.stage : "queued"} startedAt={j.created_at} scenes={j.input?.scenes ?? []} title={j.input?.product ?? "Reel"} hi={hi} /> : <>
        <div className="grid grid-cols-4 gap-1.5">{STEPS.map((st, n) => { const at = Math.max(0, STEPS.findIndex((x) => x.k === j.stage)); const on = j.status === "running" && n <= at; return <div key={st.k} className="space-y-1"><div className={`h-1.5 rounded-full ${on ? (n === at ? "animate-pulse bg-brand" : "bg-brand") : "bg-surface2"}`} /><p className={`text-center text-[10px] ${on ? "font-semibold text-brand-ink" : "text-muted"}`}>{hi ? st.hi : st.en}</p></div>; })}</div>
        {!!j.input?.scenes?.length && <p className="rounded-lg bg-surface2 p-2 text-xs text-muted">{j.input.scenes.map((s) => s.text).join(" ")}</p>}
        <p className="text-xs text-muted">{hi ? "लगभग 2 मिनट। Screen बंद कर सकते हैं — reel “मेरी reels” में आ जाएगी।" : "About 2 minutes. You can close this screen — the reel will be in “My reels”."}</p>
        </>}
        {j.locked ? <p className="rounded-lg bg-surface2 px-3 py-2 text-xs text-muted">{hi ? "अब यह बन रही है और रोकी नहीं जा सकती। थोड़ी देर में तैयार हो जाएगी।" : "It is being made now and cannot be stopped. It will be ready soon."}</p>
          : <button type="button" onClick={() => stopOrDelete(j)} disabled={acting === j.id + "x"} className="w-full rounded-lg border border-danger/60 px-3 py-2.5 text-sm font-semibold text-danger disabled:opacity-60">{hi ? "रोक दें" : "Stop"}</button>}
      </>)}
      {j.status === "failed" && <p className="text-sm text-danger">{failLine(j.error, hi)}</p>}
      {j.status === "done" && j.output_url && (<>
        <video src={j.output_url} controls controlsList="nodownload" playsInline preload={big ? "auto" : "metadata"} className={`mx-auto aspect-[9/16] rounded-xl bg-black ${big ? "max-h-[70dvh]" : "max-h-[55dvh]"}`} />
        <div className="flex gap-2">
          <button type="button" onClick={() => share(j)} disabled={acting === j.id} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#25D366] px-3 py-3 text-sm font-bold text-white"><Share2 className="h-4 w-4" /> WhatsApp / Share</button>
          <button type="button" onClick={() => download(j)} className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-3 text-sm font-semibold"><Download className="h-4 w-4" /> Download</button>
        </div>
        <VideoFeedback jobId={j.id} hi={hi} />
        {/* Made → post it (launch plan F3). Opens only on a tap; posts only on the second tap inside. */}
        <MadeVideoPost key={j.output_url} url={j.output_url} caption={j.input?.caption} hi={hi} />
        {/* Make → run (owner, 27 Oct 2026): this video straight into Ads Boost, already chosen. */}
        <Link href={`/poster/ads?job=${j.id}`} className="flex items-center justify-center gap-2 rounded-xl border border-ai/30 bg-ai-soft/40 px-3 py-2.5 text-sm font-semibold text-ai">🚀 {hi ? "Boost करें — Facebook / Instagram पर ज़्यादा लोगों तक" : "Boost — show it to more people on Facebook / Instagram"}</Link>
        {j.input?.caption && <div className="rounded-lg bg-surface2 p-2">
          <div className="mb-1 flex items-center justify-between"><span className="text-[11px] font-semibold text-muted">{hi ? "Post के साथ लिखने के लिए" : "Caption for your post"}</span><button type="button" onClick={() => copyCaption(j)} className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-ink">{copied === j.id ? <><Check className="h-3 w-3" /> {hi ? "Copy हो गया" : "Copied"}</> : <><Copy className="h-3 w-3" /> Copy</>}</button></div>
          <p className="line-clamp-3 whitespace-pre-wrap text-xs text-muted">{j.input.caption}</p>
        </div>}
      </>)}
      {rowMsg[j.id] && <p className={`text-xs font-semibold ${rowMsg[j.id].ok ? "text-good" : "text-danger"}`}>{rowMsg[j.id].t}</p>}
      {!busyJob(j) && !big && <div className="flex items-center justify-between">
        {!!j.input?.scenes?.length ? <button type="button" onClick={() => openEdit(j)} className="inline-flex items-center gap-1 text-xs font-semibold text-brand-ink"><Pencil className="h-3.5 w-3.5" /> {hi ? "Edit — बदलकर फिर बनाओ" : "Edit — change & make again"}</button> : <span />}
        <button type="button" onClick={() => stopOrDelete(j)} disabled={acting === j.id + "x"} className="inline-flex items-center gap-1 text-xs text-muted disabled:opacity-60"><Trash2 className="h-3.5 w-3.5" /> Delete</button>
      </div>}
    </div>
  );

  return (
    <div className="space-y-4">
      <div ref={topRef} className="scroll-mt-20" />
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => (tab === "make" && stage === "review" ? backToChoose() : goBack(router, "/poster/videos"))} aria-label={hi ? "पीछे" : "Back"} className="text-muted"><ChevronLeft className="h-5 w-5" /></button>
        <h1 className="flex flex-1 items-center gap-1.5 text-lg font-bold"><Clapperboard className="h-5 w-5 text-brand" /> Reel</h1>
        {credits !== null && <span className="rounded-full bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand-ink">{credits} credits</span>}
      </div>
      {tab === "make" && <VideoAbout kind="reel" hi={hi} />}

      {/* Two tabs: make one / the ones made. */}
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-surface2 p-1 text-sm font-semibold shadow-[inset_0_1px_3px_rgba(24,40,110,0.12)]">
        <button type="button" onClick={() => setTab("make")} className={`rounded-lg py-2 ${tab === "make" ? "bg-surface shadow-sm" : "text-muted"}`}>{hi ? "नई reel" : "New reel"}</button>
        <button type="button" onClick={() => setTab("mine")} className={`rounded-lg py-2 ${tab === "mine" ? "bg-surface shadow-sm" : "text-muted"}`}>{hi ? "मेरी reels" : "My reels"}{made ? ` (${made})` : ""}{making && <span className="ml-1 inline-block h-2 w-2 animate-pulse rounded-full bg-brand align-middle" />}</button>
      </div>

      {/* The finished videos of every kind have ONE list (final review C4): this tab keeps the reels being made or changed. */}
      {tab === "mine" && <Link href="/poster/videos/mine" className="block text-center text-sm font-semibold text-brand-ink">{hi ? "मेरी सारी videos, एक जगह →" : "All my videos, in one place →"}</Link>}
      {tab === "mine" && (jobs.length ? <div className="space-y-3">{jobs.map((j) => reelCard(j))}</div>
        : <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted">{hi ? "अभी कोई reel नहीं।" : "No reels yet."} <button type="button" onClick={() => setTab("make")} className="font-semibold text-brand-ink">{hi ? "पहली बनाएँ →" : "Make the first →"}</button></div>)}

      {tab === "make" && (<>
        {/* Where the owner is: चुनो → देखो → बन रही → तैयार */}
        <ol className="grid grid-cols-4 gap-1">{FLOW.map((l, i) => <li key={l} className="space-y-1"><div className={`h-1 rounded-full ${i <= flow ? "bg-brand" : "bg-surface2"}`} /><p className={`text-center text-[11px] ${i === flow ? "font-bold text-brand-ink" : i < flow ? "text-brand-ink" : "text-muted"}`}>{i < flow ? "✓ " : ""}{l}</p></li>)}</ol>

        {stage === "choose" && (
          <div className="space-y-5 rounded-2xl border border-border bg-surface shadow-[0_1px_0_rgba(255,255,255,0.7)_inset,0_14px_34px_-14px_rgba(24,40,110,0.35)] p-4">
            <p className="text-sm text-muted">{hi ? "चुनिए, बाक़ी हम करेंगे — शब्द, video, आवाज़, music। बनाने से पहले शब्द आप देख लेंगे।" : "You choose, we do the rest — words, video, voice, music. You see the words before it is made."}</p>
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={hi ? "शब्द कौन लिखे" : "Who writes the words"}>{([["own", "✍️", hi ? "मैं लिखूँगा" : "I will write", hi ? "AI उसे सुधार देगा" : "AI makes it sound good"], ["ai", "✨", hi ? "AI लिख दे" : "AI writes", hi ? "आप बाद में बदल सकते हैं" : "You can change it after"]] as const).map(([m, e, t, d]) => <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => { setMode(m); setErr(""); }} className={`rounded-xl border-2 p-3 text-left ${mode === m ? "border-brand bg-brand-soft" : "border-border"}`}><span className="text-xl">{e}</span><span className="mt-1 block text-sm font-semibold">{t}</span><span className="block text-[11px] text-muted">{d}</span></button>)}</div>
            {own && <div>
              <p className={label}>{num(1)} {hi ? "Reel में क्या बोलना है?" : "What should the reel say?"}</p>
              <textarea rows={6} value={ownText} onChange={(e) => { setOwnText(e.target.value); setErr(""); }} maxLength={1500} placeholder={hi ? "यहाँ लिखें या copy करके डालें। जैसे: क्या आपके घर का पानी सच में साफ़ है? …" : "Write or paste it here."} className={`${inp} resize-y leading-relaxed`} />
              <p className={`mt-1 text-xs text-muted`}>{ownBad ? (hi ? `${countWords(ownText)} शब्द — AI इसे 30 सेकंड में समेट देगा` : `${countWords(ownText)} words — AI will bring it down to 30 seconds`) : ownParts.length ? (hi ? `${countWords(ownText)} शब्द · लगभग ${lengthFor(ownParts)} सेकंड · ${ownParts.length} pictures` : `${countWords(ownText)} words · about ${lengthFor(ownParts)} seconds · ${ownParts.length} pictures`) : (hi ? "15–20 सेकंड के लिए 25–40 शब्द सही हैं।" : "25–40 words make 15–20 seconds.")}</p>
            </div>}
            {!own && planDays.length > 0 && (
              <div className="space-y-1.5" id="reel-from-plan">
                <p className="text-sm font-semibold">{hi ? "आपके month plan से — एक tap में" : "From your month plan — one tap"}</p>
                <div className="grid gap-1.5">{planDays.map((d) => {
                  const on = fromDay === d.date;
                  const when = new Date(d.date + "T00:00:00").toLocaleDateString(hi ? "hi-IN" : "en-IN", { weekday: "short", day: "numeric", month: "short" });
                  return <button key={d.date} type="button" onClick={() => applyDay(d)} className={`flex items-center gap-2.5 rounded-xl border-2 px-3 py-2 text-left ${on ? "border-brand bg-brand-soft" : "border-border"}`}>
                    <span className="w-20 shrink-0 text-[11px] font-semibold text-muted">{when}</span>
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold">{d.hook}</span>
                    {on ? <Check className="h-4 w-4 shrink-0 text-brand" /> : <ArrowRight className="h-4 w-4 shrink-0 text-faint" />}
                  </button>;
                })}</div>
                <p className="text-[11px] text-muted">{hi ? "या नीचे से खुद चुनें।" : "Or choose yourself below."}</p>
              </div>
            )}
            {!own && <div>
              <p className={label}>{num(1)} {hi ? "किस बारे में?" : "What is it about?"}</p>
              <div className="grid grid-cols-2 gap-2 min-[400px]:grid-cols-3">{KINDS.map((x) => <button key={x.k} type="button" onClick={() => { setKind(x.k); setFromDay(""); }} className={`relative rounded-xl border-2 p-2.5 text-left transition ${kind === x.k ? "border-brand bg-brand-soft" : "border-border"}`}>{kind === x.k && <Check className="absolute right-2 top-2 h-4 w-4 text-brand" />}<span className="block text-xl">{x.e}</span><span className="mt-1 block text-sm font-semibold leading-tight">{hi ? x.hi : x.en}</span><span className="block text-[11px] text-muted">{hi ? x.dhi : x.den}</span></button>)}</div>
            </div>}
            <div className="space-y-2">
              <p className={label}>{num(2)} {products.length > 0 ? (hi ? "किसके बारे में?" : "Which product?") : (hi ? "कुछ ख़ास?" : "Anything to add?")}</p>
              {products.length > 0 && <select value={productId} onChange={(e) => { setProductId(e.target.value); const b = products.find((x) => x.id === e.target.value)?.brand?.trim(); if (b) setBrandName(b); }} className={inp}><option value="">{hi ? "मेरा पूरा business" : "My business in general"}</option>{products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}
              {!business && !productId && <input className={inp} placeholder={hi ? "Business का नाम" : "Business name"} value={business} onChange={(e) => { setBusiness(e.target.value); setBrandName(e.target.value); setErr(""); }} />}
              {!own && <input className={inp} value={note} onChange={(e) => setNote(e.target.value)} placeholder={kind === "offer" ? (hi ? "Offer लिखें — जैसे: 20% छूट" : "Your offer — e.g. 20% off") : (hi ? "कुछ ख़ास कहना है? (ज़रूरी नहीं)" : "Anything to add? (optional)")} />}
            </div>
            <div className="space-y-2">
              <p className={label}>{num(3)} {hi ? "Photos (एक साथ कई चुन सकते हैं)" : "Photos (choose several at once)"}</p>
              <div className="flex gap-2 overflow-x-auto pb-1">
                <label className="grid h-20 w-20 shrink-0 cursor-pointer place-items-center rounded-xl border-2 border-dashed border-border bg-surface2 text-center text-[11px] font-semibold text-muted">{busy === "img" ? <LoaderCircle className="h-5 w-5 animate-spin" /> : <span><ImagePlus className="mx-auto mb-1 h-5 w-5" />{hi ? "Photo जोड़ें" : "Add photos"}</span>}<input type="file" accept="image/*" multiple disabled={busy !== ""} className="hidden" onChange={(e) => { const f = e.target.files; addImages(f).finally(() => { e.target.value = ""; }); }} /></label>
                {uploads.map((u, i) => <span key={u} className="relative h-20 w-20 shrink-0">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={u} alt="" className="h-full w-full rounded-xl border border-border object-cover" /><span className="absolute bottom-1 left-1 rounded bg-black/60 px-1.5 text-[10px] font-bold text-white">{i + 1}</span><button type="button" onClick={() => setUploads((g) => g.filter((x) => x !== u))} aria-label={hi ? "यह photo हटाएँ" : "Remove this photo"} className="absolute right-0 top-0 grid h-8 w-8 place-items-center"><span className="grid h-5 w-5 place-items-center rounded-full bg-black/65 text-xs text-white">×</span></button></span>)}
              </div>
              <p className="text-xs font-semibold text-muted">{hi ? "जिस scene की photo न हो, उसमें:" : "For a scene with no photo:"}</p>
              <div className="flex flex-wrap gap-1.5"><button type="button" onClick={() => setFill("ai")} className={chip(fill === "ai")}>✨ {hi ? "AI picture बनाए · 1 credit" : "AI makes one · 1 credit"}</button><button type="button" onClick={() => setFill("clip")} className={chip(fill === "clip")}>🎞 {hi ? "तैयार clip · free" : "Stock clip · free"}</button></div>
            </div>
            <div>
              <p className={label}>{num(4)} {hi ? "भाषा" : "Language"}</p>
              <div className="flex flex-wrap gap-1.5">{langs.map((l) => <button key={l.key} type="button" onClick={() => setLang(l.key)} className={chip(lang === l.key)}>{l.label}</button>)}{!moreLangs && <button type="button" onClick={() => setMoreLangs(true)} className="rounded-full border border-dashed border-border px-3.5 py-2 text-sm text-muted">{hi ? "और भाषाएँ…" : "more…"}</button>}</div>
            </div>
            <div>
              <p className={label}>{num(5)} {hi ? "Reel पर आपकी पहचान" : "Your name on the reel"}</p>
              <BrandPick hi={hi} firm={firm} brands={[...(product?.brand ? [product.brand] : []), ...products.map((x) => (x.brand ?? "").trim()).filter(Boolean)]} phone={phone} onChange={onBrand} />
            </div>
            {errBox}{needCredits !== null && <AddCredits need={needCredits} have={credits ?? 0} onDone={() => { setNeedCredits(null); setErr(""); refresh(); }} />}
            {/* A reel already on its way: one tap opens its live screen (step 3), not a list. */}
            {(() => { const b = jobs.find(busyJob); if (!b) return null; const st = STEPS.find((x) => x.k === b.stage); return <button type="button" onClick={() => { setTrackId(b.id); setStage("track"); toTop(); }} className="flex w-full items-center gap-2 rounded-xl bg-brand-soft px-3 py-2.5 text-left text-sm font-semibold text-brand-ink"><LoaderCircle className="h-4 w-4 shrink-0 animate-spin" /><span className="flex-1">{hi ? `एक reel बन रही है${st && b.status === "running" ? ` · ${st.hi}` : ""}` : `A reel is being made${st && b.status === "running" ? ` · ${st.en}` : ""}`}</span><span>{hi ? "देखें →" : "See →"}</span></button>; })()}
            <button type="button" onClick={() => writeWords()} disabled={busy !== ""} className="grad-brand inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-4 text-lg font-bold text-white shadow-sm disabled:opacity-50">{busy === "plan" ? <><LoaderCircle className="h-5 w-5 animate-spin" /> {own ? (hi ? "Scene बना रहे हैं…" : "Making the scenes…") : (hi ? "शब्द लिख रहे हैं…" : "Writing the words…")}</> : <>{hi ? "आगे — scene देखो" : "Next — see the scenes"} <ArrowRight className="h-5 w-5" /></>}</button>
          </div>
        )}

        {stage === "review" && plan && (
          <div className="space-y-4">
            {/* What was chosen — shown, never asked again. */}
            <div className="flex items-center gap-2 rounded-xl border border-border bg-surface p-3 text-sm">
              <span className="text-xl">{editing ? "✏️" : own ? "✍️" : k.e}</span>
              <span className="min-w-0 flex-1"><b className="block truncate">{editing ? (hi ? "बदलकर फिर बनाओ" : "Change & make again") : own ? (hi ? "आपके शब्द" : "Your words") : hi ? k.hi : k.en}{(product?.name || (editing ? plan.title : "")) ? ` · ${product?.name || plan.title}` : ""}</b><span className="text-xs text-muted">{langName} · {hi ? "लगभग" : "about"} {len} {hi ? "सेकंड" : "sec"}</span></span>
              <button type="button" onClick={backToChoose} className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-xs font-semibold"><Pencil className="h-3 w-3" /> {hi ? "बदलें" : "Change"}</button>
            </div>

            {/* The talking presenter (owner, 12 Dec 2026 — "HeyGen jaisa"): a person says the opening line to camera, lip-synced;
                the product scenes keep only the voice. */}
            {PRESENTER_ON && <div className="space-y-3 rounded-2xl border border-border bg-surface shadow-[0_1px_0_rgba(255,255,255,0.7)_inset,0_14px_34px_-14px_rgba(24,40,110,0.35)] p-4">
              <div className="flex items-center gap-3">
                <div className="h-14 w-14 shrink-0 overflow-hidden rounded-full bg-surface2">{presenter ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={presenter.thumb} alt="" className="h-full w-full object-cover" /> : <span className="grid h-full place-items-center text-2xl">🧑</span>}</div>
                <div className="min-w-0 flex-1"><p className="text-sm font-bold">{presenter ? (hi ? `${presenter.name} बोलेंगे` : `${presenter.name} will talk`) : (hi ? "कोई सामने बोले? (Presenter)" : "Someone talking to camera? (Presenter)")}</p><p className="text-[11px] text-muted">{presenter ? (hi ? `🧑 वाले scene में चेहरा बोलेगा, बाकी में आपका product · +${PRESENTER_CREDITS} credits` : `The face talks in the 🧑 scenes, your product shows in the rest · +${PRESENTER_CREDITS} credits`) : (hi ? `होंठ आवाज़ के साथ चलेंगे · +${PRESENTER_CREDITS} credits` : `Lips move with the voice · +${PRESENTER_CREDITS} credits`)}</p></div>
                {presenter ? <div className="flex shrink-0 flex-col gap-1"><button type="button" onClick={() => setPickFace((x) => !x)} className="rounded-full border border-border px-3 py-1 text-xs font-semibold">{hi ? "बदलें" : "Change"}</button><button type="button" onClick={() => choosePresenter(null)} className="text-[11px] text-muted">{hi ? "हटाएँ" : "Remove"}</button></div>
                  : <button type="button" onClick={() => setPickFace((x) => !x)} className="shrink-0 rounded-full border-2 border-brand px-3 py-1.5 text-xs font-bold text-brand-ink">{hi ? "चेहरा चुनें" : "Pick a face"}</button>}
              </div>
              {pickFace && <div className="space-y-2">
                <div className="grid grid-cols-4 gap-2 min-[420px]:grid-cols-6">
                  <label className="flex cursor-pointer flex-col items-center gap-1 text-center"><span className="grid aspect-square w-full place-items-center rounded-xl border-2 border-dashed border-border bg-surface2">{busy === "img" ? <LoaderCircle className="h-5 w-5 animate-spin text-muted" /> : <ImagePlus className="h-5 w-5 text-muted" />}</span><span className="text-[10px] font-semibold leading-tight">{hi ? "अपनी photo" : "Your photo"}</span><input type="file" accept="image/*" className="hidden" onChange={(e) => ownFace(e.target.files?.[0] ?? null)} /></label>
                  {actors.map((a) => <button key={a.key} type="button" onClick={() => { choosePresenter({ photo: a.url, thumb: a.thumb, name: a.name }, a.voice); hear(`v-${a.voice}`, `/voices/${a.voice}.mp3`); }} className="flex flex-col items-center gap-1 text-center"><span className={`block aspect-square w-full overflow-hidden rounded-xl border-2 ${presenter?.photo === a.url ? "border-brand" : "border-transparent"}`}>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={a.thumb} alt="" className="h-full w-full object-cover" /></span><span className="text-[10px] font-semibold leading-tight">{a.name}</span></button>)}
                </div>
                <p className="text-[11px] text-muted">{hi ? "चेहरा चुनते ही उसकी आवाज़ सुनाई देगी और वही reel में लगेगी। अपनी photo: सामने देखती, साफ़ रोशनी, अकेले आप।" : "Picking a face plays its voice, which the reel then uses. Your own photo: facing the camera, good light, only you."}</p>
              </div>}
            </div>}

            <div className="space-y-3 rounded-2xl border border-border bg-surface shadow-[0_1px_0_rgba(255,255,255,0.7)_inset,0_14px_34px_-14px_rgba(24,40,110,0.35)] p-4">
              <div className="flex items-center justify-between gap-2"><p className="text-sm font-bold">{hi ? "Reel में यह बोला जाएगा" : "The reel will say"}</p>{!own && <button type="button" onClick={() => writeWords()} disabled={busy !== "" || drawingAny} className="inline-flex items-center gap-1 text-xs font-semibold text-brand-ink disabled:opacity-50"><RotateCw className={`h-3.5 w-3.5 ${busy === "plan" ? "animate-spin" : ""}`} /> {hi ? "नए शब्द" : "New words"}</button>}</div>
              <p className="-mt-2 text-[11px] text-muted">{hi ? "शब्द पर tap करके बदलें। Picture पसंद न आए तो “बदलें”। आवाज़ इन्हीं शब्दों से बनेगी; अभी कोई credit नहीं कटा।" : "Tap the words to change them. “Change” gives a scene another picture. The voice will say exactly this; nothing is charged yet."}</p>
              {own && plan.original !== undefined && <div className="flex items-center gap-2 rounded-xl bg-brand-soft px-3 py-2 text-xs text-brand-ink"><span className="min-w-0 flex-1 font-semibold">{plan.polished ? (hi ? "✨ AI ने आपके शब्द सुधार दिए" : "✨ AI polished your words") : (hi ? "ये आपके ही शब्द हैं" : "These are your own words")}</span>
                <button type="button" disabled={busy !== "" || drawingAny} onClick={() => { const t = plan.original!; if (plan.polished) writeWords(length, t); else { setOwnText(t); writeWords(length, undefined, t); } }} className="min-h-9 shrink-0 rounded-full border border-brand bg-surface px-3 font-bold disabled:opacity-50">{busy === "plan" ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : plan.polished ? (hi ? "मेरे ही शब्द रखो" : "Keep my words") : (hi ? "AI से सुधारो" : "Polish with AI")}</button></div>}
              <div className={`space-y-2 ${busy === "plan" ? "pointer-events-none opacity-40" : ""}`}>
                {plan.scenes.map((s, i) => <ReelScene key={i} n={i + 1} s={s} hi={hi} gallery={gallery} productPhotos={productPhotos} busy={drawing[i] ?? (finding[i] ? "clip" : "")} err={sceneErr[i]} playing={playScene === i} canRemove={plan.scenes.length > 1 && !drawingAny}
                  onText={(t) => setScene(i, { text: t })} onPlay={(on) => setPlayScene(on ? i : -1)} onUpload={(f) => uploadFor(i, f)} onPick={(u) => setScene(i, { image: u, source: "image", missed: false })} onDraw={(w, p) => { draw(i, w, p); }} onClip={() => { setScene(i, { image: "", source: "auto" }); another(i); }} onRemove={() => removeScene(i)} onFocus={(x) => setScene(i, { focus: x })} />)}
                {plan.scenes.length < REEL_MAX_SCENES && <button type="button" onClick={addScene} disabled={drawingAny} className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-border text-sm font-semibold text-brand-ink disabled:opacity-50"><Plus className="h-4 w-4" /> {hi ? "Scene जोड़ें" : "Add a scene"}</button>}
                <div className="rounded-xl border border-dashed border-border p-2.5 focus-within:border-brand"><span className="text-[11px] font-bold text-muted">{hi ? "आख़िरी page — logo के साथ बोली जाने वाली line (खाली छोड़ सकते हैं)" : "Last page — a line said with your logo (can be empty)"}</span><input value={plan.cta} onChange={(e) => setPlan({ ...plan, cta: e.target.value })} className="w-full border-b border-border bg-transparent pb-1.5 text-[15px] outline-none" /><ReelEndCard hi={hi} end={end} /></div>
              </div>
            </div>

            {/* The voice is the reel's face: shown, not hidden under "more" (owner, 25 Dec 2026 — ElevenLabs). */}
            <div className="rounded-2xl border border-border bg-surface shadow-[0_1px_0_rgba(255,255,255,0.7)_inset,0_14px_34px_-14px_rgba(24,40,110,0.35)] p-4">
              <p className="mb-2 text-sm font-bold">{hi ? "आवाज़ — tap करके सुनें" : "Voice — tap to hear"}</p>
              <div className="flex flex-wrap gap-1.5">{[...EL_VOICES.map((v): [string, string, string] => [v.key, v.hi, v.en]), ...VOICES.filter(([v]) => allVoices || v === voiceStyle)].map(([v, h, e]) => <button key={v} type="button" aria-pressed={voiceStyle === v} onClick={() => { setVoiceStyle(v); hear(`v-${v}`, `/voices/${v}.mp3`); }} className={`${chip(voiceStyle === v)} inline-flex items-center gap-1.5`}>{playing === `v-${v}` ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}{hi ? h : e}</button>)}{!allVoices && <button type="button" onClick={() => setAllVoices(true)} className="shrink-0 rounded-full border border-dashed border-border px-3.5 py-2 text-sm text-muted">{hi ? "और आवाज़ें…" : "more…"}</button>}</div>
            </div>

            {/* Everything else, closed until wanted. */}
            <div className="rounded-2xl border border-border bg-surface shadow-[0_1px_0_rgba(255,255,255,0.7)_inset,0_14px_34px_-14px_rgba(24,40,110,0.35)]">
              <button type="button" onClick={() => setMore((x) => !x)} className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-semibold"><span>{hi ? "और बदलें" : "More options"} <span className="font-normal text-muted">— {own ? (hi ? "music, चलते शब्द" : "music, subtitles") : (hi ? "लंबाई, music, चलते शब्द" : "length, music, subtitles")}</span></span><ChevronDown className={`h-4 w-4 shrink-0 transition ${more ? "rotate-180" : ""}`} /></button>
              {more && <div className="space-y-4 border-t border-border p-4">
                {!own && !editing && <div><p className="mb-1.5 text-xs font-semibold text-muted">{hi ? "लंबाई" : "Length"} <span className="font-normal">{hi ? "(बदलने पर शब्द फिर लिखे जाएँगे)" : "(rewrites the words)"}</span></p><div className="flex gap-1.5">{[10, 15, 20, 30].map((n) => <button key={n} type="button" onClick={() => relength(n)} disabled={drawingAny} className={small(length === n)}>{n} {hi ? "सेकंड" : "s"} · {reelCredits(n)}</button>)}</div></div>}
                <div>
                  <p className="mb-1.5 text-xs font-semibold text-muted">{hi ? "Music — tap करके सुनें" : "Music — tap to hear"}</p>
                  <div className="flex flex-wrap gap-1.5">{[...MUSIC, ...(jingleUrl ? ["jingle"] : [])].map((m) => <button key={m || "none"} type="button" onClick={() => { setMusic(m); if (m === "jingle") hear("m-jingle", jingleUrl); else if (m) hear(`m-${m}`, `/api/media/music/${m}`); else { audio.current?.pause(); setPlaying(""); } }} className={`${small(music === m)} inline-flex items-center gap-1.5`}>{m ? (playing === `m-${m}` ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />) : null}{(MUSIC_NAMES[m] ?? [m, m])[hi ? 0 : 1]}</button>)}</div>
                </div>
                <label className="flex items-center justify-between gap-3 rounded-xl border border-border p-3">
                  <span className="min-w-0"><span className="block text-sm font-semibold">{hi ? "चलते शब्द (subtitles)" : "Moving words (subtitles)"}</span><span className="block text-[11px] text-muted">{hi ? "जो बोला जा रहा है, वह नीचे लिखा आता है" : "What is said appears at the bottom"}</span></span>
                  <button type="button" role="switch" aria-checked={subs} onClick={() => setSubs((x) => !x)} className={`relative h-6 w-11 shrink-0 rounded-full transition ${subs ? "bg-brand" : "bg-border-strong"}`}><span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${subs ? "left-[22px]" : "left-0.5"}`} /></button>
                </label>
              </div>}
            </div>

            {errBox}
            {needCredits !== null && <AddCredits need={needCredits} have={credits ?? 0} onDone={() => { setNeedCredits(null); setErr(""); refresh(); }} />}
            {needCredits === null && <CreditsShort cost={cost} have={credits} hi={hi} onAdd={() => setNeedCredits(cost)} />}
            <button type="button" onClick={make} disabled={busy !== "" || making || drawingAny} className="grad-brand inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-4 text-lg font-bold text-white shadow-sm disabled:opacity-50">{busy === "create" ? <LoaderCircle className="h-5 w-5 animate-spin" /> : <Clapperboard className="h-5 w-5" />} {busy === "create" ? (hi ? "शुरू कर रहे हैं…" : "Starting…") : drawingAny ? (hi ? "Pictures तैयार हो रही हैं…" : "Pictures are getting ready…") : making ? (hi ? "एक reel पहले से बन रही है" : "A reel is already being made") : `${hi ? "Reel बनाओ" : "Make my reel"} · ${cost}${nAuto ? `–${cost + nAuto}` : ""} credits`}</button>
            <p className="-mt-2 text-center text-[11px] text-muted">{hi ? `लगभग ${len} सेकंड की reel = ${reelCredits(len)} credits${nTalk ? ` + presenter ${PRESENTER_CREDITS}` : ""}${nAi ? ` + ${nAi} AI picture` : ""}${nAuto ? " · clip न मिले तो AI picture 1 credit, न लगे तो वापस" : ""}` : `A reel of about ${len} seconds = ${reelCredits(len)} credits${nTalk ? ` + presenter ${PRESENTER_CREDITS}` : ""}${nAi ? ` + ${nAi} AI picture${nAi > 1 ? "s" : ""}` : ""}${nAuto ? " · an AI picture (1 credit) only if no clip fits, else returned" : ""}`}</p>
          </div>
        )}

        {stage === "track" && (<>
          {tracked ? reelCard(tracked, true) : <div className="grid place-items-center py-16"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>}
          {tracked && !busyJob(tracked) && !!tracked.input?.scenes?.length && <button type="button" onClick={() => openEdit(tracked)} className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-border px-4 py-3 text-base font-semibold"><Pencil className="h-5 w-5" /> {hi ? "Edit करें — शब्द, आवाज़, music बदलकर फिर बनाओ" : "Edit — change words, voice, music and make again"}</button>}
          {tracked && !busyJob(tracked) && <button type="button" onClick={again} className="inline-flex w-full items-center justify-center gap-2 rounded-xl border-2 border-brand px-4 py-3 text-base font-bold text-brand-ink"><Plus className="h-5 w-5" /> {hi ? "एक और reel बनाओ" : "Make another reel"}</button>}
          {tracked?.status === "failed" && plan && <button type="button" onClick={() => setStage("review")} className="w-full text-sm font-semibold text-brand-ink">{hi ? "उन्हीं शब्दों से फिर कोशिश करें →" : "Try again with the same words →"}</button>}
        </>)}
      </>)}
    </div>
  );
}
