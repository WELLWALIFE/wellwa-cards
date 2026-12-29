"use client";
// "Catalogue and orders on WhatsApp" (WhatsApp settings; api/wa-catalogue, lib/wa-catalogue.ts). Off for every shop until the owner
// switches it on here. Needs products; the payment link needs the shop's Razorpay keys (Bills & accounts → Settings → Online payment).
import { useEffect, useState } from "react";
import { LoaderCircle, ShoppingBag } from "lucide-react";
import { api } from "@/lib/poster-client";

type State = { settings: { on: boolean; catalogId: string; payConfig: string }; products: number; payable: number; razorpay: boolean; cloud: boolean };

export function WaCatalogueSwitch() {
  const [s, setS] = useState<State | null | "none">(null);
  const [more, setMore] = useState(false);
  const [f, setF] = useState({ catalogId: "", payConfig: "" });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const load = async (fresh = false) => {
    const r = await api<State & { error?: string }>("/api/wa-catalogue", { fresh });
    if (r.ok) { setS(r.data); setF({ catalogId: r.data.settings.catalogId, payConfig: r.data.settings.payConfig }); } else setS("none");
  };
  useEffect(() => { void load(); }, []);
  async function save(patch: Record<string, unknown>) {
    setBusy(true); setMsg(null);
    const r = await api<State & { error?: string }>("/api/wa-catalogue", { method: "PUT", json: patch });
    setBusy(false);
    if (!r.ok) { setMsg({ ok: false, text: r.data?.error || "Could not save. Please try again." }); return; }
    setS(r.data); setF({ catalogId: r.data.settings.catalogId, payConfig: r.data.settings.payConfig });
    setMsg({ ok: true, text: "Saved ✓" });
  }
  if (s === null) return <div className="rounded-2xl border border-border bg-surface p-4 text-xs text-muted">Loading…</div>;
  const st = s === "none" ? null : s;
  return (
    <section className="space-y-3 rounded-2xl border border-border bg-surface p-4 shadow-card">
      <div className="flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-surface2 text-brand"><ShoppingBag className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold">Catalogue and orders on WhatsApp</h3>
          <p className="mt-0.5 text-xs text-muted">Your products as a tap-list in the chat. The customer picks, gets the bill and a payment link of <b>your own</b> Razorpay account, and the paid order lands in Bills &amp; accounts like a website order. Works on the Business API number; the QR number sends the list as text.</p>
        </div>
        {st && <label className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold"><input type="checkbox" checked={st.settings.on} disabled={busy} onChange={(e) => save({ on: e.target.checked })} /> {st.settings.on ? "ON" : "OFF"}</label>}
      </div>
      {!st ? <p className="text-xs text-danger">Your settings could not be read just now. Please reload in a moment.</p> : (
        <>
          <div className="grid grid-cols-2 gap-2 text-xs text-muted sm:grid-cols-4">
            <div>Products: <b className="text-ink">{st.products}</b></div>
            <div>With a fixed price: <b className="text-ink">{st.payable}</b></div>
            <div>Razorpay keys: <b className={st.razorpay ? "text-good" : "text-lead"}>{st.razorpay ? "set ✓" : "not set"}</b></div>
            <div>Number: <b className="text-ink">{st.cloud ? "Business API" : "QR (text list)"}</b></div>
          </div>
          {!st.products && <p className="text-xs text-lead">Add your products first (Create → Products), or items with a price in Bills &amp; accounts.</p>}
          {st.settings.on && !st.razorpay && <p className="text-xs text-lead">Without Razorpay keys the customer gets the list and the order is noted for you, but no payment link. Add the keys in Bills &amp; accounts → Settings → Online payment.</p>}
          <button type="button" onClick={() => setMore(!more)} className="text-xs text-muted underline">{more ? "Hide" : "Meta catalog and WhatsApp Payments (optional)"}</button>
          {more && (
            <div className="space-y-2 rounded-xl border border-border bg-surface2/40 p-3 text-xs">
              <label className="block text-muted">Meta catalog ID (Commerce Manager → your catalog → Settings). With it the customer also gets Meta&apos;s own catalogue with photos; the number must be connected to that catalog in WhatsApp Manager.
                <input value={f.catalogId} onChange={(e) => setF({ ...f, catalogId: e.target.value })} inputMode="numeric" placeholder="e.g. 1234567890123456" className="mt-1 w-full rounded-lg border border-border bg-surface px-2 py-1.5 text-sm text-ink" /></label>
              <label className="block text-muted">WhatsApp Payments (India) — Razorpay configuration name (Meta Business Suite → WhatsApp Manager → Payment configurations). With it the bill can be paid inside WhatsApp too; Meta must have approved it.
                <input value={f.payConfig} onChange={(e) => setF({ ...f, payConfig: e.target.value })} placeholder="e.g. shop_razorpay" className="mt-1 w-full rounded-lg border border-border bg-surface px-2 py-1.5 text-sm text-ink" /></label>
              <button type="button" disabled={busy} onClick={() => save({ catalogId: f.catalogId, payConfig: f.payConfig })} className="rounded-lg border border-brand px-3 py-1.5 font-semibold text-brand-ink disabled:opacity-50">{busy ? <LoaderCircle className="inline h-4 w-4 animate-spin" /> : "Save"}</button>
            </div>
          )}
          {msg && <p role={msg.ok ? "status" : "alert"} className={`text-xs ${msg.ok ? "text-good" : "text-danger"}`}>{msg.text}</p>}
        </>
      )}
    </section>
  );
}
