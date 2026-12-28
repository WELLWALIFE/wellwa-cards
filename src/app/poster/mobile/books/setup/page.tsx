"use client";
// How the books begin, and the accounts only the owner knows (docs/ca-books.md): the first day with its balances, bank accounts, loans,
// machines and furniture, partners, and accounts of one's own. One of them at a time. What the app knows by itself is shown, not asked.
import { useSearchParams } from "next/navigation";
import { Suspense, useState, type ReactNode } from "react";
import { LoaderCircle, Pencil, Plus, X } from "lucide-react";
import { AccPick, BooksShell, drCr, listBox, paiseIn, rupees, S, useBooks, whoOf, WhoPick, type BooksApi, type BooksBase, type Person, type Ui } from "@/components/mobile/books-parts";
import { card, chipOf, dayOf, lab, mainBtn, money, plainBtn, small } from "@/components/mobile/gst-parts";
import { FieldTip } from "@/components/field-tip";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { ENTITIES, GROUPS, isFirm, isMoneyAcc, isOwn, isPl, sideOf, type Acc, type BankData, type BookAccount, type Entity, type PartnerData } from "@/lib/books-accounts";
import { fyOf, fyStart, wdvBp, type AssetData, type LoanData } from "@/lib/books-assets";
import type { OpenLine } from "@/lib/books";
import { ASSET_CLASSES } from "@/lib/books-law";
import { cleanPan, ledgerGroups, okPan, pickable, type BookPrefs } from "@/lib/books-setup";

type D = BooksBase & { prefs: BookPrefs; opening: OpenLine[]; accounts: BookAccount[]; all: Acc[]; people: { c: Person[]; s: Person[]; e: Person[] }; known: { customers: number; suppliers: number; salary_pay: number }; stock: number; capital: number };
type Kind = BookAccount["kind"];
type Tab = "start" | Kind;
type P = { d: D; ui: Ui; save: BooksApi["save"] };
/** Plus is what the business has or gets; for the rest plus is what it owes. */
const usual = (key: string, accs: Map<string, Acc>) => (/^in_|^gst_paid$|^drawings$/.test(key) ? 1 : GROUPS[accs.get(key)?.g ?? "suspense"].side === "asset" ? 1 : -1);

function Setup() {
  const sp = useSearchParams(), x = useBooks<D>("/setup"), { d, ui, save } = x, { T } = ui, [note, setNote] = useState(""), [tab, setTab0] = useState<Tab>(() => (["bank", "loan", "asset", "partner", "ledger"] as Tab[]).find((t) => t === sp.get("tab")) ?? "start"), setTab = (t: Tab) => { setNote(""); setTab0(t); };
  const TABS: [Tab, string][] = [["start", T("First day", "पहला दिन")], ["bank", T("Bank accounts", "Bank खाते")], ["loan", "Loan"], ["asset", T("Machines, furniture", "मशीन, furniture")], ...(d && isFirm(d.entity) ? [["partner", T("Partners", "Partner")] as [Tab, string]] : []), ["ledger", T("Own accounts", "अपने खाते")]];
  return (
    <BooksShell at="setup" title={{ en: "Settings of the books", hi: "बही-खाता की settings" }} help="booksSetup" x={x}>
      {d && (
        <>
          <div role="tablist" className="flex flex-wrap gap-2">{TABS.map(([k, v]) => <button key={k} role="tab" type="button" aria-selected={tab === k} onClick={() => setTab(k)} className={chipOf(tab === k)}>{v}</button>)}</div>
          {!d.write && <p className="rounded-xl border border-border bg-surface p-3 text-sm">{T("Your login may look at the books, not write in them.", "आपका login हिसाब देख सकता है, लिख नहीं सकता।")}</p>}
          {d.write && d.locked && <p className="rounded-xl border border-border bg-surface p-3 text-sm">{T(`Locked up to ${dayOf(d.locked, false)}: a change here counts only after that day, and the balances of the first day stay as they are.`, `${dayOf(d.locked, true)} तक lock है: यहाँ का बदलाव उसके बाद से गिना जाएगा, और पहले दिन के balance वैसे ही रहेंगे।`)}</p>}
          <fieldset disabled={!d.write} className="space-y-3">{tab === "start" ? <Start key={JSON.stringify([d.begin, d.opening, d.prefs, d.entity])} d={d} ui={ui} save={save} go={setTab} note={note} setNote={setNote} /> : <Accounts key={tab} kind={tab} d={d} ui={ui} save={save} />}</fieldset>
        </>
      )}
    </BooksShell>
  );
}
const Field = ({ label, children, tip }: { label: string; children: ReactNode; tip?: ReactNode }) => <label className="block"><span className={lab}>{label}{tip}</span>{children}</label>;
const box = `${small} min-h-11 w-full`;

