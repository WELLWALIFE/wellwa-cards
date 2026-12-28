"use client";
// The balance sheet and the profit and loss on the screen (docs/ca-books.md): this year and last year side by side in whole rupees; a line
// opens into the accounts it is made of, and an account can be put on another line. Drawn from lib/books-final.ts, like the PDF and Excel.
import Link from "next/link";
import { Fragment, useState } from "react";
import { ChevronDown, ChevronRight, LoaderCircle, TriangleAlert } from "lucide-react";
import { BOOKS, paiseIn, rupees, S, type BooksApi, type BooksBase, type Ui } from "@/components/mobile/books-parts";
import type { YearBase } from "@/components/mobile/books-year";
import { card, dayOf, lab, mainBtn, money, plainBtn, small } from "@/components/mobile/gst-parts";
import { fyName } from "@/lib/books-assets";
import type { Say } from "@/lib/books-accounts";
import type { Final, FKid, FRow, LastTyped } from "@/lib/books-final";
import type { Why } from "@/lib/books-statements";

type Choice = Say & { k: string };
export type FinalView = {
  final: Final; choices: Record<string, Choice[]>; movable: string[]; place: Record<string, string>;
  why?: { report: number; books: number; lines: Why[] }; last?: LastTyped; lastLines?: (Say & { k: keyof LastTyped })[];
};
type P = { ui: Ui; save: BooksApi["save"] };
/** Whole rupees, as in the printed statement; a minus stays a minus. */
const num = (p: number | null) => (p === null ? "" : p === 0 ? "–" : `${p < 0 ? "−" : ""}${Math.abs(Math.round(p / 100)).toLocaleString("en-IN")}`);
/** The law's layout for a company has every line, also the empty ones. On the screen those stand only when asked for. */
function filled(rows: FRow[], all: boolean): FRow[] {
  const has = (r: FRow) => !!r.now || !!r.was;
  return all ? rows : rows.filter((r, i) => { if (has(r) || r.s === "big" || r.s === "total") return true; if (r.now !== null) return false; const next = rows.findIndex((x, j) => j > i && x.in <= r.in); return rows.slice(i + 1, next < 0 ? undefined : next).some(has); });
}

export function Statement({ d, r, ui, save }: P & { d: BooksBase & YearBase & FinalView; r: "pl" | "bs" }) {
  const { T, hi } = ui, f = d.final, rows = f[r], [all, setAll] = useState(false), [open, setOpen] = useState<string[]>([]), few = filled(rows, false), was = r === "bs" ? f.was.bs : f.was.pl !== "none";
  const head = (from: string, to: string, part: boolean) => (r === "bs" ? dayOf(to, hi) : part || to.slice(5) !== "03-31" ? T(`${dayOf(from, false)} to ${dayOf(to, false)}`, `${dayOf(from, true)} से ${dayOf(to, true)}`) : T(`Year ${fyName(Number(from.slice(0, 4)))}`, `साल ${fyName(Number(from.slice(0, 4)))}`));
  return (
    <>
      {f.open.length > 0 && (
        <section className="rounded-2xl border border-amber-300 bg-amber-50/60 px-3 py-2.5 text-[13px] text-amber-900">
          <h2 className="flex items-center gap-1.5 text-sm font-bold"><TriangleAlert className="h-4 w-4" aria-hidden /> {T("Not final yet", "अभी पक्का नहीं")}</h2>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">{f.open.map((s) => <li key={s.en}>{S(s, hi)}</li>)}</ul>
        </section>
      )}
      <div className="overflow-hidden rounded-2xl border border-border bg-surface">
        <table className="w-full table-fixed text-[13px]">
          <colgroup><col /><col className="w-[92px] sm:w-32" />{was && <col className="w-[84px] sm:w-32" />}</colgroup>
          <thead><tr className="border-b border-border text-[12px] text-muted"><th scope="col" className="px-3 py-2 text-left align-bottom font-semibold">{T("Amounts in ₹", "रकम ₹ में")}</th><th scope="col" className="px-1.5 py-2 text-right align-bottom font-semibold">{head(f.from, f.to, f.from.slice(5) !== "04-01")}</th>{was && <th scope="col" className="py-2 pl-1.5 pr-3 text-right align-bottom font-semibold">{head(f.was.from, f.was.to, f.was.part)}</th>}</tr></thead>
          <tbody>{filled(rows, all).map((x) => <Line key={x.id} x={x} was={was} open={open.includes(x.id)} flip={() => setOpen(open.includes(x.id) ? open.filter((i) => i !== x.id) : [...open, x.id])} d={d} ui={ui} save={save} />)}</tbody>
        </table>
      </div>
      {few.length < rows.length && <button type="button" aria-pressed={all} onClick={() => setAll(!all)} className={plainBtn}>{all ? T("Hide the empty lines", "ख़ाली lines छिपाएँ") : T("Show the empty lines of the Companies Act too", "Companies Act की ख़ाली lines भी दिखाएँ")}</button>}
    </>
  );
}

