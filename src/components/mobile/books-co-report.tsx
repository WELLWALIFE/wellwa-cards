"use client";
// "Directors' report" on the page Company, in three steps: the questions only the people of the company can answer, each asked once and used in
// the report, in the notes to the accounts and in the forms; the few figures and days of the year; and the report itself, part by part, where
// own words can replace the draft. What was touched is sent, nothing else, so two people can work on the same year.
import { useState } from "react";
import { S, listBox, paiseIn, rupees } from "@/components/mobile/books-parts";
import { count, DocBlocks, Gaps, type CoPart } from "@/components/mobile/books-co-parts";
import { Chips, Part } from "@/components/mobile/books-form-parts";
import { FileButtons } from "@/components/mobile/books-files";
import { box, Field, Fold, Hint, Note, Spin } from "@/components/mobile/books-tds-parts";
import { card, chipOf, lab, mainBtn, plainBtn } from "@/components/mobile/gst-parts";
import { FieldTip } from "@/components/field-tip";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { fyName, fyStart } from "@/lib/books-assets";
import type { Answer, CoYear, Pay } from "@/lib/books-co";
import { asksFor, PARTS_OF, usual, type Ask, type AskPart } from "@/lib/books-co-asks";
import type { reportView } from "@/lib/books-co-view";
import { plainOf, textsOf, type Block } from "@/lib/doc-blocks";

export type ReportD = { report: ReturnType<typeof reportView> };
type P = CoPart<ReportD>;
type Three = { f: string; m: string; t: string };
type Sums = { salary: string; commission: string; other: string };
/** What was changed on the page and not saved yet. */
type Edit = { ask: Record<string, Answer | null>; own: Record<string, string | null>; pay: Record<string, Sums>; dividend?: string; staff?: Three; harass?: { got: string; done: string; open: string }; small?: CoYear["small"]; audit?: string; signed?: string };
const NOTHING: Edit = { ask: {}, own: {}, pay: {} };
type Tools = { x: P; e: Edit; put: (v: Partial<Edit>) => void };
const whole = (s: string) => Math.max(0, Math.round(Number(s.replace(/[,\s]/g, "")) || 0)), many = <T extends Record<string, string>>(v: T) => Object.fromEntries(Object.entries(v).map(([k, s]) => [k, whole(s)]));
const ready = (e: Edit) => ({ ask: e.ask, own: e.own, pay: Object.fromEntries(Object.entries(e.pay).map(([k, p]): [string, Pay] => [k, { salary: paiseIn(p.salary), commission: paiseIn(p.commission), other: paiseIn(p.other) }])), ...(e.dividend === undefined ? {} : { dividend: paiseIn(e.dividend) }), ...(e.staff ? { staff: many(e.staff) } : {}), ...(e.harass ? { harass: many(e.harass) } : {}), ...(e.small === undefined ? {} : { small: e.small }), ...(e.audit === undefined ? {} : { audit: e.audit }), ...(e.signed === undefined ? {} : { signed: e.signed }) });
const touched = (e: Edit) => Object.keys(e.ask).length + Object.keys(e.own).length + Object.keys(e.pay).length + (["dividend", "staff", "harass", "small", "audit", "signed"] as const).filter((k) => e[k] !== undefined).length;

/* ---------------- the questions ---------------- */

