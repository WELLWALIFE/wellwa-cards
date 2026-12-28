"use client";
// The bank and the books (docs/ca-books.md): a statement is read in, every line is settled with one tap, and the bank stands beside the
// books with each reason for a difference. One account and one list at a time (?acc=, ?tab=). The proposals are lib/books-bank.ts, reading
// and writing api/mobile/books/bank.
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { LoaderCircle, TriangleAlert } from "lucide-react";
import { AddStatement, Files } from "@/components/mobile/bank-file";
import { Amount, DoneLines, moneyWords, OpenLines } from "@/components/mobile/bank-lines";
import { BOOKS, BooksShell, listBox, useBooks, type BooksApi, type BooksBase, type Ui } from "@/components/mobile/books-parts";
import { card, chipOf, dayOf, mainBtn, money, plainBtn, small } from "@/components/mobile/gst-parts";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import type { Acc } from "@/lib/books-accounts";
import type { BankTop, DoneView, FileView, OpenList, ReconView, Show } from "@/lib/books-bank-view";

const TABS = ["open", "done", "check", "files"] as const, SHOWS = ["all", "sure", "ask"] as const;
type Tab = (typeof TABS)[number];
type D = BooksBase & { banks: BankTop[]; acc: string; tab: Tab; accounts: Acc[]; open?: OpenList; show?: Show; done?: { total: number; rows: DoneView[] }; check?: ReconView | null; day?: string; files?: FileView[] };
type Go = (c: { tab?: Tab; acc?: string; show?: Show; n?: number; day?: string }) => void;

function Bank() {
  const sp = useSearchParams(), router = useRouter(), tab = TABS.find((t) => t === sp.get("tab")) ?? "open", show = SHOWS.find((s) => s === sp.get("show")) ?? "all", acc = sp.get("acc") ?? "", n = Number(sp.get("n")) || 40, day = sp.get("day") ?? "";
  const words = (c: Parameters<Go>[0]) => new URLSearchParams(Object.entries({ acc: c.acc ?? "", tab: c.tab ?? tab, show: c.show ?? "", n: c.n ? String(c.n) : "", day: c.day ?? "" }).filter(([k, v]) => v && !(k === "show" && v === "all")));
  const x = useBooks<D>("/bank", words({ acc, tab, show: tab === "open" ? show : undefined, n: n === 40 ? undefined : n, day: tab === "check" ? day : undefined }).toString()), { ui, ws, load, send, save } = x, { T, amp } = ui;
  // While another list is on its way the page stays as it is; only the list itself waits.
  const d = x.d ?? x.last, at = d?.banks.find((k) => k.id === (acc || d.acc)) ?? d?.banks.find((k) => k.id === d.acc), here = x.d ?? (x.last?.tab === tab && x.last.acc === at?.id ? x.last : null);
  const go: Go = (c) => router.replace(`${BOOKS}/bank?${words({ acc: at?.id ?? acc, ...c })}${amp}`, { scroll: false });
  const names: [Tab, string][] = [["open", T(`To settle${at?.open ? ` ${at.open}` : ""}`, `तय करनी है${at?.open ? ` ${at.open}` : ""}`)], ["done", T("Done", "हो गई")], ["check", T("Compare", "मिलान")], ["files", T("Files", "Files")]];
  const more = () => go({ tab, show, n: n + 60 }), p = d && { ui, accounts: d.accounts, entity: d.entity, acc: at?.id ?? "", write: d.write, send, load };
  return (
    <BooksShell at="bank" title={{ en: "Bank", hi: "Bank" }} help="booksBank" x={{ ...x, d }}>
      {d && !at && <NoBank ui={ui} write={d.write} />}
      {d && at && p && (
        <>
          {d.banks.length > 1 && <div className="flex flex-wrap gap-2">{d.banks.map((k) => <button key={k.id} type="button" aria-pressed={k.id === at.id} onClick={() => go({ acc: k.id, tab })} className={chipOf(k.id === at.id)}>{k.name}{k.open ? ` · ${k.open}` : ""}</button>)}</div>}
          {at.lines > 0 && <Top at={at} one={d.banks.length === 1} ui={ui} />}
          {d.write && <AddStatement key={at.id} ui={ui} as={ws.as ?? ""} acc={at.id} first={!at.lines} added={async () => { if (tab === "open") await load(); else go({ tab: "open" }); }} />}
          {(at.lines > 0 || tab === "files") && <div role="tablist" className="flex flex-wrap gap-2">{names.map(([k, v]) => <button key={k} role="tab" type="button" aria-selected={tab === k} onClick={() => go({ tab: k })} className={chipOf(tab === k)}>{v}</button>)}</div>}
          {!here ? <LoaderCircle className="mx-auto h-6 w-6 animate-spin text-muted" /> : (
            <>
              {tab === "open" && at.lines > 0 && here.open && <OpenLines key={at.id} list={here.open} p={p} show={show} setShow={(s) => go({ tab, show: s })} more={more} />}
              {tab === "done" && here.done && <DoneLines done={here.done} p={p} more={more} />}
              {tab === "check" && (here.check ? <Agree r={here.check} at={at} ui={ui} write={d.write} go={go} save={save} /> : at.lines > 0 && <p className="text-sm text-muted">{T("There is no line up to this day.", "इस दिन तक कोई line नहीं है।")}</p>)}
              {tab === "files" && here.files && <Files ui={ui} files={here.files} write={d.write} save={save} />}
            </>
          )}
          {!d.write && !at.lines && <p className="rounded-2xl border border-dashed border-border p-4 text-center text-sm text-muted">{T("No statement is read in yet.", "अभी कोई statement नहीं जोड़ी।")}</p>}
        </>
      )}
    </BooksShell>
  );
}
export default function BankPage() { return <Suspense><Bank /></Suspense>; }

