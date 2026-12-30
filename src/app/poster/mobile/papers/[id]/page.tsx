"use client";
// One paper: print / PDF, send, and its next step (order → challan → bill). What it came from and what came of it are linked.
import { noLoad, noNet } from "@/lib/say";
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Ban, FileCheck2, Link2, LoaderCircle, MessageCircle, Pencil, Printer, Truck, Undo2 } from "lucide-react";
import { PaperSheet } from "@/components/mobile/paper-sheet";
import { useWorkspace } from "@/components/orders/orders-common";
import { inr } from "@/lib/jewellery";
import type { MsSetup } from "@/lib/mobile";
import type { MsAccess } from "@/lib/mobile-types";
import { paperDef, statusWord, type PaperKind, type PaperMeta, type PaperRow } from "@/lib/papers";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { ErrNote } from "@/components/poster/err-note";

type Of = { id: string; code: string; status: string; kind?: PaperKind };
type Ans = { paper: PaperRow; setup: MsSetup; access: MsAccess; shop: string; link: string; gone: number[]; left: number; advance: number; up: Of | null; est: Of | null; bill: Of | null; bills: Of[]; papers: Of[]; error?: string };

function PaperView() {
  const { id } = useParams<{ id: string }>(), router = useRouter(), made = useSearchParams().get("new") === "1";
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const ws = useWorkspace(), asQ = ws.q ? `?${ws.q}` : "", amp = ws.q ? `?${ws.q}&` : "?";
  const [d, setD] = useState<Ans | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState<{ ok: boolean; t: string; link?: string } | null>(null);
  const [open, setOpen] = useState<"" | "cancel" | "back" | "edit">("");
  const [reason, setReason] = useState("");
  const [qty, setQty] = useState<Record<number, string>>({});
  const [e, setE] = useState<{ phone: string; address: string; ship: string; notes: string; m: PaperMeta; broken: string[] } | null>(null);
  const [rates, setRates] = useState(true);
  const [packing, setPacking] = useState(false);
  const [three, setThree] = useState(false);

  const load = useCallback(async () => {
    try { const r = await api<Ans>(`/api/mobile/papers/${id}${asQ}`, { fresh: true }); if (!r.ok) { setErr(r.data?.error || noLoad()); return; } setErr(""); setD(r.data); } catch { setErr(noNet()); }
  }, [id, asQ]);
  useEffect(() => { (async () => { if (navigator.onLine && !(await isLoggedIn())) { router.replace(`/login?next=${encodeURIComponent(location.pathname)}`); return; } void load(); })(); }, [router, load]);

  async function act(action: string, extra: Record<string, unknown> = {}) {
    setBusy(action); setNote(null);
    try {
      const bill = action === "bill";
      const r = await api<{ paper?: PaperRow; bill?: { id: string }; sent?: boolean; link?: string; error?: string; hi?: string }>(bill ? "/api/mobile/papers" : `/api/mobile/papers/${id}`, { method: bill ? "POST" : "PATCH", json: { as: ws.as || undefined, action, ...(bill ? { ids: [id] } : {}), ...extra } });
      if (bill && r.ok && r.data.bill) { router.push(`/poster/mobile/bill/${r.data.bill.id}${amp}new=1`); return; }
      if (action === "send" && r.ok) setNote(r.data.sent ? { ok: true, t: T("✅ Sent on WhatsApp.", "✅ WhatsApp पर भेज दिया।") } : { ok: false, t: r.data.error || T("Not sent.", "नहीं गया।"), link: r.data.link });
      else if (!r.ok) setNote({ ok: false, t: (hi && r.data?.hi) || r.data?.error || T("Could not save.", "Save नहीं हुआ।") });
      else { setOpen(""); setQty({}); setNote({ ok: true, t: T("✅ Saved.", "✅ Save हो गया।") }); await load(); }
    } catch { setNote({ ok: false, t: T("No internet.", "इंटरनेट नहीं है।") }); }
    setBusy("");
  }

  if (err) return <div className="py-6 text-center"><ErrNote err={err} tight /><Link href={`/poster/mobile/papers${asQ}`} className="mt-3 inline-block text-sm font-semibold text-brand-ink">← {T("Papers", "काग़ज़")}</Link></div>;
  if (!d) return <div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
  const { paper: p, access } = d, def = paperDef(p.kind), st = statusWord(p, hi), live = p.status !== "cancelled";
  const can = (r: string) => access.owner || access.rights.includes(r as never), mine = can(def.right);
  const btn = "inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-sm font-semibold disabled:opacity-50";
  const main = "inline-flex min-h-11 items-center gap-1.5 rounded-xl grad-brand px-4 text-sm font-bold text-white disabled:opacity-50";
  const inp = "mt-1 w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm font-normal text-ink", lab = "block text-[12px] font-semibold text-muted";
  const toBill = mine && ((p.kind === "challan" && p.status === "open" && !p.bill_id) || (p.kind === "order" && live && d.left > 0) || (p.kind === "proforma" && p.status === "open"));
  const onward = mine && live && ((p.kind === "order" && d.left > 0) || (p.kind === "proforma" && p.status === "open"));
  const next = (k: PaperKind) => `/poster/mobile/papers/new${amp}kind=${k}&from=paper:${p.id}`;
  const goods = !def.money && p.kind !== "grn";
  const links: [string, string, Of][] = [];
  if (d.up) links.push([T("Made from", "किससे बना"), `/poster/mobile/papers/${d.up.id}${asQ}`, d.up]);
  if (d.est) links.push([T("From estimate", "Estimate से"), `/poster/mobile/bill/${d.est.id}${asQ}`, d.est]);
  if (d.bill) links.push([T("Bill", "बिल"), `/poster/mobile/bill/${d.bill.id}${asQ}`, d.bill]);
  for (const x of d.bills) links.push([T("Bill", "बिल"), `/poster/mobile/bill/${x.id}${asQ}`, x]);
  for (const x of d.papers) links.push([paperDef(x.kind!)[hi ? "hi" : "en"].replace(/ \(.*\)$/, ""), `/poster/mobile/papers/${x.id}${asQ}`, x]);

  return (
    <div className="space-y-3">
      <style>{`@media print { body * { visibility: hidden !important; } .ms-doc, .ms-doc * { visibility: visible !important; } .ms-doc { position: absolute; left: 0; top: 0; } @page { margin: 6mm; } }`}</style>
      <div className="flex items-center justify-between gap-2 print:hidden">
        <Link href={`/poster/mobile/papers${amp}kind=${p.kind}`} className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-muted"><ArrowLeft className="h-4 w-4" /> {T("Papers", "काग़ज़")}</Link>
        <span className={`text-sm font-bold ${st.tone === "good" ? "text-good" : st.tone === "wait" ? "text-amber-700" : "text-muted"}`}>{st.t}</span>
      </div>
      <h1 className="text-lg font-bold print:hidden">{def.emoji} {T(def.en, def.hi)} <span className="font-normal text-muted">{p.code}</span></h1>
      {made && !note && <p className="text-sm font-semibold text-good print:hidden">{T("✅ Saved. Print it or send it when you are ready.", "✅ बन गया। अब print करें या भेजें।")}</p>}
      {p.status === "cancelled" && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 print:hidden">{T("Cancelled", "रद्द")}: {p.cancel_reason}</p>}

      {(toBill || onward) && (
        <div className="flex flex-wrap gap-2 rounded-2xl border border-brand/30 bg-brand-soft/60 p-3 print:hidden">
          <p className="w-full text-[12px] font-bold text-muted">{T("Next step", "अगला कदम")}{d.advance > 0 ? ` · ${T(`Advance ${inr(d.advance)} goes on the bill by itself`, `Advance ${inr(d.advance)} बिल में अपने-आप लग जाएगा`)}` : ""}</p>
          {onward && <Link href={next("challan")} className={p.kind === "order" ? main : btn}>🚚 {T("Send goods (challan)", "माल भेजें (चालान)")}</Link>}
          {onward && p.kind === "proforma" && <Link href={next("order")} className={btn}>📋 {T("Customer said yes (order)", "ग्राहक ने हाँ कहा (order)")}</Link>}
          {toBill && <button type="button" disabled={!!busy} onClick={() => void act("bill")} className={p.kind === "challan" ? main : btn}>{busy === "bill" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <FileCheck2 className="h-4 w-4" />} {T("Make the bill", "बिल बनाएँ")}</button>}
          {onward && <Link href={next("receipt")} className={btn}>🧾 {T("Advance came", "Advance मिला")}</Link>}
        </div>
      )}
      <div className="flex flex-wrap gap-2 print:hidden">
        <button type="button" onClick={() => window.print()} className={btn}><Printer className="h-4 w-4" /> Print / PDF</button>
        {live && <button type="button" disabled={!!busy || !p.party_phone} onClick={() => void act("send")} className={`${btn} !border-[#25D366] !text-[#128C7E]`}>{busy === "send" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <MessageCircle className="h-4 w-4" />} {T("Send on WhatsApp", "WhatsApp पर भेजें")}</button>}
        <button type="button" onClick={() => { void navigator.clipboard?.writeText(d.link).catch(() => {}); setNote({ ok: true, t: T("✅ Link copied.", "✅ लिंक कॉपी हो गया।"), link: d.link }); }} className={btn}><Link2 className="h-4 w-4" /> {T("Copy link", "लिंक कॉपी")}</button>
        {p.kind === "challan" && live && mine && d.setup.gstOn && <Link href={`/poster/mobile/gst/file${amp}paper=${p.id}`} className={btn}><Truck className="h-4 w-4" /> E-way bill</Link>}
        {p.kind === "challan" && p.status === "open" && mine && <button type="button" onClick={() => setOpen(open === "back" ? "" : "back")} className={btn}><Undo2 className="h-4 w-4" /> {T("Goods came back", "माल वापस आया")}</button>}
        {live && mine && <button type="button" onClick={() => { setE({ phone: p.party_phone.replace(/\D/g, "").slice(-10), address: p.party_address, ship: p.ship_to, notes: p.notes, m: p.meta, broken: p.lines.map((l) => (l.broken ? String(l.broken) : "")) }); setOpen(open === "edit" ? "" : "edit"); }} className={btn}><Pencil className="h-4 w-4" /> {p.kind === "grn" ? T("Broken pieces, details", "टूटा माल, जानकारी") : T("Change details", "जानकारी बदलें")}</button>}
        {live && p.kind !== "po" && !(p.kind === "receipt" && !p.meta.advance) && !p.bill_id && can("cancel") && <button type="button" onClick={() => setOpen(open === "cancel" ? "" : "cancel")} className={`${btn} text-danger`}><Ban className="h-4 w-4" /> {T("Cancel", "रद्द करें")}</button>}
        {!live && goods && p.kind !== "po" && mine && <Link href={`/poster/mobile/papers/new${amp}kind=${p.kind}&from=copy:${p.id}`} className={btn}>{T("Make it again", "दोबारा बनाएँ")}</Link>}
        {p.kind === "grn" && live && can("stock") && p.lines.some((l) => (l.broken ?? 0) > 0) && <Link href={`/poster/mobile/papers/new${amp}kind=debit`} className={btn}>↩️ {T("Send broken goods back", "टूटा माल लौटाएँ")}</Link>}
      </div>
      {p.kind === "po" && p.status === "open" && <p className="text-[12px] text-muted print:hidden"><Link href={`/poster/mobile/purchase${asQ}`} className="font-semibold text-brand-ink">{T("Goods came, or cancel the order: in Purchase →", "माल आया, या order रद्द करना है: ‘ख़रीद’ में →")}</Link></p>}
      {note && <p role="status" className={`text-sm font-semibold print:hidden ${note.ok ? "text-good" : "text-danger"}`}>{note.t} {note.link && <a href={note.link} target="_blank" rel="noreferrer" className="underline">{note.ok ? T("Open →", "खोलें →") : T("Send it yourself →", "खुद भेजें →")}</a>}</p>}

      {open === "cancel" && (
        <div className="space-y-2 rounded-xl border border-danger/40 bg-danger/5 p-3 print:hidden">
          <p className="text-[13px]">{p.kind === "challan" ? T("The goods come back into the stock.", "माल वापस स्टॉक में चढ़ जाएगा।") : p.kind === "debit" ? T("The goods and what you owe go back as they were.", "माल और देनदारी पहले जैसी हो जाएगी।") : p.kind === "voucher" ? T("The payment is also taken off the purchase or Expenses.", "यह payment ख़रीद या ‘ख़र्चे’ से भी हट जाएगी।") : p.kind === "receipt" ? T("This advance no longer counts as money received.", "यह advance मिले पैसों में नहीं गिना जाएगा।") : T("The paper stays in the list, marked Cancelled.", "काग़ज़ list में ‘रद्द’ लिखकर रहेगा।")}</p>
          <div className="flex flex-wrap gap-2"><input className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-2 py-2 text-sm" value={reason} onChange={(x) => setReason(x.target.value)} placeholder={T("Why is it cancelled?", "क्यों रद्द कर रहे हैं?")} />
            <button type="button" disabled={!reason.trim() || !!busy} onClick={() => void act("cancel", { reason })} className="min-h-10 rounded-lg bg-danger px-3 text-sm font-semibold text-white disabled:opacity-50">{T("Cancel this paper", "यह काग़ज़ रद्द करें")}</button></div>
        </div>
      )}
      {open === "back" && (
        <section className="space-y-2 rounded-xl border border-border bg-surface p-3 print:hidden">
          <p className="text-sm font-bold">{T("How many came back?", "कितने वापस आए?")}</p>
          <p className="text-[12px] text-muted">{T("They go back into the stock and will not be on the bill.", "ये स्टॉक में वापस चढ़ जाएँगे और बिल में नहीं आएँगे।")}</p>
          {p.lines.map((l, i) => { const out = l.qty - (l.back ?? 0); return <label key={i} className="flex items-center justify-between gap-2 text-sm"><span className="min-w-0 truncate">{l.name}{l.imei ? ` · ${l.imei}` : ""} <span className="text-muted">({T("out", "बाहर")} {out})</span></span><input className="w-16 rounded-lg border border-border bg-surface px-2 py-2 text-center" inputMode="numeric" disabled={out <= 0} value={qty[i] ?? ""} onChange={(x) => setQty({ ...qty, [i]: x.target.value })} placeholder="0" /></label>; })}
          <button type="button" disabled={!!busy || !p.lines.some((_, i) => Number(qty[i]) > 0)} onClick={() => void act("back", { qty: p.lines.map((_, i) => Number(qty[i]) || 0) })} className={main}>{T("Take them back", "वापस लें")}</button>
        </section>
      )}
      {open === "edit" && e && (
        <section className="grid gap-3 rounded-xl border border-border bg-surface p-3 sm:grid-cols-2 print:hidden">
          {p.kind === "grn" && p.lines.map((l, i) => <label key={i} className="flex items-center justify-between gap-2 text-sm sm:col-span-2"><span className="min-w-0 truncate">{l.name} ({T("came", "आया")} {l.qty})</span><span className="flex items-center gap-1 text-[12px] text-muted">{T("Broken", "टूटा")} <input className="w-16 rounded-lg border border-border bg-surface px-2 py-2 text-center text-sm text-ink" inputMode="numeric" value={e.broken[i]} onChange={(x) => setE({ ...e, broken: e.broken.map((v, n) => (n === i ? x.target.value : v)) })} placeholder="0" /></span></label>)}
          {!p.bill_id && !p.purchase_id && !p.expense_id && <label className={lab}>{T("Mobile", "मोबाइल")}<input className={inp} inputMode="numeric" value={e.phone} onChange={(x) => setE({ ...e, phone: x.target.value })} /></label>}
          {goods && <>
            <label className={lab}>{p.kind === "proforma" ? T("Valid till", "कब तक मान्य") : T("Deliver by", "कब तक पहुँचना है")}<input type="date" className={inp} value={e.m.day ?? ""} onChange={(x) => setE({ ...e, m: { ...e.m, day: x.target.value } })} /></label>
            <label className={lab}>{T("Vehicle number", "गाड़ी नंबर")}<input className={`${inp} uppercase`} maxLength={20} value={e.m.vehicle ?? ""} onChange={(x) => setE({ ...e, m: { ...e.m, vehicle: x.target.value } })} /></label>
            <label className={lab}>Transporter<input className={inp} maxLength={80} value={e.m.transporter ?? ""} onChange={(x) => setE({ ...e, m: { ...e.m, transporter: x.target.value } })} /></label>
            <label className={lab}>LR / docket<input className={inp} maxLength={40} value={e.m.lr ?? ""} onChange={(x) => setE({ ...e, m: { ...e.m, lr: x.target.value } })} /></label>
            <label className={`${lab} sm:col-span-2`}>{T("Address", "पता")}<textarea rows={2} className={inp} maxLength={300} value={e.address} onChange={(x) => setE({ ...e, address: x.target.value })} /></label>
            <label className={`${lab} sm:col-span-2`}>{T("Ship to", "कहाँ भेजना है")}<textarea rows={2} className={inp} maxLength={300} value={e.ship} onChange={(x) => setE({ ...e, ship: x.target.value })} /></label>
            <label className={`${lab} sm:col-span-2`}>{T("Terms", "शर्तें")}<textarea rows={3} className={inp} maxLength={800} value={e.m.terms ?? ""} onChange={(x) => setE({ ...e, m: { ...e.m, terms: x.target.value } })} /></label>
          </>}
          <label className={`${lab} sm:col-span-2`}>{T("Note", "नोट")}<input className={inp} maxLength={400} value={e.notes} onChange={(x) => setE({ ...e, notes: x.target.value })} /></label>
          <p className="text-[12px] text-muted sm:col-span-2">{T("Items and amounts are not changed on a made paper: cancel it and make it again.", "बने हुए काग़ज़ में item और रक़म नहीं बदलते: उसे रद्द करके दोबारा बनाएँ।")}</p>
          <button type="button" disabled={!!busy} onClick={() => void act("edit", { party_phone: e.phone, party_address: e.address, ship_to: e.ship, notes: e.notes, meta: e.m, broken: e.broken.map((v) => Number(v) || 0) })} className={`${main} justify-center sm:col-span-2`}>{busy === "edit" && <LoaderCircle className="h-4 w-4 animate-spin" />} Save</button>
        </section>
      )}
      {links.length > 0 && <p className="text-sm print:hidden">{links.map(([w, href, x]) => <span key={x.id} className="mr-3 inline-block">{w}: <Link href={href} className={`font-semibold text-brand-ink ${x.status === "cancelled" ? "line-through" : ""}`}>{x.code} →</Link></span>)}</p>}
      {p.kind === "order" && live && d.gone.some((n) => n > 0) && <div className="rounded-xl border border-border bg-surface p-3 text-sm print:hidden">{p.lines.map((l, i) => <p key={i} className="flex justify-between gap-2"><span className="truncate">{l.name}</span><span className="shrink-0">{T("sent", "भेजा")} <b>{d.gone[i]}</b> / {l.qty}{l.qty > d.gone[i] ? ` · ${T("left", "बाकी")} ${l.qty - d.gone[i]}` : " ✅"}</span></p>)}</div>}
      {goods && <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm print:hidden">
        {!packing && <label className="inline-flex min-h-10 items-center gap-1.5"><input type="checkbox" checked={rates} onChange={(x) => setRates(x.target.checked)} /> {T("Show rates", "दाम दिखाएँ")}</label>}
        {(p.kind === "challan" || p.kind === "order") && <label className="inline-flex min-h-10 items-center gap-1.5"><input type="checkbox" checked={packing} onChange={(x) => setPacking(x.target.checked)} /> Packing slip</label>}
        {p.kind === "challan" && <label className="inline-flex min-h-10 items-center gap-1.5"><input type="checkbox" checked={three} onChange={(x) => setThree(x.target.checked)} /> {T("3 copies", "3 copy")}</label>}
      </div>}
      <div className="overflow-x-auto rounded-2xl border border-border bg-neutral-100 py-3 shadow-card print:border-0 print:bg-white print:py-0 print:shadow-none"><PaperSheet paper={p} setup={d.setup} shop={d.shop} rates={rates} packing={packing} copies={three ? 3 : 1} /></div>
    </div>
  );
}

export default function PaperPage() {
  return <Suspense fallback={<div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>}><PaperView /></Suspense>;
}
