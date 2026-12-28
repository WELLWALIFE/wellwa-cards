"use client";
// "Meetings" on the page Company. The list; or one meeting: what the law would find wrong, its drafts to read and to take away, and under them
// everything that is written down for it: when and where, what is decided, and how it went. Each kind of item brings its own questions
// (lib/books-co-items.ts). Nothing goes out from here: the notice is sent by the company, the minutes are signed by the chairperson.
import { useState } from "react";
import { ArrowLeft, ArrowUp, FileText } from "lucide-react";
import { Add, Chips, Part, Tick } from "@/components/mobile/books-form-parts";
import { listBox, paiseIn, rupees, S } from "@/components/mobile/books-parts";
import { count, DocBlocks, Gaps, type CoPart } from "@/components/mobile/books-co-parts";
import { FileButtons } from "@/components/mobile/books-files";
import { box, Empty, Field, Fold, Hint, Note, Spin } from "@/components/mobile/books-tds-parts";
import { card, chipOf, dayOf, lab, mainBtn, plainBtn } from "@/components/mobile/gst-parts";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { fyName } from "@/lib/books-assets";
import { heldOn, MEETS, type Item, type Meet, type MeetingIn } from "@/lib/books-co";
import { ITEMS, itemsFor, type Asked } from "@/lib/books-co-items";
import { PAPERS } from "@/lib/books-co-papers";
import type { meetingView, meetView } from "@/lib/books-co-view";

export type MeetD = { meet: ReturnType<typeof meetView>; one: ReturnType<typeof meetingView> };
type P = CoPart<MeetD>;
const NEW: Record<string, Meet> = { "new-board": "board", "new-agm": "agm", "new-egm": "egm" };
/** A One Person Company writes its member's decisions down instead of meeting. */
const nameOf = (k: Meet, opc: boolean): { en: string; hi: string } => (opc && k !== "board" ? (k === "agm" ? { en: "Resolution of the member on the accounts", hi: "साल के हिसाब पर member का resolution" } : { en: "Another resolution of the member", hi: "Member का कोई और resolution" }) : MEETS[k]);

/* ---------------- one item ---------------- */

type ItemProps = { x: P; m: MeetingIn; i: Item; set: (v: Partial<Item>) => void };
function Answer({ a, x, m, i, set }: ItemProps & { a: Asked }) {
  const { T, hi } = x.ui, v = i.f[a.k] ?? "", put = (s: string) => set({ f: { ...i.f, [a.k]: s } }), people = x.d.meet.people, pick = (of: [string, string][]) => <select value={v} onChange={(e) => put(e.target.value)} className={box}><option value="">{T("Choose", "चुनें")}</option>{of.map(([k, s]) => <option key={k} value={k}>{s}</option>)}</select>;
  switch (a.t) {
    case "long": return <textarea rows={3} value={v} maxLength={1500} onChange={(e) => put(e.target.value)} className={box} />;
    case "paise": return <input inputMode="decimal" defaultValue={rupees(Number(v) || 0)} onChange={(e) => put(String(paiseIn(e.target.value) || ""))} className={box} />;
    case "num": return <input inputMode="decimal" value={v} maxLength={10} onChange={(e) => put(e.target.value.replace(/[^\d.]/g, ""))} className={box} />;
    case "day": return <input type="date" value={v} onChange={(e) => put(e.target.value)} className={box} />;
    case "year": return pick(x.d.meet.laid.map((l) => [String(l.y), fyName(l.y)]));
    case "person": return pick(people.map((p) => [p.id, p.name]));
    case "director": return pick(people.filter((p) => p.dir && p.dir.from <= m.day && (!p.dir.to || p.dir.to >= m.day)).map((p) => [p.id, p.name]));
    case "pick": return pick((a.of ?? []).map(([k, s]) => [k, S(s, hi)]));
    default: return <input value={v} maxLength={300} onChange={(e) => put(e.target.value)} className={box} />;
  }
}
/** Who proposed and seconded a resolution of the members, and how they voted. */
function Votes({ x, i, set }: ItemProps) {
  const { T } = x.ui, put = (k: string, s: string) => set({ f: { ...i.f, [k]: s } }), who = (k: "prop" | "sec", label: string) => <Field ui={x.ui} label={label}><select value={i.f[k] ?? ""} onChange={(e) => put(k, e.target.value)} className={box}><option value="">{T("Choose", "चुनें")}</option>{x.d.meet.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>;
  return <div className="grid grid-cols-2 gap-2">{who("prop", T("Proposed by", "किसने रखा"))}{who("sec", T("Seconded by", "किसने साथ दिया"))}<div className="col-span-2"><Chips ui={x.ui} label={T("Carried", "कैसे पास हुआ")} at={i.f.voted ?? ""} set={(s) => put("voted", s)} of={[["all", "By all", "सबने हाँ कहा"], ["most", "By most hands", "ज़्यादातर ने हाँ कहा"], ["poll", "By a poll", "Vote गिनकर (poll)"]]} /></div></div>;
}
function OneItem({ x, m, i, set, up, off }: ItemProps & { up: (() => void) | null; off: () => void }) {
  const { T, hi } = x.ui, k = ITEMS[i.k], [own, setOwn] = useState(!!i.text); if (!k) return null;
  return (
    <>
      {k.tip && <Hint>{S(k.tip, hi)}</Hint>}
      {k.asks.length > 0 && <div className="grid gap-2 sm:grid-cols-2">{k.asks.map((a) => <div key={a.k} className={a.t === "long" ? "sm:col-span-2" : ""}><Field ui={x.ui} label={`${S(a.say, hi)}${a.t === "paise" ? " ₹" : ""}`}><Answer a={a} x={x} m={m} i={i} set={set} /></Field></div>)}</div>}
      {m.held && m.kind !== "board" && !x.d.meet.opc && <Votes x={x} m={m} i={i} set={set} />}
      {own ? <Field ui={x.ui} label={T("The resolution in your own words (English)", "Resolution अपने शब्दों में (English)")}><textarea rows={5} value={i.text} maxLength={4000} placeholder="RESOLVED THAT …" onChange={(e) => set({ text: e.target.value })} className={box} /></Field> : null}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => { if (own) set({ text: "" }); setOwn(!own); }} className={plainBtn}>{own ? T("Use the app's draft", "App का मसौदा लें") : T("Write it in own words", "अपने शब्दों में लिखें")}</button>
        {up && <button type="button" onClick={up} className={plainBtn}><ArrowUp className="h-4 w-4" aria-hidden />{T("Move up", "ऊपर करें")}</button>}
        <button type="button" onClick={off} className={plainBtn}>{T("Take off", "हटाएँ")}</button>
      </div>
    </>
  );
}