function NoBank({ ui, write }: { ui: Ui; write: boolean }) {
  const { T, amp } = ui;
  return (
    <div className="space-y-3 rounded-2xl border border-dashed border-border p-4 text-center">
      <p className="text-sm">{T("First write down your bank account: its name and what was in it on the first day.", "पहले अपना bank खाता लिखें: उसका नाम, और पहले दिन उसमें कितना था।")}</p>
      {write && <Link href={`${BOOKS}/setup?tab=bank${amp}`} className={mainBtn}>{T("Add a bank account", "Bank खाता जोड़ें")}</Link>}
    </div>
  );
}

/** What the bank has and what the books have, on the last day that was read in. */
function Top({ at, one, ui }: { at: BankTop; one: boolean; ui: Ui }) {
  const { T } = ui, gap = at.bank === null ? null : at.bank - at.books;
  return (
    <section className={card}>
      {one && <p className="text-sm font-bold">{at.name}</p>}
      <dl className="grid grid-cols-2 gap-3">
        <div><dt className="text-[12px] text-muted">{T(`At the bank on ${dayOf(at.day, false)}`, `${dayOf(at.day, true)} को bank में`)}</dt><dd className="break-words text-lg font-bold tabular-nums">{at.bank === null ? "–" : money(at.bank)}</dd></div>
        <div><dt className="text-[12px] text-muted">{T("In your books that day", "उस दिन आपके हिसाब में")}</dt><dd className="break-words text-lg font-bold tabular-nums">{money(at.books)}</dd></div>
      </dl>
      <p className={`text-[13px] ${gap === 0 ? "font-semibold text-good" : "text-muted"}`}>{gap === null ? T("The statement has no balance in it.", "Statement में balance नहीं है।") : gap === 0 ? T("Both agree.", "दोनों बराबर हैं।") : at.open ? T(`${money(Math.abs(gap))} apart. Settle the open lines, then they come together.`, `${money(Math.abs(gap))} का फ़र्क़। बाक़ी lines तय करते जाएँ, फ़र्क़ घटता जाएगा।`) : T(`${money(Math.abs(gap))} apart. "Compare" shows why.`, `${money(Math.abs(gap))} का फ़र्क़। "मिलान" में वजह दिखती है।`)}</p>
    </section>
  );
}

