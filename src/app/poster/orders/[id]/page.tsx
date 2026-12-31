"use client";
// One job card: its steps (tap the next one), who has it, cloth given / taken back, payments, the customer's
// measurements, the WhatsApp "ready" message, and the full history.
import { useCallback, useEffect, useState } from "react";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowDownLeft, ArrowUpRight, Check, ChevronLeft, History, IndianRupee, LoaderCircle, MessageCircle, Pencil, Phone, Plus, Printer, Ruler, StickyNote, Trash2, Undo2 } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { ErrNote } from "@/components/poster/err-note";
import { balanceOf, can, fmtDay, isLate, nextStep, todayIso, receiptMessage, rupees, stepLabel, type JobEvent, type JobRow, type JobSetup, type Karigar, type Measurement } from "@/lib/jobs";
import { PAY_MODES, isTrialToday, isUrgent, modeLabel, modeOf, pieceRate } from "@/lib/jobs-more";
import { Fold, JobPhotos, MeasureForm, MeasurementView, PickChips, StatusBadge, useJobSetup, useWorkspace, type Me, type Member } from "@/components/orders/orders-common";

type Detail = { job: JobRow; events: JobEvent[]; measurement: Measurement | null; measurements: Measurement[]; karigars: Karigar[]; team: Member[]; role: "owner" | "manager" | "agent"; me: Me; setup: JobSetup; shop: string; flow: string[]; /** urgent, trial date and piece-rate exist (migration 0161) */ more?: boolean; error?: string };
type Notice = { sent: boolean; link: string; error?: string } | null;
type Panel = "" | "cloth_out" | "cloth_in" | "payment" | "note" | "measure" | "change" | "edit" | "deliver";

