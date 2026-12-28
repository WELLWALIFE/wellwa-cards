"use client";
// The first list of the TDS page (docs/ca-books.md): what is to be done now. What is late stands on top; one line is open at a time, and
// each one can be finished where it stands. The figures come ready from lib/books-tds-view.ts.
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { BOOKS, LineLink, listBox, paiseIn, rupees, S, type BooksApi, type Person, type Ui } from "@/components/mobile/books-parts";
import { box, CutForm, Empty, Field, Fold, Hint, moreBtn, Note, percent, PersonForm, Spin, useRun, type Run, type WithMoney } from "@/components/mobile/books-tds-parts";
import { LooseForm, OwedList } from "@/components/mobile/books-tds-pay";
import { card, dayOf, mainBtn, money, plainBtn } from "@/components/mobile/gst-parts";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { fyName } from "@/lib/books-assets";
import type { FixRow, GroupView, PersonView, StatView, Todo, Unnamed } from "@/lib/books-tds-view";

export type TodoD = WithMoney & { todo: Todo; n: number; people: Person[] };
type P = { d: TodoD; ui: Ui; r: Run };
const Part = ({ title, children }: { title: string; children: ReactNode }) => <section className={listBox}><h2 className="px-3 pt-3 text-sm font-bold">{title}</h2>{children}</section>;
export const quarterSay = (s: Pick<StatView, "from" | "to">, hi: boolean) => { const m = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString(hi ? "hi-IN" : "en-IN", { month: "short", timeZone: "UTC" }); return `${m(s.from)}–${m(s.to)} ${s.to.slice(0, 4)}`; };
export const statTitle = (s: Pick<StatView, "form" | "from" | "to">, hi: boolean) => `Form ${s.form} · ${quarterSay(s, hi)}`;

