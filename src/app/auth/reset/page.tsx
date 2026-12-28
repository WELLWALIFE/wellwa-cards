"use client";

// Where the link of the "Forgot password" mail lands (/auth/reset#t=<one-time token>): a new password, then straight into the app.
// Only that token opens this page. Until 28 Dec 2026 any login that was open in this browser counted as well: somebody who opened an old
// link on a shared phone would have changed the password of the account that was open there. Both languages, like /forgot.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { BrandLogo } from "@/components/brand-context";
import { waLink } from "@/lib/site-brand";
import { forgetStaffHere } from "@/lib/staff-client";
import { getBrowserSupabase } from "@/lib/supabase/browser";

export default function ResetPage() {
  const token = useRef("");
  const [state, setState] = useState<"checking" | "form" | "expired">("checking");
  const [hi, setHi] = useState(false);
  const [pw, setPw] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const T = (en: string, h: string) => (hi ? h : en);
  const pickLang = (h: boolean) => { setHi(h); try { localStorage.setItem("akp-ui-lang", h ? "hi" : "en"); } catch { /* no storage */ } };

  useEffect(() => {
    const read = () => {
      const got = new URLSearchParams(window.location.hash.slice(1)).get("t") || new URLSearchParams(window.location.search).get("t");
      if (got) { token.current = got; setError(""); window.history.replaceState(null, "", "/auth/reset"); }   // it does not stay in the address bar
      setState(token.current ? "form" : "expired");
    };
    const t = setTimeout(() => { try { if (localStorage.getItem("akp-ui-lang") === "hi") setHi(true); } catch { /* no storage */ } read(); }, 0);
    // The newer mail's link opened in this same tab: only what stands behind the "#" changes, so the page is not loaded again.
    const onHash = () => { if (window.location.hash) read(); };
    window.addEventListener("hashchange", onHash);
    return () => { clearTimeout(t); window.removeEventListener("hashchange", onHash); };
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const ERR: Record<string, string> = {
      short: T("At least 8 characters.", "कम से कम 8 अक्षर लिखें।"), long: T("This password is too long.", "यह password बहुत लंबा है।"),
      easy: T("This password is too easy to guess. Please choose a longer one.", "यह password बहुत आसान है। थोड़ा लंबा password चुनें।"),
      wait: T("Too many tries. Please wait an hour and try again.", "बहुत बार try किया गया। एक घंटा रुककर दोबारा करें।"),
      busy: T("Not possible right now. Please try again in a minute.", "अभी नहीं हो पा रहा। एक मिनट रुककर फिर दबाएँ।"),
      failed: T("The password could not be changed. Please try again.", "Password नहीं बदल पाया। दोबारा try करें।"),
    };
    if (pw.length < 8) { setError(ERR.short); return; }
    setBusy(true); setError("");
    try {
      const r = await fetch("/api/login/reset", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ t: token.current, password: pw }) });
      const j = (await r.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; code?: string; t?: string };
      if (j.t) token.current = j.t;   // the first one is used up: the next try goes with this one
      if (r.ok && j.access_token && j.refresh_token) {
        await getBrowserSupabase()?.auth.setSession({ access_token: j.access_token, refresh_token: j.refresh_token });
        forgetStaffHere();                       // a staff login used this phone before
        window.location.replace("/poster");      // a full load: nothing of a login that was open here stays on the screen
        return;
      }
      if (j.code === "expired") setState("expired"); else setError(ERR[j.code ?? ""] ?? ERR.failed);
    } catch { setError(T("No internet connection. Please try again.", "Internet नहीं है। दोबारा try करें।")); }
    setBusy(false);
  }

  const support = waLink(T("Hello, I forgot my Shubhora password and the link of the mail does not work.", "नमस्ते, मैं अपना Shubhora password भूल गया/गई हूँ और email वाला link नहीं चल रहा।"));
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
        <div className="rounded-2xl border border-border bg-surface p-6">
          {state === "checking" && <p className="text-sm text-muted inline-flex items-center gap-2"><LoaderCircle className="h-4 w-4 animate-spin" /> {T("Opening your link…", "Link खुल रहा है…")}</p>}
          {state === "expired" && (
            <>
              <h1 className="text-xl font-semibold tracking-tight">{T("This link does not work any more", "यह link अब नहीं चलेगा")}</h1>
              <p className="mt-2 text-sm text-muted">{T("A link works once, for 1 hour. If you asked twice, open the link of the newest mail. Or ask for a new one.", "Link एक ही बार और 1 घंटे तक चलता है। दो बार माँगा था तो सबसे नए email वाला link खोलें, या नया link लें।")}</p>
              <Link href="/forgot" className="mt-5 inline-flex items-center gap-1.5 rounded-lg grad-brand px-4 py-2.5 text-sm font-semibold text-white">{T("New link", "नया link लें")} <ArrowRight className="h-4 w-4" /></Link>
              <a href={support} target="_blank" rel="noopener noreferrer" className="mt-4 block text-sm font-medium text-brand-ink">{T("Message support on WhatsApp", "Support को WhatsApp करें")}</a>
            </>
          )}
          {state === "form" && (
            <form onSubmit={submit}>
              <h1 className="text-xl font-semibold tracking-tight">{T("Choose a new password", "नया password बनाएँ")}</h1>
              <p className="mt-1 text-sm text-muted">{T("8 or more characters. You log in to the app with it from now on.", "8 या ज़्यादा अक्षर। अब से app में इसी से login होगा।")}</p>
              <span className="mt-5 flex items-center rounded-lg border border-border bg-surface focus-within:border-brand">
                <input type={show ? "text" : "password"} required minLength={8} maxLength={72} value={pw} onChange={(e) => { setPw(e.target.value); setError(""); }} placeholder={T("New password", "नया password")} aria-label={T("New password", "नया password")} autoComplete="new-password"
                  className="w-0 min-w-0 flex-1 bg-transparent px-3 py-2.5 text-sm outline-none" />
                <button type="button" onClick={() => setShow((v) => !v)} className="inline-flex items-center gap-1 px-3 text-xs font-semibold text-brand-ink">{show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />} {show ? T("Hide", "छिपाएँ") : T("Show", "दिखाएँ")}</button>
              </span>
              {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
              <button type="submit" disabled={busy} className="mt-4 w-full inline-flex items-center justify-center gap-1.5 rounded-lg grad-brand px-4 py-3 text-sm font-semibold text-white disabled:opacity-60">
                {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null} {T("Save and open the app", "Save करके app खोलें")} <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
