"use client";
// The income tax on the page "Year end" (docs/ca-books.md): how much, what is paid, the next instalment; how the profit became the taxable
// income, line by line; and a list for every figure that is more than one account. The owner or the CA ticks a cash payment that the law
// lets pass, and a payment of tax that belongs to the year before. Worked out in lib/books-income.ts and lib/books-advance.ts.
import { FileButtons } from "@/components/mobile/books-files";
import { BOOKS, listBox, S, type BooksApi } from "@/components/mobile/books-parts";
import { Hint, Note, useRun, type Run } from "@/components/mobile/books-tds-parts";
import { ListFold, Row, Tile, To, type Part, type YearD } from "@/components/mobile/books-year-parts";
import { card, dayOf, money, plainBtn } from "@/components/mobile/gst-parts";
import { fyName, fyStart } from "@/lib/books-assets";
import { TAX_FROM } from "@/lib/books-law";
import type { ListKey, PaidRow, TaxView } from "@/lib/books-year-view";

export type TaxD = YearD & { tax: TaxView };
const signed = (p: number) => (p < 0 ? `− ${money(-p)}` : money(p));

export function TaxTab({ d, ui, go, open, save }: Part & { d: TaxD; save: BooksApi["save"] }) {
  const { T } = ui, { tax: t, top } = d, r = useRun(save, "/year"), may = d.write || d.ca, about = top.over ? "" : T("estimate", "अंदाज़ा"), extra = t.left - (t.all - t.cut - t.given);
  return (
    <>
      <Note r={r} />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Tile say={T("Taxable income", "Tax वाली कमाई")} value={signed(t.total)} sub={about} /><Tile say={T("Tax of the year", "साल का tax")} value={money(t.all)} sub={about} />
        <Tile say={T("Paid, and TDS cut by others", "भरा हुआ, और दूसरों का काटा TDS")} value={money(t.given + t.cut)} /><Tile say={t.left < 0 ? T("Comes back", "वापस मिलेगा") : T("Left to pay", "भरना बाक़ी")} value={money(Math.abs(t.left))} tone={t.left < 0 ? "good" : undefined} sub={extra > 0 ? T(`${money(extra)} of it is interest`, `इसमें ${money(extra)} ब्याज है`) : undefined} />
      </div>
      <Days d={d} ui={ui} />
      <Ways d={d} ui={ui} go={go} />
      <Computation d={d} ui={ui} go={go} />
      <div className={listBox}>{t.lists.map((l) => <ListFold key={l.k} t={l.t} d={d} ui={ui} go={go} open={open} value={l.p === null ? undefined : money(l.p)} sub={SUB[l.k] ? T(...(SUB[l.k] as [string, string])) : undefined}
        own={l.k === "paid" ? <PaidList rows={t.paid} y={d.y} ui={ui} go={go} r={r} may={may} /> : l.k === "cash" ? <CashList l={l} t={t} y={d.y} ui={ui} go={go} r={r} may={may} /> : undefined} />)}</div>
      <FileButtons ui={ui} query={`what=tax&y=${d.y}`} />
      {d.begin < fyStart(TAX_FROM) && <Hint>{T(`Years before ${fyName(TAX_FROM)}: their income tax is not worked out here, because the app does not have the rates of those years. Their balance sheet and profit and loss are under Reports; for the tax ask your CA.`, `${fyName(TAX_FROM)} से पहले के साल: उनका income tax यहाँ नहीं निकलता, क्योंकि app में उन सालों की दरें नहीं हैं। उनकी balance sheet और profit and loss, Reports में हैं; tax के लिए CA से पूछें।`)}</Hint>}
    </>
  );
}
const SUB: Partial<Record<ListKey, [string, string]>> = { steps: ["Four dates, and what is missing until the next one", "चार तारीख़ें, और अगली तक कितना कम है"], notds: ["30% of them is added to the income", "इनका 30% कमाई में जुड़ता है"], dues: ["Counts as a cost only when it is paid", "भरने पर ही ख़र्चा गिना जाता है"], cash: ["Tick what the CA lets pass", "जो CA मान लें, उस पर निशान लगाएँ"] };