export function TodoTab({ d, ui, save }: { d: TodoD; ui: Ui; save: BooksApi["save"] }) {
  const { T, hi, q, amp } = ui, t = d.todo, r = useRun(save), [open, setOpen] = useState(""), flip = (k: string) => setOpen(open === k ? "" : k), fold = (k: string) => ({ on: open === k, flip: () => flip(k) }), p = { d, ui, r };
  return (
    <>
      <Note r={r} />
      {(t.tan || t.pans.length > 0) && <Link href={`${BOOKS}/tds?tab=${t.tan ? "mine" : "people"}${amp}`} className="block rounded-2xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-sm text-amber-900"><b>{t.tan ? T("Your TAN is missing", "आपका TAN नहीं लिखा है") : T(`PAN missing: ${t.pans.map((x) => x.name).join(", ")}`, `PAN नहीं है: ${t.pans.map((x) => x.name).join(", ")}`)}</b> <span>{t.tan ? T("Without it TDS can neither be deposited nor filed. Your CA applies for it once.", "इसके बिना TDS न जमा होता है, न file। CA इसे एक बार बनवा देते हैं।") : T("Without it more tax is kept back.", "इसके बिना ज़्यादा TDS कटता है।")}</span> →</Link>}
      <Sales key={t.ask ?? 0} {...p} />
      {t.owed.length > 0 && <Part title={T("To deposit", "जमा करना है")}><OwedList owed={t.owed} d={d} ui={ui} r={r} open={open} flip={flip} /></Part>}
      {t.statements.length > 0 && <Part title={T("Statements to file", "Statement file करनी है")}>{t.statements.map((s) => <LineLink key={`${s.y}${s.form}${s.q}`} href={`${BOOKS}/tds?tab=quarters&y=${s.y}${amp}`} label={statTitle(s, hi)} sub={s.changed ? T("Something changed after it was filed: ask your CA about a correction", "File होने के बाद कुछ बदला है: correction के लिए CA से पूछें") : s.late ? T(`Was due on ${dayOf(s.due, false)}; late fee so far ${money(s.fee)}`, `${dayOf(s.due, true)} तक करनी थी; अब तक late fee ${money(s.fee)}`) : T(`By ${dayOf(s.due, false)}`, `${dayOf(s.due, true)} तक`)} tone={s.late || s.changed ? "danger" : undefined} value={money(s.tax)} />)}</Part>}
      {t.groups.length > 0 && <Part title={T("To keep back", "TDS काटना है")}>{t.groups.map((g) => <Fold key={g.key} {...fold(g.key)} label={g.name} sub={`${S(g.say, hi)} · ${T(`${money(g.sum)} in ${fyName(g.y)}`, `${fyName(g.y)} में ${money(g.sum)}`)}`} value={money(g.todo)}><Group g={g} {...p} /></Fold>)}</Part>}
      {t.unnamed.length > 0 && <Part title={T("Who got this money?", "यह पैसा किसे दिया?")}>{t.unnamed.map((u) => <Fold key={`${u.y}${u.acc}`} {...fold(`${u.y}${u.acc}`)} label={S(u.name, hi)} sub={T(`${u.n} without a name in ${fyName(u.y)}; TDS may apply: ${u.limit.en}`, `${fyName(u.y)} में ${u.n} बिना नाम के; TDS लग सकता है: ${u.limit.hi}`)} value={money(u.sum)}><Named u={u} {...p} /></Fold>)}</Part>}
      {t.pay.length > 0 && <Part title={T("Salaries with TDS", "Salary जिन पर TDS है")}>{t.pay.map((s) => <Fold key={s.party} {...fold(`pay ${s.party}`)} label={s.name} sub={T(`Looks like ${money(s.year)} this year`, `इस साल लगभग ${money(s.year)} बनेगी`)} value={T(`${money(s.month)} a month`, `${money(s.month)} महीना`)}>
        <p className="text-[13px]">{T(`Tax of the year ${money(s.tax)}, kept back so far ${money(s.cut)}. For the ${s.left} months that are left that is ${money(s.month)} each. Write it on the salary slip under TDS.`, `साल का tax ${money(s.tax)}, अब तक काटा ${money(s.cut)}। बचे ${s.left} महीनों में हर महीने ${money(s.month)}। इसे salary slip में TDS में लिखें।`)}</p>
        <Hint>{T("Worked out with the new tax regime and the standard deduction. If they chose the old regime, your CA tells you the amount.", "नए tax regime और standard deduction से निकाला है। पुराना regime चुना हो तो रकम CA बताएँगे।")}</Hint>
        {d.owner && <Link href={`/poster/biz/salary${q}`} className={plainBtn}>{T("Salary slips", "Salary slips")}</Link>}{!s.pan && d.write && <PersonForm p={{ key: s.party, name: s.name, side: "e", pan: "" }} d={d} ui={ui} r={r} />}</Fold>)}</Part>}
      {t.fix.length + t.loose.length + (t.gap ? 1 : 0) > 0 && (
        <Part title={T("To put right", "ठीक करना है")}>
          {t.fix.map((f) => <Fold key={f.id} {...fold(f.id)} label={f.name} sub={fixSay(f, ui)} tone="danger" value={money(f.tax)}><Fix f={f} {...p} /></Fold>)}
          {t.loose.map((l) => <Fold key={l.id} {...fold(l.id)} label={T(`${l.tcs ? "TCS" : "TDS"} deposited on ${dayOf(l.day, false)}`, `${dayOf(l.day, true)} को जमा ${l.tcs ? "TCS" : "TDS"}`)} sub={T("Whose tax was it?", "यह किसका tax था?")} value={money(l.paise)}>{d.write && <LooseForm l={l} owed={t.owed} d={d} ui={ui} r={r} />}</Fold>)}
          {t.gap && <LineLink href={`${BOOKS}/ledger?acc=tds_pay${amp}`} label={T("The account “TDS to deposit” says something else", "“TDS जमा करना है” खाते में कुछ और लिखा है")} sub={T(`The account ${money(t.gap.books)}, this page ${money(t.gap.register)}. An entry by hand is not known here: open it and tap “TDS on this payment”.`, `खाते में ${money(t.gap.books)}, इस page पर ${money(t.gap.register)}। हाथ से लिखी कोई entry यहाँ नहीं है: उसे खोलकर “इस भुगतान पर TDS” दबाएँ।`)} />}
        </Part>)}
      {t.later.length > 0 && <Part title={T("Later", "बाद में")}>{t.later.map((g) => <Fold key={g.key} {...fold(g.key)} label={g.name} sub={T(`${g.say.en}: once a year, with the last month's rent, by ${dayOf(g.wait, false)}`, `${g.say.hi}: साल में एक बार, आख़िरी महीने के किराये के साथ, ${dayOf(g.wait, true)} तक`)} value={money(g.todo)}><Group g={g} {...p} /></Fold>)}</Part>}
      {t.abroad.map((a) => <p key={a.name} className="rounded-xl border border-border bg-surface px-3 py-2 text-[13px]">{T(`${a.name} lives abroad (${money(a.sum)} this year): the rate and Form 144 are your CA's to say.`, `${a.name} विदेश में हैं (इस साल ${money(a.sum)}): rate और Form 144 आपके CA बताएँगे।`)}</p>)}
      {d.n === 0 && !t.later.length && <Empty>{T("Nothing is to be done. The app looks at every purchase, expense and salary and tells you here when TDS applies.", "अभी कुछ नहीं करना। App हर ख़रीद, ख़र्च और salary देखता है और TDS लगने पर यहाँ बताता है।")}</Empty>}
    </>
  );
}

