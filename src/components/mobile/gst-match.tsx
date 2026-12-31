"use client";
// GST page, fourth tab: the GSTR-2B file the owner downloaded from the GST portal, against our own purchases (matchMonth in
// lib/gst.ts). The file is read here in the browser; only its bills go to the server.
import Link from "next/link";
import { useState } from "react";
import { Download, LoaderCircle, Trash2, Upload } from "lucide-react";
import { card, chipOf, dayOf, headsText, mainBtn, money, plainBtn, saveFile, type TabProps } from "@/components/mobile/gst-parts";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { gstFrom2b, gstSums, monthName, oneOr, read2b, rowsMatch, sheetCsv, taxOf, type MatchNote, type MatchRow, type MatchState } from "@/lib/gst";

const STATES: { key: MatchState; en: string; hi: string; note: [string, string] }[] = [
  { key: "diff", en: "Amount different", hi: "रकम अलग", note: ["The bill is in both, but not with the same amounts. Look at the paper bill: either your purchase or the supplier's return is wrong.", "बिल दोनों जगह है, पर रकम एक नहीं। काग़ज़ वाला बिल देखें: आपकी ख़रीद ग़लत है या सप्लायर की return।"] },
  { key: "fill", en: "Found, GST details missing", hi: "मिला, GST की जानकारी बाकी", note: ["The bill is in the file, but your purchase has no GST details yet. Take them from the file in one tap.", "बिल file में है, पर आपकी ख़रीद में GST की जानकारी नहीं। एक tap में file से ले लें।"] },
  { key: "only2b", en: "Only in the file", hi: "सिर्फ़ file में", note: ["The supplier has shown this bill, but it is not in your purchases. If the goods came, enter the purchase. If not, ask the supplier.", "सप्लायर ने यह बिल दिखाया है, पर आपकी ख़रीद में नहीं है। माल आया है तो ख़रीद चढ़ाएँ। नहीं आया तो सप्लायर से पूछें।"] },
  { key: "onlybook", en: "Only in your purchases", hi: "सिर्फ़ आपकी ख़रीद में", note: ["The supplier has not shown this bill to the government yet, so the portal gives no credit for it. Ask the supplier.", "सप्लायर ने यह बिल अभी सरकार को नहीं दिखाया, इसलिए portal इसका credit नहीं देगा। सप्लायर से पूछें।"] },
  { key: "same", en: "Matched", hi: "मिल गए", note: ["The same in both.", "दोनों जगह एक जैसे।"] },
];
const NOTES: Record<MatchNote, [string, string]> = {
  number: ["bill number written differently", "बिल नंबर अलग तरह से लिखा है"], date: ["date is different", "तारीख़ अलग है"], month: ["bill of another month", "किसी और महीने का बिल"], gstin: ["your purchase has no GSTIN of the supplier", "आपकी ख़रीद में सप्लायर का GSTIN नहीं"],
  twin: ["the same number and amount is there under another GSTIN: one of the two may be typed wrong", "यही नंबर और रकम किसी और GSTIN पर है: दो में से एक ग़लत लिखा हो सकता है"], heads: ["IGST on one side, CGST + SGST on the other", "एक तरफ़ IGST, दूसरी तरफ़ CGST + SGST"], rcm: ["reverse charge on one side only", "reverse charge एक ही तरफ़ है"],
  noitc: ["no credit on it, as per the file", "file के हिसाब से इसका credit नहीं"], later: ["found in another month's file", "किसी और महीने की file में मिला"], older: ["an older bill, still in no file", "पुराना बिल, अब तक किसी file में नहीं"], amend: ["changed later by the supplier; not counted here", "सप्लायर ने बाद में बदला; यहाँ नहीं गिना"],
};
const SHOW = 40;

