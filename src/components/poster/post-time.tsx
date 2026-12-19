"use client";
// "When should the daily post go?" (owner, 19 Dec 2026): Facebook / Instagram / Google at 4 AM, 9 AM, 1 PM or 7 PM.
// WhatsApp Status always goes at 4 AM (seen first thing in the morning).
import { useEffect, useState } from "react";
import { Clock, Check } from "lucide-react";
import { api } from "@/lib/poster-client";

const SLOTS = [["early", "सुबह 4 बजे", "4 AM"], ["morning", "सुबह 9 बजे", "9 AM"], ["afternoon", "दोपहर 1 बजे", "1 PM"], ["evening", "शाम 7 बजे", "7 PM"]] as const;

export function PostTime({ hi }: { hi: boolean }) {
  const [slot, setSlot] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  useEffect(() => { api<{ slot?: string }>("/api/social/post-time").then((r) => setSlot(r.ok ? r.data.slot ?? "early" : "early")).catch(() => setSlot("early")); }, []);
  async function pick(s: string) {
    const before = slot; setSlot(s); setMsg("");
    const r = await api<{ ok?: boolean; error?: string }>("/api/social/post-time", { method: "POST", json: { slot: s } }).catch(() => null);
    if (r?.ok) setMsg(hi ? "Save हो गया ✓" : "Saved ✓"); else { setSlot(before); setMsg(hi ? "Save नहीं हुआ। फिर से कोशिश करें।" : "Could not save. Please try again."); }
  }
  if (slot === null) return null;
  return (
    <div className="rounded-xl border border-border p-3 space-y-2">
      <p className="flex items-center gap-1.5 text-sm font-semibold"><Clock className="h-4 w-4 text-brand" />{hi ? "Facebook, Instagram और Google पर post कब जाए?" : "When should the post go to Facebook, Instagram and Google?"}</p>
      <div className="grid grid-cols-4 gap-1.5">
        {SLOTS.map(([k, h, e]) => (
          <button key={k} type="button" onClick={() => void pick(k)} className={`rounded-lg border px-2 py-2 text-xs ${slot === k ? "border-brand bg-brand-soft font-semibold text-brand-ink" : "border-border text-muted"}`}>{slot === k && <Check className="mr-0.5 inline h-3 w-3" />}{hi ? h : e}</button>
        ))}
      </div>
      <p className="text-[11px] text-muted">{msg || (hi ? "ज़्यादातर लोग सुबह 9 या शाम 7 बजे phone देखते हैं। WhatsApp Status हमेशा सुबह 4 बजे जाता है।" : "Most people check their phone at 9 AM or 7 PM. WhatsApp Status always goes at 4 AM.")}</p>
    </div>
  );
}
