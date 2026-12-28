"use client";
// The end of the year (docs/ca-books.md). ?r= match (what does not agree between the books and GST, bank, TDS) | tax (from the profit to the
// income tax, advance tax) | itr (figures by the items of the return) | audit (data sheet of the tax audit) | ask (what the books cannot
// know); ?y= the year, ?open= the list that is open. One part at a time. The app prepares; the CA checks, corrects, files and signs, and may
// type the details here too.
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import { BOOKS, BooksShell, useBooks } from "@/components/mobile/books-parts";
import { AskTab, type AskD } from "@/components/mobile/books-year-ask";
import type { Go, Sheet, YearD } from "@/components/mobile/books-year-parts";
import { AuditTab, ItrTab, MatchTab, type AuditD, type ItrD, type MatchD } from "@/components/mobile/books-year-sheets";
import { TaxTab, type TaxD } from "@/components/mobile/books-year-tax";
import { chipOf } from "@/components/mobile/gst-parts";
import { fyName } from "@/lib/books-assets";

const TABS: [Sheet, string, string][] = [["match", "What does not agree", "क्या मेल नहीं खाता"], ["tax", "Income tax", "Income tax"], ["itr", "ITR figures", "ITR के आँकड़े"], ["audit", "Tax audit", "Tax audit"], ["ask", "Details", "ब्योरा"]];

function YearEnd() {
  const sp = useSearchParams(), router = useRouter(), r = TABS.find(([k]) => k === sp.get("r"))?.[0] ?? "match", y = Number(sp.get("y")) || 0, open = sp.get("open") ?? "";
  const x = useBooks<YearD>("/year", `r=${r}${y ? `&y=${y}` : ""}`), { d, ui, save } = x, { T, amp } = ui, year = d?.y ?? y;
  const go: Go = (to) => router.replace(`${BOOKS}/year?r=${to.r ?? r}${to.y ?? year ? `&y=${to.y ?? year}` : ""}${to.open ? `&open=${to.open}` : ""}${amp}`, { scroll: !!to.r && to.r !== r && !to.open }), part = { ui, go, open };
  // A list opened from another line may stand far below: bring it into view, but never move the page under a finger that just opened it.
  useEffect(() => { if (!open || !d) return; const el = document.getElementById(`list-${open}`), top = el?.getBoundingClientRect().top ?? 0; if (el && (top < 0 || top > window.innerHeight - 80)) el.scrollIntoView({ block: "start", behavior: "smooth" }); }, [open, d]);
  return (
    <BooksShell at="year" title={{ en: "Year end", hi: "साल का अंत" }} help="booksYear" x={x}>
      <div role="tablist" className="flex flex-wrap gap-2">{TABS.map(([k, en, h]) => <button key={k} role="tab" type="button" aria-selected={r === k} onClick={() => go({ r: k })} className={chipOf(r === k)}>{T(en, h)}</button>)}</div>
      {d && d.years.length > 1 && <div className="flex flex-wrap gap-2">{d.years.map((v) => <button key={v} type="button" aria-pressed={v === d.y} onClick={() => go({ y: v })} className={chipOf(v === d.y)}>{fyName(v)}</button>)}</div>}
      {d && r === "match" && "match" in d && <MatchTab d={d as MatchD} {...part} />}
      {d && r === "tax" && "tax" in d && <TaxTab d={d as TaxD} {...part} save={save} />}
      {d && r === "itr" && "itr" in d && <ItrTab d={d as ItrD} {...part} />}
      {d && r === "audit" && "audit" in d && <AuditTab d={d as AuditD} {...part} />}
      {d && r === "ask" && "ask" in d && <AskTab key={d.y} d={d as AskD} ui={ui} save={save} />}
    </BooksShell>
  );
}
export default function BooksYearPage() { return <Suspense><YearEnd /></Suspense>; }