const answerOf = (z: Tools, k: string): Answer | null => (z.e.ask[k] !== undefined ? z.e.ask[k] : z.x.d.report.t.ask[k] ?? null);
const isOpen = (z: Tools, a: Ask) => { const r = answerOf(z, a.k); return !r || (r.a !== usual(a) && !r.t.trim()); };
function Question({ a, z }: { a: Ask; z: Tools }) {
  const { ui, may } = z.x, { T, hi } = ui, r = answerOf(z, a.k), set = (v: Answer | null) => z.put({ ask: { ...z.e.ask, [a.k]: v } });
  return (
    <fieldset disabled={!may} className="px-3 py-2">
      <legend className="float-left mb-1 w-full text-sm font-semibold">{S(a.say, hi)}{a.tip && <FieldTip lang={ui.lang} en={a.tip.en} hi={a.tip.hi} />}</legend>
      <div className="clear-both flex flex-wrap gap-2">{(["no", "yes"] as const).map((k) => <button key={k} type="button" aria-pressed={r?.a === k} onClick={() => set(r?.a === k ? null : { a: k, t: r?.t ?? "" })} className={chipOf(r?.a === k)}>{k === "yes" ? T("Yes", "हाँ") : T("No", "नहीं")}</button>)}</div>
      {r && r.a !== usual(a) && <div className="pt-2"><Field ui={ui} label={`${S(a.more, hi)} (English)`}><textarea rows={3} value={r.t} maxLength={4000} onChange={(ev) => set({ a: r.a, t: ev.target.value })} className={box} /></Field></div>}
    </fieldset>
  );
}
function Questions({ z }: { z: Tools }) {
  const { d, ui, may } = z.x, { T, hi } = ui, all = asksFor(d.report.short), free = all.filter((a) => a.calm && !answerOf(z, a.k)), hand = all.filter((a) => !a.calm && isOpen(z, a));
  const rest = async () => { if (await confirmSheet({ hi, title: T(`The usual answer to ${free.length} questions?`, `${free.length} सवालों का आम जवाब दें?`), body: free.map((a) => `${S(a.say, hi)} ${a.calm === "yes" ? T("Yes.", "हाँ।") : T("No.", "नहीं।")}`).join("\n"), ok: T("Yes, it is so", "हाँ, ऐसा ही है") })) z.put({ ask: { ...z.e.ask, ...Object.fromEntries(free.map((a) => [a.k, { a: a.calm ?? "no", t: "" } as Answer])) } }); };
  return (
    <>
      <Hint>{T("Each question is asked once and used in the report, in the notes to the accounts and in the forms. What you write goes into English papers.", "हर सवाल एक बार पूछा जाता है और report, हिसाब के notes और forms, तीनों में काम आता है। जो लिखेंगे वह English काग़ज़ों में जाएगा।")}</Hint>
      {may && free.length > 0 && <button type="button" onClick={() => void rest()} className={plainBtn}>{T(`Usual answer for the ${free.length} open ones`, `बाक़ी ${free.length} का आम जवाब दें`)}</button>}
      {hand.length > 0 && <Hint>{T(`${hand.length} of them only a person can answer: they have no usual answer.`, `इनमें से ${hand.length} का जवाब ख़ुद देना होगा: उनका कोई आम जवाब नहीं है।`)}</Hint>}
      {(Object.keys(PARTS_OF) as AskPart[]).map((k) => { const list = all.filter((a) => a.part === k), open = list.filter((a) => isOpen(z, a)).length; return <section key={k} className={listBox}><h2 className="px-3 pt-3 pb-1 text-sm font-bold">{S(PARTS_OF[k], hi)}{open > 0 && <span className="font-normal text-muted"> · {T(`${open} open`, `${open} बाक़ी`)}</span>}</h2>{list.map((a) => <Question key={a.k} a={a} z={z} />)}</section>; })}
    </>
  );
}

/* ---------------- figures and days ---------------- */

