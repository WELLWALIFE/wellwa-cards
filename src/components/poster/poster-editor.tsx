"use client";
// The poster editor, step by step (owner, 11 Dec 2026): "Edit" walks through Words → Photo → Design → (AI design) a note
// → a summary, and the poster is made ONCE with every change together — not one test picture per change. The day's
// poster is free and final; each new AI picture after it costs 1 credit (one free remake a day when the AI got something
// wrong); Colourful / Gold are drawn by code and cost nothing. The new picture is shown beside the old one and replaces it
// only on "Keep this". Name, phone and language stay folded at the foot ("every poster"): changing them redraws only our
// contact strip on the same AI picture, free. No colour step: the AI picture takes its colours from the scene.
import { useEffect, useRef, useState } from "react";
import { X, LoaderCircle, Camera, RotateCcw, Check, Sparkles, ChevronLeft, ChevronRight, Coins } from "lucide-react";
import { api, LANGS, uploadImage, type Profile, type Layout } from "@/lib/poster-client";
import { STYLE_LIST, lookOfStyle } from "@/lib/poster-categories";
import { useT } from "@/lib/poster-i18n";
import { AddCredits } from "@/components/poster/add-credits";

export type DayOverrides = { title?: string; sub?: string; custom?: string; accent?: string; photo?: string };
export type PosterWords = { h0: string; h1: string; h2: string; kind: string; photo?: "product" | "own" | "stock" | "card" | "ai" | "" };

const inputCls = "w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-[15px] outline-none focus:border-brand";
function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return <label className="block"><span className="mb-1 block text-xs font-semibold text-muted">{label}</span>{children}{hint && <span className="mt-1 block text-[11px] text-faint">{hint}</span>}</label>;
}
const SWATCHES = ["#0e9e90", "#2563eb", "#7c3aed", "#db2777", "#dc2626", "#f97316", "#ca8a04", "#16a34a", "#0f172a"];
type Step = "words" | "photo" | "design" | "note" | "review";
/** Ideas under the note box — a tap fills it. */
const NOTE_IDEAS = { hi: ["पीछे नया showroom दिखाओ", "परिवार के साथ दिखाओ", "रात की रोशनी वाला सीन", "दीये और फूल जोड़ दो"], en: ["Show a new showroom behind", "Show it with a family", "An evening scene with lights", "Add diyas and flowers"] };

