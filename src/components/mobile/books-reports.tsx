"use client";
// Parts of the page of the statements (docs/ca-books.md): the year, one plain table for every list, the goods counted on 31 March, and
// the files for Tally. The balance sheet and the profit and loss are in books-statement.tsx.
import Link from "next/link";
import { useState } from "react";
import { FileDown, LoaderCircle } from "lucide-react";
import { useFile } from "@/components/mobile/books-files";
import { BOOKS, paiseIn, rupees, S, type BooksApi, type Ui } from "@/components/mobile/books-parts";
import type { YearBase } from "@/components/mobile/books-year";
import { card, chipOf, dayOf, lab, mainBtn, money, plainBtn, small } from "@/components/mobile/gst-parts";
import { fyEnd, fyName, fyStart } from "@/lib/books-assets";
import type { Cell, Column, Report } from "@/lib/books-report";

/** The years of the books, and for the one that is chosen up to which day. */
export function YearBar({ d, ui, set, busy }: { d: YearBase; ui: Ui; set: (v: { y?: number; to?: string }) => void; busy: boolean }) {
  const { T } = ui, last = fyEnd(d.y) < d.today ? fyEnd(d.y) : d.today, from = fyStart(d.y) < d.begin ? d.begin : fyStart(d.y);
  return (
    <div className="flex flex-wrap items-center gap-2 print:hidden">
      {d.years.map((y) => <button key={y} type="button" aria-pressed={y === d.y} onClick={() => set({ y })} className={chipOf(y === d.y)}>{fyName(y)}</button>)}
      <label className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-muted">{T("up to", "तक")}<input type="date" value={d.to} min={from} max={last} onChange={(e) => { const v = e.target.value; if (v >= from && v <= last) set({ y: d.y, to: v }); }} className={`${small} min-h-10 text-ink`} /></label>
      {busy && <LoaderCircle className="h-5 w-5 animate-spin text-muted" aria-label={T("Loading", "खुल रहा है")} />}
    </div>
  );
}

function show(c: Cell, k: Column, hi: boolean): string {
  if (c === null) return ""; if (typeof c === "object") return S(c, hi); if (k.k === "money" && typeof c === "number") return c ? money(c) : "–"; if (k.k === "day") return dayOf(String(c), hi); return typeof c === "number" ? c.toLocaleString("en-IN") : c;
}
/** Any list of lib/books-report.ts. It is wider than a phone: the first column stays, the rest moves sideways. A line opens its account or
 *  its page by the first words in it. `keep`: the days that go along to an account; `least`: with fewer lines there is nothing to show. */
export function ReportTable({ t, ui, keep, least = 2 }: { t: Report; ui: Ui; keep: string; least?: number }) {
  const { T, hi, amp, q } = ui, right = (k: Column) => k.k === "money" || k.k === "num", first = `sticky left-0 bg-surface ${(t.cols[0]?.w ?? 20) < 15 ? "min-w-20" : "min-w-32"}`;
  if (t.rows.length < least) return <p className="rounded-2xl border border-dashed border-border p-4 text-center text-sm text-muted">{T("Nothing here on this day.", "इस दिन यहाँ कुछ नहीं है।")}</p>;
  return (
    <>
      <div className="overflow-x-auto rounded-2xl border border-border bg-surface">
        <table className="w-full text-[13px]">
          <thead><tr className="border-b border-border text-[12px] text-muted">{t.cols.map((c, i) => <th key={i} scope="col" className={`px-3 py-2 align-bottom font-semibold ${right(c) ? "min-w-24 text-right" : "text-left"} ${i ? "" : first}`}>{S(c, hi)}</th>)}</tr></thead>
          <tbody>
            {t.rows.map((r, n) => {
              const bold = r.s === "head" || r.s === "sum" || r.s === "total", link = r.acc ? `${BOOKS}/ledger?acc=${encodeURIComponent(r.acc)}${r.party !== undefined ? `&party=${encodeURIComponent(r.party)}` : ""}${keep}${amp}` : r.href ? `${r.href}${r.href.includes("?") ? amp : q}` : "", at = link ? r.c.findIndex((c) => c !== null && c !== "") : -1;
              return <tr key={n} className={`border-b border-border last:border-0 ${bold ? "font-bold" : ""}`}>{t.cols.map((c, i) => <td key={i} className={`px-3 py-2 align-top ${right(c) ? "whitespace-nowrap text-right tabular-nums" : ""} ${i ? "" : first}`}>{i === at ? <Link href={link} className="text-brand-ink underline">{show(r.c[i] ?? null, c, hi)}</Link> : show(r.c[i] ?? null, c, hi)}</td>)}</tr>;
            })}
          </tbody>
        </table>
      </div>
      {t.notes.map((n) => <p key={n.en} className="text-[13px] text-muted">{S(n, hi)}</p>)}
    </>
  );
}

