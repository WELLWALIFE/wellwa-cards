"use client";
// "Caption और hashtags" under the day's poster (owner, 20 Dec 2026): read it, change it, a fresh one from the AI, copy.
// Saved on the poster — Post now, the auto-post, Google and WhatsApp Status use it from then on.
import { useState } from "react";
import { ChevronDown, LoaderCircle, Sparkles, Copy, Check, Hash } from "lucide-react";
import { api } from "@/lib/poster-client";

export function CaptionBox({ posterId, hi }: { posterId: string; hi: boolean }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState<string | null>(null);
  const [saved, setSaved] = useState("");
  const [busy, setBusy] = useState<"" | "load" | "ai" | "save">("");
  const [msg, setMsg] = useState("");
  const [tags, setTags] = useState<{ main: string[]; occasion: string[]; line: string } | null>(null);
  async function toggle() {
    const next = !open; setOpen(next);
    if (next && text === null) {
      setBusy("load");
      const r = await api<{ caption?: string | null }>(`/api/poster/caption?poster_id=${posterId}`, { fresh: true }).catch(() => null);
      const c = r?.ok ? r.data.caption ?? "" : ""; setText(c); setSaved(c); setBusy("");
    }
  }
  async function ai() {
    setBusy("ai"); setMsg("");
    const r = await api<{ caption?: string; error?: string }>("/api/poster/caption", { method: "POST", json: { poster_id: posterId, ai: true } }).catch(() => null);
    setBusy("");
    if (r?.ok && r.data.caption) { setText(r.data.caption); setMsg(hi ? "नया caption लिखा — पसंद हो तो Save दबाएँ।" : "A new caption — tap Save if you like it."); }
    else setMsg(r?.data.error || (hi ? "अभी नहीं लिख पाए। फिर से कोशिश करें।" : "Could not write it now. Please try again."));
  }
  async function save() {
    setBusy("save"); setMsg("");
    const r = await api<{ ok?: boolean; error?: string }>("/api/poster/caption", { method: "POST", json: { poster_id: posterId, caption: text ?? "" } }).catch(() => null);
    setBusy("");
    if (r?.ok) { setSaved(text ?? ""); setMsg(hi ? "Save हो गया ✓ — अब हर post में यही जाएगा।" : "Saved ✓ — every post of this poster uses it now."); }
    else setMsg(r?.data.error || (hi ? "Save नहीं हुआ। फिर से कोशिश करें।" : "Could not save. Please try again."));
  }
  /** The trade's own hashtag set and the best hours (lib/hashtags.ts): the tags go under the caption, the hours are only told. */
  async function hashtags() {
    setBusy("ai"); setMsg("");
    const r = await api<{ sets?: { main: string[]; occasion: string[] }; line?: string; error?: string }>(`/api/poster/hashtags?poster_id=${posterId}`).catch(() => null);
    setBusy("");
    if (!r?.ok || !r.data.sets) { setMsg(r?.data.error || (hi ? "अभी नहीं मिले। फिर से कोशिश करें।" : "Could not get them now. Please try again.")); return; }
    const all = [...r.data.sets.occasion, ...r.data.sets.main], have = text ?? "", fresh = all.filter((t) => !have.toLowerCase().includes(t));
    setTags({ main: r.data.sets.main, occasion: r.data.sets.occasion, line: r.data.line ?? "" });
    if (fresh.length) setText(`${have.trimEnd()}${have.trim() ? "\n\n" : ""}${fresh.join(" ")}`);
    setMsg(fresh.length ? (hi ? `${fresh.length} hashtags जोड़े — पसंद हों तो Save दबाएँ।` : `${fresh.length} hashtags added — tap Save if you like them.`) : (hi ? "ये hashtags पहले से हैं।" : "These hashtags are already there."));
  }
  async function copy() {
    try { await navigator.clipboard.writeText(text ?? ""); setMsg(hi ? "Copy हो गया ✓" : "Copied ✓"); } catch { setMsg(hi ? "Copy नहीं हुआ।" : "Could not copy."); }
  }
  const changed = text !== null && text.trim() !== saved.trim();
  return (
    <div className="rounded-xl border border-border">
      <button type="button" onClick={() => void toggle()} className="flex w-full items-center justify-between px-3 py-2.5 text-sm font-semibold">
        <span>✍️ {hi ? "Caption और hashtags" : "Caption and hashtags"}</span>
        <ChevronDown className={`h-4 w-4 text-muted transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="space-y-2 border-t border-border p-3">
        {busy === "load" ? <LoaderCircle className="mx-auto h-5 w-5 animate-spin text-muted" /> : <>
          <textarea value={text ?? ""} onChange={(e) => setText(e.target.value)} rows={6} maxLength={2000}
            placeholder={hi ? "अभी caption नहीं लिखा गया — पहली बार post होते समय AI खुद लिखेगा। चाहें तो यहाँ अपना लिखें या AI से लिखवाएँ।" : "No caption yet — the AI writes it when this poster is first posted. Write your own here, or ask the AI."}
            className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm" />
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <button type="button" onClick={() => void hashtags()} disabled={!!busy} className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 font-semibold disabled:opacity-60"><Hash className="h-3 w-3 text-brand" /> {hi ? "मेरे काम के hashtags" : "Hashtags for my trade"}</button>
            {tags?.line && <span className="text-muted">🕒 {hi ? "कब post करें" : "Best time"}: {tags.line}</span>}
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            <button type="button" onClick={() => void ai()} disabled={!!busy} className="inline-flex items-center justify-center gap-1 rounded-lg border border-border px-2 py-2 text-xs font-semibold disabled:opacity-60">{busy === "ai" ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 text-brand" />}{hi ? "AI से नया" : "New by AI"}</button>
            <button type="button" onClick={() => void copy()} disabled={!text} className="inline-flex items-center justify-center gap-1 rounded-lg border border-border px-2 py-2 text-xs font-semibold disabled:opacity-60"><Copy className="h-3.5 w-3.5" />{hi ? "Copy" : "Copy"}</button>
            <button type="button" onClick={() => void save()} disabled={!!busy || !changed || !(text ?? "").trim()} className="inline-flex items-center justify-center gap-1 rounded-lg bg-brand px-2 py-2 text-xs font-semibold text-white disabled:opacity-50">{busy === "save" ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}Save</button>
          </div>
          {msg && <p className="text-[11px] text-muted">{msg}</p>}
        </>}
      </div>}
    </div>
  );
}
