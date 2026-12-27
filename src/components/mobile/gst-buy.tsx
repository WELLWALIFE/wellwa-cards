"use client";
// GST page, third tab: the credit on the month's purchases. Those without tax details come first; each is filled in here, or marked
// "no GST on it" in one tap. Goods sent back to a supplier (debit notes) are in the same list and take credit away.
import { useState } from "react";
import { LoaderCircle, Undo2 } from "lucide-react";
import { card, chipOf, dayOf, headsText, lab, mainBtn, money, plainBtn, small, tile, type TabProps } from "@/components/mobile/gst-parts";
import { PurchaseTax, farOf } from "@/components/mobile/purchase-tax";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { billTotalOf, cleanGstin, draftGst, draftOf, gstSums, gstinLooksWrong, okGstin, oneOr, taxOf, type BookRow, type TaxDraft } from "@/lib/gst";

type Edit = { id: string; tax: TaxDraft; gstin: string; no: string; day: string; fix: boolean };
const SHOW = 40;

export function GstBuy({ d, hi, T, save }: TabProps) {
  const [edit, setEdit] = useState<Edit | null>(null), [busy, setBusy] = useState(""), [note, setNote] = useState("");
  const [all, setAll] = useState(false), [only, setOnly] = useState<"" | "missing">("");
  const rows = [...d.books].sort((a, b) => Number(!!a.gst) - Number(!!b.gst) || b.day.localeCompare(a.day)), missing = rows.filter((b) => !b.gst);
  const plain = missing.filter((b) => b.kind === "purchase" && !b.gstin), shown = only ? missing : rows, list = all ? shown : shown.slice(0, SHOW);
  const { credit } = d.sum;

  const start = (b: BookRow) => { setNote(""); setEdit({ id: b.id, tax: b.gst ? draftOf(b.gst) : { ...draftOf(null), kind: "tax" }, gstin: b.gstin, no: b.no, day: b.day, fix: true }); };
  async function send(what: string, body: Record<string, unknown>[]) { setBusy(what); setNote(""); const bad = await save({ action: "tax", rows: body }); setBusy(""); if (bad) setNote(bad); else setEdit(null); }
  const none = (b: BookRow) => ({ id: b.id, kind: b.kind, gst: { kind: "none" } });
  async function noneForAll() {
    if (await confirmSheet({ hi, title: T(`No GST on ${plain.length} ${oneOr(plain.length, "purchase", "purchases")}?`, `${plain.length} ख़रीद पर GST नहीं है?`), body: T("These are the purchases from suppliers without a GSTIN. You can change any of them later.", "ये बिना GSTIN वाले सप्लायर की ख़रीद हैं। बाद में किसी को भी बदल सकते हैं।"), ok: T("Yes, no GST", "हाँ, GST नहीं है") })) await send("all", plain.slice(0, 100).map(none));
  }

  function form(b: BookRow, e: Edit) {
    const lines = d.lines[b.id] ?? [], own = d.stateCode, gst = draftGst(e.tax, lines, farOf(e.tax, e.gstin, own)), sent = b.kind === "debit";
    const total = sent ? b.total : billTotalOf(lines.reduce((a, l) => a + l.amount, 0), gst), moves = !sent && total !== b.total && total > 0;
    return (
      <div className="mt-2 space-y-2">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <label className={`${lab} col-span-2 sm:col-span-1`}>{T("Supplier's GSTIN", "सप्लायर का GSTIN")}<input className={`${small} mt-0.5 w-full font-mono uppercase`} maxLength={15} value={e.gstin} onChange={(x) => setEdit({ ...e, gstin: cleanGstin(x.target.value) })} />{e.gstin.length === 15 && gstinLooksWrong(e.gstin) && <span className="mt-0.5 block font-normal text-amber-700">{T("Look once more: one letter or digit looks wrong.", "एक बार और देखें: एक अक्षर या अंक ग़लत लग रहा है।")}</span>}</label>
          {!sent && <><label className={lab}>{T("Bill no.", "बिल नंबर")}<input className={`${small} mt-0.5 w-full`} maxLength={40} value={e.no} onChange={(x) => setEdit({ ...e, no: x.target.value })} /></label>
            <label className={lab}>{T("Bill date", "बिल की तारीख़")}<input type="date" max={d.today} className={`${small} mt-0.5 w-full`} value={e.day} onChange={(x) => setEdit({ ...e, day: x.target.value })} /></label></>}
        </div>
        <PurchaseTax value={e.tax} onChange={(tax) => setEdit({ ...e, tax })} lines={lines} gstin={e.gstin} own={own} sentBack={sent} />
        {e.tax.kind === "tax" && !e.tax.rcm && !okGstin(e.gstin) && <p className="text-[13px] font-semibold text-amber-700">{T("Without the supplier's GSTIN the credit cannot be counted.", "सप्लायर के GSTIN के बिना credit नहीं गिना जा सकता।")}</p>}
        {moves && gst && <label className="flex items-start gap-2 text-[13px]"><input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand" checked={e.fix} onChange={(x) => setEdit({ ...e, fix: x.target.checked })} /><span>{T(`Also correct the bill's total: ${money(b.total)} → ${money(total)}. What you owe this supplier changes with it.`, `बिल का जोड़ भी ठीक करें: ${money(b.total)} → ${money(total)}। इस सप्लायर का बाकी भी उसी से बदलेगा।`)}</span></label>}
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={!!busy || !gst} onClick={() => void send(b.id, [{ id: b.id, kind: b.kind, gst, gstin: e.gstin, ...(sent ? {} : { no: e.no, day: e.day, ...(moves && e.fix ? { total } : {}) }) }])} className={mainBtn}>{busy === b.id && <LoaderCircle className="h-4 w-4 animate-spin" />}{T("Save", "Save करें")}</button>
          <button type="button" onClick={() => setEdit(null)} className={plainBtn}>{T("Leave it", "रहने दें")}</button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <section className="grid grid-cols-2 gap-3">
        <div className={tile}><p className="text-[12px] text-muted">{T("Credit of this month", "इस महीने का credit")}</p><p className="text-lg font-bold tabular-nums text-good">{money(taxOf(credit.net))}</p><p className="text-[12px] text-muted">{d.sum.basis === "2b" ? T("from the GSTR-2B file", "GSTR-2B file से") : T("from these purchases", "इन ख़रीद से")}</p></div>
        <div className={tile}><p className="text-[12px] text-muted">{T("GST details missing", "GST की जानकारी बाकी")}</p><p className={`text-lg font-bold tabular-nums ${missing.length ? "text-danger" : ""}`}>{missing.length}</p><p className="text-[12px] text-muted">{T(`of ${rows.length} ${oneOr(rows.length, "purchase", "purchases")}`, `कुल ${rows.length} ख़रीद में से`)}</p></div>
      </section>
      {(taxOf(credit.b1) > 0 || taxOf(credit.b2) > 0 || taxOf(credit.rcm) > 0) && <p className="text-[13px] text-muted">{[taxOf(credit.b1) > 0 ? T(`No credit by law: ${money(taxOf(credit.b1))}`, `क़ानून से credit नहीं: ${money(taxOf(credit.b1))}`) : "", taxOf(credit.b2) > 0 ? T(`kept back until entered: ${money(taxOf(credit.b2))}`, `चढ़ाने तक रोका हुआ: ${money(taxOf(credit.b2))}`) : "", taxOf(credit.rcm) > 0 ? T(`reverse charge you pay: ${money(taxOf(credit.rcm))}`, `reverse charge जो आप भरेंगे: ${money(taxOf(credit.rcm))}`) : ""].filter(Boolean).join(" · ")}</p>}
      {missing.length > 0 && <div className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={!only} onClick={() => setOnly("")} className={chipOf(!only)}>{T("All", "सब")} {rows.length}</button>
        <button type="button" aria-pressed={!!only} onClick={() => setOnly("missing")} className={chipOf(!!only)}>{T("Missing", "बाकी")} {missing.length}</button>
        {plain.length > 1 && <button type="button" disabled={!!busy} onClick={() => void noneForAll()} className={plainBtn}>{busy === "all" && <LoaderCircle className="h-4 w-4 animate-spin" />}{T(`No GST on ${plain.length} without a GSTIN`, `बिना GSTIN वाली ${plain.length} पर GST नहीं`)}</button>}
      </div>}
      {note && <p className="text-sm font-semibold text-danger">{note}</p>}
      {!rows.length && <p className="rounded-2xl border border-border bg-surface p-4 text-center text-sm text-muted">{T("No purchase in this month.", "इस महीने कोई ख़रीद नहीं।")}</p>}
      {list.map((b) => {
        const s = b.gst?.kind === "tax" ? gstSums(b.gst) : null, open = edit?.id === b.id;
        return (
          <section key={b.id} className={card}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0"><p className="truncate text-sm font-semibold">{b.kind === "debit" && <Undo2 className="mr-1 inline h-4 w-4 text-muted" aria-hidden />}{b.name || T("Supplier", "सप्लायर")}</p>
                <p className="text-[12px] text-muted">{dayOf(b.day, hi)}{b.kind === "debit" ? ` · ${T("sent back", "माल लौटाया")} ${b.code}` : b.no ? ` · ${b.no}` : ` · ${T("no bill number", "बिल नंबर नहीं")}`}{b.gstin ? ` · ${b.gstin}` : ""}</p></div>
              <p className="shrink-0 text-right text-sm font-bold tabular-nums">{money(b.total)}</p>
            </div>
            <p className={`text-[13px] ${b.gst ? "" : "font-semibold text-amber-700"}`}>{!b.gst ? T("GST details missing", "GST की जानकारी बाकी") : s ? <>{b.gst.rcm ? T("Reverse charge: ", "Reverse charge: ") : ""}{headsText(s)}{taxOf(s.blocked) > 0 && <span className="text-muted"> · {T("no credit on", "credit नहीं")} {money(taxOf(s.blocked))}</span>}{!okGstin(b.gstin) && !b.gst.rcm && <span className="text-amber-700"> · {T("supplier's GSTIN missing", "सप्लायर का GSTIN बाकी")}</span>}</> : <span className="text-muted">{T("No GST on it", "GST नहीं लगा")}</span>}</p>
            {open && edit ? form(b, edit) : (
              <div className="flex flex-wrap gap-2">
                {!(b.gst && d.filed.gstr3b) && <button type="button" onClick={() => start(b)} className={plainBtn}>{b.gst ? T("Change", "बदलें") : T("Fill in", "भरें")}</button>}
                {!b.gst && <button type="button" disabled={!!busy} onClick={() => void send(b.id, [none(b)])} className={plainBtn}>{busy === b.id && <LoaderCircle className="h-4 w-4 animate-spin" />}{T("No GST on it", "GST नहीं लगा")}</button>}
              </div>
            )}
          </section>
        );
      })}
      {shown.length > list.length && <button type="button" onClick={() => setAll(true)} className={plainBtn}>{T(`Show all ${shown.length}`, `सारी ${shown.length} दिखाएँ`)}</button>}
    </div>
  );
}
