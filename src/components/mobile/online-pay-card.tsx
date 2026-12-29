"use client";
// Settings → "Online payment": the owner connects their OWN Razorpay account (Key ID + Key Secret). Then every bill link with money
// due has a "Pay online" button; the money goes straight to their Razorpay. Only the owner sees this card.
// The same account can take payment in the cart of their website (28 Dec 2026): one switch for each website, off until the owner taps it.
import Link from "next/link";
import { useEffect, useState } from "react";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { LoaderCircle } from "lucide-react";
import { api } from "@/lib/poster-client";
import type { CartSite } from "@/lib/shop-pay-server";
import { couponsFromText, couponsToText, deliverySay, type CartRules } from "@/lib/cart-rules";

type St = { connected: boolean; keyId: string; test: boolean; owner: boolean; /** the customer may pay a part of a bill on its link */ part?: boolean; /** null: nothing to switch (no account yet, or not read) */ carts?: CartSite[] | null; /** coupon and delivery rules by website id (migration 0155); null = not switched on yet */ rules?: Record<string, CartRules | null> | null; error?: string };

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
      if (r.ok) { setSt(r.data); setF({ keyId: "", keySecret: "" }); setNote({ ok: true, t: `${T("✅ Connected. Bill links now show \"Pay online\".", "✅ जुड़ गया। अब बिल के लिंक पर \"Pay online\" दिखेगा।")}${r.data.carts?.length ? T(" Your website's cart has its own switch here.", " Website के cart का switch भी यहीं है।") : ""}` }); }
      else setNote({ ok: false, t: r.data?.error || T("Could not save.", "Save नहीं हुआ।") });
    } catch { setNote({ ok: false, t: T("No internet.", "इंटरनेट नहीं है।") }); }
    setBusy(false);
  }
  async function remove() {
    if (!(await confirmSheet({ title: T("Remove your Razorpay keys?", "Razorpay keys हटाएँ?"), body: st?.carts?.some((c) => c.on)
      ? T("Bill links and your website's cart will stop showing \"Pay online\". You can add the keys again later.", "बिल के लिंक और website के cart, दोनों से \"Pay online\" हट जाएगा। आप keys बाद में फिर से डाल सकते हैं।")
      : T("Bill links will stop showing \"Pay online\". You can add the keys again later.", "बिल के लिंक पर \"Pay online\" बंद हो जाएगा। आप keys बाद में फिर से डाल सकते हैं।"), ok: T("Remove", "हटाएँ"), danger: true, hi }))) return;
    setBusy(true); setNote(null);
    try {
      const r = await api<St>(`/api/mobile/online-pay${q}`, { method: "DELETE" });
      if (r.ok) { setSt(r.data); setNote({ ok: true, t: T("Removed.", "हटा दिया।") }); } else setNote({ ok: false, t: r.data?.error || T("Could not remove.", "नहीं हटा।") });
    } catch { setNote({ ok: false, t: T("No internet.", "इंटरनेट नहीं है।") }); }
    setBusy(false);
  }
  async function setPart(on: boolean) {
    setBusy(true); setNote(null);
    try {
      const r = await api<St>("/api/mobile/online-pay", { method: "PUT", json: { as: asParam || undefined, part: on } });
      if (r.ok) setSt(r.data); else setNote({ ok: false, t: r.data?.error || T("Could not save.", "Save नहीं हुआ।") });
    } catch { setNote({ ok: false, t: T("No internet.", "इंटरनेट नहीं है।") }); }
    setBusy(false);
  }
  async function setRules(c: CartSite, rules: CartRules) {
    setBusy(true); setNote(null);
    try {
      const r = await api<St>("/api/mobile/online-pay", { method: "PUT", json: { as: asParam || undefined, rules: { id: c.id, rules } } });
      if (r.ok) { setSt(r.data); setNote({ ok: true, t: T("Saved. The cart shows it from now on.", "Save हो गया। Cart में अब यही दिखेगा।") }); } else setNote({ ok: false, t: r.data?.error || T("Could not save.", "Save नहीं हुआ।") });
    } catch { setNote({ ok: false, t: T("No internet.", "इंटरनेट नहीं है।") }); }
    setBusy(false);
  }
  async function setCart(c: CartSite, on: boolean) {
    setBusy(true); setNote(null);
    try {
      const r = await api<St>("/api/mobile/online-pay", { method: "PUT", json: { as: asParam || undefined, cart: { id: c.id, on } } });
      if (r.ok) setSt(r.data); else setNote({ ok: false, t: r.data?.error || T("Could not save.", "Save नहीं हुआ।") });
    } catch { setNote({ ok: false, t: T("No internet.", "इंटरनेट नहीं है।") }); }
    setBusy(false);
  }

  return (
    <section className="space-y-3 rounded-2xl border border-border bg-surface p-3">
      <h2 className="text-sm font-bold">{T("Online payment (your own Razorpay)", "Online payment (आपका अपना Razorpay)")}</h2>
      <p className="text-[12px] text-muted">{T(
        "Connect your own Razorpay account. Your customer then pays a bill by card, UPI or netbanking from the bill link, and in your website's cart too if you switch that on. The money goes straight to your Razorpay account. Shubhora does not hold your money and takes nothing from it.",
        "अपना Razorpay account जोड़ें। फिर ग्राहक बिल के लिंक से card, UPI या netbanking से पैसा देगा, और आप चाहें तो website के cart में भी। पैसा सीधा आपके Razorpay account में जाएगा। Shubhora आपका पैसा नहीं रखता और उसमें से कुछ नहीं लेता।")}</p>
      {st.connected ? (
        <div className="space-y-2">
          <p className="rounded-xl bg-bg px-3 py-2 text-sm">✅ {T("Connected", "जुड़ा है")}: <b className="font-mono">{st.keyId}</b>{st.test && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">{T("TEST keys — no real money", "TEST keys — असली पैसा नहीं")}</span>}</p>
          <label className="flex items-start gap-2 rounded-xl bg-bg px-3 py-2 text-sm"><input type="checkbox" className="mt-1" disabled={busy} checked={st.part === true} onChange={(e) => void setPart(e.target.checked)} /><span>{T("A part may be paid", "थोड़ा-थोड़ा भी भर सकते हैं")} <span className="text-[12px] text-muted">{T("— on the bill link the customer picks an amount (₹1 and up); each part is written on the bill, the rest stays due. Off = the whole balance in one go.", "— बिल के लिंक पर ग्राहक रक़म चुनता है (₹1 से); हर हिस्सा बिल पर लिखता है, बाक़ी उधार रहता है। बंद = पूरा बाक़ी एक बार में।")}</span></span></label>
          {(st.carts ?? []).map((c) => <div key={c.id} className="space-y-2"><CartSwitch c={c} hi={hi} test={st.test} busy={busy} named={st.carts!.length > 1} onSet={(on) => void setCart(c, on)} />{c.cart && st.rules !== undefined && <RulesBox hi={hi} busy={busy} on={st.rules !== null} rules={st.rules?.[c.id] ?? null} onSave={(r) => void setRules(c, r)} />}</div>)}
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

/** One website: "Pay online" in its cart, on or off, and in one line what it does or what is still missing. */
function CartSwitch({ c, hi, test, busy, named, onSet }: { c: CartSite; hi: boolean; test: boolean; busy: boolean; named: boolean; onSet: (on: boolean) => void }) {
  const T = (en: string, h: string) => (hi ? h : en);
  // The owner can take the cart itself off the website later (Website edit); then the button is not there either, and one tap brings both back.
  const on = c.on && c.cart, names = c.cannot.join(", ");
  const miss: { t: string; href?: string; go?: string } | null =
    !c.live ? { t: T("This website is not live yet.", "यह website अभी live नहीं है।") }
    : !c.premium ? { t: T("The cart is a part of the Premium designs.", "Cart, Premium design वाली website में होता है।"), href: "/poster/site/choose?all=1", go: T("See the designs", "Design देखें") }
    : !c.wa ? { t: T("The cart needs your WhatsApp number.", "Cart के लिए आपका WhatsApp नंबर चाहिए।"), href: "/poster/onboard?step=you&back=/poster/mobile/settings", go: T("Add it", "नंबर डालें") }
    : !c.can ? { t: T("No product has a fixed price yet; only those can be paid for.", "अभी किसी product का पक्का दाम नहीं लिखा है; payment उन्हीं का हो सकता है।"), href: "/poster/products", go: T("Write the prices", "दाम लिखें") } : null;
  return (
    <div className="rounded-xl border border-border px-3 py-2">
      <button type="button" role="switch" aria-checked={on} disabled={busy || (!!miss && !on)} onClick={() => onSet(!on)} className="flex min-h-[52px] w-full items-center justify-between gap-3 text-left disabled:opacity-60">
        <span className="min-w-0">
          <span className="block text-sm font-semibold">{T("“Pay online” in the website's cart", "Website के cart में “Pay online”")}</span>
          <span className="block break-words text-[12px] text-muted">{named ? `${c.name} · ${c.address}` : c.address}</span>
        </span>
        <span aria-hidden="true" className={`relative h-7 w-12 shrink-0 rounded-full transition ${on ? "bg-brand" : "bg-border"}`}><span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${on ? "left-[22px]" : "left-0.5"}`} /></span>
      </button>
      {miss && <p className="pb-1 text-[13px] text-muted">{miss.t} {miss.href && <Link href={miss.href} className="font-semibold text-brand underline">{miss.go}</Link>}</p>}
      {!miss && !on && <p className="pb-1 text-[13px] text-muted">{c.cart
        ? T("The button comes under “Send order on WhatsApp”; that one stays.", "यह button “WhatsApp पर ऑर्डर भेजें” के नीचे आएगा; वह भी रहेगा।")
        : T("The order cart is switched on with it: a “+” on every product with a price.", "साथ में order cart भी चालू होगा: दाम वाले हर product पर “+”।")}</p>}
      {on && <p className="pb-1 text-[13px] text-muted">{T(
        `${c.can} ${c.can === 1 ? "product" : "products"} can be paid for. A paid order comes to your CRM marked “paid-online”, and your phone tells you.`,
        `${c.can} product का payment हो सकता है। पैसा मिले ऑर्डर CRM में “paid-online” निशान के साथ आते हैं, और फ़ोन पर सूचना आती है।`)}
        {names && ` ${T(`Not these (no fixed price, or sold out): ${names}.`, `इनका नहीं (पक्का दाम नहीं, या खत्म): ${names}।`)}`}</p>}
      {on && test && <p className="pb-1 text-[13px] font-semibold text-danger">{T("These are TEST keys: visitors see the button, but no real money comes. Put your live keys.", "ये TEST keys हैं: ग्राहक को button दिखेगा, पर असली पैसा नहीं आएगा। अपनी live keys डालें।")}</p>}
    </div>
  );
}

/** Coupon codes and delivery charges of one website's cart (lib/cart-rules.ts; Dukaan's best). Shown under the cart switch; what is saved
 *  reaches the website's cart and its WhatsApp order text. The online payment keeps charging the items alone. */
function RulesBox({ hi, busy, on, rules, onSave }: { hi: boolean; busy: boolean; on: boolean; rules: CartRules | null; onSave: (r: CartRules) => void }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const [open, setOpen] = useState(false);
  const [codes, setCodes] = useState(couponsToText(rules?.coupons ?? []));
  const [charge, setCharge] = useState(rules?.delivery?.charge ? String(rules.delivery.charge) : "");
  const [free, setFree] = useState(rules?.delivery?.free ? String(rules.delivery.free) : "");
  const [pins, setPins] = useState((rules?.delivery?.pincodes ?? []).join(", "));
  const [dnote, setDnote] = useState(rules?.delivery?.note ?? "");
  const draft: CartRules = { coupons: couponsFromText(codes), delivery: { charge: Number(charge) || 0, free: Number(free) || 0, pincodes: pins.split(/[\s,]+/).filter(Boolean), note: dnote.trim() } };
  const has = (rules?.coupons.length ?? 0) > 0 || !!rules?.delivery;
  if (!on) return <p className="text-[11px] text-muted">{T("Coupons and delivery charges: not switched on yet.", "Coupon और delivery charge: अभी चालू नहीं।")}</p>;
  return (
    <div className="rounded-xl border border-border px-3 py-2 text-[12px]">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center justify-between font-semibold"><span>🎟️ {T("Coupons and delivery", "Coupon और delivery")}{has ? "" : ` · ${T("none yet", "अभी कोई नहीं")}`}</span><span className="text-muted">{open ? "▴" : "▾"}</span></button>
      {!open && has && <p className="mt-1 text-muted">{(rules?.coupons ?? []).map((c) => c.code).join(", ")}{rules?.delivery ? ` · ${deliverySay(rules.delivery, hi)}` : ""}</p>}
      {open && <div className="mt-2 space-y-2">
        <label className="block"><span className="text-muted">{T("Coupon codes — one a line: CODE 10% min 500 till 2027-01-31 max 200, or CODE ₹50", "Coupon code — हर line में एक: CODE 10% min 500 till 2027-01-31 max 200, या CODE ₹50")}</span><textarea value={codes} onChange={(e) => setCodes(e.target.value)} rows={3} className="mt-1 w-full rounded-lg border border-border bg-bg px-2 py-1.5 font-mono text-[12px]" /></label>
        {codes.trim() && <p className="text-muted">{draft.coupons.length ? `${T("Understood", "समझे")}: ${draft.coupons.map((c) => c.code).join(", ")}` : T("No line is understood yet.", "अभी कोई line समझ नहीं आई।")}</p>}
        <div className="grid grid-cols-2 gap-2">
          <label className="block"><span className="text-muted">{T("Delivery charge ₹ (0 = free)", "Delivery charge ₹ (0 = free)")}</span><input value={charge} inputMode="numeric" onChange={(e) => setCharge(e.target.value)} className="mt-1 w-full rounded-lg border border-border bg-bg px-2 py-1.5" /></label>
          <label className="block"><span className="text-muted">{T("Free above ₹", "इतने से ऊपर free ₹")}</span><input value={free} inputMode="numeric" onChange={(e) => setFree(e.target.value)} className="mt-1 w-full rounded-lg border border-border bg-bg px-2 py-1.5" /></label>
        </div>
        <label className="block"><span className="text-muted">{T("Pincodes served (optional, comma-separated)", "किन pincode में delivery (वैकल्पिक, comma से)")}</span><input value={pins} onChange={(e) => setPins(e.target.value)} className="mt-1 w-full rounded-lg border border-border bg-bg px-2 py-1.5" /></label>
        <label className="block"><span className="text-muted">{T("A line under the total (optional)", "कुल के नीचे एक line (वैकल्पिक)")}</span><input value={dnote} maxLength={120} onChange={(e) => setDnote(e.target.value)} placeholder={T("Delivered in 2 days", "2 दिन में delivery")} className="mt-1 w-full rounded-lg border border-border bg-bg px-2 py-1.5" /></label>
        <p className="text-muted">{T("The online payment charges the items alone; delivery and the coupon are settled with the customer on WhatsApp.", "Online payment में सिर्फ़ सामान का पैसा लगता है; delivery और coupon ग्राहक से WhatsApp पर तय होते हैं।")}</p>
        <button type="button" disabled={busy} onClick={() => onSave(draft)} className="rounded-xl bg-brand px-3 py-2 font-semibold text-white disabled:opacity-50">{busy ? <LoaderCircle className="inline h-4 w-4 animate-spin" /> : T("Save", "Save")}</button>
      </div>}
    </div>
  );
}
