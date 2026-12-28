"use client";
// "Forms" on the page Company: the figures for AOC-4 (the accounts) and MGT-7A or MGT-7 (the annual return), in the order of the form, and
// what is still missing with the way to where it is typed. The form itself is filled in and signed on the Registrar's portal by the CA or CS.
import { ArrowRight } from "lucide-react";
import { S, listBox } from "@/components/mobile/books-parts";
import type { CoPart } from "@/components/mobile/books-co-parts";
import { FileButtons } from "@/components/mobile/books-files";
import { ReportTable } from "@/components/mobile/books-reports";
import { Fold, Hint } from "@/components/mobile/books-tds-parts";
import { card, chipOf } from "@/components/mobile/gst-parts";
import { fyName } from "@/lib/books-assets";
import type { formsView } from "@/lib/books-co-view";

export type FormsD = { forms: ReturnType<typeof formsView> };
export function FormsTab({ d, ui, go, open }: CoPart<FormsD>) {
  const { T, hi } = ui, v = d.forms, back = open.startsWith("mg"), f = back ? v.mgt7 : v.aoc4, forms = [["aoc4", "AOC-4", T("the accounts", "हिसाब")], ["mgt7", v.form, T("the annual return", "सालाना return")]];
  return (
    <>
      <div className="flex flex-wrap gap-2">{forms.map(([k, name, what]) => { const on = (k === "mgt7") === back; return <button key={k} type="button" aria-pressed={on} onClick={() => go({ open: k })} className={chipOf(on)}>{name}: {what}</button>; })}</div>
      <Hint>{T("Figures in the order of the form, in full rupees. Your CA or CS fills in the form on the MCA portal and signs it.", "आँकड़े form के क्रम में, पूरे रुपयों में। MCA portal पर form भरना और sign करना CA या CS का काम है।")}{!v.over && T(" The year is not over yet.", " साल अभी पूरा नहीं हुआ।")}</Hint>
      {f.missing.length > 0 && (
        <section className="overflow-hidden rounded-2xl border border-amber-300 bg-amber-50/60">
          <h2 className="px-3 pt-3 text-sm font-bold text-amber-900">{T("Still missing", "अभी बाक़ी है")}</h2>
          <div className="divide-y divide-amber-200">{f.missing.map((m) => <button key={m.say.en} type="button" onClick={() => go({ r: m.go, open: "" })} className="flex min-h-11 w-full items-center gap-3 px-3 py-2 text-left text-sm font-semibold"><span className="min-w-0 flex-1 break-words">{S(m.say, hi)}</span><ArrowRight className="h-4 w-4 shrink-0 text-muted" aria-hidden /></button>)}</div>
        </section>
      )}
      <section className={card}><FileButtons ui={ui} query={`what=${back ? "co-mgt7" : "co-aoc4"}&y=${d.y}`}><h2 className="text-sm font-bold">{T(`Figures for ${back ? v.form : "AOC-4"}, ${fyName(d.y)}`, `${back ? v.form : "AOC-4"} के आँकड़े, ${fyName(d.y)}`)}</h2></FileButtons></section>
      <div className={listBox}>{f.tables.map((t) => <div key={t.key} id={`list-${t.key}`} className="scroll-mt-20"><Fold on={open === t.key} flip={() => go({ open: open === t.key ? (back ? "mgt7" : "aoc4") : t.key })} label={S(t.title, hi)}><ReportTable t={t} ui={ui} keep="" least={1} />{t.more > 0 && <Hint>{T(`${t.more} more lines stand in the Excel file.`, `${t.more} और लाइनें Excel file में हैं।`)}</Hint>}</Fold></div>)}</div>
    </>
  );
}