/* ---------------- last year's sales ---------------- */

function Sales({ d, ui, r }: P) {
  const { T } = ui, t = d.todo, [v, setV] = useState(rupees(t.last ?? 0)), [edit, setEdit] = useState(false), firm = d.entity !== "prop" && d.entity !== "huf", year = t.ask ?? d.years[0] - 1;
  if (t.ask === null && !edit) return t.small && t.last !== null ? <p className="text-[13px] text-muted">{T(`Sales of ${fyName(year)}: ${money(t.last)}. Below the limit a single owner keeps back TDS only on high rents and very large contracts.`, `${fyName(year)} की बिक्री: ${money(t.last)}। इतनी बिक्री पर एक मालिक को सिर्फ़ बड़े किराये और बहुत बड़े ठेकों पर TDS काटना होता है।`)}{t.typed && d.write && <button type="button" onClick={() => setEdit(true)} className="ml-1 min-h-9 font-semibold text-brand-ink underline">{T("Change", "बदलें")}</button>}</p> : null;
  return (
    <form onSubmit={(e) => { e.preventDefault(); void r.run("sales", { action: "sales", year, paise: paiseIn(v) }, T("Saved.", "Save हो गया।")).then((ok) => { if (ok) setEdit(false); }); }} className={`${card} border-amber-300`}>
      <p className="text-sm font-semibold">{T(`How much did you sell in ${fyName(year)}, without GST?`, `${fyName(year)} में GST छोड़कर कितनी बिक्री हुई?`)}</p>
      <Hint>{firm ? T("Above ₹10 crore TDS also applies to goods bought from one seller for more than ₹50 lakh.", "₹10 करोड़ से ज़्यादा हो तो एक ही seller से ₹50 लाख से ऊपर के माल पर भी TDS लगता है।") : T("A single owner has to keep back TDS only after a year above ₹1 crore (a profession: ₹50 lakh).", "एक मालिक को TDS तभी काटना होता है जब पिछले साल ₹1 करोड़ से ज़्यादा बिक्री हुई हो (profession में ₹50 लाख)।")}</Hint>
      {d.write && <div className="flex flex-wrap items-center gap-2"><input aria-label={T("Sales ₹", "बिक्री ₹")} inputMode="decimal" value={v} placeholder="₹" onChange={(e) => setV(e.target.value)} className={`${box} max-w-56`} /><button type="submit" disabled={!!r.busy || v.trim() === ""} className={mainBtn}><Spin on={r.busy === "sales"} />{T("Save", "Save करें")}</button></div>}
    </form>
  );
}

/* ---------------- one person's payments ---------------- */

function Group({ g, d, ui, r }: P & { g: GroupView }) {
  const { T, hi } = ui, [who, setWho] = useState(false), partner = g.payee.startsWith("partner:"), bp = g.items[0]?.bp ?? 0;
  const why = <p className="text-[13px]">{T(`TDS ${percent(bp)}, because it is ${g.limit.en}.`, `TDS ${percent(bp)}, क्योंकि यह ${g.limit.hi} है।`)} {g.pan ? <span className="text-muted">PAN {g.pan}</span> : <b className="text-danger">{T("No PAN: the rate is higher.", "PAN नहीं है: rate ज़्यादा लगता है।")}</b>} {d.write && <button type="button" onClick={() => setWho(!who)} className="min-h-9 font-semibold text-brand-ink underline">{g.pan ? T("Change who this is", "इनका ब्यौरा बदलें") : T("Add the PAN", "PAN लिखें")}</button>}</p>;
  if (!d.write) return <>{why}<ul className="text-[13px]">{g.items.map((i) => <li key={i.id} className="flex justify-between gap-3"><span>{dayOf(i.day, hi)} · {money(i.paise)}</span><span className="tabular-nums">{money(i.tax)}</span></li>)}</ul></>;
  if (who) return <>{why}<PersonForm p={{ key: g.payee, name: g.name, pan: g.pan, ...(partner ? { side: "partner" as const } : {}) }} d={d} ui={ui} r={r} done={() => setWho(false)} /></>;
  return <><CutForm items={g.items} kind={g.kind} ui={ui} r={r} note={why} />{g.n > g.items.length && <Hint>{T(`${g.n - g.items.length} more come when these are written.`, `${g.n - g.items.length} और इनके बाद आएँगे।`)}</Hint>}</>;
}

