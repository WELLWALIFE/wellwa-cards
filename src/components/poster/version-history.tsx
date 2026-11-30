"use client";
// "Earlier versions" (round 1 of docs/website-framework.md, owner 29 Nov 2026: "edit ke option perfect kaam karein"): every
// earlier state of the card and website, kept by the database itself (supabase/migrations/0102_card_versions.sql) whichever
// screen saved it. One tap brings one back; what it replaces is kept too, so a restore can be undone the same way.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { History, LoaderCircle, RotateCcw, X } from "lucide-react";
import { api } from "@/lib/poster-client";

type V = { id: number; savedAt: string; pages: number; items: number; design: string; headline: string; /** What came after this version (lib/card-versions.ts describeChanges). */ changes?: { en: string; hi: string }[] };

function when(iso: string, hi: boolean): string {
  const d = new Date(iso);
  const mins = Math.round((Date.now() - d.getTime()) / 60_000);
  if (mins < 60) return hi ? `${Math.max(1, mins)} मिनट पहले` : `${Math.max(1, mins)} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return hi ? `${hrs} घंटे पहले` : `${hrs} h ago`;
  return d.toLocaleString(hi ? "hi-IN" : "en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

export function VersionHistory({ cardId, hi, onRestored, disabled, className }: { cardId: string; hi: boolean; onRestored: () => void; disabled?: boolean; className?: string }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<V[] | null>(null);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(0);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [sure, setSure] = useState(0);

  useEffect(() => {
    if (!open) return;
    let live = true;
    setList(null); setNote(null); setSure(0);
    void api<{ versions: V[]; missing?: boolean }>(`/api/card/versions?cardId=${encodeURIComponent(cardId)}`, { fresh: true }).then((r) => {
      if (!live) return;
      setList(r.ok ? r.data.versions ?? [] : []);
      setMissing(!!r.data?.missing);
    }).catch(() => { if (live) setList([]); });
    return () => { live = false; };
  }, [open, cardId]);

  async function restore(v: V) {
    setBusy(v.id); setNote(null);
    const r = await api<{ ok?: boolean; error?: string }>("/api/card/versions", { method: "POST", json: { cardId, restore: v.id } }).catch(() => null);
    setBusy(0); setSure(0);
    if (!r?.ok) { setNote({ text: r?.data?.error || T("Could not restore — try again.", "वापस नहीं ला पाया — दोबारा try करें।"), bad: true }); return; }
    setOpen(false);
    onRestored();
  }

  const sheet = open && (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onClick={() => setOpen(false)} role="dialog" aria-modal="true" aria-label={T("Earlier versions", "पुराने versions")}>
      <div className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-surface p-4 sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-base font-bold">{T("Earlier versions", "पुराने versions")}</p>
            <p className="text-[12px] text-muted">{T("Your card and website as they were before each change. Bringing one back keeps today's too — you can come back to it from this list.", "हर बदलाव से पहले आपका card और website कैसा था। कोई पुराना वापस लाने पर आज वाला भी यहीं रखा रहता है — चाहें तो फिर उस पर लौट सकते हैं।")}</p>
          </div>
          <button type="button" onClick={() => setOpen(false)} className="rounded-lg p-1.5 text-muted hover:bg-surface2" aria-label={T("Close", "बंद करें")}><X className="h-5 w-5" /></button>
        </div>
        <div className="mt-3 space-y-2">
          {list === null ? <div className="grid place-items-center py-6"><LoaderCircle className="h-5 w-5 animate-spin text-muted" /></div>
            : missing ? <p className="rounded-xl bg-amber/10 px-3 py-2 text-[12px]">{T("Versions start once the update is switched on (migration 0102). Until then nothing is kept.", "Versions तब शुरू होंगे जब update (migration 0102) चालू होगा। तब तक कुछ नहीं रखा जाता।")}</p>
            : list.length === 0 ? <p className="rounded-xl bg-surface2 px-3 py-2 text-[12px] text-muted">{T("No earlier version yet — one is kept by itself the next time you save.", "अभी कोई पुराना version नहीं है — अगली बार save करने पर अपने-आप रखा जाएगा।")}</p>
            : list.map((v) => (
              <div key={v.id} className="rounded-xl border border-border bg-bg p-3">
                <div className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{when(v.savedAt, hi)}</p>
                    {!!v.changes?.length && <p className="text-[12px] text-ink">{T("Changed after this: ", "इसके बाद बदला: ")}<b>{v.changes.map((c) => (hi ? c.hi : c.en)).join(" · ")}</b></p>}
                    <p className="truncate text-[11px] text-muted">{[v.headline && `“${v.headline}”`, v.design, T(`${v.pages} pages`, `${v.pages} pages`), T(`${v.items} items`, `${v.items} items`)].filter(Boolean).join(" · ")}</p>
                  </div>
                  {sure === v.id ? (
                    <button type="button" disabled={!!busy} onClick={() => void restore(v)} className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-brand px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">
                      {busy === v.id ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />} {T("Yes, bring back", "हाँ, वापस लाएँ")}
                    </button>
                  ) : (
                    <button type="button" disabled={!!busy} onClick={() => setSure(v.id)} className="shrink-0 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold disabled:opacity-50">{T("Bring back", "वापस लाएँ")}</button>
                  )}
                </div>
                {sure === v.id && <p className="mt-1.5 text-[11px] text-muted">{T("The card and website go back to this. Today's version stays in this list.", "Card और website इसी पर लौट जाएँगे। आज वाला version इसी list में रहेगा।")}</p>}
              </div>
            ))}
          {note && <p className={`text-xs font-semibold ${note.bad ? "text-danger" : "text-good"}`}>{note.text}</p>}
        </div>
      </div>
    </div>
  );

  return (
    <>
      <button type="button" disabled={disabled} onClick={() => setOpen(true)} className={className} title={T("Earlier versions", "पुराने versions")} aria-label={T("Earlier versions", "पुराने versions")}>
        <History className="h-4 w-4" />
      </button>
      {typeof document !== "undefined" && sheet ? createPortal(sheet, document.body) : null}
    </>
  );
}
