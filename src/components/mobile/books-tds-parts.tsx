"use client";
// What the parts of the TDS page share (docs/ca-books.md): the kinds of answers, one change at a time, a line that opens, the form for a
// person, and the form that says what was done with the tax of one or more payments.
import { useState, type ReactNode } from "react";
import { ChevronDown, LoaderCircle } from "lucide-react";
import { S, WhoPick, whoOf, paiseIn, rupees, type BooksApi, type BooksBase, type Person, type Ui } from "@/components/mobile/books-parts";
import { chipOf, dayOf, lab, mainBtn, money, plainBtn, small } from "@/components/mobile/gst-parts";
import { FieldTip } from "@/components/field-tip";
import type { Acc, Say } from "@/lib/books-accounts";
import type { CutItem, PersonView } from "@/lib/books-tds-view";

export type TdsD = BooksBase & { years: number[]; y: number; kinds: { key: string; say: Say; form: string }[]; tcs: { key: string; say: Say }[] };
export type WithMoney = TdsD & { accounts: Acc[] };
export type Tab = "todo" | "list" | "challans" | "quarters" | "people" | "mine";
export type Run = { busy: string; note: { ok: boolean; text: string } | null; run: (key: string, body: Record<string, unknown>, done?: string) => Promise<boolean>; /** takes the note away, when another part of the page opens */ clear: () => void };

/** One change at a time. What came of it stands above the list, because the line that was open is often gone by then. */
export function useRun(save: BooksApi["save"], path = "/tds"): Run {
  const [busy, setBusy] = useState(""), [note, setNote] = useState<Run["note"]>(null);
  const run: Run["run"] = async (key, body, done) => { if (busy) return false; setBusy(key); setNote(null); const err = await save(path, body); setBusy(""); setNote(err ? { ok: false, text: err } : done ? { ok: true, text: done } : null); return !err; };
  return { busy, note, run, clear: () => setNote(null) };
}
export const Note = ({ r }: { r: Run }) => (r.note ? <p role={r.note.ok ? "status" : "alert"} className={`rounded-xl border px-3 py-2 text-[13px] font-semibold ${r.note.ok ? "border-good/40 bg-good/10" : "border-danger/40 bg-danger/5 text-danger"}`}>{r.note.text}</p> : null);
export const Empty = ({ children }: { children: ReactNode }) => <p className="rounded-2xl border border-dashed border-border p-4 text-center text-sm text-muted">{children}</p>;
export const Hint = ({ children }: { children: ReactNode }) => <p className="text-[12px] text-muted">{children}</p>;
export const Spin = ({ on }: { on: boolean }) => (on ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : null);

