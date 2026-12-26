"use client";
// Settings → "Online payment": the owner connects their OWN Razorpay account (Key ID + Key Secret). Then every bill link with money
// due has a "Pay online" button; the money goes straight to their Razorpay. Only the owner sees this card.
import { useEffect, useState } from "react";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { LoaderCircle } from "lucide-react";
import { api } from "@/lib/poster-client";

type St = { connected: boolean; keyId: string; test: boolean; owner: boolean; error?: string };

export function OnlinePayCard({ hi, asParam }: { hi: boolean; asParam: string }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const [st, setSt] = useState<St | null>(null);
  const [f, setF] = useState({ keyId: "", keySecret: "" });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; t: string } | null>(null);
  const q = asParam ? `?as=${encodeURIComponent(asParam)}` : "";
  useEffect(() => { api<St>(`/api/mobile/online-pay${q}`, { fresh: true }).then((r) => { if (r.ok) setSt(r.data); }).catch(() => undefined); }, [q]);
  if (!st || !st.owner) return null;
  const inp = "mt-1 w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm font-mono";
  const lab = "block text-[12px] font-semibold text-muted";

  async function save() {
    setBusy(true); setNote(null);
    try {
      const r = await api<St>("/api/mobile/online-pay", { method: "PUT", json: { as: asParam || undefined, keyId: f.keyId.trim(), keySecret: f.keySecret.trim() } });
      if (r.ok) { setSt(r.data); setF({ keyId: "", keySecret: "" }); setNote({ ok: true, t: T("✅ Connected. Bill links now show \"Pay online\".", "✅ जुड़ गया। अब बिल के लिंक पर \"Pay online\" दिखेगा।") }); }
      else setNote({ ok: false, t: r.data?.error || T("Could not save.", "Save नहीं हुआ।") });
    } catch { setNote({ ok: false, t: T("No internet.", "इंटरनेट नहीं है।") }); }
    setBusy(false);
  }
  async function remove() {
    if (!(await confirmSheet({ title: T("Remove your Razorpay keys?", "Razorpay keys हटाएँ?"), body: T("Bill links will stop showing \"Pay online\". You can add the keys again later.", "बिल के लिंक पर \"Pay online\" बंद हो जाएगा। आप keys बाद में फिर से डाल सकते हैं।"), ok: T("Remove", "हटाएँ"), danger: true, hi }))) return;
    setBusy(true); setNote(null);
    try {
      const r = await api<St>(`/api/mobile/online-pay${q}`, { method: "DELETE" });
      if (r.ok) { setSt(r.data); setNote({ ok: true, t: T("Removed.", "हटा दिया।") }); } else setNote({ ok: false, t: r.data?.error || T("Could not remove.", "नहीं हटा।") });
    } catch { setNote({ ok: false, t: T("No internet.", "इंटरनेट नहीं है।") }); }
    setBusy(false);
  }

  return (
    <section className="space-y-3 rounded-2xl border border-border bg-surface p-3">
      <h2 className="text-sm font-bold">{T("Online payment (your own Razorpay)", "Online payment (आपका अपना Razorpay)")}</h2>
      <p className="text-[12px] text-muted">{T(
        "Connect your own Razorpay account. Your customer then pays a bill by card, UPI or netbanking from the bill link, and the money goes straight to your Razorpay account. Shubhora does not hold your money and takes nothing from it.",
        "अपना Razorpay account जोड़ें। फिर ग्राहक बिल के लिंक से card, UPI या netbanking से पैसा देगा, और पैसा सीधा आपके Razorpay account में जाएगा। Shubhora आपका पैसा नहीं रखता और उसमें से कुछ नहीं लेता।")}</p>
      {st.connected ? (
        <div className="space-y-2">
          <p className="rounded-xl bg-bg px-3 py-2 text-sm">✅ {T("Connected", "जुड़ा है")}: <b className="font-mono">{st.keyId}</b>{st.test && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">{T("TEST keys — no real money", "TEST keys — असली पैसा नहीं")}</span>}</p>
          <button type="button" disabled={busy} onClick={() => void remove()} className="rounded-xl border border-border px-3 py-2 text-sm font-semibold text-danger disabled:opacity-50">{T("Remove", "हटाएँ")}</button>
        </div>
      ) : (
        <div className="space-y-3">
          <ol className="list-decimal space-y-0.5 pl-5 text-[12px] text-muted">
            <li>{T("Open razorpay.com and log in to your own account (make one if you have none; Razorpay asks for your KYC).", "razorpay.com खोलकर अपने account में login करें (न हो तो बनाएँ; Razorpay आपका KYC माँगता है)।")}</li>
            <li>{T("Account & Settings → API Keys → Generate Key.", "Account & Settings → API Keys → Generate Key।")}</li>
            <li>{T("Copy the Key ID and the Key Secret and paste them here.", "Key ID और Key Secret कॉपी करके यहाँ paste करें।")}</li>
          </ol>
          <label className={lab}>Key ID<input className={inp} autoComplete="off" placeholder="rzp_live_…" value={f.keyId} onChange={(e) => setF({ ...f, keyId: e.target.value })} /></label>
          <label className={lab}>Key Secret<input className={inp} type="password" autoComplete="new-password" value={f.keySecret} onChange={(e) => setF({ ...f, keySecret: e.target.value })} /></label>
          <button type="button" disabled={busy || !f.keyId.trim() || !f.keySecret.trim()} onClick={() => void save()} className="inline-flex items-center gap-2 rounded-xl grad-brand px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy && <LoaderCircle className="h-4 w-4 animate-spin" />}{T("Check and connect", "जाँचकर जोड़ें")}</button>
          <p className="text-[11px] text-muted">{T("The Key Secret is kept locked and is never shown again. Razorpay's own charges on each payment apply, as on your Razorpay account.", "Key Secret ताले में रहता है और दोबारा नहीं दिखता। हर payment पर Razorpay के अपने charges लगते हैं, जैसे आपके Razorpay account में तय हैं।")}</p>
        </div>
      )}
      {note && <p className={`text-sm font-semibold ${note.ok ? "text-good" : "text-danger"}`}>{note.t}</p>}
    </section>
  );
}
