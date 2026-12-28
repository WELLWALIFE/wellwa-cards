"use client";
// The lines of the bank statement (/poster/mobile/books/bank, docs/ca-books.md). Each line says what it most likely is, one tap confirms it;
// "Something else" opens the choice by hand: a new entry, a payment that is in the books already, or not for the books. The proposals are
// lib/books-bank.ts, the writing api/mobile/books/bank.
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, ChevronDown, LoaderCircle } from "lucide-react";
import { AccPick, BOOKS, listBox, S, whoOf, WhoPick, type BooksApi, type Person, type Ui } from "@/components/mobile/books-parts";
import { chipOf, dayOf, lab, mainBtn, money, plainBtn, small, tile } from "@/components/mobile/gst-parts";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { sideOf, type Acc, type Entity } from "@/lib/books-accounts";
import type { Do, DoneView, IdeaView, MoneyView, OpenList, OpenView } from "@/lib/books-bank-view";
import { isSpend, MONEY_IN, MONEY_OUT, pickable } from "@/lib/books-setup";
import { api } from "@/lib/poster-client";

type People = { c: Person[]; s: Person[]; e: Person[] };
type Answer = { done: string[]; failed: { line: string; why: { en: string; hi: string } }[]; left?: number };
export type LineProps = { ui: Ui; accounts: Acc[]; entity: Entity; acc: string; write: boolean; send: BooksApi["send"]; load: BooksApi["load"] };

/** ₹ 1,200 with its direction in words of colour and sign: green plus came in, minus went out. */
export const Amount = ({ p }: { p: number }) => <b className={`shrink-0 text-base tabular-nums ${p > 0 ? "text-good" : ""}`}>{p > 0 ? "+" : "−"} {money(Math.abs(p))}</b>;
const Said = ({ text, r }: { text: string; r: string }) => <p className="break-words text-[12px] text-muted [overflow-wrap:anywhere]">{text || "—"}{r && !text.includes(r) ? ` · ${r}` : ""}</p>;
export const moneyWords = (m: MoneyView, hi: boolean) => { const t = S(m.title, hi); return [t, m.who !== t && m.who, dayOf(m.day, hi)].filter(Boolean).join(" · "); };

/* ---------------- lines still to settle ---------------- */

