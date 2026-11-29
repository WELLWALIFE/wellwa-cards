"use client";
// "Studio photo" beside a product's photos in the editor (round 3 of docs/website-framework.md, owner 29 Nov 2026 — product photos
// on a busy floor, in plastic, against a wall): the owner's OWN photo of the product, made clean — a soft plain background and good
// light, the same product (api/card/product-photo, the Products page's tool). One credit, only on the owner's tap; the original stays.
import { useState } from "react";
import { LoaderCircle, Sparkles } from "lucide-react";
import { api } from "@/lib/poster-client";

export function StudioPhoto({ url, product, onDone }: { url?: string; product: string; onDone: (studioUrl: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  // Only a photo already saved to the owner's storage can go (an unsaved one is still a picture in this browser).
  if (!url || !/^https:\/\/.+\/storage\/v1\/object\/public\/media\//.test(url)) return null;
  async function go() {
    setBusy(true); setNote(null);
    const r = await api<{ ok?: boolean; url?: string; error?: string }>("/api/card/product-photo", { method: "POST", json: { photo_url: url, product, allowPaid: true } }).catch(() => null);
    setBusy(false);
    if (r?.ok && r.data.url) { onDone(r.data.url); setNote({ text: "✅ Studio photo added first — your own photo is kept next to it. Press Save to put it on the website." }); return; }
    setNote({ text: r?.data?.error || "Could not make it — your own photo is kept.", bad: true });
  }
  return (
    <div className="space-y-1">
      <button type="button" disabled={busy} onClick={() => void go()} className="inline-flex items-center gap-1.5 rounded-full border border-brand/40 px-3 py-1.5 text-[11px] font-semibold text-brand-ink disabled:opacity-50">
        {busy ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />} {busy ? "Making the studio photo… (up to a minute)" : "Studio photo — clean background, same product (1 credit)"}
      </button>
      {note && <p className={`text-[11px] font-medium ${note.bad ? "text-danger" : "text-good"}`}>{note.text}</p>}
    </div>
  );
}
