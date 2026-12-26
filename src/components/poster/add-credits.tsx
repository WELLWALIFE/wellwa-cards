"use client";
// "Credits kam hain" box with packs → Razorpay checkout → credits granted.
import { useEffect, useState } from "react";
import { LoaderCircle, Coins } from "lucide-react";
import { api } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { payPrefill } from "@/lib/pay-prefill";
type Rz = { open: () => void };
export function AddCredits({ need, have, onDone, bare = false }: { need?: number; have?: number; onDone?: () => void; /** inside a box that already says "Credits": the packs only, bigger */ bare?: boolean }) {
  const { lang } = useT(); const hi = lang !== "en";
  const [busy, setBusy] = useState<number | null>(null);
  const [msg, setMsg] = useState("");
  // The server decides the price list: subscribers get the cheaper packs.
  const [packs, setPacks] = useState<{ credits: number; price: string }[]>([]);
  const [subscribed, setSubscribed] = useState(true);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    api<{ subscribed?: boolean; packs?: { credits: number; paise: number }[] }>("/api/poster/pay/credits").then((r) => {
      if (!r.ok) { setFailed(true); return; }
      setSubscribed(!!r.data.subscribed);
      setPacks((r.data.packs ?? []).map((p) => ({ credits: p.credits, price: `₹${(p.paise / 100).toLocaleString("en-IN")}` })));
    }).catch(() => setFailed(true));
  }, []);
  async function buy(credits: number) {
    if (busy !== null) return;
    setBusy(credits); setMsg("");
    const o = await api<{ orderId?: string; amount?: number; currency?: string; keyId?: string; message?: string; error?: string }>("/api/poster/pay/credits", { method: "POST", json: { pack: credits } }).catch(() => null);
    if (!o) { setMsg(hi ? "Internet नहीं चल रहा। फिर से कोशिश करें।" : "No internet. Please try again."); setBusy(null); return; }
    if (!o.ok || !o.data.orderId) { setMsg(o.data.message || o.data.error || (hi ? "अभी payment नहीं हो पा रहा। फिर से कोशिश करें।" : "Payment is not working right now. Please try again.")); setBusy(null); return; }
    if (!document.querySelector('script[src*="checkout.razorpay.com"]')) { await new Promise<void>((res, rej) => { const s = document.createElement("script"); s.src = "https://checkout.razorpay.com/v1/checkout.js"; s.onload = () => res(); s.onerror = () => rej(new Error("load")); document.body.appendChild(s); }).catch(() => setMsg(hi ? "Payment page नहीं खुला।" : "Could not open the payment page.")); }
    const RZ = (window as unknown as { Razorpay?: new (o: Record<string, unknown>) => Rz }).Razorpay; if (!RZ) { setBusy(null); setMsg((m) => m || (hi ? "Payment page नहीं खुला।" : "Could not open the payment page.")); return; }
    new RZ({ key: o.data.keyId, amount: o.data.amount, currency: o.data.currency, prefill: payPrefill(), name: "Shubhora", description: `${credits} credits`, order_id: o.data.orderId, theme: { color: "#0e9e90" },
      handler: async (r: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
        // The money is already taken here: a dropped connection must end in the "tell support" message, not a stuck button.
        const v = await api<{ ok?: boolean; error?: string }>("/api/poster/pay/credits", { method: "POST", json: { pack: credits, orderId: r.razorpay_order_id, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature } })
          .catch(() => ({ ok: false, status: 0, data: {} as { ok?: boolean; error?: string } }));
        setBusy(null); setMsg(v.ok ? (hi ? `✅ ${credits} credits जुड़ गए` : `✅ ${credits} credits added`) : (v.data.error || (hi ? "Payment confirm नहीं हुआ। पैसे कटे हों तो support को बताएँ।" : "We could not confirm the payment. If money was taken from your account, please tell support."))); onDone?.();
      }, modal: { ondismiss: () => setBusy(null) } }).open();
  }
  const priceNote = subscribed ? (hi ? "Subscriber वाला दाम। Credits कभी ख़त्म नहीं होते।" : "Subscriber price. Credits never expire.") : (hi ? "आम दाम। Subscribers को हर credit क़रीब एक तिहाई सस्ता पड़ता है।" : "Normal price. Subscribers pay about one third less for each credit.");
  const whatsapp = <a href="https://wa.me/917665669888?text=Shubhora%20credits%20chahiye" className="block text-[11px] text-brand-ink">{hi ? "या WhatsApp पर credits लें →" : "or get credits on WhatsApp →"}</a>;
  if (bare) return (
    <div className="space-y-2">
      <p className="text-sm font-bold">{hi ? "Credits जोड़ें" : "Add credits"}</p>
      <div className="grid grid-cols-3 gap-2">
        {packs.length ? packs.map((p) => (
          <button key={p.credits} type="button" disabled={busy !== null} onClick={() => buy(p.credits)} className="min-h-[72px] rounded-2xl border border-brand/40 bg-brand-soft/50 px-1 py-2 text-center disabled:opacity-60">
            <span className="block text-lg font-extrabold leading-tight">{busy === p.credits ? <LoaderCircle className="mx-auto h-5 w-5 animate-spin" /> : p.credits}</span>
            <span className="mt-1 inline-block rounded-full grad-brand px-2.5 py-0.5 text-xs font-bold text-white">{p.price}</span>
          </button>
        )) : failed ? null : [0, 1, 2].map((i) => <span key={i} className="min-h-[72px] animate-pulse rounded-2xl bg-surface2" />)}
      </div>
      {failed && <p role="alert" className="text-xs text-danger">{hi ? "Pack अभी नहीं दिख पाए। Page फिर से खोलें, या WhatsApp पर लें।" : "The packs could not be shown now. Open this page again, or take them on WhatsApp."}</p>}
      {msg && <p role="status" className="text-xs font-semibold">{msg}</p>}
      {!failed && <p className="text-xs text-muted">{priceNote}</p>}
      {whatsapp}
    </div>
  );
  return (
    <div className="rounded-xl border border-brand bg-brand-soft/50 p-3 space-y-2">
      <p className="text-sm font-semibold flex items-center gap-1.5"><Coins className="h-4 w-4 text-brand" /> {need !== undefined && have !== undefined ? (hi ? `Credits कम हैं — चाहिए ${need}, हैं ${have}` : `Not enough credits — need ${need}, have ${have}`) : (hi ? "Credits जोड़ें" : "Add credits")}</p>
      <p className="text-[11px] text-muted">{priceNote}</p>
      <div className="grid grid-cols-3 gap-2">{packs.map((p) => <button key={p.credits} type="button" disabled={busy !== null} onClick={() => buy(p.credits)} className="rounded-lg bg-surface border border-border px-2 py-2 text-center disabled:opacity-60"><span className="block text-sm font-bold">{busy === p.credits ? <LoaderCircle className="h-4 w-4 animate-spin mx-auto" /> : p.credits}</span><span className="block text-[11px] text-muted">{p.price}</span></button>)}</div>
      {msg && <p className="text-xs">{msg}</p>}
      {whatsapp}
    </div>
  );
}
