"use client";
// ChatGPT or Claude asks to be let into Shubhora (src/app/api/oauth/[step]/route.ts): the owner sees who asks and what it will see,
// and says yes or no. Reached only from those apps. Looking is asked for; adding is a tick that starts off.
import { useEffect, useState } from "react";
import { Check, LoaderCircle, ShieldCheck, X } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";

type Ask = { app?: string; scope?: "read" | "write"; no?: string };
export default function AllowApp() {
  const { lang } = useT(); const hi = lang !== "en"; const T = (en: string, h: string) => (hi ? h : en);
  const [a, setA] = useState<Ask | null>(null);
  const [write, setWrite] = useState(false);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  useEffect(() => { void (async () => {
    const q = window.location.search;
    if (!(await isLoggedIn())) { window.location.replace(`/login?next=${encodeURIComponent(`/poster/allow${q}`)}`); return; }
    const r = await api<Ask & { error?: string }>(`/api/oauth/ask${q}`, { fresh: true }).catch(() => null);
    setA(r?.ok ? r.data : { no: r?.status === 403 ? "staff" : "net" });
  })(); }, []);
  const answer = async (allow: boolean) => {
    setBusy(allow ? "yes" : "no"); setErr("");
    const r = await api<{ to?: string; error?: string }>("/api/oauth/ask", { method: "POST", body: JSON.stringify({ query: window.location.search.slice(1), allow, write }) }).catch(() => null);
    if (r?.ok && r.data.to) { window.location.href = r.data.to; return; }
    setBusy(""); setErr(r?.data?.error ?? T("It did not go through. Start again from the app.", "पूरा नहीं हुआ। उस app से फिर शुरू करें।"));
  };
  const why: Record<string, string> = {
    staff: T("Only the owner's login can do this.", "यह सिर्फ़ मालिक के login से होगा।"), net: T("Could not load. Check the internet and open it again.", "नहीं खुला। Internet देखकर फिर खोलें।"),
    ready: T("This will be ready in a little while.", "यह सुविधा कुछ देर में चालू होगी।"),
  };
  if (!a) return <main className="grid min-h-[60vh] place-items-center"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></main>;
  if (a.no || !a.app) return <main className="mx-auto max-w-md px-4 py-10"><p role="alert" className="rounded-2xl border bg-surface p-4 text-sm">{why[a.no ?? ""] ?? T("This request is not right, so nothing was opened. Start again from ChatGPT or Claude.", "यह request सही नहीं है, इसलिए कुछ नहीं खोला गया। ChatGPT या Claude से फिर शुरू करें।")}</p></main>;
  const see = [T("Your sales, dues, stock and expenses", "आपकी बिक्री, उधार, stock और ख़र्च"), T("Your customers: names, numbers and what they asked", "आपके customers: नाम, number और उनकी बात"), T("Answers from your AI Manager, also about staff and salary", "आपके AI Manager के जवाब, staff और salary के भी")];
  const never = [T("send a message to anyone", "किसी को message भेजना"), T("send or take money", "पैसे भेजना या लेना"), T("change or delete anything", "कुछ बदलना या हटाना")];
  return (
    <main className="mx-auto max-w-md px-4 py-6">
      <section className="space-y-4 rounded-2xl border bg-surface p-5">
        <h1 className="flex items-center gap-2 text-lg font-bold"><ShieldCheck className="h-5 w-5 shrink-0 text-brand" />{T(`Let ${a.app} into your Shubhora?`, `${a.app} को अपने Shubhora में आने दें?`)}</h1>
        <div><p className="text-sm font-semibold">{T("It will see", "यह देख पाएगा")}</p><ul className="mt-1 space-y-1">{see.map((x) => <li key={x} className="flex gap-2 text-sm"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />{x}</li>)}</ul></div>
        <label className="flex min-h-11 items-start gap-2 rounded-xl border border-border p-3 text-sm"><input type="checkbox" checked={write} onChange={(e) => setWrite(e.target.checked)} className="mt-0.5 h-4 w-4" /><span>{T("It may also add customers and reminders", "नए customer और reminder जोड़ भी सके")}</span></label>
        <div><p className="text-sm font-semibold">{T("It can never", "यह कभी नहीं कर पाएगा")}</p><ul className="mt-1 space-y-1">{never.map((x) => <li key={x} className="flex gap-2 text-sm text-muted"><X className="mt-0.5 h-4 w-4 shrink-0" />{x}</li>)}</ul></div>
        <p className="text-xs text-muted">{T(`What it reads goes to ${a.app}, under its own rules. You can close this any time in Connections.`, `जो यह पढ़ेगा वह ${a.app} के पास जाएगा, उसके अपने नियमों से। Connections में जाकर इसे कभी भी बंद कर सकते हैं।`)}</p>
        <p className="text-sm font-semibold">{T(`Press Yes only if you started this in ${a.app} just now. If somebody sent you a link, press No.`, `“हाँ” तभी दबाएँ जब आपने अभी ${a.app} में यह खुद शुरू किया हो। किसी ने link भेजा है, तो “नहीं” दबाएँ।`)}</p>
        {err && <p role="alert" className="text-sm text-rose-600">{err}</p>}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" disabled={!!busy} onClick={() => void answer(false)} className="min-h-12 rounded-xl border border-border bg-surface2 px-4 text-sm font-semibold disabled:opacity-60">{T("No", "नहीं")}</button>
          <button type="button" disabled={!!busy} onClick={() => void answer(true)} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white disabled:opacity-60">{busy === "yes" && <LoaderCircle className="h-4 w-4 animate-spin" />}{T("Yes, let it in", "हाँ, आने दें")}</button>
        </div>
      </section>
    </main>
  );
}
