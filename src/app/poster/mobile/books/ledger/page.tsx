"use client";
// One account of the books with its running balance, or the day book (docs/ca-books.md). ?acc= the account, &party= the person inside it,
// ?view=day every entry of the period, ?fix=mode those whose way of payment is not written. Without any of them: all accounts, to choose.
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { ChevronRight } from "lucide-react";
import { BOOKS, BooksShell, drCr, EntryRow, LineLink, listBox, nameIn, PeriodBar, S, thisYear, useBooks, type BooksBase, type Span, type Ui } from "@/components/mobile/books-parts";
import { FileButtons } from "@/components/mobile/books-files";
import { dayOf, mainBtn, money, small, tile } from "@/components/mobile/gst-parts";
import { GROUPS, isPl, type GroupKey } from "@/lib/books-accounts";
import { isDay } from "@/lib/books-assets";
import type { DayView, LedgerView, TrialView } from "@/lib/books-view";
import { WARN_SAY } from "@/lib/books-words";

type D = BooksBase & { ledger?: LedgerView; day?: DayView; trial?: TrialView };
function Ledger() {
  const sp = useSearchParams(), acc = sp.get("acc") ?? "", party = sp.get("party"), fix = sp.get("fix") ?? "", view = acc ? "ledger" : fix ? "fix" : sp.get("view") === "day" ? "day" : "trial";
  const [span, setSpan] = useState<Span | null>(() => { const f = sp.get("from"), t = sp.get("to"); return isDay(f) && isDay(t) && f <= t ? { from: f, to: t } : null; }), [find, setFind] = useState("");
  // The day book opens on one month: a year of it is long. Everything else on the year.
  const [today] = useState(() => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10)), start = span ?? (view === "day" ? { from: `${today.slice(0, 8)}01`, to: today } : null);
  const x = useBooks<D>("", [`view=${view}`, acc && `acc=${encodeURIComponent(acc)}`, party !== null && `party=${encodeURIComponent(party)}`, fix && `k=${encodeURIComponent(fix)}`, start && `from=${start.from}&to=${start.to}`].filter(Boolean).join("&"));
  const { d, last, ui } = x, { T, hi, amp } = ui, l = d?.ledger, name = l && (l.who ? S(l.who, hi) : S(l.name, hi)), base = d ?? last, now: Span | null = start ?? (base ? thisYear(base.today, base.begin) : null);
  const keep = now ? `&from=${now.from}&to=${now.to}` : "", f = find.trim().toLowerCase(), shown = (s: string) => !f || s.toLowerCase().includes(f);
  const title = view === "ledger" ? { en: name ?? "Account", hi: name ?? "खाता" } : view === "day" ? { en: "Day book", hi: "Day book" } : view === "fix" ? { en: "To put right", hi: "ठीक करना है" } : { en: "All accounts", hi: "सारे खाते" };
  return (
    <BooksShell at={view === "day" || view === "trial" ? "reports" : "home"} title={title} help="booksLedger" x={x}>
      {d && now && (
        <>
          <PeriodBar today={d.today} begin={d.begin} span={now} set={setSpan} ui={ui} />
          {view !== "fix" && <FileButtons ui={ui} query={`what=${view}${acc ? `&acc=${encodeURIComponent(acc)}` : ""}${party !== null ? `&party=${encodeURIComponent(party)}` : ""}${keep}`} />}
          {l && (
            <>
              {l.who && <Link href={`${BOOKS}/ledger?acc=${encodeURIComponent(l.acc)}${keep}${amp}`} className="inline-flex min-h-10 items-center text-sm font-semibold text-brand-ink underline">{T("All of", "सारे")}: {S(l.name, hi)}</Link>}
              <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {([[T("On the first day", "पहले दिन"), drCr(l.open)], [T("Debit", "Debit"), money(l.dr)], [T("Credit", "Credit"), money(l.cr)], [T("On the last day", "आख़िरी दिन"), drCr(l.close)]] as const).map(([k, v]) => <div key={k} className={tile}><dt className="text-[12px] text-muted">{k}</dt><dd className="break-words text-sm font-bold tabular-nums">{v}</dd></div>)}
              </dl>
              {l.acc === "customers" && !d.ca && <Link href={`/poster/mobile/ledger${ui.q}`} className="inline-flex min-h-10 items-center text-sm font-semibold text-brand-ink underline">{T("To remind them and take the money: Udhaar", "याद दिलाने और पैसे लेने के लिए: उधार")} →</Link>}
              {l.acc === "suspense" && l.close !== 0 && d.write && <Link href={`${BOOKS}/entry?new=journal&what=suspense&paise=${l.close}${amp}`} className={mainBtn}>{T("Say where this money belongs", "बताएँ कि यह पैसा कहाँ का है")}</Link>}
              {l.people && (l.people.length === 0 ? <Nothing ui={ui} /> : (
                <>
                  {l.people.length > 8 && <input type="search" value={find} onChange={(e) => setFind(e.target.value)} aria-label={T("Search a name", "नाम खोजें")} placeholder={T("Search a name", "नाम खोजें")} className={`${small} min-h-11 w-full`} />}
                  <div className={listBox}>{l.people.filter((p) => shown(`${p.name.en} ${p.phone}`)).map((p) => <LineLink key={p.party} href={`${BOOKS}/ledger?acc=${encodeURIComponent(l.acc)}&party=${encodeURIComponent(p.party)}${keep}${amp}`} label={S(p.name, hi)} sub={p.phone} value={drCr(p.close)} />)}</div>
                </>))}
              {!l.people && (l.rows.length === 0 ? <Nothing ui={ui} /> : <div className={listBox}>{[...l.rows].reverse().map((r, i) => <EntryRow key={`${r.id}${i}`} r={r} accs={l.accs} ui={ui} side={r.with.map((a) => S(nameIn(l.accs)(a), hi)).join(", ")} amount={<><span className={r.p > 0 ? "" : "text-muted"}>{drCr(r.p)}</span><span className="block text-[12px] font-normal text-muted">{T("left", "बाक़ी")} {drCr(r.bal ?? 0)}</span></>} />)}</div>)}
              {l.more > 0 && <More n={l.more} ui={ui} />}
            </>
          )}
          {d.day && (
            <>
              {fix && fix in WARN_SAY && <p className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">{S(WARN_SAY[fix as "mode"], hi)}</p>}
              {d.day.rows.length === 0 ? <Nothing ui={ui} /> : <div className={listBox}>{[...d.day.rows].reverse().map((r) => <EntryRow key={r.id} r={r} accs={d.day!.accs} ui={ui} side={r.lines.slice(0, 4).map((ln) => `${S(nameIn(d.day!.accs)(ln.acc), hi)} ${drCr(ln.p)}`).join(" · ")} />)}</div>}
              {d.day.more > 0 && <More n={d.day.more} ui={ui} />}
            </>
          )}
          {d.trial && <Trial t={d.trial} ui={ui} keep={keep} />}
        </>
      )}
    </BooksShell>
  );
}
const Nothing = ({ ui }: { ui: Ui }) => <p className="rounded-2xl border border-dashed border-border p-4 text-center text-sm text-muted">{ui.T("Nothing in these days.", "इन दिनों में कुछ नहीं है।")}</p>;
const More = ({ n, ui }: { n: number; ui: Ui }) => <p className="text-center text-[13px] text-muted">{ui.T(`${n.toLocaleString("en-IN")} older entries are not shown here. Choose fewer days.`, `${n.toLocaleString("en-IN")} पुरानी entries यहाँ नहीं दिखीं। कम दिन चुनें।`)}</p>;

