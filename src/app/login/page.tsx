"use client";

// The one login for everything: the app, the card and the Business (partner) section.
// Username, mobile number or email + password — the server works out which one was typed (/api/login).
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BrandLogo, useBrand } from "@/components/brand-context";
import { useT } from "@/lib/poster-i18n";
import { LangSwitch } from "@/app/signup/lang-switch";
import { ArrowRight, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { GoogleButton } from "@/components/google-button";
import { HelpTip } from "@/components/poster/field-help";
import { HELP_AUTH } from "@/lib/help-texts";
import { phoneEmail, toE164 } from "@/lib/phone";
import { forgetStaffHere } from "@/lib/staff-client";
import { StaffLogin } from "@/components/staff/staff-login";

export default function LoginPage() {
  const router = useRouter();
  const sb = getBrowserSupabase();
  // Every word on this page in the app's language (the switch at the top; lib/poster-i18n.tsx). The Staff login tab has its own words.
  const { lang } = useT(); const hi = lang === "hi";
  const T = (en: string, h: string) => (hi ? h : en);
  const brand = useBrand();
  const [ident, setIdent] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // "Staff login" (owner, 24 Dec 2026): the mobile and the password the business gave. ?staff=1 (the link in the WhatsApp message) opens it.
  const [staff, setStaff] = useState(false);
  const [other, setOther] = useState(false);
  useEffect(() => { const t = setTimeout(() => { if (new URLSearchParams(window.location.search).get("staff") === "1") setStaff(true); }, 0); return () => clearTimeout(t); }, []);

  // A staff invite carries ?next=/poster/orders/join?code=… — a new person signs up (as an app user, not a partner) and lands there too.
  const [signupHref, setSignupHref] = useState("/signup");
  useEffect(() => {
    const n = new URLSearchParams(window.location.search).get("next") || "";
    if (/^\/poster\/orders\/join\?code=[A-Z0-9]{4,12}$/i.test(n)) setSignupHref(`/signup?kind=consumer&next=${encodeURIComponent(n)}`);
    // "Use this website" on a template: a new person signs up and comes back to it.
    else if (/^\/poster\/template\?key=[a-z0-9-]{3,60}$/.test(n)) setSignupHref(`/signup?next=${encodeURIComponent(n)}`);
  }, []);

  // ?next=… — where to land after login (a card's gear icon, the Business section, the partner panel hand-off).
  // Only same-site paths are honoured; a query string is allowed (e.g. /api/partner-panel?next=/team).
  function nextPath(): string {
    try {
      const n = new URLSearchParams(window.location.search).get("next") || "";
      // Always the app (owner's call, 2 Oct 2026: the whole system runs in the app, on a computer too); the desktop
      // dashboard stays one tap away under Settings → Advanced.
      const home = "/poster";
      return /^\/[a-zA-Z0-9/_-]*(\?[a-zA-Z0-9/_=&%.+-]*)?$/.test(n) && !n.startsWith("//") ? n : home;
    } catch { return "/poster"; }
  }

  // An API route (e.g. /api/partner-panel, which hands the person into the partner panel) needs a real page load.
  function go(path: string, replace = false) {
    if (path.startsWith("/api/")) { window.location.assign(path); return; }
    if (replace) router.replace(path); else router.push(path);
  }

  // Already signed in? Skip the form and go straight on.
  useEffect(() => {
    if (!sb) return;
    sb.auth.getSession().then(({ data }) => {
      if (!data.session) return;
      const isStaff = !!(data.session.user?.app_metadata as { staff_owner?: string } | undefined)?.staff_owner;
      // The Staff login link on a phone where another account is open: show the form (logging in replaces that account on this phone).
      if (!isStaff && new URLSearchParams(window.location.search).get("staff") === "1") { setOther(true); return; }
      go(isStaff ? "/poster/work" : nextPath(), true);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!sb) return;
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: ident, password }) });
      const j = (await r.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; error?: string };
      // The login service has had too many questions from our server: this phone asks it once itself, with its own address (a username cannot
      // be asked that way: only the server knows which address it stands for).
      if (r.status === 503) {
        const phone = toE164(ident), direct = ident.includes("@") ? ident.trim().toLowerCase() : phone ? phoneEmail(phone) : "";
        if (direct && !(await sb.auth.signInWithPassword({ email: direct, password })).error) { forgetStaffHere(); go(nextPath(), true); return; }
      }
      if (!r.ok || !j.access_token || !j.refresh_token) {
        // /api/login answers in English; in Hindi the same four answers are said here, by their status.
        const said = r.status === 401 ? "Username / mobile number / email और password मेल नहीं खाते।"
          : r.status === 429 ? "बहुत बार कोशिश हुई। 15 मिनट रुककर फिर करें।"
          : r.status === 503 ? "अभी बहुत लोग log in कर रहे हैं। एक मिनट रुककर फिर करें।"
          : r.status === 403 ? "पहले अपना email confirm करें — हमने जो link भेजा है उसे खोलें, फिर log in करें।"
          : r.status === 400 ? "अपना username, mobile number या email, और password लिखें।" : "";
        setError(hi ? said || "Log in नहीं हो पाया। फिर कोशिश करें।" : j.error || "Could not log in. Please try again."); setBusy(false); return;
      }
      const { error } = await sb.auth.setSession({ access_token: j.access_token, refresh_token: j.refresh_token });
      if (error) { console.warn("[login]", error.message); setError(T("Could not log in. Please try again.", "Log in नहीं हो पाया। फिर कोशिश करें।")); setBusy(false); return; }
      forgetStaffHere();   // a staff login used this phone before
      go(nextPath(), true);
    } catch {
      setError(T("No internet connection. Please try again.", "Internet नहीं है। फिर कोशिश करें।"));
      setBusy(false);
    }
  }

  const field = "w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-sm outline-none focus:border-brand";

  return (
    <div className="flex-1 flex items-center justify-center px-5 py-16">
      <div className="w-full max-w-sm">
        <div className="flex justify-center mb-4"><BrandLogo /></div>
        <LangSwitch />
        {sb && (
          <div role="tablist" className="mb-3 grid grid-cols-2 rounded-xl border border-border bg-surface p-1 text-sm font-semibold">
            {[false, true].map((s) => <button key={String(s)} type="button" role="tab" aria-selected={staff === s} onClick={() => { setStaff(s); setError(""); }} className={`rounded-lg px-3 py-2 ${staff === s ? "grad-brand text-white" : "text-muted"}`}>{s ? "Staff login" : T("Login", "Login")}</button>)}
          </div>
        )}
        {staff ? <StaffLogin other={other} /> : <form onSubmit={submit} className="rounded-2xl border border-border bg-surface p-6">
          <h1 className="text-xl font-semibold tracking-tight">{T("Log in", "Log in करें")}<HelpTip e={HELP_AUTH.memberLogin} both /></h1>
          <p className="text-sm text-muted mt-1">{T(`Welcome back to ${brand?.name ?? "Shubhora"}.`, `${brand?.name ?? "Shubhora"} में फिर से स्वागत है।`)}</p>

          <div className="mt-5 space-y-4">
            <label className="block">
              {/* Part D of the final review (31 Dec 2026): the box is named "Mobile number", what nearly everyone signs up with. A username
                  or an email is taken exactly as before (/api/login works out which one was typed): the small line under the box says so. */}
              <span className="text-sm font-medium mb-1.5 block">{T("Mobile number", "Mobile number")}</span>
              <input type="text" inputMode="email" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required value={ident} onChange={(e) => setIdent(e.target.value)}
                placeholder={T("10-digit mobile number", "10 अंक का mobile number")} className={field} />
              <span className="mt-1.5 block text-xs text-muted">{T("Your username or email works here too.", "Username या email भी यहीं लिख सकते हैं।")}</span>
            </label>
            <label className="block">
              <span className="text-sm font-medium mb-1.5 block">Password</span>
              <span className="flex items-center rounded-lg border border-border bg-surface focus-within:border-brand">
                <input type={showPw ? "text" : "password"} required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" autoComplete="current-password"
                  className="w-0 min-w-0 flex-1 bg-transparent px-3 py-2.5 text-sm outline-none" />
                <button type="button" onClick={() => setShowPw((v) => !v)} aria-label={showPw ? T("Hide password", "Password छिपाएँ") : T("Show password", "Password दिखाएँ")} className="inline-flex items-center gap-1 px-3 text-xs font-semibold text-brand-ink">
                  {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />} {showPw ? T("Hide", "छिपाएँ") : T("Show", "दिखाएँ")}
                </button>
              </span>
            </label>

            {error && <p role="alert" className="text-sm text-danger">{error}</p>}

            {sb ? (
              <button type="submit" disabled={busy}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg grad-brand px-4 py-3 text-sm font-semibold text-white disabled:opacity-60">
                {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null}
                {T("Log in", "Log in करें")} <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <>
                <Link href="/dashboard" className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg grad-brand px-4 py-2.5 text-sm font-semibold text-white">
                  Continue (demo) <ArrowRight className="h-4 w-4" />
                </Link>
                <p className="text-center text-xs text-faint">Cloud login activates once Supabase keys are set.</p>
              </>
            )}
            <p className="text-right text-sm"><Link href="/forgot" className="font-medium text-brand-ink">{T("Forgot password?", "Password भूल गए?")}</Link><HelpTip e={HELP_AUTH.memberForgot} both /></p>
          </div>

          {sb && (
            <>
              <div className="mt-5"><GoogleButton label={T("Log in with Google", "Google से log in करें")} divider={false} /></div>
            </>
          )}
        </form>}
        {!staff && <p className="text-center text-sm text-muted mt-5">
          {T("New to Shubhora?", "Shubhora पर नए हैं?")} <Link href={signupHref} className="text-brand-ink font-medium">{T("Create your account", "अपना account बनाएँ")}</Link>
        </p>}
      </div>
    </div>
  );
}
