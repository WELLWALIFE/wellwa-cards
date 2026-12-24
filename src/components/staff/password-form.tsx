"use client";
// A staff login's own new password. Setting it signs the other phones out; this one goes on with a fresh session.
import { useState } from "react";
import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import { useT } from "@/lib/poster-i18n";
import { api } from "@/lib/poster-client";
import { getBrowserSupabase } from "@/lib/supabase/browser";

export function PasswordForm({ onDone, onCancel }: { onDone: () => void; onCancel?: () => void }) {
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const [pw, setPw] = useState(""), [show, setShow] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr("");
    const r = await api<{ access_token?: string; refresh_token?: string; error?: string }>("/api/staff/password", { method: "POST", json: { password: pw } }).catch(() => null);
    if (r?.ok && r.data.access_token && r.data.refresh_token) {
      const s = await getBrowserSupabase()?.auth.setSession({ access_token: r.data.access_token, refresh_token: r.data.refresh_token });
      setBusy(false);
      if (s && !s.error) { onDone(); return; }
      window.location.replace("/login?staff=1"); return;     // the password is changed; only this phone's session did not follow
    }
    setBusy(false);
    const k = r?.data?.error;
    setErr(!r ? T("No internet. Try again.", "Internet नहीं है। फिर से करें।") : k === "short" ? T("At least 8 letters or numbers.", "कम से कम 8 अक्षर या अंक रखें।") : k === "easy" ? T("Too easy to guess. Choose another.", "ये password आसान है। दूसरा रखें।") : k === "wait" ? T("Too many tries. Wait an hour.", "बहुत बार हो गया। एक घंटे बाद करें।") : T("Not saved. Try again.", "Save नहीं हुआ। फिर से करें।"));
  }
  return (
    <form onSubmit={save} className="space-y-3">
      <label className="block text-sm font-medium">{T("New password", "नया password")}
        <span className="mt-1 flex items-center rounded-xl border border-border bg-bg focus-within:border-brand">
          <input type={show ? "text" : "password"} value={pw} onChange={(e) => setPw(e.target.value)} required minLength={8} maxLength={72} autoComplete="new-password" className="w-0 min-w-0 flex-1 bg-transparent px-3 py-2.5 text-sm outline-none" />
          <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? T("Hide password", "Password छिपाएँ") : T("Show password", "Password दिखाएँ")} className="px-3 text-muted">{show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
        </span></label>
      <p className="text-xs text-muted">{T("At least 8 letters or numbers.", "कम से कम 8 अक्षर या अंक।")}</p>
      {err && <p role="alert" className="text-sm text-danger">{err}</p>}
      <div className="flex gap-2">
        {onCancel && <button type="button" onClick={onCancel} className="flex-1 rounded-xl border border-border px-4 py-2.5 text-sm font-semibold">{T("Cancel", "रहने दें")}</button>}
        <button disabled={busy} className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">{busy && <LoaderCircle className="h-4 w-4 animate-spin" />}{T("Save password", "Password save करें")}</button>
      </div>
    </form>
  );
}
