"use client";
// "पुराने versions" under the day's poster (owner, 20 Dec 2026): every picture made for this day — tap one to make it the
// day's poster again (free; /api/poster/remake "versions" + "keep"). Paid plans only (the editor is paid).
import { useState } from "react";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { ChevronDown, LoaderCircle, Check, History } from "lucide-react";
import { api } from "@/lib/poster-client";

type V = { url: string; at: string; current: boolean };

export function VersionsBox({ profileId, date, hi, onKept }: { profileId: string; date: string; hi: boolean; onKept?: () => void | Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<V[] | null>(null);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  async function load() {
    setList(null); setMsg("");
    const r = await api<{ versions?: V[]; error?: string; message?: string }>("/api/poster/remake", { method: "POST", json: { action: "versions", profile: profileId, date } }).catch(() => null);
    if (r?.ok) setList(r.data.versions ?? []); else { setList([]); setMsg(r?.status === 402 ? (hi ? "पुराने versions paid plan में हैं।" : "Old versions are part of the paid plan.") : (r?.data.error || (hi ? "अभी नहीं खुला।" : "Could not open."))); }
  }
  async function toggle() { const n = !open; setOpen(n); if (n) await load(); }
  async function keep(v: V) {
    if (!(await confirmSheet({ title: hi ? "यही version आज का poster बना दें?" : "Make this version the day's poster?", hi }))) return;
    setBusy(v.url); setMsg("");
    const r = await api<{ poster?: unknown; error?: string }>("/api/poster/remake", { method: "POST", json: { action: "keep", profile: profileId, date, url: v.url } }).catch(() => null);
    setBusy("");
    if (r?.ok) { setMsg(hi ? "हो गया ✓ — अब यही poster जाएगा।" : "Done ✓ — this poster goes out now."); await load(); await onKept?.(); }
    else setMsg(r?.data.error || (hi ? "नहीं हुआ। फिर से कोशिश करें।" : "Could not change it. Please try again."));
  }
  const when = (s: string) => new Date(s).toLocaleString(hi ? "hi-IN" : "en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return (
    <div className="rounded-xl border border-border">
      <button type="button" onClick={() => void toggle()} className="flex w-full items-center justify-between px-3 py-2.5 text-sm font-semibold">
        <span className="inline-flex items-center gap-1.5"><History className="h-4 w-4 text-brand" />{hi ? "पुराने versions" : "Old versions"}</span>
        <ChevronDown className={`h-4 w-4 text-muted transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="border-t border-border p-3">
        {list === null ? <LoaderCircle className="mx-auto h-5 w-5 animate-spin text-muted" /> : list.length <= 1 && !msg ? <p className="text-xs text-muted">{hi ? "इस दिन का अभी एक ही poster बना है। Edit से नया बनाएँगे तो पुराना यहाँ रहेगा।" : "Only one poster made for this day so far. When you make a new one with Edit, the old one stays here."}</p> : (
          <div className="grid grid-cols-3 gap-2">
            {list.map((v) => (
              <button key={v.url} type="button" disabled={v.current || !!busy} onClick={() => void keep(v)} className={`relative overflow-hidden rounded-lg border text-left ${v.current ? "border-brand ring-2 ring-brand/40" : "border-border"}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={v.url} alt="" className="aspect-[4/5] w-full object-cover" loading="lazy" />
                <span className="block px-1.5 py-1 text-[10px] text-muted">{v.current ? (hi ? "✓ अभी वाला" : "✓ Current") : when(v.at)}</span>
                {busy === v.url && <span className="absolute inset-0 grid place-items-center bg-white/70"><LoaderCircle className="h-5 w-5 animate-spin" /></span>}
              </button>
            ))}
          </div>
        )}
        {msg && <p className="mt-2 text-[11px] text-muted">{msg}</p>}
        {list && list.length > 1 && <p className="mt-2 text-[11px] text-muted">{hi ? "किसी पर tap करें — वही आज का poster बन जाएगा। मुफ़्त।" : "Tap one — it becomes the day's poster. Free."}</p>}
      </div>}
    </div>
  );
}
