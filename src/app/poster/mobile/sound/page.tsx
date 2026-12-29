"use client";
// Payment sound — our soundbox (migration 0152; docs/HANDOFF.md). Today's payments as they come (every 20 s), one big ON/OFF for the
// voice on this phone, volume, language, "this phone alone speaks", the owner's switch for the push, and a line to write a payment
// that is on no bill. The sound is OFF until switched on here; the push to the owner's phones is ON until switched off.
// The app announces what IT knows came in — a bill paid online, a website order, a payment written at the counter — never a bank's
// account (we have no bank's data). Menus on top (owner's rule).
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Bell, BellOff, LoaderCircle, Volume2, VolumeX } from "lucide-react";
import { shopLabel, useGeneral } from "@/components/mobile/general";
import { MsHelp } from "@/components/mobile/page-help";
import { useWorkspace } from "@/components/orders/orders-common";
import { ErrNote } from "@/components/poster/err-note";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { inrIndian, MODE_WORDS, paySentence, SOURCE_WORDS, type PayEvent } from "@/lib/payment-sound";
import { announce, savePhoneSound, usePaySound, usePhoneSound } from "@/components/mobile/pay-speaker";

type Tab = "today" | "settings";
const tm = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

function Sound() {
  const router = useRouter();
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const g = useGeneral(), ws = useWorkspace(), asQ = ws.q ? `?${ws.q}` : "";
  const phone = usePhoneSound();
  const { answer, error, reload } = usePaySound({ always: true, quiet: true, as: ws.as });
  const [tab, setTab] = useState<Tab>("today");
  const [busy, setBusy] = useState(""), [note, setNote] = useState("");
  const [hand, setHand] = useState({ rs: "", payer: "", mode: "upi" });
  useEffect(() => { (async () => { if (navigator.onLine && !(await isLoggedIn())) router.replace(`/login?next=${encodeURIComponent(location.pathname)}`); })(); }, [router]);

  const tabBtn = (v: Tab, label: string) => <button key={v} type="button" aria-pressed={tab === v} onClick={() => setTab(v)} className={`min-h-10 rounded-xl border px-3 text-sm font-semibold ${tab === v ? "border-brand bg-brand text-white" : "border-border bg-surface"}`}>{label}</button>;
  const turn = (on: boolean) => {
    savePhoneSound({ on });
    // The tap that switches it on is the one tap a browser needs before it may play anything.
    if (on) announce({ amount_paise: 50000, payer: hi ? "राम" : "Ram", test: true }, { ...phone, on: true });
  };
  async function saveShop(body: { push?: boolean; only?: string }) {
    setBusy("shop"); setNote("");
    try { const r = await api<{ error?: string; hi?: string }>("/api/mobile/sound", { method: "POST", json: { as: ws.as || undefined, ...body } }); if (!r.ok) setNote((hi && r.data?.hi) || r.data?.error || T("Could not save.", "Save नहीं हुआ।")); else await reload(); }
    catch { setNote(T("No internet.", "इंटरनेट नहीं है।")); }
    setBusy("");
  }
  async function writeHand() {
    const paise = Math.round(Number(hand.rs.replace(/[,₹\s]/g, "")) * 100);
    if (!(paise > 0)) { setNote(T("Type the amount.", "रक़म लिखें।")); return; }
    setBusy("hand"); setNote("");
    try {
      const r = await api<{ error?: string; hi?: string }>("/api/mobile/sound", { method: "POST", json: { as: ws.as || undefined, hand: { paise, payer: hand.payer.trim(), mode: hand.mode, key: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}` } } });
      if (!r.ok) setNote((hi && r.data?.hi) || r.data?.error || T("Could not save.", "Save नहीं हुआ।"));
      else { setHand({ rs: "", payer: "", mode: hand.mode }); if (phone.on) announce({ amount_paise: paise, payer: hand.payer.trim(), test: false }, phone); await reload(); }
    } catch { setNote(T("No internet.", "इंटरनेट नहीं है।")); }
    setBusy("");
  }
  const shop = answer?.shop, mine = !!shop?.only && shop.only === phone.device, other = !!shop?.only && shop.only !== phone.device;
  const events: (PayEvent & { created_at: string })[] = answer?.events ?? [];
  return (
    <div className="space-y-3">
      <Link href={`/poster/mobile${asQ}`} className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-muted"><ArrowLeft className="h-4 w-4" /> {shopLabel(g, hi)}</Link>
      <h1 className="text-lg font-bold">{T("Payment sound", "Payment की आवाज़")}</h1>
      <MsHelp k="sound" />
      <div className="flex flex-wrap gap-2">{tabBtn("today", T("Today", "आज"))}{tabBtn("settings", T("Sound & settings", "आवाज़ और settings"))}</div>

      {/* The one big switch is on both tabs: it is what the page is for. */}
      <button type="button" aria-pressed={phone.on} onClick={() => turn(!phone.on)} className={`flex w-full items-center gap-3 rounded-2xl border p-4 text-left ${phone.on ? "border-good bg-good/10" : "border-border bg-surface"}`}>
        <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-full ${phone.on ? "bg-good text-white" : "bg-brand-soft text-brand-ink"}`}>{phone.on ? <Volume2 className="h-6 w-6" /> : <VolumeX className="h-6 w-6" />}</span>
        <span className="min-w-0 flex-1"><span className="block text-base font-bold">{phone.on ? T("Sound is ON on this phone", "इस फ़ोन पर आवाज़ चालू है") : T("Sound is OFF on this phone", "इस फ़ोन पर आवाज़ बंद है")}</span>
          <span className="block text-[12px] text-muted">{phone.on ? T("Keep the app open: every payment is said aloud.", "App खुला रखें: हर payment बोलकर बताई जाएगी।") : T("Tap to switch on. You will hear a sample.", "चालू करने के लिए दबाएँ। एक नमूना सुनाई देगा।")}</span></span>
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${phone.on ? "bg-good text-white" : "bg-ink text-white"}`}>{phone.on ? "ON" : "OFF"}</span>
      </button>
      {other && phone.on && <p className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[12px] text-amber-900">{T("Another phone of the shop was chosen to speak alone, so this one stays quiet. Change that under Sound & settings.", "दुकान का दूसरा फ़ोन अकेले बोलने के लिए चुना गया है, इसलिए यह चुप रहेगा। आवाज़ और settings में बदलें।")}</p>}
      {answer && !answer.ready && <p className="rounded-xl border border-dashed border-border px-3 py-2 text-[12px] text-muted">{T("This page is being switched on. Payments will appear here from then on.", "यह page चालू किया जा रहा है। उसके बाद से payment यहाँ दिखेंगी।")}</p>}
      {error && <ErrNote err={error} again={() => void reload()} tight />}
      {note && <p className="text-sm font-semibold text-danger">{note}</p>}

      {tab === "today" && (
        <>
          <section className="rounded-2xl border border-border bg-surface p-4">
            <p className="text-[12px] font-semibold text-muted">{T("Came in today", "आज आया")}</p>
            <p className="text-2xl font-bold">{inrIndian(answer?.today.paise ?? 0)} <span className="text-sm font-semibold text-muted">· {answer?.today.count ?? 0} {T("payments", "payment")}</span></p>
            <p className="text-[11px] text-muted">{T("Only what the app knows: bills paid online, website orders, payments written on bills, receipts. Not your bank account.", "सिर्फ़ जो app को पता है: online भरे बिल, website के order, बिलों पर लिखी payment, रसीदें। आपका bank खाता नहीं।")}</p>
          </section>
          {!answer && !error && <div className="grid place-items-center py-10"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>}
          {answer && events.length === 0 && <p className="rounded-2xl border border-dashed border-border p-5 text-center text-sm text-muted">{T("No payment yet today. The list fills by itself.", "आज अभी कोई payment नहीं। List अपने-आप भरती है।")}</p>}
          <ul className="divide-y divide-border rounded-2xl border border-border bg-surface">
            {events.map((e) => { const s = paySentence({ paise: e.amount_paise, payer: e.payer, lang: hi ? "hi" : "en", test: e.test }); return (
              <li key={e.id} className="flex items-start gap-3 px-3 py-2.5">
                <button type="button" aria-label={T("Say it", "बोलकर सुनाएँ")} onClick={() => announce(e, { ...phone, on: true })} className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-ink"><Volume2 className="h-4 w-4" /></button>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{e.test && <span className="mr-1 rounded bg-amber-100 px-1 text-[10px] font-bold text-amber-800">TEST</span>}{s.text}</span>
                  <span className="block text-[11px] text-muted">{tm(e.at)} · {SOURCE_WORDS[e.source]?.[hi ? 1 : 0] ?? e.source}{e.mode ? ` · ${MODE_WORDS[e.mode]?.[hi ? 1 : 0] ?? e.mode}` : ""}{e.by_name ? ` · ${e.by_name}` : ""}</span>
                </span>
                {e.href && e.href !== "/poster/mobile/sound" && <Link href={`${e.href}${asQ}`} className="shrink-0 text-xs font-bold text-brand-ink">{T("Open", "खोलें")}</Link>}
              </li>
            ); })}
          </ul>
          <section className="space-y-2 rounded-2xl border border-border bg-surface p-3">
            <p className="text-sm font-bold">{T("Money came on the QR, no bill?", "QR पर पैसा आया, बिल नहीं बना?")}</p>
            <p className="text-[11px] text-muted">{T("Write it here so the phone says it and today's total is right. It does not go on any bill or in the books.", "यहाँ लिखें ताकि फ़ोन बोले और आज का जोड़ सही रहे। यह किसी बिल या बही में नहीं जाता।")}</p>
            <div className="flex flex-wrap gap-2">
              <input inputMode="decimal" value={hand.rs} onChange={(e) => setHand({ ...hand, rs: e.target.value })} placeholder="₹" className="w-24 rounded-xl border border-border bg-surface px-3 py-2 text-sm" />
              <input value={hand.payer} onChange={(e) => setHand({ ...hand, payer: e.target.value })} placeholder={T("Who paid (optional)", "किसने दिया (ज़रूरी नहीं)")} className="min-w-0 flex-1 rounded-xl border border-border bg-surface px-3 py-2 text-sm" />
              <select aria-label={T("How", "कैसे")} value={hand.mode} onChange={(e) => setHand({ ...hand, mode: e.target.value })} className="rounded-xl border border-border bg-surface px-2 py-2 text-sm">{["upi", "cash", "card", "bank"].map((m) => <option key={m} value={m}>{MODE_WORDS[m][hi ? 1 : 0]}</option>)}</select>
              <button type="button" disabled={busy === "hand"} onClick={() => void writeHand()} className="inline-flex min-h-10 items-center rounded-xl grad-brand px-4 text-sm font-bold text-white disabled:opacity-60">{busy === "hand" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : T("Write", "लिखें")}</button>
            </div>
          </section>
        </>
      )}

      {tab === "settings" && (
        <div className="space-y-3">
          <section className="space-y-3 rounded-2xl border border-border bg-surface p-4">
            <p className="text-sm font-bold">{T("This phone", "यह फ़ोन")}</p>
            <label className="block text-[13px] font-semibold">{T("Volume", "आवाज़ कितनी")}: {Math.round(phone.volume * 100)}%
              <input type="range" min={10} max={100} step={10} value={Math.round(phone.volume * 100)} onChange={(e) => savePhoneSound({ volume: Number(e.target.value) / 100 })} className="mt-1 w-full" /></label>
            <div className="flex flex-wrap items-center gap-2 text-[13px] font-semibold"><span>{T("Language", "भाषा")}:</span>
              {(["hi", "en"] as const).map((l) => <button key={l} type="button" aria-pressed={phone.lang === l} onClick={() => savePhoneSound({ lang: l })} className={`min-h-9 rounded-xl border px-3 ${phone.lang === l ? "border-brand bg-brand text-white" : "border-border"}`}>{l === "hi" ? "हिन्दी" : "English"}</button>)}</div>
            <label className="flex items-center justify-between gap-3 text-[13px] font-semibold"><span>{T("Chime before the words", "शब्दों से पहले घंटी")}</span><input type="checkbox" checked={phone.chime} onChange={(e) => savePhoneSound({ chime: e.target.checked })} className="h-5 w-5" /></label>
            <button type="button" onClick={() => announce({ amount_paise: 125000, payer: hi ? "राम" : "Ram", test: false }, { ...phone, on: true })} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-border px-3 text-sm font-semibold"><Volume2 className="h-4 w-4" /> {T("Hear a sample", "नमूना सुनें")}</button>
            <p className="text-[11px] text-muted">{T("The phone's own Hindi voice is used. If it sounds odd, install a Hindi voice in the phone's text-to-speech settings.", "फ़ोन की अपनी हिन्दी आवाज़ इस्तेमाल होती है। अजीब लगे तो फ़ोन की text-to-speech settings में हिन्दी आवाज़ डालें।")}</p>
          </section>
          <section className="space-y-3 rounded-2xl border border-border bg-surface p-4">
            <p className="text-sm font-bold">{T("The shop (all phones)", "दुकान (सारे फ़ोन)")}</p>
            <label className="flex items-center justify-between gap-3 text-[13px] font-semibold"><span>{T("Only this phone speaks", "सिर्फ़ यही फ़ोन बोले")}<span className="block text-[11px] font-normal text-muted">{T("Other phones of the shop stay quiet even with the sound on.", "दुकान के बाक़ी फ़ोन आवाज़ चालू होने पर भी चुप रहें।")}</span></span>
              <input type="checkbox" disabled={busy === "shop" || !shop} checked={mine} onChange={(e) => void saveShop({ only: e.target.checked ? phone.device : "" })} className="h-5 w-5" /></label>
            {other && <p className="text-[12px] text-amber-800">{T("Another phone is chosen now. Ticking here moves it to this phone.", "अभी दूसरा फ़ोन चुना है। यहाँ tick करने से यह फ़ोन बन जाएगा।")}</p>}
            {answer?.owner && <label className="flex items-center justify-between gap-3 text-[13px] font-semibold"><span className="inline-flex items-center gap-1.5">{shop?.push ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />} {T("Notification on my phones for every payment", "हर payment की notification मेरे फ़ोन पर")}<span className="block text-[11px] font-normal text-muted">{T("The push that reaches you with the app closed. On unless you turn it off.", "App बंद होने पर भी जो push आप तक पहुँचे। बंद न करें तो चालू।")}</span></span>
              <input type="checkbox" disabled={busy === "shop" || !shop} checked={!!shop?.push} onChange={(e) => void saveShop({ push: e.target.checked })} className="h-5 w-5" /></label>}
            <p className="text-[11px] text-muted">{T("Nothing is announced to a customer or anyone outside the shop. A soundbox of a payment app announces its own account; this one announces what your app knows — your bank's money is not read.", "किसी ग्राहक या दुकान से बाहर किसी को कुछ नहीं बताया जाता। Payment app का soundbox अपने खाते की बताता है; यह वो बताता है जो आपके app को पता है — आपके bank का पैसा नहीं पढ़ा जाता।")}</p>
          </section>
        </div>
      )}
    </div>
  );
}

export default function SoundPage() {
  return <Suspense fallback={<div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>}><Sound /></Suspense>;
}
