"use client";
// Questions between the owner and the CA (docs/ca-books.md): one question with its answers, and the box that asks a new one. The same parts
// stand on the CA's page and under an entry of the books. Saving is api/mobile/books/ca.
import Link from "next/link";
import { useState } from "react";
import { Check, ChevronRight, LoaderCircle, MessageCircleQuestion } from "lucide-react";
import { BOOKS, S, type BooksApi, type Ui } from "@/components/mobile/books-parts";
import { dayOf, lab, mainBtn, money, plainBtn, small, tile } from "@/components/mobile/gst-parts";
import { turnOf, type Note, type NoteView } from "@/lib/books-ca";

const IST = 330 * 60_000;
/** "28 Dec 2026, 11:30", as the clock in India said. */
export const stampOf = (iso: string, hi: boolean) => { const t = new Date(Date.parse(iso) + IST).toISOString(); return `${dayOf(t.slice(0, 10), hi)}, ${t.slice(11, 16)}`; };
const waits = (n: Note, ca: boolean, ui: Ui) => (n.turn === "done" ? ui.T("Settled", "हल हो गया") : n.turn === turnOf(ca) ? (!n.replies.length ? (ca ? ui.T("The owner asks", "मालिक ने पूछा है") : ui.T("Your CA asks", "CA ने पूछा है")) : ca ? ui.T("The owner answered: look at it", "मालिक का जवाब आया: देख लें") : ui.T("Your CA wrote: your answer is wanted", "CA ने लिखा है: आपका जवाब चाहिए")) : ca ? ui.T("Waits for the owner", "मालिक के जवाब का इंतज़ार") : ui.T("Waits for your CA", "CA के जवाब का इंतज़ार"));

/** One question. `inEntry`: it stands under its entry, so the entry is not named again. `alone`: there is no CA login, so the owner may close every question. */
export function NoteCard({ n, ui, ca, may, save, inEntry, alone }: { n: Note | NoteView; ui: Ui; ca: boolean; /** may write at all */ may: boolean; save: BooksApi["save"]; inEntry?: boolean; alone?: boolean }) {
  const { T, hi, amp } = ui, [text, setText] = useState(""), [busy, setBusy] = useState(""), [err, setErr] = useState(""), mine = n.turn === turnOf(ca), now = "now" in n ? n.now : null, done = n.turn === "done";
  const go = async (key: string, body: Record<string, unknown>) => { if (busy) return; setBusy(key); setErr(""); const e = await save("/ca", { id: n.id, ...body }); setBusy(""); if (e) setErr(e); else setText(""); };
  const who = (by: string, isCa: boolean) => (isCa === ca ? T("You", "आप") : isCa ? T(`CA ${by}`, `CA ${by}`) : by || T("Owner", "मालिक")), spin = <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />;
  const line = (key: string, by: string, isCa: boolean, at: string, words: string) => <li key={key} className={`rounded-xl px-3 py-2 ${isCa ? "bg-brand-soft/60" : "bg-bg"}`}><p className="text-[12px] text-muted"><b className="text-ink">{who(by, isCa)}</b> · {stampOf(at, hi)}</p><p className="whitespace-pre-line break-words text-sm">{words}</p></li>;
  return (
    <li className={`${tile} space-y-2 ${mine && may ? "border-amber-300" : ""}`}>
      <p className={`text-[12px] font-bold ${done ? "text-good" : mine ? "text-amber-800" : "text-muted"}`}>{waits(n, ca, ui)}</p>
      {!inEntry && (n.entry ? (now ? (
        <Link href={`${BOOKS}/entry?id=${encodeURIComponent(n.entry)}${amp}`} className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-border px-3 py-1.5"><span className="min-w-0"><span className="block break-words text-sm font-semibold">{S(now.title, hi)}</span><span className="block text-[12px] text-muted">{[dayOf(now.day, hi), now.who].filter(Boolean).join(" · ")}</span></span><span className="flex shrink-0 items-center gap-1 text-sm font-bold tabular-nums">{money(now.p)}<ChevronRight className="h-4 w-4 text-muted" aria-hidden /></span></Link>
      ) : <p className="rounded-xl border border-border px-3 py-1.5 text-[13px] text-muted">{n.title}{n.day ? ` · ${dayOf(n.day, hi)}` : ""}. {T("This entry is not in the books any more.", "यह entry अब हिसाब में नहीं है।")}</p>) : <p className="text-[13px] font-semibold">{T("About the books as a whole", "पूरे हिसाब के बारे में")}</p>)}
      <ul className="space-y-1.5">{line("q", n.by, n.ca, n.at, n.text)}{n.replies.map((r, i) => line(String(i), r.by, r.ca, r.at, r.text))}</ul>
      {may && !done && (
        <div className="space-y-2">
          <label className="block"><span className={lab}>{T("Your answer", "आपका जवाब")}</span><textarea rows={2} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} className={`${small} mt-1 w-full`} /></label>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!!busy || !text.trim()} onClick={() => void go("answer", { action: "answer", text })} className={mainBtn}>{busy === "answer" && spin}{T("Send the answer", "जवाब भेजें")}</button>
            {(ca || !n.ca || alone) && <button type="button" disabled={!!busy} onClick={() => void go("done", { action: "settled" })} className={`${plainBtn} min-h-11`}>{busy === "done" ? spin : <Check className="h-4 w-4" aria-hidden />}{T("It is settled", "हल हो गया")}</button>}
          </div>
        </div>)}
      {may && done && <button type="button" disabled={!!busy} onClick={() => void go("again", { action: "settled", on: false })} className={plainBtn}>{busy === "again" && spin}{T("Ask again", "फिर से पूछें")}</button>}
      {err && <p role="alert" className="text-[13px] font-semibold text-danger">{err}</p>}
    </li>
  );
}

/** A new question: closed behind a button until it is wanted. */
export function AskBox({ ui, ca, entry, save, said }: { ui: Ui; ca: boolean; /** the entry it is about, "" = the books as a whole */ entry: string; save: BooksApi["save"]; /** called when it is written */ said?: () => void }) {
  const { T } = ui, [text, setText] = useState<string | null>(null), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const send = async () => { if (busy || !text?.trim()) return; setBusy(true); setErr(""); const e = await save("/ca", { action: "ask", entry, text }); setBusy(false); if (e) { setErr(e); return; } setText(null); said?.(); };
  if (text === null) return <button type="button" onClick={() => setText("")} className={plainBtn}><MessageCircleQuestion className="h-4 w-4" aria-hidden />{ca ? T("Ask the owner", "मालिक से पूछें") : T("Ask your CA", "CA से पूछें")}</button>;
  return (
    <div className={`${tile} w-full space-y-2`}>
      <label className="block"><span className={lab}>{ca ? T("Your question to the owner", "मालिक से आपका सवाल") : T("Your question to your CA", "CA से आपका सवाल")}</span><textarea autoFocus rows={3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} className={`${small} mt-1 w-full`} /></label>
      <div className="flex flex-wrap gap-2"><button type="button" disabled={busy || !text.trim()} onClick={() => void send()} className={mainBtn}>{busy && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />}{T("Ask", "पूछें")}</button><button type="button" onClick={() => setText(null)} className={`${plainBtn} min-h-11`}>{T("Leave it", "रहने दें")}</button></div>
      {err && <p role="alert" className="text-[13px] font-semibold text-danger">{err}</p>}
    </div>
  );
}
