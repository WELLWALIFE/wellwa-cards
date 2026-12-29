"use client";
// The CA beside the owner (docs/ca-books.md): questions with their answers, every month with its tick and its lock, the file of a year, and
// what was changed by whom. One list at a time (?tab=). The owner and the CA open the same page; each line says who it was. The work is done
// by api/mobile/books/ca and …/pack.
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { FileArchive, LoaderCircle, Lock, UserRoundPlus } from "lucide-react";
import { useFile } from "@/components/mobile/books-files";
import { Months, sureToLock } from "@/components/mobile/books-months";
import { AskBox, NoteCard, stampOf } from "@/components/mobile/books-notes";
import { BOOKS, BooksShell, listBox, S, useBooks, type BooksApi, type BooksBase, type Ui } from "@/components/mobile/books-parts";
import { card, chipOf, mainBtn, plainBtn } from "@/components/mobile/gst-parts";
import { fyName } from "@/lib/books-assets";
import { traceSay, turnOf, type NoteView, type TraceRow } from "@/lib/books-ca";
import type { MonthView } from "@/lib/books-months";
import { checksFor, openChecks, type Answers, type Check } from "@/lib/books-checklist";

const TABS = ["ask", "months", "year", "checklist", "history"] as const;
type Tab = (typeof TABS)[number];
type Year = { years: number[]; y: number; over: boolean; months: number; locked: number; photos: number; size: number; docs: number };
type Checklist = { years: number[]; y: number; gst: boolean; on: boolean; answers: Answers; open: number; of: number };
type D = BooksBase & { tab: Tab; checklist?: Checklist; /** questions that wait for the one who looks */ asks: number; /** only for the owner */ cas?: { id: string; name: string }[]; notes?: NoteView[]; months?: MonthView[]; year?: Year; history?: TraceRow[] };

function Ca() {
  const sp = useSearchParams(), router = useRouter(), tab = TABS.find((t) => t === sp.get("tab")) ?? "ask", y = sp.get("y") ?? "";
  const x = useBooks<D>("/ca", `tab=${tab}${(tab === "year" || tab === "checklist") && y ? `&y=${encodeURIComponent(y)}` : ""}`), { ui, save } = x, { T, amp } = ui, d = x.d ?? x.last, here = x.d;
  const go = (t: Tab, more = "") => router.replace(`${BOOKS}/ca?tab=${t}${more}${amp}`, { scroll: false });
  const names: [Tab, string][] = [["ask", `${T("Questions", "सवाल")}${d?.asks ? ` ${d.asks}` : ""}`], ["months", T("Months", "महीने")], ["year", T("File of the year", "साल की file")], ["checklist", T("Year-end checklist", "साल के आख़िर की checklist")], ["history", T("What was changed", "क्या बदला")]];
  return (
    <BooksShell at="ca" title={{ en: "You and your CA", hi: "आप और आपके CA" }} help="booksCa" x={{ ...x, d }}>
      {d && (
        <>
          {d.cas && <Login cas={d.cas} ui={ui} />}
          <div role="tablist" className="flex flex-wrap gap-2">{names.map(([k, v]) => <button key={k} role="tab" type="button" aria-selected={tab === k} onClick={() => go(k)} className={chipOf(tab === k)}>{v}</button>)}</div>
          {!here ? <LoaderCircle className="mx-auto h-6 w-6 animate-spin text-muted" /> : (
            <>
              {here.notes && <Questions d={here} notes={here.notes} ui={ui} save={save} />}
              {here.months && <Months d={here} months={here.months} ui={ui} save={save} />}
              {here.year && <YearFile key={here.year.y} d={here} x={here.year} ui={ui} save={save} pick={(v) => go("year", `&y=${v}`)} toMonths={() => go("months")} />}
              {here.checklist && <ChecklistBox key={here.checklist.y} c={here.checklist} ui={ui} save={save} pick={(v) => go("checklist", `&y=${v}`)} />}
              {here.history && <History rows={here.history} ui={ui} />}
            </>)}
        </>
      )}
    </BooksShell>
  );
}
export default function CaPage() { return <Suspense><Ca /></Suspense>; }

