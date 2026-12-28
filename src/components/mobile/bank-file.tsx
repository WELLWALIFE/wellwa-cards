"use client";
// Reading a bank statement in (/poster/mobile/books/bank): choose the file, see what is in it and what of it is new, then add it. When the
// headings of a file are not known, the owner says which column is what. The file goes to api/mobile/books/bank/file and is not kept.
import { useRef, useState } from "react";
import { FileUp, LoaderCircle, Trash2, TriangleAlert } from "lucide-react";
import { listBox, type BooksApi, type Ui } from "@/components/mobile/books-parts";
import { card, dayOf, mainBtn, money, plainBtn, small } from "@/components/mobile/gst-parts";
import { Amount } from "@/components/mobile/bank-lines";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import type { ColKey, NoStatement } from "@/lib/books-bank-read";
import type { FileView, Look } from "@/lib/books-bank-view";
import { authHeaders } from "@/lib/poster-client";

type Sample = NoStatement["sample"][number];
type Got = { look?: Look; need?: "columns"; sample?: Sample[]; added?: number; same?: number; error?: string; hi?: string };

export function AddStatement({ ui, as, acc, added, first }: { ui: Ui; as: string; acc: string; /** after the lines are in */ added: (n: number) => Promise<void>; /** nothing was read in yet */ first: boolean }) {
  const { T, hi } = ui, box = useRef<HTMLInputElement>(null), [file, setFile] = useState<File | null>(null), [got, setGot] = useState<Got | null>(null), [cols, setCols] = useState(""), [busy, setBusy] = useState(""), [err, setErr] = useState(""), [note, setNote] = useState("");
  const call = async (f: File, what: "look" | "add", c: string) => {
    setBusy(what); setErr(""); setNote(""); const form = new FormData(); form.set("file", f); form.set("acc", acc); form.set("do", what); if (as) form.set("as", as); if (c) form.set("cols", c);
    try {
      const headers = await authHeaders(); delete headers["content-type"]; const r = await fetch("/api/mobile/books/bank/file", { method: "POST", headers, body: form }), j = (await r.json().catch(() => ({}))) as Got;
      if (!r.ok) { setErr((hi && j.hi) || j.error || T("The file could not be read.", "File पढ़ी नहीं जा सकी।")); return null; } return j;
    } catch { setErr(T("No internet.", "इंटरनेट नहीं है।")); return null; } finally { setBusy(""); }
  };
  const close = () => { setFile(null); setGot(null); setCols(""); setErr(""); if (box.current) box.current.value = ""; };
  const choose = async (f: File) => { setFile(f); setGot(null); setCols(""); const r = await call(f, "look", ""); if (r) setGot(r); else if (box.current) box.current.value = ""; };
  const add = async () => {
    if (!file || busy || !got?.look) return;
    if (got.look.other && !(await confirmSheet({ hi, danger: true, title: T("Is this the right account?", "क्या यह सही खाता है?"), body: T(`The file is of an account ending in ${got.look.other}, which is not the one you chose.`, `यह file ${got.look.other} पर ख़त्म होने वाले खाते की है, जो आपका चुना हुआ खाता नहीं है।`), ok: T("Yes, add it here", "हाँ, यहीं जोड़ें") }))) return;
    const r = await call(file, "add", cols); if (!r) return; close(); setNote(r.added ? T(`${r.added} lines added.`, `${r.added} lines जुड़ गईं।`) : T("Nothing new: all its lines are here already.", "कुछ नया नहीं: इसकी सारी lines पहले से हैं।")); setTimeout(() => setNote(""), 8000); await added(r.added ?? 0);
  };
  const l = got?.look;
  return (
    <section className="space-y-3">
      <input ref={box} type="file" className="hidden" accept=".csv,.xls,.xlsx,.txt,.tsv,.htm,.html,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/pdf" onChange={(e) => { const f = e.target.files?.[0]; if (f) void choose(f); }} />
      {!got && <button type="button" disabled={!!busy} onClick={() => box.current?.click()} className={first ? `${mainBtn} w-full sm:w-auto` : plainBtn}>{busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <FileUp className="h-4 w-4" aria-hidden />} {T("Add a bank statement", "Bank statement जोड़ें")}</button>}
      {first && !got && <p className="text-[13px] text-muted">{T("Open your bank's website or app, choose the account statement, download it as Excel or CSV, and choose that file here. Any bank works. A PDF is not read, because one wrong digit would go into your books. The app keeps the lines, not the file.", "अपने bank की website या app खोलें, account statement चुनें, उसे Excel या CSV में download करें और वही file यहाँ चुनें। कोई भी bank चलेगा। PDF नहीं पढ़ी जाती, क्योंकि एक ग़लत अंक भी हिसाब में चला जाएगा। App सिर्फ़ lines रखता है, file नहीं।")}</p>}
      {err && <p role="alert" className="rounded-xl border border-danger/40 bg-danger/5 px-3 py-2 text-[13px] font-semibold text-danger">{err}</p>}
      {note && <p role="status" className="text-sm font-semibold">{note}</p>}
      {got?.need === "columns" && file && got.sample && <Columns ui={ui} sample={got.sample} busy={!!busy} close={close} done={async (c) => { const r = await call(file, "look", c); if (r?.look) { setCols(c); setGot(r); } }} />}
      {l && file && (
        <div className={`${card} space-y-2.5`}>
          <p className="break-words text-sm font-bold [overflow-wrap:anywhere]">{file.name}</p>
          <p className="text-sm">{dayOf(l.from, hi)} – {dayOf(l.to, hi)} · {T(`${l.lines} lines`, `${l.lines} lines`)}{l.same > 0 && <> · {T(`${l.same} are here already`, `${l.same} पहले से हैं`)}</>}</p>
          {l.open !== null && l.close !== null && <p className="text-[13px] text-muted">{T("Balance", "Balance")} {money(l.open)} → {money(l.close)}{l.checked && !l.holes.length ? ` · ${T("every line agrees with it", "हर line इससे मेल खाती है")}` : ""}</p>}
          {[l.turned === "fixed" && T("Excel had turned day and month round in this file (1 December as 12 January). It is read the right way: look at the dates below.", "Excel ने इस file में दिन और महीना उलट दिए थे (1 दिसंबर की जगह 12 जनवरी)। सही करके पढ़ा गया है: नीचे की तारीख़ें देख लें।"),
            l.turned === "maybe" && T(`Every date in this file stands on day ${Number(l.from.slice(8))} of a month. If that is not so, Excel has turned day and month round: download the file from the bank again and choose it here without opening it.`, `इस file की हर तारीख़ किसी महीने की ${Number(l.from.slice(8))} तारीख़ है। अगर ऐसा नहीं है तो Excel ने दिन और महीना उलट दिए हैं: bank से file दोबारा download करें और बिना खोले यहाँ चुनें।`),
            ...l.holes.slice(0, 4).map((h) => T(`Between ${dayOf(h.after, false)} and ${dayOf(h.before, false)} lines worth ${money(Math.abs(h.paise))} are missing in the file.`, `${dayOf(h.after, true)} और ${dayOf(h.before, true)} के बीच ${money(Math.abs(h.paise))} की lines file में नहीं हैं।`)),
            l.other && T(`The file is of an account ending in ${l.other}: look whether it is the one you chose.`, `यह file ${l.other} पर ख़त्म होने वाले खाते की है: देख लें कि यही खाता चुना है।`), l.before > 0 && T(`${l.before} lines are from before your books begin and stay out.`, `${l.before} lines आपके हिसाब शुरू होने से पहले की हैं, वे नहीं जुड़ेंगी।`), l.odd > 0 && T(`${l.odd} lines have an amount that could not be read.`, `${l.odd} lines की रकम पढ़ी नहीं जा सकी।`)].filter(Boolean).map((w, i) => <p key={i} className="flex gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] text-amber-900"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> <span>{w}</span></p>)}
          {l.rows.length > 0 && <ul className="divide-y divide-border rounded-xl border border-border">{l.rows.map((r, i) => <li key={i} className="flex items-start justify-between gap-3 px-3 py-1.5 text-[13px]"><span className="min-w-0"><span className="font-semibold">{dayOf(r.day, hi)}</span> <span className="break-words text-muted [overflow-wrap:anywhere]">{r.text}</span></span><Amount p={r.paise} /></li>)}{l.fresh > l.rows.length && <li className="px-3 py-1.5 text-[13px] text-muted">{T(`and ${l.fresh - l.rows.length} more`, `और ${l.fresh - l.rows.length}`)}</li>}</ul>}
          <div className="flex flex-wrap gap-2">{l.fresh > 0 ? <button type="button" disabled={!!busy} onClick={() => void add()} className={mainBtn}>{busy === "add" && <LoaderCircle className="h-4 w-4 animate-spin" />}{T(`Add ${l.fresh} lines`, `${l.fresh} lines जोड़ें`)}</button> : <p className="w-full text-sm font-semibold">{T("Nothing new: all its lines are here already.", "कुछ नया नहीं: इसकी सारी lines पहले से हैं।")}</p>}<button type="button" onClick={close} className={`${plainBtn} min-h-11`}>{T("Close", "बंद करें")}</button></div>
        </div>
      )}
    </section>
  );
}