export function GstMatch({ d, hi, T, q, save, onMonth }: TabProps & { onMonth: (month: string) => void }) {
  const [busy, setBusy] = useState(""), [note, setNote] = useState<{ ok: boolean; t: string } | null>(null), [all, setAll] = useState(false);
  const rows = d.match ?? [], count = (s: MatchState) => rows.filter((r) => r.state === s).length;
  const [pick, setPick] = useState<MatchState | null>(null), at = pick ?? STATES.find((s) => count(s.key))?.key ?? "same";
  const mine = rows.filter((r) => r.state === at), list = all ? mine : mine.slice(0, SHOW), state = STATES.find((s) => s.key === at)!;

  async function read(f: File | undefined) {
    if (!f) return;
    setNote(null);
    if (f.size > 12e6) { setNote({ ok: false, t: T("This file is too big for the app. Please match this month on the portal.", "यह file app के लिए बहुत बड़ी है। इस महीने का मिलान portal पर करें।") }); return; }
    let json: unknown = null;
    try { json = JSON.parse((await f.text()).replace(/^\uFEFF/, "")); } catch { /* said below: not a 2B file */ }
    const got = read2b(json);
    if ("error" in got) { setNote({ ok: false, t: hi ? got.error.hi : got.error.en }); return; }
    if (got.month !== d.month && !(await confirmSheet({ hi, title: T(`This file is of ${monthName(got.month, false)}`, `यह file ${monthName(got.month, true)} की है`), body: T("Keep it for that month and open that month?", "इसे उसी महीने में रखें और वह महीना खोलें?"), ok: T("Yes", "हाँ") }))) return;
    setBusy("file");
    const bad = await save({ action: "file", month: got.month, gstin: got.gstin, name: f.name, made: got.made, docs: got.docs, other: got.other, rejected: got.rejected });
    setBusy(""); setPick(null);
    if (bad) { setNote({ ok: false, t: bad }); return; }
    setNote({ ok: true, t: T(`Read: ${got.docs.length} ${oneOr(got.docs.length, "bill", "bills")}.`, `पढ़ लिया: ${got.docs.length} बिल।`) });
    if (got.month !== d.month) onMonth(got.month);
  }
  async function drop() {
    if (!(await confirmSheet({ hi, danger: true, title: T("Take this file out?", "यह file हटाएँ?"), body: T("Your purchases stay as they are. You can bring the file again.", "आपकी ख़रीद वैसी ही रहेगी। File दोबारा ला सकते हैं।"), ok: T("Take it out", "हटाएँ") }))) return;
    setBusy("drop"); const bad = await save({ action: "drop", month: d.month }); setBusy(""); setNote(bad ? { ok: false, t: bad } : null);
  }
  /** The purchase gets the supplier's own figures; what is owed to the supplier is left as it is. */
  const filled = (r: MatchRow) => (r.doc && r.book ? [{ id: r.book.id, kind: r.book.kind, gst: gstFrom2b(r.doc, r.book.total), gstin: r.doc.gstin, ...(r.book.kind === "purchase" && !r.book.no ? { no: r.doc.no } : {}) }] : []);
  async function fill(what: string, from: MatchRow[]) {
    setBusy(what); const bad = await save({ action: "tax", rows: from.flatMap(filled).slice(0, 100) }); setBusy(""); setNote(bad ? { ok: false, t: bad } : null);
  }

  // The file that a filed GSTR-3B took its credit from stays; a first file may still be brought, for the matching.
  const fixed = d.filed.gstr3b && !!d.file;
  const upload = !fixed && (
    <label className={`${d.file ? plainBtn : mainBtn} cursor-pointer`}>{busy === "file" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}{d.file ? T("Bring a newer file", "नई file लाएँ") : T("Choose the GSTR-2B file", "GSTR-2B file चुनें")}
      <input type="file" accept=".json,application/json" className="sr-only" disabled={!!busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void read(f); }} /></label>
  );
  const side = (name: string, no: string, day: string, right: string) => <p className="flex justify-between gap-3 text-[13px]"><span className="min-w-0"><span className="text-muted">{name}: </span>{no || "–"} · {dayOf(day, hi)}</span><span className="shrink-0 text-right tabular-nums">{right}</span></p>;
  return (
    <div className="space-y-3">
      <section className={card}>
        <h2 className="text-sm font-bold">{T("GSTR-2B: what your suppliers have shown", "GSTR-2B: जो आपके सप्लायर ने दिखाया")}</h2>
        {d.file ? (
          <p className="text-sm">{T(`${d.file.count} ${oneOr(d.file.count, "bill", "bills")} in the file`, `File में ${d.file.count} बिल`)}{d.file.made ? T(`, made by the portal on ${dayOf(d.file.made, false)}`, `, portal पर ${dayOf(d.file.made, true)} को बनी`) : ""}{d.file.name ? <span className="block truncate text-[12px] text-muted">{d.file.name}</span> : null}</p>
        ) : (
          <>
            <p className="text-sm">{T("The portal makes this list every month. Match it with your purchases, so that no credit is lost and none is taken wrongly.", "Portal हर महीने यह सूची बनाता है। इसे अपनी ख़रीद से मिलाएँ, ताकि कोई credit छूटे नहीं और ग़लत credit लिया न जाए।")}</p>
            <ol className="list-decimal space-y-1 pl-5 text-[13px]">
              <li>{T("Sign in on the GST portal yourself (gst.gov.in). The app never asks for that password.", "GST portal (gst.gov.in) पर आप ख़ुद login करें। App उसका password कभी नहीं माँगता।")}</li>
              <li>{T(`Services → Returns → Returns Dashboard → choose ${monthName(d.month, false)}.`, `Services → Returns → Returns Dashboard → ${monthName(d.month, true)} चुनें।`)}</li>
              <li>{T("On the GSTR-2B box tap Download, then “Generate JSON file to download”.", "GSTR-2B वाले डिब्बे पर Download दबाएँ, फिर “Generate JSON file to download”।")}</li>
              <li>{T("Come back here and choose that file.", "वापस यहाँ आकर वही file चुनें।")}</li>
            </ol>
          </>
        )}
        <div className="flex flex-wrap gap-2">{upload}
          {d.file && <button type="button" onClick={() => saveFile(`gstr2b-match-${d.month}.csv`, sheetCsv(rowsMatch(rows)))} className={plainBtn}><Download className="h-4 w-4" /> CSV</button>}
          {d.file && !fixed && <button type="button" disabled={!!busy} onClick={() => void drop()} className={plainBtn}><Trash2 className="h-4 w-4" /> {T("Take it out", "हटाएँ")}</button>}</div>
        {note && <p role="status" className={`text-sm font-semibold ${note.ok ? "text-good" : "text-danger"}`}>{note.t}</p>}
        {d.file && (d.file.other > 0 || d.file.rejected > 0 || d.file.cess > 0) && <p className="text-[13px] text-amber-800">{[d.file.other ? T(oneOr(d.file.other, "1 entry of imports or ISD is in the file and is not worked out here.", `${d.file.other} entries of imports or ISD are in the file and are not worked out here.`), oneOr(d.file.other, "File में 1 entry विदेश से ख़रीद या ISD की है, जो यहाँ नहीं गिनी जाती।", `File में ${d.file.other} entry विदेश से ख़रीद या ISD की हैं, जो यहाँ नहीं गिनी जातीं।`)) : "", d.file.rejected ? T(oneOr(d.file.rejected, "1 bill you rejected on the portal is left out.", `${d.file.rejected} bills you rejected on the portal are left out.`), oneOr(d.file.rejected, "1 बिल आपने portal पर reject किया, वह नहीं लिया।", `${d.file.rejected} बिल आपने portal पर reject किए, वे नहीं लिए।`)) : "", d.file.cess ? T(`There is cess of ${money(d.file.cess)} in the file; it is not worked out here.`, `File में ${money(d.file.cess)} cess है; वह यहाँ नहीं गिना जाता।`) : ""].filter(Boolean).join(" ")}</p>}
      </section>
      {d.file && (
        <>
          <div className="flex flex-wrap gap-2">{STATES.map((s) => <button key={s.key} type="button" aria-pressed={at === s.key} onClick={() => { setPick(s.key); setAll(false); }} className={chipOf(at === s.key)}>{hi ? s.hi : s.en} {count(s.key)}</button>)}</div>
          <p className="text-[13px] text-muted">{hi ? state.note[1] : state.note[0]}</p>
          {at === "fill" && mine.length > 1 && <button type="button" disabled={!!busy} onClick={() => void fill("all", mine)} className={mainBtn}>{busy === "all" && <LoaderCircle className="h-4 w-4 animate-spin" />}{T(`Take the GST of all ${Math.min(100, mine.length)} from the file`, `सभी ${Math.min(100, mine.length)} का GST file से लें`)}</button>}
          {!mine.length && <p className="rounded-2xl border border-border bg-surface p-4 text-center text-sm text-muted">{T("Nothing in this group. Tap another group above.", "इस हिस्से में कुछ नहीं है। ऊपर से दूसरा हिस्सा चुनें।")}</p>}
          {list.map((r, i) => {
            const { doc, book } = r, mineTax = book?.gst?.kind === "tax" ? gstSums(book.gst) : null;
            return (
              <section key={i} className={card}>
                <div><p className="truncate text-sm font-semibold">{doc?.name || book?.name || T("Supplier", "सप्लायर")}{(doc?.kind === "credit" || book?.kind === "debit") && <span className="text-[12px] font-normal text-muted"> · {T("credit note", "credit note")}</span>}</p><p className="font-mono text-[12px] text-muted">{doc?.gstin || book?.gstin || ""}</p></div>
                {doc && side(T("File", "File"), doc.no, doc.day, `${money(doc.taxable)} + ${headsText(doc)}`)}
                {book && side(T("Yours", "आपका"), (book.kind === "debit" ? book.gst?.no : book.no) || book.code, book.day, mineTax ? `${money(mineTax.taxable)} + ${headsText(mineTax)}` : book.gst ? `${money(book.total)} · ${T("no GST", "GST नहीं")}` : `${money(book.total)} ${T("in all", "कुल")}`)}
                {r.off && <p className="text-[13px] font-semibold text-danger">{T("Difference in GST", "GST का फ़र्क़")}: {money(taxOf(r.off))}</p>}
                {r.notes.length > 0 && <p className="text-[13px] text-amber-800">{r.notes.map((n) => (hi ? NOTES[n][1] : NOTES[n][0]) + (n === "later" && r.where ? ` (${monthName(r.where, hi)})` : "")).join(" · ")}</p>}
                {(r.state === "fill" || (r.state === "diff" && !doc?.amend && !(d.filed.gstr3b && book?.day.startsWith(d.month)))) && <button type="button" disabled={!!busy} onClick={() => void fill(String(i), [r])} className={plainBtn}>{busy === String(i) && <LoaderCircle className="h-4 w-4 animate-spin" />}{r.state === "fill" ? T("Take the GST from the file", "GST file से लें") : T("The file is right: take its figures", "File सही है: उसी की रकम लें")}</button>}
                {r.state === "only2b" && !doc?.amend && doc?.kind !== "credit" && <Link href={`/poster/mobile/purchase${q}`} className={plainBtn}>{T("Enter this purchase", "यह ख़रीद चढ़ाएँ")}</Link>}
              </section>
            );
          })}
          {mine.length > list.length && <button type="button" onClick={() => setAll(true)} className={plainBtn}>{T(`Show all ${mine.length}`, `सारे ${mine.length} दिखाएँ`)}</button>}
        </>
      )}
    </div>
  );
}