/** The dates of the year: the next instalment, the return, the audit report. */
function Days({ d, ui }: { d: TaxD; ui: Part["ui"] }) {
  const { T } = ui, { top, tax: t, today } = d, on = (day: string) => [dayOf(day, false), dayOf(day, true)], rows: [string, boolean][] = [];
  if (t.next) { const [e, h] = on(t.next.day); rows.push(t.next.p > 0 ? [T(`Next instalment of advance tax: ${money(t.next.p)} by ${e}.`, `Advance tax की अगली किस्त: ${h} तक ${money(t.next.p)}।`), true] : [T(`Nothing is missing for the instalment of ${e}.`, `${h} की किस्त पूरी है।`), false]); }
  if (top.report && !top.filed) { const [e, h] = on(top.report); rows.push([T(`Audit report by ${e}.`, `Audit report ${h} तक।`), today > top.report]); }
  if (top.filed) { const [e, h] = on(top.filed); rows.push([T(`The return was given on ${e}.`, `Return ${h} को दी गई।`), false]); }
  else { const [e, h] = on(top.due), [be, bh] = on(top.belated); rows.push(today <= top.due ? [T(`Return by ${e}${top.moved ? " (the date was moved for this year)" : ""}.`, `Return ${h} तक${top.moved ? " (इस साल तारीख़ बढ़ाई गई है)" : ""}।`), false] : today <= top.belated ? [T(`The last day for the return was ${e}. It can still be given until ${be}, with a fee and interest.`, `Return की आख़िरी तारीख़ ${h} थी। Fee और ब्याज के साथ ${bh} तक दी जा सकती है।`), true] : [T(`The last day for the return was ${e}. Ask your CA what can still be done.`, `Return की आख़िरी तारीख़ ${h} थी। अब क्या हो सकता है, CA से पूछें।`), true]); }
  return <ul className={`${card} !space-y-1 text-sm`}>{rows.map(([s, strong]) => <li key={s} className={strong ? "font-bold" : ""}>{s}</li>)}</ul>;
}

/** The same income taxed the other way, where the law leaves a choice. */
function Ways({ d, ui, go }: Pick<Part, "ui" | "go"> & { d: TaxD }) {
  const { T } = ui, t = d.tax, pre = t.alt ? !t.alt.presume : false; if (!t.regime && !t.alt) return null;
  const pair = (rows: [string, string, boolean][]) => <div className="grid grid-cols-2 gap-2">{rows.map(([say, value, on]) => <div key={say} className={`rounded-xl border p-2 ${on ? "border-brand bg-brand-soft" : "border-border"}`}><p className="text-[12px] font-semibold leading-tight">{say}{on && <span className="text-muted"> · {T("used here", "यहाँ यही लिया है")}</span>}</p><p className="mt-0.5 text-sm font-bold tabular-nums">{value}</p></div>)}</div>, old = t.regime ? t.all === t.regime.old && t.all !== t.regime.neu : false;
  return (
    <section className={card}>
      <h2 className="text-sm font-bold">{T("The tax worked out both ways", "Tax दोनों तरीक़ों से")}</h2>
      {t.regime && pair([[T("New regime", "नई व्यवस्था"), money(t.regime.neu), !old], [T("Old regime", "पुरानी व्यवस्था"), money(t.regime.old), old]])}
      {t.alt && pair([[T("By the books", "किताबों से"), money(pre ? t.alt.all : t.all), !pre], [T("Presumptive scheme", "Presumptive तरीक़ा"), money(pre ? t.all : t.alt.all), pre]])}
      <Hint>{T("Each choice binds you in later years too: decide it with your CA.", "हर चुनाव का असर अगले सालों पर भी पड़ता है: CA से पूछकर तय करें।")}</Hint>
      {(d.write || d.ca) && <To href={`${BOOKS}/year?r=ask`} ui={ui} go={go} className={`${plainBtn} !w-auto`}>{T("Change it under Details", "“ब्योरा” में बदलें")}</To>}
    </section>
  );
}

