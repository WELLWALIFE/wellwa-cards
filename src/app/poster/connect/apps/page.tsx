"use client";
// Shubhora inside ChatGPT and Claude (owner, 27 Dec 2026): the address to put there, the steps, and who has been let in.
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronLeft, Copy, LoaderCircle, Trash2 } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { goBack } from "@/lib/nav-back";
import { confirmSheet } from "@/components/poster/confirm-sheet";

type App = { id: string; app: string; scope: "read" | "write"; used_at: string; created_at: string };
type Data = { ready: boolean; apps: App[]; url: string };
export default function OutsideApps() {
  const { lang } = useT(); const hi = lang !== "en"; const T = (en: string, h: string) => (hi ? h : en);
  const router = useRouter();
  const [d, setD] = useState<Data | null>(null);
  const [fail, setFail] = useState(false);
  const [copied, setCopied] = useState(false);
  const load = useCallback(async () => { setFail(false); const r = await api<Data>("/api/oauth/apps", { fresh: true }).catch(() => null); if (r?.ok) setD(r.data); else setFail(true); }, []);
  useEffect(() => { void (async () => { if (!(await isLoggedIn())) { router.replace("/login?next=/poster/connect/apps"); return; } void load(); })(); }, [load, router]);
  const out = async (a: App) => {
    if (!(await confirmSheet({ title: T(`Close ${a.app}'s login?`, `${a.app} का login बंद करें?`), body: T("It will no longer see your business. You can connect it again.", "वह आपका business नहीं देख पाएगा। दोबारा जोड़ सकते हैं।"), ok: T("Close it", "बंद करें"), danger: true }))) return;
    await api(`/api/oauth/apps?id=${a.id}`, { method: "DELETE" }).catch(() => null); void load();
  };
  const day = (v: string) => new Date(v).toLocaleDateString(hi ? "hi-IN" : "en-IN", { day: "numeric", month: "short" });
  const ways: [string, string[]][] = [
    ["Claude", [T("Open claude.ai → Settings → Connectors.", "claude.ai खोलें → Settings → Connectors।"), T("“Add custom connector”, name: Shubhora, and paste the address above.", "“Add custom connector” दबाएँ, नाम: Shubhora, और ऊपर वाला पता paste करें।"), T("Press Connect, and say yes on Shubhora's page.", "Connect दबाएँ और Shubhora के page पर ‘हाँ’ करें।")]],
    ["ChatGPT", [T("Open chatgpt.com → Settings → Apps (or Connectors). If there is no way to add your own, switch on Developer mode there; some plans do not have it.", "chatgpt.com खोलें → Settings → Apps (या Connectors)। अपना जोड़ने का रास्ता न दिखे तो वहीं Developer mode चालू करें; कुछ plans में यह नहीं है।"), T("Create a new one, name: Shubhora, paste the address above, login: OAuth.", "नया बनाएँ, नाम: Shubhora, ऊपर वाला पता paste करें, login: OAuth।"), T("Connect, and say yes on Shubhora's page.", "Connect करें और Shubhora के page पर ‘हाँ’ करें।")]],
  ];
  return (
    <main className="mx-auto max-w-2xl space-y-3 px-4 py-4">
      <div className="flex items-center gap-1"><button type="button" onClick={() => goBack(router, "/poster/connect")} aria-label={T("Back", "पीछे")} className="-ml-2 grid h-11 w-9 place-items-center"><ChevronLeft className="h-5 w-5" /></button><h1 className="text-lg font-bold">ChatGPT {T("and", "और")} Claude</h1></div>
      {fail && <button type="button" onClick={() => void load()} className="min-h-11 rounded-xl border border-border bg-surface2 px-4 text-sm font-semibold">{T("Could not load. Try again.", "नहीं खुला। फिर कोशिश करें।")}</button>}
      {!d && !fail && <LoaderCircle className="h-5 w-5 animate-spin text-muted" />}
      {d && !d.ready && <p className="rounded-2xl border bg-surface p-4 text-sm">{T("This will be ready in a little while.", "यह सुविधा कुछ देर में चालू होगी।")}</p>}
      {d?.ready && <>
        <section className="rounded-2xl border bg-surface p-4">
          <p className="text-sm">{T("If you use ChatGPT or Claude, ask about your business there: “How much is still to come from customers?”, “Remind me at 5 to call Ravi.”", "ChatGPT या Claude चलाते हैं तो अपने business की बात वहीं पूछें: “कितना उधार बाकी है?”, “5 बजे रवि को call की याद दिलाना।”")}</p>
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-border bg-bg p-2 pl-3"><code className="min-w-0 flex-1 break-all text-xs">{d.url}</code>
            <button type="button" onClick={() => void (async () => { try { await navigator.clipboard.writeText(d.url); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* it can be read and typed */ } })()} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-brand px-3 text-xs font-semibold text-white">{copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}{copied ? T("Copied", "Copy हो गया") : "Copy"}</button></div>
        </section>
        {d.apps.length > 0 && <section className="rounded-2xl border bg-surface p-4"><h2 className="text-sm font-semibold">{T("Connected", "जुड़े हुए")}</h2><ul className="divide-y divide-border">{d.apps.map((a) => (
          <li key={a.id} className="flex items-center gap-2 py-2"><div className="min-w-0 flex-1"><p className="text-sm font-semibold">{a.app}</p><p className="text-xs text-muted">{a.scope === "write" ? T("Can look, and add customers and reminders", "देख सकता है, customer और reminder जोड़ सकता है") : T("Can only look", "सिर्फ़ देख सकता है")} · {T("last used", "आख़िरी बार")} {day(a.used_at)}</p></div>
            <button type="button" onClick={() => void out(a)} aria-label={T(`Close ${a.app}'s login`, `${a.app} का login बंद करें`)} className="grid h-11 w-11 place-items-center rounded-xl text-muted hover:bg-surface2"><Trash2 className="h-4 w-4" /></button></li>))}</ul></section>}
        {ways.map(([name, steps]) => <section key={name} className="rounded-2xl border bg-surface p-4"><h2 className="text-sm font-semibold">{T(`How to connect ${name}`, `${name} कैसे जोड़ें`)}</h2><ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm">{steps.map((x) => <li key={x}>{x}</li>)}</ol></section>)}
      </>}
    </main>
  );
}
