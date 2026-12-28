"use client";
// The other lists of the TDS page (docs/ca-books.md): the register of the year, the quarterly statements with their files, the people, and
// what the statements need of the business itself.
import Link from "next/link";
import { useState } from "react";
import { FileDown } from "lucide-react";
import { FileButtons, useFile } from "@/components/mobile/books-files";
import { BOOKS, LineLink, listBox, paiseIn, S, whoOf, WhoPick, type BooksApi, type Person, type Ui } from "@/components/mobile/books-parts";
import { statTitle } from "@/components/mobile/books-tds";
import { box, Empty, Field, Fold, Hint, moreBtn, Note, percent, PersonForm, Spin, useRun, type Run, type TdsD, type WithMoney } from "@/components/mobile/books-tds-parts";
import { PORTAL } from "@/components/mobile/books-tds-pay";
import { card, chipOf, dayOf, lab, mainBtn, money, plainBtn } from "@/components/mobile/gst-parts";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { TDS_CHECK } from "@/lib/books-law";
import type { TdsPrefs } from "@/lib/books-setup";
import type { PersonView, RegRow, StatView, yearDates } from "@/lib/books-tds-view";

type Save = BooksApi["save"];

/* ---------------- the register ---------------- */

type ListD = WithMoney & { rows: RegRow[]; kept: number; people: { c: Person[]; s: Person[] } };
export function ListTab({ d, ui, save }: { d: ListD; ui: Ui; save: Save }) {
  const { T, hi, amp } = ui, r = useRun(save), [open, setOpen] = useState(""), [add, setAdd] = useState<"tds" | "tcs" | "">("");
  const state = (x: RegRow) => (x.how === "skip" ? T("no TDS", "TDS नहीं") : !x.tax ? T("reported without tax", "बिना tax के") : x.challan ? T("deposited", "जमा हो गया") : T("to deposit", "जमा करना है"));
  return (
    <>
      <Note r={r} />
      {d.kept > 0 && <div className={listBox}><LineLink href={`${BOOKS}/ledger?acc=tds_rec${amp}`} label={T("TDS your customers kept back from you", "ग्राहकों ने आपका जो TDS काटा")} sub={T("It counts as income tax you have paid", "यह आपका भरा हुआ income tax गिना जाता है")} value={money(d.kept)} tone="good" /></div>}
      {!d.rows.length ? <Empty>{T("No TDS is written in this year.", "इस साल कोई TDS नहीं लिखा।")}</Empty> : <div className={listBox}>{d.rows.map((x) => <Fold key={x.id} on={open === x.id} flip={() => setOpen(open === x.id ? "" : x.id)} label={x.name} sub={`${dayOf(x.day, hi)} · ${S(x.say, hi)} · ${state(x)}`} value={money(x.tax)}><OneRow x={x} d={d} ui={ui} r={r} /></Fold>)}</div>}
      {d.write && (add ? <AddForm key={add} side={add} d={d} ui={ui} r={r} close={() => setAdd("")} /> : <div className="flex flex-wrap gap-2"><button type="button" onClick={() => setAdd("tds")} className={moreBtn}>{T("Write TDS by hand", "TDS हाथ से लिखें")}</button><button type="button" onClick={() => setAdd("tcs")} className={moreBtn}>{T("TCS taken from a buyer", "ग्राहक से लिया TCS")}</button></div>)}
      {d.rows.length > 0 && <FileButtons ui={ui} query={`what=tds&y=${d.y}`}><p className="text-[13px] text-muted">{T("The register with its challans", "Register, challan के साथ")}</p></FileButtons>}
    </>
  );
}
const HOW: Record<string, [string, string]> = { in: ["Kept back from the payment", "भुगतान में से काटा"], on: ["On top of what was paid", "दी हुई रकम के ऊपर"], due: ["Off what is owed to them", "जो देना है उसमें से"], book: ["In the entry itself", "Entry में ही"], none: ["Reported without tax", "बिना tax के दिखाया"], skip: ["No TDS on it", "इस पर TDS नहीं"], got: ["Taken from the buyer", "ग्राहक से लिया"], slip: ["On the salary slip", "Salary slip में"] };
function OneRow({ x, d, ui, r }: { x: RegRow; d: TdsD; ui: Ui; r: Run }) {
  const { T, hi, amp } = ui, facts: [string, string][] = [[T("Amount paid", "भुगतान"), money(x.paise)], ...(x.bp ? [["Rate", percent(x.bp)] as [string, string]] : []), ["PAN", x.pan || T("missing", "नहीं है")], ...(x.code ? [[T("Code in Form", "Form का code") + ` ${x.form}`, x.code] as [string, string]] : []), [T("How", "कैसे"), S({ en: HOW[x.how]?.[0] ?? "", hi: HOW[x.how]?.[1] ?? "" }, hi)], ...(x.cut_day !== x.day ? [[T("Kept back on", "काटा"), dayOf(x.cut_day, hi)] as [string, string]] : []), ...(x.cert ? [[T("Certificate", "Certificate"), x.cert] as [string, string]] : []), ...(x.no ? [["Challan", x.no] as [string, string]] : []), ...(x.note ? [["Note", x.note] as [string, string]] : []), ...(x.by ? [[T("Written by", "किसने लिखा"), x.by] as [string, string]] : [])];
  const back = async () => { if (await confirmSheet({ hi, danger: true, title: T("Take this back?", "यह हटाएँ?"), body: `${x.name} · ${money(x.tax)}`, ok: T("Yes", "हाँ") })) void r.run("uncut", { action: "uncut", id: x.id.slice(4) }, T("Taken back.", "हटा दिया।")); };
  return (
    <>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[13px]">{facts.map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="break-words">{v}</dd></div>)}</dl>
      <div className="flex flex-wrap gap-2">{x.entry && <Link href={`${BOOKS}/entry?id=${encodeURIComponent(x.entry)}${amp}`} className={plainBtn}>{T("The payment", "भुगतान")}</Link>}{d.write && x.how !== "slip" && !x.challan && <button type="button" disabled={!!r.busy} onClick={() => void back()} className={`${plainBtn} text-danger`}><Spin on={r.busy === "uncut"} />{T("Take it back", "हटाएँ")}</button>}</div>
      {x.challan && d.write && <Hint>{T("It is on a challan; that comes first if this has to change.", "यह एक challan में है; बदलना हो तो पहले challan हटाएँ।")}</Hint>}
    </>
  );
}
/** TDS on something the books do not show as a payment, or TCS that a buyer paid on top. */
function AddForm({ side, d, ui, r, close }: { side: "tds" | "tcs"; d: ListD; ui: Ui; r: Run; close: () => void }) {
  const { T, hi } = ui, tcs = side === "tcs", [who, setWho] = useState({ party: "", name: "" }), [pan, setPan] = useState(""), [kind, setKind] = useState(""), [base, setBase] = useState(""), [tax, setTax] = useState(""), [day, setDay] = useState(d.today), [acc, setAcc] = useState(""), [client] = useState(() => crypto.randomUUID());
  const go = async () => { if (await r.run("add", { action: "add", side, ...whoOf(who), pan, kind, base: paiseIn(base), ...(tax.trim() ? { tax: paiseIn(tax) } : {}), day, ...(tcs && acc ? { acc } : {}), client_id: client }, T("Written.", "लिख दिया।"))) close(); };
  return (
    <form onSubmit={(e) => { e.preventDefault(); void go(); }} className={`${card} space-y-3`}>
      <p className="text-sm font-semibold">{tcs ? T("TCS a buyer paid you on top of the bill", "ग्राहक ने बिल के ऊपर जो TCS दिया") : T("TDS that no payment here shows", "वह TDS जिसका भुगतान यहाँ नहीं दिखता")}</p>
      <div><span className={lab}>{tcs ? T("Which buyer?", "कौन सा ग्राहक?") : T("Whose TDS?", "किसका TDS?")}</span><WhoPick label={T("Name", "नाम")} people={tcs ? d.people.c : d.people.s} value={who} set={setWho} ui={ui} /></div>
      <Field ui={ui} label={T("PAN (if the app does not know it)", "PAN (App को मालूम न हो तो)")}><input value={pan} maxLength={10} onChange={(e) => setPan(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} className={`${box} uppercase`} /></Field>
      <Field ui={ui} label={T("For what?", "किस बात का?")}><select value={kind} onChange={(e) => setKind(e.target.value)} className={box}><option value="">{T("Choose", "चुनें")}</option>{tcs ? d.tcs.map((k) => <option key={k.key} value={k.key}>{S(k.say, hi)}</option>) : d.kinds.map((k) => <option key={k.key} value={k.key}>{S(k.say, hi)}</option>)}</select></Field>
      <div className="grid grid-cols-2 gap-2"><Field ui={ui} label={tcs ? T("Amount of the sale ₹", "बिक्री की रकम ₹") : T("Amount without GST ₹", "GST छोड़कर रकम ₹")}><input inputMode="decimal" value={base} onChange={(e) => setBase(e.target.value)} className={box} /></Field><Field ui={ui} label={tcs ? "TCS ₹" : "TDS ₹"}><input inputMode="decimal" value={tax} placeholder={T("by the rate", "rate से")} onChange={(e) => setTax(e.target.value)} className={box} /></Field><Field ui={ui} label={T("Date", "तारीख़")}><input type="date" value={day} min={d.free} max={d.today} onChange={(e) => setDay(e.target.value || d.today)} className={box} /></Field></div>
      {tcs && <div><span className={lab}>{T("Did it come by itself, or is it in the money of the bill?", "अलग से मिला, या बिल के पैसे में ही है?")}</span><div className="mt-1 flex flex-wrap gap-2"><button type="button" aria-pressed={!acc} onClick={() => setAcc("")} className={chipOf(!acc)}>{T("Still to come from them", "उनसे अभी लेना है")}</button>{d.accounts.map((a) => <button key={a.key} type="button" aria-pressed={acc === a.key} onClick={() => setAcc(a.key)} className={chipOf(acc === a.key)}>{hi ? a.hi : a.en}</button>)}</div></div>}
      {!tcs && <Hint>{T("They owe you this amount until it is kept back from a later payment.", "अगले भुगतान में काटने तक यह रकम उनसे लेना रहेगी।")}</Hint>}
      <div className="flex flex-wrap gap-2"><button type="submit" disabled={!!r.busy || !kind || paiseIn(base) <= 0 || (!who.party && !who.name.trim())} className={mainBtn}><Spin on={r.busy === "add"} />{T("Save", "Save करें")}</button><button type="button" onClick={close} className={plainBtn}>{T("Close", "बंद करें")}</button></div>
    </form>
  );
}

/* ---------------- quarters ---------------- */

type QuartersD = TdsD & { stats: StatView[]; dates: ReturnType<typeof yearDates>; f141: boolean };
export function QuartersTab({ d, ui, save }: { d: QuartersD; ui: Ui; save: Save }) {
  const { T, hi } = ui, r = useRun(save), [open, setOpen] = useState(() => { const s = d.stats.find((x) => x.over && !x.filed); return s ? `${s.q}${s.form}` : ""; });
  const sub = (s: StatView) => (s.filed ? T(`Filed on ${dayOf(s.filed.day, false)}`, `${dayOf(s.filed.day, true)} को file हुई`) : s.late ? T(`Was due on ${dayOf(s.due, false)}`, `${dayOf(s.due, true)} तक करनी थी`) : s.over ? T(`File by ${dayOf(s.due, false)}`, `${dayOf(s.due, true)} तक file करें`) : T(`The quarter is still running; to file by ${dayOf(s.due, false)}`, `Quarter चल रहा है; ${dayOf(s.due, true)} तक file करनी होगी`));
  return (
    <>
      <Note r={r} />
      {!d.stats.length ? <Empty>{T("No TDS in this year, so there is no statement to file.", "इस साल TDS नहीं है, इसलिए कोई statement नहीं भरनी।")}</Empty> : <div className={listBox}>{d.stats.map((s) => { const k = `${s.q}${s.form}`; return <Fold key={k} on={open === k} flip={() => setOpen(open === k ? "" : k)} label={statTitle(s, hi)} sub={sub(s)} tone={s.filed ? undefined : s.late ? "danger" : undefined} value={money(s.tax)}><OneStat s={s} d={d} ui={ui} r={r} /></Fold>; })}</div>}
      {d.f141 && <FileButtons ui={ui} query={`what=tds141&y=${d.y}`}><p className="text-[13px]">{T("Form 141 (rent of a small payer, large contracts, property): one form for each person, filled in together with the payment. These are its figures.", "Form 141 (छोटे payer का किराया, बड़े ठेके, property): हर व्यक्ति का अलग form, भुगतान के साथ ही भरा जाता है। उसके आँकड़े:")}</p></FileButtons>}
    </>
  );
}
function OneStat({ s, d, ui, r }: { s: StatView; d: QuartersD; ui: Ui; r: Run }) {
  const { T, hi, amp } = ui, f = useFile(ui), q = `what=tdsq&form=${s.form}&y=${s.y}&q=${s.q}`, [day, setDay] = useState(d.today), [token, setToken] = useState(""), mark = d.write || d.ca, cert = d.dates.find((x) => x.q === s.q)?.certificate ?? "";
  const body = { action: "filed", y: s.y, q: s.q, form: s.form }, off = async () => { if (await confirmSheet({ hi, title: T("Take the mark “filed” away?", "“File हुई” का निशान हटाएँ?"), body: T("The statement itself is not touched. Its entries can be changed again then.", "Statement पर असर नहीं होगा। उसकी entries फिर बदली जा सकेंगी।"), ok: T("Yes", "हाँ") })) void r.run("open", { ...body, on: false }, T("Taken away.", "हटा दिया।")); };
  return (
    <>
      <p className="text-[13px]">{S(s.say, hi)}: {T(`${s.n} entries, ${money(s.paid)} paid, tax ${money(s.tax)}, of it deposited ${money(s.deposited)}.`, `${s.n} entry, भुगतान ${money(s.paid)}, tax ${money(s.tax)}, जमा ${money(s.deposited)}।`)}</p>
      {s.changed && <p className="rounded-xl border border-danger/40 bg-danger/5 px-3 py-2 text-[13px] font-semibold text-danger">{T("Something in it changed after it was filed. Ask your CA about a correction statement.", "File होने के बाद इसमें कुछ बदला है। Correction statement के लिए CA से पूछें।")}</p>}
      {!s.filed && s.late && s.fee > 0 && <p className="text-[13px] font-semibold text-danger">{T(`Late fee until today: ${money(s.fee)} (₹200 a day). It is deposited before filing.`, `आज तक late fee: ${money(s.fee)} (₹200 रोज़)। File करने से पहले जमा होती है।`)}</p>}
      {!s.filed && s.stops.length > 0 && <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] text-amber-900"><b>{T("Still missing", "अभी बाक़ी है")}</b><ul className="list-disc pl-4">{s.stops.map((x) => <li key={x.en}>{S(x, hi)}</li>)}</ul><Link href={`${BOOKS}/tds?tab=mine${amp}`} className="inline-flex min-h-9 items-center font-semibold underline">{T("Your details", "आपका ब्यौरा")}</Link></div>}
      <FileButtons ui={ui} query={q} />
      {s.file && <div className="space-y-1"><button type="button" disabled={!!f.busy || s.stops.length > 0} onClick={() => void f.get("txt", `${q}&f=txt`)} className={plainBtn}><Spin on={f.busy === "txt"} />{f.busy !== "txt" && <FileDown className="h-4 w-4" aria-hidden />}{T("Text file for the department's program", "Department के program की text file")}</button>{f.err && <p role="alert" className="text-[13px] font-semibold text-danger">{f.err}</p>}
        <Hint>{T("Made by the official layout, but NOT yet tried in the department's checking program (FVU). Your CA checks it there before filing.", "सरकारी layout से बनी है, पर department के जाँच program (FVU) में अभी जाँची नहीं गई। File करने से पहले CA उसमें जाँचें।")}</Hint></div>}
      {!s.file && s.form === "138" && <Hint>{T("The last quarter's salary statement needs each person's yearly figures; its layout is not published yet. Give your CA the Excel file.", "आख़िरी quarter की salary statement में हर व्यक्ति के साल भर के आँकड़े लगते हैं; उसका layout अभी आया नहीं है। CA को Excel file दें।")}</Hint>}
      {s.filed ? <p className="text-[13px]">{T(`Marked as filed by ${s.filed.by || "—"}`, `File हुई, लिखा: ${s.filed.by || "—"}`)}{s.filed.token && ` · token ${s.filed.token}`} {mark && <button type="button" disabled={!!r.busy} onClick={() => void off()} className="min-h-9 font-semibold text-brand-ink underline">{T("Take the mark away", "निशान हटाएँ")}</button>}</p> : s.over && mark && (
        <form onSubmit={(e) => { e.preventDefault(); void r.run("filed", { ...body, day, token }, T("Marked as filed.", "File हुई, लिख लिया।")); }} className="space-y-2 rounded-xl border border-border bg-surface p-2">
          <p className="text-[13px] font-semibold">{T("Has it been filed?", "क्या यह file हो गई?")} <span className="font-normal text-muted">{T("The app does not file it: your CA or you do, on the department's site.", "App file नहीं करता: CA या आप department की site पर करते हैं।")}</span></p>
          <div className="grid grid-cols-2 gap-2"><Field ui={ui} label={T("Filed on", "किस दिन")}><input type="date" value={day} max={d.today} onChange={(e) => setDay(e.target.value || d.today)} className={box} /></Field><Field ui={ui} label={T("Token number (15 digits)", "Token नंबर (15 अंक)")}><input inputMode="numeric" value={token} maxLength={15} onChange={(e) => setToken(e.target.value.replace(/\D/g, ""))} className={box} /></Field></div>
          <button type="submit" disabled={!!r.busy} className={moreBtn}><Spin on={r.busy === "filed"} />{T("Mark as filed", "File हुई, लिखें")}</button>
        </form>)}
      <Hint>{s.form === "138" ? T(`Employees get Form 130 once a year, by ${dayOf(cert, false)} after the last quarter.`, `कर्मचारियों को साल में एक बार Form 130 देना होता है, आख़िरी quarter के बाद।`) : T(`After filing, give each of them the certificate (Form ${s.form === "143" ? "133" : "131"}) by ${dayOf(cert, false)}. It is downloaded from the department's site.`, `File होने के बाद हर एक को certificate (Form ${s.form === "143" ? "133" : "131"}) ${dayOf(cert, true)} तक दें। यह department की site से download होता है।`)} <a href={PORTAL} target="_blank" rel="noreferrer" className="font-semibold text-brand-ink underline">incometax.gov.in</a></Hint>
    </>
  );
}

/* ---------------- people ---------------- */

type PeopleD = TdsD & { list: PersonView[]; people: Person[]; /** expenses TDS can apply to; `no` = never, by the owner's word */ heads: { acc: string; name: { en: string; hi: string }; no: boolean }[] };
export function PeopleTab({ d, ui, save }: { d: PeopleD; ui: Ui; save: Save }) {
  const { T, hi } = ui, r = useRun(save), [open, setOpen] = useState(""), [add, setAdd] = useState(false), kind = (p: PersonView) => { const k = d.kinds.find((x) => x.key === p.kind); return p.side === "e" ? T("Salary", "Salary") : p.side === "partner" ? "Partner" : k ? S(k.say, hi).split(":")[0] : ""; };
  return (
    <>
      <Note r={r} />
      {!d.list.length ? <Empty>{T("Nobody with TDS yet. The app adds people as soon as a limit is passed.", "अभी TDS वाला कोई नहीं है। सीमा पार होते ही App लोगों को यहाँ जोड़ देता है।")}</Empty> : <div className={listBox}>{d.list.map((p) => { const k = `${p.side}${p.key}`; return (
        <Fold key={k} on={open === k} flip={() => setOpen(open === k ? "" : k)} label={p.name || p.key.replace(/^[a-z]+:/, "")} sub={[kind(p), p.pan ? `PAN ${p.pan}` : T("PAN missing", "PAN नहीं है"), p.abroad && T("abroad", "विदेश में"), p.cert && T(`certificate ${percent(p.cert.bp)}`, `certificate ${percent(p.cert.bp)}`)].filter(Boolean).join(" · ")} tone={!p.pan && (p.cut > 0 || p.lines.some((l) => l.over)) ? "danger" : undefined} value={p.year ? money(p.year) : undefined}>
          {p.lines.map((l) => <p key={l.say.en} className="text-[13px]">{S(l.say, hi)}: {money(l.sum)} · {T(`TDS when it is ${l.limit.en}`, `TDS तब जब ${l.limit.hi}`)} · <b className={l.over ? "text-danger" : "text-good"}>{l.over ? T("passed", "सीमा पार") : T("below", "सीमा के अंदर")}</b></p>)}
          {p.cut > 0 && <p className="text-[13px]">{T(`TDS of this year: ${money(p.cut)}`, `इस साल का TDS: ${money(p.cut)}`)}</p>}
          {d.write && <PersonForm p={p} d={d} ui={ui} r={r} done={() => setOpen("")} />}
          {d.write && p.heads.map((h) => { const a = d.heads.find((n) => n.acc === h); return <p key={h} className="text-[13px]">{T(`“${a?.name.en ?? h}” always goes to them.`, `“${a?.name.hi ?? h}” हमेशा इन्हीं को जाता है।`)} <button type="button" disabled={!!r.busy} onClick={() => void r.run("heads", { action: "person", party: p.key, name: p.name, heads: p.heads.filter((x) => x !== h) }, T("Saved.", "Save हो गया।"))} className="min-h-9 font-semibold text-brand-ink underline">{T("Not any more", "अब नहीं")}</button></p>; })}
        </Fold>); })}</div>}
      {d.write && (add ? <section className={card}><PersonForm p={{}} d={d} ui={ui} r={r} people={d.people} done={() => setAdd(false)} /><button type="button" onClick={() => setAdd(false)} className={plainBtn}>{T("Close", "बंद करें")}</button></section> : <button type="button" onClick={() => setAdd(true)} className={moreBtn}>{T("Add a person", "व्यक्ति जोड़ें")}</button>)}
      <Never d={d} ui={ui} r={r} />
    </>
  );
}
/** Expenses the owner said never have TDS, to take the word back. */
function Never({ d, ui, r }: { d: PeopleD; ui: Ui; r: Run }) {
  const { T, hi } = ui, off = d.heads.filter((n) => n.no); if (!off.length) return null;
  return <section className={card}><p className="text-sm font-semibold">{T("Expenses you said never have TDS", "जिन ख़र्चों पर आपने “TDS कभी नहीं” कहा")}</p>{off.map((n) => <p key={n.acc} className="flex items-center justify-between gap-3 text-[13px]"><span>{S(n.name, hi)}</span>{d.write && <button type="button" disabled={!!r.busy} onClick={() => void r.run("never", { action: "never", acc: n.acc, on: false }, T("The app asks about them again.", "App अब इनके बारे में फिर पूछेगा।"))} className={plainBtn}>{T("Ask me again", "फिर से पूछें")}</button>}</p>)}</section>;
}

/* ---------------- your details ---------------- */

type MineD = TdsD & { prefs: TdsPrefs & { tan: string; pan: string }; states: { key: string; name: string }[]; entityOwn: boolean };
const ROLES: [string, string][] = [["OWNER", "Owner"], ["PARTNER", "Partner"], ["DIRECTOR", "Director"], ["KARTA", "Karta"], ["MANAGER", "Manager"], ["ACCOUNTANT", "Accountant"]];
export function MineTab({ d, ui, save }: { d: MineD; ui: Ui; save: Save }) {
  const { T, hi } = ui, r = useRun(save), [f, setF] = useState(d.prefs), set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const cap = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10), text = (k: "person" | "flat" | "road" | "area" | "district" | "email" | "phone" | "pin", label: string, max: number, mode?: "numeric" | "email", tip?: { en: string; hi: string }) => <Field ui={ui} label={label} tip={tip}><input value={f[k]} maxLength={max} inputMode={mode} disabled={!d.write} onChange={(e) => set({ [k]: mode === "numeric" ? e.target.value.replace(/\D/g, "") : e.target.value })} className={box} /></Field>;
  const go = () => { const { tan, pan, ...tds } = f; void r.run("setup", { action: "setup", tan, pan, tds }, T("Saved.", "Save हो गया।")); };
  return (
    <>
      <Note r={r} />
      <form onSubmit={(e) => { e.preventDefault(); go(); }} className={`${card} space-y-3`}>
        <p className="text-[13px] text-muted">{T("The statements and the challans need this. In English letters, as it stands on the papers.", "Statement और challan में यही लिखा जाता है। English अक्षरों में, जैसा काग़ज़ों पर है।")}</p>
        <div className="grid grid-cols-2 gap-2">
          <Field ui={ui} label="TAN" tip={{ en: "4 letters, 5 digits, 1 letter: the number of those who keep back TDS. It is made once; your CA applies for it.", hi: "4 अक्षर, 5 अंक, 1 अक्षर: TDS काटने वालों का नंबर। एक बार बनता है; CA बनवा देते हैं।" }}><input value={f.tan} disabled={!d.write} onChange={(e) => set({ tan: cap(e.target.value) })} className={`${box} uppercase`} /></Field>
          <Field ui={ui} label={T("PAN of the business", "कारोबार का PAN")}><input value={f.pan} disabled={!d.write} onChange={(e) => set({ pan: cap(e.target.value) })} className={`${box} uppercase`} /></Field>
          {text("person", T("Who signs", "Sign कौन करेगा"), 75)}
          <Field ui={ui} label={T("Their post", "उनका पद")}><select value={f.role} disabled={!d.write} onChange={(e) => set({ role: e.target.value })} className={box}><option value="">{T("Choose", "चुनें")}</option>{ROLES.map(([k, v]) => <option key={k} value={k}>{v}</option>)}{f.role && !ROLES.some(([k]) => k === f.role) && <option value={f.role}>{f.role}</option>}</select></Field>
          <Field ui={ui} label={T("Their PAN", "उनका PAN")}><input value={f.ppan} disabled={!d.write} onChange={(e) => set({ ppan: cap(e.target.value) })} className={`${box} uppercase`} /></Field>
          {text("phone", T("Mobile number", "Mobile number"), 10, "numeric")}
        </div>
        {text("email", "E-mail", 75, "email")}
        <div className="grid grid-cols-2 gap-2">{text("flat", T("Shop or flat number", "दुकान या flat नंबर"), 25)}{text("road", T("Road", "सड़क"), 25)}{text("area", T("Area", "इलाक़ा"), 25)}{text("district", T("City or district", "शहर या ज़िला"), 25)}
          <Field ui={ui} label={T("State", "राज्य")}><select value={f.state} disabled={!d.write} onChange={(e) => set({ state: e.target.value })} className={box}><option value="">{T("Choose", "चुनें")}</option>{d.states.map((s) => <option key={s.key} value={s.key}>{s.name}</option>)}</select></Field>{text("pin", "PIN code", 6, "numeric")}</div>
        {d.entityOwn && <label className="flex min-h-10 items-center gap-2 text-[13px]"><input type="checkbox" checked={f.prof} disabled={!d.write} onChange={(e) => set({ prof: e.target.checked })} className="h-4 w-4 shrink-0" />{T("My work is a profession: doctor, lawyer, CA, architect, designer …", "मेरा काम profession है: doctor, वकील, CA, architect, designer …")}</label>}
        {d.write && <button type="submit" disabled={!!r.busy} className={mainBtn}><Spin on={r.busy === "setup"} />{T("Save", "Save करें")}</button>}
      </form>
      <details className={card}><summary className="min-h-9 cursor-pointer text-sm font-semibold">{T("What your CA should check", "CA क्या-क्या जाँचें")}</summary><ul className="list-disc space-y-1 pl-4 text-[13px]">{TDS_CHECK.map((c) => <li key={c.en}>{S(c, hi)}</li>)}</ul><Hint>{T("Rates and limits: Income-tax Act, 2025, for the year 2026-27.", "Rate और सीमाएँ: Income-tax Act, 2025, साल 2026-27 के लिए।")}</Hint></details>
    </>
  );
}
