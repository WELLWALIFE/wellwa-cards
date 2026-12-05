"use client";
// "Sync from Google" (docs/website-framework.md, round 6): website editor → Settings, one row. A tap reads the owner's connected Google
// Business profile (api/google/sync — reads only), shows what would change on the website — the opening hours (now → from Google),
// up to 10 photos not on it yet, the recent reviews with words — each with a tick, and saves ONLY after the owner presses
// "Put these on my website" (the same publish the notice box uses; lib/google-sync.ts applySync). Nothing is changed by itself.
// Not connected → a line pointing to Connections → Google; Google not approved for the project → its reason, said plainly.
import { useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronRight, LoaderCircle, RefreshCw, X } from "lucide-react";
import { api } from "@/lib/poster-client";
import { publishCard } from "@/lib/cloud";
import { applySync, nothingToSync, syncPlan, type GoogleSnapshot, type SyncPlan } from "@/lib/google-sync";
import type { Card } from "@/lib/types";

const ROW = "flex w-full items-center gap-3 rounded-xl border border-border bg-surface px-3 py-2.5 text-left shadow-[0_1px_2px_rgba(16,24,40,0.06),0_6px_16px_-8px_rgba(16,24,40,0.16)] transition hover:-translate-y-px hover:border-brand/40";
const LABEL = "mb-2 mt-5 text-[15px] font-bold text-ink";
const TICK = "flex min-h-[48px] w-full items-start gap-3 rounded-xl border px-3 py-2.5 text-left text-[15px]";
type Answer = { connected?: boolean; title?: string; snapshot?: GoogleSnapshot; error?: string };

