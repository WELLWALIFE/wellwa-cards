"use client";
// The first-time two questions (lib/site-taste.ts; docs/on-page-editor.md round 6): how the website should look, and how its words
// should sound. Big picture-less chips, Hindi and English, one tap each; a second tap on the chosen chip takes the answer back, and
// both can be left empty (a skipped question changes nothing). Used on the build form, at the top of /poster/site/choose the first
// time, and from the editor's Design tab ("Style & tone" → the choose screen with ?taste=1).
import { useState } from "react";
import { Check, LoaderCircle } from "lucide-react";
import { api } from "@/lib/poster-client";
import { STYLE_CHOICES, TONE_CHOICES, type SiteTaste, type TasteStyle, type TasteTone } from "@/lib/site-taste";

type Choice<K extends string> = { key: K; en: string; hi: string; hintEn: string; hintHi: string };

function Group<K extends string>({ label, choices, value, hi, disabled, onPick }: { label: string; choices: Choice<K>[]; value: K | undefined; hi: boolean; disabled?: boolean; onPick: (k: K | undefined) => void }) {
  return (
    <div className="space-y-2">
      <p className="text-[15px] font-bold leading-snug text-ink">{label}</p>
      <div role="radiogroup" aria-label={label} className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {choices.map((c) => {
          const on = value === c.key;
          return (
            <button key={c.key} type="button" role="radio" aria-checked={on} disabled={disabled} onClick={() => onPick(on ? undefined : c.key)}
              className={`flex min-h-[56px] w-full items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left transition disabled:opacity-60 ${on ? "border-brand bg-brand-soft" : "border-border bg-surface hover:border-brand/40"}`}>
              <span className="min-w-0 flex-1">
                <span className="block break-words text-base font-bold leading-tight text-ink">{hi ? c.hi : c.en}</span>
                <span className="mt-0.5 block break-words text-[15px] leading-snug text-muted">{hi ? c.hintHi : c.hintEn}</span>
              </span>
              <span aria-hidden="true" className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 ${on ? "border-brand bg-brand text-white" : "border-border text-transparent"}`}><Check className="h-4 w-4" /></span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** The two questions. `value` holds the answers so far; `onChange` gets the next ones (a question taken back has no key). */
export function TasteQuestions({ hi, value, onChange, disabled }: { hi: boolean; value: SiteTaste; onChange: (next: SiteTaste) => void; disabled?: boolean }) {
  const set = (patch: { style?: TasteStyle | undefined; tone?: TasteTone | undefined }) => {
    const next: SiteTaste = { ...value, ...patch };
    if (!next.style) delete next.style;
    if (!next.tone) delete next.tone;
    onChange(next);
  };
  return (
    <div className="space-y-4">
      <Group label={hi ? "1. Website कैसी दिखे?" : "1. How should your website look?"} choices={STYLE_CHOICES} value={value.style} hi={hi} disabled={disabled} onPick={(k) => set({ style: k })} />
      <Group label={hi ? "2. शब्द किस अंदाज़ में हों?" : "2. How should the words sound?"} choices={TONE_CHOICES} value={value.tone} hi={hi} disabled={disabled} onPick={(k) => set({ tone: k })} />
    </div>
  );
}

/**
 * The two questions as a card that saves itself (api/site/status PATCH { taste } → patchSite → cleanTaste). "Skip" is saved too
 * (as asked, with no answers), so the owner is not asked again by itself. Saving changes no design and no words: `onSaved` lets
 * the screen re-read the designs offered, which then come in the owner's order.
 */
export function TasteCard({ hi, cardId, initial, onSaved, onClose }: { hi: boolean; cardId?: string; initial: SiteTaste; onSaved: (taste: SiteTaste) => void | Promise<void>; onClose: () => void }) {
  const [value, setValue] = useState<SiteTaste>({ ...(initial.style ? { style: initial.style } : {}), ...(initial.tone ? { tone: initial.tone } : {}) });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function save(v: SiteTaste) {
    setBusy(true); setErr("");
    try {
      // null = "this question has no answer" (an earlier answer is taken back); the server stamps the time.
      const r = await api<{ ok?: boolean; site?: { taste?: SiteTaste } }>("/api/site/status", { method: "PATCH", json: { ...(cardId ? { card_id: cardId } : {}), taste: { style: v.style ?? null, tone: v.tone ?? null } } });
      if (!r.ok || !r.data?.ok) { setErr(hi ? "अभी save नहीं हो पाया। दोबारा कोशिश करें।" : "Could not save now. Please try again."); return; }
      await onSaved(r.data.site?.taste ?? { ...v, at: new Date().toISOString() });
      onClose();
    } catch { setErr(hi ? "Internet नहीं है — दोबारा कोशिश करें।" : "No internet — please try again."); }
    finally { setBusy(false); }
  }
  return (
    <section className="space-y-4 rounded-3xl border border-border bg-surface p-4 shadow-card">
      <div>
        <p className="text-lg font-extrabold leading-tight text-ink">{hi ? "दो छोटे सवाल" : "Two quick questions"}</p>
        <p className="mt-1 text-[15px] leading-snug text-muted">{hi ? "ताकि पहले वही designs दिखें जो आपको जँचें। आपकी website का अभी का design इससे नहीं बदलता। चाहें तो छोड़ दें।" : "So the designs you see first suit you. This does not change the design your website has now. You can skip."}</p>
      </div>
      <TasteQuestions hi={hi} value={value} onChange={setValue} disabled={busy} />
      {err && <p role="alert" className="text-[15px] font-medium text-danger">{err}</p>}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto]">
        <button type="button" disabled={busy || (!value.style && !value.tone)} onClick={() => void save(value)} className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl grad-brand px-4 text-base font-semibold text-white disabled:opacity-60">
          {busy ? <LoaderCircle className="h-5 w-5 animate-spin" /> : <Check className="h-5 w-5" />} {hi ? "मेरे हिसाब से designs दिखाएँ" : "Show designs that suit me"}
        </button>
        <button type="button" disabled={busy} onClick={() => void save({})} className="inline-flex min-h-[48px] items-center justify-center rounded-2xl border border-border bg-surface px-5 text-base font-semibold text-ink disabled:opacity-60">{hi ? "छोड़ें" : "Skip"}</button>
      </div>
    </section>
  );
}
