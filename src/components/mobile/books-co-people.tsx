"use client";
// "People and shares" on the page Company: directors and shareholders on one list, because most are both, and under it what happened to the
// shares. Who holds how many on a day is worked out from these movements (lib/books-co.ts); nobody types a total.
import { useState } from "react";
import { Add, Chips, Tick } from "@/components/mobile/books-form-parts";
import { listBox, paiseIn, rupees, S, type Ui } from "@/components/mobile/books-parts";
import { count, type CoPart } from "@/components/mobile/books-co-parts";
import { FileButtons } from "@/components/mobile/books-files";
import { box, Empty, Field, Fold, Hint, Note, Spin, type Run } from "@/components/mobile/books-tds-parts";
import { Tile } from "@/components/mobile/books-year-parts";
import { card, dayOf, mainBtn, money, plainBtn } from "@/components/mobile/gst-parts";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { KINDS, partSay, ROLES, WAYS, type Kind, type Office, type PersonIn, type Role, type ShareMove, type Way } from "@/lib/books-co";
import type { peopleView, PersonView } from "@/lib/books-co-view";

export type PeopleD = { people: ReturnType<typeof peopleView> };
const NEW = "new-person", MOVE = "new-shares", NO_OFFICE: Office = { din: "", role: "dir", from: "", to: "", why: "", kyc: "", dinDay: "" }, NOBODY: PersonIn = { name: "", father: "", pan: "", address: "", email: "", phone: "", gender: "", kind: "person", promoter: false, near: false, dir: null };
type Texts = "name" | "father" | "pan" | "address" | "email" | "phone";