const PAD = ["pl-3", "pl-6", "pl-9"];
function Line({ x, was, open, flip, d, ui, save }: P & { x: FRow; was: boolean; open: boolean; flip: () => void; d: BooksBase & YearBase & FinalView }) {
  const { hi } = ui, bold = x.s !== "line", kids = x.kids?.length ? x.kids : null, name = <>{x.ref && <span className="mr-1 text-muted">{x.ref}</span>}{S(x.name, hi)}</>;
  const fig = (p: number | null, last: boolean) => <td className={`whitespace-nowrap py-2 text-right align-top tabular-nums ${last ? "pl-1.5 pr-3 text-muted" : "px-1.5"} ${!last && !was ? "pr-3" : ""}`}>{x.raw && p !== null ? money(p) : num(p)}</td>;
  return (
    <>
      <tr className={`border-t border-border ${bold ? "font-bold" : ""} ${x.s === "big" ? "bg-bg" : ""} ${x.s === "total" ? "border-y-2" : ""}`}>
        <td className={`${PAD[x.in]} py-1 pr-1 align-top`}>{kids ? <button type="button" aria-expanded={open} onClick={flip} className="flex min-h-9 w-full items-start gap-1 py-1 text-left">{open ? <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden /> : <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden />}<span className="min-w-0 break-words">{name}</span></button> : <span className="block break-words py-1">{name}</span>}</td>
        {fig(x.now, false)}{was && fig(x.was, true)}
      </tr>
      {open && kids && <Kids x={x} kids={kids} was={was} d={d} ui={ui} save={save} />}
    </>
  );
}

/** What a line is made of: its accounts, and what each of them has inside. */
function Kids({ x, kids, was, d, ui, save }: P & { x: FRow; kids: FKid[]; was: boolean; d: BooksBase & YearBase & FinalView }) {
  const { T, hi, amp } = ui, [edit, setEdit] = useState(false), [busy, setBusy] = useState(""), [err, setErr] = useState(""), choice = Object.values(d.choices).find((c) => c.some((o) => o.k === x.at)), can = (d.write || d.ca) && !!choice && kids.some((k) => k.acc && d.movable.includes(k.acc));
  const put = async (acc: string, to: string) => { setBusy(acc); setErr(""); const e = await save("/reports", { action: "place", acc, to: to || null }); setBusy(""); if (e) setErr(e); };
  const cell = (p: number | null, last: boolean) => <td className={`whitespace-nowrap py-1.5 text-right align-top tabular-nums ${last ? "pl-1.5 pr-3 text-muted" : was ? "px-1.5" : "pl-1.5 pr-3"}`}>{num(p)}</td>;
  return (
    <>
      {kids.map((k) => (
        <Fragment key={k.id}>
          <tr className="bg-bg/60 text-[13px]">
            <td className="py-1.5 pl-9 pr-1 align-top">
              {k.acc ? <Link href={`${BOOKS}/ledger?acc=${encodeURIComponent(k.acc)}&from=${d.final.from}&to=${d.final.to}${amp}`} className="break-words text-brand-ink underline">{S(k.name, hi)}</Link> : <span className="break-words">{S(k.name, hi)}</span>}
              {edit && k.acc && choice && d.movable.includes(k.acc) && <label className="mt-1 block text-[12px] text-muted">{T("Stands on", "इस line में")}<select value={x.at} disabled={!!busy} onChange={(e) => void put(k.acc!, e.target.value)} className={`${small} mt-0.5 block w-full text-ink`}>{d.place[k.acc] && <option value="">{T("Where the app would put it", "जहाँ app अपने आप रखता है")}</option>}{choice.map((o) => <option key={o.k} value={o.k}>{S(o, hi)}</option>)}</select>{busy === k.acc && <LoaderCircle className="mt-1 h-4 w-4 animate-spin" aria-hidden />}</label>}
            </td>
            {cell(k.now, false)}{was && cell(k.was, true)}
          </tr>
          {k.sub?.map((s) => <tr key={s.k} className="bg-bg/60 text-[12px] text-muted"><td className="break-words py-1 pl-12 pr-1 align-top">{S(s.name, hi)}</td>{cell(s.now, false)}{was && cell(s.was, true)}</tr>)}
        </Fragment>
      ))}
      {(can || err) && <tr className="bg-bg/60"><td colSpan={was ? 3 : 2} className="px-3 pb-2 pl-9">{err && <p role="alert" className="text-sm font-semibold text-danger">{err}</p>}{can && <button type="button" onClick={() => setEdit(!edit)} className="min-h-9 text-[12px] font-semibold text-muted underline">{edit ? T("Done", "हो गया") : T("An account belongs on another line", "कोई खाता किसी और line में होना चाहिए")}</button>}</td></tr>}
    </>
  );
}

