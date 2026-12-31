"use client";
// What is still to be paid (docs/ca-books.md): suppliers with their open bills, cheques with a later date, salaries and loans. One list at a
// time. Paying a supplier here is the same as paying on the purchase: the bill's balance goes down, a voucher is made.
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { ChevronDown, LoaderCircle } from "lucide-react";
import { AccPick, BOOKS, BooksShell, LineLink, listBox, paiseIn, rupees, S, useBooks, whoOf, WhoPick, type BooksApi, type BooksBase, type Person, type Ui } from "@/components/mobile/books-parts";
import { card, chipOf, dayOf, lab, mainBtn, money, plainBtn, small } from "@/components/mobile/gst-parts";
import { SupplierTerms } from "@/components/mobile/books-terms";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { isMoneyAcc, type Acc } from "@/lib/books-accounts";
import type { MsmeMark } from "@/lib/books-disallow";
import { isSpend, pickable } from "@/lib/books-setup";
import type { DueRow } from "@/lib/books-view";

type Cheque = { id: string; side: "in" | "out"; party: string; name: string; phone: string; acc: string; paise: number; no: string; bank: string; day: string; account: string | null; state: "waiting" | "clearing" | "bounced"; note: string };
type D = BooksBase & { main: string; accounts: Acc[]; people: { c: Person[]; s: Person[] }; suppliers: DueRow[]; salary: { party: string; name: string; paise: number }[]; loans: { id: string; name: string; left: number; emi: number; next: string }[]; cheques: Cheque[]; marks: Record<string, MsmeMark> };
type Tab = "sup" | "chq" | "loan";
type P = { d: D; ui: Ui; save: BooksApi["save"] };

function Dues() {
  const sp = useSearchParams(), router = useRouter(), x = useBooks<D>("/dues"), { d, ui, save } = x, { T, q, amp } = ui, tab: Tab = sp.get("tab") === "chq" ? "chq" : sp.get("tab") === "loan" ? "loan" : "sup";
  const TABS: [Tab, string][] = [["sup", T("Suppliers", "सप्लायर")], ["chq", T("Cheques", "Cheque")], ["loan", T("Salary and loans", "Salary और loan")]];
  return (
    <BooksShell at="dues" title={{ en: "Still to pay", hi: "देना बाक़ी" }} help="booksDues" x={x}>
      {d && (
        <>
          <div role="tablist" className="flex flex-wrap gap-2">{TABS.map(([k, v]) => <button key={k} role="tab" type="button" aria-selected={tab === k} onClick={() => router.replace(`${BOOKS}/dues?tab=${k}${amp}`, { scroll: false })} className={chipOf(tab === k)}>{v}</button>)}</div>
          {tab === "sup" && <Suppliers d={d} ui={ui} save={save} />}
          {tab === "chq" && <Cheques d={d} ui={ui} save={save} />}
          {tab === "loan" && (
            <>
              {d.salary.length + d.loans.length === 0 && <Empty text={T("No salary or loan is waiting.", "कोई salary या loan बाक़ी नहीं।")} />}
              {d.salary.length > 0 && <section className={listBox}><h2 className="px-3 pt-3 text-sm font-bold">{T("Salary to pay", "देने की salary")}</h2>{d.salary.map((s) => <LineLink key={s.party} href={`/poster/biz/salary${q}`} label={s.name || T("Staff", "Staff")} value={money(s.paise)} />)}</section>}
              {d.loans.length > 0 && <section className={listBox}><h2 className="px-3 pt-3 text-sm font-bold">{T("Loans", "Loan")}</h2>{d.loans.map((l) => <LineLink key={l.id} href={`${BOOKS}/ledger?acc=loan:${l.id}${amp}`} label={l.name} sub={l.next ? T(`EMI ${money(l.emi)} on ${dayOf(l.next, false)}`, `EMI ${money(l.emi)}, ${dayOf(l.next, true)} को`) : undefined} value={money(l.left)} />)}</section>}
              {d.write && <Link href={`${BOOKS}/setup?tab=loan${amp}`} className={plainBtn}>{T("Add a loan", "Loan जोड़ें")}</Link>}
            </>
          )}
          <div className={listBox}><LineLink href={`/poster/mobile/ledger${q}`} label={T("Customers who owe you", "जिन ग्राहकों से लेना है")} sub={T("Udhaar: whom to ask today, reminders, each customer's account", "उधार: आज किससे लेना है, याद दिलाना, हर ग्राहक का खाता")} /></div>
        </>
      )}
    </BooksShell>
  );
}
const Empty = ({ text }: { text: string }) => <p className="rounded-2xl border border-dashed border-border p-4 text-center text-sm text-muted">{text}</p>;

