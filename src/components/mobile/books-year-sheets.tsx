"use client";
// Three parts of the page "Year end" (docs/ca-books.md): what does not agree between the books and GST, bank and TDS; the figures by the
// items of the return; the data sheet of the tax audit. All of it is worked out on the server (lib/books-match.ts, -itr.ts, -audit.ts);
// here it is only shown, and every line leads to the place where it can be put right.
import { useState } from "react";
import { Check, CircleAlert } from "lucide-react";
import { FileButtons } from "@/components/mobile/books-files";
import { listBox, S } from "@/components/mobile/books-parts";
import { Fold, Empty, Hint } from "@/components/mobile/books-tds-parts";
import { ListFold, Row, To, type Part, type Short, type YearD } from "@/components/mobile/books-year-parts";
import { ReportTable } from "@/components/mobile/books-reports";
import { card, chipOf, dayOf, money, plainBtn } from "@/components/mobile/gst-parts";
import type { Say } from "@/lib/books-accounts";
import type { Audit, Clause } from "@/lib/books-audit";
import type { GapGroup, Matched } from "@/lib/books-match";
import type { Need } from "@/lib/books-year-facts";

/* ---------------- what does not agree ---------------- */

const GROUP: Record<GapGroup, [string, string]> = { gst: ["GST", "GST"], bank: ["Bank", "Bank"], tds: ["TDS", "TDS"], books: ["The books", "किताबें"] };
export type MatchD = YearD & { match: Omit<Matched, "tables"> & { tables: Partial<Record<GapGroup, Short[]>> } };
export function MatchTab({ d, ui, go, open }: Part & { d: MatchD }) {
  const { T, hi } = ui, { gaps, fine, tables } = d.match, lists = Object.values(tables).flat();
  return (
    <>
      {gaps.length ? <div className={listBox}>{gaps.map((g) => <Row key={g.id} href={g.href} ui={ui} go={go} label={S(g.say, hi)} sub={[T(...GROUP[g.g]), g.sub ? S(g.sub, hi) : ""].filter(Boolean).join(" · ")} value={g.p ? money(Math.abs(g.p)) : undefined} />)}</div> : <Empty>{T("Everything that could be compared agrees.", "जो भी मिलाया जा सका, सब मेल खाता है।")}</Empty>}
      {fine.length > 0 && <ul className="space-y-1.5 px-1">{fine.map((f) => <li key={f.say.en} className="flex gap-2 text-[13px]"><Check className="mt-0.5 h-4 w-4 shrink-0 text-good" aria-hidden /><span>{S(f.say, hi)}</span></li>)}</ul>}
      {lists.length > 0 && <div className={listBox}>{lists.map((t) => <ListFold key={t.key} t={t} d={d} ui={ui} go={go} open={open} />)}</div>}
      <FileButtons ui={ui} query={`what=match&y=${d.y}`} />
    </>
  );
}

/* ---------------- figures for the return ---------------- */

export type ItrD = YearD & { itr: { form: string; why: Say[]; stops: Say[]; note: Say; tables: Short[] } };
export function ItrTab({ d, ui, go, open }: Part & { d: ItrD }) {
  const { T, hi } = ui, { form, why, stops, note, tables } = d.itr, show = open || tables[0]?.key || "";
  return (
    <>
      <section className={card}>
        <h2 className="text-base font-bold">{T(`The return is ${form}`, `Return का form: ${form}`)}</h2>
        <ul className="space-y-1 text-sm">{why.map((s) => <li key={s.en}>{S(s, hi)}</li>)}</ul>
        {stops.map((s) => <p key={s.en} className="flex gap-2 text-[13px] font-semibold text-amber-800"><CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /><span>{S(s, hi)}</span></p>)}
        <Hint>{S(note, hi)} {T("Which account stands on which item is the app's reading of the form: the CA checks it once.", "कौन सा खाता किस नंबर पर जाए, यह app ने form पढ़कर तय किया है: CA एक बार देख लें।")}</Hint>
      </section>
      <div className={listBox}>{tables.map((t) => <ListFold key={t.key} t={t} d={d} ui={ui} go={(to) => go(to.open === "" ? { open: "none" } : to)} open={show} />)}</div>
      <FileButtons ui={ui} query={`what=itr&y=${d.y}`} />
    </>
  );
}