/* ---------------- payments without a name ---------------- */

function Named({ u, d, ui, r }: P & { u: Unnamed }) {
  const { T, hi, amp } = ui, [off, setOff] = useState<string[]>([]), ids = u.ids.filter((i) => !off.includes(i.id)).map((i) => i.id), name = S(u.name, hi);
  const never = async () => { if (await confirmSheet({ hi, title: T(`Never TDS on “${name}”?`, `“${name}” पर कभी TDS नहीं?`), body: T("For expenses that are always small or only material. The app does not ask about them any more; you can change it under People.", "जो ख़र्चे हमेशा छोटे हों या सिर्फ़ सामान के हों। App इनके बारे में नहीं पूछेगा; “लोग” में जाकर बदल सकते हैं।"), ok: T("Yes, never", "हाँ, कभी नहीं") })) void r.run("never", { action: "never", acc: u.acc }, T("Saved.", "Save हो गया।")); };
  if (u.acc.startsWith("asset:")) return <LineLink href={`${BOOKS}/setup?tab=asset${amp}`} label={T("Write who sold it", "किसने बेचा, वह लिखें")} sub={T("In Settings, under machines and buildings", "Settings में, machine और building में")} />;
  return (
    <>
      <ul className="divide-y divide-border rounded-xl border border-border bg-surface">{u.ids.map((i) => <li key={i.id}><label className="flex min-h-10 items-center gap-2 px-2 py-1 text-[13px]">{d.write && u.ids.length > 1 && <input type="checkbox" checked={!off.includes(i.id)} onChange={(e) => setOff(e.target.checked ? off.filter((k) => k !== i.id) : [...off, i.id])} className="h-4 w-4 shrink-0" />}<span className="min-w-0 flex-1 break-words">{dayOf(i.day, hi)}{i.note && <span className="text-muted"> · {i.note}</span>}</span><span className="shrink-0 tabular-nums">{money(i.paise)}</span></label></li>)}</ul>
      {d.write && <><Hint>{T("Tick the ones that went to one person, then say who it was.", "एक ही व्यक्ति वाले चुनें, फिर बताएँ कि वह कौन है।")}</Hint><PersonForm key={ids.length ? "some" : "none"} p={{}} d={d} ui={ui} r={r} people={d.people} ids={ids} head={{ acc: u.acc, name, all: !off.length }} kind0={u.kind} /><button type="button" disabled={!!r.busy} onClick={() => void never()} className={plainBtn}><Spin on={r.busy === "never"} />{T(`TDS never applies to “${name}”`, `“${name}” पर TDS कभी नहीं लगता`)}</button></>}
    </>
  );
}

/* ---------------- to put right ---------------- */

const fixSay = (f: FixRow, { T }: Ui) => (f.why === "lost" ? T(`The payment of ${dayOf(f.day, false)} is not in the books any more`, `${dayOf(f.day, true)} का भुगतान अब हिसाब में नहीं है`) : f.why === "changed" ? T(`The payment was ${money(f.was)}, now it is ${money(f.now)}`, `भुगतान ${money(f.was)} था, अब ${money(f.now)} है`) : T("The PAN is known now; the TDS was written without it", "PAN अब मालूम है; TDS बिना PAN के लिखा था"));
function Fix({ f, d, ui, r }: P & { f: FixRow }) {
  const { T, amp } = ui, id = f.id, btn = (key: string, body: Record<string, unknown>, say: string, done: string, tone = "") => <button type="button" disabled={!!r.busy} onClick={() => void r.run(key, { ...body, id }, done)} className={`${tone || moreBtn}`}><Spin on={r.busy === key} />{say}</button>;
  if (!d.write) return <Hint>{T("The owner puts this right.", "इसे मालिक ठीक करेंगे।")}</Hint>;
  if (f.tied) return <><p className="text-[13px]">{T("Its tax is on a challan. If the tax really changes, take the challan back first.", "इसका tax एक challan में है। Tax सच में बदलना हो तो पहले वह challan हटाएँ।")}</p><div className="flex flex-wrap gap-2">{f.why !== "lost" && btn("keep", { action: "keep" }, T("The tax stays as it is", "Tax जैसा है वैसा रहे"), T("Noted.", "लिख लिया।"))}<Link href={`${BOOKS}/tds?tab=challans${amp}`} className={plainBtn}>{T("Challans", "Challan")}</Link></div></>;
  return (
    <div className="flex flex-wrap gap-2">
      {f.why === "lost" ? btn("uncut", { action: "uncut", reason: "Payment gone" }, T("Take the TDS back too", "TDS भी हटाएँ"), T("Taken back.", "हटा दिया।"), `${plainBtn} text-danger`) : <>{btn("again", { action: "again" }, T("Work it out again", "फिर से निकालें"), T("Written anew.", "नए सिरे से लिख दिया।"))}{btn("keep", { action: "keep" }, T("The tax stays as it is", "Tax जैसा है वैसा रहे"), T("Noted.", "लिख लिया।"))}</>}
    </div>
  );
}