/** Who looks at the books for the owner; without anybody, how to give the login. */
function Login({ cas, ui }: { cas: { id: string; name: string }[]; ui: Ui }) {
  const { T } = ui;
  if (cas.length) return <p className="text-[13px] text-muted">{T("Your CA's login", "आपके CA का login")}: <b className="text-ink">{cas.map((c) => c.name).join(", ")}</b> · <Link href="/poster/staff" className="font-semibold text-brand-ink underline">{T("Change it in Staff", "Staff में बदलें")}</Link></p>;
  return (
    <section className={card}>
      <h2 className="text-sm font-bold">{T("Give your CA a login", "अपने CA को login दें")}</h2>
      <p className="text-[13px] text-muted">{T("With it your CA sees these books and nothing else of your business: not your posters, not your customers' chats. The CA asks questions here, writes correcting entries, ticks months and takes the file of the year.", "इससे CA को सिर्फ़ यह हिसाब दिखेगा, आपके कारोबार का और कुछ नहीं: न posters, न ग्राहकों की chat। CA यहीं सवाल पूछेंगे, सुधार की entry लिखेंगे, महीने जाँचेंगे और साल की file लेंगे।")}</p>
      <Link href="/poster/staff?add=ca" className={mainBtn}><UserRoundPlus className="h-4 w-4" aria-hidden />{T("Add your CA", "CA को जोड़ें")}</Link>
    </section>
  );
}

/* ---------------- questions ---------------- */

function Questions({ d, notes, ui, save }: { d: D; notes: NoteView[]; ui: Ui; save: BooksApi["save"] }) {
  const { T } = ui, [all, setAll] = useState(false), may = d.write || d.ca, mine = notes.filter((n) => n.turn === turnOf(d.ca)), theirs = notes.filter((n) => n.turn !== "done" && n.turn !== turnOf(d.ca)), done = notes.filter((n) => n.turn === "done");
  const list = (rows: NoteView[]) => <ul className="space-y-2">{rows.map((n) => <NoteCard key={n.id} n={n} ui={ui} ca={d.ca} may={may} save={save} alone={d.cas?.length === 0} />)}</ul>;
  return (
    <div className="space-y-3">
      {!notes.length && <p className="rounded-2xl border border-dashed border-border p-4 text-center text-sm text-muted">{d.ca ? T("No question yet. Open any entry of the books and ask the owner about it there.", "अभी कोई सवाल नहीं। हिसाब की कोई भी entry खोलें और वहीं मालिक से पूछें।") : T("No question yet. When your CA asks something about an entry, it stands here.", "अभी कोई सवाल नहीं। CA किसी entry के बारे में पूछेंगे तो यहाँ दिखेगा।")}</p>}
      {mine.length > 0 && list(mine)}{theirs.length > 0 && list(theirs)}
      {may && <AskBox ui={ui} ca={d.ca} entry="" save={save} />}
      {done.length > 0 && (all ? list(done) : <button type="button" onClick={() => setAll(true)} className={plainBtn}>{T(`Show the settled ones (${done.length})`, `हल हो चुके सवाल दिखाएँ (${done.length})`)}</button>)}
    </div>
  );
}

/* ---------------- the file of a year ---------------- */

