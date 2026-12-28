"use client";
// "Details" on the page "Year end" (docs/ca-books.md): what the income tax asks for and the books cannot know. The owner or the CA types it
// once for a year, and everything is saved with one button. Which questions stand here follows from who owns the business: one person, HUF,
// firm, LLP or company. Kept in ms_book_years.data.tax (lib/books-tax-in.ts); every change stays in the history of the books.
import { useState, type ReactNode } from "react";
import { Plus, X } from "lucide-react";
import { paiseIn, S, type BooksApi, type Ui } from "@/components/mobile/books-parts";
import { box, Field, Hint, Note, Spin, useRun } from "@/components/mobile/books-tds-parts";
import type { YearD } from "@/components/mobile/books-year-parts";
import { card, chipOf, dayOf, lab, mainBtn, money, plainBtn } from "@/components/mobile/gst-parts";
import { FieldTip } from "@/components/field-tip";
import { isFirm, isOwn, type Say } from "@/lib/books-accounts";
import { fyEnd, fyName, fyStart, type AssetData } from "@/lib/books-assets";
import { blockKey, blockSay } from "@/lib/books-blocks";
import { ASSET_CLASSES, NEW_ACT } from "@/lib/books-law";
import type { OtherKind, TaxIn } from "@/lib/books-tax-in";
import type { Presumed } from "@/lib/books-turnover";

export type AskD = YearD & { ask: { t: TaxIn; blocks: { key: string; say: Say; open: number; from: string }[]; /** the first year of the books: values of machines come from the last return */ first: boolean; over: boolean; part: boolean; begin: string; presumed: Pick<Presumed, "ok" | "why" | "prof">; sofar: number; /** left over from the year before, by the books */ before: { loss: number; wear: number } | null } };

const str = (p: number | null) => (p ? String(p / 100) : ""), said = (p: number | null) => (p === null ? "" : String(p / 100));
type Text = "off" | "loss" | "wear" | "early" | "expect" | "cut" | "form168";
type Form = Omit<TaxIn, Text | "other" | "adj" | "paid" | "blocks" | "before" | "free"> & Record<Text, string> & { other: { k: OtherKind; what: string; p: string }[]; adj: { what: string; p: string; minus: boolean }[]; paid: { day: string; p: string }[]; blocks: Record<string, string> };
const toForm = (t: TaxIn): Form => ({ ...t, off: str(t.off), loss: str(t.loss), wear: str(t.wear), early: str(t.early), cut: str(t.cut), expect: said(t.expect), form168: said(t.form168), other: t.other.map((r) => ({ ...r, p: str(r.p) })), adj: t.adj.map((r) => ({ what: r.what, p: str(Math.abs(r.p)), minus: r.p < 0 })), paid: t.paid.map((r) => ({ day: r.day, p: str(r.p) })), blocks: Object.fromEntries(Object.entries(t.blocks).map(([k, p]) => [k, said(p)])) });
const fromForm = (f: Form) => ({ ...f, off: paiseIn(f.off), loss: paiseIn(f.loss), wear: paiseIn(f.wear), early: paiseIn(f.early), cut: paiseIn(f.cut), expect: f.expect.trim() ? paiseIn(f.expect) : null, form168: f.form168.trim() ? paiseIn(f.form168) : null, other: f.other.map((r) => ({ ...r, p: paiseIn(r.p) })), adj: f.adj.map((r) => ({ what: r.what, p: (r.minus ? -1 : 1) * Math.abs(paiseIn(r.p)) })), paid: f.paid.map((r) => ({ day: r.day, p: paiseIn(r.p) })), blocks: Object.fromEntries(Object.entries(f.blocks).filter(([, p]) => p.trim()).map(([k, p]) => [k, paiseIn(p)])) });