function Numbers({ z }: { z: Tools }) {
  const { d, ui, may } = z.x, { T, hi } = ui, v = d.report, t = v.t, after = v.over ? { min: fyStart(d.y + 1), max: d.today } : null;
  const three = (was: { f: number; m: number; t: number } | null): Three => z.e.staff ?? { f: String(was?.f ?? ""), m: String(was?.m ?? ""), t: String(was?.t ?? "") }, bad = z.e.harass ?? { got: String(t.harass?.got ?? ""), done: String(t.harass?.done ?? ""), open: String(t.harass?.open ?? "") };
  const num = (label: string, value: string, set: (s: string) => void) => <Field ui={ui} label={label}><input inputMode="numeric" value={value} onChange={(e) => set(e.target.value)} className={box} /></Field>, st = three(t.staff);
  const payOf = (p: ReportD["report"]["pay"][number]): Sums => z.e.pay[p.id] ?? { salary: rupees(p.salary), commission: rupees(p.commission), other: rupees(p.other) };
  return (
    <fieldset disabled={!may} className="space-y-3">
      {after ? (
        <Part title={T("Days", "तारीख़ें")}>
          <div className="grid gap-2 sm:grid-cols-2">
            <Field ui={ui} label={T("The auditor signed the audit report on", "Auditor ने audit report पर किस दिन sign किया")} tip={{ en: "The day on the auditor's report. It goes into AOC-4.", hi: "Auditor की report पर लिखी तारीख़। यह AOC-4 में जाती है।" }}><input type="date" value={z.e.audit ?? t.audit} {...after} onChange={(e) => z.put({ audit: e.target.value })} className={box} /></Field>
            <Field ui={ui} label={T("The directors signed their report on", "Directors ने अपनी report पर किस दिन sign किया")}><input type="date" value={z.e.signed ?? t.signed} {...after} onChange={(e) => z.put({ signed: e.target.value })} className={box} /></Field>
          </div>
        </Part>
      ) : <Hint>{T(`The year runs until 31 March ${d.y + 1}. The report is made after that; what you write now is kept.`, `साल 31 मार्च ${d.y + 1} तक चलेगा। Report उसके बाद बनती है; अभी जो लिखेंगे वह रहेगा।`)}</Hint>}
      <Part title={T("Dividend", "Dividend")}><Field ui={ui} label={T("For one share ₹ (empty = none)", "एक share पर ₹ (ख़ाली = नहीं)")} tip={{ en: "What the Board recommends. It then stands in the agenda of the Board, in the notice to the members and in the report.", hi: "जितने की Board सिफ़ारिश करे। फिर यह Board के agenda, members के notice और report में अपने आप आ जाता है।" }}><input inputMode="decimal" value={z.e.dividend ?? rupees(t.dividend)} onChange={(e) => z.put({ dividend: e.target.value })} className={`${box} sm:max-w-60`} /></Field></Part>
      {v.pay.length > 0 && (
        <Part title={T("Pay of the directors in the year", "साल भर में directors का पैसा")}>
          {v.pay.map((p) => { const s = payOf(p), set = (k: keyof Sums, w: string) => z.put({ pay: { ...z.e.pay, [p.id]: { ...s, [k]: w } } }); return <div key={p.id} className="space-y-1"><p className="text-[13px] font-semibold">{p.name}{p.slips && p.salary > 0 && !z.e.pay[p.id] && <span className="font-normal text-muted"> · {T("from the salary slips", "salary slips से")}</span>}</p><div className="grid grid-cols-3 gap-2">{([["salary", T("Salary ₹", "तनख़्वाह ₹")], ["commission", T("Commission ₹", "Commission ₹")], ["other", T("Other ₹", "और ₹")]] as const).map(([k, label]) => <Field key={k} ui={ui} label={label}><input inputMode="decimal" value={s[k]} onChange={(e) => set(k, e.target.value)} className={box} /></Field>)}</div></div>; })}
        </Part>
      )}
      <Part title={T(`People at work on 31 March ${d.y + 1}`, `31 मार्च ${d.y + 1} को काम करने वाले`)}><div className="grid grid-cols-3 gap-2">{num(T("Women", "महिलाएँ"), st.f, (f) => z.put({ staff: { ...st, f } }))}{num(T("Men", "पुरुष"), st.m, (m) => z.put({ staff: { ...st, m } }))}{num("Transgender", st.t, (n) => z.put({ staff: { ...st, t: n } }))}</div></Part>
      <Part title={T("Complaints of sexual harassment", "यौन उत्पीड़न की शिकायतें")}><div className="grid grid-cols-3 items-end gap-2">{num(T("Received", "आईं"), bad.got, (got) => z.put({ harass: { ...bad, got } }))}{num(T("Settled", "निपटीं"), bad.done, (n) => z.put({ harass: { ...bad, done: n } }))}{num(T("Open over 90 days", "90 दिन से ऊपर बाक़ी"), bad.open, (open) => z.put({ harass: { ...bad, open } }))}</div><Hint>{T("Write 0 when there were none.", "एक भी न हो तो 0 लिखें।")}</Hint></Part>
      <Part title={T("Small company?", "Small company?")}><Hint>{S(v.small.why, hi)}</Hint><Chips ui={ui} label={T("What holds for this year", "इस साल के लिए क्या मानें")} at={z.e.small ?? t.small} set={(small) => z.put({ small })} of={[["", "As the app counts", "जैसा app गिने"], ["yes", "Small", "Small"], ["no", "Not small", "Small नहीं"]]} tip={{ en: "A small company writes a shorter report, gives the shorter return MGT-7A and needs two Board meetings a year. Your CA has the last word.", hi: "Small company की report छोटी होती है, return छोटा (MGT-7A) होता है और साल में दो Board meetings काफ़ी हैं। आख़िरी बात CA की।" }} /></Part>
    </fieldset>
  );
}

/* ---------------- the report ---------------- */

