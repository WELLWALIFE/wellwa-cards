"use client";
// One gold scheme member: the passbook, take an instalment (WhatsApp the receipt), use it on a bill, or close it early with a note.
// The owner can take back the last instalment on the day it was written (typed wrong), with a reason.
import { noLoad } from "@/lib/say";
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Ban, Check, LoaderCircle, MessageCircle, Printer, ReceiptText, Undo2 } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { useT } from "@/lib/poster-i18n";
import { ErrNote } from "@/components/poster/err-note";
import { useWorkspace } from "@/components/orders/orders-common";
import { inr, paiseOf, type JwSetup, type Payment } from "@/lib/jewellery";
import type { SchemeRow, SchemeState } from "@/lib/jewellery-finance";
import { undoable } from "@/lib/jewellery-undo";
import { SchemePassbook } from "@/components/jewellery/finance-docs";
import { PageHelp } from "@/components/jewellery/page-help";

type Ans = { scheme: SchemeRow; state: SchemeState; today: string; link: string; shop: string; access?: { owner: boolean }; error?: string };

function Member() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const sp = useSearchParams();
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const ws = useWorkspace();
  const [d, setD] = useState<Ans | null>(null);
  const [setup, setSetup] = useState<JwSetup | null>(null);
  const [err, setErr] = useState("");
  const [pay, setPay] = useState({ mode: "cash" as Payment["mode"], amount: "", ref: "", send: true });
  const [closing, setClosing] = useState(false);
  const [note, setNote] = useState("");
  const [undoing, setUndoing] = useState(false);
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; t: string; link?: string } | null>(sp.get("new") ? { ok: true, t: T("✅ Member added.", "✅ मेंबर जुड़ गया।") } : null);
  const asQ = ws.q ? `?${ws.q}` : "";
  const amp = ws.q ? `?${ws.q}&` : "?";
  const load = useCallback(async () => {
    const [r, h] = await Promise.all([api<Ans>(`/api/jewellery/schemes/${id}${asQ}`, { fresh: true }), api<{ setup: JwSetup }>(`/api/jewellery${asQ}`)]);
    if (!r.ok) { setErr(r.data?.error || noLoad()); return; }
    setD(r.data); if (h.ok) setSetup(h.data.setup);
    setPay((p) => (p.amount ? p : { ...p, amount: String(r.data.scheme.plan.monthlyPaise / 100) }));
  }, [id, asQ]);
  useEffect(() => { (async () => { if (!(await isLoggedIn())) { router.replace(`/login?next=${encodeURIComponent(location.pathname)}`); return; } void load(); })(); }, [router, load]);

  async function act(action: string, extra: Record<string, unknown> = {}) {
    setBusy(action); setMsg(null);
    const r = await api<{ scheme?: SchemeRow; state?: SchemeState; sent?: { sent: boolean; link: string; error?: string } | null; undone?: number; error?: string; link?: string }>(`/api/jewellery/schemes/${id}`, { method: "PATCH", json: { as: ws.as || undefined, action, ...extra } });
    setBusy("");
    if (!r.ok) { setMsg({ ok: false, t: r.data.error || T("Could not save.", "Save नहीं हुआ।") }); return; }
    if (action === "send") { const s = r.data as { sent?: boolean; link?: string; error?: string }; setMsg(s.sent ? { ok: true, t: T("✅ Sent.", "✅ भेज दिया।") } : { ok: false, t: s.error || "", link: s.link }); return; }
    if (r.data.scheme && r.data.state) setD((x) => (x ? { ...x, scheme: r.data.scheme!, state: r.data.state! } : x));
    const s = r.data.sent;
    setMsg(s && !s.sent ? { ok: false, t: `${T("Saved, WhatsApp not sent", "Save हुआ, WhatsApp नहीं गया")}: ${s.error ?? ""}`, link: s.link } : action === "undo" ? { ok: true, t: T(`✅ Instalment of ${inr(r.data.undone ?? 0, true)} removed. The passbook is worked out again without it.`, `✅ ${inr(r.data.undone ?? 0, true)} की किस्त हटा दी। पासबुक का हिसाब उसके बिना दोबारा बना है।`) } : { ok: true, t: T("✅ Saved.", "✅ Save हो गया।") });
    setClosing(false); setUndoing(false); setWhy("");
  }

  if (err) return <ErrNote err={err} />;
  if (!d || !setup) return <div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
  const { scheme: s, state: st } = d;
  // The newest instalment, when it was written today: the owner can take it back.
  const last = s.status === "active" && d.access?.owner ? undoable(s.payments, d.today) : null;
  const btn = "inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2 text-sm font-semibold disabled:opacity-50";
  return (
    <div className="space-y-3">
      <style>{`@media print { body * { visibility: hidden !important; } .jw-doc, .jw-doc * { visibility: visible !important; } .jw-doc { position: absolute; left: 0; top: 0; width: 100%; } @page { margin: 10mm; } }`}</style>
      <Link href={`/poster/jewellery/schemes${asQ}`} className="inline-flex items-center gap-1 text-sm font-semibold text-muted print:hidden"><ArrowLeft className="h-4 w-4" /> {T("Gold scheme", "गोल्ड स्कीम")}</Link>
      <PageHelp k="scheme" />
      <div className="flex flex-wrap gap-2 print:hidden">
        <button type="button" disabled={!!busy} onClick={() => void act("send")} className={`${btn} !border-[#25D366] !text-[#128C7E]`}><MessageCircle className="h-4 w-4" /> {T("Send passbook", "पासबुक भेजें")}</button>
        <button type="button" onClick={() => window.print()} className={btn}><Printer className="h-4 w-4" /> {T("Print", "Print")}</button>
        {s.status === "active" && <Link href={`/poster/jewellery/bill${amp}scheme=${s.id}`} className={`${btn} grad-brand !border-transparent text-white`}><ReceiptText className="h-4 w-4" /> {T("Use on a bill", "बिल में लगाएँ")}</Link>}
        {s.status === "active" && <button type="button" onClick={() => setClosing(!closing)} className={`${btn} text-danger`}><Ban className="h-4 w-4" /> {T("Close early", "बीच में बंद")}</button>}
        {last && <button type="button" onClick={() => { setWhy(""); setUndoing(!undoing); }} className={`${btn} text-danger`}><Undo2 className="h-4 w-4" /> {T("Undo last instalment", "आख़िरी किस्त हटाएँ")}</button>}
      </div>
      {s.status === "active" && !st.complete && (
        <section className="space-y-2 rounded-2xl border border-border bg-surface p-3 print:hidden">
          <p className="text-sm font-bold">{T("Take an instalment", "किस्त लें")} <span className="font-normal text-muted">· {st.installments}/{s.plan.months}{st.behind ? ` · ${st.behind} ${T("behind", "बाकी")}` : ""}</span></p>
          <div className="flex flex-wrap gap-2">
            <select value={pay.mode} onChange={(e) => setPay({ ...pay, mode: e.target.value as Payment["mode"] })} className="rounded-lg border border-border bg-surface px-2 py-2 text-sm"><option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option><option value="bank">Bank</option></select>
            <input value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} inputMode="decimal" className="w-28 rounded-lg border border-border bg-surface px-2 py-2 text-sm" placeholder="₹" />
            <input value={pay.ref} onChange={(e) => setPay({ ...pay, ref: e.target.value })} className="w-28 rounded-lg border border-border bg-surface px-2 py-2 text-sm" placeholder="Ref / UTR" />
            <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={pay.send} onChange={(e) => setPay({ ...pay, send: e.target.checked })} /> WhatsApp</label>
            <button type="button" disabled={!!busy || paiseOf(pay.amount) <= 0} onClick={() => void act("pay", { payment: { mode: pay.mode, paise: paiseOf(pay.amount), ref: pay.ref }, send: pay.send })} className="inline-flex items-center gap-1.5 rounded-lg grad-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy === "pay" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} {T("Save", "Save")}</button>
          </div>
        </section>
      )}
      {s.status === "active" && st.complete && <p className="rounded-xl bg-good/10 px-3 py-2 text-sm font-semibold text-good print:hidden">{st.matured ? T(`All paid and matured — ${inr(st.value)} can go on a bill (with the bonus).`, `सब जमा और समय पूरा — ${inr(st.value)} बिल में लग सकता है (बोनस के साथ)।`) : T(`All paid. The bonus comes on ${st.maturity}; using it earlier gives the deposits only.`, `सब जमा। बोनस ${st.maturity} से मिलेगा; पहले लगाने पर सिर्फ़ जमा रकम।`)}</p>}
      {undoing && last && (
        <div className="space-y-2 rounded-2xl border border-danger/40 bg-red-50/40 p-3 print:hidden">
          <p className="text-sm font-semibold">{T(`Typed wrong? Remove today's instalment of ${inr(last.paise, true)}.`, `गलत लिख गया? आज की ${inr(last.paise, true)} की किस्त हटाएँ।`)}</p>
          <p className="text-xs text-muted">{T("Only the newest instalment, only on the day it was written. The reason stays on the scheme. A receipt already sent on WhatsApp is not taken back: tell the member.", "सिर्फ़ सबसे नई किस्त, और सिर्फ़ उसी दिन जिस दिन लिखी गई। कारण स्कीम पर लिखा रहेगा। WhatsApp पर गई रसीद वापस नहीं होती: मेंबर को बता दें।")}</p>
          <input value={why} onChange={(e) => setWhy(e.target.value)} maxLength={120} className="w-full rounded-lg border border-border bg-surface px-2 py-2 text-sm" placeholder={T("Why? (typed twice, wrong amount, wrong member…)", "क्यों? (दो बार लिख गई, गलत रकम, गलत मेंबर…)")} />
          <button type="button" disabled={why.trim().length < 3 || !!busy} onClick={async () => { if (await confirmSheet({ title: T(`Remove the instalment of ${inr(last.paise, true)}?`, `${inr(last.paise, true)} की किस्त हटाएँ?`), body: T("The passbook will stand as if this instalment was never taken. If the member really paid, give the money back or take the right instalment again.", "पासबुक ऐसी हो जाएगी जैसे यह किस्त कभी आई ही नहीं। अगर मेंबर ने सच में पैसे दिए थे तो लौटा दें या सही किस्त दोबारा लें।"), ok: T("Yes, remove", "हाँ, हटाएँ"), danger: true })) void act("undo", { reason: why, at: last.at }); }} className="rounded-lg bg-danger px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy === "undo" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : T("Remove this instalment", "यह किस्त हटाएँ")}</button>
        </div>
      )}
      {closing && (
        <div className="flex flex-wrap gap-2 print:hidden">
          <input value={note} onChange={(e) => setNote(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-2 py-2 text-sm" placeholder={T("How were the deposits settled? (returned in cash / …)", "जमा पैसे कैसे निपटाए? (नकद लौटाए / …)")} />
          <button type="button" disabled={!note.trim() || !!busy} onClick={() => void act("close", { note })} className="rounded-lg bg-danger px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{T("Close the scheme", "स्कीम बंद करें")}</button>
        </div>
      )}
      {msg && <p className={`text-sm font-semibold print:hidden ${msg.ok ? "text-good" : "text-danger"}`}>{msg.t} {msg.link && <a href={msg.link} target="_blank" rel="noreferrer" className="underline">{T("Send it yourself →", "खुद भेजें →")}</a>}</p>}
      {s.close_note && <p className="text-xs text-muted print:hidden">{s.close_note}</p>}
      <div className="overflow-x-auto rounded-2xl border border-border"><SchemePassbook s={s} st={st} setup={setup} shop={d.shop} /></div>
    </div>
  );
}

export default function MemberPage() {
  return <Suspense fallback={<div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>}><Member /></Suspense>;
}