/* ---------------- the bank against the books on a day ---------------- */

function Agree({ r, at, ui, write, go, save }: { r: ReconView; at: BankTop; ui: Ui; write: boolean; go: Go; save: BooksApi["save"] }) {
  const { T, hi, amp } = ui, holes = r.holes.reduce((a, h) => a + h.paise, 0), should = r.books - r.waitingSum.in - r.waitingSum.out + r.missing.paise + r.left.paise + r.early + holes;
  const rows: { say: string; sub?: string; p: number; tab?: Tab }[] = [
    { say: T("Money in that the bank does not show yet", "आया हुआ पैसा जो bank में अभी नहीं दिखा"), p: -r.waitingSum.in }, { say: T("Money out that the bank has not paid yet", "दिया हुआ पैसा जो bank से अभी नहीं गया"), p: -r.waitingSum.out },
    { say: T(`${r.missing.n} lines still to settle`, `${r.missing.n} lines अभी तय करनी हैं`), p: r.missing.paise, tab: "open" }, { say: T(`${r.left.n} lines left out of the books`, `${r.left.n} lines हिसाब से बाहर रखी हैं`), p: r.left.paise, tab: "done" },
    { say: T("Written in the books on a later day", "हिसाब में बाद की तारीख़ में लिखा"), p: r.early }, { say: T("Lines that the statements leave out", "Statement में छूटी हुई lines"), p: holes }, { say: T("Different already on the first day", "पहले दिन से ही फ़र्क़"), p: r.start },
  ];
  return (
    <div className="space-y-3">
      <label className="inline-flex flex-wrap items-center gap-2 text-sm font-semibold">{T("On the evening of", "इस दिन की शाम को")}<input type="date" value={r.day} min={r.first} max={at.day} onChange={(e) => { if (e.target.value) go({ tab: "check", day: e.target.value }); }} className={`${small} min-h-11`} /></label>
      <section className={`${card} text-sm`}>
        <Line say={T("In your books", "आपके हिसाब में")} p={r.books} strong />
        {rows.filter((x) => x.p !== 0 || (x.tab === "open" && r.missing.n > 0)).map((x) => <Line key={x.say} say={x.say} p={x.p} sign tap={x.tab ? () => go({ tab: x.tab }) : undefined} />)}
        <div className="border-t border-border pt-2"><Line say={r.bank === null ? T("So the bank should have", "तो bank में इतना होना चाहिए") : T("At the bank, by its statement", "Bank में, statement के मुताबिक़")} p={r.bank ?? should} strong /></div>
        {r.bank !== null && r.start === 0 && !holes && <p className="text-[13px] font-semibold text-good">{r.books === r.bank ? T("The bank and the books agree.", "Bank और हिसाब बराबर हैं।") : T("Every rupee of the difference is explained.", "फ़र्क़ के हर रुपये की वजह मिल गई।")}</p>}
      </section>
      {r.holes.map((h, i) => <Warn key={i}>{T(`Lines worth ${money(Math.abs(h.paise))} are missing between ${dayOf(h.after, false)} and ${dayOf(h.before, false)}. Add the statement of these days.`, `${dayOf(h.after, true)} और ${dayOf(h.before, true)} के बीच ${money(Math.abs(h.paise))} की lines नहीं हैं। इन दिनों की statement जोड़ें।`)}</Warn>)}
      {r.start !== 0 && <Start r={r} at={at} ui={ui} write={write} save={save} />}
      {r.waiting.length > 0 && (
        <section className={listBox}>
          <div className="px-3 pb-2 pt-3"><h2 className="text-sm font-bold">{T("In your books, not at the bank yet", "हिसाब में है, bank में अभी नहीं")}</h2><p className="text-[12px] text-muted">{T("A cheque takes some days. If an old one stands here, open it: it may have been paid in cash or from another account.", "Cheque को कुछ दिन लगते हैं। पुरानी entry यहाँ हो तो खोलकर देखें: शायद नक़द में या किसी और खाते से दिया गया था।")}</p></div>
          <ul className="divide-y divide-border">{r.waiting.map((m) => <li key={m.id}><Link href={`${BOOKS}/entry?id=${encodeURIComponent(m.id)}${amp}`} className="flex min-h-11 items-center justify-between gap-3 px-3 py-2 text-[13px]"><span className="min-w-0 break-words">{moneyWords(m, hi)}</span><Amount p={m.p} /></Link></li>)}{r.waitingSum.n > r.waiting.length && <li className="px-3 py-2 text-[13px] text-muted">{T(`and ${r.waitingSum.n - r.waiting.length} more`, `और ${r.waitingSum.n - r.waiting.length}`)}</li>}</ul>
        </section>
      )}
    </div>
  );
}
function Line({ say, p, strong, sign, tap }: { say: string; p: number; strong?: boolean; sign?: boolean; tap?: () => void }) {
  const amount = <span className={`shrink-0 tabular-nums ${strong ? "font-bold" : ""}`}>{sign ? `${p < 0 ? "−" : "+"} ${money(Math.abs(p))}` : money(p)}</span>;
  return tap ? <button type="button" onClick={tap} className="flex min-h-9 w-full items-center justify-between gap-3 text-left"><span className="underline decoration-dotted">{say}</span>{amount}</button> : <p className="flex min-h-7 items-center justify-between gap-3"><span className={strong ? "font-bold" : ""}>{say}</span>{amount}</p>;
}
const Warn = ({ children }: { children: React.ReactNode }) => <div className="flex gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] text-amber-900"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /><div className="min-w-0 space-y-2">{children}</div></div>;

