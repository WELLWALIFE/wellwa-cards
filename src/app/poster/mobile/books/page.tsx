"use client";
// The books of Bills & accounts, at a glance (docs/ca-books.md): what still has to be put right, cash and banks, who owes what, the year so
// far. Every figure opens the account behind it. The sums are in lib/books.ts and lib/books-view.ts.
import Link from "next/link";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, ChevronDown, Lock, MessageCircleQuestion, NotebookPen, TriangleAlert } from "lucide-react";
import { BOOKS, BooksShell, LineLink, listBox, S, useBooks, useCaFold, type BooksBase } from "@/components/mobile/books-parts";
import { dayOf, money, plainBtn } from "@/components/mobile/gst-parts";
import { FieldTip } from "@/components/field-tip";
import { fyName } from "@/lib/books-assets";
import type { Fix, HomeView } from "@/lib/books-view";
import { WARN_SAY } from "@/lib/books-words";

export default function BooksHome() {
  const x = useBooks<BooksBase & { home: HomeView; /** questions that wait for the one who looks */ asks: number }>(""), { d, ui } = x, { T, hi, q, amp, lang } = ui;
  // The shopkeeper sees cash, bank and dues first; the journal and the year's figures open with "For your CA" (open by itself for a CA).
  const fold = useCaFold("home", d);
  const led = (acc: string, more = "") => `${BOOKS}/ledger?acc=${encodeURIComponent(acc)}${more}${amp}`;
  const fixLine = (f: Fix): { label: string; sub: string; href: string } => {
    switch (f.key) {
      case "bank": return { label: T(`${f.n}${f.n >= 1000 ? "+" : ""} lines of the bank statement to settle`, `Bank statement की ${f.n}${f.n >= 1000 ? "+" : ""} lines तय करनी हैं`), sub: T("The app proposes what each one is; you confirm", "App बताता है कि कौन सी line क्या है; आप पक्का करें"), href: `${BOOKS}/bank${q}` };
      case "tds": return { label: T(`TDS: ${f.n} ${f.n === 1 ? "thing" : "things"} to do`, `TDS: ${f.n} काम बाक़ी`), sub: T("What to keep back, what to deposit and by when", "किसका काटना है, कितना जमा करना है और कब तक"), href: `${BOOKS}/tds${q}` };
      case "company": return { label: T(`Company: ${f.n} ${f.n === 1 ? "date" : "dates"} to look at`, `Company: ${f.n} ${f.n === 1 ? "तारीख़" : "तारीख़ें"} देखनी हैं`), sub: T("Meetings and forms for the Registrar", "Meetings और Registrar के forms"), href: `${BOOKS}/company${q}` };
      case "suspense": return { label: T("Money not sorted yet", "पैसा जो अभी तय नहीं"), sub: T("Say where it belongs", "बताएँ कि यह कहाँ का है"), href: led("suspense") };
      case "open_diff": return { label: T("The opening balances do not agree", "शुरुआती balance मेल नहीं खाते"), sub: T("What the business owned and owed on the first day differ by this much", "पहले दिन जो था और जो देना था, उनमें इतना फ़र्क़ है"), href: `${BOOKS}/setup${q}` };
      case "minus": return { label: T(`${f.n} items show less than nothing in stock`, `${f.n} items का stock शून्य से कम है`), sub: T("More was sold than was ever added: write the missing purchase", "जितना चढ़ाया उससे ज़्यादा बिका: बाक़ी ख़रीद लिखें"), href: `/poster/mobile/items${q}` };
      case "cashminus": return { label: T("Cash was less than nothing on a day", "किसी दिन नक़द शून्य से कम हुआ"), sub: T(`First on ${dayOf(f.day ?? "", false)}. Some money that came in is not written, or the opening cash is missing.`, `पहली बार ${dayOf(f.day ?? "", true)} को। आया हुआ कुछ पैसा नहीं लिखा, या शुरुआती नक़द नहीं भरा।`), href: led("cash") };
      default: return { label: S(WARN_SAY[f.key].list, hi), sub: T(`${f.n} to look at`, `${f.n} देखने हैं`), href: f.key === "mode" ? `${BOOKS}/ledger?fix=mode${amp}` : `/poster/mobile/gst?tab=buy&m=${(f.day ?? d?.today ?? "").slice(0, 7)}${amp}` };
    }
  };
  const act = `${plainBtn} justify-center`;
  return (
    <BooksShell at="home" help="books" x={x} fold={fold}>
      {d && (
        <>
          {!d.saved && d.write && <Link href={`${BOOKS}/setup${q}`} className="block rounded-2xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-sm text-amber-900"><b>{T("Start here: how much cash and bank balance was there on the first day?", "यहाँ से शुरू करें: पहले दिन कितना नक़द और bank में कितना था?")}</b> <span className="underline">{T("Fill it in", "भरें")} →</span></Link>}
          <p className="text-[13px] text-muted">{T(`${d.name || "Your business"}: ${dayOf(d.home.from, false)} to today. Made from your bills, purchases, expenses and salaries; nothing has to be typed twice.`, `${d.name || "आपका कारोबार"}: ${dayOf(d.home.from, true)} से आज तक। आपके बिल, ख़रीद, ख़र्चे और salary से बना है; कुछ भी दो बार नहीं लिखना।`)}</p>
          {d.asks > 0 && <Link href={`${BOOKS}/ca${q}`} className="flex min-h-12 items-center gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900"><MessageCircleQuestion className="h-4 w-4 shrink-0" aria-hidden /><span className="flex-1">{d.ca ? T(`${d.asks} ${d.asks === 1 ? "answer" : "answers"} of the owner to look at`, `मालिक के ${d.asks} जवाब देखने हैं`) : T(`Your CA asks: ${d.asks} ${d.asks === 1 ? "question" : "questions"} to answer`, `CA ने पूछा है: ${d.asks} सवाल का जवाब देना है`)}</span> →</Link>}
          {d.locked && <p className="flex items-center gap-1.5 text-[13px] text-muted"><Lock className="h-3.5 w-3.5 shrink-0" aria-hidden /> {T(`Locked up to ${dayOf(d.locked, false)}: nothing before it can change.`, `${dayOf(d.locked, true)} तक का हिसाब lock है: उसमें कुछ नहीं बदलेगा।`)}</p>}
          {d.home.fix.length > 0 && (
            <section className="overflow-hidden rounded-2xl border border-amber-300 bg-amber-50/60">
              <h2 className="flex items-center gap-1.5 px-3 pt-3 text-sm font-bold text-amber-900"><TriangleAlert className="h-4 w-4" aria-hidden /> {T("To put right", "ठीक करना है")}</h2>
              <div className="divide-y divide-amber-200">{d.home.fix.map((f) => { const l = fixLine(f); return <LineLink key={f.key} href={l.href} label={l.label} sub={l.sub} value={f.paise === undefined ? undefined : money(Math.abs(f.paise))} />; })}</div>
            </section>
          )}
          {d.ca && <div className="flex flex-wrap gap-2"><Link href={`${BOOKS}/entry?new=journal${amp}`} className={act}><NotebookPen className="h-4 w-4" aria-hidden /> {T("Write a journal entry", "Journal entry लिखें")}</Link></div>}
          {d.write && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Link href={`${BOOKS}/entry?new=receipt${amp}`} className={act}><ArrowDownLeft className="h-4 w-4" aria-hidden /> {T("Money in", "पैसा आया")}</Link>
              <Link href={`${BOOKS}/entry?new=payment${amp}`} className={act}><ArrowUpRight className="h-4 w-4" aria-hidden /> {T("Money out", "पैसा गया")}</Link>
              <Link href={`${BOOKS}/entry?new=contra${amp}`} className={act}><ArrowLeftRight className="h-4 w-4" aria-hidden /> {T("Cash ↔ bank", "नक़द ↔ bank")}</Link>
              {fold.open && <Link href={`${BOOKS}/entry?new=journal${amp}`} className={act}><NotebookPen className="h-4 w-4" aria-hidden /> Journal</Link>}
            </div>
          )}
          <section className={listBox}>
            <h2 className="px-3 pt-3 text-sm font-bold">{T("Cash and bank", "नक़द और bank")}<FieldTip lang={lang} en="What should be there by the books today. Count the cash and look at the bank: if it differs, an entry is missing." hi="हिसाब के मुताबिक़ आज इतना होना चाहिए। नक़द गिनें और bank देखें: फ़र्क़ हो तो कोई entry छूटी है।" /></h2>
            {d.home.money.map((m) => <LineLink key={m.acc} href={led(m.acc)} label={S(m.name, hi)} value={money(m.paise)} tone={m.paise < 0 ? "danger" : undefined} />)}
          </section>
          <section className={listBox}>
            <h2 className="px-3 pt-3 text-sm font-bold">{T("To get and to pay", "लेना और देना")}</h2>
            <LineLink href={led("customers")} label={T("Customers owe you", "ग्राहकों से लेना")} sub={d.home.customers.adv ? T(`Advance from customers: ${money(d.home.customers.adv)}`, `ग्राहकों का advance: ${money(d.home.customers.adv)}`) : undefined} value={money(d.home.customers.owe)} tone="good" />
            <LineLink href={`${BOOKS}/dues${q}`} label={T("You owe suppliers", "सप्लायर को देना")} sub={d.home.suppliers.adv ? T(`Paid to them in advance: ${money(d.home.suppliers.adv)}`, `उन्हें पहले से दिया: ${money(d.home.suppliers.adv)}`) : undefined} value={money(d.home.suppliers.owe)} tone={d.home.suppliers.owe ? "danger" : undefined} />
            {(d.home.staff.owe > 0 || d.home.staff.adv > 0) && <LineLink href={led("salary_pay")} label={T("Salary to pay", "देने की salary")} sub={d.home.staff.adv ? T(`Advance with staff: ${money(d.home.staff.adv)}`, `Staff के पास advance: ${money(d.home.staff.adv)}`) : undefined} value={money(d.home.staff.owe)} />}
            {d.home.gst !== 0 && <LineLink href={`/poster/mobile/gst${q}`} label={d.home.gst > 0 ? T("GST to pay", "देने का GST") : T("GST credit left with you", "आपके पास बचा GST credit")} value={money(Math.abs(d.home.gst))} />}
          </section>
          {!fold.open && <button type="button" data-fold="ca-body" aria-expanded={false} onClick={() => fold.set(true)} className="flex min-h-12 w-full items-center gap-2 rounded-2xl border border-border bg-surface px-3 py-2 text-left text-sm"><span className="min-w-0 flex-1"><span className="block font-semibold">{T("For your CA", "CA के लिए")}</span><span className="block text-[12px] text-muted">{T("Profit of the year, journal, reports, TDS, year end and the settings of the books. Tap to open.", "साल का मुनाफ़ा, journal, reports, TDS, साल का अंत और बही-खाते की settings। खोलने के लिए दबाएँ।")}</span></span><ChevronDown className="h-4 w-4 shrink-0 text-muted" aria-hidden /></button>}
          {fold.open && <section className={listBox}>
            <h2 className="px-3 pt-3 text-sm font-bold">{T(`Year ${fyName(d.home.year)} so far`, `साल ${fyName(d.home.year)} अब तक`)}<FieldTip lang={lang} en="Profit by the books: sales without GST, minus the goods sold at cost, minus expenses. The stock is counted from your item list at cost." hi="हिसाब का मुनाफ़ा: GST के बिना बिक्री, घटा बिके माल की लागत, घटा ख़र्चे। Stock आपकी items list से लागत पर गिना है।" /></h2>
            <LineLink href={led("sales")} label={T("Sales without GST", "बिक्री, GST के बिना")} value={money(d.home.sales)} />
            <LineLink href={led("stock")} label={T("Goods in the shop, at cost", "दुकान का माल, लागत पर")} value={money(d.home.stock)} />
            <p className="flex min-h-12 items-center justify-between gap-3 px-3 py-2 text-sm"><span className="font-semibold">{T("Gross profit", "Gross profit (माल पर मुनाफ़ा)")}</span><b className="tabular-nums">{money(d.home.gross)}</b></p>
            <p className="flex min-h-12 items-center justify-between gap-3 px-3 py-2 text-sm"><span className="font-semibold">{T("Net profit after expenses", "ख़र्चे निकालकर मुनाफ़ा")}</span><b className={`tabular-nums ${d.home.net < 0 ? "text-danger" : "text-good"}`}>{money(d.home.net)}</b></p>
          </section>}
        </>
      )}
    </BooksShell>
  );
}
