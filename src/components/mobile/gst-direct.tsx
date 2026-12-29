"use client";
// The direct way on the e-way bill / e-invoice page (owner, 29 Dec 2026): one tap sends the bill through the shop's own GSP and the
// numbers come back by themselves (lib/einvoice-server.ts). Shown under the file buttons; OFF with the reason until the shop's GSP is set
// up (GST → E-invoice set-up). Cancelling has its 24 hours; a vehicle can be changed on the way.
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Check, LoaderCircle, Zap } from "lucide-react";
import { card, mainBtn, plainBtn, small } from "@/components/mobile/gst-parts";
import { STATES } from "@/components/mobile/receipt";
import { EINV_RULE, IRN_CANCEL_REASONS } from "@/lib/einvoice";
import type { BillSide } from "@/lib/einvoice-server";
import { EWB_CANCEL_REASONS, EWB_RULE, VEHICLE_REASONS, ewbDays } from "@/lib/eway";
import type { Gov, Seller } from "@/lib/gst-files";
import type { Say } from "@/lib/gst";
import { api } from "@/lib/poster-client";

type Ans = { direct: { on: boolean; test: boolean; why: Say | null }; ready: boolean; side: BillSide | null; error?: string; hi?: string };
type Reply = { ok?: true; data?: unknown; note?: Say | null; error?: string; hi?: string; missing?: Say[] | null };
const when = (iso: string | null | undefined, hi: boolean) => (iso ? new Date(iso).toLocaleString(hi ? "hi-IN" : "en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "");

export function GstDirect({ bill, kind, gov, own, join, mine, canCancel, as, q, hi, onNumbers }: {
  bill: string; kind: "ewb" | "irn"; gov: Gov; own: Seller; join: boolean; mine: boolean; canCancel: boolean; as: string; q: string; hi: boolean;
  /** the numbers came: the page reloads what the bill holds */ onNumbers: () => void;
}) {
  const T = (en: string, h: string) => (hi ? h : en), S = (s: Say) => (hi ? s.hi : s.en);
  const [d, setD] = useState<Ans | null>(null), [busy, setBusy] = useState(""), [note, setNote] = useState<{ ok: boolean; t: string; list?: string[] } | null>(null);
  const [cancel, setCancel] = useState<{ open: boolean; reason: string; remark: string }>({ open: false, reason: "", remark: "" });
  const [veh, setVeh] = useState<{ open: boolean; vehicle: string; fromPlace: string; fromState: string; reason: string; remark: string }>({ open: false, vehicle: "", fromPlace: "", fromState: "", reason: "4", remark: "" });
  const load = useCallback(async () => { try { const r = await api<Ans>(`/api/mobile/gst/einvoice?bill=${encodeURIComponent(bill)}${q ? `&${q}` : ""}`, { fresh: true }); if (r.ok) setD(r.data); } catch { /* the file way stays */ } }, [bill, q]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  if (!d) return null;

  async function act(action: string, body: Record<string, unknown> = {}) {
    setBusy(action); setNote(null);
    try {
      const r = await api<Reply>("/api/mobile/gst/einvoice", { method: "POST", json: { as: as || undefined, bill, action, ...body } });
      if (!r.ok) setNote({ ok: false, t: (hi && r.data?.hi) || r.data?.error || T("Did not work.", "नहीं हुआ।"), list: r.data?.missing?.map(S) });
      else { setNote({ ok: true, t: r.data?.note ? `✅ ${S(r.data.note)}` : T("✅ Done.", "✅ हो गया।") }); setCancel({ open: false, reason: "", remark: "" }); setVeh((v) => ({ ...v, open: false })); await load(); onNumbers(); }
    } catch { setNote({ ok: false, t: T("No internet.", "इंटरनेट नहीं है।") }); }
    setBusy("");
  }
  const set = `/poster/mobile/gst/gsp${q ? `?${q}` : ""}`, side = d.side, irn = side?.irn ?? null, ewb = side?.ewb ?? null, test = d.direct.test;
  const made = kind === "irn" ? irn?.status === "made" : ewb?.status === "made", row = kind === "irn" ? irn : ewb;
  const rule = kind === "irn" ? S(EINV_RULE) : `${S(EWB_RULE)} ${side ? S(side.need.say) : ""}`;
  const reasons = kind === "irn" ? IRN_CANCEL_REASONS : EWB_CANCEL_REASONS, cancelBy = kind === "irn" ? side?.cancelIrnBy : side?.cancelEwbBy;
  const inp = `${small} w-full`;

  return (
    <section className={card}>
      <h2 className="flex items-center gap-1.5 text-sm font-bold"><Zap className="h-4 w-4 text-brand" /> {T("Straight from here", "सीधे यहीं से")}{test && d.direct.on && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">{T("sandbox — nothing real", "sandbox — असली नहीं")}</span>}</h2>
      <p className="text-[13px] text-muted">{rule}</p>
      {!d.ready && <p className="text-[13px]">{T("This is being switched on. Use the file above meanwhile.", "यह चालू किया जा रहा है। तब तक ऊपर वाली file इस्तेमाल करें।")}</p>}
      {d.ready && !d.direct.on && <p className="text-[13px]"><span className="text-amber-800">{d.direct.why ? S(d.direct.why) : ""}</span> <Link href={set} className="font-semibold text-brand-ink">{T("Open the set-up →", "Set-up खोलें →")}</Link></p>}

      {d.ready && row && row.status !== "failed" && (
        <div className="rounded-xl border border-border bg-neutral-50 p-2 text-[13px]">
          {kind === "irn" && irn && <>
            {irn.status === "made" && <p className="flex items-center gap-1 font-semibold text-good"><Check className="h-4 w-4" /> {T("E-invoice made", "E-invoice बन गया")} · {when(irn.ack_dt, hi)}{irn.made_by_name ? ` · ${irn.made_by_name}` : ""}</p>}
            {irn.status === "made" && <p className="break-all font-mono text-[12px]">IRN {irn.irn}</p>}
            {irn.status === "made" && <p>Ack {irn.ack_no} · {irn.signed_qr ? T("QR is on the bill", "QR बिल पर है") : T("no QR came", "QR नहीं आया")}{irn.ewb_no ? ` · E-way bill ${irn.ewb_no}` : ""}</p>}
            {irn.status === "cancelled" && <p className="text-danger">{T("E-invoice cancelled", "E-invoice रद्द")} · {when(irn.cancelled_at, hi)} · {IRN_CANCEL_REASONS.find(([c]) => c === irn.cancel_reason)?.[hi ? 2 : 1] ?? ""}</p>}
            {irn.status === "unsure" && <p className="text-amber-800">{T("No clear answer came the last time.", "पिछली बार साफ़ जवाब नहीं आया।")} <button type="button" disabled={!!busy} onClick={() => void act("look")} className="font-bold underline">{busy === "look" ? "…" : T("Look it up", "पता करें")}</button></p>}
            {irn.status === "sending" && <p className="text-muted">{T("Being made…", "बन रहा है…")}</p>}
          </>}
          {kind === "ewb" && ewb && <>
            {ewb.status === "made" && <p className="flex items-center gap-1 font-semibold text-good"><Check className="h-4 w-4" /> {T("E-way bill", "E-way bill")} {ewb.ewb_no} · {T("valid till", "कब तक")} {when(ewb.valid_upto, hi) || "—"}{ewb.vehicle ? ` · ${ewb.vehicle}` : ""}</p>}
            {ewb.status === "made" && ewb.moves.length > 0 && <p className="text-muted">{T("Vehicle changed", "गाड़ी बदली")} {ewb.moves.length}×</p>}
            {ewb.status === "cancelled" && <p className="text-danger">{T("E-way bill cancelled", "E-way bill रद्द")} · {when(ewb.cancelled_at, hi)}</p>}
            {ewb.status === "unsure" && <p className="text-amber-800">{T("No clear answer came. Look on the e-way bill site; if it is there, write its number above.", "साफ़ जवाब नहीं आया। E-way bill site पर देखें; वहाँ हो तो नंबर ऊपर लिखें।")}</p>}
            {ewb.status === "sending" && <p className="text-muted">{T("Being made…", "बन रहा है…")}</p>}
          </>}
        </div>
      )}

      {d.ready && d.direct.on && mine && !made && row?.status !== "unsure" && row?.status !== "sending" && (
        <button type="button" disabled={!!busy} onClick={() => void act(kind, { gov, seller: own, withMove: join })} className={mainBtn}>{busy === kind ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4" />} {kind === "irn" ? T("Make the e-invoice now", "अभी e-invoice बनाएँ") : T("Make the e-way bill now", "अभी e-way bill बनाएँ")}</button>
      )}
      {kind === "ewb" && !made && gov.move.km && <p className="text-[12px] text-muted">{T(`About ${ewbDays(Number(gov.move.km), gov.move.big)} day(s) of validity for ${gov.move.km} km.`, `${gov.move.km} km के लिए क़रीब ${ewbDays(Number(gov.move.km), gov.move.big)} दिन चलेगा।`)}</p>}

      {d.ready && d.direct.on && made && (
        <div className="flex flex-wrap gap-2">
          {kind === "ewb" && mine && <button type="button" disabled={!!busy} onClick={() => setVeh({ ...veh, open: !veh.open })} className={plainBtn}>{T("Change the vehicle", "गाड़ी बदलें")}</button>}
          {canCancel && cancelBy?.ok && <button type="button" disabled={!!busy} onClick={() => setCancel({ ...cancel, open: !cancel.open })} className={`${plainBtn} text-danger`}>{T("Cancel", "रद्द करें")} <span className="text-[11px] font-normal text-muted">({S(cancelBy.left)})</span></button>}
          {canCancel && cancelBy && !cancelBy.ok && <p className="text-[12px] text-muted">{S(cancelBy.left)}</p>}
        </div>
      )}
      {cancel.open && made && (
        <div className="grid gap-2 rounded-xl border border-danger/40 bg-danger/5 p-2 sm:grid-cols-3">
          <select className={inp} value={cancel.reason} onChange={(e) => setCancel({ ...cancel, reason: e.target.value })}><option value="">{T("Why?", "क्यों?")}</option>{reasons.map(([c, en, h]) => <option key={c} value={c}>{T(en, h)}</option>)}</select>
          <input className={inp} maxLength={100} value={cancel.remark} onChange={(e) => setCancel({ ...cancel, remark: e.target.value })} placeholder={T("A few words (optional)", "दो शब्द (optional)")} />
          <button type="button" disabled={!cancel.reason || !!busy} onClick={() => void act(`cancel-${kind}`, { reason: cancel.reason, remark: cancel.remark })} className="min-h-10 rounded-xl bg-danger px-3 text-sm font-semibold text-white disabled:opacity-50">{busy.startsWith("cancel") ? "…" : kind === "irn" ? T("Cancel the e-invoice", "E-invoice रद्द करें") : T("Cancel the e-way bill", "E-way bill रद्द करें")}</button>
          {kind === "irn" && <p className="text-[12px] text-muted sm:col-span-3">{T("After the 24 hours only a credit note undoes an e-invoiced bill.", "24 घंटे के बाद e-invoice वाले बिल को सिर्फ़ credit note पलटता है।")}</p>}
        </div>
      )}
      {veh.open && made && kind === "ewb" && (
        <div className="grid gap-2 rounded-xl border border-border p-2 sm:grid-cols-2">
          <input className={inp} maxLength={15} value={veh.vehicle} onChange={(e) => setVeh({ ...veh, vehicle: e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, "") })} placeholder={T("New vehicle number", "नई गाड़ी का नंबर")} />
          <select className={inp} value={veh.reason} onChange={(e) => setVeh({ ...veh, reason: e.target.value })}>{VEHICLE_REASONS.map(([c, en, h]) => <option key={c} value={c}>{T(en, h)}</option>)}</select>
          <input className={inp} maxLength={50} value={veh.fromPlace} onChange={(e) => setVeh({ ...veh, fromPlace: e.target.value })} placeholder={T("Leaves from (place)", "कहाँ से चलेगी (जगह)")} />
          <select className={inp} value={veh.fromState} onChange={(e) => setVeh({ ...veh, fromState: e.target.value })}><option value="">{T("Its state", "उसका राज्य")}</option>{Object.entries(STATES).map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select>
          <input className={`${inp} sm:col-span-2`} maxLength={50} value={veh.remark} onChange={(e) => setVeh({ ...veh, remark: e.target.value })} placeholder={T("A few words (needed for “Others”)", "दो शब्द (“कुछ और” पर ज़रूरी)")} />
          <button type="button" disabled={!!busy} onClick={() => void act("vehicle", { change: { vehicle: veh.vehicle, fromPlace: veh.fromPlace, fromState: veh.fromState, reason: veh.reason, remark: veh.remark, mode: "1", big: gov.move.big } })} className={`${mainBtn} sm:col-span-2`}>{busy === "vehicle" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null} {T("Change it on the e-way bill", "E-way bill पर बदलें")}</button>
        </div>
      )}
      {note && <div role="status" className={`text-sm font-semibold ${note.ok ? "text-good" : "text-danger"}`}>{note.t}{note.list && note.list.length > 0 && <ul className="list-disc pl-5 text-[13px] font-normal">{note.list.slice(0, 12).map((x, i) => <li key={i}>{x}</li>)}</ul>}</div>}
    </section>
  );
}
