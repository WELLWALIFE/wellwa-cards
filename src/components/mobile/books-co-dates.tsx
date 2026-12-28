"use client";
// "Dates" on the page Company: what a private company has to do by which day, one list at a time. A line opens to say why, to lead to the place
// where the paper is made, and to be marked as done with the number the Registrar's portal gave. Days are counted in lib/books-co-dates.ts.
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { S, listBox, type Ui } from "@/components/mobile/books-parts";
import { follow, type CoPart } from "@/components/mobile/books-co-parts";
import { Chips } from "@/components/mobile/books-form-parts";
import { box, Empty, Field, Fold, Hint, Note, Spin, type Run } from "@/components/mobile/books-tds-parts";
import { chipOf, dayOf, mainBtn, money, plainBtn } from "@/components/mobile/gst-parts";
import type { CoDate, DateState } from "@/lib/books-co-dates";
import type { datesView } from "@/lib/books-co-view";

export type DatesD = { dates: ReturnType<typeof datesView> };
type Group = "todo" | "later" | "done" | "off";
const OF: Record<DateState, Group> = { late: "todo", soon: "todo", later: "later", done: "done", off: "off" };
const GROUPS: [Group, string, string][] = [["todo", "To do", "करना है"], ["later", "Later", "बाद में"], ["done", "Done", "हो गया"], ["off", "Not needed", "ज़रूरत नहीं"]];
const EMPTY: Record<Group, [string, string]> = { todo: ["Nothing is due in the next 60 days.", "अगले 60 दिन में कुछ नहीं करना है।"], later: ["Nothing further ahead.", "आगे के लिए कुछ नहीं है।"], done: ["Nothing is marked as done yet.", "अभी कुछ “हो गया” नहीं लिखा है।"], off: ["Nothing here.", "यहाँ कुछ नहीं है।"] };

/** Under the name of a date: how it stands. */
function stands(v: CoDate, today: string, { T, hi }: Ui): string {
  const end = v.more ?? v.due, day = dayOf(end, hi), left = Math.round((Date.parse(end) - Date.parse(today)) / 864e5);
  switch (v.state) {
    case "late": return [T(`Last day was ${day}`, `आख़िरी तारीख़ ${day} थी`), v.fee > 0 && T(`late fee so far ${money(v.fee)}`, `अब तक late fee ${money(v.fee)}`)].filter(Boolean).join(" · ");
    case "soon": return left === 0 ? T("Today is the last day", "आज आख़िरी दिन है") : T(`By ${day} · ${left} ${left === 1 ? "day" : "days"} left`, `${day} तक · ${left} दिन बाक़ी`);
    case "later": return T(`By ${day}`, `${day} तक`);
    case "done": return [T(`Done on ${dayOf(v.done?.day ?? "", false)}`, `${dayOf(v.done?.day ?? "", true)} को हुआ`), v.done?.ref, v.over > 0 && T(`${v.over} days late`, `${v.over} दिन देर से`)].filter(Boolean).join(" · ");
    default: return v.why ? S(v.why, hi) : T("Marked as not needed", "“ज़रूरत नहीं” लिखा है");
  }
}
const LEADS: Record<string, [string, string]> = { meet: ["Open the meeting", "Meeting खोलें"], new: ["Write the meeting down", "Meeting लिखें"], forms: ["Figures for this form", "इस form के आँकड़े"], people: ["Open the person", "व्यक्ति का ब्योरा खोलें"] };