/** Which column is what, said over the first rows of the file. */
function Columns({ ui, sample, busy, close, done }: { ui: Ui; sample: Sample[]; busy: boolean; close: () => void; done: (cols: string) => Promise<void> }) {
  const { T } = ui, [at, setAt] = useState(0), [is, setIs] = useState<Record<number, ColKey | "">>({}), s = sample[at], wide = Math.max(1, ...(s?.rows.map((r) => r.length) ?? [1])), has = (k: ColKey) => Object.values(is).includes(k);
  const NAMES: [ColKey, string][] = [["day", T("Date", "तारीख़")], ["text", T("Details", "विवरण")], ["ref", T("Cheque / UTR no.", "Cheque / UTR नंबर")], ["out", T("Money out", "पैसा गया")], ["in", T("Money in", "पैसा आया")], ["amount", T("Amount (both in one)", "रकम (दोनों एक में)")], ["side", "Dr / Cr"], ["bal", "Balance"]], ready = has("day") && ((has("out") && has("in")) || has("amount"));
  if (!s) return null;
  return (
    <div className={`${card} space-y-3`}>
      <p className="text-sm font-bold">{T("Which column is what?", "कौन सा column क्या है?")}</p><p className="text-[13px] text-muted">{T("The headings of this file are not known. Choose the date, and money out and money in, or one amount.", "इस file की headings पहचानी नहीं गईं। तारीख़, और पैसा गया व पैसा आया, या एक ही रकम वाला column चुनें।")}</p>
      {sample.length > 1 && <div className="flex flex-wrap gap-2">{sample.map((x, i) => <button key={i} type="button" aria-pressed={i === at} onClick={() => { setAt(i); setIs({}); }} className={plainBtn}>{x.name || i + 1}</button>)}</div>}
      <div className="overflow-x-auto rounded-xl border border-border"><table className="text-[12px]">
        <thead><tr>{Array.from({ length: wide }, (_, c) => <th key={c} className="p-1"><select aria-label={T(`Column ${c + 1}`, `Column ${c + 1}`)} value={is[c] ?? ""} onChange={(e) => { const v = e.target.value as ColKey | ""; setIs((o) => ({ ...Object.fromEntries(Object.entries(o).filter(([k, x]) => x !== v || Number(k) === c)), [c]: v })); }} className={`${small} min-h-10 min-w-28`}><option value="">–</option>{NAMES.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></th>)}</tr></thead>
        <tbody>{s.rows.map((r, i) => <tr key={i} className="border-t border-border">{Array.from({ length: wide }, (_, c) => <td key={c} className="max-w-48 truncate px-2 py-1">{r[c] ?? ""}</td>)}</tr>)}</tbody>
      </table></div>
      <div className="flex flex-wrap gap-2"><button type="button" disabled={!ready || busy} onClick={() => void done(JSON.stringify({ sheet: s.sheet, head: s.at - 1, cols: Object.fromEntries(Object.entries(is).filter(([, k]) => k).map(([c, k]) => [k, Number(c)])) }))} className={mainBtn}>{busy && <LoaderCircle className="h-4 w-4 animate-spin" />}{T("Read it so", "ऐसे पढ़ें")}</button><button type="button" onClick={close} className={`${plainBtn} min-h-11`}>{T("Close", "बंद करें")}</button></div>
    </div>
  );
}

export function Files({ ui, files, write, save }: { ui: Ui; files: FileView[]; write: boolean; save: BooksApi["save"] }) {
  const { T, hi } = ui, [busy, setBusy] = useState(""), [note, setNote] = useState("");
  const drop = async (f: FileView) => {
    if (busy || !(await confirmSheet({ hi, danger: true, title: T("Remove this statement?", "यह statement हटाएँ?"), body: T(`${f.name}: its ${f.added} lines go away. Lines that are settled have to be taken back first.`, `${f.name}: इसकी ${f.added} lines हट जाएँगी। जो तय हो चुकी हैं, उन्हें पहले वापस लेना होगा।`), ok: T("Yes, remove it", "हाँ, हटाएँ") }))) return;
    setBusy(f.id); const err = await save("/bank", { action: "drop", id: f.id }); setBusy(""); setNote(err ?? T("Removed.", "हटा दी।"));
  };
  if (!files.length) return <>{note && <p role="status" className="text-sm font-semibold">{note}</p>}<p className="rounded-2xl border border-dashed border-border p-4 text-center text-sm text-muted">{T("No statement is read in yet.", "अभी कोई statement नहीं जोड़ी।")}</p></>;
  return (
    <>
      {note && <p role="status" className="text-sm font-semibold">{note}</p>}
      <ul className={listBox}>{files.map((f) => (
        <li key={f.id} className="flex items-center gap-3 px-3 py-2.5">
          <div className="min-w-0 flex-1"><p className="text-sm font-semibold">{dayOf(f.from_day, hi)} – {dayOf(f.to_day, hi)}</p><p className="break-words text-[12px] text-muted [overflow-wrap:anywhere]">{f.name}</p><p className="text-[12px] text-muted">{[T(`${f.added} lines added`, `${f.added} lines जुड़ीं`), f.close_paise !== null && T(`balance at the end ${money(f.close_paise)}`, `आख़िर में balance ${money(f.close_paise)}`), f.created_by_name].filter(Boolean).join(" · ")}</p></div>
          {write && <button type="button" aria-label={T("Remove this statement", "यह statement हटाएँ")} disabled={!!busy} onClick={() => void drop(f)} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-border text-muted">{busy === f.id ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}</button>}
        </li>))}</ul>
    </>
  );
}