export function OpenLines({ list, p, show, setShow, more }: { list: OpenList; p: LineProps; show: "all" | "sure" | "ask"; setShow: (s: "all" | "sure" | "ask") => void; more: (() => void) | null }) {
  const { ui, acc, send, load } = p, { T, hi } = ui, [gone, setGone] = useState<string[]>([]), [run, setRun] = useState(""), [note, setNote] = useState(""), [people, setPeople] = useState<People | null>(null), timer = useRef<ReturnType<typeof setTimeout> | null>(null), asked = useRef(false);
  const { same, new: fresh, pair, cheque } = list.sure, n = same + fresh + pair + cheque, rows = list.rows.filter((l) => !gone.includes(l.id));
  // The books are read again a moment after the last tap, so that the next line can be settled meanwhile.
  const soon = useCallback(() => { if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => void load(), 900); }, [load]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const settled = useCallback((ids: string[]) => { setGone((g) => [...g, ...ids]); soon(); }, [soon]);
  const needPeople = useCallback(() => { if (asked.current) return; asked.current = true; void api<{ people?: People }>(`/api/mobile/books?view=new${ui.amp}`).then((r) => { if (r.ok && r.data.people) setPeople(r.data.people); else asked.current = false; }).catch(() => { asked.current = false; }); }, [ui.amp]);
  const all = async () => {
    const parts = [same && T(`${same} are in your books already.`, `${same} पहले से आपके हिसाब में हैं।`), fresh && T(`${fresh} are new: bank charges, interest, cash, or like the last time.`, `${fresh} नई हैं: bank charges, ब्याज, नक़द, या पिछली बार जैसी।`), pair && T(`${pair} went out and came back.`, `${pair} जाकर वापस आ गईं।`), cheque && T(`${cheque} are cheques you wrote down.`, `${cheque} आपके लिखे cheque हैं।`)].filter(Boolean).join(" ");
    if (run || !(await confirmSheet({ hi, title: T(`Confirm ${n} lines together?`, `${n} lines एक साथ पक्की करें?`), body: `${parts} ${T("Each one can be taken back later, under Done.", "बाद में हर एक को \"हो गई\" से वापस ले सकते हैं।")}`, ok: T("Yes, confirm", "हाँ, पक्की करें") }))) return;
    setNote(""); let done = 0; const bad: string[] = []; let why = "";
    for (;;) {
      setRun(done ? T(`${done} of ${n} …`, `${n} में से ${done} …`) : "…"); const r = await send<Answer>("/bank", { action: "sure", acc, not: bad }); if (!r.ok) { why = r.err; break; }
      done += r.data.done.length; for (const f of r.data.failed) { bad.push(f.line); why = S(f.why, hi); } if (!r.data.left || (!r.data.done.length && !r.data.failed.length)) break;
    }
    setRun(""); setNote([done ? T(`${done} lines are settled.`, `${done} lines तय हो गईं।`) : "", why].filter(Boolean).join(" ")); await load();
  };
  if (!list.total) return <><Status note={note} /><p className="rounded-2xl border border-dashed border-border p-4 text-center text-sm text-muted">{T("Every line is settled.", "हर line तय हो चुकी है।")}</p></>;
  return (
    <>
      {p.write && n > 0 && <button type="button" disabled={!!run} onClick={() => void all()} className={`${mainBtn} w-full sm:w-auto`}>{run ? <><LoaderCircle className="h-4 w-4 animate-spin" /> {run}</> : <><Check className="h-4 w-4" aria-hidden /> {T(`Confirm the ${n} clear ones together`, `${n} साफ़ lines एक साथ पक्की करें`)}</>}</button>}
      <Status note={note} />
      {(show !== "all" || (n > 0 && list.ask > 0)) && <div className="flex flex-wrap gap-2">{([["all", T(`All ${list.total}`, `सब ${list.total}`)], ["sure", T(`Clear ${n}`, `साफ़ ${n}`)], ["ask", T(`Yours to say ${list.ask}`, `आप बताएँ ${list.ask}`)]] as const).map(([k, v]) => <button key={k} type="button" aria-pressed={show === k} onClick={() => setShow(k)} className={chipOf(show === k)}>{v}</button>)}</div>}
      {rows.length === 0 && <p className="text-sm text-muted">{T("Nothing in this list.", "इस list में कुछ नहीं है।")}</p>}
      <ul className="space-y-2">{rows.map((l) => <OneLine key={l.id} l={l} p={p} settled={settled} people={people} needPeople={needPeople} />)}</ul>
      {more && list.rows.length < (show === "all" ? list.total : show === "sure" ? n : list.ask) && <button type="button" onClick={more} className={`${plainBtn} w-full justify-center`}>{T("Show more", "और दिखाएँ")}</button>}
    </>
  );
}
const Status = ({ note }: { note: string }) => (note ? <p role="status" className="text-sm font-semibold">{note}</p> : null);