function PersonForm({ p, d, ui, r, may }: { p: PersonView | null; d: CoPart<PeopleD>["d"]; ui: Ui; r: Run; may: boolean }) {
  const { T, hi } = ui, [f, setF] = useState<PersonIn>(() => (p ? { name: p.name, father: p.father, pan: p.pan, address: p.address, email: p.email, phone: p.phone, gender: p.gender, kind: p.kind, promoter: p.promoter, near: p.near, dir: p.dir } : { ...NOBODY, promoter: !d.people.people.length })), [client] = useState(() => crypto.randomUUID()), put = (v: Partial<PersonIn>) => setF((was) => ({ ...was, ...v })), o = f.dir, office = (v: Partial<Office>) => put({ dir: { ...(o ?? NO_OFFICE), ...v } });
  const text = (k: Texts, label: string, max: number, tip?: { en: string; hi: string }, wide?: boolean) => <div className={wide ? "sm:col-span-2" : ""}><Field ui={ui} label={label} tip={tip}><input value={f[k]} maxLength={max} onChange={(e) => put({ [k]: k === "pan" ? e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "") : e.target.value })} className={box} /></Field></div>;
  const day = (k: "from" | "to" | "kyc" | "dinDay", label: string, tip?: { en: string; hi: string }) => <Field ui={ui} label={label} tip={tip}><input type="date" value={o?.[k] ?? ""} max={d.today} onChange={(e) => office({ [k]: e.target.value })} className={box} /></Field>;
  const off = async () => { if (p && (await confirmSheet({ hi, danger: true, title: T(`Take ${p.name} off the list?`, `${p.name} को list से हटाएँ?`), body: T("Only for somebody written down by mistake. A director who left gets a last day, and shares that were passed on are written as a movement.", "सिर्फ़ तब, जब ग़लती से लिखा हो। जो director हट गए, उनका आख़िरी दिन लिखें; share किसी और को गए हों तो नीचे लिखें।"), ok: T("Take off", "हटाएँ") }))) void r.run("off", { action: "off", id: p.id }, T("Taken off the list.", "List से हटा दिया।")); };
  return (
    <form onSubmit={(e) => { e.preventDefault(); void r.run("person", { action: "person", ...(p ? { id: p.id } : { client_id: client }), person: f }, T("Saved.", "Save हो गया।")); }}>
      <fieldset disabled={!may} className="space-y-3">
        <div className="grid gap-2 sm:grid-cols-2">{text("name", T("Name, as on the PAN card", "नाम, जैसा PAN card पर है"), 100)}{text("pan", "PAN", 10)}</div>
        <Tick on={!!o} set={(on) => put({ dir: on ? p?.dir ?? { ...NO_OFFICE, from: d.people.first } : null })}>{T("Is or was a director", "Director हैं या थे")}</Tick>
        {o && (
          <div className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-surface p-2">
            <Field ui={ui} label={T("As", "किस रूप में")}><select value={o.role} onChange={(e) => office({ role: e.target.value as Role })} className={box}>{(Object.keys(ROLES) as Role[]).map((k) => <option key={k} value={k}>{S(ROLES[k], hi)}</option>)}</select></Field>
            <Field ui={ui} label="DIN"><input inputMode="numeric" value={o.din} maxLength={8} onChange={(e) => office({ din: e.target.value.replace(/\D/g, "") })} className={box} /></Field>
            {day("from", T("Director since", "कब से director"))}{day("to", T("until (empty = still)", "कब तक (ख़ाली = अभी भी)"))}
            {o.to && <div className="col-span-2"><Field ui={ui} label={T("How it ended", "कैसे हटे")}><input value={o.why} maxLength={160} placeholder={T("e.g. resigned", "जैसे: इस्तीफ़ा दिया")} onChange={(e) => office({ why: e.target.value })} className={box} /></Field></div>}
            {day("kyc", T("Last KYC (DIR-3 KYC)", "पिछला KYC (DIR-3 KYC)"), { en: "The day on the receipt of the last DIR-3 KYC. The app tells the next one from it.", hi: "पिछले DIR-3 KYC की रसीद पर लिखी तारीख़। अगली तारीख़ इसी से निकलती है।" })}{day("dinDay", T("DIN given on, if it is new", "DIN कब मिला, नया हो तो"), { en: "Only for a DIN given since April 2025: then the first KYC counts from it.", hi: "सिर्फ़ अप्रैल 2025 के बाद मिले DIN के लिए: पहला KYC इसी से गिना जाता है।" })}
          </div>
        )}
        <Hint>{T("The rest is for the yearly return and the list of shareholders.", "बाक़ी बातें सालाना return और shareholders की list के लिए हैं।")}</Hint>
        <div className="grid gap-2 sm:grid-cols-2">
          <Field ui={ui} label={T("Who it is", "कौन हैं")}><select value={f.kind} onChange={(e) => put({ kind: e.target.value as Kind })} className={box}>{(Object.keys(KINDS) as Kind[]).map((k) => <option key={k} value={k}>{S(KINDS[k], hi)}</option>)}</select></Field>
          {f.kind !== "company" && text("father", T("Father's or husband's name", "पिता या पति का नाम"), 100)}
        </div>
        {f.kind !== "company" && <Chips ui={ui} label={T("Gender, as on their papers", "Gender, जैसा काग़ज़ों में है")} at={f.gender} set={(gender) => put({ gender: gender === f.gender ? "" : gender })} of={[["f", "Woman", "महिला"], ["m", "Man", "पुरुष"], ["t", "Transgender", "Transgender"]]} />}
        <div className="grid gap-2 sm:grid-cols-2">{text("address", T("Address", "पता"), 240, undefined, true)}{text("email", "E-mail", 80)}{text("phone", T("Phone", "फ़ोन"), 40)}</div>
        <Tick on={f.promoter} set={(promoter) => put({ promoter })}>{T("Promoter: one of those who started or run the company", "Promoter: जिन्होंने company शुरू की या जो चलाते हैं")}</Tick>
        {!o && f.kind !== "company" && <Tick on={f.near} set={(near) => put({ near })}>{T("Relative of a director", "किसी director के रिश्तेदार")}</Tick>}
        <Note r={r} />
        {may && <div className="flex flex-wrap gap-2"><button type="submit" disabled={!!r.busy || !f.name.trim()} className={mainBtn}><Spin on={r.busy === "person"} />{T("Save", "Save करें")}</button>{p && <button type="button" disabled={!!r.busy} onClick={() => void off()} className={plainBtn}>{T("Take off the list", "List से हटाएँ")}</button>}</div>}
      </fieldset>
    </form>
  );
}

