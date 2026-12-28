"use client";
// The months of the books on the CA's page (docs/ca-books.md): how each one stands, the tick that it was checked, and the lock that closes it
// with all months before it. Opening again needs a reason, which stays in the history. What may be done is decided by api/mobile/books/ca.
import Link from "next/link";
import { useState } from "react";
import { Check, ChevronDown, LoaderCircle, Lock, LockOpen } from "lucide-react";
import { BOOKS, listBox, S, type BooksApi, type BooksBase, type Ui } from "@/components/mobile/books-parts";
import { stampOf } from "@/components/mobile/books-notes";
import { dayOf, lab, mainBtn, money, plainBtn, small } from "@/components/mobile/gst-parts";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import type { Warn } from "@/lib/books-accounts";
import { endOf, monthSay } from "@/lib/books-locks";
import type { MonthView } from "@/lib/books-months";
import { WARN_SAY } from "@/lib/books-words";

const count = (n: number, en: [one: string, many: string], h: string, ui: Ui) => (n ? ui.T(`${n} ${n === 1 ? en[0] : en[1]}`, `${n} ${h}`) : "");
const fixes = (m: MonthView) => Object.values(m.fix).reduce((a, n) => a + n, 0);
/** What is still open in these months, in one line; "" = nothing. */
export const stillOpen = (ms: MonthView[], ui: Ui) => [count(ms.reduce((a, m) => a + fixes(m), 0), ["entry to put right", "entries to put right"], "entry ठीक करनी हैं", ui), count(ms.reduce((a, m) => a + m.bank, 0), ["bank line to settle", "bank lines to settle"], "bank lines तय करनी हैं", ui), count(ms.reduce((a, m) => a + m.asks, 0), ["question open", "questions open"], "सवाल बाक़ी हैं", ui)].filter(Boolean).join(", ");
/** Asks before a lock, with all that is still open in the months it closes. */
export async function sureToLock(month: string, open: string, ui: Ui): Promise<boolean> {
  const { T, hi } = ui, name = S(monthSay(month), hi);
  return confirmSheet({ hi, title: T(`Lock the books up to ${name}?`, `${name} तक का हिसाब lock करें?`), body: `${T(`Nothing dated up to ${dayOf(endOf(month), false)} can be changed after this. A paper written later counts on the day it is written.`, `इसके बाद ${dayOf(endOf(month), true)} तक का कुछ नहीं बदलेगा। बाद में लिखा काग़ज़ उसी दिन में गिना जाएगा जिस दिन लिखा जाए।`)}${open ? ` ${T("Still open", "अभी बाक़ी है")}: ${open}.` : ""}`, ok: T("Yes, lock it", "हाँ, lock करें") });
}

function State({ m, ui }: { m: MonthView; ui: Ui }) {
  const { T } = ui, pill = "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[12px] font-bold";
  if (m.locked) return <span className={`${pill} bg-good/10 text-good`}><Lock className="h-3 w-3" aria-hidden />{T("Locked", "Lock है")}</span>;
  if (!m.over) return <span className={`${pill} bg-bg text-muted`}>{T("Still running", "अभी चल रहा है")}</span>;
  if (!m.checked) return <span className={`${pill} bg-bg text-muted`}>{T("Not checked", "जाँचा नहीं")}</span>;
  return m.checked.same ? <span className={`${pill} bg-brand-soft text-brand-ink`}><Check className="h-3 w-3" aria-hidden />{T("Checked", "जाँचा हुआ")}</span> : <span className={`${pill} bg-amber-100 text-amber-800`}>{T("Changed since", "बाद में बदला")}</span>;
}

