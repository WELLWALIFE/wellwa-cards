"use client";
// Me → Change password, for every owner account (the partner screen has its own copy under Business › Profile). The current password,
// the new one twice (8 characters or more); the server checks the current one and sets the new one (POST /api/account/password).
// The back row comes from the layout (components/poster/back-bar.tsx).
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";

export default function ChangePasswordPage() {
  const router = useRouter();
  const { lang } = useT();
  const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const [has, setHas] = useState<boolean | null>(null);
  const [f, setF] = useState({ current: "", password: "", password2: "" });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    (async () => {
      if (!(await isLoggedIn())) { router.replace(`/login?next=${encodeURIComponent("/poster/account/password")}`); return; }
      try {
        const r = await api<{ hasPassword?: boolean }>("/api/account/password", { fresh: true });
        if (r.status === 401) { router.replace(`/login?next=${encodeURIComponent("/poster/account/password")}`); return; }
        setHas(r.ok ? r.data.hasPassword !== false : true);   // could not ask: show the form, the server decides on Save
      } catch { setHas(true); }
    })();
  }, [router]);

  const ERR: Record<string, string> = {
    current: T("Type your current password.", "अभी का password लिखें।"),
    short: T("The new password must have 8 or more characters.", "नए password में 8 या ज़्यादा अक्षर होने चाहिए।"),
    long: T("The new password is too long.", "नया password बहुत लंबा है।"),
    match: T("The two new passwords are not the same.", "दोनों नए password एक जैसे नहीं हैं।"),
    same: T("The new password must be different from the current one.", "नया password अभी वाले से अलग होना चाहिए।"),
    wrong: T("The current password is not correct.", "अभी का password सही नहीं है।"),
    locked: T("Too many wrong passwords. Please wait 15 minutes and try again.", "कई बार गलत password डाला गया। 15 मिनट रुककर दोबारा try करें।"),
    wait: T("Too many tries. Please wait one hour and try again.", "बहुत बार try किया गया। एक घंटा रुककर दोबारा try करें।"),
    easy: T("This password is too easy to guess. Please choose a longer one.", "यह password बहुत आसान है। थोड़ा लंबा password चुनें।"),
    google: T("This account signs in with Google and has no password.", "यह account Google से login करता है, इसका कोई password नहीं है।"),
    busy: T("The password cannot be changed right now. Please try again later.", "अभी password नहीं बदल पाया। थोड़ी देर बाद try करें।"),
    failed: T("The password could not be changed. Please try again.", "Password नहीं बदल पाया। दोबारा try करें।"),
  };

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const local = !f.current ? "current" : f.password.length < 8 ? "short" : f.password !== f.password2 ? "match" : f.password === f.current ? "same" : "";
    if (local) { setErr(ERR[local]); return; }
    setBusy(true); setErr("");
    try {
      const r = await api<{ ok?: boolean; error?: string; code?: string }>("/api/account/password", { method: "POST", json: f });
      if (r.ok && r.data.ok) { setDone(true); setF({ current: "", password: "", password2: "" }); }
      else setErr(ERR[r.data.code ?? ""] ?? (hi ? ERR.failed : r.data.error ?? ERR.failed));
    } catch { setErr(T("No internet. Please try again.", "Internet नहीं है। दोबारा try करें।")); }
    setBusy(false);
  }

  if (has === null) return <div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
  const kind = show ? "text" : "password";
  return (
    <div className="space-y-4">
      <h1 className="text-lg font-bold">{T("Change password", "Password बदलें")}</h1>
      {done ? (
        <div className="space-y-3 rounded-2xl border border-good/40 bg-good/5 p-4">
          <p className="flex items-center gap-1.5 font-bold text-good"><CheckCircle2 className="h-5 w-5" /> {T("Password changed", "Password बदल गया")}</p>
          <p className="text-sm text-muted">{T("From now on, log in with your new password.", "अब से नए password से login करें।")}</p>
          <Link href="/poster/more" className="grad-brand inline-flex w-full items-center justify-center rounded-xl py-3 text-sm font-semibold text-white">{T("Done", "हो गया")}</Link>
        </div>
      ) : !has ? (
        <div className="space-y-3 rounded-2xl border border-border p-4">
          <p className="text-sm text-ink">{T("You log in with Google, so this account has no password to change.", "आप Google से login करते हैं, इसलिए इस account में बदलने के लिए कोई password नहीं है।")}</p>
          <p className="text-sm text-muted">{T("Want a password too? Make one from “Forgot password”.", "Password भी चाहिए? “Forgot password” से बना लें।")}</p>
          <Link href="/forgot" className="inline-flex w-full items-center justify-center rounded-xl border border-brand py-3 text-sm font-semibold text-brand-ink">{T("Forgot password", "Forgot password")}</Link>
        </div>
      ) : (
        <form onSubmit={save} className="space-y-3 rounded-2xl border border-border p-4">
          <p className="text-sm text-muted">{T("This is the password you log in to Shubhora with.", "यह वही password है जिससे आप Shubhora में login करते हैं।")}</p>
          <label className="block text-sm font-semibold">{T("Current password", "अभी का password")}
            <input type={kind} required autoComplete="current-password" value={f.current} onChange={(e) => { setF({ ...f, current: e.target.value }); setErr(""); }} className="ed-input mt-1.5" />
          </label>
          <label className="block text-sm font-semibold">{T("New password (8 or more characters)", "नया password (8 या ज़्यादा अक्षर)")}
            <input type={kind} required minLength={8} maxLength={72} autoComplete="new-password" value={f.password} onChange={(e) => { setF({ ...f, password: e.target.value }); setErr(""); }} className="ed-input mt-1.5" />
          </label>
          <label className="block text-sm font-semibold">{T("New password again", "नया password दोबारा")}
            <input type={kind} required autoComplete="new-password" value={f.password2} onChange={(e) => { setF({ ...f, password2: e.target.value }); setErr(""); }} className="ed-input mt-1.5" />
          </label>
          <button type="button" onClick={() => setShow(!show)} className="inline-flex items-center gap-1.5 text-xs text-muted">{show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />} {show ? T("Hide passwords", "Password छिपाएँ") : T("Show passwords", "Password दिखाएँ")}</button>
          {err && <p className="text-sm text-danger" role="alert">{err}</p>}
          <button type="submit" disabled={busy} className="grad-brand inline-flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold text-white disabled:opacity-60">{busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null} {T("Change password", "Password बदलें")}</button>
          <p className="text-xs text-muted">{T("Do not remember the current password?", "अभी का password याद नहीं?")} <Link href="/forgot" className="text-brand-ink underline">{T("Forgot password", "Forgot password")}</Link></p>
        </form>
      )}
    </div>
  );
}
