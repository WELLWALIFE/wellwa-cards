"use client";
// On the customer's estimate link: "Accept this estimate" → it becomes a bill, the shop is told, and the bill opens (to pay).
import { useState } from "react";

export function AcceptEstimate({ id, t, amount }: { id: string; t: string; amount: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function go() {
    if (!window.confirm(`Accept this estimate of ${amount}? The shop will be told and your bill will be made.`)) return;
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/mb/accept", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, t }) });
      const j = (await r.json().catch(() => ({}))) as { url?: string; error?: string };
      if (r.ok && j.url) { location.href = j.url; return; }
      setErr(j.error || "Could not confirm. Please try again.");
    } catch { setErr("No internet. Please try again."); }
    setBusy(false);
  }
  return (
    <div>
      <button type="button" onClick={() => void go()} disabled={busy} className="w-full rounded-xl bg-green-600 px-4 py-3 text-base font-bold text-white disabled:opacity-60">{busy ? "Confirming…" : `✓ Accept this estimate (${amount})`}</button>
      <p className="mt-1 text-xs text-neutral-500">One tap confirms your order with the shop. You can pay on the next screen.</p>
      {err && <p role="alert" className="mt-1 text-sm font-semibold text-red-600">{err}</p>}
    </div>
  );
}