/* ---------------- suppliers ---------------- */

function Suppliers({ d, ui, save }: P) {
  const { T, hi } = ui, [open, setOpen] = useState(""), owe = d.suppliers.filter((s) => s.paise > 0), adv = d.suppliers.filter((s) => s.paise < 0), total = owe.reduce((a, s) => a + s.paise, 0);
  const [other, setOther] = useState(false), more = d.write && (other ? <section className={card}><h2 className="text-sm font-bold">{T("Terms with a supplier", "सप्लायर के साथ क्या तय है")}</h2><SupplierTerms people={d.people.s} marks={d.marks} ui={ui} save={save} /></section> : <button type="button" onClick={() => setOther(true)} className={plainBtn}>{T("Days of credit, micro or small enterprise", "उधार के दिन, micro / small enterprise")}</button>);
  if (!d.suppliers.length) return <><Empty text={T("Nothing is due to a supplier.", "किसी सप्लायर को कुछ देना बाक़ी नहीं।")} />{more}</>;
  return (
    <>
      {owe.length > 0 && <p className="text-sm">{T("To pay in all", "कुल देना")}: <b className="tabular-nums">{money(total)}</b></p>}
      <div className={listBox}>{owe.map((s) => {
        const on = open === s.party, late = !!s.last && s.last < d.today; return (
          <div key={s.party}>
            <button type="button" aria-expanded={on} onClick={() => setOpen(on ? "" : s.party)} className="flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left">
              <span className="min-w-0 flex-1"><span className="block break-words text-sm font-semibold">{S(s.name, hi)}</span><span className={`block text-[12px] ${late ? "font-semibold text-danger" : "text-muted"}`}>{s.last ? T(`${late ? "Was to be paid by" : "Pay by"} ${dayOf(s.last, false)}`, `${dayOf(s.last, true)} तक ${late ? "देना था" : "देना है"}`) : s.since ? T(`Oldest bill of ${dayOf(s.since, false)}`, `सबसे पुराना बिल ${dayOf(s.since, true)} का`) : s.phone}</span></span>
              <b className="shrink-0 text-sm tabular-nums">{money(s.paise)}</b><ChevronDown className={`h-4 w-4 shrink-0 text-muted ${on ? "rotate-180" : ""}`} aria-hidden />
            </button>
            {on && <OneSupplier s={s} d={d} ui={ui} save={save} />}
          </div>); })}</div>
      {adv.length > 0 && <section className={listBox}><h2 className="px-3 pt-3 text-sm font-bold">{T("Paid to them in advance", "उनके पास आपका advance")}</h2>{adv.map((s) => <LineLink key={s.party} href={`${BOOKS}/ledger?acc=suppliers&party=${encodeURIComponent(s.party)}${ui.amp}`} label={S(s.name, hi)} value={money(-s.paise)} tone="good" />)}</section>}
      {more}
    </>
  );
}
function OneSupplier({ s, d, ui, save }: P & { s: DueRow }) {
  const { T, hi, amp } = ui, [amount, setAmount] = useState(rupees(s.paise)), [day, setDay] = useState(d.today), [place, setPlace] = useState("cash"), [mode, setMode] = useState("bank"), [ref, setRef] = useState(""), [busy, setBusy] = useState(""), [note, setNote] = useState(""), [client, setClient] = useState(() => crypto.randomUUID());
  // One name for one payment: the same one again (no answer came) is written once, the next one, say the rest by UPI, gets a new name.
  const give = async () => { if (busy) return; const paise = paiseIn(amount); setBusy("give"); setNote(""); const err = await save("/dues", { action: "give", party: s.party, name: s.name.en, phone: s.phone, paise, day, acc: place, mode, ref, client_id: client }); setBusy(""); setNote(err ?? T("Paid and written.", "दे दिया, लिख भी दिया।")); if (!err) { setClient(crypto.randomUUID()); setAmount(rupees(Math.max(0, s.paise - paise))); setRef(""); } };
  return (
    <div className="space-y-3 border-t border-border bg-bg/60 p-3">
      {s.open.length > 0 && <ul className="space-y-1 text-[13px]">{s.open.map((o) => <li key={o.id} className="flex items-center justify-between gap-3"><Link href={`/poster/mobile/purchase?open=${o.id}${amp}`} className="inline-flex min-h-9 items-center underline">{o.no ? T(`Bill ${o.no}`, `बिल ${o.no}`) : T("Purchase", "ख़रीद")} · {dayOf(o.day, hi)}</Link><span className="tabular-nums">{money(o.left)}</span></li>)}</ul>}
      {d.write && (
        <>
          <div className="grid grid-cols-2 gap-2"><label className="block"><span className={lab}>{T("Paying now ₹", "अभी दे रहे हैं ₹")}</span><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className={`${small} min-h-11 w-full`} /></label><label className="block"><span className={lab}>{T("Date", "तारीख़")}</span><input type="date" value={day} min={d.free} max={d.today} onChange={(e) => setDay(e.target.value)} className={`${small} min-h-11 w-full`} /></label></div>
          <div className="flex flex-wrap gap-2">{d.accounts.filter((a) => isMoneyAcc(a.key) && !a.off).map((a) => <button key={a.key} type="button" aria-pressed={place === a.key} onClick={() => setPlace(a.key)} className={chipOf(place === a.key)}>{hi ? a.hi : a.en}</button>)}</div>
          {place !== "cash" && <div className="flex flex-wrap items-center gap-2">{([["upi", "UPI"], ["bank", "NEFT / transfer"], ["cheque", "Cheque"]] as const).map(([k, v]) => <button key={k} type="button" aria-pressed={mode === k} onClick={() => setMode(k)} className={chipOf(mode === k)}>{v}</button>)}<input aria-label={T("Cheque or UTR number", "Cheque या UTR नंबर")} placeholder={T("Cheque / UTR number", "Cheque / UTR नंबर")} value={ref} maxLength={40} onChange={(e) => setRef(e.target.value)} className={`${small} min-h-10 min-w-40 flex-1`} /></div>}
          <button type="button" disabled={!!busy || paiseIn(amount) <= 0} onClick={() => void give()} className={mainBtn}>{busy === "give" && <LoaderCircle className="h-4 w-4 animate-spin" />}{T("Write the payment", "Payment लिखें")}</button>
          <SupplierTerms party={{ key: s.party, name: s.name.en }} marks={d.marks} ui={ui} save={save} />
        </>
      )}
      {note && <p role="status" className="text-[13px] font-semibold">{note}</p>}
      <Link href={`${BOOKS}/ledger?acc=suppliers&party=${encodeURIComponent(s.party)}${amp}`} className="inline-flex min-h-9 items-center text-[13px] font-semibold text-brand-ink underline">{T("Their whole account", "इनका पूरा खाता")}</Link>
    </div>
  );
}