/** A line of a list that opens under itself. */
export function Fold({ on, flip, label, sub, value, tone, children }: { on: boolean; flip: () => void; label: string; sub?: string; value?: string; tone?: "danger" | "good"; children: ReactNode }) {
  return (
    <div>
      <button type="button" aria-expanded={on} onClick={flip} className="flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left">
        <span className="min-w-0 flex-1"><span className="block break-words text-sm font-semibold">{label}</span>{sub && <span className={`block break-words text-[12px] ${tone === "danger" ? "font-semibold text-danger" : "text-muted"}`}>{sub}</span>}</span>
        {value !== undefined && <b className={`shrink-0 text-sm tabular-nums ${tone === "good" ? "text-good" : ""}`}>{value}</b>}<ChevronDown className={`h-4 w-4 shrink-0 text-muted ${on ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {on && <div className="space-y-3 border-t border-border bg-bg/60 p-3">{children}</div>}
    </div>
  );
}
export const Field = ({ label, tip, ui, children }: { label: string; tip?: Say; ui: Ui; children: ReactNode }) => <label className="block"><span className={lab}>{label}{tip && <FieldTip lang={ui.lang} en={tip.en} hi={tip.hi} />}</span>{children}</label>;
export const box = `${small} min-h-11 w-full`;
export const percent = (bp: number) => `${(bp / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}%`;
export const bpIn = (s: string) => { const n = Number(s.replace(/[%\s]/g, "")); return s.trim() !== "" && Number.isFinite(n) ? Math.round(n * 100) : null; };

/* ---------------- a person ---------------- */

type Known = Partial<Pick<PersonView, "key" | "name" | "pan" | "type" | "kind" | "few" | "abroad" | "cert" | "side" | "heads">>;
const TYPE: [PersonView["type"], string, string][] = [["own", "One person or HUF", "एक व्यक्ति या HUF"], ["co", "Company", "Company"], ["other", "Firm, LLP, trust", "Firm, LLP, trust"]];
/** What a PAN says about its owner, by its fourth letter. */
const typeIn = (pan: string): PersonView["type"] | null => (/^[A-Z]{5}\d{4}[A-Z]$/.test(pan) ? (pan[3] === "C" ? "co" : pan[3] === "P" || pan[3] === "H" ? "own" : "other") : null);
/** Who somebody is. `ids`: payments that went to this person; `head`: an expense that can always go to them. */
export function PersonForm({ p, d, ui, r, people, ids, head, kind0 = "", done }: { p: Known; d: TdsD; ui: Ui; r: Run; people?: Person[]; ids?: string[]; head?: { acc: string; name: string; /** all of its payments are ticked: then it is likely */ all: boolean }; /** what these payments are by their account */ kind0?: string; done?: () => void }) {
  const { T, hi } = ui, [who, setWho] = useState({ party: p.key ?? "", name: p.name ?? "" }), [pan, setPan] = useState(p.pan ?? ""), [type, setType] = useState(p.type ?? "own"), [kind, setKind] = useState(p.kind || kind0), [few, setFew] = useState(!!p.few), [abroad, setAbroad] = useState(!!p.abroad), [tick, setTick] = useState<boolean | null>(null), always = tick ?? !!head?.all;
  const [cert, setCert] = useState({ no: p.cert?.no ?? "", bp: p.cert ? String(p.cert.bp / 100) : "", from: p.cert?.from ?? "", to: p.cert?.to ?? "" }), [more, setMore] = useState(!!p.cert || !!p.abroad), by = typeIn(pan), only = p.side === "e" || p.side === "partner";
  const go = async () => {
    // Only what was touched is sent: for a person the app knows already, an empty PAN here does not take theirs away.
    const body = { action: "person", side: p.side === "e" ? "e" : "s", ...(who.party ? { party: who.party, name: who.name } : whoOf(who)), ...(pan !== (p.pan ?? "") ? { pan } : {}), ...(ids ? { ids } : {}) };
    const rest = only ? {} : { ...(p.key || !by ? { type: by ?? type } : { type: by }), ...(kind !== (p.key ? p.kind ?? "" : kind0) ? { kind } : {}), ...(p.key || few ? { few } : {}), ...(p.key || abroad ? { abroad } : {}), ...(more && (p.key || cert.no) ? { cert: cert.no.trim() ? { no: cert.no, bp: bpIn(cert.bp), from: cert.from, to: cert.to } : null } : {}), ...(head && always ? { always: head.acc } : {}) };
    if (await r.run("person", { ...body, ...rest }, T("Saved.", "Save हो गया।"))) done?.();
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); void go(); }} className="space-y-3">
      {!p.key && <div><span className={lab}>{T("Who got it?", "किसे मिला?")}</span><WhoPick label={T("Name", "नाम")} people={people ?? []} value={who} set={setWho} ui={ui} /></div>}
      <Field ui={ui} label="PAN" tip={{ en: "10 letters and digits, as on their PAN card or bill. Without it the tax is 20 % (on goods 5 %).", hi: "10 अक्षर-अंक, जैसे PAN card या बिल पर लिखा है। PAN न हो तो TDS 20% लगता है (माल पर 5%)।" }}><input value={pan} maxLength={10} autoCapitalize="characters" onChange={(e) => setPan(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} className={`${box} uppercase`} /></Field>
      {!only && (
        <>
          {!by && <div className="flex flex-wrap gap-2" role="group" aria-label={T("They are", "वे हैं")}>{TYPE.map(([k, en, h]) => <button key={k} type="button" aria-pressed={type === k} onClick={() => setType(k)} className={chipOf(type === k)}>{T(en, h)}</button>)}</div>}
          <Field ui={ui} label={T("What are they usually paid for?", "इन्हें पैसा आम तौर पर किस बात का देते हैं?")}><select value={kind} onChange={(e) => setKind(e.target.value)} className={box}><option value="">{T("As the expense says", "जैसा ख़र्च में लिखा हो")}</option>{d.kinds.filter((k) => k.form === "140").map((k) => <option key={k.key} value={k.key}>{S(k.say, hi)}</option>)}</select></Field>
          {kind === "transport" && <label className="flex min-h-10 items-center gap-2 text-[13px]"><input type="checkbox" checked={few} onChange={(e) => setFew(e.target.checked)} className="h-4 w-4" />{T("Has ten or fewer lorries and gave this in writing with the PAN: no TDS", "10 या कम गाड़ियाँ हैं और PAN के साथ लिखकर दिया है: TDS नहीं")}</label>}
          {head && <label className="flex min-h-10 items-center gap-2 text-[13px]"><input type="checkbox" checked={always} onChange={(e) => setTick(e.target.checked)} className="h-4 w-4" />{T(`“${head.name}” always goes to this person`, `“${head.name}” हमेशा इन्हीं को जाता है`)}</label>}
          {!more ? <button type="button" onClick={() => setMore(true)} className="block min-h-9 text-left text-[13px] font-semibold text-brand-ink underline">{T("Lower rate by certificate, or lives abroad", "कम TDS का certificate है, या विदेश में रहते हैं")}</button> : (
            <div className="space-y-2 rounded-xl border border-border bg-surface p-2">
              <label className="flex min-h-10 items-center gap-2 text-[13px]"><input type="checkbox" checked={abroad} onChange={(e) => setAbroad(e.target.checked)} className="h-4 w-4" />{T("Lives abroad: other rates apply, your CA tells them", "विदेश में रहते हैं: rate अलग होते हैं, CA बताएँगे")}</label>
              {!abroad && <div className="grid grid-cols-2 gap-2"><Field ui={ui} label={T("Certificate number", "Certificate नंबर")}><input value={cert.no} maxLength={15} onChange={(e) => setCert({ ...cert, no: e.target.value.toUpperCase() })} className={box} /></Field><Field ui={ui} label={T("Rate on it %", "उस पर लिखा rate %")}><input inputMode="decimal" value={cert.bp} onChange={(e) => setCert({ ...cert, bp: e.target.value })} className={box} /></Field><Field ui={ui} label={T("Holds from", "कब से")}><input type="date" value={cert.from} onChange={(e) => setCert({ ...cert, from: e.target.value })} className={box} /></Field><Field ui={ui} label={T("until", "कब तक")}><input type="date" value={cert.to} onChange={(e) => setCert({ ...cert, to: e.target.value })} className={box} /></Field></div>}
            </div>)}
        </>
      )}
      <button type="submit" disabled={!!r.busy || (!who.party && !who.name.trim())} className={mainBtn}><Spin on={r.busy === "person"} />{T("Save", "Save करें")}</button>
    </form>
  );
}

/* ---------------- what was done with the tax ---------------- */

type How = CutItem["hows"][number];
const HOWS: How[] = ["in", "on", "due", "book", "none", "skip"];
/** The ways in plain words, with what each one does to the books. `x`: the tax, `top`: the tax when what is written is what was paid. */
function wordsOf(how: How, x: { tax: string; top: string; buy: boolean }, T: Ui["T"]): [string, string] {
  switch (how) {
    case "in": return [T("I paid less: the TDS was kept back", "TDS काटकर कम पैसे दिए थे"), T(`The full bill is written; ${x.tax} less went out.`, `जो लिखा है वह पूरा बिल है; ${x.tax} कम गए।`)];
    case "on": return [T("What is written is what I paid after TDS", "जो लिखा है वह TDS काटने के बाद दिया"), T(`The real bill was ${x.top} more.`, `असली बिल ${x.top} ज़्यादा का था।`)];
    case "due": return x.buy ? [T("Take the TDS off what I still owe them", "जो देना बाक़ी है उसमें से TDS घटाएँ"), T(`You pay them ${x.tax} less. It is written on the purchase too.`, `उन्हें ${x.tax} कम देने हैं। यह ख़रीद पर भी लिखा जाएगा।`)] : [T("I paid all of it; the TDS comes off the next payment", "पूरा पैसा दे दिया; TDS अगले भुगतान से काटूँगा"), T(`Until then they owe you ${x.tax}.`, `तब तक ${x.tax} उनसे लेना रहेगा।`)];
    case "book": return [T("The TDS stands in this entry already", "इस entry में TDS पहले से लिखा है"), T("Nothing changes in the accounts.", "खातों में कुछ नहीं बदलेगा।")];
    case "none": return [T("No tax, but it is reported", "TDS नहीं काटना, पर statement में दिखाना है"), T("They gave Form 121, have a nil certificate, or own ten or fewer lorries.", "उन्होंने Form 121 दिया, या शून्य का certificate है, या 10 से कम गाड़ियाँ हैं।")];
    default: return [T("There is no TDS on this", "इस पर TDS नहीं लगता"), T("Write why, for your CA.", "वजह लिखें, CA के लिए।")];
  }
}
/** One or more payments of one person: which of them, what was done, and the day. */
export function CutForm({ items, kind, ui, r, note }: { items: CutItem[]; kind: string; ui: Ui; r: Run; /** words above the payments */ note?: ReactNode }) {
  const { T, hi } = ui, [off, setOff] = useState<string[]>([]), [how, setHow] = useState<How | "">(""), [day, setDay] = useState(""), [typed, setTyped] = useState(""), [why, setWhy] = useState(""), [f121, setF121] = useState("");
  const on = items.filter((i) => !off.includes(i.id)), hows = HOWS.filter((h) => on.length > 0 && on.every((i) => i.hows.includes(h))), way = hows.find((h) => h === how), one = on.length === 1 ? on[0] : null, all = (k: "tax" | "top") => on.reduce((a, i) => a + i[k], 0), whens = new Set(on.map((i) => i.when)), when = day || (whens.size === 1 ? on[0].when : "");
  const usual = way === "on" ? all("top") : way === "book" ? on.reduce((a, i) => a + i.has, 0) : way === "none" || way === "skip" ? 0 : all("tax"), sum = one && typed !== "" ? paiseIn(typed) : usual, dated = way === "on" || way === "due", taxed = way === "in" || dated;
  const go = () => void r.run("cut", { action: "cut", ids: on.map((i) => i.id), how: way, kind, ...(dated && day ? { day } : {}), ...(one && taxed && typed !== "" ? { tax: paiseIn(typed) } : {}), ...(way === "skip" ? { note: why } : {}), ...(way === "none" ? { f121 } : {}) }, way === "skip" ? T("Noted: no TDS on it.", "लिख लिया: इस पर TDS नहीं।") : way === "none" ? T("Written down without tax.", "बिना TDS के लिख लिया।") : T(`TDS of ${money(sum)} is written. It is to be deposited now.`, `${money(sum)} का TDS लिख लिया। अब इसे जमा करना है।`));
  return (
    <div className="space-y-3">
      {note}
      <ul className="divide-y divide-border rounded-xl border border-border bg-surface">{items.map((i) => (
        <li key={i.id}><label className="flex min-h-11 items-center gap-2 px-2 py-1.5 text-[13px]">
          {items.length > 1 && <input type="checkbox" checked={!off.includes(i.id)} onChange={(e) => setOff(e.target.checked ? off.filter((k) => k !== i.id) : [...off, i.id])} className="h-4 w-4 shrink-0" />}
          <span className="min-w-0 flex-1"><span className="block">{dayOf(i.day, hi)} · {money(i.paise)}</span><span className="block break-words text-[12px] text-muted">{[S(i.acc, hi), i.note, i.base !== i.paise && T(`without GST ${money(i.base)}`, `GST छोड़कर ${money(i.base)}`), i.flag === "C" && T("no PAN", "PAN नहीं")].filter(Boolean).join(" · ")}</span></span>
          <span className="shrink-0 text-right tabular-nums"><b className="block">{money(i.tax)}</b><span className="block text-[12px] text-muted">{percent(i.bp)}</span></span></label></li>))}</ul>
      <fieldset className="space-y-2"><legend className={lab}>{T("What was done with the TDS?", "TDS का क्या किया?")}</legend>
        {hows.map((h) => { const [title, sub] = wordsOf(h, { tax: money(all("tax")), top: money(all("top")), buy: on.every((i) => i.id.startsWith("purchase:")) }, T); return (
          <label key={h} className={`flex min-h-11 cursor-pointer items-start gap-2 rounded-xl border px-3 py-2 ${way === h ? "border-brand bg-brand-soft" : "border-border bg-surface"}`}><input type="radio" name="how" checked={way === h} onChange={() => setHow(h)} className="mt-0.5 h-4 w-4 shrink-0" /><span className="min-w-0"><span className="block text-[13px] font-semibold">{title}</span><span className="block text-[12px] text-muted">{sub}</span></span></label>); })}
        {!hows.length && <Hint>{on.length ? T("These payments need different answers. Tick them one by one.", "इन भुगतानों का जवाब अलग-अलग है। एक-एक करके चुनें।") : T("Tick at least one payment.", "कम से कम एक भुगतान चुनें।")}</Hint>}
      </fieldset>
      {(dated || (taxed && one)) && <div className="grid grid-cols-2 gap-2">{one && <Field ui={ui} label={T("TDS ₹", "TDS ₹")}><input inputMode="decimal" value={typed === "" ? rupees(usual) : typed} onChange={(e) => setTyped(e.target.value)} className={box} /></Field>}{dated && <Field ui={ui} label={T("Kept back on", "किस दिन काटा")} tip={{ en: "The tax has to be deposited by the 7th of the next month (for March by 30 April), counted from this day.", hi: "इस दिन से गिनकर अगले महीने की 7 तारीख़ तक जमा करना होता है (मार्च का 30 अप्रैल तक)।" }}><input type="date" value={when} onChange={(e) => setDay(e.target.value)} className={box} /></Field>}</div>}
      {way === "skip" && <Field ui={ui} label={T("Why is there no TDS?", "TDS क्यों नहीं?")}><input value={why} maxLength={200} onChange={(e) => setWhy(e.target.value)} placeholder={T("e.g. only material, several months of rent at once", "जैसे: सिर्फ़ सामान था, कई महीनों का किराया एक साथ")} className={box} /></Field>}
      {way === "none" && one && one.flag !== "T" && one.flag !== "A" && <Field ui={ui} label={T("Number of Form 121 (if you have it)", "Form 121 का नंबर (हो तो)")}><input value={f121} maxLength={26} onChange={(e) => setF121(e.target.value.toUpperCase())} className={box} /></Field>}
      {way && <button type="button" disabled={!!r.busy || (way === "skip" && !why.trim()) || (taxed && sum <= 0)} onClick={go} className={mainBtn}><Spin on={r.busy === "cut"} />{way === "skip" ? T("No TDS on it", "इस पर TDS नहीं") : way === "none" ? T("Write it without tax", "बिना TDS के लिखें") : T(`Write TDS of ${money(sum)}`, `${money(sum)} का TDS लिखें`)}</button>}
    </div>
  );
}
export const moreBtn = `${plainBtn} justify-center`;
