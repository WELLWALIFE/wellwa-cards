"use client";
// GST of one supplier bill, as the bill says it: charged or not, inside or outside the state, HSN / taxable value / rate line by line,
// credit allowed or not. On the purchase page while the bill is typed; on the GST page for older purchases and goods sent back.
import { Plus, RotateCcw, X } from "lucide-react";
import { FieldTip } from "@/components/field-tip";
import { useT } from "@/lib/poster-i18n";
import { inr, pct } from "@/lib/jewellery";
import { GST_BPS, draftGst, gstSums, interOf, rowDrafts, taxOf, taxRowsFor, type CostLine, type TaxDraft, type TaxRowDraft } from "@/lib/gst";

/** Another state or not: what was tapped, else what the supplier's GSTIN says. */
export const farOf = (d: TaxDraft, gstin: string, own: string) => d.inter ?? interOf(gstin, own) ?? false;

export function PurchaseTax({ value: d, onChange, lines, gstin, own, sentBack = false }: { value: TaxDraft; onChange: (d: TaxDraft) => void; lines: CostLine[]; gstin: string; own: string; sentBack?: boolean }) {
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const far = farOf(d, gstin, own), rows = d.rows ?? rowDrafts(taxRowsFor(lines, { with: d.with, inter: far }));
  const now = draftGst(d, lines, far), sum = now?.kind === "tax" ? gstSums(now) : null;
  const set = (i: number, p: Partial<TaxRowDraft>) => onChange({ ...d, rows: rows.map((r, n) => (n === i ? { ...r, ...p } : r)) });
  const chip = (on: boolean) => `rounded-xl border px-3 py-2 text-[13px] font-semibold ${on ? "border-brand bg-brand text-white" : "border-border bg-surface"}`;
  const small = "rounded-lg border border-border bg-surface px-2 py-1.5 text-sm";
  const lab = "block text-[12px] font-semibold text-muted";
  return (
    <section className="space-y-3 rounded-2xl border border-border bg-surface p-3">
      <div>
        <p className="text-sm font-bold">{sentBack ? T("GST on the goods sent back", "लौटाए माल पर GST") : T("GST on this bill", "इस बिल पर GST")}<FieldTip lang={lang} en="Write what the supplier's bill says. The GST you pay here can come off the GST you have to pay." hi="सप्लायर के बिल पर जो लिखा है वही भरें। यहाँ दिया GST, आपके भरने वाले GST में से घट सकता है।" /></p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" aria-pressed={d.kind === "tax"} onClick={() => onChange({ ...d, kind: "tax" })} className={chip(d.kind === "tax")}>{T("GST is charged", "GST लगा है")}</button>
          <button type="button" aria-pressed={d.kind === "none"} onClick={() => onChange({ ...d, kind: "none" })} className={chip(d.kind === "none")}>{T("No GST on it", "GST नहीं लगा")}</button>
          <button type="button" aria-pressed={!d.kind} onClick={() => onChange({ ...d, kind: "" })} className={chip(!d.kind)}>{T("Fill later", "बाद में भरेंगे")}</button>
        </div>
      </div>
      {d.kind === "tax" && (
        <>
          <div>
            <p className={lab}>{sentBack ? T("The amounts on the debit note are", "Debit note पर लिखी रकम") : T("The costs typed on the purchase are", "ख़रीद में लिखी लागत")}</p>
            <div className="mt-1 flex flex-wrap gap-2">
              <button type="button" aria-pressed={d.with} onClick={() => onChange({ ...d, with: true })} className={chip(d.with)}>{T("with GST in them", "GST जोड़कर है")}</button>
              <button type="button" aria-pressed={!d.with} onClick={() => onChange({ ...d, with: false })} className={chip(!d.with)}>{T("without GST", "GST के बिना है")}</button>
            </div>
          </div>
          <div>
            <p className={lab}>{T("The supplier is in", "सप्लायर कहाँ का है")}</p>
            <div className="mt-1 flex flex-wrap gap-2">
              <button type="button" aria-pressed={!far} onClick={() => onChange({ ...d, inter: false })} className={chip(!far)}>{T("your state: CGST + SGST", "आपके राज्य का: CGST + SGST")}</button>
              <button type="button" aria-pressed={far} onClick={() => onChange({ ...d, inter: true })} className={chip(far)}>{T("another state: IGST", "दूसरे राज्य का: IGST")}</button>
            </div>
          </div>
          {!rows.length && <p className="text-sm text-muted">{T("Add a line for each rate on the bill.", "बिल पर जितने rate हैं, उतनी line जोड़ें।")}</p>}
          <div className="space-y-2">
            {rows.map((r, i) => {
              const one = draftGst({ ...d, rows: [r] }, [], far)?.rows[0];
              return (
                <div key={i} className="space-y-1.5 rounded-xl border border-border p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <input aria-label={T("What", "क्या")} className="min-w-0 flex-1 bg-transparent text-sm font-semibold outline-none" maxLength={120} placeholder={T("What it is for (you may leave it)", "किस चीज़ का (छोड़ भी सकते हैं)")} value={r.name} onChange={(e) => set(i, { name: e.target.value })} />
                    <button type="button" aria-label={T("Remove this line", "यह line हटाएँ")} onClick={() => onChange({ ...d, rows: rows.filter((_, n) => n !== i) })} className="grid h-9 w-9 shrink-0 place-items-center text-muted"><X className="h-4 w-4" /></button>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <label className={lab}>HSN<input className={`${small} mt-0.5 w-full`} inputMode="numeric" maxLength={8} value={r.hsn} onChange={(e) => set(i, { hsn: e.target.value.replace(/\D/g, "") })} /></label>
                    <label className={lab}>{T("Value without GST ₹", "GST से पहले की रकम ₹")}<input className={`${small} mt-0.5 w-full`} inputMode="decimal" value={r.taxable} onChange={(e) => set(i, { taxable: e.target.value })} /></label>
                    <label className={lab}>GST %<select className={`${small} mt-0.5 w-full`} value={r.bp} onChange={(e) => set(i, { bp: Number(e.target.value), tax: "" })}>{[...new Set<number>([...GST_BPS, r.bp])].sort((a, b) => a - b).map((b) => <option key={b} value={b}>{pct(b)}</option>)}</select></label>
                    <label className={lab}>GST ₹<input className={`${small} mt-0.5 w-full`} inputMode="decimal" placeholder={one ? String(taxOf(one) / 100) : ""} value={r.tax} onChange={(e) => set(i, { tax: e.target.value })} /></label>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                    <span className="text-muted">{one ? (far ? `IGST ${inr(one.igst, true)}` : `CGST ${inr(one.cgst, true)} + SGST ${inr(one.sgst, true)}`) : ""}</span>
                    <label className="flex min-h-9 items-center gap-1.5 font-semibold"><input type="checkbox" className="h-4 w-4 accent-brand" checked={r.credit} onChange={(e) => set(i, { credit: e.target.checked })} />{T("Credit allowed", "इसका credit मिलेगा")}<FieldTip lang={lang} en="Take the tick away where the law gives no credit: for example food and drink, a car that carries people, things for your own use, free samples. Not sure? Ask your CA." hi="जिस पर क़ानून credit नहीं देता, उसका निशान हटा दें: जैसे खाना-पीना, सवारी वाली गाड़ी, अपने घर का सामान, मुफ़्त sample। पक्का न हो तो CA से पूछें।" /></label>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => onChange({ ...d, rows: [...rows, { name: "", hsn: "", bp: rows.at(-1)?.bp ?? 1800, taxable: "", tax: "", credit: true }] })} className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-border px-3 text-[13px] font-semibold"><Plus className="h-4 w-4" /> {T("Another line", "एक और line")}</button>
            {d.rows && lines.length > 0 && <button type="button" onClick={() => onChange({ ...d, rows: null })} className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-border px-3 text-[13px] font-semibold"><RotateCcw className="h-4 w-4" /> {T("Work out again from the items", "Items से दोबारा निकालें")}</button>}
          </div>
          {!sentBack && <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" className="h-4 w-4 accent-brand" checked={d.rcm} onChange={(e) => onChange({ ...d, rcm: e.target.checked })} />{T("The bill says “tax payable on reverse charge: yes”", "बिल पर “reverse charge: yes” लिखा है")}<FieldTip lang={lang} en="Then the supplier does not take this GST from you. You pay it to the government yourself, in money." hi="तब सप्लायर यह GST आपसे नहीं लेता। यह GST आप खुद सरकार को पैसे से भरते हैं।" /></label>}
          {sentBack && (
            <div className="grid grid-cols-2 gap-2">
              <label className={lab}>{T("Supplier's credit note no.", "सप्लायर के credit note का नंबर")}<input className={`${small} mt-0.5 w-full`} maxLength={40} value={d.no} onChange={(e) => onChange({ ...d, no: e.target.value })} /></label>
              <label className={lab}>{T("Its date", "उसकी तारीख़")}<input type="date" className={`${small} mt-0.5 w-full`} value={d.day} onChange={(e) => onChange({ ...d, day: e.target.value })} /></label>
            </div>
          )}
          {sum && <p className="rounded-xl bg-bg px-3 py-2 text-[13px]"><b className="tabular-nums">{inr(sum.taxable, true)}</b> + GST <b className="tabular-nums">{inr(taxOf(sum), true)}</b> = <b className="tabular-nums">{inr(sum.total, true)}</b>. {sentBack ? "" : T("The paper bill should say the same.", "काग़ज़ वाले बिल पर भी यही होना चाहिए।")}</p>}
        </>
      )}
    </section>
  );
}