export function PosterEditor({ profile, onClose, onSaved, onKept, date, dayOverrides, words, src, design }: {
  profile: Profile; onClose: () => void; onSaved: (design?: string) => void; onKept?: () => void; date?: string;
  dayOverrides?: DayOverrides | null; words?: PosterWords | null; src?: string; design?: string;
}) {
  const { lang } = useT(); const en = lang === "en";
  const canDay = !!date && /^\d{4}-\d{2}-\d{2}$/.test(date);
  const ov = dayOverrides ?? {};
  // filled with the day's own words, else what the poster shows now
  const w0 = { title: ov.title || words?.h1 || "", sub: ov.sub || words?.h2 || "", custom: ov.custom ?? "", photo: ov.photo ?? "" };
  const [title, setTitle] = useState(w0.title);
  const [sub, setSub] = useState(w0.sub);
  const [custom, setCustom] = useState(w0.custom);
  const [photo, setPhoto] = useState(w0.photo);
  const curDesign = design === "signature-classic" || design === "signature" ? design : "signature-ai";
  const [look, setLook] = useState(curDesign);
  const [note, setNote] = useState("");
  const [step, setStep] = useState<Step>("words");
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  // the "every poster" settings, folded below
  const [l, setL] = useState<Layout>({ ...(profile.layout ?? {}) });
  const [name, setName] = useState(profile.name);
  const [tagline, setTagline] = useState(profile.tagline ?? "");
  const [phone, setPhone] = useState(profile.phone ?? "");
  const [plang, setPlang] = useState(profile.lang);
  const [busy, setBusy] = useState<"" | "make" | "keep" | "all">("");
  const [err, setErr] = useState("");
  const [errFor, setErrFor] = useState<"day" | "all">("day");
  const [cand, setCand] = useState("");
  const [account, setAccount] = useState<{ credits: number; freeFix: boolean; price: number } | null>(null);
  const [needCredits, setNeedCredits] = useState(false);
  const failed = en ? "Could not save. Please try again." : "Save नहीं हुआ। फिर से कोशिश करें।";

  const refreshAccount = () => api<{ credits?: number; freeFix?: boolean; price?: number }>(`/api/poster/remake?profile=${profile.id}&date=${date}`)
    .then((r) => { if (r.ok) setAccount({ credits: r.data.credits ?? 0, freeFix: !!r.data.freeFix, price: r.data.price ?? 1 }); }).catch(() => undefined);
  useEffect(() => { if (canDay) refreshAccount(); }, [canDay]); // eslint-disable-line react-hooks/exhaustive-deps

  const isAi = look === "signature-ai";
  const steps: Step[] = isAi ? ["words", "photo", "design", "note", "review"] : ["words", "photo", "design", "review"];
  const at = Math.max(0, steps.indexOf(step));
  const go = (d: 1 | -1) => setStep(steps[Math.min(steps.length - 1, Math.max(0, at + d))]);
  const changes = [
    title.trim() !== w0.title.trim() && (en ? `Heading: “${title.trim() || "automatic"}”` : `हेडिंग: “${title.trim() || "अपने-आप"}”`),
    sub.trim() !== w0.sub.trim() && (en ? `Line: “${sub.trim() || "automatic"}”` : `छोटी लाइन: “${sub.trim() || "अपने-आप"}”`),
    custom.trim() !== w0.custom.trim() && (en ? `Offer: “${custom.trim() || "none"}”` : `ऑफ़र: “${custom.trim() || "नहीं"}”`),
    photo !== w0.photo && (photo ? (en ? "Your own photo" : "आपकी अपनी फ़ोटो") : (en ? "Photo: automatic" : "फ़ोटो: अपने-आप")),
    look !== curDesign && `${en ? "Design" : "डिज़ाइन"}: ${STYLE_LIST.find((s) => s.key === look)?.[en ? "en" : "hi"] ?? look}`,
    isAi && note.trim() && (en ? `Note for the AI: “${note.trim()}”` : `AI के लिए: “${note.trim()}”`),
  ].filter(Boolean) as string[];

  /** A line left as the poster already had it is not pinned (tomorrow's AI words stay fresh); a changed one is. */
  const pin = (value: string, own: string | undefined, auto: string | undefined) => { const v = value.trim(); return v && (own || v !== (auto ?? "").trim()) ? v : ""; };
  const dayOv = () => ({ title: pin(title, ov.title, words?.h1), sub: pin(sub, ov.sub, words?.h2), custom: custom.trim(), photo });

  async function make(fix = false) {
    setBusy("make"); setErr(""); setErrFor("day"); setNeedCredits(false);
    const r = await api<{ candidate?: string; credits?: number; error?: string; message?: string }>("/api/poster/remake", { method: "POST", json: { action: "make", profile: profile.id, date, overrides: dayOv(), design: look, note: isAi ? note.trim() : "", fix } }).catch(() => null);
    setBusy("");
    refreshAccount();
    if (r?.data?.error === "credits") { setNeedCredits(true); return; }
    if (!r?.ok || !r.data.candidate) { setErr(r?.data?.message || r?.data?.error || (en ? "The poster could not be made. Please try again." : "पोस्टर नहीं बन पाया। फिर से कोशिश करें।")); return; }
    setCand(r.data.candidate);
  }
  async function keep() {
    setBusy("keep"); setErr("");
    // the day's words / photo and the design are saved only now, with the picture the owner chose
    const d = await api<{ ok?: boolean; error?: string }>("/api/poster/calendar", { method: "POST", json: { action: "day", profile: profile.id, for_date: date, overrides: dayOv() } }).catch(() => null);
    if (look !== curDesign) await api("/api/poster/profiles", { method: "POST", json: { ...profile, style: look, layout: { ...(profile.layout ?? {}), look: lookOfStyle(look), lookSet: true } } }).catch(() => null);
    const k = await api<{ poster?: unknown; error?: string }>("/api/poster/remake", { method: "POST", json: { action: "keep", profile: profile.id, date, url: cand, design: look } }).catch(() => null);
    setBusy("");
    if (!d?.ok || !k?.ok) { setErr(k?.data?.error || d?.data?.error || failed); return; }
    (onKept ?? onSaved)();
  }
  function resetWords() { setTitle(""); setSub(""); setCustom(""); }
  async function pickPhoto(f: File | undefined) {
    if (!f) return;
    setUploading(true); setErr("");
    const url = await uploadImage(f, "photo");
    setUploading(false);
    if (url) setPhoto(url); else { setErrFor("day"); setErr(en ? "The photo did not upload. Please try again." : "फ़ोटो upload नहीं हुई। फिर से कोशिश करें।"); }
  }
  async function saveAll() {
    setBusy("all"); setErr(""); setErrFor("all");
    const r = await api<{ profile?: Profile; error?: string }>("/api/poster/profiles", { method: "POST", json: { ...profile, name, tagline, phone, lang: plang, layout: l } });
    setBusy("");
    if (!r.ok) { setErr(r.data.error || failed); return; }
    onSaved();
  }

  const toggle = (k: keyof Layout) => setL({ ...l, [k]: l[k] ? undefined : true });
  const shows = [["showName", en ? "My name" : "मेरा नाम"], ["showLine", en ? "Short line under my name" : "नाम के नीचे की छोटी लाइन"], ["showPhone", en ? "Phone" : "फ़ोन"], ["showPhoto", en ? "My photo" : "मेरी फ़ोटो"]] as const;
  const settings = (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <Row label={en ? "Your name" : "आपका नाम"}><input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} /></Row>
        <Row label={en ? "Phone" : "फ़ोन"}><input value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} /></Row>
      </div>
      <Row label={en ? "Business name (shown on the poster)" : "बिज़नेस का नाम (पोस्टर पर यही दिखेगा)"}><input value={tagline} onChange={(e) => setTagline(e.target.value)} className={inputCls} /></Row>
      <div>
        <span className="mb-1 block text-xs font-semibold text-muted">{en ? "Language" : "भाषा"}</span>
        <div className="flex flex-wrap gap-1.5">{LANGS.map((lg) => <button key={lg.key} type="button" onClick={() => setPlang(lg.key)} className={`rounded-full border px-2.5 py-1 text-xs ${plang === lg.key ? "border-brand bg-brand-soft font-semibold text-brand-ink" : "border-border"}`}>{lg.label}</button>)}</div>
      </div>
      <div>
        <span className="mb-1 block text-xs font-semibold text-muted">{en ? "Also show on the poster" : "पोस्टर पर और क्या दिखे"}</span>
        <div className="flex flex-wrap gap-2 text-xs">
          {shows.map(([k, label]) => (
            <label key={k} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 ${l[k] ? "border-brand bg-brand-soft" : "border-border"}`}><input type="checkbox" className="hidden" checked={!!l[k]} onChange={() => toggle(k)} />{l[k] ? "✓ " : ""}{label}</label>
          ))}
        </div>
      </div>
      <div>
        <span className="mb-1.5 block text-xs font-semibold text-muted">{en ? "Brand colour (Colourful / Gold designs)" : "ब्रांड का रंग (रंगीन / गोल्ड डिज़ाइन)"}</span>
        <Swatches value={l.accent ?? ""} onPick={(c) => setL({ ...l, accent: c || undefined })} en={en} />
      </div>
      <label className="flex items-center gap-2 rounded-xl border border-border p-2.5 text-xs"><input type="checkbox" checked={l.autoStatusVideo !== false} onChange={() => setL({ ...l, autoStatusVideo: l.autoStatusVideo === false ? undefined : false })} /> <b>{en ? "Status video every morning" : "रोज़ सुबह स्टेटस वीडियो"}</b></label>
      {canDay && <p className="text-[11px] text-faint">{en ? "Free: the picture stays, only your name / phone strip is drawn again." : "मुफ़्त: फ़ोटो वही रहेगी, सिर्फ़ नाम / फ़ोन वाली पट्टी फिर से बनेगी।"}</p>}
      {err && errFor === "all" && <p role="alert" className="text-xs text-danger">{err}</p>}
      <button type="button" disabled={!!busy} onClick={saveAll} className="w-full rounded-xl border border-brand py-2.5 text-sm font-semibold text-brand-ink disabled:opacity-60">{busy === "all" ? <LoaderCircle className="mx-auto h-5 w-5 animate-spin" /> : en ? "Save for every poster" : "हर पोस्टर के लिए save करें"}</button>
    </div>
  );

  const stepLabel: Record<Step, string> = { words: en ? "Words" : "शब्द", photo: en ? "Photo" : "फ़ोटो", design: en ? "Design" : "डिज़ाइन", note: en ? "Anything else?" : "और कुछ?", review: en ? "Make" : "बनाएँ" };
  const price = account?.price ?? 1;
  const costLine = !isAi ? (en ? "Free — this design is drawn without AI." : "मुफ़्त — यह डिज़ाइन बिना AI के बनता है।")
    : (en ? `${price} credit for the new AI picture${account ? ` · you have ${account.credits}` : ""}` : `नई AI फ़ोटो पर ${price} credit${account ? ` · आपके पास ${account.credits}` : ""}`);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 md:items-center" onClick={onClose}>
      <div className="flex max-h-[94dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-surface shadow-xl md:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-4 pb-2 pt-3">
          <h3 className="text-base font-bold">{en ? "Edit poster" : "पोस्टर बदलें"}</h3>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-muted" aria-label={en ? "Close" : "बंद करें"}><X className="h-5 w-5" /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-4 pb-3">
          {!canDay && settings}
          {canDay && cand && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                {[[src, en ? "Before" : "पहले"], [cand, en ? "New" : "नया"]].map(([u, label]) => (
                  <figure key={label} className="text-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={u} alt={label} className="aspect-[4/5] w-full rounded-xl object-cover shadow-card" />
                    <figcaption className="mt-1 text-xs font-semibold text-muted">{label}</figcaption>
                  </figure>
                ))}
              </div>
              <p className="text-[11px] text-faint">{en ? "Check the words and the picture. The day's poster changes only if you keep the new one." : "शब्द और फ़ोटो देख लें। नया रखेंगे तभी आज का पोस्टर बदलेगा।"}</p>
              {err && <p role="alert" className="text-xs text-danger">{err}</p>}
            </div>
          )}
          {canDay && !cand && (
            <>
              {/* where you are: 1 Words · 2 Photo · 3 Design · (4 Anything else?) · Make */}
              <ol className="mb-3 flex items-center gap-1 text-[11px] font-semibold">
                {steps.map((s, i) => (
                  <li key={s} className="flex flex-1 items-center gap-1">
                    <button type="button" onClick={() => setStep(s)} className={`flex w-full flex-col items-center gap-1 rounded-lg py-1 ${i === at ? "text-brand-ink" : i < at ? "text-ink" : "text-faint"}`}>
                      <span className={`grid h-6 w-6 place-items-center rounded-full text-[11px] ${i === at ? "grad-brand text-white" : i < at ? "bg-brand-soft text-brand-ink" : "bg-surface2"}`}>{i < at ? <Check className="h-3.5 w-3.5" /> : i + 1}</span>
                      {stepLabel[s]}
                    </button>
                  </li>
                ))}
              </ol>

              {step === "words" && (
                <div className="space-y-3">
                  <Row label={en ? "Big heading" : "बड़ी हेडिंग"}><input value={title} maxLength={40} onChange={(e) => setTitle(e.target.value)} placeholder={en ? "Automatic (AI writes it)" : "अपने-आप (AI लिखेगा)"} className={`${inputCls} font-semibold`} /></Row>
                  <Row label={en ? "Small line under it" : "उसके नीचे की छोटी लाइन"}><input value={sub} maxLength={48} onChange={(e) => setSub(e.target.value)} placeholder={en ? "Automatic" : "अपने-आप"} className={inputCls} /></Row>
                  <Row label={en ? "Offer (optional)" : "ऑफ़र (हो तो)"} hint={en ? "A price or % off shows on the poster." : "दाम या % छूट लिखें तो पोस्टर पर दिखेगी।"}><input value={custom} maxLength={60} onChange={(e) => setCustom(e.target.value)} placeholder={en ? "e.g. Flat 20% off today" : "जैसे: आज 20% छूट"} className={inputCls} /></Row>
                  {(ov.title || ov.sub || ov.custom) && (title || sub || custom) && (
                    <button type="button" onClick={resetWords} className="inline-flex items-center gap-1 text-xs font-semibold text-muted underline"><RotateCcw className="h-3 w-3" /> {en ? "Back to the automatic words" : "अपने-आप वाले शब्द वापस"}</button>
                  )}
                </div>
              )}

              {step === "photo" && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => setPhoto("")} className={`relative rounded-2xl border-2 p-3 text-left text-sm ${!photo ? "border-brand bg-brand-soft" : "border-border"}`}>
                      {!photo && <Check className="absolute right-2 top-2 h-4 w-4 text-brand" />}
                      <b className="block">{en ? "Automatic" : "अपने-आप"}</b>
                      <span className="text-xs text-muted">{en ? "Your product, or a scene the AI makes for your work" : "आपका प्रोडक्ट, या आपके काम का सीन AI बनाएगा"}</span>
                    </button>
                    <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} className={`relative overflow-hidden rounded-2xl border-2 p-3 text-left text-sm ${photo ? "border-brand bg-brand-soft" : "border-border"}`}>
                      {photo && <Check className="absolute right-2 top-2 z-10 h-4 w-4 text-brand" />}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {photo ? <img src={photo} alt="" className="mb-1 h-16 w-full rounded-lg object-cover" /> : <span className="mb-1 grid h-10 w-10 place-items-center rounded-full bg-brand-soft text-brand">{uploading ? <LoaderCircle className="h-5 w-5 animate-spin" /> : <Camera className="h-5 w-5" />}</span>}
                      <b className="block">{photo ? (en ? "Change photo" : "फ़ोटो बदलें") : (en ? "My photo" : "अपनी फ़ोटो")}</b>
                      {!photo && <span className="text-xs text-muted">{en ? "From your gallery" : "गैलरी से चुनें"}</span>}
                    </button>
                  </div>
                  <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { pickPhoto(e.target.files?.[0]); e.target.value = ""; }} />
                  <p className="text-[11px] text-faint">{en ? "Your own photo is used as it is — the AI builds the poster around it." : "आपकी फ़ोटो वैसी ही रहेगी — AI पोस्टर उसी के आसपास बनाएगा।"}</p>
                </div>
              )}

              {step === "design" && (
                <div className="space-y-2">
                  <div className="grid grid-cols-3 gap-2">
                    {STYLE_LIST.map((s) => (
                      <button key={s.key} type="button" onClick={() => setLook(s.key)} className={`relative rounded-2xl border-2 p-3 text-left ${look === s.key ? "border-brand bg-brand-soft" : "border-border"}`}>
                        {look === s.key && <Check className="absolute right-2 top-2 h-4 w-4 text-brand" />}
                        <span className={`mb-2 block h-14 rounded-xl ${s.key === "signature-classic" ? "bg-gradient-to-b from-[#3a4a3f] to-[#0f2a22] ring-1 ring-[#d9b25f]" : s.key === "signature-ai" ? "bg-[radial-gradient(circle_at_30%_30%,#fde68a,#f97316_45%,#7c2d12)]" : "bg-gradient-to-r from-[#22d3ee] via-[#3b82f6] to-[#7c3aed]"}`} />
                        <b className="text-sm">{s.emoji} {en ? s.en : s.hi}</b>
                        <span className="block text-[11px] text-muted">{s.key === "signature-classic" ? (en ? "Dark panel, gold lines" : "गहरा रंग, सुनहरी लाइनें") : s.key === "signature-ai" ? (en ? "AI draws a full photo scene" : "AI पूरी फ़ोटो जैसा सीन बनाएगा") : (en ? "White page, bright brand band" : "सफ़ेद पेज, चमकीली पट्टी")}</span>
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-faint">{en ? "The design is used for every poster from now on." : "डिज़ाइन आगे के हर पोस्टर पर लगेगा।"}</p>
                </div>
              )}

              {step === "note" && (
                <div className="space-y-3">
                  <Row label={en ? "Anything else for the AI? (optional)" : "AI को और कुछ बताना है? (चाहें तो)"} hint={en ? "Your name, phone and WhatsApp strip at the bottom always stay exactly as they are." : "नीचे की पट्टी — नाम, फ़ोन, WhatsApp — हमेशा वैसी ही रहेगी।"}>
                    <textarea value={note} maxLength={300} rows={2} onChange={(e) => setNote(e.target.value)} placeholder={en ? "e.g. Show a new showroom behind" : "जैसे: पीछे नया showroom दिखाओ"} className={`${inputCls} resize-none`} />
                  </Row>
                  <div className="flex flex-wrap gap-1.5">
                    {NOTE_IDEAS[en ? "en" : "hi"].map((t) => <button key={t} type="button" onClick={() => setNote(t)} className="rounded-full border border-border px-2.5 py-1 text-xs text-muted">{t}</button>)}
                  </div>
                </div>
              )}

              {step === "review" && (
                <div className="space-y-3">
                  {changes.length ? (
                    <ul className="space-y-1.5 rounded-2xl bg-surface2 p-3 text-sm">
                      {changes.map((c) => <li key={c} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-brand" />{c}</li>)}
                    </ul>
                  ) : (
                    <p className="rounded-2xl bg-surface2 p-3 text-sm text-muted">{en ? "Nothing is changed yet. Go back and change the words, photo or design." : "अभी कुछ नहीं बदला। पीछे जाकर शब्द, फ़ोटो या डिज़ाइन बदलें।"}</p>
                  )}
                  <p className="flex items-center gap-1.5 text-xs text-muted"><Coins className="h-3.5 w-3.5" /> {costLine}</p>
                  {needCredits && <AddCredits need={price} have={account?.credits} onDone={() => { setNeedCredits(false); refreshAccount(); }} />}
                  {err && errFor === "day" && <p role="alert" className="text-xs text-danger">{err}</p>}
                </div>
              )}

              <details className="mt-4 rounded-xl border border-border p-3">
                <summary className="cursor-pointer text-sm font-semibold">{en ? "Name, phone, language (every poster)" : "नाम, फ़ोन, भाषा (हर पोस्टर)"}</summary>
                <div className="mt-3">{settings}</div>
              </details>
            </>
          )}
        </div>
        {canDay && (
          <div className="space-y-2 border-t border-border bg-surface px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3">
            {cand ? (
              <div className="grid grid-cols-2 gap-2">
                <button type="button" disabled={!!busy} onClick={() => setCand("")} className="rounded-xl border border-border py-3 text-sm font-semibold disabled:opacity-60">{en ? "Keep the old one" : "पहले वाला"}</button>
                <button type="button" disabled={!!busy} onClick={keep} className="grad-brand inline-flex items-center justify-center gap-1.5 rounded-xl py-3 text-sm font-semibold text-white disabled:opacity-60">{busy === "keep" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} {en ? "Keep this" : "यही रखें"}</button>
              </div>
            ) : step !== "review" ? (
              <div className="flex gap-2">
                {at > 0 && <button type="button" onClick={() => go(-1)} className="inline-flex items-center gap-1 rounded-xl border border-border px-4 py-3 text-sm font-semibold"><ChevronLeft className="h-4 w-4" /> {en ? "Back" : "पीछे"}</button>}
                <button type="button" disabled={uploading} onClick={() => go(1)} className="grad-brand inline-flex flex-1 items-center justify-center gap-1 rounded-xl py-3 text-base font-semibold text-white disabled:opacity-60">{en ? "Next" : "आगे"} <ChevronRight className="h-5 w-5" /></button>
              </div>
            ) : (
              <>
                <div className="flex gap-2">
                  <button type="button" onClick={() => go(-1)} className="inline-flex items-center gap-1 rounded-xl border border-border px-4 py-3 text-sm font-semibold"><ChevronLeft className="h-4 w-4" /> {en ? "Back" : "पीछे"}</button>
                  <button type="button" disabled={!!busy || !changes.length} onClick={() => make(false)} className="grad-brand inline-flex flex-1 items-center justify-center gap-2 rounded-xl py-3 text-base font-semibold text-white disabled:opacity-60">
                    {busy === "make" ? <><LoaderCircle className="h-5 w-5 animate-spin" /> {en ? "Making… (about 30 s)" : "बन रहा है… (करीब 30 सेकंड)"}</> : <><Sparkles className="h-4 w-4" /> {en ? "Make poster" : "पोस्टर बनाएँ"}{isAi ? ` · ${price} credit` : ""}</>}
                  </button>
                </div>
                {isAi && account?.freeFix && curDesign === "signature-ai" && (
                  <button type="button" disabled={!!busy} onClick={() => make(true)} className="w-full text-center text-xs font-semibold text-brand-ink underline disabled:opacity-60">{en ? "Did the AI get a word or the product wrong? Make it again free (once a day)" : "AI ने कोई शब्द या product गलत बनाया? मुफ़्त में फिर बनाएँ (दिन में 1 बार)"}</button>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Swatches({ value, onPick, en }: { value: string; onPick: (c: string) => void; en: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={() => onPick("")} className={`h-9 rounded-full border-2 px-3 text-xs font-semibold ${!value ? "border-ink" : "border-border text-muted"}`}>{en ? "My usual" : "मेरा सामान्य"}</button>
      {SWATCHES.map((c) => <button key={c} type="button" onClick={() => onPick(c)} className={`h-9 w-9 rounded-full border-2 ${value === c ? "border-ink ring-2 ring-offset-2 ring-[color:var(--color-ink,#111)]" : "border-white shadow"}`} style={{ background: c }} aria-label={c} />)}
    </div>
  );
}
