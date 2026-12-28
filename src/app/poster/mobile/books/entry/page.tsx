"use client";
// One entry of the books (docs/ca-books.md). ?id= shows it with its two sides, lets the bank account of a payment or the head of an expense
// be put right, and crosses out one made by hand; under it stand its papers and the questions between the owner and the CA. In a locked
// month nothing can be changed. ?new=receipt | payment | contra | journal writes one. Money that belongs somewhere else in
// the app goes there: a customer's money on the bills, a supplier's on the purchases, an expense into Expenses. So nothing is typed twice.
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Check, LoaderCircle, Lock, Plus, X } from "lucide-react";
import { AskBox, NoteCard } from "@/components/mobile/books-notes";
import { EntryPapers, usePapers } from "@/components/mobile/books-papers";
import { AccPick, BOOKS, BooksShell, drCr, listBox, nameIn, paiseIn, rupees, S, useBooks, whoOf, WhoPick, type BooksBase, type Person } from "@/components/mobile/books-parts";
import { card, chipOf, dayOf, lab, mainBtn, money, plainBtn, small, tile } from "@/components/mobile/gst-parts";
import { FieldTip } from "@/components/field-tip";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { GROUPS, isMoneyAcc, KIND_HI, sideOf, type Acc, type VoucherKind } from "@/lib/books-accounts";
import type { Note } from "@/lib/books-ca";
import { TDS_FROM } from "@/lib/books-law";
import { isSpend, MONEY_IN, MONEY_OUT, pickable } from "@/lib/books-setup";
import type { EntryView } from "@/lib/books-view";
import { entryTitle, WARN_SAY } from "@/lib/books-words";

type Hand = { id: string; code: string; by: string; at: string; ca: boolean; cancelled: boolean };
type ShowD = BooksBase & { entry: EntryView | null; hand: Hand | null; accounts: Acc[]; notes: Note[] };
type NewD = BooksBase & { accounts: Acc[]; people: { c: Person[]; s: Person[]; e: Person[] }; main: string };
const KINDS: VoucherKind[] = ["receipt", "payment", "contra", "journal"];
const TITLE: Record<VoucherKind, { en: string; hi: string }> = { receipt: { en: "Money in", hi: "पैसा आया" }, payment: { en: "Money out", hi: "पैसा गया" }, contra: { en: "Cash ↔ bank", hi: "नक़द ↔ bank" }, journal: { en: "Journal entry", hi: "Journal entry" } };

function EntryPage() {
  const sp = useSearchParams(), kind = KINDS.find((k) => k === sp.get("new"));
  return kind ? <NewEntry key={kind} kind={kind} /> : <Show key={sp.get("id") ?? ""} id={sp.get("id") ?? ""} done={sp.get("done") === "1"} />;
}

/* ---------------- one entry ---------------- */