/** The goods as they were counted on 31 March: that value goes into the balance sheet instead of the item list's. */
export function StockCount({ c, write, ui, save }: { c: { year: number; day: string; said: number | null; list: number }; write: boolean; ui: Ui; save: BooksApi["save"] }) {
  const { T } = ui, [v, setV] = useState(rupees(c.said ?? 0)), [busy, setBusy] = useState(false), [say, setSay] = useState<{ bad: boolean; text: string } | null>(null), on = [dayOf(c.day, false), dayOf(c.day, true)];
  const go = async (paise: number | null) => { if (busy) return; setBusy(true); setSay(null); const e = await save("/reports", { action: "stock", year: c.year, paise }); setBusy(false); setSay(e ? { bad: true, text: e } : { bad: false, text: T("Saved.", "Save हो गया।") }); if (!e && paise === null) setV(""); };
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (v.trim()) void go(paiseIn(v)); }} className={card}>
      <h2 className="text-sm font-bold">{T(`Goods counted on ${on[0]}`, `${on[1]} को गिना हुआ माल`)}</h2>
      <p className="text-[13px] text-muted">{T(`By the item list they were worth ${money(c.list)} at cost. Did a count say something else? Write that value: the balance sheet and the profit then use it.`, `Item list के हिसाब से लागत पर ${money(c.list)} का माल था। गिनने पर कुछ और निकला? वह क़ीमत लिखें: फिर balance sheet और मुनाफ़ा उसी से बनेंगे।`)}</p>
      {write && <><label className={lab}>{T("Value of the goods at cost ₹", "माल की क़ीमत, लागत पर ₹")}<input inputMode="decimal" value={v} onChange={(e) => { setSay(null); setV(e.target.value); }} className={`${small} mt-1 min-h-11 w-full text-ink sm:max-w-60`} /></label>
        <div className="flex flex-wrap gap-2"><button type="submit" disabled={busy || !v.trim()} className={mainBtn}>{busy && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />}{T("Save", "Save करें")}</button>{c.said !== null && <button type="button" disabled={busy} onClick={() => void go(null)} className={plainBtn}>{T("Use the item list again", "फिर से item list वाली क़ीमत लें")}</button>}</div></>}
      {say && <p role="status" className={`text-sm font-semibold ${say.bad ? "text-danger" : "text-good"}`}>{say.text}</p>}
    </form>
  );
}

/** Two files: first the accounts, then the entries. */
export function TallyFiles({ d, goods, ui }: { d: YearBase; goods: number; ui: Ui }) {
  const { T, hi } = ui, f = useFile(ui), start = fyStart(d.y) < d.begin ? d.begin : fyStart(d.y), [from, setFrom] = useState(start), y = `what=tally&y=${d.y}&to=${d.to}`;
  const btn = (k: string, say: string, query: string) => <button type="button" disabled={!!f.busy} onClick={() => void f.get(k, query)} className={plainBtn}>{f.busy === k ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : <FileDown className="h-4 w-4" aria-hidden />}{say}</button>;
  const steps = hi ? ["पहली file Tally में डालें: Import → Masters। इससे सारे खाते शुरुआती balance के साथ बनते हैं।", "फिर दूसरी file: Import → Transactions। एक ही दिनों की file दो बार न डालें, नहीं तो entry दोहरी हो जाएँगी।", `आख़िर का माल entry नहीं होता: Tally में “Stock of goods” खाते में ${dayOf(d.to, true)} की क़ीमत ${money(goods)} लिखें।`, "देखें कि Tally में “Difference in opening balances” न दिखे, और दोनों का trial balance मिलाएँ।"]
    : ["Bring the first file into Tally: Import → Masters. It makes every account with its opening balance.", "Then the second file: Import → Transactions. Never bring in the same days twice, or the entries stand there double.", `The goods left are not an entry: in Tally write their value, ${money(goods)} on ${dayOf(d.to, false)}, into the account “Stock of goods”.`, "See that Tally shows no “Difference in opening balances”, and compare the trial balance of both."];
  return (
    <section className={card}>
      <ol className="list-decimal space-y-1 pl-5 text-sm">{steps.map((s) => <li key={s}>{s}</li>)}</ol>
      <div className="flex flex-wrap items-center gap-2">{btn("masters", T("1. Accounts", "1. खाते"), `${y}&part=masters`)}</div>
      <div className="flex flex-wrap items-center gap-2">{btn("vouchers", T("2. Entries", "2. Entries"), `${y}&part=vouchers&from=${from}`)}<label className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-muted">{T("from", "से")}<input type="date" value={from} min={start} max={d.to} onChange={(e) => { const v = e.target.value; if (v >= start && v <= d.to) setFrom(v); }} className={`${small} min-h-10 text-ink`} /></label></div>
      {f.err && <p role="alert" className="text-sm font-semibold text-danger">{f.err}</p>}
      <p className="text-[13px] text-muted">{T("These files follow Tally's own samples but have not been tried in a real Tally yet. Try them in a new, empty company first.", "ये files Tally के अपने नमूनों पर बनी हैं, पर असली Tally में अभी जाँची नहीं गईं। पहले एक नई, ख़ाली company में डालकर देखें।")}</p>
    </section>
  );
}