type Tools = { f: Form; put: (v: Partial<Form>) => void; ui: Ui; d: AskD };
const Part = ({ title, children }: { title: string; children: ReactNode }) => <section className={`${card} space-y-3`}><h2 className="text-sm font-bold">{title}</h2>{children}</section>;
const Tick = ({ on, set, children }: { on: boolean; set: (v: boolean) => void; children: ReactNode }) => <label className="flex min-h-10 items-start gap-2 text-[13px]"><input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0" /><span>{children}</span></label>;
function Chips<K extends string>({ label, tip, of, at, set, ui }: { label: string; tip?: Say; of: [K, string, string][]; at: K; set: (k: K) => void; ui: Ui }) {
  return <div role="group" aria-label={label}><span className={lab}>{label}{tip && <FieldTip lang={ui.lang} en={tip.en} hi={tip.hi} />}</span><div className="mt-1 flex flex-wrap gap-2">{of.map(([k, en, hi]) => <button key={k || "none"} type="button" aria-pressed={at === k} onClick={() => set(k)} className={chipOf(at === k)}>{ui.T(en, hi)}</button>)}</div></div>;
}
/** An amount in rupees. `minus`: it may be below zero, so the phone shows the whole keyboard. */
function Money({ k, label, tip, minus, x }: { k: Text; label: string; tip?: Say; minus?: boolean; x: Tools }) {
  return <Field ui={x.ui} label={label} tip={tip}><input {...(minus ? {} : { inputMode: "decimal" as const })} value={x.f[k]} onChange={(e) => x.put({ [k]: e.target.value })} className={box} /></Field>;
}
const Add = ({ say, go }: { say: string; go: () => void }) => <button type="button" onClick={go} className={plainBtn}><Plus className="h-4 w-4" aria-hidden />{say}</button>;
const Off = ({ say, go }: { say: string; go: () => void }) => <button type="button" aria-label={say} onClick={go} className="grid h-11 w-9 shrink-0 place-items-center text-muted"><X className="h-4 w-4" aria-hidden /></button>;

export function AskTab({ d, ui, save }: { d: AskD; ui: Ui; save: BooksApi["save"] }) {
  const { T } = ui, r = useRun(save, "/year"), [f, setF] = useState(() => toForm(d.ask.t)), x: Tools = { f, put: (v) => setF((was) => ({ ...was, ...v })), ui, d }, may = d.write || d.ca;
  return (
    <form onSubmit={(e) => { e.preventDefault(); void r.run("tax", { action: "tax", year: d.y, tax: fromForm(f) }, T("Saved. Income tax and the other sheets use it now.", "Save हो गया। Income tax और बाक़ी sheets में अब यही लगेगा।")); }}>
      <fieldset disabled={!may} className="space-y-3">
        <Hint>{T(`For the year ${fyName(d.y)}. Leave empty what does not apply.`, `साल ${fyName(d.y)} के लिए। जो लागू न हो, ख़ाली छोड़ें।`)}</Hint>
        <Taxed x={x} /><Outside x={x} /><Machines x={x} /><Paid x={x} />
        {d.ask.over && <Part title={T("The return", "Return")}><Field ui={ui} label={T("Given on", "किस दिन दी")} tip={{ en: "Interest and fee are counted up to this day.", hi: "ब्याज और fee इसी दिन तक गिनी जाती है।" }}><input type="date" value={f.filed} min={fyStart(d.y + 1)} max={d.today} onChange={(e) => x.put({ filed: e.target.value })} className={box} /></Field></Part>}
        <Note r={r} />
        {may && <button type="submit" disabled={!!r.busy} className={mainBtn}><Spin on={r.busy === "tax"} />{T("Save", "Save करें")}</button>}
      </fieldset>
    </form>
  );
}

/* ---------------- how it is taxed ---------------- */