export function GoogleSync({ hi, card, onChanged }: { hi: boolean; card: Card; onChanged: (c: Card) => void }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<"" | "load" | "save">("");
  const [ans, setAns] = useState<Answer | null>(null);
  const [plan, setPlan] = useState<SyncPlan | null>(null);
  const [takeHours, setTakeHours] = useState(true);
  const [photos, setPhotos] = useState<string[]>([]);
  const [reviews, setReviews] = useState<string[]>([]);
  const [msg, setMsg] = useState("");

  async function load() {
    setOpen(true); setBusy("load"); setMsg(""); setAns(null); setPlan(null);
    try {
      const r = await api<Answer>("/api/google/sync", { fresh: true });
      const a: Answer = r.ok ? r.data : { connected: true, error: (r.data as { error?: string })?.error || T("Could not reach Google. Please try again.", "Google से बात नहीं हो पाई। दोबारा try करें।") };
      setAns(a);
      if (a.snapshot) {
        const p = syncPlan(card, a.snapshot);
        setPlan(p); setTakeHours(!!p.hours); setPhotos(p.photos.map((x) => x.id)); setReviews(p.reviews.map((x) => x.id));
      }
    } finally { setBusy(""); }
  }
  const flip = (list: string[], set: (v: string[]) => void, id: string) => set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const chosen = !!plan && ((takeHours && !!plan.hours) || photos.length > 0 || reviews.length > 0);

  async function save() {
    if (!plan || !chosen) return;
    setBusy("save"); setMsg("");
    try {
      const next = applySync(card, plan, { hours: takeHours, photos, reviews });
      const r = await publishCard(next);
      if (!r.ok) throw new Error(r.error);
      onChanged(next); setOpen(false);
    } catch { setMsg(T("Could not save. Please try again.", "save नहीं हुआ। दोबारा try करें।")); }
    finally { setBusy(""); }
  }

  const sheet = open && (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onClick={() => busy !== "save" && setOpen(false)} role="dialog" aria-modal="true" aria-label={T("Sync from Google", "Google से लाएँ")}>
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto overflow-x-hidden rounded-t-2xl bg-surface p-4 pb-[max(16px,env(safe-area-inset-bottom))] shadow-float sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[17px] font-bold text-ink">{T("Sync from Google", "Google से लाएँ")}</p>
            <p className="text-[15px] text-muted">{ans?.title ? ans.title : T("Hours, photos and reviews from your Google profile", "आपकी Google प्रोफ़ाइल से समय, फ़ोटो और रिव्यू")}</p>
          </div>
          <button type="button" onClick={() => setOpen(false)} aria-label={T("Close", "बंद करें")} className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border text-muted"><X className="h-5 w-5" /></button>
        </div>

        {busy === "load" && <p className="mt-5 flex items-center gap-2 text-[15px] text-muted"><LoaderCircle className="h-5 w-5 animate-spin" />{T("Reading your Google profile…", "आपकी Google प्रोफ़ाइल पढ़ रहे हैं…")}</p>}
        {ans && ans.connected === false && <>
          <p className="mt-5 text-[15px] text-ink">{T("Connect your Google Business profile first: Connections → Google.", "पहले अपनी Google Business प्रोफ़ाइल जोड़ें: Connections → Google।")}</p>
          <a href="/poster/connect" className="mt-3 inline-flex min-h-[44px] items-center gap-1 rounded-xl grad-brand px-4 text-[15px] font-semibold text-white">{T("Connect Google", "Google जोड़ें")} <ChevronRight className="h-4 w-4" /></a>
        </>}
        {ans?.error && <p className="mt-5 rounded-xl bg-[#fff7ed] p-3 text-[15px] text-[#9a3412]">{ans.error}</p>}
        {plan && nothingToSync(plan) && <p className="mt-5 text-[15px] text-ink">{T("Your website already has everything Google shows. Nothing to change.", "Google पर जो है, वो सब वेबसाइट पर पहले से है। कुछ बदलना नहीं है।")}</p>}

        {plan?.hours && (<>
          <p className={LABEL}>{T("Opening hours", "खुलने का समय")}</p>
          <button type="button" role="checkbox" aria-checked={takeHours} onClick={() => setTakeHours(!takeHours)} className={`${TICK} ${takeHours ? "border-brand bg-brand-soft" : "border-border"}`}>
            <Tick on={takeHours} />
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-semibold uppercase tracking-wide text-muted">{T("Now on the website", "अभी वेबसाइट पर")}</span>
              {plan.hours.before.length ? plan.hours.before.map((r, i) => <span key={i} className="block break-words text-ink">{r.day}: {r.time}</span>) : <span className="block text-muted">{T("No hours yet", "अभी कोई समय नहीं")}</span>}
              <span className="mt-2 block text-[13px] font-semibold uppercase tracking-wide text-muted">{T("From Google", "Google से")}</span>
              {plan.hours.after.map((r, i) => <span key={i} className="block break-words font-semibold text-ink">{r.day}: {r.time}</span>)}
            </span>
          </button>
        </>)}

        {plan && plan.photos.length > 0 && (<>
          <p className={LABEL}>{T(`Photos (${photos.length} of ${plan.photos.length} picked)`, `फ़ोटो (${plan.photos.length} में से ${photos.length} चुनी)`)}</p>
          <div className="grid grid-cols-3 gap-2">
            {plan.photos.map((p) => (
              <button key={p.id} type="button" role="checkbox" aria-checked={photos.includes(p.id)} onClick={() => flip(photos, setPhotos, p.id)} className={`relative aspect-square min-h-[44px] overflow-hidden rounded-xl border-2 ${photos.includes(p.id) ? "border-brand" : "border-transparent opacity-60"}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt="" className="h-full w-full object-cover" loading="lazy" />
                {photos.includes(p.id) && <span className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-brand text-white"><Check className="h-4 w-4" /></span>}
              </button>
            ))}
          </div>
          <p className="mt-2 text-[15px] text-muted">{T("They go into your website's photo gallery.", "ये वेबसाइट की फ़ोटो गैलरी में जुड़ेंगी।")}</p>
        </>)}

        {plan && plan.reviews.length > 0 && (<>
          <p className={LABEL}>{T("Reviews", "रिव्यू")}</p>
          <div className="space-y-2">
            {plan.reviews.map((r) => (
              <button key={r.id} type="button" role="checkbox" aria-checked={reviews.includes(r.id)} onClick={() => flip(reviews, setReviews, r.id)} className={`${TICK} ${reviews.includes(r.id) ? "border-brand bg-brand-soft" : "border-border"}`}>
                <Tick on={reviews.includes(r.id)} />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-ink">{r.name} · {"★".repeat(r.rating)}</span>
                  <span className="block break-words text-ink">{r.text.length > 220 ? `${r.text.slice(0, 219)}…` : r.text}</span>
                </span>
              </button>
            ))}
          </div>
          <p className="mt-2 text-[15px] text-muted">{T("Shown on your website as reviews from Google, in the customer's own words.", "वेबसाइट पर Google के रिव्यू के रूप में, ग्राहक के अपने शब्दों में दिखेंगे।")}</p>
        </>)}

        {msg && <p className="mt-4 text-[15px] text-[#b91c1c]">{msg}</p>}
        {plan && !nothingToSync(plan) && (
          <button type="button" disabled={!chosen || busy === "save"} onClick={save} className="mt-5 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl grad-brand text-[15px] font-semibold text-white disabled:opacity-50">
            {busy === "save" && <LoaderCircle className="h-5 w-5 animate-spin" />}{T("Put these on my website", "ये वेबसाइट पर लगाएँ")}
          </button>
        )}
        <button type="button" onClick={() => setOpen(false)} className="mt-3 min-h-[48px] w-full rounded-xl border border-border text-[15px] font-semibold text-ink">{T("Not now", "अभी नहीं")}</button>
      </div>
    </div>
  );

  return (
    <>
      <button type="button" onClick={load} className={ROW}>
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand-ink"><RefreshCw className="h-[18px] w-[18px]" /></span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-ink">{T("Sync from Google", "Google से लाएँ")}</span>
          <span className="block truncate text-[12px] text-muted">{T("Hours, photos and reviews from your Google profile", "Google प्रोफ़ाइल से समय, फ़ोटो और रिव्यू")}</span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
      </button>
      {typeof document !== "undefined" && sheet ? createPortal(sheet, document.body) : null}
    </>
  );
}

function Tick({ on }: { on: boolean }) {
  return <span className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md border ${on ? "border-brand bg-brand text-white" : "border-border bg-surface"}`}>{on && <Check className="h-4 w-4" />}</span>;
}