/** The draft as plain words, to go on from. */
const wordsOf = (blocks: Block[]) => blocks.flatMap((b) => (b.t === "table" ? b.rows.map((r) => r.join("  ")) : textsOf(b))).map(plainOf).filter(Boolean).join("\n\n");
function Report({ z }: { z: Tools }) {
  const { d, ui, may } = z.x, { T, hi } = ui, v = d.report, [at, setAt] = useState(""), own = (k: string) => z.e.own[`rep:${k}`] !== undefined ? z.e.own[`rep:${k}`] : v.parts.find((p) => p.k === k)?.own ? v.t.own[`rep:${k}`] ?? null : null, set = (k: string, s: string | null) => z.put({ own: { ...z.e.own, [k]: s } });
  return (
    <>
      {!v.over && <Hint>{T(`The year is not over: the figures are those until today.`, `साल अभी पूरा नहीं हुआ: आँकड़े आज तक के हैं।`)}</Hint>}
      <section className={card}><FileButtons ui={ui} word query={`what=co-report&y=${d.y}`}><h2 className="text-sm font-bold">{T(`Report of the Board for ${fyName(d.y)}`, `${fyName(d.y)} की Board report`)}</h2><Gaps gaps={v.gaps} ui={ui} /></FileButtons></section>
      {v.ratios.length > 0 && (
        <Part title={T("Ratios that moved by more than a quarter", "Ratios जो एक-चौथाई से ज़्यादा बदले")}>
          <Hint>{T("The notes to the accounts have to say why.", "हिसाब के notes में वजह लिखनी होती है।")}</Hint>
          {v.ratios.map((q) => <Field key={q.k} ui={ui} label={`${S(q.name, hi)}: ${q.was} → ${q.now}`}><input disabled={!may} value={z.e.own[`ratio:${q.k}`] ?? q.why} maxLength={600} placeholder={T("Why", "वजह")} onChange={(e) => set(`ratio:${q.k}`, e.target.value || null)} className={box} /></Field>)}
        </Part>
      )}
      <section className={listBox}>
        {v.parts.map((p) => { const mine = own(p.k); return (
          <Fold key={p.k} on={at === p.k} flip={() => setAt(at === p.k ? "" : p.k)} label={S(p.title, hi)} sub={[mine !== null && T("own words", "अपने शब्द"), p.gaps.length > 0 && mine === null && T(`${p.gaps.length} open`, `${p.gaps.length} जगह ख़ाली`)].filter(Boolean).join(" · ") || undefined}>
            {mine === null ? <DocBlocks blocks={p.blocks} /> : <Field ui={ui} label={T("Your words (English); an empty line begins a new paragraph", "आपके शब्द (English); ख़ाली लाइन से नया paragraph")}><textarea rows={8} disabled={!may} value={mine} maxLength={4000} onChange={(e) => set(`rep:${p.k}`, e.target.value)} className={box} /></Field>}
            {may && <button type="button" onClick={() => set(`rep:${p.k}`, mine === null ? wordsOf(p.blocks) : null)} className={plainBtn}>{mine === null ? T("Write it in own words", "अपने शब्दों में लिखें") : T("Use the app's draft", "App का मसौदा लें")}</button>}
          </Fold>); })}
      </section>
    </>
  );
}

const STEPS = [["ask", "Questions", "सवाल"], ["year", "Figures and days", "आँकड़े और तारीख़ें"], ["text", "The report", "Report"]] as const;
export function ReportTab(x: P) {
  const { d, ui, go, open, r, may, touch } = x, { T } = ui, [e, setE] = useState<Edit>(NOTHING), put = (v: Partial<Edit>) => { touch(true); setE((was) => ({ ...was, ...v })); }, z: Tools = { x, e, put }, left = asksFor(d.report.short).filter((a) => isOpen(z, a)).length, step = STEPS.find(([k]) => k === open)?.[0] ?? (left ? "ask" : "text"), n = touched(e);
  const save = async () => { if (await r.run("year", { action: "year", year: d.y, data: ready(e) }, T("Saved. The report, the notes and the forms use it now.", "Save हो गया। Report, notes और forms में अब यही आएगा।"))) setE(NOTHING); };
  return (
    <>
      <div className="flex flex-wrap gap-2">{STEPS.map(([k, en, h]) => <button key={k} type="button" aria-pressed={step === k} onClick={() => { r.clear(); go({ open: k }); }} className={chipOf(step === k)}>{T(en, h)}{k === "ask" && left ? ` · ${count(left)}` : ""}</button>)}</div>
      {step === "ask" ? <Questions z={z} /> : step === "year" ? <Numbers z={z} /> : <Report z={z} />}
      <Note r={r} />
      {may && n > 0 && <div className="app-bar-lift sticky bottom-20 z-[31] flex items-center gap-3 rounded-2xl border border-border bg-surface p-2 shadow-lg lg:bottom-4"><button type="button" disabled={!!r.busy} onClick={() => void save()} className={mainBtn}><Spin on={r.busy === "year"} />{T("Save", "Save करें")}</button><span className={lab}>{T(`${n} ${n === 1 ? "change" : "changes"} not saved`, `${n} बदलाव save नहीं हुए`)}</span><button type="button" onClick={() => { touch(false); setE(NOTHING); }} className="ml-auto min-h-10 px-2 text-[13px] font-semibold text-muted underline">{T("Undo", "वापस लें")}</button></div>}
    </>
  );
}