/* ---------------- the first day ---------------- */

type Row = { acc: string; who: { party: string; name: string }; amount: string };
/** `note` lives in the page: after a save this form begins again with what was kept. */
function Start({ d, ui, save, go, note, setNote }: P & { go: (t: Tab) => void; note: string; setNote: (s: string) => void }) {
  const { T, hi, lang } = ui, accs = new Map(d.all.map((a) => [a.key, a])), y = fyOf(d.today), hasBank = d.accounts.some((a) => a.kind === "bank"), own = ["cash", "bank:main"];
  const [entity, setEntity] = useState<Entity>(d.entity), [begin, setBegin] = useState(d.begin), [pr, setPr] = useState(d.prefs), [cash, setCash] = useState(rupees(d.opening.find((l) => l.acc === "cash")?.p ?? 0)), [bank, setBank] = useState(rupees(d.opening.find((l) => l.acc === "bank:main")?.p ?? 0));
  const [rows, setRows] = useState<Row[]>(() => d.opening.filter((l) => !own.includes(l.acc)).map((l) => ({ acc: l.acc, who: { party: l.party ?? "", name: l.name ?? d.people[sideOf(l.acc) ?? "c"].find((p) => p.key === l.party)?.name ?? "" }, amount: l.p ? rupees(l.p * usual(l.acc, accs)) : "0" }))), [busy, setBusy] = useState(false);
  const choices = pickable(d.all, entity).filter((a) => !isPl(a.g) && !isMoneyAcc(a.key) && !/^(loan|asset|partner|ledger):/.test(a.key) && !["drawings", "suspense", ...(isOwn(entity) ? ["capital"] : [])].includes(a.key));
  const first = isOwn(entity) ? ["staff_adv", "deposits", "lent", "loan_other", "exp_pay", "stock"] : entity === "company" ? ["share_capital", "reserves", "deposits", "loan_other", "exp_pay", "stock"] : ["deposits", "lent", "loan_other", "exp_pay", "stock"];
  const go1 = async () => {
    if (busy) return; setBusy(true); setNote("");
    const opening = [{ acc: "cash", p: paiseIn(cash) }, ...(hasBank ? [] : [{ acc: "bank:main", p: paiseIn(bank) }]), ...rows.filter((r) => r.acc && r.amount.trim()).map((r) => ({ acc: r.acc, ...(sideOf(r.acc) ? whoOf(r.who) : {}), p: paiseIn(r.amount) * usual(r.acc, accs) }))];
    const err = await save("/setup", { action: "begin", begin, entity, prefs: pr, opening }); setBusy(false); setNote(err ?? T("Saved.", "Save हो गया।"));
  };
  const known: [string, number][] = [[T("Customers owed you", "ग्राहकों से लेना था"), d.known.customers], [T("You owed suppliers", "सप्लायर को देना था"), -d.known.suppliers], [T("Goods in the shop, at cost", "दुकान का माल, लागत पर"), d.opening.some((l) => l.acc === "stock") ? 0 : d.stock]];
  return (
    <form onSubmit={(e) => { e.preventDefault(); void go1(); }} className="space-y-3">
      <section className={`${card} space-y-3`}>
        <Field label={T("What kind of business is it?", "कारोबार किस तरह का है?")}><select value={entity} onChange={(e) => setEntity(e.target.value as Entity)} className={box}>{ENTITIES.map((e) => <option key={e.key} value={e.key}>{hi ? e.hi : e.en}</option>)}</select></Field>
        <div><span className={lab}>{T("The books begin on", "हिसाब कब से शुरू करें")}<FieldTip lang={lang} en="Most begin on 1 April. A new business begins on its first day. Papers from before that day are not lost: what was still open then comes in as an opening balance." hi="ज़्यादातर 1 अप्रैल से शुरू करते हैं। नया कारोबार अपने पहले दिन से। उससे पहले के काग़ज़ नहीं खोते: जो बाक़ी था, वह शुरुआती balance में आ जाता है।" /></span>
          <div className="mt-1 flex flex-wrap items-center gap-2">{[y, y - 1].map((n) => <button key={n} type="button" aria-pressed={begin === fyStart(n)} onClick={() => setBegin(fyStart(n))} className={chipOf(begin === fyStart(n))}>{dayOf(fyStart(n), hi)}</button>)}<input type="date" aria-label={T("Another day", "कोई और दिन")} value={begin} max={d.today} onChange={(e) => { if (e.target.value) setBegin(e.target.value); }} className={`${small} min-h-10`} /></div></div>
      </section>
      <section className={`${card} space-y-3`}>
        <h2 className="text-sm font-bold">{T(`What was there on ${dayOf(begin, false)}?`, `${dayOf(begin, true)} को क्या-क्या था?`)}</h2>
        {begin === d.begin && known.some(([, p]) => p) && <div className="rounded-xl bg-bg p-2.5 text-[13px]"><p className="font-semibold">{T("The app knows this already. Do not type it again:", "यह app को पहले से पता है। दोबारा न लिखें:")}</p><ul>{known.filter(([, p]) => p).map(([k, p]) => <li key={k} className="flex justify-between gap-3"><span>{k}</span><span className="tabular-nums">{money(p)}</span></li>)}</ul></div>}
        <div className="grid grid-cols-2 gap-3"><Field label={T("Cash in hand ₹", "हाथ में नक़द ₹")}><input inputMode="decimal" value={cash} onChange={(e) => setCash(e.target.value)} placeholder="0" className={box} /></Field>
          {hasBank ? <div><span className={lab}>{T("In the bank", "Bank में")}</span><button type="button" onClick={() => go("bank")} className={`${plainBtn} mt-0.5 w-full`}>{money(d.accounts.filter((a) => a.kind === "bank" && a.active).reduce((a, b) => a + (b.opening ?? 0), 0))}</button></div> : <Field label={T("In the bank ₹", "Bank में ₹")}><input inputMode="decimal" value={bank} onChange={(e) => setBank(e.target.value)} placeholder="0" className={box} /></Field>}</div>
        {!hasBank && <p className="text-[12px] text-muted">{T("More than one bank account, or you want to match the bank statement?", "एक से ज़्यादा bank खाते हैं, या bank statement मिलानी है?")} <button type="button" onClick={() => go("bank")} className="min-h-8 font-semibold text-brand-ink underline">{T("Add your bank accounts", "अपने bank खाते जोड़ें")}</button></p>}
        {rows.map((r, i) => { const side = sideOf(r.acc), set = (p: Partial<Row>) => setRows(rows.map((o, j) => (j === i ? { ...o, ...p } : o))); return (
          <div key={i} className="space-y-2 rounded-xl border border-border p-2">
            <div className="flex items-center gap-2"><AccPick label={T("What", "क्या")} accs={choices} first={first} all value={r.acc} set={(k) => set({ acc: k })} ui={ui} /><button type="button" aria-label={T("Take this line out", "यह line हटाएँ")} onClick={() => setRows(rows.filter((_, j) => j !== i))} className="grid h-10 w-10 shrink-0 place-items-center text-muted"><X className="h-4 w-4" /></button></div>
            {side && <WhoPick label={T("Who", "कौन")} people={d.people[side]} value={r.who} set={(v) => set({ who: v })} ui={ui} />}
            <input inputMode="decimal" aria-label={T("Amount", "रकम")} placeholder="₹" value={r.amount} onChange={(e) => set({ amount: e.target.value })} className={box} />
          </div>); })}
        <button type="button" onClick={() => setRows([...rows, { acc: "", who: { party: "", name: "" }, amount: "" }])} className={plainBtn}><Plus className="h-4 w-4" /> {T("Something else: a deposit, an advance, money owed", "कुछ और: deposit, advance, देना-लेना")}</button>
        <p className="text-[12px] text-muted">{T("Loans, machines and partners have their own lists above.", "Loan, मशीन और partner की अपनी list ऊपर है।")}</p>
        {d.saved && (isOwn(d.entity) ? <p className="rounded-xl bg-bg p-2.5 text-[13px]">{T(`By this your own capital in the business was ${money(-d.capital)} on that day.`, `इस हिसाब से उस दिन कारोबार में आपकी अपनी पूँजी ${money(-d.capital)} थी।`)}</p> : d.capital !== 0 && <p className="rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-[13px] text-amber-900">{T(`What the business owned and owed differ by ${drCr(d.capital)}. Something is missing: ask your CA for last year's balance sheet.`, `जो था और जो देना था उसमें ${drCr(d.capital)} का फ़र्क़ है। कुछ छूटा है: CA से पिछले साल की balance sheet लें।`)}</p>)}
      </section>
      <section className={`${card} space-y-3`}>
        <h2 className="text-sm font-bold">{T("On the CA's papers", "CA के काग़ज़ों पर")}</h2>
        <Field label={T("Legal name (if not the shop's name)", "क़ानूनी नाम (दुकान के नाम से अलग हो तो)")}><input value={pr.legal} maxLength={120} onChange={(e) => setPr({ ...pr, legal: e.target.value })} className={box} /></Field>
        <Field label="PAN"><input value={pr.pan} onChange={(e) => setPr({ ...pr, pan: cleanPan(e.target.value) })} placeholder="ABCDE1234F" className={`${box} uppercase`} />{pr.pan && !okPan(pr.pan) && <span className="text-[12px] text-danger">{T("10 letters and digits", "10 अक्षर और अंक")}</span>}</Field>
      </section>
      {note && <p role="status" className="text-sm font-semibold">{note}</p>}
      <button type="submit" disabled={busy || (!!pr.pan && !okPan(pr.pan))} className={`${mainBtn} w-full`}>{busy && <LoaderCircle className="h-4 w-4 animate-spin" />}{T("Save", "Save करें")}</button>
    </form>
  );
}

