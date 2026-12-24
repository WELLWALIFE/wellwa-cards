"use client";
// AI Manager → ask it anything about the business, on the screen (the same answer as on WhatsApp: answerOwner in src/lib/ai-manager.ts).
import { useState } from "react";
import { Loader2, Send } from "lucide-react";
import { api } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";

export function ManagerAsk() {
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const [q, setQ] = useState(""), [busy, setBusy] = useState(false), [said, setSaid] = useState<{ q: string; a: string } | null>(null);
  async function ask(question: string) {
    if (busy || question.trim().length < 3) return;
    setBusy(true); setQ(question);
    const r = await api<{ answer?: string; error?: string }>("/api/manager", { method: "POST", json: { action: "ask", question } }).catch(() => null);
    setBusy(false);
    setSaid({ q: question, a: r?.ok && r.data.answer ? r.data.answer : r?.data.error || T("No answer came. Try again.", "जवाब नहीं आया, फिर से पूछें।") });
    if (r?.ok) setQ("");
  }
  const ready = [T("How much did we sell this month?", "इस महीने कितनी बिक्री हुई?"), T("Whose work is late?", "किसका काम देर से है?"), T("Who owes us money?", "किससे पैसे लेने हैं?"), T("What is low in stock?", "कौन सा माल कम है?")];
  return (
    <section className="rounded-2xl border border-border bg-surface p-4">
      <h2 className="text-sm font-bold">{T("Ask your AI Manager", "AI Manager से पूछें")}</h2>
      <form onSubmit={(e) => { e.preventDefault(); void ask(q); }} className="mt-3 grid grid-cols-[1fr_auto] gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} maxLength={500} aria-label={T("Your question", "आपका सवाल")} placeholder={T("Write your question", "अपना सवाल लिखें")} className="w-full rounded-xl border border-border bg-bg px-3 py-2.5 text-sm outline-none focus:border-brand" />
        <button disabled={busy || q.trim().length < 3} aria-label={T("Ask", "पूछें")} className="grid place-items-center rounded-xl bg-brand px-4 text-white disabled:opacity-60">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}</button>
      </form>
      {said ? <div className="mt-3 rounded-xl bg-surface2 p-3 text-sm"><p className="text-xs text-muted">{said.q}</p><p className="mt-1 whitespace-pre-wrap leading-relaxed">{said.a.replace(/\*/g, "")}</p></div>
        : <div className="mt-2 flex flex-wrap gap-1.5">{ready.map((x) => <button type="button" key={x} disabled={busy} onClick={() => void ask(x)} className="rounded-full border border-border bg-surface2 px-3 py-1.5 text-xs font-semibold disabled:opacity-60">{x}</button>)}</div>}
    </section>
  );
}
