"use client";
// The first-time two questions (lib/site-taste.ts; docs/on-page-editor.md round 6): how the website should look, and how its words
// should sound. Big chips — a tiny drawing of each look, a sample line for each way of speaking (9 Dec 2026) — Hindi and English, one tap each; a second tap on the chosen chip takes the answer back, and
// both can be left empty (a skipped question changes nothing). Used on the build form, at the top of /poster/site/choose the first
// time, and from the editor's Design tab ("Style & tone" → the choose screen with ?taste=1).
import { useState, type ReactNode } from "react";
import { Check, LoaderCircle } from "lucide-react";
import { api } from "@/lib/poster-client";
import { STYLE_CHOICES, TONE_CHOICES, type SiteTaste, type TasteStyle, type TasteTone } from "@/lib/site-taste";

type Choice<K extends string> = { key: K; en: string; hi: string; hintEn: string; hintHi: string };

/** A small drawing of each look (owner, 9 Dec 2026: "aam user ko naam se look kaise samajh aayega?"): a tiny page in that look — light
 *  and airy, dark and strong, or cream with elegant letters and a gold line — so the choice is seen, not read. */
function StylePic({ k }: { k: string }) {
  const p = k === "bold" ? { bg: "#15171c", ink: "#ffffff", acc: "#ffcc00", font: "800 15px/1 system-ui, sans-serif", pic: "#3a3f48", line: "#5b616b" }
    : k === "classic" ? { bg: "#f7f0e3", ink: "#5a1b2b", acc: "#b8902f", font: "italic 500 15px/1 Georgia, serif", pic: "#e3d4bb", line: "#c9b48f" }
    : { bg: "#ffffff", ink: "#30343a", acc: "#2f80ed", font: "400 14px/1 system-ui, sans-serif", pic: "#eef1f4", line: "#dde2e7" };
  return (
    <span aria-hidden="true" className="block h-[68px] w-full max-w-[160px] shrink-0 overflow-hidden rounded-lg border border-border" style={{ background: p.bg }}>
      <span className="block px-2 pt-1.5" style={{ font: p.font, color: p.ink }}>Aa</span>
      <span className="mx-2 mt-1 block h-[3px] w-8 rounded" style={{ background: p.acc }} />
      <span className="mx-2 mt-1.5 flex gap-1"><span className="block h-5 w-9 rounded-sm" style={{ background: p.pic }} /><span className="block flex-1 space-y-1 pt-0.5"><span className="block h-[3px] rounded" style={{ background: p.line }} /><span className="block h-[3px] w-3/4 rounded" style={{ background: p.line }} /></span></span>
    </span>
  );
}
/** How each way of speaking reads on a real website: one sample line. */
const TONE_SAMPLE: Record<string, [string, string]> = {
  friendly: ["“Come by any time — we will help you choose.”", "“आइए, जब मन करे — पसंद करने में हम मदद करेंगे।”"],
  professional: ["“Quality products, fair prices, delivered on time.”", "“अच्छी quality, सही दाम, समय पर delivery।”"],
  festive: ["“This season, shop with us — the joy is ours to share!”", "“इस त्योहार, ख़ुशियाँ हमारे संग — आइए, रौनक बढ़ाइए!”"],
};

function Group<K extends string>({ label, choices, value, hi, disabled, onPick, pic }: { label: string; choices: Choice<K>[]; value: K | undefined; hi: boolean; disabled?: boolean; onPick: (k: K | undefined) => void; pic?: (k: K) => ReactNode }) {
  return (
    <div className="space-y-2">
      <p className="text-[15px] font-bold leading-snug text-ink">{label}</p>
      <div role="radiogroup" aria-label={label} className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {choices.map((c) => {
          const on = value === c.key;
          return (
            <button key={c.key} type="button" role="radio" aria-checked={on} disabled={disabled} onClick={() => onPick(on ? undefined : c.key)}
              className={`relative flex min-h-[56px] w-full gap-3 ${pic ? "flex-col items-start pr-11" : "items-center"} rounded-2xl border-2 px-4 py-3 text-left transition disabled:opacity-60 ${on ? "border-brand bg-brand-soft" : "border-border bg-surface hover:border-brand/40"}`}>
              {pic?.(c.key)}
              <span className="min-w-0 flex-1">
                <span className="block break-words text-base font-bold leading-tight text-ink">{hi ? c.hi : c.en}</span>
                <span className="mt-0.5 block break-words text-[15px] leading-snug text-muted">{hi ? c.hintHi : c.hintEn}</span>
                {TONE_SAMPLE[c.key] && <span className="mt-1 block break-words text-[13px] italic leading-snug text-ink/80">{TONE_SAMPLE[c.key][hi ? 1 : 0]}</span>}
              </span>
              <span aria-hidden="true" className={`${pic ? "absolute right-3 top-3 " : ""}grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 ${on ? "border-brand bg-brand text-white" : "border-border text-transparent"}`}><Check className="h-4 w-4" /></span>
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
      <Group label={hi ? "1. Website कैसी दिखे?" : "1. How should your website look?"} choices={STYLE_CHOICES} value={value.style} hi={hi} disabled={disabled} onPick={(k) => set({ style: k })} pic={(k) => <StylePic k={k} />} />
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
