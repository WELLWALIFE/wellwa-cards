"use client";
// "The company" on the page Company: what stands on every paper and in every form, typed once: CIN, registered office, shares, work, auditor,
// and who lent the money the books show. Name and PAN of the company stand in the settings of the books and are only shown here.
import Link from "next/link";
import { useState } from "react";
import { Chips, Part, Tick } from "@/components/mobile/books-form-parts";
import { BOOKS, paiseIn, rupees, S } from "@/components/mobile/books-parts";
import type { CoPart } from "@/components/mobile/books-co-parts";
import { box, Field, Hint, Note, Spin } from "@/components/mobile/books-tds-parts";
import { card, mainBtn, money } from "@/components/mobile/gst-parts";
import { fyName } from "@/lib/books-assets";
import { cinSays, LENDERS, type Auditor, type CoPrefs, type Lender } from "@/lib/books-co";
import type { aboutView } from "@/lib/books-co-view";
import { CO_CHECK } from "@/lib/books-law";

export type AboutD = { about: ReturnType<typeof aboutView> };
type Text = "cin" | "office" | "email" | "phone" | "site" | "work" | "nic";
export function AboutTab({ d, ui, go, r, may }: CoPart<AboutD>) {
  const { T, hi, q } = ui, v = d.about, [f, setF] = useState<Omit<CoPrefs, "face" | "auth"> & { face: string; auth: string }>(() => ({ ...v.co, face: rupees(v.co.face), auth: rupees(v.co.auth) })), put = (n: Partial<typeof f>) => setF((was) => ({ ...was, ...n })), aud = (n: Partial<Auditor>) => put({ auditor: { ...f.auditor, ...n } }), says = cinSays(f.cin), odd = says && f.born && says.year !== Number(f.born.slice(0, 4));
  const text = (k: Text, label: string, max: number, tip?: { en: string; hi: string }, wide?: boolean) => <div className={wide ? "sm:col-span-2" : ""}><Field ui={ui} label={label} tip={tip}><input value={f[k]} maxLength={max} onChange={(e) => put({ [k]: k === "cin" ? e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "") : e.target.value })} className={box} /></Field></div>;
  const firm = (k: "firm" | "frn" | "pan" | "by" | "mno" | "email" | "address", label: string, max: number, wide?: boolean) => <div className={wide ? "col-span-2" : ""}><Field ui={ui} label={label}><input value={f.auditor[k]} maxLength={max} onChange={(e) => aud({ [k]: ["frn", "pan", "mno"].includes(k) ? e.target.value.toUpperCase() : e.target.value })} className={box} /></Field></div>;
  const y0 = Number(d.today.slice(0, 4)), from = Array.from({ length: 8 }, (_, i) => y0 - 6 + i);
  return (
    <>
    <form onSubmit={(e) => { e.preventDefault(); void r.run("about", { action: "about", co: { ...f, face: paiseIn(f.face), auth: paiseIn(f.auth) } }, T("Saved. All papers and forms use it now.", "Save हो गया। अब सारे काग़ज़ और forms में यही आएगा।")); }}>
      <fieldset disabled={!may} className="space-y-3">
        <Part title={v.name || T("The company", "Company")}>
          <Hint>{v.name ? `PAN ${v.pan || "–"} · ` : T("The full name of the company is missing. ", "Company का पूरा नाम बाक़ी है। ")}<Link href={`${BOOKS}/setup${q}`} className="font-semibold text-brand-ink underline">{T("Name and PAN stand in Settings", "नाम और PAN Settings में हैं")}</Link></Hint>
          <div className="grid gap-2 sm:grid-cols-2">
            {text("cin", "CIN", 21, { en: "21 letters and digits, on the certificate of incorporation.", hi: "21 अक्षर और अंक, company बनने के certificate पर लिखे हैं।" })}
            <Field ui={ui} label={T("Formed on (day of incorporation)", "Company किस दिन बनी")} tip={{ en: "The date on the certificate of incorporation. All dates are counted from it.", hi: "Company बनने के certificate पर लिखी तारीख़। सारी तारीख़ें इसी से गिनी जाती हैं।" }}><input type="date" value={f.born} max={d.today} onChange={(e) => put({ born: e.target.value })} className={box} /></Field>
            {text("office", T("Registered office, full address", "Registered office, पूरा पता"), 240, { en: "It stands on every paper of the company.", hi: "Company के हर काग़ज़ पर यही छपता है।" }, true)}
            {text("email", "E-mail", 80)}{text("phone", T("Phone", "फ़ोन"), 40)}{text("site", T("Website, if any", "Website, हो तो"), 120)}
          </div>
          {odd && <p role="alert" className="text-[13px] font-semibold text-danger">{T(`The CIN says ${says.year}, the date says ${f.born.slice(0, 4)}. One of them is not right.`, `CIN में ${says.year} है, तारीख़ में ${f.born.slice(0, 4)}। दोनों में से एक ग़लत है।`)}</p>}
          <Tick on={f.opc} set={(opc) => put({ opc })}>{T("One Person Company (OPC)", "One Person Company (OPC)")}</Tick>
          <Tick on={f.group} set={(group) => put({ group })}>{T("It belongs to another company, or another company belongs to it (holding or subsidiary)", "यह किसी company की है, या कोई company इसकी है (holding या subsidiary)")}</Tick>
        </Part>
        <Part title={T("Shares", "Share")}>
          <div className="grid grid-cols-2 gap-2"><Field ui={ui} label={T("Face value of a share ₹", "Share की face value ₹")}><input inputMode="decimal" value={f.face} placeholder="10" onChange={(e) => put({ face: e.target.value })} className={box} /></Field><Field ui={ui} label={T("Authorised capital ₹", "Authorised capital ₹")} tip={{ en: "From the memorandum: so much capital may the company issue.", hi: "Memorandum में लिखा है: company इतनी capital तक के share दे सकती है।" }}><input inputMode="decimal" value={f.auth} onChange={(e) => put({ auth: e.target.value })} className={box} /></Field></div>
        </Part>
        <Part title={T("What it does", "काम")}>
          <div className="grid gap-2 sm:grid-cols-2">{text("work", T("In a few words (English)", "थोड़े शब्दों में (English)"), 160, { en: "For instance: trade in mobile phones and their parts.", hi: "जैसे: trade in mobile phones and their parts." })}{text("nic", T("NIC code", "NIC code"), 5, { en: "Five digits; the CIN has them too.", hi: "पाँच अंक; CIN में भी होते हैं।" })}</div>
          <Chips ui={ui} label={T("The goods it sells", "जो माल बेचती है")} at={f.makes ? "yes" : ""} set={(k) => put({ makes: k === "yes" })} of={[["", "bought from others", "दूसरों से ख़रीदा"], ["yes", "made by itself", "ख़ुद बनाया"]]} />
        </Part>
        <Part title={T("Auditor", "Auditor")}>
          <div className="grid grid-cols-2 gap-2">
            {firm("firm", T("Firm", "Firm का नाम"), 120, true)}{firm("frn", T("Registration no. (FRN)", "Registration नंबर (FRN)"), 12)}{firm("pan", T("PAN of the firm", "Firm का PAN"), 10)}{firm("by", T("Who signs", "Sign कौन करता है"), 80)}{firm("mno", T("Membership number", "Membership नंबर"), 10)}{firm("address", T("Address", "पता"), 240, true)}{firm("email", "E-mail", 80)}
            <Field ui={ui} label={T("First year they audit", "किस साल से audit करते हैं")}><select value={f.auditor.from} onChange={(e) => aud({ from: Number(e.target.value) })} className={box}><option value={0}>{T("Choose", "चुनें")}</option>{[...new Set([...from, f.auditor.from])].filter(Boolean).sort().map((y) => <option key={y} value={y}>{fyName(y)}</option>)}</select></Field>
            <Field ui={ui} label={T("Appointed for", "कितने साल के लिए")}><select value={f.auditor.years} onChange={(e) => aud({ years: Number(e.target.value) })} className={box}><option value={0}>{T("Choose", "चुनें")}</option>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{T(`${n} ${n === 1 ? "year" : "years"}`, `${n} साल`)}</option>)}</select></Field>
          </div>
          <Hint>{T("Members appoint the auditor for five years; the first one holds until the first yearly meeting.", "Members auditor को पाँच साल के लिए चुनते हैं; पहला auditor पहली सालाना meeting तक रहता है।")}</Hint>
        </Part>
        {v.loans.length > 0 && (
          <Part title={T("Who lent the money", "Loan किसका है")}>
            <Hint>{T("The loans of the books. The forms ask who the lender is, and money of a shareholder who is neither a director nor a relative counts as a deposit.", "किताबों में लिखे loan। Forms पूछते हैं कि पैसा किसका है; ऐसे shareholder का पैसा, जो न director है न रिश्तेदार, deposit गिना जाता है।")}</Hint>
            {v.loans.map((l) => <Field key={l.key} ui={ui} label={`${S(l.name, hi)} · ${money(l.now)}`}><select value={f.loans[l.key] ?? ""} onChange={(e) => { const next = { ...f.loans }; if (e.target.value) next[l.key] = e.target.value as Lender; else delete next[l.key]; put({ loans: next }); }} className={box}><option value="">{l.lender ? T(`The app thinks: ${LENDERS[l.lender].en}`, `App के हिसाब से: ${LENDERS[l.lender].hi}`) : T("Choose", "चुनें")}</option>{(Object.keys(LENDERS) as Lender[]).map((k) => <option key={k} value={k}>{S(LENDERS[k], hi)}</option>)}</select></Field>)}
          </Part>
        )}
        <Note r={r} />
        {may && <button type="submit" disabled={!!r.busy} className={mainBtn}><Spin on={r.busy === "about"} />{T("Save", "Save करें")}</button>}
        {may && <Hint>{T("Directors and shareholders have their own list:", "Directors और shareholders की अपनी list है:")} <button type="button" onClick={() => go({ r: "people" })} className="font-semibold text-brand-ink underline">{T("People and shares", "लोग और share")}</button></Hint>}
      </fieldset>
    </form>
    <details className={card}><summary className="min-h-9 cursor-pointer text-sm font-semibold">{T("What your CA or CS should check", "CA या CS क्या-क्या जाँचें")}</summary><ul className="list-disc space-y-1 pl-4 text-[13px]">{CO_CHECK.map((c) => <li key={c.en}>{S(c, hi)}</li>)}</ul></details>
    </>
  );
}