function MoveForm({ m, d, ui, r, may }: { m: ShareMove | null; d: CoPart<PeopleD>["d"]; ui: Ui; r: Run; may: boolean }) {
  const { T, hi } = ui, v = d.people, start = !v.moves.length, [way, setWay] = useState<Way>(m?.way ?? (start ? "first" : "transfer")), [day, setDay] = useState(m?.day ?? (start ? v.first : d.today)), [from, setFrom] = useState(m?.from ?? ""), [to, setTo] = useState(m?.to ?? ""), [n, setN] = useState(m ? String(m.n) : ""), [price, setPrice] = useState(m ? rupees(m.price) : ""), [note, setNote] = useState(m?.note ?? ""), [client] = useState(() => crypto.randomUUID());
  const gives = way === "transfer" || way === "back", takes = way !== "back", shares = Math.round(Number(n.replace(/[,\s]/g, ""))) || 0, who = (label: string, value: string, set: (id: string) => void, had: boolean) => <Field ui={ui} label={label}><select value={value} onChange={(e) => set(e.target.value)} className={box}><option value="">{T("Choose", "चुनें")}</option>{v.people.filter((p) => !had || p.n > 0 || p.id === value).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>;
  const off = async () => { if (m && (await confirmSheet({ hi, danger: true, title: T("Take this line off?", "यह लाइन हटाएँ?"), body: T("Only when it was written down by mistake.", "सिर्फ़ तब, जब ग़लती से लिखी हो।"), ok: T("Take off", "हटाएँ") }))) void r.run("off", { action: "off", id: m.id }, T("Taken off.", "हटा दिया।")); };
  return (
    <form onSubmit={(e) => { e.preventDefault(); void r.run("shares", { action: "shares", ...(m ? { id: m.id } : { client_id: client }), move: { day, way, from, to, n: shares, price: paiseIn(price), note } }, T("Saved.", "Save हो गया।")); }}>
      <fieldset disabled={!may} className="space-y-3">
        <Chips ui={ui} label={T("What happened?", "क्या हुआ?")} at={way} set={(k) => { setWay(k); if (k === "first" && !m) setDay(v.first); }} of={(Object.keys(WAYS) as Way[]).map((k) => [k, WAYS[k].en, WAYS[k].hi])} />
        <div className="grid grid-cols-2 gap-2">
          <Field ui={ui} label={T("On which day", "किस दिन")}><input type="date" required value={day} max={d.today} onChange={(e) => setDay(e.target.value)} className={box} /></Field>
          <Field ui={ui} label={T("How many shares", "कितने share")}><input inputMode="numeric" value={n} onChange={(e) => setN(e.target.value)} className={box} /></Field>
          {gives && who(T("From", "किससे"), from, setFrom, true)}{takes && who(gives ? T("To", "किसको") : T("Whose", "किसके"), to, setTo, false)}
          {way !== "bonus" && <Field ui={ui} label={T("Price of one share ₹", "एक share का दाम ₹")} tip={{ en: "What was paid for one, premium included. For a move without money leave it empty.", hi: "एक share पर कितना दिया, premium मिलाकर। बिना पैसे के गए हों तो ख़ाली छोड़ें।" }}><input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} className={box} /></Field>}
          <Field ui={ui} label={T("Note", "नोट")}><input value={note} maxLength={160} onChange={(e) => setNote(e.target.value)} className={box} /></Field>
        </div>
        {way === "issue" && <Hint>{T("New shares are reported to the Registrar (PAS-3), and the rules for the offer come before the money. Ask your CA or CS by when.", "नए share की ख़बर Registrar को देनी होती है (PAS-3), और पैसा लेने से पहले के नियम भी हैं। कब तक, यह CA या CS से पूछें।")}</Hint>}
        {way !== "first" && way !== "bonus" && way !== "transfer" && <Hint>{T("The money itself is written in the books: Money in or Money out, account “Share capital”.", "पैसे की entry किताबों में लिखें: पैसा आया या पैसा गया, खाता “Share capital”।")}</Hint>}
        <Note r={r} />
        {may && <div className="flex flex-wrap gap-2"><button type="submit" disabled={!!r.busy || !shares} className={mainBtn}><Spin on={r.busy === "shares"} />{T("Save", "Save करें")}</button>{m && <button type="button" disabled={!!r.busy} onClick={() => void off()} className={plainBtn}>{T("Take off", "हटाएँ")}</button>}</div>}
      </fieldset>
    </form>
  );
}