/** Every account that has something in it, by group: what the CA calls the trial balance. */
function Trial({ t, ui, keep }: { t: TrialView; ui: Ui; keep: string }) {
  const { T, hi, amp } = ui, groups = (Object.keys(GROUPS) as GroupKey[]).map((g) => ({ g, rows: t.rows.filter((r) => r.g === g) })).filter((x) => x.rows.length), dr = t.rows.reduce((a, r) => (r.close > 0 ? a + r.close : a), 0);
  if (!groups.length) return <Nothing ui={ui} />;
  return (
    <>
      <p className="text-[13px] text-muted">{T(`On ${dayOf(t.to, false)}: debit ${money(dr)} = credit ${money(dr)}.`, `${dayOf(t.to, true)} को: debit ${money(dr)} = credit ${money(dr)}.`)}</p>
      {groups.map(({ g, rows }) => (
        <section key={g} className={listBox}>
          <h2 className="px-3 pt-3 text-[13px] font-bold text-muted">{hi ? GROUPS[g].hi : GROUPS[g].en}</h2>
          {rows.map((r) => <Link key={r.acc} href={`${BOOKS}/ledger?acc=${encodeURIComponent(r.acc)}${keep}${amp}`} className="flex min-h-12 items-center gap-3 px-3 py-2 text-sm"><span className="min-w-0 flex-1 font-semibold">{S(r.name, hi)}{!isPl(g) && r.open !== 0 && <span className="block text-[12px] font-normal text-muted">{T("on the first day", "पहले दिन")} {drCr(r.open)}</span>}</span><b className="shrink-0 tabular-nums">{drCr(r.close)}</b><ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden /></Link>)}
        </section>))}
    </>
  );
}
export default function LedgerPage() { return <Suspense><LedgerKey /></Suspense>; }
/** Another account starts with its own period and search. */
function LedgerKey() { const sp = useSearchParams(); return <Ledger key={sp.toString()} />; }
