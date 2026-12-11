"use client";
// The poster editor (owner, 7 Dec 2026: "editing ko sharp and short banao"). One sheet: the poster on top, four tabs —
// Words · Photo · Colour · Design — and one button that makes the poster again. The words open filled in with what the
// poster says now (its saved spec), so the owner changes a line instead of typing into empty boxes. Words, photo and
// colour change THIS day's poster only; the design applies to every poster. Name, phone, language and what is shown stay
// folded at the foot ("every poster").
import { useRef, useState } from "react";
import { X, LoaderCircle, Camera, RotateCcw, Check, Sparkles } from "lucide-react";
import { api, LANGS, uploadImage, type Profile, type Layout } from "@/lib/poster-client";
import { STYLE_LIST, lookOfStyle } from "@/lib/poster-categories";
import { useT } from "@/lib/poster-i18n";

export type DayOverrides = { title?: string; sub?: string; custom?: string; accent?: string; photo?: string };
export type PosterWords = { h0: string; h1: string; h2: string; kind: string; photo?: "product" | "own" | "stock" | "card" | "ai" | "" };

const inputCls = "w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-[15px] outline-none focus:border-brand";
function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return <label className="block"><span className="mb-1 block text-xs font-semibold text-muted">{label}</span>{children}{hint && <span className="mt-1 block text-[11px] text-faint">{hint}</span>}</label>;
}
const SWATCHES = ["#0e9e90", "#2563eb", "#7c3aed", "#db2777", "#dc2626", "#f97316", "#ca8a04", "#16a34a", "#0f172a"];
type Tab = "words" | "photo" | "colour" | "design" | "ai";
/** Ideas under the "AI से बदलें" box — a tap fills the box. */
const AI_IDEAS = { hi: ["बैकग्राउंड हल्का नीला कर दो", "फ़ोटो में दीये और फूल जोड़ दो", "हेडिंग और बड़ी व साफ़ कर दो", "रंग ज़्यादा चमकीले कर दो"], en: ["Make the background soft blue", "Add diyas and flowers", "Make the heading bigger and clearer", "Make the colours brighter"] };