function Taxed({ x }: { x: Tools }) {
  const { f, put, ui, d } = x, { T, hi } = ui, e = d.entity, own = isOwn(e), p = d.ask.presumed, old = d.y < NEW_ACT;
  return (
    <Part title={T("How it is taxed", "Tax कैसे लगेगा")}>
      {own && <Chips ui={ui} label={T("Regime", "Tax की व्यवस्था")} at={f.regime} set={(regime) => put({ regime })} of={[["", "New", "नई"], ["old", "Old", "पुरानी"]]} tip={old ? { en: "The new one holds unless Form 10-IEA was given by the return's last day. The old one has higher rates, but deductions such as 80C.", hi: "नई व्यवस्था अपने आप लगती है। पुरानी के लिए return की आख़िरी तारीख़ तक Form 10-IEA देना होता है। पुरानी में दर ज़्यादा है पर 80C जैसी छूट मिलती है।" } : { en: "The new one holds unless the old one is chosen in the return. The old one has higher rates, but deductions for savings, insurance and so on.", hi: "नई व्यवस्था अपने आप लगती है; पुरानी return में चुननी होती है। पुरानी में दर ज़्यादा है पर बचत, बीमा वग़ैरह की छूट मिलती है।" }} />}
      {e === "prop" && f.regime === "old" && !f.abroad && <Chips ui={ui} label={T("Age of the owner in this year", "इस साल मालिक की उम्र")} at={f.age} set={(age) => put({ age })} of={[["", "Under 60", "60 से कम"], ["60", "60 to 79", "60 से 79"], ["80", "80 or more", "80 या ज़्यादा"]]} />}
      {e === "company" && <Chips ui={ui} label={T("Rate of the company", "Company की दर")} at={f.rate} set={(rate) => put({ rate })} of={[["", "25%", "25%"], ["co30", "30%", "30%"], ["co22", "22%", "22%"], ["co15", "15%", "15%"]]} tip={{ en: "25% for sales up to ₹400 crore two years before, else 30%. 22% or 15% only when the company has chosen them by their form; your CA knows.", hi: "दो साल पहले की बिक्री ₹400 करोड़ तक हो तो 25%, नहीं तो 30%। 22% या 15% तभी जब company ने form देकर चुना हो; CA को पता होगा।" }} />}
      <Chips ui={ui} label={T("What kind of work?", "काम किस तरह का है?")} at={f.work} set={(work) => put({ work })} of={[["trade", "Trade, making, service", "दुकान, निर्माण, सेवा"], ["prof", "Profession", "Profession"], ["agent", "Commission, agency", "Commission, agency"]]} tip={{ en: "Profession: doctor, lawyer, engineer, architect, accountant, technical consultant, interior decorator, IT, film artist, company secretary. Limits for the audit and the presumptive scheme differ.", hi: "Profession: doctor, वकील, engineer, architect, accountant, technical consultant, interior decorator, IT, film कलाकार, company secretary। Audit और presumptive तरीक़े की limit अलग होती है।" }} />
      {e !== "company" && e !== "llp" && (
        <>
          {p.ok || f.presume ? <Tick on={f.presume} set={(presume) => put({ presume })}>{T("Declare the income by the presumptive scheme: 6% of what came by bank and 8% of the rest, or more (a profession: 50%)", "कमाई presumptive तरीक़े से बताएँ: bank से आए का 6% और बाक़ी का 8%, या ज़्यादा (profession: 50%)")}</Tick> : p.why.map((s) => <Hint key={s.en}>{T("The presumptive scheme cannot be used: ", "Presumptive तरीक़ा नहीं लिया जा सकता: ")}{S(s, hi)}</Hint>)}
          <Tick on={f.used} set={(used) => put({ used })}>{T("The presumptive scheme was used in one of the five years before", "पिछले पाँच सालों में कभी presumptive तरीक़ा लिया था")}</Tick>
          {f.presume && <Tick on={f.long} set={(long) => put({ long })}>{T("One of these is there: director of a company, unlisted shares, anything abroad, gains on shares or property, farm income above ₹5,000. Then the short form ITR-4 is closed.", "इनमें से कुछ है: किसी company में director, unlisted share, विदेश में कुछ भी, share या property का फ़ायदा, खेती की कमाई ₹5,000 से ज़्यादा। तब छोटा form ITR-4 नहीं चलेगा।")}</Tick>}
        </>
      )}
      {own && <Tick on={f.abroad} set={(abroad) => put({ abroad })}>{T("Lives abroad (non-resident)", "विदेश में रहते हैं (non-resident)")}</Tick>}
    </Part>
  );
}