function More({ v, today, ui, r, may, go }: { v: CoDate; today: string; ui: Ui; r: Run; may: boolean; go: CoPart<DatesD>["go"] }) {
  const { T, hi } = ui, [no, setNo] = useState<"" | "no">(""), [day, setDay] = useState(today), [ref, setRef] = useState(""), body = { action: "done", year: v.y, key: v.key }, lead = v.go && (LEADS[v.go.includes("open=new-") ? "new" : new URLSearchParams(v.go).get("r") ?? ""] ?? null);
  return (
    <>
      <p className="text-[13px]">{S(v.sub, hi)}</p>
      {v.more && <Hint>{T(`By the Act the last day was ${dayOf(v.due, false)}; a circular gave time until ${dayOf(v.more, false)}. After that the fee counts from the first day.`, `क़ानून से आख़िरी दिन ${dayOf(v.due, true)} था; सरकार ने ${dayOf(v.more, true)} तक समय दिया। उसके बाद fee पहली तारीख़ से गिनी जाती है।`)}</Hint>}
      {v.guess && <Hint>{T("Counted from the last day on which the yearly members' meeting can be held. It moves when that meeting is written down.", "यह members की सालाना meeting के आख़िरी संभव दिन से गिना है। Meeting लिखते ही तारीख़ बदल जाएगी।")}</Hint>}
      {!v.more && v.latest && v.latest !== v.due && <Hint>{T(`Some count a day more (${dayOf(v.latest, false)}). The app shows the day that is right either way.`, `कुछ लोग एक दिन ज़्यादा गिनते हैं (${dayOf(v.latest, true)})। App वह दिन दिखाता है जो दोनों तरह से सही है।`)}</Hint>}
      {v.fee > 0 && <Hint>{T("₹100 for every day and form. The portal shows the exact sum.", "हर form पर रोज़ ₹100। सही रक़म portal दिखाता है।")}</Hint>}
      <Hint>{T("Rule", "नियम")}: <span lang="en">{v.rule}</span></Hint>
      {v.go && lead && <button type="button" onClick={() => follow(go, v.go ?? "")} className={plainBtn}>{T(lead[0], lead[1])}<ArrowRight className="h-4 w-4" aria-hidden /></button>}
      {may && v.tick && (v.done || v.hand ? <button type="button" disabled={!!r.busy} onClick={() => void r.run("done", { ...body, on: false }, T("The mark is taken away.", "निशान हटा दिया।"))} className={plainBtn}><Spin on={r.busy === "done"} />{T("Take the mark away", "निशान हटाएँ")}</button> : (
        <form onSubmit={(e) => { e.preventDefault(); void r.run("done", { ...body, ref, ...(no ? { no: true } : { day }) }, no ? T("Written down as not needed.", "“ज़रूरत नहीं” लिख लिया।") : T("Written down as done.", "“हो गया” लिख लिया।")); }} className="space-y-2 rounded-xl border border-border bg-surface p-2">
          <Chips ui={ui} label={T("How does it stand?", "इसका क्या हुआ?")} at={no} set={setNo} of={[["", "It is done", "हो गया"], ["no", "Not needed", "ज़रूरत नहीं"]]} />
          <div className="grid gap-2 sm:grid-cols-2">
            {!no && <Field ui={ui} label={T("On which day", "किस दिन")}><input type="date" required value={day} max={today} onChange={(e) => setDay(e.target.value)} className={box} /></Field>}
            <Field ui={ui} label={no ? T("Why not", "क्यों नहीं") : T("Number it got (SRN), if any", "मिला हुआ नंबर (SRN), हो तो")}><input value={ref} maxLength={160} onChange={(e) => setRef(e.target.value)} className={box} /></Field>
          </div>
          <Note r={r} />
          <button type="submit" disabled={!!r.busy || (!!no && !ref.trim())} className={mainBtn}><Spin on={r.busy === "done"} />{T("Save", "Save करें")}</button>
        </form>))}
    </>
  );
}

export function DatesTab({ d, ui, go, open, r, may }: CoPart<DatesD>) {
  const { T, hi } = ui, x = d.dates, at = x.rows.find((v) => v.key === open), [picked, setPicked] = useState<Group | "">(""), of = (g: Group) => x.rows.filter((v) => OF[v.state] === g), grp: Group = picked || (at ? OF[at.state] : of("todo").length ? "todo" : "later"), list = of(grp), rows = grp === "done" ? [...list].reverse() : list;
  return (
    <>
      <Hint>{T("The app counts the days and makes the papers. Your CA or CS gives the forms to the Registrar.", "App दिन गिनता है और काग़ज़ बनाता है। Registrar (MCA) को form आपके CA या CS देते हैं।")}</Hint>
      {!x.born && <button type="button" onClick={() => go({ r: "about" })} className="block w-full rounded-2xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-left text-sm font-semibold text-amber-900">{T("On which day was the company formed? The dates need it.", "Company किस दिन बनी? तारीख़ें इसी से गिनी जाती हैं।")} <span className="underline">{T("Fill it in", "भरें")} →</span></button>}
      {x.kyc.map((p) => <button key={p.id} type="button" onClick={() => go({ r: "people", open: p.id })} className="block w-full rounded-2xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-left text-sm font-semibold text-amber-900">{p.day ? T(`The last KYC of ${p.name} (DIR-3 KYC) was on ${dayOf(p.day, false)}, long ago. Let your CA look up on the MCA portal whether one is due now.`, `${p.name} का पिछला KYC (DIR-3 KYC) ${dayOf(p.day, true)} को हुआ था, काफ़ी पहले। CA से MCA portal पर दिखवाएँ कि अभी करना है या नहीं।`) : T(`When was the last KYC of ${p.name} (DIR-3 KYC)? Without it the next one cannot be told.`, `${p.name} का पिछला KYC (DIR-3 KYC) कब हुआ? इसके बिना अगली तारीख़ नहीं बताई जा सकती।`)} <span className="underline">{p.day ? T("Open", "खोलें") : T("Fill it in", "भरें")} →</span></button>)}
      <div className="flex flex-wrap gap-2">{GROUPS.map(([k, en, h]) => { const n = of(k).length; return <button key={k} type="button" aria-pressed={grp === k} onClick={() => { r.clear(); setPicked(k); go({ open: "" }); }} className={chipOf(grp === k)}>{T(en, h)}{n ? ` · ${n}` : ""}</button>; })}</div>
      {!open && <Note r={r} />}
      {rows.length ? <div className={listBox}>{rows.map((v) => <div key={v.key} id={`list-${v.key}`} className="scroll-mt-20"><Fold on={open === v.key} flip={() => { r.clear(); go({ open: open === v.key ? "" : v.key }); }} label={S(v.say, hi)} sub={stands(v, d.today, ui)} tone={v.state === "late" ? "danger" : undefined}><More v={v} today={d.today} ui={ui} r={r} may={may} go={go} /></Fold></div>)}</div> : <Empty>{T(EMPTY[grp][0], EMPTY[grp][1])}</Empty>}
    </>
  );
}