function Show({ id, done }: { id: string; done: boolean }) {
  const x = useBooks<ShowD>("", `view=entry&id=${encodeURIComponent(id)}`), { d, ui, save } = x, { T, hi, q, amp } = ui, e = d?.entry, h = d?.hand, shut = !!d?.locked && !!e && e.day <= d.locked, papers = usePapers(e ? `entry=${encodeURIComponent(id)}` : "", x.ws);
  // The CA is sent only to pages that show a paper, not to those where the shop writes; salaries are the owner's.
  const paper = !!e?.href && !e.href.startsWith(`${BOOKS}/entry`) && (d?.ca ? /\/(bill|papers|repair|books)\//.test(e.href) : d?.owner || !e.href.startsWith("/poster/biz"));
  const [busy, setBusy] = useState(""), [note, setNote] = useState(""), [why, setWhy] = useState<string | null>(null);
  const name = e ? nameIn(e.accs) : null, title = e && name ? entryTitle(e, name) : h ? { en: h.code, hi: h.code } : { en: "Entry", hi: "Entry" };
  const put = async (what: "money" | "head", to: string) => { if (!to || busy) return; setBusy(what); setNote(""); const err = await save("", { action: "move", what, id, to }); setBusy(""); setNote(err ?? T("Saved.", "Save हो गया।")); };
  const cancel = async () => {
    if (!h || busy || !why?.trim()) return;
    if (!(await confirmSheet({ hi, danger: true, title: T("Cancel this entry?", "यह entry रद्द करें?"), body: T("It leaves the accounts, but stays in the list with your reason.", "यह हिसाब से हट जाएगी, पर वजह के साथ दर्ज रहेगी।"), ok: T("Yes, cancel it", "हाँ, रद्द करें") }))) return;
    setBusy("cancel"); const err = await save("", { action: "cancel", id: h.id, reason: why }); setBusy(""); setWhy(null); setNote(err ?? T("Cancelled.", "रद्द हो गई।"));
  };
  const places = d ? [...d.accounts.filter((a) => isMoneyAcc(a.key) && (!a.off || a.key === e?.move)), ...d.accounts.filter((a) => ["online", "emi", "other_money"].includes(a.key))] : [];
  return (
    <BooksShell at="home" title={title} help="booksEntry" x={x}>
      {done && <p role="status" className="flex items-center gap-2 rounded-xl border border-good/40 bg-good/10 px-3 py-2 text-[13px] font-semibold"><Check className="h-4 w-4 text-good" aria-hidden /> {T("Written.", "लिख दिया।")}</p>}
      {h?.cancelled && <p className="rounded-xl border border-danger/40 bg-danger/5 px-3 py-2 text-[13px] text-danger">{T("This entry is cancelled. It is in no account any more.", "यह entry रद्द है। अब किसी खाते में नहीं है।")}</p>}
      {e && name && d && (
        <>
          <section className={tile}>
            <p className="text-2xl font-bold tabular-nums">{money(e.p)}</p>
            <p className="text-sm text-muted">{[dayOf(e.day, hi), hi ? KIND_HI[e.kind] : e.kind, e.who, e.no].filter(Boolean).join(" · ")}</p>
            {e.note && <p className="mt-1 break-words text-sm">{e.note}</p>}
            {h && <p className="mt-1 text-[12px] text-muted">{T("Written by", "किसने लिखी")} {h.by || "—"}{h.ca ? " (CA)" : ""}</p>}
            {paper && <Link href={`${e.href}${e.href.includes("?") ? amp : q}`} className={`${plainBtn} mt-2`}>{T("Open the paper it comes from", "जिस काग़ज़ से बनी, वह खोलें")}</Link>}
          </section>
          {e.late && <p className="rounded-xl border border-border bg-surface px-3 py-2 text-[13px]">{T(`The paper is dated ${dayOf(e.late, false)}. That month was locked already when it was written, so it counts on ${dayOf(e.day, false)}.`, `काग़ज़ पर तारीख़ ${dayOf(e.late, true)} है। लिखते समय वह महीना lock था, इसलिए यह ${dayOf(e.day, true)} को गिना गया।`)}</p>}
          {shut && <p className="flex flex-wrap items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2 text-[13px]"><Lock className="h-3.5 w-3.5 shrink-0" aria-hidden /> {T("This month is locked: the entry stays as it is.", "यह महीना lock है: entry ऐसी ही रहेगी।")} <Link href={`${BOOKS}/ca?tab=months${amp}`} className="font-semibold text-brand-ink underline">{T("Months", "महीने")}</Link></p>}
          {e.warn?.map((w) => <p key={w} className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">{S(WARN_SAY[w], hi)}</p>)}
          <section className={listBox}>
            <h2 className="px-3 pt-3 text-sm font-bold">{T("In these accounts", "इन खातों में")}<FieldTip lang={ui.lang} en="Every entry stands in two accounts or more, and both sides are equal. Debit (Dr) and credit (Cr) are the CA's words for the two sides." hi="हर entry कम से कम दो खातों में होती है और दोनों तरफ़ बराबर रहती हैं। Debit (Dr) और credit (Cr) इन्हीं दो तरफ़ के नाम हैं।" /></h2>
            {e.lines.map((l, i) => <Link key={i} href={`${BOOKS}/ledger?acc=${encodeURIComponent(l.acc)}${l.party ? `&party=${encodeURIComponent(l.party)}` : ""}${amp}`} className="flex min-h-12 items-center justify-between gap-3 px-3 py-2 text-sm"><span className="min-w-0"><span className="block font-semibold">{S(name(l.acc), hi)}</span>{l.party && <span className="block break-words text-[12px] text-muted">{S(l.name, hi)}</span>}</span><b className="shrink-0 tabular-nums">{drCr(l.p)}</b></Link>)}
          </section>
          <EntryPapers p={papers} entry={id} hi={hi} add={{ en: "Add a photo or PDF of the paper", hi: "काग़ज़ की photo या PDF जोड़ें" }} />
          {d.write && !shut && e.move && (
            <label className={`${card} block`}><span className={lab}>{T("Which cash or bank account was it?", "यह किस खाते का पैसा था: नक़द या कौन सा bank?")}</span>
              <select value={e.move} disabled={!!busy} onChange={(ev) => void put("money", ev.target.value)} className={`${small} min-h-11 w-full`}>{places.map((a) => <option key={a.key} value={a.key}>{hi ? a.hi : a.en}</option>)}</select></label>)}
          {d.write && !shut && e.head && (
            <div className={card}><span className={lab}>{T("What kind of expense is it?", "यह किस तरह का ख़र्च है?")}</span>
              <AccPick label={T("What kind of expense is it?", "यह किस तरह का ख़र्च है?")} accs={pickable(d.accounts, d.entity).filter((a) => !isMoneyAcc(a.key) && !sideOf(a.key) && a.g !== "gst")} all first={[]} value={e.head} set={(k) => void put("head", k)} ui={ui} />
              <p className="text-[12px] text-muted">{T("“Taken out by the owner” for what was spent at home.", "घर के लिए ख़र्च हुआ हो तो “मालिक ने निकाला” चुनें।")}</p></div>)}
          <div className="flex flex-wrap items-start gap-2">
            {d.write && e.day >= TDS_FROM && ["expense", "purchase", "hand"].includes(e.src) && !h?.cancelled && <Link href={`${BOOKS}/tds?entry=${encodeURIComponent(id)}${amp}`} className={plainBtn}>{T("TDS on this payment", "इस भुगतान पर TDS")}</Link>}
            {(d.write || (d.ca && h?.ca)) && !shut && h && !h.cancelled && (why === null ? <button type="button" onClick={() => setWhy("")} className={`${plainBtn} text-danger`}>{T("Cancel this entry", "यह entry रद्द करें")}</button> : (
              <div className={`${card} w-full`}>
                <label className="block"><span className={lab}>{T("Why is it cancelled?", "रद्द क्यों कर रहे हैं?")}</span><input value={why} maxLength={200} onChange={(ev) => setWhy(ev.target.value)} className={`${small} min-h-11 w-full`} /></label>
                <div className="flex flex-wrap gap-2"><button type="button" disabled={!why.trim() || !!busy} onClick={() => void cancel()} className={`${plainBtn} text-danger`}>{busy === "cancel" && <LoaderCircle className="h-4 w-4 animate-spin" />}{T("Cancel the entry", "Entry रद्द करें")}</button><button type="button" onClick={() => setWhy(null)} className={plainBtn}>{T("Keep it", "रहने दें")}</button></div>
              </div>))}
            {(d.write || d.ca) && <AskBox ui={ui} ca={d.ca} entry={id} save={save} />}
          </div>
          {(note || (busy && busy !== "cancel")) && <p role="status" className="text-[13px] font-semibold text-muted">{busy ? T("Saving …", "Save हो रहा है …") : note}</p>}
          {d.notes.length > 0 && <ul className="space-y-2">{d.notes.map((n) => <NoteCard key={n.id} n={n} ui={ui} ca={d.ca} may={d.write || d.ca} save={save} inEntry />)}</ul>}
        </>
      )}
    </BooksShell>
  );
}

/* ---------------- a new one ---------------- */

type JLine = { acc: string; who: { party: string; name: string }; dr: string; cr: string };
const line0 = (): JLine => ({ acc: "", who: { party: "", name: "" }, dr: "", cr: "" });
function NewEntry({ kind }: { kind: VoucherKind }) {
  const router = useRouter(), sp = useSearchParams(), x = useBooks<NewD>("", "view=new"), { d, ui, send } = x, { T, hi, amp } = ui, out = kind === "payment";
  const [amount, setAmount] = useState(() => rupees(Number(sp.get("paise")) || 0)), [day, setDay] = useState(sp.get("day") ?? ""), [what, setWhat] = useState(sp.get("what") ?? ""), [who, setWho] = useState({ party: sp.get("party") ?? "", name: sp.get("name") ?? "" });
  const [place, setPlace] = useState(sp.get("from") ?? "cash"), [to, setTo] = useState(""), [mode, setMode] = useState("bank"), [ref, setRef] = useState(""), [about, setAbout] = useState(""), [cut, setCut] = useState(""), [lines, setLines] = useState<JLine[]>(() => { const a = sp.get("what"), p = Number(sp.get("paise")) || 0; return a ? [{ ...line0(), acc: a, dr: p < 0 ? rupees(-p) : "", cr: p > 0 ? rupees(p) : "" }, { ...line0(), dr: p > 0 ? rupees(p) : "", cr: p < 0 ? rupees(-p) : "" }] : [line0(), line0()]; });
  const [busy, setBusy] = useState(false), [err, setErr] = useState(""), [client] = useState(() => crypto.randomUUID());
  const accs = pickable(d?.accounts ?? [], d?.entity), money0 = accs.filter((a) => isMoneyAcc(a.key)), by = new Map(accs.map((a) => [a.key, a])), when = day || d?.today || "", may = !!d && (d.write || (d.ca && kind === "journal"));
  const side = sideOf(what), people = (s: "c" | "s" | "e" | null) => (s && d ? d.people[s] : []), paise = paiseIn(amount), sum = lines.reduce((a, l) => a + paiseIn(l.dr) - paiseIn(l.cr), 0), full = lines.reduce((a, l) => a + paiseIn(l.dr), 0);
  // Everything that is not cash, bank or the engine's own; what a shop needs most stands on top.
  const usual = out ? [...MONEY_OUT] : MONEY_IN, others = accs.filter((a) => !isMoneyAcc(a.key) && !["sales", "services", "sales_ret", "purchases", "purchases_ret", "stock", "salary"].includes(a.key) && a.g !== "gst" && !a.key.startsWith("asset:") && (out || GROUPS[a.g].side !== "expense"));
  const go = async (path: string, body: Record<string, unknown>) => {
    setBusy(true); setErr(""); const r = await send<{ id?: string; ids?: string[] }>(path, body); if (!r.ok) { setBusy(false); setErr(r.err); return; }
    const id = r.data.id ?? r.data.ids?.[0]; router.push(id ? `${BOOKS}/entry?id=${encodeURIComponent(id)}&done=1${amp}` : `${BOOKS}${ui.q}`);
  };
  const save = () => {
    if (busy || !d) return; const common = { day: when, about, ref, client_id: client };
    if (kind === "journal") return void go("", { action: "entry", entry: { ...common, kind, lines: lines.map((l) => ({ acc: l.acc, ...(sideOf(l.acc) ? whoOf(l.who) : {}), p: paiseIn(l.dr) - paiseIn(l.cr) })) } });
    const tds = what === "customers" && !out ? paiseIn(cut) : 0; if (paise <= 0 && !tds) return setErr(T("Type the amount.", "रकम लिखें।"));
    if (kind === "contra") return void go("", { action: "entry", entry: { ...common, kind, lines: [{ acc: to, p: paise }, { acc: place, p: -paise }] } });
    if (!what) return setErr(T("Choose what it was for.", "चुनें कि पैसा किस बात का था।"));
    if (side && !who.party && !who.name.trim()) return setErr(T("Write the name or mobile number.", "नाम या mobile number लिखें।"));
    // Where the app already keeps such money, it is written there.
    if (what === "customers" && !out) return void go("/dues", { action: "take", ...whoOf(who), paise, tds, day: when, acc: place, mode, ref, client_id: client });
    if (what === "suppliers" && out) return void go("/dues", { action: "give", ...whoOf(who), paise, day: when, acc: place, mode, ref, client_id: client });
    if (out && isSpend(by, what)) return void go("", { action: "spend", acc: what, from: place, paise, day: when, note: about, client_id: client });
    void go("", { action: "entry", entry: { ...common, kind, who: side ? who.name : "", lines: [{ acc: place, p: out ? -paise : paise }, { acc: what, ...(side ? whoOf(who) : {}), p: out ? paise : -paise }] } });
  };
  const dateBox = <label className="block"><span className={lab}>{T("Date", "तारीख़")}</span><input type="date" value={when} min={d?.free} max={d?.today} onChange={(e) => setDay(e.target.value)} className={`${small} min-h-11 w-full`} /></label>;
  const amountBox = <label className="block"><span className={lab}>{T("Amount ₹", "रकम ₹")}</span><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" className={`${small} min-h-11 w-full text-lg font-bold`} /></label>;
  const places = (label: string, v: string, set: (k: string) => void) => <fieldset><legend className={lab}>{label}</legend><div className="mt-1 flex flex-wrap gap-2">{money0.map((a) => <button key={a.key} type="button" aria-pressed={v === a.key} onClick={() => set(a.key)} className={chipOf(v === a.key)}>{hi ? a.hi : a.en}</button>)}</div></fieldset>;
  return (
    <BooksShell at="home" title={TITLE[kind]} help="booksEntry" x={x}>
      {d && !may && <p className="rounded-xl border border-border bg-surface p-3 text-sm">{T("Your login may look at the books, not write in them.", "आपका login हिसाब देख सकता है, लिख नहीं सकता।")}</p>}
      {d && may && (
        <form onSubmit={(e) => { e.preventDefault(); save(); }} className={`${card} space-y-3`}>
          {kind !== "journal" && <div className="grid grid-cols-2 gap-3">{amountBox}{dateBox}</div>}
          {(kind === "receipt" || out) && (
            <>
              <div><span className={lab}>{out ? T("What was it for?", "किस बात के लिए दिया?") : T("What is it?", "यह किस बात का पैसा है?")}</span><AccPick label={T("What for", "किस लिए")} accs={others} first={usual} all value={what} set={(k) => { setWhat(k); setErr(""); }} ui={ui} /></div>
              {side && <div><span className={lab}>{side === "c" ? T("Which customer?", "कौन सा ग्राहक?") : side === "s" ? T("Which supplier?", "कौन सा सप्लायर?") : T("Who?", "कौन?")}</span><WhoPick label={T("Who", "कौन")} people={people(side)} value={who} set={setWho} ui={ui} /></div>}
              {what === "customers" && !out && <p className="text-[12px] text-muted">{T("It goes on their open bills, the oldest first, so the udhaar goes down too. What is over stays as an advance.", "यह उनके बाक़ी बिलों पर चढ़ेगा, पुराना पहले, तो उधार भी घटेगा। बचा हुआ advance रहेगा।")}</p>}
              {what === "customers" && !out && <label className="block"><span className={lab}>{T("TDS the customer kept back ₹ (if any)", "ग्राहक ने TDS काटा ₹ (काटा हो तो)")}<FieldTip lang={ui.lang} en="A company or firm may pay your bill less TDS and deposit that tax in your name. Type above what came, and here what they kept back: the bill is then settled in full, and the tax stands as yours to claim." hi="Company या firm आपके बिल का पैसा TDS काटकर दे सकती है और वह tax आपके नाम जमा करती है। ऊपर वह लिखें जो आया, यहाँ वह जो उन्होंने काटा: बिल पूरा चुकता होगा, और काटा हुआ tax आपके नाम जमा दिखेगा।" /></span><input inputMode="decimal" value={cut} onChange={(e) => setCut(e.target.value)} placeholder="0" className={`${small} min-h-11 w-full`} /></label>}
              {what === "suppliers" && out && <p className="text-[12px] text-muted">{T("It goes on their unpaid bills, the oldest first. What is over stays as an advance with them.", "यह उनके बाक़ी बिलों पर चढ़ेगा, पुराना पहले। बचा हुआ उनके पास advance रहेगा।")}</p>}
              {out && what && isSpend(by, what) && <p className="text-[12px] text-muted">{T("It is written in Expenses, and stands here by itself.", "यह ख़र्चे में लिखा जाएगा और यहाँ अपने आप दिखेगा।")}</p>}
              {places(out ? T("From where?", "कहाँ से गया?") : T("Where did it come?", "कहाँ आया?"), place, setPlace)}
              {place !== "cash" && ["customers", "suppliers"].includes(what) && <div className="flex flex-wrap gap-2">{([["upi", "UPI"], ["bank", "NEFT / transfer"], ["cheque", "Cheque"]] as const).map(([k, v]) => <button key={k} type="button" aria-pressed={mode === k} onClick={() => setMode(k)} className={chipOf(mode === k)}>{v}</button>)}</div>}
            </>
          )}
          {kind === "contra" && <>{places(T("From", "कहाँ से"), place, setPlace)}{places(T("To", "कहाँ"), to, setTo)}</>}
          {kind === "journal" && (
            <>
              {dateBox}
              {lines.map((l, i) => { const s = sideOf(l.acc), set = (p: Partial<JLine>) => { setErr(""); setLines(lines.map((o, j) => (j === i ? { ...o, ...p } : o))); }; return (
                <div key={i} className="space-y-2 rounded-xl border border-border p-2">
                  <div className="flex items-center gap-2"><AccPick label={T(`Account in line ${i + 1}`, `Line ${i + 1} का खाता`)} accs={accs.filter((a) => !isMoneyAcc(a.key))} value={l.acc} set={(k) => set({ acc: k })} ui={ui} />{lines.length > 2 && <button type="button" aria-label={T("Take this line out", "यह line हटाएँ")} onClick={() => setLines(lines.filter((_, j) => j !== i))} className="grid h-10 w-10 shrink-0 place-items-center text-muted"><X className="h-4 w-4" /></button>}</div>
                  {s && <WhoPick label={T("Who", "कौन")} people={people(s)} value={l.who} set={(v) => set({ who: v })} ui={ui} />}
                  <div className="grid grid-cols-2 gap-2">{(["dr", "cr"] as const).map((k) => <label key={k} className="block"><span className={lab}>{k === "dr" ? "Debit ₹" : "Credit ₹"}</span><input inputMode="decimal" value={l[k]} onChange={(e) => set(k === "dr" ? { dr: e.target.value, cr: "" } : { cr: e.target.value, dr: "" })} className={`${small} min-h-11 w-full`} /></label>)}</div>
                </div>); })}
              <div className="flex flex-wrap items-center justify-between gap-2"><button type="button" onClick={() => setLines([...lines, line0()])} className={plainBtn}><Plus className="h-4 w-4" /> {T("One more line", "एक line और")}</button><p className={`text-[13px] font-semibold tabular-nums ${sum ? "text-danger" : "text-good"}`}>{sum ? T(`Differs by ${money(Math.abs(sum))}`, `${money(Math.abs(sum))} का फ़र्क़`) : T(`Both sides ${money(full)}`, `दोनों तरफ़ ${money(full)}`)}</p></div>
            </>
          )}
          {kind !== "journal" && place !== "cash" && <label className="block"><span className={lab}>{T("Cheque or UTR number (if any)", "Cheque या UTR नंबर (हो तो)")}</span><input value={ref} maxLength={60} onChange={(e) => setRef(e.target.value)} className={`${small} min-h-11 w-full`} /></label>}
          <label className="block"><span className={lab}>{T("Note (if any)", "Note (हो तो)")}</span><input value={about} maxLength={200} onChange={(e) => setAbout(e.target.value)} className={`${small} min-h-11 w-full`} /></label>
          {err && <p role="alert" className="text-sm font-semibold text-danger">{err}</p>}
          <button type="submit" disabled={busy || (kind === "journal" && (sum !== 0 || !full))} className={`${mainBtn} w-full`}>{busy && <LoaderCircle className="h-4 w-4 animate-spin" />}{T("Save", "Save करें")}</button>
        </form>
      )}
    </BooksShell>
  );
}
export default function BooksEntryPage() { return <Suspense><EntryPage /></Suspense>; }