function OneLine({ l, p, settled, people, needPeople }: { l: OpenView; p: LineProps; settled: (ids: string[]) => void; people: People | null; needPeople: () => void }) {
  const { ui, write, send, accounts } = p, { T, hi } = ui, [other, setOther] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState(""), i = l.idea;
  const go = async (d: Omit<Do, "line">) => { if (busy) return; setBusy(true); setErr(""); const r = await send<Answer>("/bank", { action: "do", items: [{ line: l.id, ...d }] }); setBusy(false); if (r.ok) settled(r.data.done); else setErr(r.err); };
  const yes = () => { if (!i) return; void go(i.k === "same" ? { same: i.ids, ...(i.gap ? { rest: i.gap < 0 === l.paise > 0 ? "charges" : "suspense" } : {}) } : i.k === "cheque" ? { cheque: i.id } : i.k === "pair" ? { skip: true, pair: i.id } : { make: { acc: i.acc, party: i.party, name: i.name, phone: i.phone, note: "", bill: i.bill?.id ?? "" } }); };
  return (
    <li className={`${tile} space-y-2`}>
      <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-[13px] font-semibold">{dayOf(l.day, hi)}</p><Said text={l.text} r={l.ref} /></div><Amount p={l.paise} /></div>
      {l.lost && <p className="text-[12px] font-semibold text-amber-800">{T("The entry it was tied to has been cancelled or changed.", "जिस entry से यह जुड़ी थी, वह रद्द हो गई या बदल गई।")}</p>}
      {l.held && <p className="text-[12px] font-semibold text-amber-800">{T("This month is locked. Tie the line to an entry that is there already, or have the month opened again.", "यह महीना lock है। Line को पहले से लिखी entry से जोड़ें, या महीना दोबारा खुलवाएँ।")}</p>}
      {i && <div className="rounded-xl bg-bg px-3 py-2 text-sm"><IdeaWords i={i} paise={l.paise} ui={ui} accounts={accounts} /></div>}
      {err && <p role="alert" className="text-[13px] font-semibold text-danger">{err}</p>}
      {write && !other && <div className="flex flex-wrap gap-2">
        {i && !l.held && <button type="button" disabled={busy} onClick={yes} className={i.sure ? mainBtn : `${plainBtn} min-h-11 border-brand text-brand-ink`}>{busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" aria-hidden />} {i.k === "new" ? T("Yes, write it", "हाँ, लिखें") : T("Yes, that is it", "हाँ, यही है")}</button>}
        <button type="button" disabled={busy} onClick={() => { setOther(true); needPeople(); }} className={`${plainBtn} min-h-11`}>{i ? T("Something else", "कुछ और है") : T("Say what it is", "बताएँ यह क्या है")}</button>
      </div>}
      {other && <ByHand l={l} p={p} people={people} busy={busy} go={go} close={() => setOther(false)} />}
    </li>
  );
}
function IdeaWords({ i, paise, ui, accounts }: { i: IdeaView; paise: number; ui: Ui; accounts: Acc[] }) {
  const { T, hi } = ui, name = (k: string) => { const a = accounts.find((x) => x.key === k); return a ? (hi ? a.hi : a.en) : k; }, out = paise < 0;
  if (i.k === "pair") return <>{out ? T(`Came back on ${dayOf(i.day, false)}. Both lines stay out of the books.`, `${dayOf(i.day, true)} को वापस आ गया। दोनों lines हिसाब से बाहर रहेंगी।`) : T(`This went out on ${dayOf(i.day, false)} and came back. Both lines stay out of the books.`, `यह ${dayOf(i.day, true)} को गया था और वापस आ गया। दोनों lines हिसाब से बाहर रहेंगी।`)}</>;
  if (i.k === "cheque") return <>{T("The cheque has passed", "Cheque पास हुआ")}: <b>{[i.name, i.no && T(`No. ${i.no}`, `नं. ${i.no}`), dayOf(i.day, hi)].filter(Boolean).join(" · ")}</b></>;
  if (i.k === "new") return (
    <>
      <span className="text-muted">{i.from === "rule" ? T("Like the last time", "पिछली बार जैसा") : T("New in the books", "हिसाब में नई")}: </span><b>{i.acc === "cash" ? (out ? T("Cash taken from the bank", "Bank से नक़द निकाला") : T("Cash put into the bank", "Bank में नक़द जमा किया")) : i.acc.startsWith("bank:") ? (out ? T(`Sent to ${name(i.acc)}`, `${name(i.acc)} में भेजा`) : T(`Came from ${name(i.acc)}`, `${name(i.acc)} से आया`)) : name(i.acc)}{i.name ? ` · ${i.name}` : ""}</b>
      {i.bill && <span> · {i.acc === "suppliers" ? T(`for bill ${i.bill.no}`, `बिल ${i.bill.no} का`) : T(`on bill ${i.bill.no}`, `बिल ${i.bill.no} का`)}</span>}
      {i.interest !== undefined && <span className="block text-[12px] text-muted">{T(`Interest ${money(i.interest)}, off the loan ${money(Math.abs(paise) - i.interest)}`, `ब्याज ${money(i.interest)}, loan में से ${money(Math.abs(paise) - i.interest)}`)}</span>}
    </>
  );
  const one = i.rows[0], sum = Math.abs(paise) + (out ? i.gap : -i.gap), less = i.gap < 0 === paise > 0;
  return (
    <>
      <span className="text-muted">{T("In your books", "आपके हिसाब में")}: </span>
      {i.ids.length === 1 && one ? <b>{moneyWords(one, hi)}</b> : (
        <details className="inline"><summary className="inline cursor-pointer font-bold underline decoration-dotted">{T(`${i.ids.length} payments, together ${money(sum)}`, `${i.ids.length} payment, कुल ${money(sum)}`)}</summary><ul className="mt-1 space-y-0.5 text-[13px]">{i.rows.map((m) => <li key={m.id} className="flex justify-between gap-3"><span className="min-w-0 break-words">{moneyWords(m, hi)}</span><span className="shrink-0 tabular-nums">{money(Math.abs(m.p))}</span></li>)}{i.ids.length > i.rows.length && <li>…</li>}</ul></details>)}
      {i.gap !== 0 && <span className="block text-[12px]">{less ? T(`${money(Math.abs(i.gap))} less came: written as ${name("charges")}.`, `${money(Math.abs(i.gap))} कम आया: ${name("charges")} में लिखा जाएगा।`) : T(`${money(Math.abs(i.gap))} more: kept under ${name("suspense")}.`, `${money(Math.abs(i.gap))} ज़्यादा: ${name("suspense")} में रहेगा।`)}</span>}
    </>
  );
}

/* ---------------- saying what it is ---------------- */

type How = "new" | "same" | "skip";
function ByHand({ l, p, people, busy, go, close }: { l: OpenView; p: LineProps; people: People | null; busy: boolean; go: (d: Omit<Do, "line">) => Promise<void>; close: () => void }) {
  const { ui, accounts, entity, acc: bank } = p, { T } = ui, [how, setHow] = useState<How>("new"), [what, setWhat] = useState(""), [who, setWho] = useState({ party: "", name: "" }), [note, setNote] = useState(""), out = l.paise < 0, side = sideOf(what), by = new Map(accounts.map((a) => [a.key, a]));
  const wait = busy && <LoaderCircle className="h-4 w-4 animate-spin" />, others = pickable(accounts, entity).filter((a) => a.key !== `bank:${bank}` && !["online", "emi", "stock", "sales", "services", "sales_ret", "purchases", "purchases_ret", "salary"].includes(a.key) && a.g !== "gst" && !a.key.startsWith("asset:"));
  const HOW: [How, string][] = [["new", T("New entry", "नई entry")], ["same", T("In the books", "हिसाब में है")], ["skip", T("Leave out", "बाहर रखें")]];
  return (
    <div className="space-y-3 rounded-xl border border-border p-3">
      <div className="flex flex-wrap gap-2">{HOW.map(([k, v]) => <button key={k} type="button" aria-pressed={how === k} onClick={() => setHow(k)} className={chipOf(how === k)}>{v}</button>)}</div>
      {how === "new" && (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); const w = side ? whoOf(who) as { party?: string; name: string; phone?: string } : null; void go({ make: { acc: what, party: w?.party ?? "", name: w?.name ?? "", phone: w?.phone ?? (side ? people?.[side].find((x) => x.key === who.party)?.phone ?? "" : ""), note, bill: "" } }); }}>
          <div><span className={lab}>{out ? T("What was it for?", "किस बात के लिए गया?") : T("What is this money?", "यह किस बात का पैसा है?")}</span><AccPick label={T("What for", "किस लिए")} accs={others} first={["cash", ...(out ? ["suppliers", "drawings", ...MONEY_OUT] : ["customers", ...MONEY_IN])].filter((k, i, a) => a.indexOf(k) === i && others.some((o) => o.key === k))} all value={what} set={setWhat} ui={ui} /></div>
          {side && <div><span className={lab}>{side === "c" ? T("Which customer?", "कौन सा ग्राहक?") : side === "s" ? T("Which supplier?", "कौन सा सप्लायर?") : T("Who?", "कौन?")}</span><WhoPick key={side} label={T("Who", "कौन")} people={people?.[side] ?? []} value={who} set={setWho} ui={ui} /></div>}
          {what === "customers" && !out && <p className="text-[12px] text-muted">{T("It goes on their open bills, the oldest first. What is over stays as an advance.", "यह उनके बाक़ी बिलों पर चढ़ेगा, पुराना पहले। बचा हुआ advance रहेगा।")}</p>}
          {what === "suppliers" && out && <p className="text-[12px] text-muted">{T("It goes on their unpaid bills, the oldest first. What is over stays as an advance with them.", "यह उनके बाक़ी बिलों पर चढ़ेगा, पुराना पहले। बचा हुआ उनके पास advance रहेगा।")}</p>}
          {out && what && isSpend(by, what) && <p className="text-[12px] text-muted">{T("It is written in Expenses, and stands here by itself.", "यह ख़र्चे में लिखा जाएगा और यहाँ अपने आप दिखेगा।")}</p>}
          <label className="block"><span className={lab}>{T("Note (if any)", "Note (हो तो)")}</span><input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} className={`${small} min-h-11 w-full`} /></label>
          {l.mem && what && <p className="text-[12px] text-muted">{T("The next line like this one will be proposed the same way.", "अगली बार ऐसी line आए तो यही सुझाव मिलेगा।")}</p>}
          <div className="flex flex-wrap gap-2"><button type="submit" disabled={busy || !what || (!!side && !who.party && !who.name.trim())} className={mainBtn}>{wait}{T("Write it", "लिखें")}</button><button type="button" onClick={close} className={`${plainBtn} min-h-11`}>{T("Close", "बंद करें")}</button></div>
        </form>
      )}
      {how === "same" && <Choose l={l} p={p} busy={busy} go={go} close={close} accs={others} />}
      {how === "skip" && <><p className="text-[13px]">{T("For a line that has nothing to do with the business and shall not be in the books. It then stays as a difference between the bank and the books. Your own spending belongs under \"New entry\" → drawings.", "ऐसी line जिसका कारोबार से लेना-देना नहीं और जो हिसाब में नहीं चाहिए। फिर यह bank और हिसाब के बीच फ़र्क़ में दिखती रहेगी। अपना निजी ख़र्च \"नई entry\" → drawings में डालें।")}</p>
        <div className="flex flex-wrap gap-2"><button type="button" disabled={busy} onClick={() => void go({ skip: true })} className={mainBtn}>{wait}{T("Leave it out", "बाहर रखें")}</button><button type="button" onClick={close} className={`${plainBtn} min-h-11`}>{T("Close", "बंद करें")}</button></div></>}
    </div>
  );
}
/** Ticking what it is among the payments of the books. */
function Choose({ l, p, busy, go, close, accs }: { l: OpenView; p: LineProps; busy: boolean; go: (d: Omit<Do, "line">) => Promise<void>; close: () => void; accs: Acc[] }) {
  const { ui } = p, { T, hi, amp } = ui, [rows, setRows] = useState<MoneyView[] | null>(null), [on, setOn] = useState<string[]>([]), [rest, setRest] = useState(""), [err, setErr] = useState("");
  useEffect(() => { let live = true; void api<{ rows?: MoneyView[]; error?: string; hi?: string }>(`/api/mobile/books/bank?view=line&id=${l.id}${amp}`, { fresh: true }).then((r) => { if (!live) return; if (r.ok) setRows(r.data.rows ?? []); else setErr((hi && r.data.hi) || r.data.error || ""); }).catch(() => { if (live) setErr(hi ? "इंटरनेट नहीं है।" : "No internet."); }); return () => { live = false; }; }, [l.id, amp, hi]);
  const sum = (rows ?? []).filter((r) => on.includes(r.id)).reduce((a, r) => a + r.p, 0), gap = l.paise - sum, part = on.length > 0 && Math.abs(sum) > Math.abs(l.paise);
  if (err) return <p role="alert" className="text-[13px] font-semibold text-danger">{err}</p>; if (!rows) return <LoaderCircle className="mx-auto h-5 w-5 animate-spin text-muted" />;
  return (
    <div className="space-y-3">
      {rows.length === 0 ? <p className="text-[13px] text-muted">{T("Nothing in the books fits this line.", "हिसाब में इस line जैसा कुछ नहीं है।")}</p> : <p className="text-[13px] text-muted">{T("Tick what this line is. Several payments may have come as one sum.", "यह line जो है उस पर tick करें। कई payment एक साथ एक रकम में आए हो सकते हैं।")}</p>}
      {rows.length > 0 && <ul className={`${listBox} max-h-80 overflow-y-auto`}>{rows.map((r) => <li key={r.id}><label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-1.5 text-[13px]"><input type="checkbox" checked={on.includes(r.id)} onChange={(e) => { setRest(""); setOn(e.target.checked ? [...on, r.id] : on.filter((x) => x !== r.id)); }} className="h-5 w-5 shrink-0" /><span className="min-w-0 flex-1 break-words">{moneyWords(r, hi)}{r.how === "guess" && <span className="block text-[12px] text-amber-800">{T("how it was paid is not written", "कैसे दिया गया, लिखा नहीं है")}</span>}</span><span className="shrink-0 font-semibold tabular-nums">{money(Math.abs(r.p))}</span></label></li>)}</ul>}
      {on.length > 0 && gap !== 0 && (
        <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-[13px] text-amber-900">
          <p><b>{T(`Ticked ${money(Math.abs(sum))}: ${money(Math.abs(gap))} ${part ? "more" : "less"} than the line.`, `Tick किया ${money(Math.abs(sum))}: line से ${money(Math.abs(gap))} ${part ? "ज़्यादा" : "कम"}।`)}</b> {T("Where does the difference belong?", "यह फ़र्क़ किस बात का है?")}</p>
          {part && <button type="button" aria-pressed={rest === "more"} onClick={() => setRest("more")} className={chipOf(rest === "more")}>{T("The rest comes in another line", "बाक़ी किसी और line में आएगा")}</button>}
          <AccPick label={T("The difference", "फ़र्क़")} accs={accs.filter((a) => !sideOf(a.key))} first={["charges", "interest", "discount_ok", "discount_in", "other_income", "suspense"].filter((k) => accs.some((a) => a.key === k))} all value={rest === "more" ? "" : rest} set={setRest} ui={ui} />
        </div>
      )}
      <div className="flex flex-wrap gap-2"><button type="button" disabled={busy || !on.length || (gap !== 0 && !rest)} onClick={() => void go({ same: on, rest })} className={mainBtn}>{busy && <LoaderCircle className="h-4 w-4 animate-spin" />}{T("That is it", "यही है")}</button><button type="button" onClick={close} className={`${plainBtn} min-h-11`}>{T("Close", "बंद करें")}</button></div>
    </div>
  );
}

/* ---------------- settled lines ---------------- */

export function DoneLines({ done, p, more }: { done: { total: number; rows: DoneView[] }; p: LineProps; more: (() => void) | null }) {
  const { ui, write, send, load } = p, { T, hi, amp } = ui, [busy, setBusy] = useState(""), [note, setNote] = useState<{ id: string; text: string }>({ id: "", text: "" });
  const undo = async (l: DoneView) => {
    if (busy || !(await confirmSheet({ hi, title: T("Take this line back?", "यह line वापस लें?"), body: T("What was written from it is removed again, and the line stands under To settle.", "इससे जो लिखा गया था वह हट जाएगा और line फिर \"तय करनी है\" में आ जाएगी।"), ok: T("Yes, take it back", "हाँ, वापस लें") }))) return;
    setBusy(l.id); const r = await send("/bank", { action: "undo", id: l.id }); setBusy(""); setNote({ id: l.id, text: r.ok ? "" : r.err }); if (r.ok) await load();
  };
  if (!done.total) return <p className="rounded-2xl border border-dashed border-border p-4 text-center text-sm text-muted">{T("No line is settled yet.", "अभी कोई line तय नहीं हुई।")}</p>;
  return (
    <>
      <ul className="space-y-2">{done.rows.map((l) => (
        <li key={l.id} className={`${tile} space-y-1.5`}>
          <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-[13px] font-semibold">{dayOf(l.day, hi)}</p><Said text={l.text} r={l.ref} /></div><Amount p={l.paise} /></div>
          {l.state === "skip" ? <p className="text-[13px] text-muted">{l.pair ? T(`Went out and came back (${dayOf(l.pair, false)}): not in the books.`, `जाकर वापस आया (${dayOf(l.pair, true)}): हिसाब में नहीं।`) : T("Left out of the books.", "हिसाब से बाहर रखी।")}</p>
            : <ul className="space-y-0.5 text-[13px]">{l.is.slice(0, 6).map((m) => <li key={m.id}><Link href={`${BOOKS}/entry?id=${encodeURIComponent(m.id)}${amp}`} className="inline-flex min-h-8 flex-wrap items-center gap-x-2 underline decoration-dotted"><span>{moneyWords(m, hi)}</span>{l.is.length > 1 && <span className="tabular-nums text-muted">{money(m.p)}</span>}</Link></li>)}{l.is.length > 6 && <li className="text-muted">{T(`and ${l.is.length - 6} more`, `और ${l.is.length - 6}`)}</li>}</ul>}
          <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-[12px] text-muted">{l.by}</span>{write && <button type="button" disabled={!!busy} onClick={() => void undo(l)} className={plainBtn}>{busy === l.id && <LoaderCircle className="h-4 w-4 animate-spin" />}{T("Take back", "वापस लें")}</button>}</div>
          {note.id === l.id && note.text && <p role="alert" className="text-[13px] font-semibold text-danger">{note.text}</p>}
        </li>))}</ul>
      {more && done.rows.length < done.total && <button type="button" onClick={more} className={`${plainBtn} w-full justify-center`}><ChevronDown className="h-4 w-4" aria-hidden /> {T("Show more", "और दिखाएँ")}</button>}
    </>
  );
}