/* ---------------- what is not in the books ---------------- */

const KIND: [OtherKind, string, string][] = [["salary", "Salary", "तनख़्वाह (नौकरी)"], ["house", "Rent of a house", "मकान का किराया"], ["interest", "Interest", "ब्याज"], ["other", "Something else", "कुछ और"]];
function Outside({ x }: { x: Tools }) {
  const { f, put, ui, d } = x, { T } = ui, a = d.ask, own = isOwn(d.entity), firm = isFirm(d.entity), set = <K extends "other" | "adj">(k: K, i: number, v: Partial<Form[K][number]>) => put({ [k]: f[k].map((r, n) => (n === i ? { ...r, ...v } : r)) }), drop = (k: "other" | "adj", i: number) => put({ [k]: f[k].filter((_, n) => n !== i) });
  return (
    <Part title={T("Income and loss outside these books", "जो कमाई या नुक़सान इन किताबों में नहीं है")}>
      {a.part && <Money x={x} k="early" minus label={T(`Profit from 1 April until the books began on ${dayOf(a.begin, false)} ₹`, `1 अप्रैल से किताबें शुरू होने (${dayOf(a.begin, true)}) तक का मुनाफ़ा ₹`)} tip={{ en: "Before depreciation. A loss with a minus.", hi: "घिसावट से पहले का। नुक़सान हो तो आगे minus लगाएँ।" }} />}
      {!a.over && <Money x={x} k="expect" minus label={T("Profit you expect for the whole year ₹", "पूरे साल का मुनाफ़ा कितना लगता है ₹")} tip={{ en: `Before depreciation${firm ? " and partners' pay" : ""}, for the advance tax. So far it is ${money(a.sofar)}. Empty: the app goes on as in the months until now.`, hi: `घिसावट${firm ? " और partners के पैसे" : ""} से पहले का, advance tax के लिए। अब तक ${money(a.sofar)} है। ख़ाली छोड़ें तो app मानेगा कि आगे भी ऐसा ही चलेगा।` }} />}
      {own && (
        <div className="space-y-2">
          <span className={lab}>{T("Other income of the owner", "मालिक की दूसरी कमाई")}<FieldTip lang={ui.lang} en="As it is taxed: salary after the standard deduction, rent after the 30% and the loan's interest (a loss with a minus)." hi="जितने पर tax लगता है: तनख़्वाह standard deduction घटाकर, किराया 30% और loan का ब्याज घटाकर (नुक़सान हो तो minus लगाकर)।" /></span>
          {f.other.map((r, i) => <div key={i} className="flex flex-wrap items-center gap-2 rounded-xl border border-border p-2 sm:flex-nowrap sm:border-0 sm:p-0"><select aria-label={T("Kind", "किस तरह की")} value={r.k} onChange={(e) => set("other", i, { k: e.target.value as OtherKind })} className={`${box} sm:!w-44`}>{KIND.map(([k, en, h]) => <option key={k} value={k}>{T(en, h)}</option>)}</select><input aria-label={T("From where", "कहाँ से")} placeholder={T("From where", "कहाँ से")} value={r.what} maxLength={80} onChange={(e) => set("other", i, { what: e.target.value })} className={`${box} !w-auto min-w-0 flex-1`} /><input aria-label={T("Amount ₹", "रक़म ₹")} placeholder="₹" value={r.p} onChange={(e) => set("other", i, { p: e.target.value })} className={`${box} !w-28`} /><Off say={T("Take it off", "हटाएँ")} go={() => drop("other", i)} /></div>)}
          <Add say={T("Add other income", "दूसरी कमाई जोड़ें")} go={() => put({ other: [...f.other, { k: "salary", what: "", p: "" }] })} />
        </div>
      )}
      {own && f.regime === "old" && <Money x={x} k="off" label={T("Deductions of the old regime in all (80C, 80D …) ₹", "पुरानी व्यवस्था की कुल छूट (80C, 80D …) ₹")} />}
      <div className="grid gap-2 sm:grid-cols-2">
        <Money x={x} k="loss" label={T("Business loss from earlier years ₹", "पिछले सालों का कारोबारी नुक़सान ₹")} tip={{ en: "As in the last return. It counts only if that return was given in time, for eight years.", hi: "जैसा पिछली return में है। तभी गिना जाता है जब वह return समय पर दी हो, आठ साल तक।" }} />
        <Money x={x} k="wear" label={T("Depreciation left over from earlier years ₹", "पिछले सालों की बची घिसावट ₹")} tip={{ en: "“Unabsorbed depreciation” in the last return.", hi: "पिछली return में “unabsorbed depreciation”।" }} />
      </div>
      {a.before && (a.before.loss || a.before.wear) ? <Hint>{T(`By these books ${fyName(d.y - 1)} left a loss of ${money(a.before.loss)} and depreciation of ${money(a.before.wear)}.`, `इन किताबों से ${fyName(d.y - 1)} का नुक़सान ${money(a.before.loss)} और घिसावट ${money(a.before.wear)} बची।`)}</Hint> : null}
      <div className="space-y-2">
        <span className={lab}>{T("Added to the income or taken off, by the CA", "कमाई में जोड़ना या घटाना, CA के कहने पर")}<FieldTip lang={ui.lang} en="For instance personal expenses in the shop's books, a penalty, or a cost the law lets off twice." hi="जैसे दुकान के हिसाब में लिखा घर का ख़र्चा, जुर्माना, या कोई ख़र्चा जिस पर क़ानून ज़्यादा छूट देता है।" /></span>
        {f.adj.map((r, i) => <div key={i} className="flex flex-wrap items-center gap-2 rounded-xl border border-border p-2 sm:flex-nowrap sm:border-0 sm:p-0"><select aria-label={T("Added or taken off", "जोड़ना या घटाना")} value={r.minus ? "-" : "+"} onChange={(e) => set("adj", i, { minus: e.target.value === "-" })} className={`${box} sm:!w-44`}><option value="+">{T("Add", "जोड़ें")}</option><option value="-">{T("Take off", "घटाएँ")}</option></select><input aria-label={T("For what", "किस बात का")} placeholder={T("For what", "किस बात का")} value={r.what} maxLength={120} onChange={(e) => set("adj", i, { what: e.target.value })} className={`${box} !w-auto min-w-0 flex-1`} /><input aria-label={T("Amount ₹", "रक़म ₹")} placeholder="₹" inputMode="decimal" value={r.p} onChange={(e) => set("adj", i, { p: e.target.value })} className={`${box} !w-28`} /><Off say={T("Take it off", "हटाएँ")} go={() => drop("adj", i)} /></div>)}
        <Add say={T("Add a line", "एक लाइन जोड़ें")} go={() => put({ adj: [...f.adj, { what: "", p: "", minus: false }] })} />
      </div>
    </Part>
  );
}