export function Months({ d, months, ui, save }: { d: BooksBase; months: MonthView[]; ui: Ui; save: BooksApi["save"] }) {
  const { T, hi } = ui, [open, setOpen] = useState(""), [busy, setBusy] = useState(""), [note, setNote] = useState<{ ok: boolean; t: string } | null>(null), may = d.write || d.ca;
  const go = async (key: string, body: Record<string, unknown>, ok: string) => { if (busy) return false; setBusy(key); setNote(null); const err = await save("/ca", body); setBusy(""); setNote({ ok: !err, t: err ?? ok }); return !err; };
  const p: OneProps = { ui, may, saved: d.saved, busy, go, all: months };
  return (
    <div className="space-y-2">
      <p className="text-[13px] text-muted">{T("Tick a month when it is checked. Lock it when nothing in it may change any more, for example after the GST return is filed.", "महीना जाँच लें तो निशान लगाएँ। जब उसमें कुछ बदलना न हो, जैसे GST return भरने के बाद, तब lock करें।")}</p>
      {note && <p role="status" className={`text-sm font-semibold ${note.ok ? "text-good" : "text-danger"}`}>{note.t}</p>}
      <ul className={listBox}>{months.map((m) => { const on = open === m.month, left = stillOpen([m], ui); return (
        <li key={m.month}>
          <button type="button" aria-expanded={on} onClick={() => { setOpen(on ? "" : m.month); setNote(null); }} className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left">
            <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{S(monthSay(m.month), hi)}</span><span className={`block text-[12px] ${left ? "text-amber-800" : "text-muted"}`}>{left || count(m.n, ["entry", "entries"], "entry", ui) || T("No entry", "कोई entry नहीं")}</span></span>
            <State m={m} ui={ui} /><ChevronDown className={`h-4 w-4 shrink-0 text-muted transition-transform ${on ? "rotate-180" : ""}`} aria-hidden />
          </button>
          {on && <One m={m} p={p} />}
        </li>); })}</ul>
    </div>
  );
}