/** The first balance of the statement and the opening balance of the account are not the same. */
function Start({ r, at, ui, write, save }: { r: ReconView; at: BankTop; ui: Ui; write: boolean; save: BooksApi["save"] }) {
  const { T, hi, amp } = ui, [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const set = async () => {
    if (busy || !(await confirmSheet({ hi, title: T("Correct the opening balance?", "शुरुआती balance ठीक करें?"), body: T(`${at.name} then begins with ${money(Math.abs(r.start))} ${r.start > 0 ? "more" : "less"}, as the bank's statement says.`, `फिर ${at.name} bank की statement के मुताबिक़ ${money(Math.abs(r.start))} ${r.start > 0 ? "ज़्यादा" : "कम"} से शुरू होगा।`), ok: T("Yes, correct it", "हाँ, ठीक करें") }))) return;
    setBusy(true); setErr((await save("/bank", { action: "opening", acc: at.id })) ?? ""); setBusy(false);
  };
  return (
    <Warn>
      <p>{T(`When the statement begins, the bank has ${money(Math.abs(r.start))} ${r.start > 0 ? "more" : "less"} than your books.`, `Statement जहाँ से शुरू होती है, वहाँ bank में आपके हिसाब से ${money(Math.abs(r.start))} ${r.start > 0 ? "ज़्यादा" : "कम"} है।`)} {r.canSet ? T("The opening balance of this account is not the bank's.", "इस खाते का शुरुआती balance bank वाला नहीं है।") : T("Something before the first line is missing or too much. Add the older statement, or correct the opening balance in Settings.", "पहली line से पहले का कुछ छूटा है या ज़्यादा लिखा है। पुरानी statement जोड़ें, या Settings में शुरुआती balance ठीक करें।")}</p>
      {write && (r.canSet ? <button type="button" disabled={busy} onClick={() => void set()} className={plainBtn}>{busy && <LoaderCircle className="h-4 w-4 animate-spin" />}{T("Take the bank's balance", "Bank वाला balance लगाएँ")}</button> : <Link href={`${BOOKS}/setup?tab=bank${amp}`} className={plainBtn}>{T("Open Settings", "Settings खोलें")}</Link>)}
      {err && <p role="alert" className="font-semibold text-danger">{err}</p>}
    </Warn>
  );
}