/* ---------------- machines ---------------- */

const BLOCKS = [...new Set(ASSET_CLASSES.map((c) => blockKey({ cls: c.key, way: "it", bp: c.bp } as AssetData)))];
/** Only for the first year of the books: later the app carries the values on by itself. */
function Machines({ x }: { x: Tools }) {
  const { f, put, ui, d } = x, { T, hi } = ui, keys = [...new Set([...d.ask.blocks.filter((b) => b.open > 0).map((b) => b.key), ...Object.keys(f.blocks)])], rest = BLOCKS.filter((k) => !keys.includes(k)), guess = new Map(d.ask.blocks.map((b) => [b.key, b])); if (!d.ask.first && !Object.keys(f.blocks).length) return null;
  return (
    <Part title={T(`Machines, furniture, vehicles on 1 April ${d.y}`, `1 अप्रैल ${d.y} को मशीन, furniture, गाड़ी`)}>
      <Hint>{T("Their value by the depreciation chart of the last return. Empty: the app works it out from the price and the day.", "पिछली return के depreciation chart वाली क़ीमत। ख़ाली छोड़ें तो app दाम और तारीख़ से निकालेगा।")}</Hint>
      {keys.map((k) => { const g = guess.get(k); return <Field key={k} ui={ui} label={`${S(blockSay(k), hi)} ₹`}><input inputMode="decimal" value={f.blocks[k] ?? ""} placeholder={g && g.from !== "typed" ? T(`the app says ${money(g.open)}`, `app के हिसाब से ${money(g.open)}`) : ""} onChange={(e) => put({ blocks: { ...f.blocks, [k]: e.target.value } })} className={box} /></Field>; })}
      {rest.length > 0 && <select aria-label={T("Another kind", "और किस्म")} value="" onChange={(e) => { if (e.target.value) put({ blocks: { ...f.blocks, [e.target.value]: "" } }); }} className={box}><option value="">{T("Another kind and rate …", "और किस्म, और दर …")}</option>{rest.map((k) => <option key={k} value={k}>{S(blockSay(k), hi)}</option>)}</select>}
    </Part>
  );
}

