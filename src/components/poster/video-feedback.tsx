"use client";
// "How was it?" under a finished video — one tap, no form (learned from Scalio, Dec 2026). Remembered on this phone.
import { useState } from "react";

const OPTS = [["loved", "😍", "बहुत अच्छी", "Loved it"], ["ok", "🙂", "ठीक है", "OK"], ["slow", "🐢", "धीमी लगी", "Too slow"], ["quality", "👎", "Quality कम", "Poor quality"]] as const;

export function VideoFeedback({ jobId, hi }: { jobId: string; hi: boolean }) {
  const key = `fb:${jobId}`;
  const [sent, setSent] = useState<string>(() => { try { return localStorage.getItem(key) ?? ""; } catch { return ""; } });
  async function send(v: string) {
    setSent(v); try { localStorage.setItem(key, v); } catch { /* private mode */ }
    fetch("/api/media/jobs", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: jobId, feedback: v }) }).catch(() => undefined);
  }
  if (sent) return <p className="text-center text-xs text-muted">{hi ? "धन्यवाद! आपकी राय से अगली video और अच्छी बनेगी 🙏" : "Thank you! This helps us make your next video better 🙏"}</p>;
  return (
    <div className="rounded-xl border border-border p-2.5">
      <p className="mb-1.5 text-center text-xs font-semibold">{hi ? "Video कैसी लगी?" : "How was this video?"}</p>
      <div className="grid grid-cols-4 gap-1.5">
        {OPTS.map(([v, e, h, en]) => <button key={v} type="button" onClick={() => send(v)} className="rounded-lg border border-border px-1 py-1.5 text-center hover:bg-surface2"><span className="block text-lg">{e}</span><span className="block text-[10px] leading-tight text-muted">{hi ? h : en}</span></button>)}
      </div>
    </div>
  );
}