export function PosterEditor({ profile, onClose, onSaved, onKept, date, dayOverrides, words, src, design }: {
  profile: Profile; onClose: () => void; onSaved: (design?: string) => void; onKept?: () => void; date?: string;
  dayOverrides?: DayOverrides | null; words?: PosterWords | null; src?: string; design?: string;
}) {
  const { lang } = useT(); const en = lang === "en";
  const canDay = !!date && /^\d{4}-\d{2}-\d{2}$/.test(date);
  const ov = dayOverrides ?? {};
  const [tab, setTab] = useState<Tab>("words");
  // filled with the day's own words, else what the poster shows now
  const [title, setTitle] = useState(ov.title || words?.h1 || "");
  const [sub, setSub] = useState(ov.sub || words?.h2 || "");
  const [custom, setCustom] = useState(ov.custom ?? "");
  const [accent, setAccent] = useState(ov.accent ?? "");
  const [photo, setPhoto] = useState(ov.photo ?? "");
  const curDesign = design === "signature-classic" || design === "signature-ai" ? design : "signature";
  const [look, setLook] = useState(curDesign);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  // the "every poster" settings, folded below
  const [l, setL] = useState<Layout>({ ...(profile.layout ?? {}) });
  const [name, setName] = useState(profile.name);
  const [tagline, setTagline] = useState(profile.tagline ?? "");
  const [phone, setPhone] = useState(profile.phone ?? "");
  const [plang, setPlang] = useState(profile.lang);
  const [busy, setBusy] = useState<"" | "day" | "all">("");
  const [err, setErr] = useState("");
  const [errFor, setErrFor] = useState<"day" | "all">("day");
  const failed = en ? "Could not save. Please try again." : "Save नहीं हुआ। फिर से कोशिश करें।";
  // "AI से बदलें": one sentence → a new picture shown beside the poster; the poster changes only on "Keep this".
  const [ask, setAsk] = useState("");
  const [aiUrl, setAiUrl] = useState("");
  const [aiBusy, setAiBusy] = useState<"" | "make" | "keep">("");
  const [aiErr, setAiErr] = useState("");
  const [aiUse, setAiUse] = useState<{ used: number; limit: number } | null>(null);
  async function openAi() {
    setTab("ai");
    if (!aiUse) { const r = await api<{ used?: number; limit?: number }>(`/api/poster/ai-edit?profile=${profile.id}`).catch(() => null); if (r?.ok && typeof r.data.limit === "number") setAiUse({ used: r.data.used ?? 0, limit: r.data.limit }); }
  }
  async function aiMake() {
    setAiBusy("make"); setAiErr("");
    const r = await api<{ url?: string; used?: number; limit?: number; error?: string; message?: string }>("/api/poster/ai-edit", { method: "POST", json: { profile: profile.id, date, instruction: ask } }).catch(() => null);
    setAiBusy("");
    if (r?.data && typeof r.data.limit === "number") setAiUse({ used: r.data.used ?? 0, limit: r.data.limit });
    if (!r?.ok || !r.data.url) {
      setAiErr(r?.data?.error === "limit" ? (en ? `This month's ${r.data.limit} AI changes are used. Words, photo and colour can still be changed above.` : `इस महीने के ${r.data.limit} AI बदलाव हो चुके। शब्द, फ़ोटो और रंग ऊपर से अब भी बदल सकते हैं।`)
        : r?.status === 402 ? (en ? "AI changes are part of the paid plan." : "AI बदलाव paid plan में मिलते हैं।")
        : (en ? "The AI could not make this change. Try again, or say it differently." : "AI यह बदलाव नहीं कर पाया। फिर से कोशिश करें, या दूसरे शब्दों में लिखें।"));
      return;
    }
    setAiUrl(r.data.url);
  }
  async function aiKeep() {
    setAiBusy("keep"); setAiErr("");
    const r = await api<{ poster?: unknown; error?: string }>("/api/poster/ai-edit", { method: "POST", json: { action: "keep", profile: profile.id, date, url: aiUrl } }).catch(() => null);
    setAiBusy("");
    if (!r?.ok) { setAiErr(failed); return; }
    (onKept ?? onSaved)();
  }

  /** A line left as the poster already had it is not pinned (tomorrow's AI words stay fresh); a changed one is. */
  const pin = (value: string, own: string | undefined, auto: string | undefined) => { const v = value.trim(); return v && (own || v !== (auto ?? "").trim()) ? v : ""; };

  async function makePoster() {
    setBusy("day"); setErr(""); setErrFor("day");
    const overrides = { title: pin(title, ov.title, words?.h1), sub: pin(sub, ov.sub, words?.h2), custom: custom.trim(), accent, photo };
    const r = await api<{ ok?: boolean; error?: string }>("/api/poster/calendar", { method: "POST", json: { action: "day", profile: profile.id, for_date: date, overrides } });
    if (!r.ok) { setBusy(""); setErr(r.data.error || failed); return; }
    if (look !== curDesign) {
      const p = await api<{ profile?: Profile; error?: string }>("/api/poster/profiles", { method: "POST", json: { ...profile, style: look, layout: { ...(profile.layout ?? {}), look: lookOfStyle(look), lookSet: true } } });
      if (!p.ok) { setBusy(""); setErr(p.data.error || failed); return; }
    }
    setBusy("");
    onSaved(look !== curDesign ? look : undefined);
  }
  /** Empty fields = the day's automatic words again (the engine writes them on the next render). */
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
        <span className="mb-1.5 block text-xs font-semibold text-muted">{en ? "Brand colour (every poster)" : "ब्रांड का रंग (हर पोस्टर)"}</span>
        <Swatches value={l.accent ?? ""} onPick={(c) => setL({ ...l, accent: c || undefined })} en={en} />
      </div>
      <label className="flex items-center gap-2 rounded-xl border border-border p-2.5 text-xs"><input type="checkbox" checked={l.autoStatusVideo !== false} onChange={() => setL({ ...l, autoStatusVideo: l.autoStatusVideo === false ? undefined : false })} /> <b>{en ? "Status video every morning" : "रोज़ सुबह स्टेटस वीडियो"}</b></label>
      {err && errFor === "all" && <p role="alert" className="text-xs text-danger">{err}</p>}
      <button type="button" disabled={!!busy} onClick={saveAll} className="w-full rounded-xl border border-brand py-2.5 text-sm font-semibold text-brand-ink disabled:opacity-60">{busy === "all" ? <LoaderCircle className="mx-auto h-5 w-5 animate-spin" /> : en ? "Save for every poster" : "हर पोस्टर के लिए save करें"}</button>
    </div>
  );

  const tabs: [Tab, string][] = [["words", en ? "Words" : "शब्द"], ["photo", en ? "Photo" : "फ़ोटो"], ["colour", en ? "Colour" : "रंग"], ["design", en ? "Design" : "डिज़ाइन"], ["ai", "✨ AI"]];
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 md:items-center" onClick={onClose}>
      <div className="flex max-h-[94dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-surface shadow-xl md:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-4 pb-2 pt-3">
          <h3 className="text-base font-bold">{en ? "Edit poster" : "पोस्टर बदलें"}</h3>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-muted" aria-label={en ? "Close" : "बंद करें"}><X className="h-5 w-5" /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-4 pb-3">
          {!canDay && settings}
          {canDay && (
            <>
              {src && (
                <div className="mb-3 flex items-center gap-3 rounded-2xl bg-surface2 p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" className="h-28 w-[90px] shrink-0 rounded-xl object-cover shadow-card" />
                  <p className="text-xs text-muted">{tab === "ai"
                    ? (en ? "Write one change — the AI makes a new picture, and you keep it only if you like it." : "एक बदलाव लिखें — AI नई फ़ोटो बनाएगा, पसंद आए तभी रखें।")
                    : (en ? "Change what you like below, then tap “Make poster”. Only this day's poster changes." : "नीचे जो बदलना है बदलें, फिर “पोस्टर बनाएँ” दबाएँ। सिर्फ़ इसी दिन का पोस्टर बदलेगा।")}</p>
                </div>
              )}
              <div role="tablist" className="mb-3 grid grid-cols-5 gap-1 rounded-xl bg-surface2 p-1">
                {tabs.map(([k, label]) => (
                  <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => (k === "ai" ? openAi() : setTab(k))} className={`rounded-lg py-2 text-[13px] font-semibold ${tab === k ? "bg-surface text-ink shadow-card" : k === "ai" ? "text-brand-ink" : "text-muted"}`}>{label}</button>
                ))}
              </div>

              {tab === "words" && (
                <div className="space-y-3">
                  <Row label={en ? "Big heading" : "बड़ी हेडिंग"}><input value={title} maxLength={40} onChange={(e) => setTitle(e.target.value)} placeholder={en ? "Automatic (AI writes it)" : "अपने-आप (AI लिखेगा)"} className={`${inputCls} font-semibold`} /></Row>
                  <Row label={en ? "Small line under it" : "उसके नीचे की छोटी लाइन"}><input value={sub} maxLength={48} onChange={(e) => setSub(e.target.value)} placeholder={en ? "Automatic" : "अपने-आप"} className={inputCls} /></Row>
                  <Row label={en ? "Offer (optional)" : "ऑफ़र (हो तो)"} hint={en ? "A price or % off shows as a round badge." : "दाम या % छूट लिखें तो पोस्टर पर गोल बैज बनेगा।"}><input value={custom} maxLength={60} onChange={(e) => setCustom(e.target.value)} placeholder={en ? "e.g. Flat 20% off today" : "जैसे: आज 20% छूट"} className={inputCls} /></Row>
                  {(ov.title || ov.sub || ov.custom || title !== (words?.h1 ?? "") || sub !== (words?.h2 ?? "")) && (title || sub || custom) && (
                    <button type="button" onClick={resetWords} className="inline-flex items-center gap-1 text-xs font-semibold text-muted underline"><RotateCcw className="h-3 w-3" /> {en ? "Back to the automatic words" : "अपने-आप वाले शब्द वापस"}</button>
                  )}
                </div>
              )}

              {tab === "photo" && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => setPhoto("")} className={`relative rounded-2xl border-2 p-3 text-left text-sm ${!photo ? "border-brand bg-brand-soft" : "border-border"}`}>
                      {!photo && <Check className="absolute right-2 top-2 h-4 w-4 text-brand" />}
                      <b className="block">{en ? "Automatic" : "अपने-आप"}</b>
                      <span className="text-xs text-muted">{en ? "Your product, or a real photo of your work" : "आपका प्रोडक्ट, या आपके काम की असली फ़ोटो"}</span>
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
                  <p className="text-[11px] text-faint">{en ? "A clear photo of your shop, product or work looks best. Product photos are changed in Products." : "दुकान, प्रोडक्ट या काम की साफ़ फ़ोटो सबसे अच्छी लगती है। प्रोडक्ट की फ़ोटो Products में बदलें।"}</p>
                </div>
              )}

              {tab === "colour" && (
                <div className="space-y-2">
                  <Swatches value={accent} onPick={setAccent} en={en} />
                  <p className="text-[11px] text-faint">{en ? "The band, buttons and icons take this colour." : "पट्टी, बटन और आइकन इसी रंग में बनेंगे।"}</p>
                </div>
              )}

              {tab === "ai" && (
                <div className="space-y-3">
                  <Row label={en ? "Tell the AI what to change" : "AI को बताइए क्या बदलना है"} hint={en ? "Your name, phone and WhatsApp strip at the bottom always stay exactly as they are." : "नीचे की पट्टी — नाम, फ़ोन, WhatsApp — हमेशा वैसी ही रहेगी।"}>
                    <textarea value={ask} maxLength={300} rows={2} onChange={(e) => setAsk(e.target.value)} placeholder={en ? "e.g. Make the background soft blue" : "जैसे: बैकग्राउंड हल्का नीला कर दो"} className={`${inputCls} resize-none`} />
                  </Row>
                  <div className="flex flex-wrap gap-1.5">
                    {AI_IDEAS[en ? "en" : "hi"].map((t) => <button key={t} type="button" onClick={() => setAsk(t)} className="rounded-full border border-border px-2.5 py-1 text-xs text-muted">{t}</button>)}
                  </div>
                  <button type="button" disabled={!!aiBusy || ask.trim().length < 3 || (!!aiUse && aiUse.used >= aiUse.limit)} onClick={aiMake} className="grad-brand inline-flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold text-white disabled:opacity-60">
                    {aiBusy === "make" ? <><LoaderCircle className="h-5 w-5 animate-spin" /> {en ? "AI is working… (about 20 seconds)" : "AI बना रहा है… (करीब 20 सेकंड)"}</> : <><Sparkles className="h-4 w-4" /> {aiUrl ? (en ? "Try another change" : "दूसरा बदलाव बनाएँ") : (en ? "Make the change" : "बदलाव बनाएँ")}</>}
                  </button>
                  {aiUse && <p className="text-center text-[11px] text-faint">{en ? `AI changes this month: ${aiUse.used} of ${aiUse.limit}` : `इस महीने AI बदलाव: ${aiUse.limit} में से ${aiUse.used}`}</p>}
                  {aiErr && <p role="alert" className="text-xs text-danger">{aiErr}</p>}
                  {aiUrl && (
                    <div className="space-y-2 rounded-2xl bg-surface2 p-2">
                      <div className="grid grid-cols-2 gap-2">
                        {[[src, en ? "Before" : "पहले"], [aiUrl, en ? "After" : "बाद में"]].map(([u, label]) => (
                          <figure key={label} className="text-center">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={u} alt={label} className="aspect-[4/5] w-full rounded-xl object-cover shadow-card" />
                            <figcaption className="mt-1 text-[11px] font-semibold text-muted">{label}</figcaption>
                          </figure>
                        ))}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button type="button" disabled={!!aiBusy} onClick={() => setAiUrl("")} className="rounded-xl border border-border py-2.5 text-sm font-semibold disabled:opacity-60">{en ? "Keep the old one" : "पहले वाला"}</button>
                        <button type="button" disabled={!!aiBusy} onClick={aiKeep} className="grad-brand inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-semibold text-white disabled:opacity-60">{aiBusy === "keep" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} {en ? "Keep this" : "यही रखें"}</button>
                      </div>
                    </div>
                  )}
                  <p className="text-[11px] text-faint">{en ? "AI can get small details wrong — check the picture before you keep it." : "AI छोटी चीज़ें गलत कर सकता है — रखने से पहले फ़ोटो देख लें।"}</p>
                </div>
              )}

              {tab === "design" && (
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
                  <p className="text-[11px] text-faint">{en ? "The design is used for every poster. AI photo: up to 30 a month — after that the day gets Colourful." : "डिज़ाइन हर पोस्टर पर लगेगा। AI फ़ोटो: महीने में 30 तक — उसके बाद उस दिन रंगीन बनेगा।"}</p>
                </div>
              )}

              <details className="mt-4 rounded-xl border border-border p-3">
                <summary className="cursor-pointer text-sm font-semibold">{en ? "Name, phone, language (every poster)" : "नाम, फ़ोन, भाषा (हर पोस्टर)"}</summary>
                <div className="mt-3">{settings}</div>
              </details>
            </>
          )}
        </div>
        {canDay && tab !== "ai" && (
          <div className="border-t border-border bg-surface px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3">
            {err && errFor === "day" && <p role="alert" className="mb-2 text-xs text-danger">{err}</p>}
            <button type="button" disabled={!!busy || uploading} onClick={makePoster} className="grad-brand inline-flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-base font-semibold text-white disabled:opacity-60">
              {busy === "day" ? <><LoaderCircle className="h-5 w-5 animate-spin" /> {en ? "Making…" : "बन रहा है…"}</> : <><Check className="h-5 w-5" /> {en ? "Make poster" : "पोस्टर बनाएँ"}</>}
            </button>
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