/* ---------------- what is paid already ---------------- */

function Paid({ x }: { x: Tools }) {
  const { f, put, ui, d } = x, { T } = ui, own = isOwn(d.entity), form = d.y >= NEW_ACT ? "Form 168" : "Form 26AS", set = (i: number, v: Partial<Form["paid"][number]>) => put({ paid: f.paid.map((r, n) => (n === i ? { ...r, ...v } : r)) }), last = d.ask.over ? d.today : fyEnd(d.y) < d.today ? fyEnd(d.y) : d.today;
  return (
    <Part title={T("Tax already cut or paid", "पहले से कटा या भरा tax")}>
      <Money x={x} k="form168" label={T(`TDS and TCS in ${form}, in all ₹`, `${form} में कुल TDS और TCS ₹`)} tip={{ en: `${form} on the income tax portal shows what others deposited in your name. The app compares it with the books.`, hi: `Income tax portal पर ${form} में दिखता है कि दूसरों ने आपके नाम कितना जमा किया। App इसे किताबों से मिलाता है।` }} />
      {own && <Money x={x} k="cut" label={T("TDS on the owner's other income ₹", "मालिक की दूसरी कमाई पर कटा TDS ₹")} />}
      <div className="space-y-2">
        <span className={lab}>{T("Income tax paid that is not in the books", "भरा हुआ income tax जो किताबों में नहीं है")}<FieldTip lang={ui.lang} en="Paid from the owner's own account. What was paid from the shop's bank or cash is in the books already." hi="जो मालिक ने अपने निजी खाते से भरा। दुकान के bank या नक़द से भरा हुआ किताबों में पहले से है।" /></span>
        {f.paid.map((r, i) => <div key={i} className="flex items-center gap-2"><input type="date" aria-label={T("Paid on", "कब भरा")} value={r.day} min={fyStart(d.y)} max={last} onChange={(e) => set(i, { day: e.target.value })} className={`${box} !w-auto min-w-0 flex-1`} /><input aria-label={T("Amount ₹", "रक़म ₹")} placeholder="₹" inputMode="decimal" value={r.p} onChange={(e) => set(i, { p: e.target.value })} className={`${box} !w-32`} /><Off say={T("Take it off", "हटाएँ")} go={() => put({ paid: f.paid.filter((_, n) => n !== i) })} /></div>)}
        <Add say={T("Add a payment", "Payment जोड़ें")} go={() => put({ paid: [...f.paid, { day: "", p: "" }] })} />
      </div>
    </Part>
  );
}