export default function JobPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const ws = useWorkspace();
  const [d, setD] = useState<Detail | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState<Notice>(null);
  const [told, setTold] = useState("");
  const [panel, setPanel] = useState<Panel>("");
  const [form, setForm] = useState({ karigar_id: "", pieces: "", meters: "", amount: "", note: "" });
  const [edit, setEdit] = useState({ customer_name: "", customer_phone: "", item: "", work: "", qty: "1", amount: "", due_date: "", details: "", trial_date: "", urgent: false });
  const [payMode, setPayMode] = useState("cash");
  const [kRate, setKRate] = useState<string | null>(null);   // null = not being typed: the saved rate shows
  const [fold, setFold] = useState({ measure: true, older: false, history: true });
  const [collect, setCollect] = useState("");
  const setup = useJobSetup(ws.q, d?.setup ?? null);

  const load = useCallback(async () => {
    if (!(await isLoggedIn())) { router.replace(`/login?next=${encodeURIComponent(location.pathname + location.search)}`); return; }
    const r = await api<Detail>(`/api/jobs/${id}${ws.q ? `?${ws.q}` : ""}`, { fresh: true });
    if (!r.ok) { setErr(r.data?.error || T("Could not load.", "Load नहीं हुआ।")); return; }
    setErr(""); setD(r.data);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, ws.q, router]);
  useEffect(() => { void load(); }, [load]);

  async function act(action: string, extra: Record<string, unknown> = {}) {
    setBusy(action); setErr("");
    const r = await api<{ job?: JobRow; notice?: Notice; told?: string; error?: string }>(`/api/jobs/${id}`, { method: "PATCH", json: { as: ws.as || undefined, action, ...extra } });
    setBusy("");
    if (!r.ok) { setErr(r.data.error || T("Could not save.", "सेव नहीं हुआ।")); return false; }
    if (r.data.notice !== undefined) setNotice(r.data.notice ?? null);
    setTold(r.data.told ?? "");
    await load();
    return true;
  }

  /** A cancelled job, gone for good (a booking made by mistake). */
  async function deleteJob() {
    if (!d || !(await confirmSheet({ title: T(`Delete job #${d.job.number} and its history for good?`, `Job #${d.job.number} और उसकी history हमेशा के लिए मिटा दें?`), body: T("It cannot be brought back.", "यह वापस नहीं आएगा।"), ok: T("Delete", "मिटाएँ"), danger: true, hi }))) return;
    setBusy("delete");
    const r = await api<{ error?: string }>(`/api/jobs/${id}${ws.q ? `?${ws.q}` : ""}`, { method: "DELETE" });
    setBusy("");
    if (!r.ok) { setErr(r.data.error || T("Could not delete.", "मिटा नहीं पाए।")); return; }
    router.replace("/poster/orders");
  }
  async function removeMeasurement(mid: string) {
    if (!(await confirmSheet({ title: T("Remove this measurement?", "यह नाप हटा दें?"), body: T("It cannot be brought back.", "यह वापस नहीं आएगा।"), ok: T("Remove", "हटाएँ"), danger: true, hi }))) return;
    const p = new URLSearchParams(ws.q); p.set("id", mid);
    const r = await api<{ error?: string }>(`/api/jobs/measurements?${p}`, { method: "DELETE" });
    if (!r.ok) { setErr(r.data.error || T("Could not remove.", "हटा नहीं पाए।")); return; }
    await load();
  }
  if (!d) return err ? <ErrNote err={err} /> : <div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
  const { job } = d;
  const me = d.me;
  const boss = can(me, "money");
  const flow = d.flow;
  const idx = flow.indexOf(job.status);
  const next = nextStep(flow, job.status);
  const nextWho = (() => {
    const st = d.setup.steps.find((x) => x.key === next);
    return st?.who ? setup.people.find((p) => p.who === st.who)?.name ?? "" : "";
  })();
  const mineNow = job.assigned_to === me.userId;
  const karigar = d.karigars.find((k) => k.id === job.karigar_id);
  const tailor = d.team.find((m) => m.id === job.assigned_to);
  const due = balanceOf(job);
  const late = isLate(job);
  const more = d.more === true;
  const urgent = isUrgent(job), trialToday = isTrialToday(job, todayIso());
  const usualRate = karigar ? pieceRate({}, karigar) : 0;
  const canPhotos = can(me, "edit") || job.created_by === me.userId;
  /** The next step. Hand-over with money still due asks for it first (owner, 1 Nov 2026) — one tap: "Collected ₹X, delivered". */
  function goNext(to: string) {
    if (to === "delivered" && boss && due > 0) { setCollect(String(due / 100)); setPanel("deliver"); return; }
    void act("status", { status: to });
  }
  const field = "w-full rounded-xl border border-border bg-bg px-3 py-2.5 text-sm outline-none focus:border-brand";
  const L = (s: string) => stepLabel(d.setup, s, hi);
  const card = "space-y-3 rounded-2xl border border-border bg-surface p-4 shadow-card";
  const lab = "text-[11px] font-semibold text-muted";
  const others = d.measurements.filter((m) => m.id !== job.measurement_id);

  return (
    <div className="space-y-4 pb-12">
      <div className="flex items-center gap-2">
        <Link href="/poster/orders" className="text-muted" aria-label={T("Back", "पीछे")}><ChevronLeft className="h-5 w-5" /></Link>
        <h1 className="flex-1 text-lg font-bold">#{job.number} · {job.customer_name}</h1>
        {urgent && <span className="rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-bold text-white">{T("Urgent", "जल्दी")}</span>}
        <StatusBadge status={job.status} hi={hi} setup={d.setup} />
      </div>

      <section className={card}>
        <p className="text-base font-bold">{[job.item, job.work].filter(Boolean).join(" · ") || T("Order", "Order")}{job.qty > 1 ? ` × ${job.qty}` : ""}</p>
        {job.details && <p className="whitespace-pre-wrap text-sm text-muted">{job.details}</p>}
        <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          <p><span className="block text-[11px] text-muted">{T("Due", "देना है")}</span><b className={late ? "text-danger" : ""}>{fmtDay(job.due_date)}{late ? ` · ${T("late", "देर")}` : ""}</b></p>
          {job.trial_date && <p><span className="block text-[11px] text-muted">{T("Trial", "Trial")}</span><b className={trialToday ? "text-violet-700" : ""}>{fmtDay(job.trial_date)}{trialToday ? ` · ${T("today", "आज")}` : ""}</b></p>}
          {boss && <p><span className="block text-[11px] text-muted">{T("Charge", "Charge")}</span><b>{rupees(job.amount_paise)}</b></p>}
          {boss && <p><span className="block text-[11px] text-muted">{T("Paid", "मिला")}</span><b>{rupees(job.advance_paise)}</b></p>}
          {boss && <p><span className="block text-[11px] text-muted">{T("Balance", "बाकी")}</span><b className={due > 0 ? "text-amber-700" : ""}>{rupees(due)}</b></p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {can(me, "edit") && <button type="button" onClick={() => { if (panel === "edit") { setPanel(""); return; } setEdit({ customer_name: job.customer_name, customer_phone: job.customer_phone.replace(/^\+91/, ""), item: job.item, work: job.work, qty: String(job.qty || 1), amount: job.amount_paise ? String(job.amount_paise / 100) : "", due_date: job.due_date ?? "", details: job.details, trial_date: job.trial_date ?? "", urgent: job.urgent === true }); setPanel("edit"); }} className="inline-flex items-center gap-1 rounded-xl border border-border px-3 py-2 text-xs font-semibold"><Pencil className="h-3.5 w-3.5" /> {T("Edit order", "Order बदलें")}</button>}
          {job.customer_phone && <a href={`https://wa.me/${job.customer_phone.replace(/\D/g, "")}?text=${encodeURIComponent(receiptMessage([job], d.shop))}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-xl border border-border px-3 py-2 text-xs font-semibold"><MessageCircle className="h-3.5 w-3.5 text-[#25D366]" /> {T("Send slip", "Slip भेजें")}</a>}
          <Link href={`/poster/orders/slip?ids=${job.id}`} className="inline-flex items-center gap-1 rounded-xl border border-border px-3 py-2 text-xs font-semibold"><Printer className="h-3.5 w-3.5" /> {T("Print tag", "Tag print")}</Link>
        </div>
        {(job.photos?.length > 0 || canPhotos) && (
          <div>
            <p className="mb-1 text-[11px] font-semibold text-muted">📷 {T("Photos of the cloth / design", "कपड़े / design की photo")}</p>
            <JobPhotos hi={hi} photos={job.photos ?? []} onChange={canPhotos ? (photos) => void act("photos", { photos }) : undefined} />
          </div>
        )}
        {panel === "edit" && (
          <div className="space-y-2 rounded-xl bg-bg p-3">
            <div className="grid grid-cols-2 gap-2">
              <label className={lab}>{T("Customer", "ग्राहक")}<input className={field} value={edit.customer_name} onChange={(e) => setEdit({ ...edit, customer_name: e.target.value })} /></label>
              <label className={lab}>{T("Mobile", "मोबाइल")}<input className={field} inputMode="numeric" value={edit.customer_phone} onChange={(e) => setEdit({ ...edit, customer_phone: e.target.value })} /></label>
            </div>
            <p className={lab}>{T("Item", "Item")}</p>
            <PickChips hi={hi} options={setup.setup.items.map((x) => x.name)} value={edit.item} onPick={(v) => setEdit({ ...edit, item: v })} onAdd={setup.canEdit ? setup.addItem : undefined} newLabel={T("Item name", "Item का नाम")} />
            <p className={lab}>{T("Work", "काम")}</p>
            <PickChips hi={hi} options={setup.setup.works} value={edit.work} onPick={(v) => setEdit({ ...edit, work: v })} onAdd={setup.canEdit ? setup.addWork : undefined} newLabel={T("Work", "काम")} />
            <div className="grid grid-cols-3 gap-2">
              <label className={lab}>{T("Pieces", "Pieces")}<input className={field} inputMode="numeric" value={edit.qty} onChange={(e) => setEdit({ ...edit, qty: e.target.value })} /></label>
              {boss && <label className={lab}>{T("Charge ₹", "Charge ₹")}<input className={field} inputMode="decimal" value={edit.amount} onChange={(e) => setEdit({ ...edit, amount: e.target.value })} /></label>}
              <label className={lab}>{T("Due", "देना है")}<input type="date" className={field} value={edit.due_date} onChange={(e) => setEdit({ ...edit, due_date: e.target.value })} /></label>
            </div>
            {more && <div className="grid grid-cols-2 gap-2">
              <label className={lab}>{T("Trial date", "Trial की तारीख")}<input type="date" className={field} value={edit.trial_date} onChange={(e) => setEdit({ ...edit, trial_date: e.target.value })} /></label>
              <label className="flex items-center gap-2 self-end rounded-xl border border-border bg-surface px-3 py-2.5 text-sm font-semibold"><input type="checkbox" className="h-4 w-4" checked={edit.urgent} onChange={(e) => setEdit({ ...edit, urgent: e.target.checked })} />{T("Urgent", "जल्दी का काम")}</label>
            </div>}
            <textarea className={field} rows={2} value={edit.details} onChange={(e) => setEdit({ ...edit, details: e.target.value })} placeholder={T("Details", "Detail")} />
            <div className="flex gap-2">
              <button type="button" disabled={!!busy} onClick={async () => { const { amount, trial_date, urgent: urg, ...rest } = edit; const body = more ? { ...rest, trial_date, urgent: urg } : rest; if (await act("edit", boss ? { ...body, amount } : body)) setPanel(""); }} className="rounded-xl grad-brand px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{T("Save changes", "बदलाव सेव करें")}</button>
              <button type="button" onClick={() => setPanel("")} className="rounded-xl border border-border px-4 py-2.5 text-sm">{T("Cancel", "रहने दें")}</button>
            </div>
            <p className="text-[11px] text-muted">{T("Payments are added with “Payment” below; every change is written in the history.", "पैसे नीचे “पैसे मिले” से जोड़ें; हर बदलाव history में लिखा जाता है।")}</p>
          </div>
        )}
        {job.customer_phone && (
          <div className="flex flex-wrap gap-2">
            <a href={`tel:${job.customer_phone}`} className="inline-flex items-center gap-1 rounded-xl border border-border px-3 py-2 text-xs font-semibold"><Phone className="h-3.5 w-3.5" /> {job.customer_phone}</a>
            <a href={`https://wa.me/${job.customer_phone.replace(/\D/g, "")}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-xl bg-[#25D366] px-3 py-2 text-xs font-semibold text-white"><MessageCircle className="h-3.5 w-3.5" /> WhatsApp</a>
          </div>
        )}
      </section>

      {/* The steps: tap the next one. "Ready" sends the customer's WhatsApp. */}
      <section className={card}>
        <p className="text-sm font-bold">{T("Status", "काम कहाँ तक")}</p>
        <div className="flex flex-wrap gap-1.5">
          {flow.map((s, i) => {
            const done = job.status !== "cancelled" && i <= idx;
            const allowed = can(me, "edit") || s === next;
            return <button key={s} type="button" disabled={!!busy || s === job.status || !allowed} onClick={async () => { if (s === next) goNext(s); else if (await confirmSheet({ title: T(`Move this job to “${L(s)}”?`, `यह job “${L(s)}” पर ले जाएँ?`), body: T("This is not the next step of this job.", "यह इस job का अगला step नहीं है।"), ok: T("Move", "ले जाएँ"), hi })) { if (s === "delivered") goNext(s); else void act("status", { status: s }); } }} className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs ${done ? "border-emerald-600 bg-emerald-50 font-semibold text-emerald-800" : "border-border bg-surface"} ${s === job.status ? "ring-2 ring-emerald-500" : ""}`}>{done && <Check className="h-3 w-3" />}{L(s)}</button>;
          })}
        </div>
        {next && (
          <button type="button" disabled={!!busy} onClick={() => goNext(next)} className="inline-flex w-full items-center justify-center gap-2 rounded-xl grad-brand px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">
            {busy === "status" && <LoaderCircle className="h-4 w-4 animate-spin" />}{job.status === "received" ? T("Start", "शुरू करें") : next === "delivered" ? T("Handed over", "ग्राहक को दे दिया") : T("Done", "हो गया")} → {L(next)}{nextWho ? ` (${nextWho})` : ""}{next === "ready" ? T(" — and tell the customer on WhatsApp", " — ग्राहक को WhatsApp पर बताएँ") : next === "delivered" && boss && due > 0 ? ` · ${T("balance", "बाकी")} ${rupees(due)}` : ""}
          </button>
        )}
        {panel === "deliver" && (
          <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3">
            <p className="text-sm font-bold text-amber-900">{T("Balance to take", "बाकी पैसे लेने हैं")}: {rupees(due)}</p>
            <div className="grid grid-cols-[1fr_auto] gap-2">
              <label className="text-[11px] font-semibold text-amber-900">{T("Received now ₹", "अभी मिले ₹")}<input className={field} inputMode="decimal" value={collect} onChange={(e) => setCollect(e.target.value)} /></label>
              <label className="text-[11px] font-semibold text-amber-900">{T("How", "कैसे")}<select className={field} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })}><option value="">—</option><option>Cash</option><option>UPI</option><option>Card</option><option>Bank</option></select></label>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={!!busy} onClick={async () => { if (await act("status", { status: "delivered", collect, collect_note: form.note, collect_mode: form.note })) { setPanel(""); setCollect(""); setForm({ ...form, note: "" }); } }} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"><Check className="h-4 w-4" /> {T(`Received ${collect ? `₹${collect}` : ""} · delivered`, `₹${collect || "0"} मिले · दे दिया`)}</button>
              <button type="button" disabled={!!busy} onClick={async () => { if ((await confirmSheet({ title: T(`Hand over with ${rupees(due)} still due?`, `${rupees(due)} बाकी रखकर दे दें?`), body: T("The job is marked delivered; the money stays due on it.", "Job दिया हुआ लिखा जाएगा; पैसे इसी पर बाकी रहेंगे।"), ok: T("Deliver", "दे दें"), hi })) && (await act("status", { status: "delivered" }))) setPanel(""); }} className="rounded-xl border border-amber-300 bg-white px-4 py-2.5 text-sm font-semibold text-amber-900">{T("Deliver, take later", "दे दो, पैसे बाद में")}</button>
              <button type="button" onClick={() => setPanel("")} className="px-2 text-sm text-muted">{T("Cancel", "रहने दें")}</button>
            </div>
          </div>
        )}
        {notice && (notice.sent
          ? <p className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">✅ {T("The customer got the WhatsApp message.", "ग्राहक को WhatsApp message चला गया।")}</p>
          : <div className="space-y-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900"><p>{notice.error}</p>{notice.link && <a href={notice.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg bg-[#25D366] px-3 py-2 font-semibold text-white"><MessageCircle className="h-3.5 w-3.5" /> {T("Send on WhatsApp", "WhatsApp पर भेजें")}</a>}</div>)}
        {job.status === "ready" && !notice && (
          <button type="button" disabled={!!busy} onClick={() => void act("notify")} className="text-xs font-semibold text-brand-ink underline">{job.notified_at ? T("Send the ready message again", "Ready message फिर भेजें") : T("Send the ready message on WhatsApp", "Ready message WhatsApp पर भेजें")}</button>
        )}
        {job.status === "delivered" && boss && due > 0 && panel !== "payment" && <button type="button" onClick={() => setPanel("payment")} className="w-full rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">⚠ {T(`Delivered — ${rupees(due)} still to come. Tap when it is received.`, `दे दिया — ${rupees(due)} अभी बाकी। मिलते ही यहाँ दबाएँ।`)}</button>}
        {told && <p className="rounded-xl bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-900">📲 {told}</p>}
        {!job.assigned_to && setup.people.length > 0 && d.setup.steps.some((x) => x.key === job.status) && !can(me, "assign") && <button type="button" disabled={!!busy} onClick={() => void act("take")} className="w-full rounded-xl border border-brand px-4 py-2.5 text-sm font-semibold text-brand-ink">{T("I'll do this", "यह काम मैं करूँगा")}</button>}
        {mineNow && job.status !== "delivered" && job.status !== "cancelled" && <p className="text-center text-[11px] font-semibold text-emerald-700">{T("This job is with you", "यह काम आपके पास है")}</p>}
        {can(me, "cancel") && job.status !== "cancelled" && job.status !== "delivered" && <button type="button" disabled={!!busy} onClick={async () => { if (await confirmSheet({ title: T("Cancel this job?", "यह job रद्द करें?"), body: T("You can bring it back later. Money already taken stays written on it.", "बाद में वापस ला सकते हैं। जो पैसे लिए जा चुके हैं वे इस पर लिखे रहेंगे।"), ok: T("Cancel job", "Job रद्द करें"), cancel: T("Keep it", "रहने दें"), danger: true, hi })) void act("status", { status: "cancelled" }); }} className="text-xs text-muted underline">{T("Cancel job", "Job रद्द करें")}</button>}
        {can(me, "cancel") && job.status === "cancelled" && (
          <div className="flex flex-wrap items-center gap-3">
            {can(me, "edit") && <button type="button" disabled={!!busy} onClick={() => void act("status", { status: "received" })} className="text-xs font-semibold text-brand-ink underline">{T("Cancelled by mistake? Bring it back", "गलती से रद्द हुआ? वापस लाएँ")}</button>}
            <button type="button" disabled={!!busy} onClick={() => void deleteJob()} className="inline-flex items-center gap-1 text-xs text-danger underline"><Trash2 className="h-3.5 w-3.5" /> {T("Delete this job for good", "यह job हमेशा के लिए मिटाएँ")}</button>
          </div>
        )}
      </section>

      {/* Who has it. */}
      <section className={card}>
        <p className="text-sm font-bold">{T("Who has it", "किसके पास है")}</p>
        {can(me, "assign") ? (
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="text-[11px] font-semibold text-muted">{T("Karigar", "कारीगर")}
              <select className={field} value={job.karigar_id ?? ""} onChange={(e) => void act("assign", { karigar_id: e.target.value || null })}>
                <option value="">—</option>
                {d.karigars.filter((k) => k.active || k.id === job.karigar_id).map((k) => <option key={k.id} value={k.id}>{k.name}{k.skill ? ` · ${k.skill}` : ""}</option>)}
              </select>
            </label>
            <label className="text-[11px] font-semibold text-muted">{T("Tailor in the app", "App वाला tailor")}
              <select className={field} value={job.assigned_to ?? ""} onChange={(e) => void act("assign", { assigned_to: e.target.value || null, assigned_name: d.team.find((m) => m.id === e.target.value)?.name })}>
                <option value="">—</option>
                {d.team.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </label>
            {more && boss && can(me, "edit") && karigar && (
              <label className="text-[11px] font-semibold text-muted sm:col-span-2">{T("Karigar's wage for one piece ₹", "कारीगर की मज़दूरी, एक piece की ₹")}
                <span className="flex gap-2">
                  <input className={field} inputMode="decimal" value={kRate ?? (job.karigar_rate_paise ? String(job.karigar_rate_paise / 100) : "")} placeholder={usualRate ? `${T("Usual rate", "आम rate")} ${rupees(usualRate)}` : T("Not written yet", "अभी लिखा नहीं")} onChange={(e) => setKRate(e.target.value)} />
                  {kRate !== null && <button type="button" disabled={!!busy} onClick={async () => { if (await act("edit", { karigar_rate: kRate })) setKRate(null); }} className="shrink-0 rounded-xl grad-brand px-4 text-sm font-semibold text-white disabled:opacity-50">{T("Save", "सेव")}</button>}
                </span>
                <span className="mt-1 block font-normal">{T(`${job.qty || 1} piece(s). Leave empty to use the karigar's usual rate. It counts in the month this job becomes ready.`, `${job.qty || 1} piece। खाली छोड़ें तो कारीगर का आम rate लगेगा। जिस महीने job तैयार होगा उसी महीने में गिना जाएगा।`)}</span>
              </label>
            )}
            {d.karigars.length === 0 && <Link href="/poster/orders/karigars" className="text-xs font-semibold text-brand-ink underline">+ {T("Add your karigars", "अपने कारीगर जोड़ें")}</Link>}
          </div>
        ) : <p className="text-sm">{[karigar?.name, tailor?.name].filter(Boolean).join(" · ") || "—"}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => { setPanel(panel === "cloth_out" ? "" : "cloth_out"); setForm({ ...form, karigar_id: job.karigar_id ?? "" }); }} className="inline-flex items-center gap-1 rounded-xl border border-border px-3 py-2 text-xs font-semibold"><ArrowUpRight className="h-3.5 w-3.5" /> {T("Cloth given", "कपड़ा दिया")}</button>
          <button type="button" onClick={() => { setPanel(panel === "cloth_in" ? "" : "cloth_in"); setForm({ ...form, karigar_id: job.karigar_id ?? "" }); }} className="inline-flex items-center gap-1 rounded-xl border border-border px-3 py-2 text-xs font-semibold"><ArrowDownLeft className="h-3.5 w-3.5" /> {T("Cloth taken back", "कपड़ा वापस लिया")}</button>
          {boss && <button type="button" onClick={() => setPanel(panel === "payment" ? "" : "payment")} className="inline-flex items-center gap-1 rounded-xl border border-border px-3 py-2 text-xs font-semibold"><IndianRupee className="h-3.5 w-3.5" /> {T("Payment", "पैसे मिले")}</button>}
          <button type="button" onClick={() => setPanel(panel === "note" ? "" : "note")} className="inline-flex items-center gap-1 rounded-xl border border-border px-3 py-2 text-xs font-semibold"><StickyNote className="h-3.5 w-3.5" /> {T("Note", "Note")}</button>
        </div>
        {(panel === "cloth_out" || panel === "cloth_in") && (
          <div className="grid gap-2 rounded-xl bg-bg p-3 sm:grid-cols-2">
            <select className={field} value={form.karigar_id} onChange={(e) => setForm({ ...form, karigar_id: e.target.value })}>
              <option value="">{T("Karigar", "कारीगर")}</option>
              {d.karigars.filter((k) => k.active).map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input className={field} inputMode="numeric" placeholder={T("Pieces", "Pieces")} value={form.pieces} onChange={(e) => setForm({ ...form, pieces: e.target.value })} />
              <input className={field} inputMode="decimal" placeholder={T("Metres", "मीटर")} value={form.meters} onChange={(e) => setForm({ ...form, meters: e.target.value })} />
            </div>
            <input className={`${field} sm:col-span-2`} placeholder={T("Note (e.g. saree + blouse piece, lining)", "Note (जैसे साड़ी + blouse piece, lining)")} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
            <button type="button" disabled={!!busy} onClick={async () => { if (await act(panel, { karigar_id: form.karigar_id || undefined, pieces: form.pieces, meters: form.meters, note: form.note })) { setPanel(""); setForm({ karigar_id: "", pieces: "", meters: "", amount: "", note: "" }); } }} className="rounded-xl grad-brand px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50 sm:col-span-2">{panel === "cloth_out" ? T("Save — cloth given", "Save — कपड़ा दिया") : T("Save — cloth taken back", "Save — कपड़ा वापस")}</button>
          </div>
        )}
        {panel === "payment" && (
          <div className="grid gap-2 rounded-xl bg-bg p-3 sm:grid-cols-2">
            <input className={field} inputMode="decimal" placeholder={T("Amount ₹", "रकम ₹")} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
            <select aria-label={T("How it was paid", "कैसे मिला")} className={field} value={payMode} onChange={(e) => setPayMode(e.target.value)}>{PAY_MODES.map((m) => <option key={m.key} value={m.key}>{hi ? m.hi : m.en}</option>)}</select>
            <input className={`${field} sm:col-span-2`} placeholder={T("Note (optional)", "Note (optional)")} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
            <button type="button" disabled={!!busy} onClick={async () => { if (await act("payment", { amount: form.amount, note: form.note, mode: payMode })) { setPanel(""); setForm({ karigar_id: "", pieces: "", meters: "", amount: "", note: "" }); } }} className="rounded-xl grad-brand px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50 sm:col-span-2">{T("Save payment", "Payment सेव करें")}</button>
          </div>
        )}
        {panel === "note" && (
          <div className="space-y-2 rounded-xl bg-bg p-3">
            <textarea className={field} rows={3} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder={T("e.g. customer wants the neck 1 inch deeper", "जैसे: ग्राहक को गला 1 इंच गहरा चाहिए")} />
            <button type="button" disabled={!!busy} onClick={async () => { if (await act("note", { note: form.note })) { setPanel(""); setForm({ karigar_id: "", pieces: "", meters: "", amount: "", note: "" }); } }} className="rounded-xl grad-brand px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{T("Save note", "Note सेव करें")}</button>
          </div>
        )}
      </section>

      {/* The measurements the tailor cuts from: change (a new copy, the old stays), take new, or attach an older one. */}
      <Fold hi={hi} icon={<Ruler className="h-4 w-4 text-brand" />} title={T("Measurements", "नाप")} open={fold.measure} onToggle={() => setFold({ ...fold, measure: !fold.measure })}
        summary={d.measurement ? `${d.measurement.garment} · ${new Date(d.measurement.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}` : T("None attached", "कोई नाप नहीं जुड़ा")}
        right={can(me, "measure") && panel !== "measure" && panel !== "change" ? <button type="button" onClick={() => { setFold({ ...fold, measure: true }); setPanel("measure"); }} className="inline-flex items-center gap-0.5 text-xs font-semibold text-brand-ink"><Plus className="h-3.5 w-3.5" />{T("New", "नया")}</button> : null}>
        {panel === "change" && d.measurement
          ? <MeasureForm hi={hi} q={ws.q} phone={job.customer_phone} name={job.customer_name} jobId={job.id} item={job.item} setup={setup} from={d.measurement} onSaved={() => { setPanel(""); void load(); }} onCancel={() => setPanel("")} />
          : d.measurement ? <MeasurementView m={d.measurement} hi={hi} onEdit={can(me, "measure") ? () => setPanel("change") : undefined} />
          : panel !== "measure" && <p className="text-sm text-muted">{T("No measurement attached to this job.", "इस job से कोई नाप नहीं जुड़ा।")}</p>}
        {panel === "measure" && <MeasureForm hi={hi} q={ws.q} phone={job.customer_phone} name={job.customer_name} jobId={job.id} item={job.item} setup={setup} onSaved={() => { setPanel(""); void load(); }} onCancel={() => setPanel("")} />}
        {others.length > 0 && (
          <Fold hi={hi} tone="inner" icon={<History className="h-4 w-4 text-muted" />} title={`${T("Older measurements", "पुराने नाप")} (${others.length})`} open={fold.older} onToggle={() => setFold({ ...fold, older: !fold.older })}>
            {others.map((m) => <MeasurementView key={m.id} m={m} hi={hi} action={can(me, "measure") && <><button type="button" disabled={!!busy} onClick={() => void act("edit", { measurement_id: m.id })} className="rounded-lg border border-border bg-surface px-2 py-1 text-[11px] font-semibold">{T("Use for this job", "इस job में लगाएँ")}</button><button type="button" onClick={() => void removeMeasurement(m.id)} aria-label={T("Remove", "हटाएँ")} className="-m-[11px] grid h-9 w-9 shrink-0 place-items-center text-muted"><Trash2 className="h-3.5 w-3.5" /></button></>} />)}
          </Fold>
        )}
      </Fold>

      {err && <p className="text-sm font-semibold text-danger">{err}</p>}

      {/* Everything that happened. */}
      <Fold hi={hi} icon={<History className="h-4 w-4 text-brand" />} title={T("History", "पूरा हिसाब")} summary={`${d.events.length} ${T("entries", "entries")}`} open={fold.history} onToggle={() => setFold({ ...fold, history: !fold.history })}>
        <ol className="space-y-2">
          {[...d.events].reverse().map((e) => (
            <li key={e.id} className="flex gap-3 border-l-2 border-border pl-3 text-sm">
              <span className="min-w-0 flex-1">
                <b>{e.kind === "status" ? L(e.status) : e.kind === "cloth_out" ? T("Cloth given", "कपड़ा दिया") : e.kind === "cloth_in" ? T("Cloth taken back", "कपड़ा वापस") : e.kind === "payment" ? ((e.amount_paise ?? 0) < 0 ? `${T("Payment undone", "Payment वापस")} −${rupees(-(e.amount_paise ?? 0))}` : `${T("Payment", "पैसे मिले")} ${rupees(e.amount_paise ?? 0)}${modeOf(e) ? ` · ${modeLabel(modeOf(e), hi)}` : ""}`) : e.kind === "assign" ? T("Assigned", "सौंपा") : e.kind === "notify" ? T("WhatsApp sent", "WhatsApp भेजा") : e.kind === "created" ? T("Order booked", "Order बना") : T("Note", "Note")}</b>
                {(e.karigar || e.pieces || e.meters) && <span className="text-muted"> · {[e.karigar, e.pieces ? `${e.pieces} pcs` : "", e.meters ? `${e.meters} m` : ""].filter(Boolean).join(" · ")}</span>}
                {e.note && e.kind !== "notify" && <span className="block whitespace-pre-wrap text-xs text-muted">{e.note}</span>}
              </span>
              <span className="shrink-0 text-right text-[11px] text-muted">{new Date(e.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}{e.by_name && <span className="block">{e.by_name}</span>}
                {((e.kind === "payment" && boss && (e.amount_paise ?? 0) > 0) || ((e.kind === "note" || e.kind === "cloth_out" || e.kind === "cloth_in") && (can(me, "edit") || e.by_user === me.userId))) && (
                  <button type="button" disabled={!!busy} onClick={async () => { if (await confirmSheet(e.kind === "payment" ? { title: T(`Undo this payment of ${rupees(e.amount_paise ?? 0)}?`, `${rupees(e.amount_paise ?? 0)} की यह payment गलत थी?`), body: T("A correction line is added.", "एक correction line जुड़ेगी।"), ok: T("Undo", "हाँ, गलत थी"), danger: true, hi } : { title: T("Remove this entry?", "यह entry हटाएँ?"), ok: T("Remove", "हटाएँ"), danger: true, hi })) void act("undo", { event_id: e.id }); }} className="mt-0.5 inline-flex items-center gap-0.5 text-[11px] text-muted underline"><Undo2 className="h-3 w-3" />{e.kind === "payment" ? T("Wrong", "गलत थी") : T("Remove", "हटाएँ")}</button>
                )}
              </span>
            </li>
          ))}
        </ol>
      </Fold>
    </div>
  );
}
