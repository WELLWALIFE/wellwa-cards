"use client";
// The customer's side of a "More tools" form (/f/<username>/<kind>[/<id>]): the boxes marked public for that tool, one button.
import { useState } from "react";
import type { BizField } from "@/lib/biz";

export function BizPublicForm({ username, kind, id, fields, questions, button, hi }: { username: string; kind: string; id?: string; fields: BizField[]; questions?: string[]; button: string; hi: boolean }) {
  const [v, setV] = useState<Record<string, string>>({});
  const [ans, setAns] = useState<string[]>([]);
  const [trap, setTrap] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState("");
  const T = (en: string, h: string) => (hi ? h : en);
  const inp = "mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3 py-2.5 text-base text-black";
  async function send(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr("");
    const values = { ...v, ...(questions ? { answers: questions.map((q, i) => `${q}\n→ ${ans[i] ?? ""}`).join("\n\n") } : {}) };
    try {
      const r = await fetch("/api/f", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username, kind, id, values, website: trap }) });
      const j = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (r.ok && j.ok) setDone(true); else setErr(j.error || T("Could not send. Please try again.", "नहीं गया। दोबारा कोशिश करें।"));
    } catch { setErr(T("No internet. Please try again.", "इंटरनेट नहीं है। दोबारा कोशिश करें।")); }
    setBusy(false);
  }
  if (done) return <p className="rounded-xl bg-green-50 px-4 py-6 text-center text-base font-bold text-green-800">✅ {T("Received. Thank you! We will contact you soon.", "मिल गया। धन्यवाद! हम जल्दी संपर्क करेंगे।")}</p>;
  return (
    <form onSubmit={send} className="space-y-3">
      {questions?.map((q, i) => <label key={i} className="block text-sm font-semibold text-neutral-700">{q}<textarea rows={2} required className={inp} value={ans[i] ?? ""} onChange={(e) => { const n = [...ans]; n[i] = e.target.value; setAns(n); }} /></label>)}
      {fields.filter((f) => !(questions && f.key === "answers")).map((f) => (
        <label key={f.key} className="block text-sm font-semibold text-neutral-700">{hi ? f.hi : f.en}{!f.req && <span className="font-normal text-neutral-400"> ({T("optional", "ज़रूरी नहीं")})</span>}
          {f.type === "long"
            ? <textarea rows={3} required={f.req} className={inp} value={v[f.key] ?? ""} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} />
            : <input required={f.req} className={inp} inputMode={f.type === "phone" || f.type === "number" ? "numeric" : undefined} maxLength={f.type === "phone" ? 14 : 200} placeholder={f.ph} value={v[f.key] ?? ""} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} />}
        </label>
      ))}
      <input tabIndex={-1} autoComplete="off" aria-hidden className="hidden" value={trap} onChange={(e) => setTrap(e.target.value)} />
      {err && <p role="alert" className="text-sm font-semibold text-red-600">{err}</p>}
      <button type="submit" disabled={busy} className="w-full rounded-xl bg-[#0b5cff] px-4 py-3 text-base font-bold text-white disabled:opacity-60">{busy ? "…" : button}</button>
    </form>
  );
}
