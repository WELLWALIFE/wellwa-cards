"use client";
// The statements of the books (docs/ca-books.md). Without ?r= the list of what there is. ?r=pl | bs one year with last year beside it, every
// line opens into its accounts; stock | assets | owed | owing as tables; tally the two files for Tally. &y= the year, &to= up to which day.
// The list is one of the four pages behind the Reports door (lib/reports-door.ts), and the one place of the files for the CA and Tally;
// the CA's own login does not get the door: it opens nothing but the books.
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { FileButtons } from "@/components/mobile/books-files";
import { BOOKS, BooksShell, LineLink, listBox, useBooks, type BooksBase, type Ui } from "@/components/mobile/books-parts";
import { ReportTable, StockCount, TallyFiles, YearBar } from "@/components/mobile/books-reports";
import { ReportsDoor } from "@/components/mobile/reports-door";
import { LastYear, Statement, WhyProfit, type FinalView } from "@/components/mobile/books-statement";
import { useYear, type YearBase } from "@/components/mobile/books-year";
import type { Report } from "@/lib/books-report";

const NAMES: Record<string, { en: string; hi: string }> = {
  pl: { en: "Profit and loss", hi: "मुनाफ़ा-नुक़सान (P&L)" }, bs: { en: "Balance sheet", hi: "Balance sheet" }, stock: { en: "Goods in the shop, at cost", hi: "दुकान का माल, लागत पर" }, assets: { en: "Machines and depreciation", hi: "मशीन, furniture और घिसावट" },
  owed: { en: "Customers who owe, by age", hi: "ग्राहकों से लेना, कितने दिन से" }, owing: { en: "Suppliers to pay, by age", hi: "सप्लायर को देना, कितने दिन से" }, tally: { en: "Files for Tally", hi: "Tally की files" },
};
type D = BooksBase & YearBase & Partial<FinalView> & { report?: Report; count?: { year: number; day: string; said: number | null; list: number } | null; banks?: { acc: string; en: string; hi: string }[]; machines?: boolean; goods?: number };

function Reports() {
  const sp = useSearchParams(), r = sp.get("r") ?? "", known = r in NAMES, pick = useYear(sp), x = useBooks<D>("/reports", known ? `r=${r}${pick.query}` : ""), { d, last, ui, save } = x, { q } = ui, base = d ?? last;
  const back = <Link href={`${BOOKS}/reports${q}`} className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-muted print:hidden"><ArrowLeft className="h-4 w-4" aria-hidden /> {ui.T("All reports", "सारी reports")}</Link>;
  if (!known) return <BooksShell at="reports" title={{ en: "Reports", hi: "Reports" }} help="booksReports" x={x}>{d && !d.ca && <ReportsDoor at="books" hi={ui.hi} as={x.ws.as} />}{d && <List d={d} ui={ui} />}</BooksShell>;
  return (
    <BooksShell at="reports" title={NAMES[r]} help="booksReports" x={{ ...x, d: d ?? (x.err ? null : last) }}>
      {base && (
        <>
          {back}
          <YearBar d={base} ui={ui} set={pick.set} busy={!d} />
          {(r === "pl" || r === "bs") && base.final && (
            <>
              <FileButtons ui={ui} query={`what=final&y=${base.y}&to=${base.to}`} unit={base.entity === "company" ? "hundreds" : undefined}><p className="text-[13px] text-muted">{ui.T("For your CA, in one file: balance sheet, profit and loss, notes, depreciation, and who owes how long.", "CA के लिए एक ही file में: balance sheet, मुनाफ़ा-नुक़सान, notes, घिसावट, और कौन कितने दिन से बाक़ी है।")}</p></FileButtons>
              <Statement key={`${r}${base.y}`} d={base as D & FinalView} r={r} ui={ui} save={save} />
              {r === "pl" && base.why && <WhyProfit why={base.why} ui={ui} />}
              {r === "pl" && base.last && base.lastLines && base.write && <LastYear year={base.y - 1} last={base.last} lines={base.lastLines} ui={ui} save={save} />}
            </>
          )}
          {base.report && <><FileButtons ui={ui} query={`what=${r}&y=${base.y}&to=${base.to}`} /><ReportTable t={base.report} ui={ui} keep={`&to=${base.to}`} /></>}
          {r === "stock" && base.count && <StockCount key={base.count.year} c={base.count} write={base.write} ui={ui} save={save} />}
          {r === "tally" && <TallyFiles key={`${base.y}${base.to}`} d={base} goods={base.goods ?? 0} ui={ui} />}
        </>
      )}
    </BooksShell>
  );
}

function List({ d, ui }: { d: D; ui: Ui }) {
  const { T, q, amp } = ui, to = (r: string) => `${BOOKS}/reports?r=${r}${amp}`, name = (r: string) => T(NAMES[r].en, NAMES[r].hi), head = "px-3 pt-3 text-[13px] font-bold text-muted";
  return (
    <>
      <section className={listBox}>
        <h2 className={head}>{T("The year", "पूरे साल का")}</h2>
        <LineLink href={to("pl")} label={name("pl")} sub={T("What came in, what went out, what was left", "क्या आया, क्या गया, क्या बचा")} />
        <LineLink href={to("bs")} label={name("bs")} sub={T("What the business has and what it owes on a day", "किसी दिन कारोबार के पास क्या है और किसका देना है")} />
      </section>
      <section className={listBox}>
        <h2 className={head}>{T("Every entry", "हर entry")}</h2>
        <LineLink href={`${BOOKS}/ledger?acc=cash${amp}`} label={T("Cash book", "Cash book (नक़द)")} />
        {(d.banks ?? []).map((b) => <LineLink key={b.acc} href={`${BOOKS}/ledger?acc=${encodeURIComponent(b.acc)}${amp}`} label={T(`Bank book: ${b.en}`, `Bank book: ${b.hi}`)} />)}
        <LineLink href={`${BOOKS}/ledger?view=day${amp}`} label={T("Day book", "Day book (रोज़ की सारी entry)")} />
        <LineLink href={`${BOOKS}/ledger${q}`} label={T("Trial balance", "Trial balance (सारे खाते)")} sub={T("Every account; open one to see its entries", "हर खाता; खोलें तो उसकी entry दिखेंगी")} />
      </section>
      <section className={listBox}>
        <h2 className={head}>{T("Lists", "Lists")}</h2>
        <LineLink href={to("owed")} label={name("owed")} /><LineLink href={to("owing")} label={name("owing")} /><LineLink href={to("stock")} label={name("stock")} />
        {d.machines && <LineLink href={to("assets")} label={name("assets")} />}
      </section>
      <section className={listBox}><LineLink href={to("tally")} label={name("tally")} sub={T("If your CA works in TallyPrime", "अगर आपके CA TallyPrime में काम करते हैं")} /></section>
    </>
  );
}
export default function BooksReportsPage() { return <Suspense><ReportsKey /></Suspense>; }
/** Another report starts afresh, with its own year. */
function ReportsKey() { const sp = useSearchParams(); return <Reports key={sp.get("r") ?? ""} />; }