/* ---------------- one payment, opened from its entry ---------------- */

type One = { id: string; row: { id: string; name: string; how: string; tax_paise: number; note: string } | null; kind: string; payee: string; person: Pick<PersonView, "key" | "name" | "pan" | "type" | "kind" | "few" | "abroad" | "cert">; day: string; paise: number; has: number } & GroupView["items"][number];
export function OneEntry({ d, ui, save, setKind }: { d: TodoD & { one: One }; ui: Ui; save: BooksApi["save"]; setKind: (k: string) => void }) {
  const { T, hi, amp } = ui, o = d.one, r = useRun(save), [who, setWho] = useState<"" | "them" | "other">(""), buy = o.id.startsWith("purchase:"), link = (k: "them" | "other", say: string) => <button type="button" onClick={() => setWho(k)} className="mr-3 min-h-9 text-[13px] font-semibold text-brand-ink underline">{say}</button>, them = who === "them" && !!o.payee;
  return (
    <>
      <Link href={`${BOOKS}/entry?id=${encodeURIComponent(o.id)}${amp}`} className={plainBtn}>← {T("Back to the entry", "Entry पर वापस")}</Link>
      <p className="flex items-baseline justify-between gap-3 text-sm"><span className="min-w-0 break-words"><b>{S(o.acc, hi)}</b> <span className="text-muted">{[dayOf(o.day, hi), o.note].filter(Boolean).join(" · ")}</span></span><b className="shrink-0 tabular-nums">{money(o.paise)}</b></p>
      <Note r={r} />
      {o.row ? (
        <section className={card}><p className="text-sm font-semibold">{o.row.how === "skip" ? T("No TDS on this payment", "इस भुगतान पर TDS नहीं") : T(`TDS of ${money(o.row.tax_paise)} is written`, `${money(o.row.tax_paise)} का TDS लिखा है`)}</p><p className="text-[13px] text-muted">{[o.row.name, o.row.note].filter(Boolean).join(" · ")}</p><Link href={`${BOOKS}/tds?tab=list&y=${d.y}${amp}`} className="inline-flex min-h-9 items-center text-[13px] font-semibold text-brand-ink underline">{T("In the register", "Register में देखें")}</Link></section>
      ) : !d.write ? <Hint>{T("Nothing is written about TDS on this payment.", "इस भुगतान पर TDS के बारे में कुछ नहीं लिखा।")}</Hint> : !o.payee || who ? (
        <section className={card}>{buy && !o.payee ? <p className="text-sm">{T("Write the supplier's name on the purchase first.", "पहले ख़रीद पर सप्लायर का नाम लिखें।")}</p> : <PersonForm key={who} p={them ? { ...o.person, ...(o.payee.startsWith("partner:") ? { side: "partner" as const } : {}) } : {}} d={d} ui={ui} r={r} people={d.people} ids={them ? undefined : [o.id]} kind0={o.kind} done={() => setWho("")} />}</section>
      ) : (
        <section className={`${card} space-y-3`}>
          <p className="text-sm"><b>{o.person.name || o.payee.replace(/^[a-z]+:/, "")}</b> {o.person.pan ? <span className="text-muted">PAN {o.person.pan}</span> : <span className="font-semibold text-danger">{T("no PAN", "PAN नहीं")}</span>}<br />{link("them", o.person.pan ? T("Change their details", "इनका ब्यौरा बदलें") : T("Add the PAN", "PAN लिखें"))}{!buy && link("other", T("It went to somebody else", "यह किसी और को दिया था"))}</p>
          <Field ui={ui} label={T("What was the payment for?", "भुगतान किस बात का था?")}><select value={o.kind} onChange={(e) => setKind(e.target.value)} className={box}><option value="">{T("Choose", "चुनें")}</option>{d.kinds.map((k) => <option key={k.key} value={k.key}>{S(k.say, hi)}{k.form === "141" ? " (Form 141)" : ""}</option>)}</select></Field>
          {o.kind && <CutForm key={o.kind} items={[o]} kind={o.kind} ui={ui} r={r} />}
        </section>
      )}
    </>
  );
}

