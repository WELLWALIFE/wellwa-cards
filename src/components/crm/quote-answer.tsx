"use client";
// On the customer's quotation link: "Accept" or "No, thank you". The shop is told; the answer shows here afterwards.
import { useState } from "react";
import { confirmSheet } from "@/components/poster/confirm-sheet";

export function QuoteAnswer({ id, k, amount, answer, open }: { id: string; k: string; amount: string; answer: "yes" | "no" | ""; open: boolean }) {
  const [ans, setAns] = useState(answer);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function send(ok: boolean) {
    if (!(await confirmSheet(ok ? { title: `${amount} का कोटेशन मंज़ूर करें? / Accept this quotation of ${amount}?`, ok: "हाँ / Yes", cancel: "रहने दें / Cancel" } : { title: "मना करें? / Say no?", body: "दुकान को बता दिया जाएगा। / The shop will be told.", ok: "हाँ / Yes", cancel: "रहने दें / Cancel" }))) return;
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/q/answer", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, k, ok }) });
      const j = (await r.json().catch(() => ({}))) as { answer?: "yes" | "no"; error?: string };
      if (r.ok && j.answer) setAns(j.answer); else setErr(j.error || "नहीं हुआ। दोबारा कोशिश करें। / Could not save. Please try again.");
    } catch { setErr("इंटरनेट नहीं है। / No internet. Please try again."); }
    setBusy(false);
  }
  if (!open && !ans) return null;
  return (
    <section className="rounded-2xl bg-white p-4 shadow">
      {ans === "yes" && <p className="rounded-xl bg-emerald-50 p-2 text-center text-sm font-semibold text-emerald-800">✅ आपने ये कोटेशन मंज़ूर किया। दुकान आपसे बात करेगी। / You accepted this quotation. The shop will get in touch.</p>}
      {ans === "no" && <p className="rounded-xl bg-red-50 p-2 text-center text-sm font-semibold text-red-800">आपने मना किया। दुकान को बता दिया गया। / You said no. The shop has been told.</p>}
      {open && (
        <div className="mt-2 grid grid-cols-2 gap-2">
          {ans !== "yes" && <button type="button" disabled={busy} onClick={() => void send(true)} className={`rounded-xl bg-green-600 px-3 py-3 text-sm font-bold text-white disabled:opacity-60 ${ans ? "col-span-2" : ""}`}>✓ मंज़ूर है / Accept ({amount})</button>}
          {ans !== "no" && <button type="button" disabled={busy} onClick={() => void send(false)} className={`rounded-xl border border-neutral-300 px-3 py-3 text-sm font-bold text-neutral-800 disabled:opacity-60 ${ans ? "col-span-2" : ""}`}>{ans === "yes" ? "मन बदल गया / Changed my mind" : "✕ नहीं / No, thank you"}</button>}
        </div>
      )}
      {err && <p role="alert" className="mt-1 text-sm font-semibold text-red-600">{err}</p>}
    </section>
  );
}
