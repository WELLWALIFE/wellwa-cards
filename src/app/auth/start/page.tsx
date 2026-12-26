"use client";

// Where "Log in with Google" comes back to. Joining with Google is off (/api/auth/google-gate turns a brand-new
// Google account away); an existing account goes to its usual home. A person turned away is not left at a line of red text
// (26 Dec 2026): the page says plainly, in their language, that the account has to be made first, with "Create my account" as the
// one clear button. The protection itself is unchanged.
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { INTRODUCER_KEY, INTRODUCER_LEG_KEY } from "@/lib/username";

export default function StartPage() {
  const router = useRouter();
  const [error, setError] = useState<"" | "unfinished" | "no-account">("");
  // This page is outside the app's language provider: the same stored key is read here (lib/poster-i18n.tsx "akp-ui-lang"; English until chosen).
  const [hi, setHi] = useState(false);
  useEffect(() => { const t = setTimeout(() => { try { setHi(localStorage.getItem("akp-ui-lang") === "hi"); } catch { /* storage off */ } }, 0); return () => clearTimeout(t); }, []);
  const T = (en: string, h: string) => (hi ? h : en);

  useEffect(() => {
    (async () => {
      const sb = getBrowserSupabase();
      if (!sb) { router.replace("/login"); return; }
      let { data: { session } } = await sb.auth.getSession();
      const code = new URLSearchParams(window.location.search).get("code");
      if (!session && code) session = (await sb.auth.exchangeCodeForSession(code)).data.session;
      if (!session) { setError("unfinished"); return; }
      const auth = { Authorization: `Bearer ${session.access_token}` };
      // Joining with Google is off: Google only logs in accounts that already exist.
      const gate = await fetch("/api/auth/google-gate", { method: "POST", headers: auth }).then((r) => r.json()).catch(() => ({}));
      if (gate?.blocked) {
        await sb.auth.signOut().catch(() => {});
        setError("no-account");
        return;
      }
      await fetch("/api/join", { method: "POST", headers: auth }).catch(() => {});
      // Username + partner ID straight away, under the introducer whose link they came from (kept in this browser).
      let by = "", leg = "";
      try { by = localStorage.getItem(INTRODUCER_KEY) || ""; leg = localStorage.getItem(INTRODUCER_LEG_KEY) || ""; } catch { /* private mode */ }
      const a = await fetch("/api/account", { method: "POST", headers: { ...auth, "content-type": "application/json" },
        body: JSON.stringify({ action: "auto", by: by || undefined, leg: leg === "L" || leg === "R" ? leg : undefined, agree: true }) }).catch(() => null);
      if (a?.ok) { try { localStorage.removeItem(INTRODUCER_KEY); localStorage.removeItem(INTRODUCER_LEG_KEY); } catch { /* ignore */ } }
      const w = await fetch("/api/welcome", { method: "POST", headers: auth }).then((r) => r.json()).catch(() => ({}));
      // A new account: congratulations, then the five profile steps; everyone else: the app (never the desktop
      // dashboard — owner's call, 2 Oct 2026).
      if (w?.fresh) { router.replace("/poster/welcome"); return; }
      // ?next=/admin… (the admin panel's Google button): back to the panel, not the app.
      const nx = new URLSearchParams(window.location.search).get("next") || "";
      router.replace(/^\/admin(\/[a-zA-Z0-9/_-]*)?$/.test(nx) ? `${nx}?login=1` : "/poster");
    })();
  }, [router]);

  return (
    <div className="min-h-screen grid place-items-center p-6 text-center">
      {error === "no-account" ? (
        <div className="w-full max-w-sm space-y-4 rounded-2xl border border-border bg-surface p-6">
          <h1 className="text-lg font-bold">{T("First create your account", "पहले अपना account बनाएँ")}</h1>
          <p className="text-sm text-muted">{T("There is no Shubhora account with this Google email yet. Create your account once with your mobile number — it takes a minute. After that you can log in with Google too.", "इस Google email से अभी कोई Shubhora account नहीं है। एक बार अपने mobile number से account बनाइए — एक मिनट लगता है। उसके बाद Google से भी log in कर सकते हैं।")}</p>
          <Link href="/signup" className="inline-flex w-full items-center justify-center rounded-xl grad-brand px-4 py-3 text-sm font-semibold text-white">{T("Create my account", "मेरा account बनाएँ")}</Link>
          <Link href="/login" className="block text-sm font-semibold text-muted underline underline-offset-2">{T("I already have an account — log in", "मेरा account पहले से है — log in करें")}</Link>
        </div>
      ) : error ? (
        <div className="w-full max-w-sm space-y-4 rounded-2xl border border-border bg-surface p-6">
          <p role="alert" className="text-sm font-medium">{T("Google sign-in did not finish. Please try again.", "Google से log in पूरा नहीं हुआ। फिर कोशिश करें।")}</p>
          <Link href="/login" className="inline-flex w-full items-center justify-center rounded-xl grad-brand px-4 py-3 text-sm font-semibold text-white">{T("Back to log in", "Log in पर वापस जाएँ")}</Link>
          <Link href="/signup" className="block text-sm font-semibold text-muted underline underline-offset-2">{T("Create a new account", "नया account बनाएँ")}</Link>
        </div>
      ) : <p className="text-sm text-muted">{T("Signing you in…", "Log in हो रहा है…")}</p>}
    </div>
  );
}