/** Why the profit here is not the one of the profit report: every reason with its amount. */
export function WhyProfit({ why, ui }: { why: NonNullable<FinalView["why"]>; ui: Ui }) {
  const { T, hi } = ui, row = (k: string, s: string, p: number, bold = false) => <p key={k} className={`flex items-start justify-between gap-3 py-1.5 ${bold ? "font-bold" : ""}`}><span className="min-w-0">{s}</span><span className="shrink-0 tabular-nums">{money(p)}</span></p>;
  if (why.report === why.books) return null;
  return (
    <details className="rounded-2xl border border-border bg-surface px-3 text-[13px]">
      <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">{T("Why is this not the profit of the profit report?", "यह मुनाफ़ा, profit report वाले मुनाफ़े से अलग क्यों है?")}</summary>
      <div className="divide-y divide-border pb-2">{row("a", T("Profit in the profit report, for the same days", "Profit report का मुनाफ़ा, इन्हीं दिनों का"), why.report, true)}{why.lines.map((l) => row(l.key, S(l, hi), l.p))}{row("b", T("Profit by the books", "बही-खाते का मुनाफ़ा"), why.books, true)}</div>
    </details>
  );
}

/** The year before the books in the app: its figures are typed once, from the CA's statement of that year. */
export function LastYear({ year, last, lines, ui, save }: P & { year: number; last: LastTyped; lines: NonNullable<FinalView["lastLines"]> }) {
  const { T, hi } = ui, [v, setV] = useState<Record<string, string>>(() => Object.fromEntries(lines.map((l) => [l.k, rupees(last[l.k] ?? 0)]))), [busy, setBusy] = useState(false), [say, setSay] = useState<{ bad: boolean; text: string } | null>(null);
  const go = async () => { if (busy) return; setBusy(true); setSay(null); const e = await save("/reports", { action: "last", year, pl: Object.fromEntries(lines.map((l) => [l.k, paiseIn(v[l.k])])) }); setBusy(false); setSay(e ? { bad: true, text: e } : { bad: false, text: T("Saved.", "Save हो गया।") }); };
  return (
    <details className={card}>
      <summary className="min-h-9 cursor-pointer py-1 text-sm font-semibold">{T(`Last year's figures (${fyName(year)}) to stand beside`, `साथ में दिखाने के लिए पिछले साल (${fyName(year)}) के आँकड़े`)}</summary>
      <p className="text-[13px] text-muted">{T("That year is from before the books in the app. Copy it from the profit and loss your CA made then. It is asked only once.", "वह साल app के बही-खाते से पहले का है। CA की उस साल की profit and loss से उतार लें। यह एक ही बार भरना है।")}</p>
      <form onSubmit={(e) => { e.preventDefault(); void go(); }} className="space-y-3">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{lines.map((l) => <label key={l.k} className={lab}>{S(l, hi)} ₹<input inputMode="decimal" value={v[l.k]} onChange={(e) => { setSay(null); setV({ ...v, [l.k]: e.target.value }); }} className={`${small} mt-1 min-h-11 w-full text-ink`} /></label>)}</div>
        <button type="submit" disabled={busy} className={mainBtn}>{busy && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />}{T("Save", "Save करें")}</button>
        {say && <p role="status" className={`text-sm font-semibold ${say.bad ? "text-danger" : "text-good"}`}>{say.text}</p>}
      </form>
    </details>
  );
}