export function PeopleTab({ d, ui, go, open, r, may }: CoPart<PeopleD>) {
  const { T, hi } = ui, v = d.people, [at, setAt] = useState(d.today), flip = (k: string) => { r.clear(); go({ open: open === k ? "" : k }); }, name = (id: string) => v.people.find((p) => p.id === id)?.name ?? "";
  const is = (p: PersonView) => [p.dir && (p.dir.to ? T(`${ROLES[p.dir.role].en} until ${dayOf(p.dir.to, false)}`, `${dayOf(p.dir.to, true)} तक ${ROLES[p.dir.role].hi}`) : S(ROLES[p.dir.role], hi)), p.n > 0 && T(`${count(p.n)} ${p.n === 1 ? "share" : "shares"}`, `${count(p.n)} share`), p.dir && !p.dir.din && T("DIN missing", "DIN बाक़ी"), !p.dir && !p.n && T("no shares now", "अभी कोई share नहीं")].filter(Boolean).join(" · ");
  const moved = (m: ShareMove) => `${count(m.n)} · ${[name(m.from), name(m.to)].filter(Boolean).join(" → ")}`;
  return (
    <>
      {!open && <Note r={r} />}
      <div className="grid grid-cols-2 gap-2">
        <Tile say={T("Shares in all", "कुल share")} value={count(v.total)} sub={v.face ? T(`of ${money(v.face)} each`, `हर एक ${money(v.face)} का`) : undefined} />
        <Tile say={T("Paid-up capital by them", "इनसे paid-up capital")} value={v.face ? money(v.capital) : "–"} tone={v.face && v.capital !== v.booked ? "danger" : undefined} sub={!v.face ? T("Write the face value under “The company”.", "“Company का ब्योरा” में share की क़ीमत लिखें।") : v.capital !== v.booked ? T(`In the books it is ${money(v.booked)}: one of them is not complete.`, `किताबों में ${money(v.booked)} है: दोनों में से एक अधूरा है।`) : T("the same as in the books", "किताबों में भी इतना ही")} />
      </div>
      <section className={listBox}>
        <h2 className="px-3 pt-3 text-sm font-bold">{T("Directors and shareholders", "Directors और shareholders")}</h2>
        {v.people.map((p) => <div key={p.id} id={`list-${p.id}`} className="scroll-mt-20"><Fold on={open === p.id} flip={() => flip(p.id)} label={p.name} sub={is(p)} value={p.n ? partSay(p.bp) : undefined}><PersonForm p={p} d={d} ui={ui} r={r} may={may} /></Fold></div>)}
        {!v.people.length && <p className="px-3 pb-3 text-sm text-muted">{T("Begin with the directors.", "Directors से शुरू करें।")}</p>}
      </section>
      {may && (open === NEW ? <section id={`list-${NEW}`} className={`${card} scroll-mt-20`}><h2 className="text-sm font-bold">{T("New person", "नया व्यक्ति")}</h2><PersonForm p={null} d={d} ui={ui} r={r} may={may} /></section> : <Add say={T("Add a person", "व्यक्ति जोड़ें")} go={() => flip(NEW)} />)}
      {v.people.length > 0 && (
        <>
          <section className={listBox}>
            <h2 className="px-3 pt-3 text-sm font-bold">{T("What happened to the shares", "Shares का क्या हुआ")}</h2>
            {v.moves.map((m) => <div key={m.id} id={`list-${m.id}`} className="scroll-mt-20"><Fold on={open === m.id} flip={() => flip(m.id)} label={moved(m)} sub={[dayOf(m.day, hi), S(WAYS[m.way], hi), m.price > 0 && T(`at ${money(m.price)}`, `${money(m.price)} पर`)].filter(Boolean).join(" · ")}><MoveForm m={m} d={d} ui={ui} r={r} may={may} /></Fold></div>)}
            {!v.moves.length && <p className="px-3 pb-3 text-sm text-muted">{T("Write down who held how many shares when the company was formed, and every change since.", "लिखें कि company बनते समय किसके पास कितने share थे, और उसके बाद का हर बदलाव।")}</p>}
          </section>
          {may && (open === MOVE ? <section id={`list-${MOVE}`} className={`${card} scroll-mt-20`}><h2 className="text-sm font-bold">{T("Shares", "Shares")}</h2><MoveForm m={null} d={d} ui={ui} r={r} may={may} /></section> : <Add say={T("Write down a change of shares", "Shares का बदलाव लिखें")} go={() => flip(MOVE)} />)}
          <section className={card}>
            <FileButtons ui={ui} query={`what=co-people&day=${at}`}><h2 className="text-sm font-bold">{T("Lists of shareholders and directors", "Shareholders और directors की list")}</h2><label className="inline-flex items-center gap-1.5 text-[13px] text-muted">{T("As they stood on", "किस दिन की")}<input type="date" value={at} min={v.first} max={d.today} onChange={(e) => { e.stopPropagation(); if (e.target.value) setAt(e.target.value); }} className={`${box} !w-auto`} /></label></FileButtons>
          </section>
        </>
      )}
      {!v.people.length && !may && <Empty>{T("Nobody is written down yet.", "अभी कोई नहीं लिखा है।")}</Empty>}
    </>
  );
}
