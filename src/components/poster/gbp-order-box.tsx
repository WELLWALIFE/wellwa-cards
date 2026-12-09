"use client";
// "Make my Google Profile" on the Google screen (owner, 9 Dec 2026): for an owner who has no Google Business Profile. The details come
// from their card (shown, nothing to type again), they type the Gmail that will own it, tick that Google's verification is theirs, and
// pay ₹499; Shubhora's team makes it (Super Admin → Leads). After the payment the box says what happens next and what is theirs to do.
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, LoaderCircle, MapPin } from "lucide-react";
import { api } from "@/lib/poster-client";
import { rupeesOf } from "@/lib/payments";
import { GBP_WE_DO, GBP_YOU_DO, isEmail } from "@/lib/gbp-order";

type Prefill = { business: string; owner: string; category: string; city: string; phone: string; whatsapp: string; email: string; map: string; about: string; card: string; cardUrl: string; photos: number };
type State = { stage: "none" | "pay" | "paid"; code: string | null; paidAt: string | null; gmail: string; prefill: Prefill | null; amount: number; manager: string };

const inputCls = "w-full rounded-xl border border-border bg-surface2/50 px-3 py-2 text-sm outline-none focus:border-brand";

export function GbpOrderBox({ hi }: { hi: boolean }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const router = useRouter();
  const [s, setS] = useState<State | null>(null);
  const [open, setOpen] = useState(false);
  const [gmail, setGmail] = useState("");
  const [address, setAddress] = useState("");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const r = await api<State>("/api/google/make-profile", { fresh: true }).catch(() => null);
    if (r?.ok) { setS(r.data); if (r.data.gmail) setGmail((g) => g || r.data.gmail); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function pay() {
    setErr("");
    if (!isEmail(gmail)) { setErr(T("Type the Gmail the profile should be made on.", "वो Gmail लिखें जिस पर profile बनानी है।")); return; }
    if (!agree) { setErr(T("Please tick the line above the button.", "बटन के ऊपर वाली लाइन पर ✓ लगाएँ।")); return; }
    setBusy(true);
    const r = await api<{ code?: string; error?: string; already?: boolean }>("/api/google/make-profile", { method: "POST", json: { gmail, address, agree } }).catch(() => null);
    setBusy(false);
    if (r?.data?.already) { void load(); return; }
    if (!r?.ok || !r.data.code) { setErr(r?.data?.error || T("Could not start the payment. Please try again.", "Payment शुरू नहीं हुआ। दोबारा कोशिश करें।")); return; }
    router.push(`/pay/${encodeURIComponent(r.data.code)}`);
  }

  if (!s) return null;
  const price = rupeesOf(s.amount);
  const list = (rows: [string, string][], mark: string) => (
    <ul className="space-y-1">{rows.map(([en, h]) => <li key={en} className="flex gap-1.5 text-[11px] leading-snug text-ink"><span className="shrink-0">{mark}</span><span>{hi ? h : en}</span></li>)}</ul>
  );
  const youDo = (
    <div className="rounded-lg border border-lead/40 bg-lead/10 p-2.5 text-left">
      <p className="mb-1 text-[11px] font-bold text-lead">{T("Your part — we cannot do this for you", "आपका काम — ये हम आपकी जगह नहीं कर सकते")}</p>
      {list(GBP_YOU_DO, "•")}
    </div>
  );

  if (s.stage === "paid") return (
    <section className="space-y-2 rounded-xl border border-good/40 bg-good/5 p-3 text-left">
      <p className="flex items-center gap-1.5 text-sm font-bold text-good"><Check className="h-4 w-4" /> {T("Google profile ordered — paid", "Google profile का order हो गया — payment मिल गया")}</p>
      <p className="text-xs text-ink">{T(`Shubhora's team will call you soon and make it on ${s.gmail || "your Gmail"}. When Google asks, accept ${s.manager} as Manager.`, `Shubhora team जल्द call करके इसे ${s.gmail || "आपकी Gmail"} पर बनाएगी। Google पूछे तो ${s.manager} को Manager की मंज़ूरी दे दें।`)}</p>
      {youDo}
    </section>
  );

  const f = s.prefill;
  const row = (k: string, v: string) => (v ? <p className="text-[11px]"><span className="text-muted">{k}: </span><span className="text-ink">{v}</span></p> : null);
  return (
    <section className="space-y-2 rounded-xl border border-brand/40 bg-brand-soft/20 p-3 text-left">
      <p className="text-sm font-bold">{T("No Google profile? We will make it for you", "Google profile नहीं है? हम बना देंगे")}</p>
      <p className="text-xs text-muted">{T(`One time ${price}. Your shop on Google Search and Maps, made from your card.`, `एक बार ${price}। Google Search और Maps पर आपकी दुकान, आपके card से बनी।`)}</p>
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="w-full rounded-xl bg-brand px-4 py-3 text-sm font-semibold text-white">
          {s.stage === "pay" ? T(`Finish the payment — ${price}`, `Payment पूरा करें — ${price}`) : T(`Make my Google Profile — ${price}`, `मेरी Google Profile बनाओ — ${price}`)}
        </button>
      ) : (
        <div className="space-y-2.5">
          {list(GBP_WE_DO, "✓")}
          <div className="rounded-lg border border-border bg-surface p-2.5">
            <p className="mb-1 text-[11px] font-bold">{T("Taken from your card", "आपके card से लिया")}</p>
            {f ? (<>
              {row(T("Business", "बिज़नेस"), f.business)}
              {row(T("Category", "Category"), f.category)}
              {row(T("City", "शहर"), f.city)}
              {row(T("Phone", "Phone"), [f.phone, f.whatsapp].filter((x, i, a) => x && a.indexOf(x) === i).join(" / "))}
              {row(T("Map", "Map"), f.map ? T("pin on the card ✓", "card पर pin है ✓") : "")}
              {row(T("Photos", "Photos"), f.photos ? String(f.photos) : "")}
              <a href={f.cardUrl} target="_blank" rel="noreferrer" className="text-[11px] font-semibold text-brand-ink">{T("Open my card", "मेरा card खोलें")} ↗</a>
            </>) : <p className="text-[11px] text-muted">{T("You have no card yet — our team will take the details on the call.", "अभी आपका card नहीं है — team call पर details ले लेगी।")}</p>}
          </div>
          <label className="block space-y-1">
            <span className="text-xs font-semibold">{T("Your Gmail — the profile will be made on it (yours, not ours)", "आपकी Gmail — profile इसी पर बनेगी (आपकी, हमारी नहीं)")}</span>
            <input type="email" inputMode="email" autoComplete="email" value={gmail} onChange={(e) => setGmail(e.target.value)} placeholder="yourname@gmail.com" className={inputCls} />
          </label>
          {(!f || !f.map) && (
            <label className="block space-y-1">
              <span className="flex items-center gap-1 text-xs font-semibold"><MapPin className="h-3.5 w-3.5" /> {T("Shop address (as on the board / bill)", "दुकान का पूरा पता (जैसा board / bill पर है)")}</span>
              <input value={address} onChange={(e) => setAddress(e.target.value)} maxLength={160} placeholder={T("Shop no., street, area, city, PIN", "दुकान नं., गली, इलाका, शहर, PIN")} className={inputCls} />
            </label>
          )}
          {youDo}
          <label className="flex items-start gap-2 text-xs">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5" />
            <span>{T("I understand: Google's verification / approval is mine to do; Shubhora makes and sets up the profile.", "मैं समझता हूँ: Google की verification / approval मुझे खुद करनी है; Shubhora profile बनाकर set करेगा।")}</span>
          </label>
          <button type="button" onClick={() => void pay()} disabled={busy} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-sm font-semibold text-white disabled:opacity-60">
            {busy && <LoaderCircle className="h-4 w-4 animate-spin" />} {T(`Pay ${price}`, `${price} Pay करें`)}
          </button>
          {err && <p role="alert" className="text-xs font-semibold text-danger">{err}</p>}
        </div>
      )}
      {/* The Hindi how-to (9 Dec 2026, work/gbp-video): every step on example screens, then the ₹499 offer. Loads only when opened. */}
      <details className="rounded-lg border border-border bg-surface px-3 py-2">
        <summary className="cursor-pointer text-center text-xs font-semibold text-brand-ink">▶ {T("Watch how to make it yourself (2 min, Hindi)", "देखें खुद कैसे बनाएँ (2 मिनट, Hindi)")}</summary>
        <video controls playsInline preload="none" poster="/demo/google-profile-hindi.png" src="/demo/google-profile-hindi.mp4" className="mx-auto mt-2 aspect-[9/16] w-full max-w-[280px] rounded-lg bg-black" />
        <a href="https://business.google.com/" target="_blank" rel="noreferrer" className="mt-2 block text-center text-[11px] text-muted">{T("Make it yourself, free", "खुद free में बनाएँ")} ↗</a>
      </details>
    </section>
  );
}
