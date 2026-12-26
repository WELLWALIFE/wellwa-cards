"use client";

// Forgot password — username, mobile number or email. Accounts with an inbox get a reset link (it opens /auth/reset);
// mobile-only accounts have no inbox, so support resets those on WhatsApp.
// Both languages: this page sits outside the app's language provider, so it reads the same saved choice itself ("akp-ui-lang");
// a phone that never chose gets English, like the log-in page, with the switch on top.
import { useEffect, useState } from "react";
import Link from "next/link";
import { BrandLogo } from "@/components/brand-context";
import { ArrowRight, LoaderCircle, MailCheck, MessageCircle } from "lucide-react";
import { waLink } from "@/lib/site-brand";


export default function ForgotPage() {
  const [ident, setIdent] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<null | { mobileOnly: boolean }>(null);
  const [error, setError] = useState("");
  const [hi, setHi] = useState(false);
  useEffect(() => { try { if (localStorage.getItem("akp-ui-lang") === "hi") setHi(true); } catch { /* no storage */ } }, []);
  const T = (en: string, h: string) => (hi ? h : en);
  const pickLang = (h: boolean) => { setHi(h); try { localStorage.setItem("akp-ui-lang", h ? "hi" : "en"); } catch { /* no storage */ } };
  const support = waLink(hi ? `नमस्ते, मैं अपना Shubhora password भूल गया/गई हूँ। मेरा mobile या username: ${ident}` : `Hello, I forgot my Shubhora password. My mobile or username: ${ident}`);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      const r = await fetch("/api/login/forgot", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: ident }) });
      const j = (await r.json().catch(() => ({}))) as { ok?: boolean; mobileOnly?: boolean; error?: string };
      if (!r.ok) { setError(hi ? "नहीं हो पाया। दोबारा try करें।" : j.error || "Please try again."); setBusy(false); return; }
      setDone({ mobileOnly: !!j.mobileOnly });
    } catch { setError(T("No internet connection. Please try again.", "Internet नहीं है। दोबारा try करें।")); }
    setBusy(false);
  }

  return (
    <div className="flex-1 flex items-center justify-center px-5 py-16">
      <div className="w-full max-w-sm">
        <div className="flex justify-center mb-6"><BrandLogo /></div>
        <div className="mb-4 flex justify-center">
          <div className="inline-flex rounded-full border border-border bg-surface p-0.5 text-xs font-semibold" role="group" aria-label="Language">
            <button type="button" onClick={() => pickLang(true)} className={`rounded-full px-2.5 py-1 ${hi ? "grad-brand text-white" : "text-muted"}`}>हिं</button>
            <button type="button" onClick={() => pickLang(false)} className={`rounded-full px-2.5 py-1 ${!hi ? "grad-brand text-white" : "text-muted"}`}>EN</button>
          </div>
        </div>
        {done ? (
          <div className="rounded-2xl border border-border bg-surface p-6 text-center">
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-brand-soft text-brand-ink">{done.mobileOnly ? <MessageCircle className="h-6 w-6" /> : <MailCheck className="h-6 w-6" />}</span>
            {done.mobileOnly ? (
              <>
                <h1 className="mt-4 text-xl font-semibold tracking-tight">{T("Get a new password on WhatsApp", "WhatsApp पर नया password लें")}</h1>
                <p className="mt-2 text-sm text-muted">{T("Your account was made with a mobile number and has no email, so we cannot send you a link.", "आपका account mobile number से बना है और इसमें email नहीं है, इसलिए हम link नहीं भेज सकते।")}</p>
                <ol className="mt-3 list-decimal space-y-1 pl-5 text-left text-sm text-muted">
                  <li>{T("Tap the button below. WhatsApp opens with a message ready.", "नीचे का button दबाएँ। WhatsApp में message तैयार खुलेगा।")}</li>
                  <li>{T("Send it from the mobile number of your account.", "इसे अपने account वाले mobile number से भेजें।")}</li>
                  <li>{T("Our support team sets a new password and tells you.", "हमारी support team नया password बनाकर आपको बता देगी।")}</li>
                </ol>
                <a href={support} target="_blank" rel="noopener noreferrer" className="mt-5 inline-flex items-center gap-1.5 rounded-lg grad-brand px-4 py-2.5 text-sm font-semibold text-white">{T("Message support on WhatsApp", "Support को WhatsApp करें")} <ArrowRight className="h-4 w-4" /></a>
              </>
            ) : (
              <>
                <h1 className="mt-4 text-xl font-semibold tracking-tight">{T("Check your email", "अपना email देखें")}</h1>
                <p className="mt-2 text-sm text-muted">{hi ? <>अगर <b>{ident}</b> से कोई account है, तो उसके email पर link भेज दिया गया है। उसे इसी phone या computer पर खोलें और नया password चुनें। Email नहीं आया? Spam देखें, या support को WhatsApp करें।</> : <>If an account matches <b>{ident}</b>, a reset link is on its way. Open it on this phone or computer and choose a new password. No email? Check spam, or message support on WhatsApp.</>}</p>
                <a href={support} target="_blank" rel="noopener noreferrer" className="mt-4 inline-block text-sm font-medium text-brand-ink">{T("Message support on WhatsApp", "Support को WhatsApp करें")}</a>
              </>
            )}
            <p className="mt-6 text-sm"><Link href="/login" replace className="font-medium text-brand-ink">{T("Back to log in", "Login पर वापस")}</Link></p>
          </div>
        ) : (
          <form onSubmit={submit} className="rounded-2xl border border-border bg-surface p-6">
            <h1 className="text-xl font-semibold tracking-tight">{T("Forgot your password?", "Password भूल गए?")}</h1>
            <p className="text-sm text-muted mt-1">{T("Type your mobile number, username or email. If your account has an email, we send a link to it. If it has only a mobile number, our support team gives you a new password on WhatsApp.", "अपना mobile number, username या email लिखें। Account में email है तो उस पर link भेजेंगे। सिर्फ़ mobile number है तो हमारी support team WhatsApp पर नया password देगी।")}</p>
            <label className="block mt-5">
              <span className="text-sm font-medium mb-1.5 block">{T("Mobile number, username or email", "Mobile number, username या email")}</span>
              <input type="text" inputMode="email" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required value={ident} onChange={(e) => setIdent(e.target.value)}
                placeholder="sharma_kirana · 98765 43210 · you@example.com" className="w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-sm outline-none focus:border-brand" />
            </label>
            {error && <p className="mt-3 text-sm text-danger">{error}</p>}
            <button type="submit" disabled={busy} className="mt-4 w-full inline-flex items-center justify-center gap-1.5 rounded-lg grad-brand px-4 py-3 text-sm font-semibold text-white disabled:opacity-60">
              {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null} {T("Next", "आगे")} <ArrowRight className="h-4 w-4" />
            </button>
            <p className="mt-4 text-center text-sm"><Link href="/login" replace className="font-medium text-brand-ink">{T("Back to log in", "Login पर वापस")}</Link></p>
          </form>
        )}
      </div>
    </div>
  );
}