/* ---------------- the audit ---------------- */

export type AuditD = YearD & { audit: Omit<Audit, "clauses"> & { clauses: (Omit<Clause, "t"> & { t: Short | null })[]; need: Need; own: Say | null } };
type One = AuditD["audit"]["clauses"][number];
const NEED: Record<Need["need"], [string, string]> = { yes: ["A tax audit is needed", "Tax audit ज़रूरी है"], no: ["No tax audit is needed", "Tax audit ज़रूरी नहीं"], ask: ["Tax audit: the CA decides", "Tax audit: CA तय करेंगे"] };
const KINDS: [One["state"], string, string][] = [["found", "From the books", "किताबों से"], ["ask", "For the CA or you", "CA या आप बताएँ"], ["none", "Nothing found", "कुछ नहीं मिला"]];
export function AuditTab({ d, ui, go }: Part & { d: AuditD }) {
  const { T, hi } = ui, { need, own, clauses, form } = d.audit, [kind, setKind] = useState<One["state"]>("found"), [on, setOn] = useState(""), mine = clauses.filter((c) => c.state === kind), pc = (bp: number) => `${(bp / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}%`;
  return (
    <>
      <section className={card}>
        <h2 className="text-base font-bold">{T(...NEED[need.need])}</h2>
        <p className="text-sm">{S(need.why, hi)}</p>
        {own && <p className="text-sm">{S(own, hi)}</p>}
        <p className="text-[13px] text-muted">{T(`Cash: ${pc(need.inBp)} of all that came in, ${pc(need.outBp)} of all that went out.`, `नक़द: आए पैसे का ${pc(need.inBp)}, गए पैसे का ${pc(need.outBp)}।`)}</p>
        {d.top.report && <p className="text-[13px] font-semibold">{T(`The CA's report is due by ${dayOf(d.top.report, false)}.`, `CA की report ${dayOf(d.top.report, true)} तक देनी है।`)}</p>}
        <Hint>{T(`Below: every clause of ${form.en} with what the books say. The audit, its opinion and the signature are the CA's.`, `नीचे: ${form.hi} का हर clause और किताबें उस पर क्या कहती हैं। Audit, उसकी राय और signature CA के हैं।`)}</Hint>
      </section>
      <div role="tablist" className="flex flex-wrap gap-2">{KINDS.map(([k, en, h]) => { const n = clauses.filter((c) => c.state === k).length; return n ? <button key={k} type="button" role="tab" aria-selected={kind === k} onClick={() => { setKind(k); setOn(""); }} className={chipOf(kind === k)}>{T(en, h)} ({n})</button> : null; })}</div>
      {mine.length ? <div className={listBox}>{mine.map((c) => <ClauseRow key={c.k} c={c} d={d} ui={ui} go={go} on={on === c.k} flip={() => setOn(on === c.k ? "" : c.k)} />)}</div> : <Empty>{T("Nothing here.", "यहाँ कुछ नहीं है।")}</Empty>}
      <FileButtons ui={ui} query={`what=audit&y=${d.y}`} />
    </>
  );
}
function ClauseRow({ c, d, ui, go, on, flip }: { c: One; d: YearD; ui: Part["ui"]; go: Part["go"]; on: boolean; flip: () => void }) {
  const { T, hi } = ui, label = `${c.no} · ${S(c.say, hi)}`, value = c.p !== undefined ? money(c.p) : undefined; if (!c.t && !c.href) return <Row ui={ui} go={go} label={label} sub={c.found ? S(c.found, hi) : undefined} value={value} />; if (!c.t) return <Row href={c.href} ui={ui} go={go} label={label} sub={c.found ? S(c.found, hi) : undefined} value={value} />;
  return (
    <Fold on={on} flip={flip} label={label} sub={c.found ? S(c.found, hi) : undefined} value={value}>
      <ReportTable t={c.t} ui={ui} keep={`&from=${d.top.from}&to=${d.top.to}`} least={1} />
      {c.t.more > 0 && <Hint>{T(`${c.t.more} more lines stand in the Excel file.`, `${c.t.more} और लाइनें Excel file में हैं।`)}</Hint>}
      {c.href && <To href={c.href} ui={ui} go={go} className={`${plainBtn} !w-auto`}>{T("Open the page", "वह page खोलें")}</To>}
    </Fold>
  );
}
