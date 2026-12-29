"use client";
// On the customer's estimate link: type your name, tick "I accept" → it becomes a bill, the shop is told, and the bill opens (to pay).
// The name, the time and the address it came from are kept with the estimate (lib/estimate-sign.ts) — an e-sign.
import { useState } from "react";

export function AcceptEstimate({ id, t, amount }: { id: string; t: string; amount: string }) {
  const [name, setName] = useState("");
  const [tick, setTick] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const ready = name.trim().length >= 2 && tick;
  async function go() {
    if (!ready) { setErr("Type your name and tick \"I accept\"."); return; }
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/mb/accept", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, t, name: name.trim() }) });
      const j = (await r.json().catch(() => ({}))) as { url?: string; error?: string };
      if (r.ok && j.url) { location.href = j.url; return; }
      setErr(j.error || "Could not confirm. Please try again.");
    } catch { setErr("No internet. Please try again."); }
    setBusy(false);
  }
  return (
    <div className="space-y-2 text-left">
      <label className="block text-sm font-semibold">Your name<input className="mt-1 w-full rounded-xl border border-neutral-300 px-3 py-2.5 text-base" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="As it should stand on the bill" autoComplete="name" /></label>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={tick} onChange={(e) => setTick(e.target.checked)} /><span>I have read this estimate of <b>{amount}</b> and I accept it. My name, the time and my device&apos;s address are kept with it as my signature.</span></label>
      <button type="button" onClick={() => void go()} disabled={busy || !ready} className="w-full rounded-xl bg-green-600 px-4 py-3 text-base font-bold text-white disabled:opacity-50">{busy ? "Confirming…" : "✓ I accept"}</button>
      <p className="text-xs text-neutral-500">This confirms your order with the shop. You can pay on the next screen.</p>
      {err && <p role="alert" className="text-sm font-semibold text-red-600">{err}</p>}
    </div>
  );
}