/* ---------------- the form ---------------- */

const ONCE = new Set(["start", "disc", "callagm", "auda", "audr", "adopt", "div", "aud"]);
function MeetForm({ x, had }: { x: P; had: { id: string; m: MeetingIn } | null }) {
  const { d, ui, r, may, open } = x, { T, hi } = ui, v = d.meet, kind = had?.m.kind ?? NEW[open] ?? "board", fresh = v.fresh[kind], [client] = useState(() => crypto.randomUUID()), [at, setAt] = useState(-1);
  const [m, setM] = useState<MeetingIn>(() => had?.m ?? { kind, no: "", day: "", time: "11:00", end: "", place: "", video: "", sent: "", post: false, urgent: "", y: fresh.y, items: fresh.items, held: false, chair: "", here: [], came: [], auditor: false, guests: "", against: "", kept: "" });
  const put = (n: Partial<MeetingIn>) => setM((was) => ({ ...was, ...n })), item = (n: number, w: Partial<Item>) => put({ items: m.items.map((i, k) => (k === n ? { ...i, ...w } : i)) }), board = kind === "board", alone = v.opc && !board, dirs = v.people.filter((p) => p.dir && m.day && p.dir.from <= m.day && (!p.dir.to || p.dir.to >= m.day)), one = board && v.opc && dirs.length < 2, held = m.day ? heldOn(v.moves, m.day) : new Map<string, number>(), members = v.people.filter((p) => (held.get(p.id) ?? 0) > 0);
  const text = (k: "place" | "video" | "urgent" | "guests" | "against" | "no", label: string, max: number, more: { tip?: { en: string; hi: string }; hold?: string } = {}) => <Field ui={ui} label={label} tip={more.tip}><input value={m[k]} maxLength={max} placeholder={more.hold} onChange={(e) => put({ [k]: e.target.value })} className={box} /></Field>, date = (k: "day" | "sent" | "kept", label: string, more: { max?: string; tip?: { en: string; hi: string }; need?: boolean } = {}) => <Field ui={ui} label={label} tip={more.tip}><input type="date" required={more.need} value={m[k]} max={more.max} onChange={(e) => put({ [k]: e.target.value })} className={box} /></Field>, hour = (k: "time" | "end", label: string) => <Field ui={ui} label={label}><input type="time" value={m[k]} onChange={(e) => put({ [k]: e.target.value })} className={box} /></Field>;
  const save = () => void r.run("meeting", { action: "meeting", ...(had ? { id: had.id } : { client_id: client }), meeting: m }, T("Saved. The drafts above are new.", "Save हो गया। ऊपर के मसौदे नए हैं।"));
  const off = async () => { if (had && (await confirmSheet({ hi, danger: true, title: T("Take this meeting off the list?", "यह meeting list से हटाएँ?"), body: T("Only when it was written down by mistake.", "सिर्फ़ तब, जब ग़लती से लिखी हो।"), ok: T("Take off", "हटाएँ") }))) void r.run("off", { action: "off", id: had.id }, T("Taken off.", "हटा दिया।")); };
  const kinds = itemsFor(kind).filter(([k]) => !ONCE.has(k) || !m.items.some((i) => i.k === k)), quiet = alone || one;
  return (
    <form onSubmit={(e) => { e.preventDefault(); save(); }}>
      <fieldset disabled={!may} className="space-y-3">
        <Part title={quiet ? T("The day", "दिन") : T("When and where", "कब और कहाँ")}>
          {kind === "agm" && <div role="group" aria-label={T("For the accounts of", "किस साल के हिसाब के लिए")}><span className={lab}>{T("For the accounts of", "किस साल के हिसाब के लिए")}</span><div className="mt-1 flex flex-wrap gap-2">{v.laid.filter((l) => !l.has || l.y === had?.m.y).map((l) => <button key={l.y} type="button" aria-pressed={m.y === l.y} onClick={() => put({ y: l.y })} className={chipOf(m.y === l.y)}>{fyName(l.y)}</button>)}</div>{m.y === fresh.y && !had && fresh.due && !v.opc && <Hint>{T(`Can be held after the accounts are signed, and by ${dayOf(fresh.due, false)}.`, `हिसाब पर sign होने के बाद, और ${dayOf(fresh.due, true)} तक।`)}</Hint>}</div>}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{date("day", T("Day", "तारीख़"), { need: true })}{!quiet && hour("time", T("Begins at", "कितने बजे"))}{text("no", T("Number", "नंबर"), 30, { hold: fresh.no })}</div>
          {!quiet && (
            <>
              {text("place", T("Place", "जगह"), 240, { hold: v.office || T("registered office", "registered office"), tip: { en: "Empty: the registered office. A yearly members' meeting is held there, or somewhere else in the same city.", hi: "ख़ाली छोड़ें तो registered office। Members की सालाना meeting वहीं, या उसी शहर में कहीं होती है।" } })}
              <div className="grid grid-cols-2 gap-2">{date("sent", T("Notice goes out on", "Notice किस दिन भेजा"), { max: m.day || undefined, tip: board ? { en: "At least seven days before a Board meeting, not counting the day of the notice and of the meeting.", hi: "Board meeting से कम से कम सात दिन पहले, notice और meeting का दिन छोड़कर।" } : { en: "At least 21 days before, not counting the day of the notice and of the meeting. Shorter only when 95 % of the members agree in writing.", hi: "कम से कम 21 दिन पहले, notice और meeting का दिन छोड़कर। कम दिन तभी, जब 95% members लिखकर हाँ करें।" } })}{board && text("video", T("Link for video", "Video का link"), 300)}</div>
              <Tick on={m.post} set={(post) => put({ post })}>{T("It goes by post (two days more)", "डाक से जाता है (दो दिन और)")}</Tick>
              {board && text("urgent", T("Shorter notice? Why it is urgent", "कम दिन का notice? जल्दी क्यों है"), 300)}
            </>
          )}
        </Part>
        <section className={listBox}>
          <h2 className="px-3 pt-3 text-sm font-bold">{T("What is decided", "क्या तय होता है")}</h2>
          {m.items.map((i, n) => { const k = ITEMS[i.k], short = i.f.name || i.f.bank || i.f.who && v.people.find((p) => p.id === i.f.who)?.name || i.f.who || i.f.to || (i.f.y ? fyName(Number(i.f.y)) : ""); return k && <Fold key={`${n}-${i.k}`} on={at === n} flip={() => setAt(at === n ? -1 : n)} label={`${n + 1}. ${S(k.say, hi)}`} sub={[short, i.text && T("own words", "अपने शब्द")].filter(Boolean).join(" · ") || undefined}><OneItem x={x} m={m} i={i} set={(w) => item(n, w)} up={n ? () => { const next = [...m.items]; [next[n - 1], next[n]] = [next[n], next[n - 1]]; put({ items: next }); setAt(n - 1); } : null} off={() => { put({ items: m.items.filter((_, q) => q !== n) }); setAt(-1); }} /></Fold>; })}
          {may && <div className="p-3"><select aria-label={T("Add something to decide", "और क्या तय करना है")} value="" onChange={(e) => { if (e.target.value) { put({ items: [...m.items, { k: e.target.value, f: {}, text: "" }] }); setAt(m.items.length); } }} className={box}><option value="">{T("+ Add something to decide", "+ और क्या तय करना है")}</option>{kinds.map(([k, i]) => <option key={k} value={k}>{S(i.say, hi)}</option>)}</select></div>}
        </section>
        {m.day && m.day <= d.today && (
          <Part title={T("How it went", "Meeting में क्या हुआ")}>
            <Tick on={m.held} set={(h) => put({ held: h })}>{quiet ? T("It is decided and signed", "तय हो गया और sign हो गया") : T("The meeting took place", "Meeting हो गई")}</Tick>
            {m.held && (
              <>
                {!quiet && (
                  <>
                    <div className="grid grid-cols-2 gap-2">{hour("end", T("Ended at", "कितने बजे ख़त्म"))}<Field ui={ui} label={T("In the chair", "अध्यक्ष कौन थे")}><select value={m.chair} onChange={(e) => put({ chair: e.target.value })} className={box}><option value="">{T("Choose", "चुनें")}</option>{(board ? dirs : v.people.filter((p) => p.dir || held.has(p.id))).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field></div>
                    <div role="group" aria-label={T("Directors who came", "कौन से directors आए")}><span className={lab}>{T("Directors who came", "कौन से directors आए")}</span>{dirs.map((p) => <Tick key={p.id} on={m.here.includes(p.id)} set={(on) => put({ here: on ? [...m.here, p.id] : m.here.filter((k) => k !== p.id) })}>{p.name}</Tick>)}{!dirs.length && <Hint>{T("Nobody was a director on that day. Look under “People and shares”.", "उस दिन कोई director नहीं था। “लोग और share” देखें।")}</Hint>}</div>
                    {!board && <div role="group" aria-label={T("Members who came", "कौन से members आए")}><span className={lab}>{T("Members who came", "कौन से members आए")}</span><div className="space-y-2 pt-1">{members.map((p) => { const c = m.came.find((q) => q.id === p.id); return <label key={p.id} className="flex items-center justify-between gap-2 text-[13px]"><span className="min-w-0 break-words">{p.name} <span className="text-muted">({count(held.get(p.id) ?? 0)})</span></span><select value={c?.by ?? ""} onChange={(e) => { const by = e.target.value as "" | "self" | "rep" | "proxy", rest = m.came.filter((q) => q.id !== p.id); put({ came: by ? [...rest, { id: p.id, by }] : rest }); }} className={`${box} !w-44 shrink-0`}><option value="">{T("did not come", "नहीं आए")}</option><option value="self">{T("came", "आए")}</option><option value="rep">{T("sent a representative", "प्रतिनिधि भेजा")}</option><option value="proxy">{T("sent a proxy", "proxy भेजा")}</option></select></label>; })}{!members.length && <Hint>{T("No shares are written down for that day.", "उस दिन के लिए share नहीं लिखे हैं।")}</Hint>}</div><Tick on={m.auditor} set={(auditor) => put({ auditor })}>{T("The auditor or somebody for them was there", "Auditor या उनकी तरफ़ से कोई आया")}</Tick></div>}
                    {text("guests", T("Others in the room", "और कौन थे"), 300)}{text("against", T("Who voted against or not at all, and on what (empty = nobody)", "किसने ख़िलाफ़ vote दिया या नहीं दिया, और किस पर (ख़ाली = किसी ने नहीं)"), 600)}
                  </>
                )}
                {date("kept", quiet ? T("Entered in the minute book and signed on", "Minute book में कब लिखा और sign किया") : T("Minutes entered in the minute book on", "Minutes book में किस दिन लिखे"), { max: d.today, tip: { en: "Within 30 days after the meeting. The app only makes the draft; the book is kept by the company.", hi: "Meeting के 30 दिन के अंदर। App सिर्फ़ मसौदा बनाता है; minute book company रखती है।" } })}
              </>
            )}
          </Part>
        )}
        <Note r={r} />
        {may && <div className="flex flex-wrap gap-2"><button type="submit" disabled={!!r.busy || !m.day} className={mainBtn}><Spin on={r.busy === "meeting"} />{T("Save", "Save करें")}</button>{had && <button type="button" disabled={!!r.busy} onClick={() => void off()} className={plainBtn}>{T("Take off the list", "List से हटाएँ")}</button>}</div>}
      </fieldset>
    </form>
  );
}

/* ---------------- one meeting, and the list ---------------- */

function Papers({ x }: { x: P }) {
  const { T, hi } = x.ui, one = x.d.one, [read, setRead] = useState(""); if (!one) return null; const quiet = one.papers.length === 1;
  return (
    <section className={card}>
      <h2 className="text-sm font-bold">{T("Papers", "काग़ज़")}</h2>
      <Hint>{T("Drafts in English, made from what is written below. Your CA or CS reads them before anybody signs.", "English में मसौदे, नीचे लिखी बातों से बने। Sign से पहले आपके CA या CS पढ़ें।")}</Hint>
      {one.papers.map((p) => (
        <div key={p.k} className="space-y-2 border-t border-border pt-2 first-of-type:border-0">
          <p className="text-[13px] font-semibold">{quiet ? T("Resolution", "Resolution") : S(PAPERS[p.k], hi)}{p.k === "minutes" && !one.m.held && <span className="font-normal text-muted"> · {T("after the meeting", "meeting के बाद")}</span>}</p>
          {(p.k !== "minutes" || one.m.held || quiet) && <Gaps gaps={p.gaps} ui={x.ui} />}
          <FileButtons ui={x.ui} word query={`what=co-meeting&id=${one.m.id}&p=${p.k}`}><button type="button" aria-expanded={read === p.k} onClick={() => setRead(read === p.k ? "" : p.k)} className={plainBtn}><FileText className="h-4 w-4" aria-hidden />{read === p.k ? T("Close", "बंद करें") : T("Read it here", "यहीं पढ़ें")}</button></FileButtons>
          {read === p.k && <div className="rounded-xl border border-border p-3 sm:max-h-[70vh] sm:overflow-y-auto"><DocBlocks blocks={p.doc.blocks} /></div>}
        </div>
      ))}
    </section>
  );
}
export function MeetTab(x: P) {
  const { d, ui, go, open, r, may } = x, { T, hi } = ui, v = d.meet, fresh = NEW[open], back = <button type="button" onClick={() => { r.clear(); go({ open: "" }); }} className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-muted"><ArrowLeft className="h-4 w-4" aria-hidden />{T("All meetings", "सारी meetings")}</button>;
  if (d.one) { const { m, warn, card: c } = d.one; return (
    <>
      {back}
      <h2 className="text-base font-bold">{S(c.say, hi)} {m.no} <span className="font-normal text-muted">· {dayOf(m.day, hi)}</span></h2>
      {warn.length > 0 && <ul className="space-y-1 rounded-2xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-[13px] text-amber-900">{warn.map((s) => <li key={s.en}>{S(s, hi)}</li>)}</ul>}
      <Papers x={x} />
      <MeetForm key={m.id} x={x} had={{ id: m.id, m }} />
    </>); }
  if (fresh) return <>{back}<h2 className="text-base font-bold">{T("New", "नई")}: {S(nameOf(fresh, v.opc), hi)}</h2><MeetForm key={open} x={x} had={null} /></>;
  const kinds = Object.entries(NEW) as [string, Meet][];
  return (
    <>
      <Note r={r} />
      {may && <div className="flex flex-wrap gap-2">{kinds.map(([k, kind]) => <Add key={k} say={S(nameOf(kind, v.opc), hi)} go={() => { r.clear(); go({ open: k }); }} />)}</div>}
      {v.list.length ? <div className={listBox}>{v.list.map((c) => <button key={c.id} type="button" onClick={() => { r.clear(); go({ open: c.id }); }} className="flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left"><span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{S(c.say, hi)} {c.no}</span><span className="block text-[12px] text-muted">{[dayOf(c.day, hi), c.held ? (c.kept ? T("held, minutes entered", "हो गई, minutes लिखे गए") : T("held", "हो गई")) : T("planned", "होनी है")].join(" · ")}</span></span>{c.warn > 0 && <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[12px] font-bold text-amber-800">{T(`${c.warn} to look at`, `${c.warn} देखें`)}</span>}</button>)}</div>
        : <Empty>{T("Write down the meetings since the last 1 April, and the last yearly members' meeting: the dates and the forms are made from them.", "पिछले 1 अप्रैल से हुई meetings और members की पिछली सालाना meeting लिखें: तारीख़ें और forms इन्हीं से बनते हैं।")}</Empty>}
    </>
  );
}
