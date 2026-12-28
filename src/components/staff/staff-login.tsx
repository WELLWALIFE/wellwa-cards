"use client";
// Staff login: mobile + the password the business gave. It opens that business straight away; nobody is asked which one.
import { useState } from "react";
import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { forgetStaffHere, markStaff } from "@/lib/staff-client";

const box = "mt-1.5 w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-sm outline-none focus:border-brand";
export function StaffLogin({ other = false }: { /** another account is open on this phone */ other?: boolean }) {
  const [phone, setPhone] = useState(""), [pw, setPw] = useState(""), [show, setShow] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr("");
    try {
      const r = await fetch("/api/staff/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ phone, password: pw }) });
      const j = (await r.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; error?: string };
      if (!r.ok || !j.access_token || !j.refresh_token) { setErr(j.error === "wait" ? "बहुत बार गलत password डाला गया। 15 मिनट बाद फिर करें।" : j.error === "busy" ? "अभी बहुत लोग log in कर रहे हैं। एक मिनट रुककर फिर करें।" : "Mobile या password सही नहीं है। न चले तो अपनी कंपनी के मालिक से पूछें।"); setBusy(false); return; }
      const s = await getBrowserSupabase()?.auth.setSession({ access_token: j.access_token, refresh_token: j.refresh_token });
      if (!s || s.error) { setErr("Login नहीं हुआ। फिर से करें।"); setBusy(false); return; }
      forgetStaffHere(); markStaff([]);
      window.location.replace("/poster/work");     // a full load: nothing of an earlier login stays on the screen
    } catch { setErr("Internet नहीं है। फिर से करें।"); setBusy(false); }
  }
  return (
    <form onSubmit={submit} className="rounded-2xl border border-border bg-surface p-6">
      <h1 className="text-xl font-semibold tracking-tight">Staff login</h1>
      <p className="mt-1 text-sm text-muted">कंपनी से मिला mobile और password डालें।</p>
      {other && <p className="mt-3 rounded-lg bg-surface2 p-3 text-xs text-muted">इस phone में दूसरा account खुला है। Staff login करने पर वो यहाँ से बंद हो जाएगा।</p>}
      <div className="mt-5 space-y-4">
        <label className="block text-sm font-medium">Mobile number<input required type="tel" inputMode="tel" autoComplete="username" maxLength={16} value={phone} onChange={(e) => setPhone(e.target.value)} className={box} /></label>
        <label className="block text-sm font-medium">Password
          <span className="mt-1.5 flex items-center rounded-lg border border-border bg-surface focus-within:border-brand">
            <input required type={show ? "text" : "password"} autoComplete="current-password" autoCapitalize="none" maxLength={100} value={pw} onChange={(e) => setPw(e.target.value)} className="w-0 min-w-0 flex-1 bg-transparent px-3 py-2.5 text-sm outline-none" />
            <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Hide password" : "Show password"} className="px-3 text-brand-ink">{show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
          </span></label>
        {err && <p role="alert" className="text-sm text-danger">{err}</p>}
        <button disabled={busy} className="inline-flex w-full items-center justify-center gap-2 rounded-lg grad-brand px-4 py-3 text-sm font-semibold text-white disabled:opacity-60">{busy && <LoaderCircle className="h-4 w-4 animate-spin" />}Staff login</button>
        <p className="text-center text-xs text-muted">Password भूल गए? अपनी कंपनी के मालिक से नया password लें।</p>
      </div>
    </form>
  );
}