function YearFile({ d, x, ui, save, pick, toMonths }: { d: D; x: Year; ui: Ui; save: BooksApi["save"]; pick: (y: number) => void; toMonths: () => void }) {
  const { T } = ui, f = useFile(ui), [busy, setBusy] = useState(false), [note, setNote] = useState<{ ok: boolean; t: string } | null>(null), name = fyName(x.y), mb = Math.round(x.size / 1e6), shut = x.locked === x.months, may = d.write || d.ca;
  const lock = async () => {
    const month = `${x.y + 1}-03`; if (busy || !(await sureToLock(month, "", ui))) return;
    setBusy(true); const err = await save("/ca", { action: "lock", month }); setBusy(false); setNote({ ok: !err, t: err ?? T(`The year ${name} is locked.`, `साल ${name} lock हो गया।`) });
  };
  const has = [T("Balance sheet, profit and loss, trial balance", "Balance sheet, profit and loss, trial balance"), T("Every account, day book, customers and suppliers one by one", "हर खाता, day book, हर ग्राहक और सप्लायर का हिसाब"), T("Who owes, whom to pay, goods, machines", "किससे लेना, किसे देना, माल, मशीनें"), T("GST of every month, bank lines with what each one is", "हर महीने का GST, bank की हर line और वह क्या है"), T("Lists of bills, purchases, expenses and salaries", "बिल, ख़रीद, ख़र्चे और salary की list"), T("Two files for Tally, the questions and the history", "Tally की दो files, सवाल-जवाब और इतिहास"),
    x.photos ? T(`${x.photos} photos of bills and receipts`, `बिल और रसीद की ${x.photos} photo`) : T("Photos of bills: none added yet", "बिल की photo: अभी कोई नहीं जोड़ी"), x.docs ? T(`${x.docs} papers from Documents`, `Documents के ${x.docs} काग़ज़`) : ""].filter(Boolean);
  return (
    <div className="space-y-3">
      {x.years.length > 1 && <div className="flex flex-wrap gap-2">{x.years.map((v) => <button key={v} type="button" aria-pressed={v === x.y} onClick={() => pick(v)} className={chipOf(v === x.y)}>{fyName(v)}</button>)}</div>}
      <section className={card}>
        <h2 className="text-sm font-bold">{T(`Everything of ${name} in one ZIP file`, `साल ${name} का सब कुछ एक ZIP file में`)}</h2>
        <ul className="list-disc space-y-0.5 pl-5 text-[13px]">{has.map((h) => <li key={h}>{h}</li>)}</ul>
        {!x.over && <p className="text-[13px] font-semibold text-amber-800">{T("The year is not over. The file has it up to today.", "साल अभी पूरा नहीं हुआ है। File में आज तक का हिसाब होगा।")}</p>}
        <button type="button" disabled={!!f.busy} onClick={() => void f.get("pack", `y=${x.y}`, "/pack")} className={mainBtn}>{f.busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : <FileArchive className="h-4 w-4" aria-hidden />}{T("Download the file", "File download करें")}{mb > 1 ? ` (${mb} MB)` : ""}</button>
        {f.busy && <p role="status" className="text-[13px] text-muted">{T("The file is being made. This can take a minute; keep this page open.", "File बन रही है। एक मिनट लग सकता है; यह page खुला रखें।")}</p>}
        {!f.busy && mb >= 150 && <p className="text-[13px] text-muted">{T("This is a big file: better take it on a computer.", "File बड़ी है: computer पर download करना अच्छा रहेगा।")}</p>}
        {f.err && <p role="alert" className="text-sm font-semibold text-danger">{f.err}</p>}
      </section>
      <section className={card}>
        <p className="text-sm">{shut && x.over ? T(`The year ${name} is locked: nothing in it can change.`, `साल ${name} lock है: इसमें कुछ नहीं बदलेगा।`) : T(`Locked: ${x.locked} of ${x.months} months of ${name}.`, `साल ${name} के ${x.months} में से ${x.locked} महीने lock हैं।`)}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={toMonths} className={plainBtn}>{T("See the months", "महीने देखें")}</button>
          {may && x.over && !shut && d.saved && <button type="button" disabled={busy} onClick={() => void lock()} className={plainBtn}>{busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : <Lock className="h-4 w-4" aria-hidden />}{T("Lock the whole year", "पूरा साल lock करें")}</button>}
        </div>
        {note && <p role="status" className={`text-sm font-semibold ${note.ok ? "text-good" : "text-danger"}`}>{note.t}</p>}
      </section>
    </div>
  );
}

/* ---------------- what was changed ---------------- */

function History({ rows, ui }: { rows: TraceRow[]; ui: Ui }) {
  const { T, hi } = ui;
  if (!rows.length) return <p className="rounded-2xl border border-dashed border-border p-4 text-center text-sm text-muted">{T("Nothing yet. Every lock, every opening and every change of a setting of the books is written here.", "अभी कुछ नहीं। हिसाब का हर lock, हर बार खोलना और settings का हर बदलाव यहाँ लिखा जाएगा।")}</p>;
  return (
    <ul className={listBox}>{rows.map((r) => { const s = traceSay(r); return (
      <li key={r.id} className="px-3 py-2"><p className="break-words text-sm font-semibold">{S(s.title, hi)}</p>{s.more && <p className="break-words text-[13px]">{S(s.more, hi)}</p>}<p className="text-[12px] text-muted">{stampOf(r.at, hi)} · {r.by_name || "—"}{r.ca ? " (CA)" : ""}</p></li>); })}</ul>
  );
}

