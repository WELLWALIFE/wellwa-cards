"use client";
// Recurring bills: the same bill for a customer every month (or 3 / 6 / 12 months) by itself — fees, rent, tiffin, AMC. The daily
// run makes the bill on its day and sends it on the shop's linked WhatsApp; the customer's link has the UPI QR / Pay online.
import { noLoad, noNet } from "@/lib/say";
import { useCallback, useEffect, useState } from "react";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, LoaderCircle, Pause, Play, Plus, Repeat, Trash2 } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { ErrNote } from "@/components/poster/err-note";
import { useWorkspace } from "@/components/orders/orders-common";
import { shopLabel, useGeneral } from "@/components/mobile/general";
import { inr, paiseOf } from "@/lib/jewellery";
import { RECUR_EVERY, type RecurPlan } from "@/lib/recurring";

type Ans = { plans: RecurPlan[]; gstOn: boolean; today: string; /** the bills go to the customers by themselves (owner's switch, on unless turned off) */ send?: boolean; error?: string };
const EMPTY = { id: "", name: "", phone: "", what: "", amount: "", gstBp: 1800, day: 1, every: 1, until: "" };
const nice = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

export default function RecurringPage() {
  const router = useRouter();
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const g = useGeneral();
  const ws = useWorkspace();
  const asQ = ws.q ? `?${ws.q}` : "";
  const [d, setD] = useState<Ans | null>(null);
  const [err, setErr] = useState("");
  const [f, setF] = useState<typeof EMPTY | null>(null);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState<{ ok: boolean; t: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await api<Ans>(`/api/mobile/recurring${asQ}`, { fresh: true });
      if (!r.ok) { setErr(r.data?.error || noLoad()); return; }
      setD(r.data);
    } catch { setErr(noNet()); }
  }, [asQ]);
  useEffect(() => { (async () => { if (navigator.onLine && !(await isLoggedIn())) { router.replace(`/login?next=${encodeURIComponent(location.pathname)}`); return; } void load(); })(); }, [router, load]);

  async function save(plan: Record<string, unknown>, key: string) {
    setBusy(key); setNote(null);
    try {
      const r = await api<{ plans?: RecurPlan[]; error?: string }>("/api/mobile/recurring", { method: "POST", json: { as: ws.as || undefined, plan } });
      if (r.ok && r.data.plans) { setD((x) => (x ? { ...x, plans: r.data.plans! } : x)); setF(null); setNote({ ok: true, t: T("✅ Saved.", "✅ Save हो गया।") }); }
      else setNote({ ok: false, t: r.data?.error || T("Could not save.", "Save नहीं हुआ।") });
    } catch { setNote({ ok: false, t: T("No internet.", "इंटरनेट नहीं है।") }); }
    setBusy("");
  }
  async function remove(p: RecurPlan) {
    if (!(await confirmSheet({ title: T(`Stop ${p.name}'s recurring bill for good?`, `${p.name} का हर बार वाला बिल हमेशा के लिए बंद करें?`), body: T("Bills already made stay. To start it again you will have to set it up again.", "बने हुए बिल रहेंगे। फिर से शुरू करने के लिए इसे दोबारा बनाना होगा।"), ok: T("Stop", "बंद करें"), danger: true, hi }))) return;
    setBusy(p.id);
    try {
      const r = await api<{ plans?: RecurPlan[] }>(`/api/mobile/recurring${asQ ? `${asQ}&` : "?"}id=${p.id}`, { method: "DELETE" });
      if (r.ok && r.data.plans) setD((x) => (x ? { ...x, plans: r.data.plans! } : x));
    } catch { setNote({ ok: false, t: T("No internet.", "इंटरनेट नहीं है।") }); }
    setBusy("");
  }

  if (err) return <ErrNote err={err} />;
  if (!d) return <div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
  const inp = "mt-1 w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm";
  const lab = "block text-[12px] font-semibold text-muted";
  const ok = f && f.name.trim() && f.phone.replace(/\D/g, "").length >= 10 && f.what.trim() && paiseOf(f.amount) >= 100;

  return (
    <div className="space-y-3">
      <Link href={`/poster/mobile${asQ}`} className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-muted"><ArrowLeft className="h-4 w-4" /> {shopLabel(g, hi)}</Link>
      <h1 className="flex items-center gap-2 text-lg font-bold"><Repeat className="h-5 w-5 text-brand" /> {T("Recurring bills", "हर बार वाले बिल")}</h1>
      <p className="text-[13px] text-muted">{T(
        "For money that comes again and again from the same customer — fees, rent, tiffin, a yearly service. Add the customer once: on its day the bill is made by itself (around 11 am) and sent to the customer on your WhatsApp. It shows in All bills and in Udhaar until they pay.",
        "उस पैसे के लिए जो एक ही ग्राहक से बार-बार आता है — fees, किराया, tiffin, सालाना service। ग्राहक एक बार जोड़ें: उसकी तारीख़ पर बिल अपने आप बनता है (सुबह 11 बजे के आस-पास) और आपके WhatsApp से ग्राहक को जाता है। पैसा आने तक वो सारे बिल और उधार में दिखता है।")}</p>

      <label className="flex items-start gap-2 rounded-2xl border border-border bg-surface px-3 py-2.5 text-sm"><input type="checkbox" className="mt-1" disabled={busy === "send"} checked={d.send === true} onChange={(e) => void (async () => { setBusy("send"); try { const r = await api<{ send?: boolean; error?: string }>("/api/mobile/recurring", { method: "POST", json: { as: ws.as || undefined, send: e.target.checked } }); if (r.ok) setD((x) => (x ? { ...x, send: r.data.send === true } : x)); else setNote({ ok: false, t: r.data?.error || T("Could not save.", "Save नहीं हुआ।") }); } catch { setNote({ ok: false, t: T("No internet.", "इंटरनेट नहीं है।") }); } setBusy(""); })()} /><span>{T("Send each bill to the customer by itself on WhatsApp", "हर बिल अपने-आप ग्राहक को WhatsApp पर भेजें")} <span className="text-[12px] text-muted">{T("— from your linked WhatsApp, with what it is for, the month, by when, and the link to pay. Off: the bills are still made; you get a push and send them yourself.", "— आपके जुड़े WhatsApp से, किस चीज़ का, कौन सा महीना, कब तक, और भरने का लिंक। बंद: बिल फिर भी बनते हैं; आपको push आता है और आप खुद भेजते हैं।")}</span></span></label>
      {!f && <button type="button" onClick={() => { setF({ ...EMPTY }); setNote(null); }} className="inline-flex items-center gap-1.5 rounded-xl grad-brand px-4 py-2.5 text-sm font-semibold text-white"><Plus className="h-4 w-4" /> {T("Add a customer", "ग्राहक जोड़ें")}</button>}
      {f && (
        <section className="space-y-3 rounded-2xl border border-border bg-surface p-3">
          <h2 className="text-sm font-bold">{f.id ? T("Change", "बदलें") : T("New recurring bill", "नया हर बार वाला बिल")}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={lab}>{T("Customer name", "ग्राहक का नाम")}<input className={inp} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
            <label className={lab}>{T("Mobile (WhatsApp)", "मोबाइल (WhatsApp)")}<input className={inp} inputMode="numeric" maxLength={14} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></label>
            <label className={lab}>{T("Bill for", "बिल किस चीज़ का")}<input className={inp} placeholder={T("Monthly fees", "महीने की fees")} value={f.what} onChange={(e) => setF({ ...f, what: e.target.value })} /></label>
            <label className={lab}>{T("Amount ₹", "रक़म ₹")}{d.gstOn && <span className="font-normal"> ({T("GST included", "GST शामिल")})</span>}<input className={inp} inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></label>
            <label className={lab}>{T("How often", "कितने समय में")}<select className={inp} value={f.every} onChange={(e) => setF({ ...f, every: Number(e.target.value) })}>{RECUR_EVERY.map((x) => <option key={x.v} value={x.v}>{hi ? x.hi : x.en}</option>)}</select></label>
            <label className={lab}>{T("On which date of the month", "महीने की कौन सी तारीख़")}<select className={inp} value={f.day} onChange={(e) => setF({ ...f, day: Number(e.target.value) })}>{Array.from({ length: 28 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}</select></label>
            <label className={lab}>{T("Last day", "आख़िरी दिन")} <span className="font-normal">({T("empty = goes on", "खाली = चलता रहेगा")})</span><input type="date" className={inp} value={f.until} onChange={(e) => setF({ ...f, until: e.target.value })} /></label>
            {d.gstOn && <label className={lab}>GST %<select className={inp} value={f.gstBp} onChange={(e) => setF({ ...f, gstBp: Number(e.target.value) })}>{[0, 500, 1200, 1800, 2800].map((x) => <option key={x} value={x}>{x / 100}%</option>)}</select></label>}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!ok || !!busy} onClick={() => void save({ id: f.id || undefined, name: f.name, phone: f.phone, what: f.what, paise: paiseOf(f.amount), gstBp: d.gstOn ? f.gstBp : 0, day: f.day, every: f.every, until: f.until || undefined }, "form")} className="inline-flex items-center gap-2 rounded-xl grad-brand px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy === "form" && <LoaderCircle className="h-4 w-4 animate-spin" />}{T("Save", "Save करें")}</button>
            <button type="button" onClick={() => setF(null)} className="rounded-xl border border-border px-4 py-2.5 text-sm font-semibold">{T("Cancel", "रहने दें")}</button>
          </div>
        </section>
      )}
      {note && <p className={`text-sm font-semibold ${note.ok ? "text-good" : "text-danger"}`}>{note.t}</p>}

      {!d.plans.length && !f && <p className="rounded-2xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted">{T("No recurring bills yet.", "अभी कोई हर बार वाला बिल नहीं।")}</p>}
      {d.plans.map((p) => (
        <div key={p.id} className={`rounded-2xl border border-border bg-surface p-3 ${p.on ? "" : "opacity-60"}`}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">{p.name} <span className="font-normal text-muted">· {p.phone}</span></p>
              <p className="text-sm">{p.what} — <b>{inr(p.paise)}</b> · {(() => { const e = RECUR_EVERY.find((x) => x.v === p.every); return e ? (hi ? e.hi : e.en) : ""; })()}{p.until ? ` · ${T("until", "कब तक")} ${p.until}` : ""}</p>
              <p className="mt-0.5 text-[12px] text-muted">{p.on ? `${T("Next bill", "अगला बिल")}: ${nice(p.next)}` : T("Paused — no bills are made", "रुका हुआ — बिल नहीं बन रहे")}{p.lastCode ? ` · ${T("last", "पिछला")}: ${p.lastCode}` : ""}</p>
            </div>
            {busy === p.id && <LoaderCircle className="h-4 w-4 shrink-0 animate-spin text-muted" />}
          </div>
          <div className="mt-2 flex flex-wrap gap-2 text-xs font-semibold">
            <button type="button" disabled={!!busy} onClick={() => { setF({ id: p.id, name: p.name, phone: p.phone, what: p.what, amount: String(p.paise / 100), gstBp: p.gstBp, day: p.day, every: p.every, until: p.until ?? "" }); setNote(null); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="rounded-full border border-border px-3 py-1.5">{T("Change", "बदलें")}</button>
            <button type="button" disabled={!!busy} onClick={() => void save({ ...p, on: !p.on }, p.id)} className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5">{p.on ? <><Pause className="h-3.5 w-3.5" /> {T("Pause", "रोकें")}</> : <><Play className="h-3.5 w-3.5" /> {T("Start again", "फिर चालू")}</>}</button>
            <button type="button" disabled={!!busy} onClick={() => void remove(p)} className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-danger"><Trash2 className="h-3.5 w-3.5" /> {T("Remove", "हटाएँ")}</button>
          </div>
        </div>
      ))}
    </div>
  );
}