/* ---------------- cheques with a date ---------------- */

function Cheques({ d, ui, save }: P) {
  const { T, hi } = ui, [add, setAdd] = useState(false), [busy, setBusy] = useState(""), [note, setNote] = useState(""), [day, setDay] = useState(d.today), names = new Map(d.accounts.map((a) => [a.key, hi ? a.hi : a.en]));
  const settle = async (c: Cheque, state: "cleared" | "bounced" | "cancelled") => {
    if (busy) return; const what = `${c.name || names.get(c.acc) || ""} · ${money(c.paise)}`;
    const ask = state === "cleared" ? { title: T("Has the bank passed this cheque?", "Bank ने यह cheque पास कर दिया?"), body: T(`${what}. The money is written on ${dayOf(day, false)}.`, `${what}। पैसा ${dayOf(day, true)} को लिखा जाएगा।`), ok: T("Yes, passed", "हाँ, पास हुआ") } : state === "bounced" ? { title: T("Did this cheque bounce?", "यह cheque bounce हुआ?"), body: `${what}. ${T("No money is written.", "कोई पैसा नहीं लिखा जाएगा।")}`, ok: T("Yes, bounced", "हाँ, bounce हुआ") } : { title: T("Take this cheque off the list?", "यह cheque list से हटाएँ?"), body: what, ok: T("Yes", "हाँ") };
    if (!(await confirmSheet({ hi, danger: state !== "cleared", ...ask }))) return;
    setBusy(c.id); setNote(""); const err = await save("/dues", { action: "chequeDone", id: c.id, state, day }); setBusy(""); setNote(err ?? T("Saved.", "Save हो गया।"));
  };
  const list = (side: "in" | "out") => d.cheques.filter((c) => c.side === side), due = d.cheques.some((c) => c.state === "waiting" && c.day <= d.today);
  return (
    <>
      <p className="text-[13px] text-muted">{T("A cheque with a date counts as money only on the day the bank passes it.", "तारीख़ वाला cheque तभी पैसा गिना जाता है जब bank उसे पास करे।")}</p>
      {due && <label className="flex flex-wrap items-center gap-2 text-[13px] font-semibold text-muted">{T("Passed on", "किस दिन पास हुआ")}<input type="date" value={day} min={d.free} max={d.today} onChange={(e) => setDay(e.target.value || d.today)} className={`${small} min-h-10 text-ink`} /></label>}
      {(["in", "out"] as const).map((side) => list(side).length > 0 && (
        <section key={side} className={listBox}>
          <h2 className="px-3 pt-3 text-sm font-bold">{side === "in" ? T("Cheques you hold", "आपके पास आए cheque") : T("Cheques you gave", "आपने दिए cheque")}</h2>
          {list(side).map((c) => (
            <div key={c.id} className="space-y-2 px-3 py-2.5">
              <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="break-words text-sm font-semibold">{c.name || names.get(c.acc)}</p><p className="break-words text-[12px] text-muted">{[dayOf(c.day, hi), c.no && T(`No. ${c.no}`, `नं. ${c.no}`), c.bank, c.acc && names.get(c.acc), c.note].filter(Boolean).join(" · ")}</p>{c.state === "bounced" && <p className="text-[12px] font-semibold text-danger">{T("Bounced", "Bounce हुआ")}</p>}{c.state === "waiting" && c.day <= d.today && <p className="text-[12px] font-semibold text-amber-800">{T("Its day has come", "इसका दिन आ गया")}</p>}</div><b className="shrink-0 text-sm tabular-nums">{money(c.paise)}</b></div>
              {d.write && c.state !== "clearing" && <div className="flex flex-wrap gap-2">{c.day <= d.today && <button type="button" disabled={!!busy} onClick={() => void settle(c, "cleared")} className={plainBtn}>{busy === c.id && <LoaderCircle className="h-4 w-4 animate-spin" />}{T("Passed", "पास हुआ")}</button>}{c.state === "waiting" && c.day <= d.today && <button type="button" disabled={!!busy} onClick={() => void settle(c, "bounced")} className={plainBtn}>{T("Bounced", "Bounce हुआ")}</button>}<button type="button" disabled={!!busy} onClick={() => void settle(c, "cancelled")} className={plainBtn}>{T("Take off", "हटाएँ")}</button></div>}
            </div>))}
        </section>))}
      {!d.cheques.length && !add && <Empty text={T("No cheque is waiting.", "कोई cheque बाक़ी नहीं।")} />}
      {note && <p role="status" className="text-[13px] font-semibold">{note}</p>}
      {d.write && (add ? <AddCheque d={d} ui={ui} save={save} close={() => setAdd(false)} /> : <button type="button" onClick={() => setAdd(true)} className={mainBtn}>{T("Write down a cheque", "Cheque लिखें")}</button>)}
    </>
  );
}
function AddCheque({ d, ui, save, close }: P & { close: () => void }) {
  const { T, hi } = ui, [side, setSide] = useState<"in" | "out">("in"), [who, setWho] = useState({ party: "", name: "" }), [what, setWhat] = useState(""), [amount, setAmount] = useState(""), [day, setDay] = useState(""), [no, setNo] = useState(""), [bank, setBank] = useState(""), [account, setAccount] = useState(d.main), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const by = new Map(d.accounts.map((a) => [a.key, a])), banks = d.accounts.filter((a) => /^bank:[0-9a-f-]{36}$/.test(a.key) && !a.off);
  const go = async () => { if (busy) return; setBusy(true); setErr(""); const e = await save("/dues", { action: "cheque", side, ...whoOf(who), acc: side === "out" ? what : "", paise: paiseIn(amount), day, no, bank, account }); setBusy(false); if (e) setErr(e); else close(); };
  return (
    <form onSubmit={(e) => { e.preventDefault(); void go(); }} className={`${card} space-y-3`}>
      <div className="flex flex-wrap gap-2">{(["in", "out"] as const).map((k) => <button key={k} type="button" aria-pressed={side === k} onClick={() => { setSide(k); setWho({ party: "", name: "" }); }} className={chipOf(side === k)}>{k === "in" ? T("I got it", "मुझे मिला") : T("I gave it", "मैंने दिया")}</button>)}</div>
      <div><span className={lab}>{side === "in" ? T("From which customer?", "किस ग्राहक से?") : T("To whom?", "किसे?")}</span><WhoPick key={side} label={T("Name", "नाम")} people={side === "in" ? d.people.c : d.people.s} value={who} set={setWho} ui={ui} /></div>
      {side === "out" && <div><span className={lab}>{T("For an expense? (leave empty for a supplier's bill)", "किसी ख़र्च के लिए? (सप्लायर के बिल का हो तो ख़ाली छोड़ें)")}</span><AccPick label={T("Expense", "ख़र्च")} accs={pickable(d.accounts, d.entity).filter((a) => isSpend(by, a.key))} all first={[]} value={what} set={setWhat} ui={ui} /></div>}
      <div className="grid grid-cols-2 gap-2"><label className="block"><span className={lab}>{T("Amount ₹", "रकम ₹")}</span><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className={`${small} min-h-11 w-full`} /></label><label className="block"><span className={lab}>{T("Date on the cheque", "Cheque की तारीख़")}</span><input type="date" value={day} onChange={(e) => setDay(e.target.value)} className={`${small} min-h-11 w-full`} /></label>
        <label className="block"><span className={lab}>{T("Cheque number", "Cheque नंबर")}</span><input value={no} maxLength={20} onChange={(e) => setNo(e.target.value)} className={`${small} min-h-11 w-full`} /></label><label className="block"><span className={lab}>{T("Bank on the cheque", "Cheque किस bank का")}</span><input value={bank} maxLength={60} onChange={(e) => setBank(e.target.value)} className={`${small} min-h-11 w-full`} /></label></div>
      {banks.length > 1 && <div><span className={lab}>{side === "in" ? T("Goes into", "किस खाते में जाएगा") : T("Drawn on", "किस खाते से")}</span><div className="mt-1 flex flex-wrap gap-2">{banks.map((a) => <button key={a.key} type="button" aria-pressed={`bank:${account}` === a.key} onClick={() => setAccount(a.key.slice(5))} className={chipOf(`bank:${account}` === a.key)}>{hi ? a.hi : a.en}</button>)}</div></div>}
      {err && <p role="alert" className="text-sm font-semibold text-danger">{err}</p>}
      <div className="flex flex-wrap gap-2"><button type="submit" disabled={busy} className={mainBtn}>{busy && <LoaderCircle className="h-4 w-4 animate-spin" />}{T("Save", "Save करें")}</button><button type="button" onClick={close} className={plainBtn}>{T("Close", "बंद करें")}</button></div>
    </form>
  );
}
export default function BooksDuesPage() { return <Suspense><Dues /></Suspense>; }