/* ---------------- bank accounts, loans, machines, partners, own accounts ---------------- */

type One = { id?: string; kind: Kind; name: string; opening: string; data: Record<string, unknown> };
const WORDS: Record<Kind, { none: [string, string]; add: [string, string]; name: [string, string] }> = {
  bank: { none: ["No bank account is added yet. Until then the app keeps one account called “Bank”.", "अभी कोई bank खाता नहीं जोड़ा। तब तक app एक ही “Bank” खाता रखता है।"], add: ["Add a bank account", "Bank खाता जोड़ें"], name: ["What do you call it?", "इसे क्या कहते हैं?"] },
  loan: { none: ["No loan.", "कोई loan नहीं।"], add: ["Add a loan", "Loan जोड़ें"], name: ["Which loan, from whom?", "कौन सा loan, किससे?"] },
  asset: { none: ["Computer, counter, AC, vehicle: what is used in the business for years goes here, not into expenses.", "Computer, counter, AC, गाड़ी: जो चीज़ें कारोबार में सालों चलती हैं वे यहाँ आती हैं, ख़र्चे में नहीं।"], add: ["Add a thing", "चीज़ जोड़ें"], name: ["What is it?", "क्या चीज़ है?"] },
  partner: { none: ["Add every partner with the share of the profit.", "हर partner को मुनाफ़े के हिस्से के साथ जोड़ें।"], add: ["Add a partner", "Partner जोड़ें"], name: ["Partner's name", "Partner का नाम"] },
  ledger: { none: ["If the CA wants an account that is not in the list, make it here.", "CA कोई ऐसा खाता चाहें जो list में नहीं, तो यहाँ बनाएँ।"], add: ["Make an account", "खाता बनाएँ"], name: ["Name of the account", "खाते का नाम"] },
};
function Accounts({ kind, d, ui, save }: P & { kind: Kind }) {
  const { T, hi } = ui, w = WORDS[kind], mine = d.accounts.filter((a) => a.kind === kind), [one, setOne] = useState<One | null>(null), [note, setNote] = useState("");
  const off = async (a: BookAccount) => { if (a.active && !(await confirmSheet({ hi, danger: true, title: T(`Put “${a.name}” away?`, `“${a.name}” को बंद करें?`), body: T("Its old entries stay in the books. You can bring it back.", "इसकी पुरानी entries हिसाब में रहेंगी। वापस चालू कर सकते हैं।"), ok: T("Yes", "हाँ") }))) return; setNote((await save("/setup", { action: "off", id: a.id, on: !a.active })) ?? T("Saved.", "Save हो गया।")); };
  const line = (a: BookAccount): string => {
    if (a.kind === "bank") { const b = a.data as BankData; return [b.bank, b.last && `···${b.last}`, `${T("on the first day", "पहले दिन")} ${money(a.opening ?? 0)}`].filter(Boolean).join(" · "); }
    if (a.kind === "loan") { const l = a.data as unknown as LoanData; return [money(l.principal), dayOf(l.day, hi), l.emi ? `EMI ${money(l.emi)}` : "", l.bp ? `${l.bp / 100}%` : "", l.until ? `${T("closed on", "बंद हुआ")} ${dayOf(l.until, hi)}` : ""].filter(Boolean).join(" · "); }
    if (a.kind === "asset") { const v = a.data as unknown as AssetData, c = ASSET_CLASSES.find((k) => k.key === v.cls); return [money(v.cost), dayOf(v.bought, hi), c && S(c, hi), v.sold ? `${T("sold", "बेची")} ${dayOf(v.sold, hi)}` : ""].filter(Boolean).join(" · "); }
    if (a.kind === "partner") return `${((a.data as unknown as PartnerData).share ?? 0) / 100}%${a.opening ? ` · ${drCr(a.opening)}` : ""}`;
    return S(GROUPS[a.data.g as keyof typeof GROUPS] ?? { en: "", hi: "" }, hi);
  };
  const share = mine.filter((a) => a.active).reduce((n, a) => n + Number((a.data as unknown as PartnerData).share || 0), 0);
  return (
    <>
      {mine.length === 0 && !one && <p className="rounded-2xl border border-dashed border-border p-4 text-center text-sm text-muted">{T(...w.none)}</p>}
      {mine.length > 0 && <div className={listBox}>{mine.map((a) => (
        <div key={a.id} className={`flex min-h-12 items-center gap-2 px-3 py-2 ${a.active ? "" : "opacity-60"}`}>
          <span className="min-w-0 flex-1"><span className="block break-words text-sm font-semibold">{a.name}{kind === "bank" && a.id === d.prefs.main && mine.length > 1 && <span className="ml-1 rounded bg-brand-soft px-1 text-[11px] font-bold text-brand-ink">{T("main", "मुख्य")}</span>}</span><span className="block break-words text-[12px] text-muted">{line(a)}</span></span>
          {a.active && <button type="button" aria-label={T(`Change ${a.name}`, `${a.name} बदलें`)} onClick={() => { setNote(""); setOne({ id: a.id, kind, name: a.name, opening: a.opening === null ? "" : rupees(kind === "loan" ? Math.abs(a.opening) : a.kind === "partner" ? -a.opening : a.kind === "ledger" ? a.opening * (GROUPS[a.data.g as keyof typeof GROUPS]?.side === "asset" ? 1 : -1) : a.opening), data: a.data }); }} className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-muted"><Pencil className="h-4 w-4" /></button>}
          <button type="button" onClick={() => void off(a)} className="min-h-10 shrink-0 px-1 text-[12px] font-semibold text-muted underline">{a.active ? T("Put away", "बंद करें") : T("Bring back", "वापस लाएँ")}</button>
        </div>))}</div>}
      {kind === "partner" && mine.length > 0 && share !== 10000 && <p className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">{T(`The shares add up to ${share / 100}%, not 100%.`, `हिस्से जोड़कर ${share / 100}% होते हैं, 100% नहीं।`)}</p>}
      {note && <p role="status" className="text-sm font-semibold">{note}</p>}
      {one ? <OneForm key={one.id ?? "new"} one={one} d={d} ui={ui} save={save} close={(n) => { setOne(null); setNote(n); }} /> : d.write && <button type="button" onClick={() => { setNote(""); setOne({ kind, name: "", opening: "", data: {} }); }} className={mainBtn}><Plus className="h-4 w-4" /> {T(...w.add)}</button>}
      {kind === "bank" && mine.filter((a) => a.active).length > 1 && <Modes d={d} ui={ui} save={save} banks={mine.filter((a) => a.active)} />}
    </>
  );
}
/** Which bank account the money of each way of payment goes into. */
function Modes({ d, ui, save, banks }: P & { banks: BookAccount[] }) {
  const { T } = ui, [note, setNote] = useState("");
  const put = async (prefs: BookPrefs) => setNote((await save("/setup", { action: "begin", prefs })) ?? T("Saved.", "Save हो गया।"));
  const pick = (label: string, value: string, set: (v: string) => BookPrefs, empty?: string) => <Field label={label}><select value={value} onChange={(e) => void put(set(e.target.value))} className={box}>{empty !== undefined && <option value="">{empty}</option>}{banks.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>;
  return (
    <section className={`${card} space-y-3`}>
      <h2 className="text-sm font-bold">{T("Which account does the money go into?", "पैसा किस खाते में जाता है?")}</h2>
      <div className="grid gap-3 sm:grid-cols-2">{pick(T("Main account", "मुख्य खाता"), d.prefs.main, (main) => ({ ...d.prefs, main }))}{([["upi", "UPI"], ["card", T("Card machine", "Card machine")], ["bank", "NEFT / transfer"], ["cheque", "Cheque"]] as const).map(([k, v]) => <div key={k}>{pick(v, d.prefs.modes[k] ?? "", (id) => ({ ...d.prefs, modes: { ...d.prefs.modes, [k]: id || undefined } }), T("Main account", "मुख्य खाता"))}</div>)}</div>
      {note && <p role="status" className="text-[13px] font-semibold">{note}</p>}
    </section>
  );
}

function OneForm({ one, d, ui, save, close }: P & { one: One; close: (note: string) => void }) {
  const { T, hi, lang } = ui, [f, setF] = useState(one), [busy, setBusy] = useState(false), [err, setErr] = useState(""), w = WORDS[one.kind], x = f.data as Record<string, string | number | boolean | undefined>;
  const set = (p: Record<string, unknown>) => { setErr(""); setF({ ...f, data: { ...f.data, ...p } }); }, places = d.all.filter((a) => isMoneyAcc(a.key) && !a.off), str = (k: string) => String(x[k] ?? "");
  // Amounts are typed in rupees and kept as typed until they are sent.
  const [amt, setAmt] = useState<Record<string, string>>(() => ({ principal: rupees(Number(one.data.principal) || 0), emi: rupees(Number(one.data.emi) || 0), cost: rupees(Number(one.data.cost) || 0), got: rupees(Number(one.data.got) || 0), igst: rupees(Number((one.data.gst as { igst?: number })?.igst) || 0), cgst: rupees(Number((one.data.gst as { cgst?: number })?.cgst) || 0), rate: one.data.bp && one.kind === "loan" ? String(Number(one.data.bp) / 100) : "", share: one.data.share ? String(Number(one.data.share) / 100) : "" }));
  const am = (k: string, label: string, tip?: ReactNode) => <Field label={label} tip={tip}><input inputMode="decimal" value={amt[k]} onChange={(e) => { setErr(""); setAmt({ ...amt, [k]: e.target.value }); }} className={box} /></Field>;
  const date = (k: string, label: string, tip?: ReactNode) => <Field label={label} tip={tip}><input type="date" value={str(k)} max={k === "first" ? undefined : d.today} onChange={(e) => set({ [k]: e.target.value })} className={box} /></Field>;
  const before = one.kind === "loan" ? !!x.day && str("day") < d.begin : one.kind === "asset" ? !!x.bought && str("bought") < d.begin : true, cls = ASSET_CLASSES.find((c) => c.key === x.cls), way = str("way") || (d.entity === "company" ? "wdv" : "it");
  const go = async () => {
    if (busy) return; setBusy(true); setErr("");
    const data: Record<string, unknown> = one.kind === "loan" ? { ...x, principal: paiseIn(amt.principal), emi: paiseIn(amt.emi), bp: Math.round(Number(amt.rate) * 100) || 0, from: str("from") || places.find((a) => a.key !== "cash")?.key || "cash", into: before ? "" : str("into") || places.find((a) => a.key !== "cash")?.key || "cash", first: str("first") || undefined }
      : one.kind === "asset" ? { ...x, cost: paiseIn(amt.cost), way, bp: way === "it" ? cls?.bp ?? 0 : way === "wdv" ? wdvBp(cls?.life ?? 0) : 0, life: cls?.life ?? 0, gst: { igst: paiseIn(amt.igst), cgst: paiseIn(amt.cgst), sgst: paiseIn(amt.cgst) }, got: paiseIn(amt.got), sold: str("sold") || undefined, from: before ? "" : str("from") }
        : one.kind === "partner" ? { ...x, share: Math.round(Number(amt.share) * 100) || 0 } : x;
    const sign = one.kind === "partner" ? -1 : one.kind === "ledger" ? (GROUPS[x.g as keyof typeof GROUPS]?.side === "asset" ? 1 : -1) : 1, opening = !before || (f.opening.trim() === "" && one.kind !== "bank") ? null : paiseIn(f.opening) * sign;
    const e = await save("/setup", { action: "one", one: { id: one.id, kind: one.kind, name: f.name, opening, data } }); setBusy(false); if (e) setErr(e); else close(T("Saved.", "Save हो गया।"));
  };
  const open1 = (label: string, tip?: ReactNode) => <Field label={label} tip={tip}><input inputMode="decimal" value={f.opening} onChange={(e) => setF({ ...f, opening: e.target.value })} placeholder="0" className={box} /></Field>, check = (k: string, label: string) => <label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" checked={x[k] === true} onChange={(e) => set({ [k]: e.target.checked })} className="h-5 w-5" /> {label}</label>;
  const from = (k: string, label: string, more: [string, string][] = []) => <Field label={label}><select value={str(k)} onChange={(e) => set({ [k]: e.target.value })} className={box}>{more.map(([v, t]) => <option key={v} value={v}>{t}</option>)}{places.map((a) => <option key={a.key} value={a.key}>{hi ? a.hi : a.en}</option>)}</select></Field>;
  const pan = <Field label={T("PAN (if you have it)", "PAN (हो तो)")}><input value={str("pan")} onChange={(e) => set({ pan: cleanPan(e.target.value) })} className={`${box} uppercase`} /></Field>, on = T(`on ${dayOf(d.begin, false)}`, `${dayOf(d.begin, true)} को`);
  return (
    <form onSubmit={(e) => { e.preventDefault(); void go(); }} className={`${card} space-y-3`}>
      <Field label={T(...w.name)}><input value={f.name} maxLength={80} autoFocus onChange={(e) => setF({ ...f, name: e.target.value })} placeholder={one.kind === "bank" ? "HDFC current" : one.kind === "loan" ? T("Van loan, SBI", "Van loan, SBI") : one.kind === "asset" ? T("Billing computer", "Billing computer") : ""} className={box} /></Field>
      {one.kind === "bank" && <><div className="grid grid-cols-2 gap-3"><Field label="Bank"><input value={str("bank")} maxLength={60} onChange={(e) => set({ bank: e.target.value })} className={box} /></Field><Field label={T("Last 4 digits", "आख़िरी 4 अंक")} tip={<FieldTip lang={lang} en="Never the whole number. The last digits are enough to tell your accounts apart." hi="पूरा नंबर कभी नहीं। खाते पहचानने के लिए आख़िरी अंक काफ़ी हैं।" />}><input inputMode="numeric" value={str("last")} onChange={(e) => set({ last: e.target.value.replace(/\D/g, "").slice(-4) })} className={box} /></Field></div>{open1(T(`Balance ${on} ₹`, `${on} balance ₹`), <FieldTip lang={lang} en="From the bank statement: the balance at the start of that day. With an overdraft write it with a minus." hi="Bank statement से: उस दिन की शुरुआत का balance। Overdraft हो तो minus के साथ लिखें।" />)}{check("od", T("It is an overdraft / cash credit account", "यह overdraft / cash credit खाता है"))}</>}
      {one.kind === "loan" && <><div className="grid grid-cols-2 gap-3">{am("principal", T("Loan amount ₹", "Loan की रकम ₹"))}{date("day", T("The day it came", "किस दिन मिला"))}{am("rate", T("Interest % a year", "ब्याज % सालाना"))}{am("emi", T("EMI ₹", "EMI ₹"))}{date("first", T("First EMI on", "पहली EMI कब"))}{before && open1(T(`Left to pay ${on} ₹`, `${on} बाक़ी ₹`))}</div>{!before && !!x.day && from("into", T("Where did the money come?", "पैसा कहाँ आया?"))}{!paiseIn(amt.emi) && <Field label={T("When must it be paid back?", "कब तक लौटाना है?")}><select value={str("term")} onChange={(e) => set({ term: e.target.value || undefined })} className={box}><option value="">{T("Within a year, or whenever they ask", "एक साल के अंदर, या जब माँगें")}</option><option value="long">{T("Later than a year", "एक साल के बाद")}</option></select></Field>}{from("from", T("EMI goes from", "EMI कहाँ से जाती है"))}{check("auto", T("The bank cuts the EMI by itself: write it every month without asking", "Bank EMI अपने आप काटता है: हर महीने ख़ुद लिख दें"))}{x.auto === true && one.id && date("until", T("Closed on (empty = the EMI goes on)", "किस दिन बंद हुआ (ख़ाली = EMI चालू है)"), <FieldTip lang={lang} en="After this day no EMI is written any more. The last amount you paid the bank to close it is an entry of its own: write it, or settle it on the bank page." hi="इस दिन के बाद कोई EMI नहीं लिखी जाएगी। बंद करने के लिए bank को जो आख़िरी रकम दी, वह अलग entry है: उसे लिखें या bank वाले page पर मिलाएँ।" />)}{check("secured", T("Something is pledged for it (house, vehicle, stock)", "इसके बदले कुछ गिरवी है (घर, गाड़ी, माल)"))}</>}
      {one.kind === "asset" && (
        <>
          <Field label={T("What kind of thing?", "किस तरह की चीज़?")}><select value={str("cls")} onChange={(e) => set({ cls: e.target.value })} className={box}><option value="">{T("Choose", "चुनें")}</option>{ASSET_CLASSES.map((c) => <option key={c.key} value={c.key}>{S(c, hi)} ({c.bp / 100}%)</option>)}</select></Field>
          <div className="grid grid-cols-2 gap-3">{am("cost", T("Cost ₹ (without GST you got as credit)", "क़ीमत ₹ (जिस GST का credit लिया, उसके बिना)"))}{date("bought", T("Bought on", "कब ली"))}{date("used", T("In use since (if later)", "कब से चल रही है (बाद में हो तो)"))}{before && open1(T(`Its value ${on} ₹`, `${on} इसकी क़ीमत ₹`), <FieldTip lang={lang} en="From last year's balance sheet: the value left after depreciation." hi="पिछले साल की balance sheet से: घिसावट के बाद बची क़ीमत।" />)}</div>
          {!before && <>{from("from", T("Paid from", "पैसा कहाँ से दिया"), [["", T("My own money", "मेरे अपने पैसे से")], ["suppliers", T("Still to pay to the seller", "बेचने वाले को देना बाक़ी")]])}{x.from === "suppliers" && <Field label={T("Seller's name", "बेचने वाले का नाम")}><input value={str("vendor")} maxLength={80} onChange={(e) => set({ vendor: e.target.value })} className={box} /></Field>}<div className="grid grid-cols-2 gap-3">{am("cgst", T("GST credit: CGST ₹ (SGST the same)", "GST का credit: CGST ₹ (SGST उतना ही)"), <FieldTip lang={lang} en="Only if you have a GSTIN and take the credit of this bill. Add the bill under GST → Purchases too, so that it is in the GST return." hi="तभी भरें जब GSTIN हो और इस बिल का credit लेते हों। बिल को GST → ख़रीद में भी डालें, ताकि return में आए।" />)}{am("igst", T("or IGST ₹", "या IGST ₹"))}</div></>}
          <Field label={T("How its value goes down", "इसकी क़ीमत कैसे घटे")} tip={<FieldTip lang={lang} en="The income-tax rate is what most shops use in their books too. A company uses the years of the Companies Act. Ask your CA once." hi="ज़्यादातर दुकानें अपने हिसाब में भी income-tax की दर रखती हैं। Company, Companies Act के साल रखती है। एक बार CA से पूछ लें।" />}><select value={way} onChange={(e) => set({ way: e.target.value })} className={box}><option value="it">{T(`Income-tax rate${cls ? `: ${cls.bp / 100}% a year` : ""}`, `Income-tax की दर${cls ? `: ${cls.bp / 100}% सालाना` : ""}`)}</option><option value="wdv">{T(`Companies Act, on the value left${cls ? `: ${cls.life} years` : ""}`, `Companies Act, बची क़ीमत पर${cls ? `: ${cls.life} साल` : ""}`)}</option><option value="slm">{T(`Companies Act, the same every year${cls ? `: ${cls.life} years` : ""}`, `Companies Act, हर साल बराबर${cls ? `: ${cls.life} साल` : ""}`)}</option></select></Field>
          {one.id && <div className="grid grid-cols-2 gap-3">{date("sold", T("Sold on (if sold)", "कब बेची (बेची हो तो)"))}{x.sold ? am("got", T("Money got ₹", "कितने में ₹")) : null}{x.sold ? from("into", T("The money came to", "पैसा कहाँ आया")) : null}</div>}
        </>
      )}
      {one.kind === "partner" && <div className="grid grid-cols-2 gap-3">{am("share", T("Share of the profit %", "मुनाफ़े में हिस्सा %"))}{open1(T(`Capital ${on} ₹`, `${on} पूँजी ₹`))}{pan}</div>}
      {one.kind === "ledger" && <><Field label={T("It belongs under", "यह किसमें आएगा")}><select value={str("g")} onChange={(e) => set({ g: e.target.value })} className={box}><option value="">{T("Choose", "चुनें")}</option>{ledgerGroups().map((g) => <option key={g.key} value={g.key}>{S(g.say, hi)}</option>)}</select></Field>{!!x.g && !isPl(x.g as keyof typeof GROUPS) && open1(T(`Balance ${on} ₹`, `${on} balance ₹`))}</>}
      {err && <p role="alert" className="text-sm font-semibold text-danger">{err}</p>}
      <div className="flex flex-wrap gap-2"><button type="submit" disabled={busy} className={mainBtn}>{busy && <LoaderCircle className="h-4 w-4 animate-spin" />}{T("Save", "Save करें")}</button><button type="button" onClick={() => close("")} className={plainBtn}>{T("Close", "बंद करें")}</button></div>
    </form>
  );
}
export default function BooksSetupPage() { return <Suspense><Setup /></Suspense>; }
