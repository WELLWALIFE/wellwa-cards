"use client";
// What is agreed with a supplier (docs/ca-books.md): days of credit, and whether they are a micro or small enterprise. The law wants those
// paid in 15 days, or in the days agreed in writing, at most 45; what is paid later is not a cost of the year for the income tax, and the
// balance sheet names them on a line of their own. Used under Dues, inside an open supplier and for any other one.
import { useState } from "react";
import { WhoPick, type BooksApi, type Person, type Ui } from "@/components/mobile/books-parts";
import { Field, Note, Spin, box, useRun } from "@/components/mobile/books-tds-parts";
import { FieldTip } from "@/components/field-tip";
import { plainBtn, small } from "@/components/mobile/gst-parts";
import type { MsmeMark } from "@/lib/books-disallow";

const KIND: [MsmeMark["kind"], string, string][] = [["", "No, or not known", "नहीं, या पता नहीं"], ["micro", "Micro", "Micro"], ["small", "Small", "Small"], ["medium", "Medium", "Medium"]];
export function SupplierTerms({ party, people, marks, ui, save }: { /** given: this supplier; else one is chosen */ party?: { key: string; name: string }; people?: Person[]; marks: Record<string, MsmeMark>; ui: Ui; save: BooksApi["save"] }) {
  const [who, setWho] = useState({ party: party?.key ?? "", name: party?.name ?? "" }), { T } = ui;
  return <div className="space-y-2">{!party && <WhoPick label={T("Supplier", "सप्लायर")} people={people ?? []} value={who} set={setWho} ui={ui} />}{who.party && <Terms key={who.party} who={who} had={marks[who.party]} ui={ui} save={save} />}</div>;
}
function Terms({ who, had, ui, save }: { who: { party: string; name: string }; had?: MsmeMark; ui: Ui; save: BooksApi["save"] }) {
  const { T } = ui, r = useRun(save, "/dues"), [days, setDays] = useState(had?.days ? String(had.days) : ""), [kind, setKind] = useState<MsmeMark["kind"]>(had?.kind ?? ""), [no, setNo] = useState(had?.no ?? ""), [trader, setTrader] = useState(!!had?.trader);
  const same = (Number(days) || 0) === (had?.days ?? 0) && kind === (had?.kind ?? "") && no === (had?.no ?? "") && trader === !!had?.trader;
  const go = () => void r.run("days", { action: "days", ...who, days: Number(days) || 0, msme: kind, udyam: kind ? no : "", trader: !!kind && trader }, T("Saved.", "Save हो गया।"));
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px]">
        <label className="inline-flex items-center gap-2">{T("Days of credit they give you", "कितने दिन का उधार देते हैं")}<FieldTip lang={ui.lang} en="With this the page shows by when each bill has to be paid." hi="इससे page बताता है कि कौन सा बिल कब तक देना है।" /><input inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value.replace(/\D/g, "").slice(0, 3))} className={`${small} min-h-10 w-16`} /></label>
        <label className="inline-flex items-center gap-2">{T("Micro or small enterprise (MSME)?", "Micro या small enterprise (MSME) हैं?")}<FieldTip lang={ui.lang} en="It stands on their bill or Udyam certificate. The law wants micro and small ones paid in 15 days, or in the days agreed in writing, at most 45." hi="उनके बिल या Udyam certificate पर लिखा होता है। क़ानून के मुताबिक़ micro और small को 15 दिन में, या लिखित में तय दिनों में (ज़्यादा से ज़्यादा 45) पैसा देना होता है।" /><select value={kind} onChange={(e) => setKind(e.target.value as MsmeMark["kind"])} className={`${small} min-h-10`}>{KIND.map(([k, en, h]) => <option key={k || "none"} value={k}>{T(en, h)}</option>)}</select></label>
      </div>
      {kind && <div className="grid items-end gap-2 sm:grid-cols-2"><Field ui={ui} label={T("Udyam number", "Udyam नंबर")}><input value={no} maxLength={25} placeholder="UDYAM-XX-00-0000000" onChange={(e) => setNo(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ""))} className={box} /></Field><label className="flex min-h-11 items-center gap-2 text-[13px]"><input type="checkbox" checked={trader} onChange={(e) => setTrader(e.target.checked)} className="h-4 w-4" />{T("They only buy and sell (traders): your CA says whether the rule holds", "सिर्फ़ ख़रीद-बिक्री करते हैं (trader): नियम लगेगा या नहीं, CA बताएँगे")}</label></div>}
      <button type="button" disabled={!!r.busy || same} onClick={go} className={plainBtn}><Spin on={r.busy === "days"} />{T("Save these terms", "यह save करें")}</button>
      <Note r={r} />
    </div>
  );
}
