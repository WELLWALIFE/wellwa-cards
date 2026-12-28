"use client";
// Paying the tax in, on the TDS page of the books (docs/ca-books.md): what is still to be deposited, "I deposited it" with the numbers of
// the receipt, and the challans that are written. The money itself is paid by the owner on the department's site.
import Link from "next/link";
import { useState } from "react";
import { BOOKS, listBox, paiseIn, rupees, type BooksApi, type Ui } from "@/components/mobile/books-parts";
import { box, Empty, Field, Fold, Hint, moreBtn, Note, Spin, useRun, type Run, type WithMoney } from "@/components/mobile/books-tds-parts";
import { chipOf, dayOf, lab, mainBtn, money, plainBtn } from "@/components/mobile/gst-parts";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { interestOf } from "@/lib/books-tds-dates";
import type { ChallanView, Loose, OwedView } from "@/lib/books-tds-view";

export const PORTAL = "https://www.incometax.gov.in/";
export const monthName = (m: string, hi: boolean) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString(hi ? "hi-IN" : "en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
const formName = (f: string, ui: Ui) => (f === "143" ? "TCS" : f === "138" ? ui.T("TDS on salaries", "Salary का TDS") : f === "141" ? ui.T("TDS with Form 141", "Form 141 वाला TDS") : "TDS");
export const owedTitle = (o: OwedView, ui: Ui) => `${formName(o.form, ui)} · ${monthName(o.month, ui.hi)}${o.co ? ui.T(" · companies", " · company वाले") : ""}`;
const owedSub = (o: OwedView, ui: Ui) => {
  const i = o.interest ? money(o.interest) : ""; return o.late ? ui.T(`Was to be deposited by ${dayOf(o.due, false)}${i ? `; interest until today ${i}` : ""}`, `${dayOf(o.due, true)} तक जमा करना था${i ? `; आज तक ब्याज ${i}` : ""}`) : ui.T(`Deposit by ${dayOf(o.due, false)}${i ? `, with interest ${i}` : ""}`, `${dayOf(o.due, true)} तक जमा करें${i ? `, ब्याज ${i} के साथ` : ""}`);
};
const onlyDigits = (s: string, n: number) => s.replace(/\D/g, "").slice(0, n);
type Row = OwedView["rows"][number];

/** Rows with a tick, by month. */
function Rows({ groups, on, set, ui, single }: { groups: OwedView[]; on: string[]; set: (ids: string[]) => void; ui: Ui; /** the only row there is: nothing to tick */ single: boolean }) {
  return <ul className="divide-y divide-border rounded-xl border border-border bg-surface">{groups.flatMap((o) => o.rows.map((c) => <li key={c.id}><label className="flex min-h-10 items-center gap-2 px-2 py-1 text-[13px]">{!single && <input type="checkbox" checked={on.includes(c.id)} onChange={(e) => set(e.target.checked ? [...on, c.id] : on.filter((k) => k !== c.id))} className="h-4 w-4 shrink-0" />}<span className="min-w-0 flex-1 break-words">{c.name} <span className="text-muted">· {dayOf(c.day, ui.hi)}{c.cut_day.slice(0, 7) !== c.day.slice(0, 7) && ui.T(`, kept back ${dayOf(c.cut_day, false)}`, `, TDS काटा ${dayOf(c.cut_day, true)}`)}</span></span><span className="shrink-0 tabular-nums">{money(c.tax)}</span></label></li>))}</ul>;
}
/** One deposit. `groups`: everything that can stand on one challan, `first` = what is ticked at the start; `loose`: money that stands in the books already. */
function ChallanForm({ groups, first, d, ui, r, loose }: { groups: OwedView[]; first: string[]; d: WithMoney; ui: Ui; r: Run; loose?: Loose }) {
  const { T, hi } = ui, form = groups[0].form, [on, setOn] = useState<string[]>(() => groups.filter((g) => first.includes(g.key)).flatMap((g) => g.rows.map((c) => c.id))), [others, setOthers] = useState(false), [day, setDay] = useState(loose?.day ?? d.today), [acc, setAcc] = useState(() => d.accounts.find((a) => a.key.startsWith("bank:"))?.key ?? "cash");
  const [tax, setTax] = useState<string | null>(null), [late, setLate] = useState<string | null>(null), [fee, setFee] = useState(""), [bsr, setBsr] = useState(""), [serial, setSerial] = useState(""), [notice, setNotice] = useState(false), [client, setClient] = useState(() => crypto.randomUUID());
  const rows = groups.flatMap((g) => g.rows), ticked: Row[] = rows.filter((c) => on.includes(c.id)), need = ticked.reduce((a, c) => a + c.tax, 0), fees = paiseIn(fee), left = loose ? Math.max(0, loose.paise - need - fees) : 0, interest = late !== null ? paiseIn(late) : loose ? left : interestOf(ticked.map((c) => ({ ...c, form })), day), all = loose ? loose.paise - interest - fees : tax === null ? need : paiseIn(tax), near = groups.filter((g) => first.includes(g.key)), far = groups.filter((g) => !first.includes(g.key));
  // One name for one deposit. When a part of the month was ticked, the form stays for the rest: that is another challan.
  const go = async () => { if (await r.run("challan", { action: "challan", covers: on, day, tax: all, interest, fee: fees, bsr, serial, minor: notice ? "400" : "200", client_id: client, ...(loose ? { entry: loose.id } : { acc }) }, bsr && serial ? T("The deposit is written.", "जमा किया हुआ लिख लिया।") : T("The deposit is written. Add the BSR code and the challan number when the receipt comes.", "जमा किया हुआ लिख लिया। रसीद आने पर BSR code और challan नंबर भी लिखें।"))) { setClient(crypto.randomUUID()); setTax(null); setLate(null); setFee(""); setSerial(""); } };
  return (
    <div className="space-y-3">
      {near.length > 0 && <Rows groups={near} on={on} set={setOn} ui={ui} single={rows.length === 1} />}
      {far.length > 0 && (near.length > 0 && !others ? <button type="button" onClick={() => setOthers(true)} className="min-h-9 text-[13px] font-semibold text-brand-ink underline">{T("Another month was in the same challan", "इसी challan में दूसरा महीना भी था")}</button> : <Rows groups={far} on={on} set={setOn} ui={ui} single={false} />)}
      {!loose && <Hint>{form === "141" ? T("This tax is paid together with Form 141 on the Income-tax site. No TAN is needed.", "यह tax Income-tax की site पर Form 141 के साथ ही भरा जाता है। TAN नहीं चाहिए।") : T("Pay it on the Income-tax site under “e-Pay Tax”, signed in with your TAN. Then write here what the receipt says.", "Income-tax की site पर TAN से login करके “e-Pay Tax” से भरें। फिर रसीद में जो लिखा है वह यहाँ लिखें।")} <a href={PORTAL} target="_blank" rel="noreferrer" className="font-semibold text-brand-ink underline">incometax.gov.in</a></Hint>}
      <div className="grid grid-cols-2 gap-2">
        {!loose && <Field ui={ui} label={T("Deposited on", "किस दिन जमा किया")}><input type="date" value={day} max={d.today} onChange={(e) => setDay(e.target.value || d.today)} className={box} /></Field>}
        {!loose && <Field ui={ui} label={T("Tax on the challan ₹", "Challan में tax ₹")}><input inputMode="decimal" value={tax ?? rupees(need)} onChange={(e) => setTax(e.target.value)} className={box} /></Field>}
        <Field ui={ui} label={T("Interest ₹", "ब्याज ₹")} tip={{ en: "1 % a month when the tax was kept back late, 1.5 % a month when it is deposited late; every calendar month that was touched counts. Worked out for the day you typed.", hi: "देर से काटा तो 1% महीना, देर से जमा किया तो 1.5% महीना; जो महीना छू गया वह पूरा गिना जाता है। आपकी लिखी तारीख़ के हिसाब से निकाला है।" }}><input inputMode="decimal" value={late ?? rupees(interest)} placeholder="0" onChange={(e) => setLate(e.target.value)} className={box} /></Field>
        <Field ui={ui} label={T("Late fee ₹", "Late fee ₹")} tip={{ en: "₹200 a day for a statement that is filed late, never more than its tax. Leave it empty if there was none.", hi: "Statement देर से file करने पर ₹200 रोज़, पर उसके tax से ज़्यादा नहीं। न हो तो ख़ाली छोड़ें।" }}><input inputMode="decimal" value={fee} placeholder="0" onChange={(e) => setFee(e.target.value)} className={box} /></Field>
        <Field ui={ui} label="BSR code" tip={{ en: "7 digits on the receipt: the bank's branch. It can be written later.", hi: "रसीद पर 7 अंक: bank की branch। बाद में भी लिख सकते हैं।" }}><input inputMode="numeric" value={bsr} onChange={(e) => setBsr(onlyDigits(e.target.value, 7))} className={box} /></Field>
        <Field ui={ui} label={T("Challan number", "Challan नंबर")}><input inputMode="numeric" value={serial} onChange={(e) => setSerial(onlyDigits(e.target.value, 5))} className={box} /></Field>
      </div>
      {!loose && <div><span className={lab}>{T("Paid from", "किस खाते से")}</span><div className="mt-1 flex flex-wrap gap-2">{d.accounts.map((a) => <button key={a.key} type="button" aria-pressed={acc === a.key} onClick={() => setAcc(a.key)} className={chipOf(acc === a.key)}>{hi ? a.hi : a.en}</button>)}</div></div>}
      <label className="flex min-h-9 items-center gap-2 text-[13px]"><input type="checkbox" checked={notice} onChange={(e) => setNotice(e.target.checked)} className="h-4 w-4" />{T("The department had asked for it by a notice", "Department ने notice भेजकर माँगा था")}</label>
      {loose && need > loose.paise && <Hint>{T(`Only ${money(loose.paise)} stands there. Tick fewer lines.`, `वहाँ सिर्फ़ ${money(loose.paise)} है। कम lines चुनें।`)}</Hint>}
      <button type="button" disabled={!!r.busy || !on.length || all < need} onClick={() => void go()} className={mainBtn}><Spin on={r.busy === "challan"} />{loose ? T(`It was for this tax: ${money(need)}`, `यह इसी tax का था: ${money(need)}`) : T(`I deposited ${money(all + interest + fees)}`, `${money(all + interest + fees)} जमा कर दिए`)}</button>
    </div>
  );
}
/** What can stand on one challan with this: the same form, and companies apart from others. */
const mates = (owed: OwedView[], o: OwedView) => owed.filter((x) => x.form === o.form && x.co === o.co);
export function OwedList({ owed, d, ui, r, open, flip }: { owed: OwedView[]; d: WithMoney; ui: Ui; r: Run; open: string; flip: (k: string) => void }) {
  return <>{owed.map((o) => { const k = `owed ${o.key}`; return <Fold key={k} on={open === k} flip={() => flip(k)} label={owedTitle(o, ui)} sub={owedSub(o, ui)} tone={o.late ? "danger" : undefined} value={money(o.tax)}>{d.write ? <ChallanForm groups={mates(owed, o)} first={[o.key]} d={d} ui={ui} r={r} /> : <ul className="text-[13px]">{o.rows.map((c) => <li key={c.id} className="flex justify-between gap-3"><span>{c.name}</span><span className="tabular-nums">{money(c.tax)}</span></li>)}</ul>}</Fold>; })}</>;
}
/** Money that was entered as paid to the tax office: whose tax was it? */
export function LooseForm({ l, owed, d, ui, r }: { l: Loose; owed: OwedView[]; d: WithMoney; ui: Ui; r: Run }) {
  const { T } = ui, sets = [...new Map(owed.filter((o) => (o.form === "143") === l.tcs).map((o) => [`${o.form}${o.co}`, o])).values()], fits = (o: OwedView) => o.tax === l.paise || o.tax + o.interest === l.paise, best = sets.find((s) => mates(owed, s).some(fits)) ?? sets[0], [at, setAt] = useState(best?.key ?? ""), set = sets.find((s) => s.key === at) ?? best;
  if (!set) return <Hint>{T("No TDS is waiting to be deposited. First write down from whom it was kept back; then come back here.", "जमा करने को कोई TDS बाक़ी नहीं है। पहले लिखें कि TDS किसका काटा; फिर यहाँ आएँ।")}</Hint>;
  const groups = mates(owed, set), hit = groups.filter(fits); return (
    <div className="space-y-3">
      {sets.length > 1 && <div className="flex flex-wrap gap-2">{sets.map((s) => <button key={s.key} type="button" aria-pressed={s.key === set.key} onClick={() => setAt(s.key)} className={chipOf(s.key === set.key)}>{formName(s.form, ui)}{s.co ? T(" · companies", " · company वाले") : ""}</button>)}</div>}
      <ChallanForm key={set.key} groups={groups} first={(hit.length ? hit.slice(0, 1) : groups).map((g) => g.key)} d={d} ui={ui} r={r} loose={l} />
    </div>
  );
}

/* ---------------- the challans that are written ---------------- */

type D = WithMoney & { challans: ChallanView[]; owed: OwedView[] };
export function ChallansTab({ d, ui, save }: { d: D; ui: Ui; save: BooksApi["save"] }) {
  const { T, hi } = ui, r = useRun(save), [open, setOpen] = useState(""), flip = (k: string) => setOpen(open === k ? "" : k), full = (c: ChallanView) => !!c.bsr && !!c.serial;
  return (
    <>
      <Note r={r} />
      {d.owed.length > 0 && <section className={listBox}><h2 className="px-3 pt-3 text-sm font-bold">{T("Still to be deposited", "अभी जमा करना है")}</h2><OwedList owed={d.owed} d={d} ui={ui} r={r} open={open} flip={flip} /></section>}
      {!d.challans.length ? <Empty>{T("No deposit is written yet.", "अभी कोई जमा नहीं लिखा।")}</Empty> : (
        <section className={listBox}><h2 className="px-3 pt-3 text-sm font-bold">{T("Deposited", "जमा किया हुआ")}</h2>{d.challans.map((c) => (
          <Fold key={c.id} on={open === c.id} flip={() => flip(c.id)} label={`${formName(c.form, ui)} · ${dayOf(c.day, hi)}`} sub={full(c) ? `BSR ${c.bsr}, challan ${c.serial}` : T("BSR code and challan number are missing", "BSR code और challan नंबर बाक़ी हैं")} tone={full(c) ? undefined : "danger"} value={money(c.tax_paise + c.interest_paise + c.fee_paise + c.other_paise)}><OneChallan c={c} d={d} ui={ui} r={r} /></Fold>))}</section>)}
    </>
  );
}
function OneChallan({ c, d, ui, r }: { c: ChallanView; d: D; ui: Ui; r: Run }) {
  const { T, hi, amp } = ui, [bsr, setBsr] = useState(c.bsr), [serial, setSerial] = useState(c.serial), [add, setAdd] = useState<string[]>([]), free = d.owed.filter((o) => o.form === c.form && (!c.rows.length || o.co === c.co)), used = free.flatMap((o) => o.rows).reduce((a, x) => (add.includes(x.id) ? a + x.tax : a), 0);
  const parts = [[T("Tax", "Tax"), c.tax_paise], [T("Interest", "ब्याज"), c.interest_paise], [T("Late fee", "Late fee"), c.fee_paise], [T("Other", "बाक़ी"), c.other_paise]].filter(([, v]) => v) as [string, number][], entry = c.voucher_id ? `voucher:${c.voucher_id}` : c.entry;
  const back = async () => { if (await confirmSheet({ hi, danger: true, title: T("Take this deposit back?", "यह जमा हटाएँ?"), body: c.voucher_id ? T("Its payment leaves the accounts too, and the tax stands as “to be deposited” again.", "इसका भुगतान भी खातों से हटेगा, और tax फिर “जमा करना है” में आ जाएगा।") : T("The tax stands as “to be deposited” again. The payment you had written yourself stays.", "Tax फिर “जमा करना है” में आ जाएगा। आपका लिखा हुआ भुगतान बना रहेगा।"), ok: T("Yes, take it back", "हाँ, हटाएँ") })) void r.run("back", { action: "unchallan", id: c.id }, T("Taken back.", "हटा दिया।")); };
  return (
    <>
      <p className="text-[13px]">{parts.map(([k, v]) => `${k} ${money(v)}`).join(" · ")}{c.by ? ` · ${c.by}` : ""}</p>
      <ul className="space-y-1 text-[13px]">{c.rows.map((x) => <li key={x.id} className="flex justify-between gap-3"><span className="min-w-0 break-words">{x.name} · {dayOf(x.day, hi)}</span><span className="shrink-0 tabular-nums">{money(x.tax)}</span></li>)}</ul>
      {c.rest > 0 && <p className="text-[13px] font-semibold text-amber-800">{T(`${money(c.rest)} of it is not used yet.`, `इसमें से ${money(c.rest)} अभी किसी के नाम नहीं है।`)}</p>}
      {d.write && c.rest > 0 && free.length > 0 && <Rows groups={free} on={add} set={setAdd} ui={ui} single={false} />}
      {d.write && (
        <>
          <div className="grid grid-cols-2 gap-2"><Field ui={ui} label="BSR code"><input inputMode="numeric" value={bsr} onChange={(e) => setBsr(onlyDigits(e.target.value, 7))} className={box} /></Field><Field ui={ui} label={T("Challan number", "Challan नंबर")}><input inputMode="numeric" value={serial} onChange={(e) => setSerial(onlyDigits(e.target.value, 5))} className={box} /></Field></div>
          <div className="flex flex-wrap gap-2"><button type="button" disabled={!!r.busy || used > c.rest || (bsr === c.bsr && serial === c.serial && !add.length)} onClick={() => void r.run("receipt", { action: "receipt", id: c.id, bsr, serial, covers: [...c.rows.map((x) => x.id), ...add] }, T("Saved.", "Save हो गया।"))} className={moreBtn}><Spin on={r.busy === "receipt"} />{T("Save", "Save करें")}</button><button type="button" disabled={!!r.busy} onClick={() => void back()} className={`${plainBtn} text-danger`}><Spin on={r.busy === "back"} />{T("Take it back", "हटाएँ")}</button></div>
        </>
      )}
      {entry && <Link href={`${BOOKS}/entry?id=${encodeURIComponent(entry)}${amp}`} className="inline-flex min-h-9 items-center text-[13px] font-semibold text-brand-ink underline">{T("Its entry in the books", "हिसाब में इसकी entry")}</Link>}
    </>
  );
}
