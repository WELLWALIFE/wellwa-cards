"use client";
// On the customer's repair link: "Approve the estimate" or "Do not repair". The shop is told; the answer shows here afterwards.
import { useState } from "react";
import { confirmSheet } from "@/components/poster/confirm-sheet";

export function EstimateAnswer({ id, t, amount, answer, open }: { id: string; t: string; amount: string; answer: "yes" | "no" | ""; open: boolean }) {
  const [ans, setAns] = useState(answer);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function send(ok: boolean) {
    // The app's own sheet, not the browser's box. This page speaks both languages at once, so the words carry both.
    if (!(await confirmSheet(ok
      ? { title: `${amount} का अंदाज़ मंज़ूर करें? / Approve the estimate of ${amount}?`, body: "दुकान को बता दिया जाएगा। / The shop will be told.", ok: "हाँ / Yes", cancel: "रहने दें / Cancel" }
      : { title: "रिपेयर न करवाएँ? / Do not repair?", body: "दुकान को बता दिया जाएगा। / The shop will be told.", ok: "रिपेयर न करें / Do not repair", cancel: "रहने दें / Cancel" }))) return;
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/mr/answer", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, t, ok }) });
      const j = (await r.json().catch(() => ({}))) as { answer?: "yes" | "no"; error?: string };
      if (r.ok && j.answer) setAns(j.answer); else setErr(j.error || "नहीं हुआ। दोबारा कोशिश करें। / Could not save. Please try again.");
    } catch { setErr("इंटरनेट नहीं है। / No internet. Please try again."); }
    setBusy(false);
  }
  if (!open && !ans) return null;
  return (
    <section className="rounded-2xl bg-white p-4 shadow">
      {ans === "yes" && <p className="rounded-xl bg-emerald-50 p-2 text-center text-sm font-semibold text-emerald-800">✅ आपने {amount} का अंदाज़ मंज़ूर किया। / You approved the estimate of {amount}.</p>}
      {ans === "no" && <p className="rounded-xl bg-red-50 p-2 text-center text-sm font-semibold text-red-800">आपने रिपेयर के लिए मना किया। दुकान आपसे बात करेगी। / You said no to the repair. The shop will talk to you.</p>}
      {open && !ans && <p className="text-center text-sm font-semibold">अंदाज़ {amount} — क्या रिपेयर करें? / Estimate {amount} — shall we repair it?</p>}
      {open && (
        <div className="mt-2 grid grid-cols-2 gap-2">
          {ans !== "yes" && <button type="button" disabled={busy} onClick={() => void send(true)} className={`rounded-xl bg-green-600 px-3 py-3 text-sm font-bold text-white disabled:opacity-60 ${ans ? "col-span-2" : ""}`}>✓ हाँ, रिपेयर करें / Yes, repair it</button>}
          {ans !== "no" && <button type="button" disabled={busy} onClick={() => void send(false)} className={`rounded-xl border border-neutral-300 px-3 py-3 text-sm font-bold text-neutral-800 disabled:opacity-60 ${ans ? "col-span-2" : ""}`}>{ans === "yes" ? "मन बदल गया — रिपेयर न करें / Changed my mind — do not repair" : "✕ नहीं, रिपेयर न करें / No, do not repair"}</button>}
        </div>
      )}
      {err && <p role="alert" className="mt-1 text-sm font-semibold text-red-600">{err}</p>}
    </section>
  );
}