type OneProps = { ui: Ui; may: boolean; saved: boolean; busy: string; go: (key: string, body: Record<string, unknown>, ok: string) => Promise<boolean>; all: MonthView[] };
function One({ m, p }: { m: MonthView; p: OneProps }) {
  const { ui, may, busy, go } = p, { T, hi, amp, q } = ui, name = S(monthSay(m.month), hi), span = `&from=${m.month}-01&to=${endOf(m.month)}`, spin = (k: string) => busy === k && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />;
  const lock = async () => { if (await sureToLock(m.month, stillOpen(p.all.filter((x) => x.month <= m.month && !x.locked), ui), ui)) await go("lock", { action: "lock", month: m.month }, T(`Locked up to ${name}.`, `${name} तक lock हो गया।`)); };
  const link = (href: string, words: string) => <Link href={href} className="inline-flex min-h-10 items-center text-[13px] font-semibold text-brand-ink underline">{words}</Link>, gst = m.gst.gstr1 || m.gst.gstr3b || m.gst.unsure;
  return (
    <div className="space-y-2 border-t border-border bg-bg/50 px-3 py-3 text-[13px]">
      {m.checked && <p>{T(`Checked by ${m.checked.by}`, `${m.checked.by} ने जाँचा`)} · {stampOf(m.checked.at, hi)}{!m.checked.same && <b className="block text-amber-800">{T("Something in this month was changed after that. Look at it again.", "उसके बाद इस महीने में कुछ बदला है। दोबारा देख लें।")}</b>}</p>}
      {m.locked && <p>{T(`Locked by ${m.locked.by}`, `${m.locked.by} ने lock किया`)} · {stampOf(m.locked.at, hi)}</p>}
      {m.drift.length > 0 && <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-amber-900"><b>{T("Not the same any more as when it was locked", "Lock करते समय जो था, अब वैसा नहीं है")}:</b><ul className="mt-1 space-y-0.5">{m.drift.slice(0, 12).map((x) => <li key={`${x.k}${x.acc}`} className="flex flex-wrap justify-between gap-x-3"><span>{S(x.name, hi)}{x.k === "group" && T(" (in another group now)", " (अब दूसरे group में)")}</span><span className="tabular-nums">{money(x.was)} → {money(x.now)}</span></li>)}</ul></div>}
      {(Object.entries(m.fix) as [Warn, number][]).map(([k, n]) => <p key={k} className="text-amber-800">{S(WARN_SAY[k].list, hi)}: <b>{n}</b></p>)}
      {gst && <p>{[m.gst.gstr1 && "GSTR-1", m.gst.gstr3b && "GSTR-3B"].filter(Boolean).join(", ") || "GST"}: {m.gst.gstr1 || m.gst.gstr3b ? T("filed", "भरी जा चुकी") : T("sent, not confirmed yet", "भेजी गई, पक्की नहीं हुई")}{m.gst.gstr3b && !m.locked && <span className="block text-amber-800">{T("Lock this month too, so that the books stay as they were filed.", "यह महीना भी lock करें, ताकि हिसाब वही रहे जो भरा गया है।")}</span>}</p>}
      <div className="flex flex-wrap gap-x-4">{link(`${BOOKS}/ledger?view=day${span}${amp}`, T("Entries of this month", "इस महीने की entries"))}{m.bank > 0 && link(`${BOOKS}/bank${q}`, T("Bank lines", "Bank की lines"))}{m.asks > 0 && link(`${BOOKS}/ca${q}`, T("Questions", "सवाल"))}</div>
      {may && m.over && (m.locked ? <OpenAgain m={m} p={p} /> : (
        <div className="flex flex-wrap gap-2">
          {m.checked?.same ? <button type="button" disabled={!!busy} onClick={() => void go("check", { action: "check", month: m.month, on: false }, T("The tick is taken away.", "निशान हटा दिया।"))} className={plainBtn}>{spin("check")}{T("Take the tick away", "जाँच का निशान हटाएँ")}</button>
            : <button type="button" disabled={!!busy} onClick={() => void go("check", { action: "check", month: m.month }, T(`${name} is ticked as checked.`, `${name} पर जाँच का निशान लग गया।`))} className={plainBtn}>{spin("check") || <Check className="h-4 w-4" aria-hidden />}{T("I have checked it", "मैंने जाँच लिया")}</button>}
          {p.saved && <button type="button" disabled={!!busy} onClick={() => void lock()} className={plainBtn}>{spin("lock") || <Lock className="h-4 w-4" aria-hidden />}{T(`Lock up to ${name}`, `${name} तक lock करें`)}</button>}
        </div>))}
      {may && m.over && !m.locked && !p.saved && <p className="text-muted">{T("Before a month can be locked, save the first day of the books in Settings.", "महीना lock करने से पहले Settings में हिसाब का पहला दिन save करें।")}</p>}
    </div>
  );
}

/** A lock is opened only with a reason; every later month opens with it. */
function OpenAgain({ m, p }: { m: MonthView; p: OneProps }) {
  const { ui, busy, go, all } = p, { T, hi } = ui, [why, setWhy] = useState<string | null>(null), name = S(monthSay(m.month), hi), later = all.some((x) => x.month > m.month && x.locked);
  if (why === null) return <button type="button" onClick={() => setWhy("")} className={plainBtn}><LockOpen className="h-4 w-4" aria-hidden />{T("Open it again", "दोबारा खोलें")}</button>;
  return (
    <div className="space-y-2">
      <label className="block"><span className={lab}>{T("Why does it have to be opened again?", "दोबारा क्यों खोलना है?")}</span><input value={why} maxLength={300} onChange={(e) => setWhy(e.target.value)} className={`${small} mt-1 min-h-11 w-full`} /></label>
      <p className="text-muted">{later ? T("The months after it open too. Your reason stays in the history.", "इसके बाद के महीने भी खुल जाएँगे। वजह इतिहास में रहेगी।") : T("Your reason stays in the history.", "वजह इतिहास में रहेगी।")}</p>
      <div className="flex flex-wrap gap-2"><button type="button" disabled={!!busy || why.trim().length < 3} onClick={() => void go("open", { action: "unlock", month: m.month, reason: why }, T(`${name} is open again.`, `${name} दोबारा खुल गया।`))} className={mainBtn}>{busy === "open" && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />}{T("Open it", "खोलें")}</button><button type="button" onClick={() => setWhy(null)} className={`${plainBtn} min-h-11`}>{T("Leave it locked", "Lock रहने दें")}</button></div>
    </div>
  );
}
