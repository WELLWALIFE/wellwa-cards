"use client";
// The customer's side of a "More tools" form (/f/<username>/<kind>[/<id>]): the boxes marked public for that tool, one button.
import { useState } from "react";
import type { BizField } from "@/lib/biz";
import { askOf } from "@/lib/biz";

export function BizPublicForm({ username, kind, id, by, fields, questions, button, hi }: { username: string; kind: string; id?: string; /** a referral: the record of the person whose link this is */ by?: string; fields: BizField[]; questions?: string[]; button: string; hi: boolean }) {
  const [mine, setMine] = useState("");
  const [copied, setCopied] = useState(false);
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
      const r = await fetch("/api/f", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username, kind, id, by, values, website: trap, hi }) });
      const j = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string; id?: string };
      if (r.ok && j.ok) { if (j.id && id) setMine(`${location.origin}/f/${username}/${kind}/${id}?by=${j.id}`); setDone(true); } else setErr(j.error || T("Could not send. Please try again.", "नहीं गया। दोबारा कोशिश करें।"));
    } catch { setErr(T("No internet. Please try again.", "इंटरनेट नहीं है। दोबारा कोशिश करें।")); }
    setBusy(false);
  }
  // A referral: the person's own link to send to friends.
  if (done && mine) return (
    <div className="space-y-3 text-center">
      <p className="rounded-xl bg-green-50 px-4 py-4 text-base font-bold text-green-800">✅ {T("You are in. This is your own link — send it to your friends.", "आप जुड़ गए। ये आपका अपना लिंक है — अपने दोस्तों को भेजें।")}</p>
      <p className="break-all rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-left text-[13px] text-neutral-700">{mine}</p>
      <a href={`https://wa.me/?text=${encodeURIComponent(mine)}`} target="_blank" rel="noreferrer" className="block w-full rounded-xl bg-[#25D366] px-4 py-3 text-base font-bold text-white">{T("Send on WhatsApp", "WhatsApp पर भेजें")}</a>
      <button type="button" onClick={() => { void navigator.clipboard?.writeText(mine).then(() => setCopied(true)).catch(() => {}); }} className="w-full rounded-xl border border-neutral-300 px-4 py-3 text-base font-bold text-black">{copied ? T("Copied ✓", "कॉपी हो गया ✓") : T("Copy the link", "लिंक कॉपी करें")}</button>
    </div>
  );
  if (done) return <p className="rounded-xl bg-green-50 px-4 py-6 text-center text-base font-bold text-green-800">✅ {T("Received. Thank you! We will contact you soon.", "मिल गया। धन्यवाद! हम जल्दी संपर्क करेंगे।")}</p>;
  return (
    <form onSubmit={send} className="space-y-3">
      {questions?.map((q, i) => { const a = askOf(q); const put = (val: string) => { const n = [...ans]; n[i] = val; setAns(n); };
        return a.kind === "text"
          ? <label key={i} className="block text-sm font-semibold text-neutral-700">{q}<textarea rows={2} required className={inp} value={ans[i] ?? ""} onChange={(e) => put(e.target.value)} /></label>
          : <div key={i} className="text-sm font-semibold text-neutral-700"><p>{a.text}</p>
              <div className="mt-1 flex flex-wrap gap-2">{a.opts.map((o) => <button key={o} type="button" aria-pressed={ans[i] === o} aria-label={a.kind === "stars" ? `${o} / 5` : o} onClick={() => put(o)} className={a.kind === "stars" ? `text-3xl leading-none ${Number(ans[i] ?? 0) >= Number(o) ? "text-amber-400" : "text-neutral-300"}` : `rounded-full border px-4 py-2 text-base ${ans[i] === o ? "border-black bg-black text-white" : "border-neutral-300 bg-white text-black"}`}>{a.kind === "stars" ? "★" : o}</button>)}</div>
              <input tabIndex={-1} aria-hidden required value={ans[i] ?? ""} onChange={() => {}} className="h-0 w-full opacity-0" />
            </div>; })}
      {fields.filter((f) => !(questions && f.key === "answers")).map((f) => (
        <label key={f.key} className="block text-sm font-semibold text-neutral-700">{hi ? f.hi : f.en}{!f.req && <span className="font-normal text-neutral-400"> ({T("optional", "ज़रूरी नहीं")})</span>}
          {f.type === "long"
            ? <textarea rows={3} required={f.req} className={inp} value={v[f.key] ?? ""} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} />
            : f.type === "select"
            ? <select required={f.req} className={inp} value={v[f.key] ?? ""} onChange={(e) => setV({ ...v, [f.key]: e.target.value })}><option value="">—</option>{(f.opts ?? []).map((o) => <option key={o[0]} value={o[0]}>{hi ? o[2] : o[1]}</option>)}</select>
            : <input type={f.type === "date" ? "date" : "text"} required={f.req} className={inp} inputMode={f.type === "phone" || f.type === "number" ? "numeric" : undefined} maxLength={f.type === "phone" ? 14 : 200} placeholder={f.ph} value={v[f.key] ?? ""} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} />}
        </label>
      ))}
      <input tabIndex={-1} autoComplete="off" aria-hidden className="hidden" value={trap} onChange={(e) => setTrap(e.target.value)} />
      {err && <p role="alert" className="text-sm font-semibold text-red-600">{err}</p>}
      <button type="submit" disabled={busy} className="w-full rounded-xl bg-[#0b5cff] px-4 py-3 text-base font-bold text-white disabled:opacity-60">{busy ? "…" : button}</button>
    </form>
  );
}