/** From the profit in the books to the tax, one line under the other. */
function Computation({ d, ui, go }: Pick<Part, "ui" | "go"> & { d: TaxD }) {
  const { T, hi } = ui, { lines, notes, lists } = d.tax, days = `&from=${d.top.from}&to=${d.top.to}`, has = new Set<string>(lists.map((l) => l.k));
  const to = (l: TaxView["lines"][number]) => (l.acc ? `${BOOKS}/ledger?acc=${encodeURIComponent(l.acc)}${days}` : l.href === "pl" ? `${BOOKS}/reports?r=pl&y=${d.y}` : l.href === "ask" ? `${BOOKS}/year?r=ask` : l.href && has.has(l.href) ? `${BOOKS}/year?r=tax&open=${l.href}` : undefined);
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-bold">{T(`From the profit to the tax, ${fyName(d.y)}`, `मुनाफ़े से tax तक, ${fyName(d.y)}`)}</h2>
      <div className={listBox}>{lines.map((l) => l.s === "head" ? <p key={l.id} className="bg-bg px-3 py-2 text-[12px] font-bold text-muted">{S(l.say, hi)}</p>
        : <Row key={l.id} href={to(l)} ui={ui} go={go} label={S(l.say, hi)} sub={[l.sec ? T(`section ${l.sec}`, `धारा ${l.sec}`) : "", l.note ? S(l.note, hi) : ""].filter(Boolean).join(" · ") || undefined} value={l.p === null ? undefined : signed(l.p)} bold={l.s === "sum" || l.s === "total"} />)}</div>
      {notes.map((n) => <Hint key={n.en}>{S(n, hi)}</Hint>)}
    </section>
  );
}

const tickBox = "flex min-h-10 items-center gap-2 text-[13px]";
/** Every payment in cash above the limit, with a tick for the exceptions of the law; then those that nobody wrote a way of payment for. */
function CashList({ l, t, y, ui, go, r, may }: Pick<Part, "ui" | "go"> & { l: TaxView["lists"][number]; t: TaxView; y: number; r: Run; may: boolean }) {
  const { T, hi } = ui, rows = l.t.rows.filter((x) => x.s !== "total"), text = (c: unknown) => (c && typeof c === "object" ? S(c as { en: string; hi: string }, hi) : String(c ?? "")), off = t.cash.findIndex((k) => k.guess && !k.free);
  return (
    <>
      <div className={listBox}>{rows.map((x, i) => { const k = t.cash[i]; return k && (
        <div key={k.key} className="pb-1">
          {i === off && <p className="bg-bg px-3 py-2 text-[12px] font-bold text-muted">{T("Not counted: how it was paid is not written. Open it and say where the money came from.", "गिना नहीं: कैसे दिया, यह लिखा नहीं है। खोलकर बताएँ कि पैसा कहाँ से गया।")}</p>}
          <Row href={x.href} ui={ui} go={go} label={text(x.c[1])} sub={[dayOf(String(x.c[0]), hi), text(x.c[2]), x.c[3] ? `PAN ${text(x.c[3])}` : "", k.free || off >= 0 && i >= off ? "" : text(x.c[6])].filter(Boolean).join(" · ")} value={money(Number(x.c[4]))} />
          {(off < 0 || i < off) && <label className={`${tickBox} px-3 ${may ? "" : "opacity-60"}`}><input type="checkbox" checked={k.free} disabled={!may || !!r.busy} onChange={(e) => void r.run(k.key, { action: "tick", k: "free", year: y, id: k.key, on: e.target.checked })} className="h-4 w-4" />{T("The CA lets it pass", "CA ने मान लिया")}</label>}
        </div>); })}</div>
      {l.t.notes.map((n) => <Hint key={n.en}>{S(n, hi)}</Hint>)}
    </>
  );
}
/** Tax paid for the year. A payment made in it may belong to the year before: then it is counted there. */
function PaidList({ rows, y, ui, go, r, may }: Pick<Part, "ui" | "go"> & { rows: PaidRow[]; y: number; r: Run; may: boolean }) {
  const { T, hi } = ui;
  return (
    <div className={listBox}>{rows.map((x, i) => (
      <div key={x.id || `typed${i}`} className={x.mine ? "pb-1" : ""}>
        <Row href={x.href || `${BOOKS}/year?r=ask`} ui={ui} go={go} label={x.note || T("Typed under Details", "“ब्योरा” में लिखा")} sub={[dayOf(x.day, hi), x.old ? T(`counted for ${fyName(y - 1)}`, `${fyName(y - 1)} में गिना`) : ""].filter(Boolean).join(" · ")} value={money(x.p)} />
        {x.mine && !x.fixed && <label className={`${tickBox} px-3 ${may ? "" : "opacity-60"}`}><input type="checkbox" checked={x.old} disabled={!may || !!r.busy} onChange={(e) => void r.run(x.id, { action: "tick", k: "before", year: y, id: x.id, on: e.target.checked })} className="h-4 w-4" />{T(`It is tax of the year before (${fyName(y - 1)})`, `यह पिछले साल (${fyName(y - 1)}) का tax है`)}</label>}
      </div>))}</div>
  );
}