/** The CA's questions for the shop at the end of the year (lib/books-checklist.ts): yes / no, and a line where the answer is not the usual one.
 *  The owner answers, the CA reads — or the other way round; each answer says who. */
function ChecklistBox({ c, ui, save, pick }: { c: Checklist; ui: Ui; save: BooksApi["save"]; pick: (y: number) => void }) {
  const { T, hi } = ui, [busy, setBusy] = useState(""), [err, setErr] = useState(""), [words, setWords] = useState<Record<string, string>>({});
  const list = checksFor(c.gst), open = new Set(openChecks(c.answers, c.gst).map((q) => q.k));
  const put = async (q: Check, a: "yes" | "no" | "", text: string) => { if (busy) return; setBusy(q.k); setErr(""); const e = await save("/ca", { action: "answer-check", y: c.y, key: q.k, a, text }); setBusy(""); if (e) setErr(e); };
  if (!c.on) return <section className={card}><p className="text-[13px] text-muted">{T("The checklist is not switched on yet (its table is not there). Everything else works as before.", "Checklist अभी चालू नहीं है (इसकी table नहीं बनी)। बाक़ी सब पहले जैसा चलता है।")}</p></section>;
  return (
    <section className={`${card} space-y-3`}>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-sm font-bold">{T("Questions your CA asks before the return", "Return से पहले CA के सवाल")}</h2>
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${c.open ? "bg-amber-100 text-amber-800" : "bg-good/15 text-good"}`}>{c.open ? `${c.open} ${T("open", "बाक़ी")}` : T("All answered", "सब जवाब हो गए")} · {c.of}</span>
        {c.years.length > 1 && <div className="ml-auto flex gap-1">{c.years.map((y) => <button key={y} type="button" onClick={() => pick(y)} className={chipOf(y === c.y)}>{fyName(y)}</button>)}</div>}
      </div>
      <p className="text-[12px] text-muted">{T("Answer once; the answers go into the file of the year and the CA reads them here. Where the answer is not the usual one, write a line.", "एक बार जवाब दें; जवाब साल की file में जाते हैं और CA यहीं पढ़ते हैं। जहाँ जवाब आम से अलग हो, एक line लिखें।")}</p>
      {err && <p className="text-[12px] font-semibold text-danger">{err}</p>}
      <ul className="space-y-2">
        {list.map((q) => {
          const r = c.answers[q.k], a = r?.a ?? "", other = a && a !== q.calm, text = words[q.k] ?? r?.text ?? "";
          return (
            <li key={q.k} className={`rounded-xl border px-3 py-2 ${open.has(q.k) ? "border-amber-300" : "border-border"}`}>
              <p className="text-[13px] font-semibold">{hi ? q.say.hi : q.say.en}</p>
              {q.tip && <p className="text-[11px] text-muted">{hi ? q.tip.hi : q.tip.en}</p>}
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                {(["yes", "no"] as const).map((v) => <button key={v} type="button" disabled={busy === q.k} onClick={() => void put(q, a === v ? "" : v, text)} className={chipOf(a === v)}>{v === "yes" ? T("Yes", "हाँ") : T("No", "नहीं")}</button>)}
                {r?.a && <span className="text-[11px] text-muted">{r.ca ? "CA " : ""}{r.by} · {r.at.slice(0, 10)}</span>}
              </div>
              {other && <div className="mt-1.5 flex gap-1.5">
                <input value={text} onChange={(e) => setWords({ ...words, [q.k]: e.target.value })} maxLength={600} placeholder={hi ? q.more.hi : q.more.en} className="min-w-0 flex-1 rounded-lg border border-border bg-bg px-2 py-1.5 text-[13px]" />
                <button type="button" disabled={busy === q.k || text.trim() === (r?.text ?? "")} onClick={() => void put(q, a, text)} className={plainBtn}>{busy === q.k ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : T("Save", "Save")}</button>
              </div>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
