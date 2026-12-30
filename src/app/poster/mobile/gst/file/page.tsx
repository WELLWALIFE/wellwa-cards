"use client";
// E-way bill and e-invoice of one bill or challan (?bill= / ?paper=): what is missing is asked first, then the file for the government
// site's own bulk upload is made here in the browser (lib/gst-files.ts). The owner uploads it there, and writes the number received
// back here; the bill or challan prints it. The file way sends nothing to a government site. Since 29 Dec 2026 a bill can also go
// straight through the shop's own GSP (components/mobile/gst-direct.tsx, ?kind=irn|ewb opens the right tab); OFF until that is set up.
import { noLoad } from "@/lib/say";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState, type ReactNode } from "react";
import { ArrowLeft, Check, Download, LoaderCircle } from "lucide-react";
import { FieldTip } from "@/components/field-tip";
import { card, chipOf, dayOf, mainBtn, money, saveFile } from "@/components/mobile/gst-parts";
import { MsHelp } from "@/components/mobile/page-help";
import { STATES } from "@/components/mobile/receipt";
import { useWorkspace } from "@/components/orders/orders-common";
import { oneOr } from "@/lib/gst";
import { UNITS, canJoinMove, ewbFile, ewbMissing, irnFile, irnMissing, numWrong, service, type Gov, type GovDoc, type GovNum, type Miss, type Move, type Place, type Seller } from "@/lib/gst-files";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { ErrNote } from "@/components/poster/err-note";
import { GstDirect } from "@/components/mobile/gst-direct";

type Ans = { ready: boolean; doc: GovDoc; gov: Gov; saved: boolean; seller: Seller; sellerSaved: boolean; canSeller: boolean; mine: boolean; canCancel?: boolean; cancelled: boolean; back: string; today: string; error?: string; hi?: string };
type Kind = "ewb" | "irn";
const inp = "mt-1 w-full rounded-xl border bg-surface px-3 py-2.5 text-sm font-normal text-ink disabled:opacity-60", lab = "block text-[12px] font-semibold text-muted";

function Box({ label, value, set, bad = false, wide = false, off = false, num = false, max = 100, type = "text", tip }: { label: string; value: string; set: (v: string) => void; bad?: boolean; wide?: boolean; off?: boolean; num?: boolean; max?: number; type?: string; tip?: ReactNode }) {
  return <label className={`${lab} ${wide ? "col-span-2" : ""}`}>{label}{tip}<input type={type} disabled={off} maxLength={type === "date" ? undefined : max} inputMode={num ? "numeric" : undefined} aria-invalid={bad} value={value} onChange={(e) => set(num ? e.target.value.replace(/\D/g, "") : e.target.value)} className={`${inp} ${bad ? "border-amber-500" : "border-border"}`} /></label>;
}

function GovFile() {
  const router = useRouter(), sp = useSearchParams(), bill = sp.get("bill"), paper = sp.get("paper");
  const { lang } = useT(); const hi = lang !== "en", tl = hi ? "hi" : "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const ws = useWorkspace(), asQ = ws.q ? `?${ws.q}` : "";
  const [d, setD] = useState<Ans | null>(null), [err, setErr] = useState("");
  const [gov, setGov] = useState<Gov | null>(null), [own, setOwn] = useState<Seller | null>(null), [ownOpen, setOwnOpen] = useState(false);
  const [kind, setKind] = useState<Kind>(() => (sp.get("kind") === "irn" ? "irn" : "ewb")), [join, setJoin] = useState(false), [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(""), [note, setNote] = useState<{ ok: boolean; t: string } | null>(null);
  const of = bill ? `bill=${encodeURIComponent(bill)}` : `paper=${encodeURIComponent(paper ?? "")}`;

  const load = useCallback(async () => {
    try {
      const r = await api<Ans>(`/api/mobile/gst/file?${of}${ws.q ? `&${ws.q}` : ""}`, { fresh: true });
      if (!r.ok) { setErr((hi && r.data?.hi) || r.data?.error || noLoad()); return; }
      setErr(""); setD(r.data);
      if (r.data.ready) { setGov(r.data.gov); setOwn(r.data.seller); if (r.data.doc.kind === "note") setKind("irn"); }
    } catch { setErr(hi ? "इंटरनेट नहीं है।" : "No internet."); }
  }, [of, ws.q, hi]);
  useEffect(() => { (async () => { if (navigator.onLine && !(await isLoggedIn())) { router.replace(`/login?next=${encodeURIComponent(location.pathname + location.search)}`); return; } void load(); })(); }, [router, load]);

  if (err) return <ErrNote err={err} />;
  if (!d) return <div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
  if (!d.ready || !gov || !own) return <p className="py-16 text-center text-sm">{T("This page is being switched on. Your bills work as before.", "यह page चालू किया जा रहा है। आपके बिल पहले की तरह चल रहे हैं।")}</p>;
  const { doc } = d, challan = doc.kind === "challan";
  const miss = (kind === "ewb" ? ewbMissing : irnMissing)(doc, own, gov), stops = miss.filter((m) => m.stop), asks = miss.filter((m) => !m.stop), keys = new Set(tried ? miss.map((m) => m.key) : []);
  const place = (p: Place, k: "to" | "ship") => (v: Partial<Place>) => setGov({ ...gov, [k]: { ...p, ...v } });
  const move = (v: Partial<Move>) => setGov({ ...gov, move: { ...gov.move, ...v } }), num = (v: Partial<GovNum>) => setGov({ ...gov, num: { ...gov.num, ...v } });
  const site = kind === "ewb" ? "ewaybillgst.gov.in" : "einvoice1.gst.gov.in", say = (m: Miss) => (hi ? m.hi : m.en);

  async function save(what: "file" | "num") {
    if (!gov || !own) return;
    setNote(null);
    if (what === "file" && miss.length) { setTried(true); setNote({ ok: false, t: T("Fill in what is missing first.", "पहले जो बाकी है वह भरें।") }); return; }
    const bad = numWrong(gov.num); if (bad) { setNote({ ok: false, t: hi ? bad.hi : bad.en }); return; }
    setBusy(what);
    try {
      const r = await api<{ gov?: Gov; error?: string; hi?: string }>("/api/mobile/gst/file", { method: "POST", json: { as: ws.as || undefined, bill: bill ?? undefined, paper: paper ?? undefined, gov, ...(what === "file" && d?.canSeller ? { seller: own } : {}) } });
      if (!r.ok) setNote({ ok: false, t: (hi && r.data?.hi) || r.data?.error || T("Could not save.", "Save नहीं हुआ।") });
      else {
        if (r.data.gov) setGov(r.data.gov);
        if (what === "file") { const f = kind === "ewb" ? ewbFile(doc, own, gov) : irnFile(doc, own, gov, join); saveFile(f.name, JSON.stringify(f.json)); }
        setNote({ ok: true, t: what === "file" ? T("✅ The file is on your device. Now upload it on the government site.", "✅ File आपके device में आ गई। अब इसे सरकारी site पर upload करें।") : T("✅ Saved. It is printed on the bill or challan now.", "✅ Save हो गया। अब यह बिल या चालान पर छपेगा।") });
      }
    } catch { setNote({ ok: false, t: T("No internet.", "इंटरनेट नहीं है।") }); }
    setBusy("");
  }
  const address = (p: { addr1: string; addr2: string; place: string; pin: string }, set: (v: { addr1?: string; addr2?: string; place?: string; pin?: string }) => void, k: string, off = false) => <>
    <Box wide off={off} label={T("Address (in English)", "पता (अंग्रेज़ी में)")} value={p.addr1} set={(addr1) => set({ addr1 })} bad={keys.has(`${k}.addr1`)} />
    <Box wide off={off} label={T("Address, second line (you may leave it)", "पता, दूसरी line (छोड़ भी सकते हैं)")} value={p.addr2} set={(addr2) => set({ addr2 })} />
    <Box off={off} label={T("Town or city", "शहर या क़स्बा")} max={50} value={p.place} set={(v) => set({ place: v })} bad={keys.has(`${k}.place`)} />
    <Box off={off} num label="PIN code" max={6} value={p.pin} set={(pin) => set({ pin })} bad={keys.has(`${k}.pin`)} />
  </>;
  const state = (p: Place, k: "to" | "ship", fixed: boolean) => <label className={`${lab} col-span-2`}>{T("State", "राज्य")}<select disabled={fixed || !d.mine} value={p.state} onChange={(e) => place(p, k)({ state: e.target.value })} className={`${inp} ${keys.has(`${k}.state`) ? "border-amber-500" : "border-border"}`}><option value="">{T("Choose", "चुनें")}</option>{Object.entries(STATES).map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></label>;
  const ownDone = !!(own.legal && own.addr1 && own.place && own.pin), needMove = kind === "ewb" || join;

  return (
    <div className="space-y-3">
      <Link href={`${d.back}${asQ}`} className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-muted"><ArrowLeft className="h-4 w-4" /> {challan ? T("The challan", "चालान") : T("The bill", "बिल")} {doc.code}</Link>
      <h1 className="text-lg font-bold">{challan ? "E-way bill" : doc.kind === "note" ? "E-invoice" : "E-way bill / e-invoice"} <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[12px] font-bold text-amber-800">{T("NEW — check with your CA", "नया — CA से जँचवाएँ")}</span></h1>
      <MsHelp k="gstFile" />
      <p className="text-sm">{doc.to.name || T("Customer", "ग्राहक")} · {dayOf(doc.day, hi)} · <b className="tabular-nums">{money(doc.total)}</b></p>
      {d.cancelled && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{T("This is cancelled. No file is made from it. If a number was already taken for it, cancel that on the government site too.", "यह रद्द है। इससे file नहीं बनती। अगर इसका नंबर पहले ले चुके हैं, तो सरकारी site पर उसे भी रद्द करें।")}</p>}
      {doc.kind === "bill" && <div role="tablist" className="flex flex-wrap gap-2">{([["ewb", "E-way bill"], ["irn", "E-invoice"]] as const).map(([k, w]) => <button key={k} role="tab" type="button" aria-selected={kind === k} onClick={() => { setKind(k); setTried(false); setNote(null); }} className={chipOf(kind === k)}>{w}</button>)}</div>}
      <p className="text-[13px] text-muted">{kind === "ewb" ? T("For goods that travel. Whether you need one depends on the value and on your state's rule: ask your CA.", "रास्ते में जाने वाले माल के लिए। ज़रूरी है या नहीं, यह रकम और आपके राज्य के नियम पर है: CA से पूछें।") : T("For bills to customers who have a GSTIN. Only businesses above a certain yearly sale must make it: ask your CA.", "GSTIN वाले ग्राहकों के बिल के लिए। एक तय सालाना बिक्री से ऊपर के कारोबार को ही बनाना होता है: CA से पूछें।")}</p>

      {!d.cancelled && <>
        {stops.length > 0 && <section className="space-y-1 rounded-2xl border border-danger/40 bg-danger/5 p-3 text-sm">{stops.map((m) => <p key={m.key} className="font-semibold text-danger">{say(m)}</p>)}{stops.some((m) => m.key === "own") && <Link href={`/poster/mobile/settings${asQ}`} className="inline-block font-semibold text-brand-ink">{T("Open settings →", "Settings खोलें →")}</Link>}</section>}
        {!stops.length && <section className={card}>
          <h2 className="text-sm font-bold">{asks.length ? T(oneOr(asks.length, "1 thing is missing", `${asks.length} things are missing`), oneOr(asks.length, "1 चीज़ बाकी है", `${asks.length} चीज़ें बाकी हैं`)) : <span className="inline-flex items-center gap-1 text-good"><Check className="h-4 w-4" /> {T("Everything is filled in", "सब भरा हुआ है")}</span>}</h2>
          {asks.length > 0 && <ul className="list-disc pl-5 text-[13px]">{asks.slice(0, 12).map((m) => <li key={m.key}>{say(m)}</li>)}</ul>}
        </section>}

        {!stops.length && <>
          <section className={card}>
            <div className="flex items-center justify-between gap-2"><h2 className="text-sm font-bold">{T("From: you", "भेजने वाले: आप")}<FieldTip lang={tl} en="As on your GST certificate. Typed once; the app remembers it." hi="जैसा आपके GST certificate पर है। एक बार लिखें, app याद रखता है।" /></h2>{ownDone && d.canSeller && !ownOpen && <button type="button" onClick={() => setOwnOpen(true)} className="min-h-10 text-[13px] font-semibold text-brand-ink">{T("Change", "बदलें")}</button>}</div>
            {ownDone && d.sellerSaved && !ownOpen ? <p className="text-sm">{own.legal}<span className="block text-[13px] text-muted">{[own.addr1, own.addr2, own.place, own.pin].filter(Boolean).join(", ")} · {doc.gstin}</span></p>
              : <div className="grid grid-cols-2 gap-2"><Box wide off={!d.canSeller} label={T("Name as on the GST certificate", "GST certificate वाला नाम")} value={own.legal} set={(legal) => setOwn({ ...own, legal })} bad={keys.has("seller.legal")} />{address(own, (v) => setOwn({ ...own, ...v }), "seller", !d.canSeller)}</div>}
          </section>
          <section className={card}>
            <h2 className="text-sm font-bold">{T("To: the customer", "पाने वाले: ग्राहक")}{doc.to.gstin && <span className="font-mono text-[12px] font-normal text-muted"> · {doc.to.gstin}</span>}</h2>
            <div className="grid grid-cols-2 gap-2"><Box wide off={!d.mine} label={T("Name (in English)", "नाम (अंग्रेज़ी में)")} value={gov.to.name} set={(name) => place(gov.to, "to")({ name })} bad={keys.has("to.name")} />{address(gov.to, place(gov.to, "to"), "to", !d.mine)}{state(gov.to, "to", !!doc.to.gstin)}</div>
            {kind === "ewb" && <label className="flex min-h-10 items-center gap-2 text-[13px]"><input type="checkbox" className="h-4 w-4 accent-brand" disabled={!d.mine} checked={!!gov.ship} onChange={(e) => setGov({ ...gov, ship: e.target.checked ? { name: gov.to.name, addr1: "", addr2: "", place: "", pin: "", state: gov.to.state } : null })} />{T("The goods go to another address", "माल किसी और पते पर जाएगा")}</label>}
            {kind === "ewb" && gov.ship && <div className="grid grid-cols-2 gap-2 border-t border-border pt-2">{address(gov.ship, place(gov.ship, "ship"), "ship", !d.mine)}{state(gov.ship, "ship", false)}</div>}
          </section>
          <section className={card}>
            <h2 className="text-sm font-bold">{T("Goods: HSN code and unit", "माल: HSN code और इकाई")}</h2>
            {doc.lines.map((l, i) => { const g = gov.items[i] ?? { hsn: "", unit: "" }, set = (v: Partial<typeof g>) => setGov({ ...gov, items: doc.lines.map((_, n) => (n === i ? { ...g, ...v } : gov.items[n] ?? { hsn: "", unit: "" })) }); return (
              <div key={i} className="grid grid-cols-2 gap-2 border-t border-border pt-2 first-of-type:border-0 first-of-type:pt-0">
                <p className="col-span-2 truncate text-[13px]">{l.name} <span className="text-muted">× {l.qty} · {money(l.taxable)}</span></p>
                <Box num off={!d.mine} label="HSN" max={8} value={g.hsn} set={(hsn) => set({ hsn })} bad={keys.has(`items.${i}.hsn`)} />
                <label className={lab}>{T("Unit", "इकाई")}<select disabled={!d.mine || service(g.hsn)} value={service(g.hsn) ? "" : g.unit} onChange={(e) => set({ unit: e.target.value })} className={`${inp} ${keys.has(`items.${i}.unit`) ? "border-amber-500" : "border-border"}`}><option value="">{service(g.hsn) ? T("Service", "Service") : T("Choose", "चुनें")}</option>{UNITS.map(([k, en, h]) => <option key={k} value={k}>{T(en, h)} ({k})</option>)}</select></label>
              </div>); })}
          </section>
          {kind === "irn" && doc.kind === "bill" && <label className="flex min-h-11 items-center gap-2 rounded-2xl border border-border bg-surface px-3 text-sm"><input type="checkbox" className="h-4 w-4 accent-brand" checked={join} onChange={(e) => setJoin(e.target.checked)} />{T("Make the e-way bill in the same step", "साथ में e-way bill भी बना दें")}</label>}
          {needMove && <section className={card}>
            <h2 className="text-sm font-bold">{T("Transport", "माल कैसे जाएगा")}</h2>
            <div className="flex flex-wrap gap-2">{([["1", T("By road", "सड़क से")], ["2", T("By rail", "रेल से")], ["3", T("By air", "हवाई जहाज़ से")]] as const).map(([k, w]) => <button key={k} type="button" disabled={!d.mine} aria-pressed={gov.move.mode === k} onClick={() => move({ mode: k })} className={chipOf(gov.move.mode === k)}>{w}</button>)}</div>
            <div className="grid grid-cols-2 gap-2">
              <Box num off={!d.mine} label={T("Distance, km", "दूरी, km")} max={4} value={gov.move.km} set={(km) => move({ km })} bad={keys.has("move.km")} />
              {gov.move.mode === "1" ? <Box off={!d.mine} label={T("Vehicle number", "गाड़ी का नंबर")} max={15} value={gov.move.vehicle} set={(v) => move({ vehicle: v.toUpperCase().replace(/[^0-9A-Z]/g, "") })} bad={keys.has("move.vehicle")} tip={<FieldTip lang={tl} en="Not known yet? Write the transporter's GSTIN or ID instead; the vehicle is then added on the e-way site." hi="अभी पता नहीं? तो transporter का GSTIN या ID लिखें; गाड़ी का नंबर बाद में e-way site पर जोड़ा जाता है।" />} />
                : <Box off={!d.mine} label={gov.move.mode === "2" ? T("Railway receipt no.", "Railway receipt नंबर") : T("Airway bill no.", "Airway bill नंबर")} max={15} value={gov.move.docNo} set={(docNo) => move({ docNo })} bad={keys.has("move.docNo")} />}
              <Box off={!d.mine} label={T("Transporter's name (if any)", "Transporter का नाम (हो तो)")} value={gov.move.transName} set={(transName) => move({ transName })} />
              <Box off={!d.mine} label={T("Transporter's GSTIN or ID", "Transporter का GSTIN या ID")} max={15} value={gov.move.transId} set={(v) => move({ transId: v.toUpperCase().replace(/[^0-9A-Z]/g, "") })} bad={keys.has("move.transId")} />
              {gov.move.mode === "1" && <Box off={!d.mine} label={T("LR / docket no. (if any)", "LR / बिल्टी नंबर (हो तो)")} max={15} value={gov.move.docNo} set={(docNo) => move({ docNo })} />}
              <Box off={!d.mine} type="date" label={gov.move.mode === "1" ? T("LR date", "बिल्टी की तारीख़") : T("Its date", "उसकी तारीख़")} value={gov.move.docDay} set={(docDay) => move({ docDay })} bad={keys.has("move.docDay")} />
            </div>
            {gov.move.mode === "1" && <label className="flex min-h-10 items-center gap-2 text-[13px]"><input type="checkbox" className="h-4 w-4 accent-brand" disabled={!d.mine} checked={gov.move.big} onChange={(e) => move({ big: e.target.checked })} />{T("Over-size load on a special vehicle", "बहुत बड़ा माल, ख़ास गाड़ी पर")}</label>}
            {kind === "irn" && join && !canJoinMove(doc, gov) && <p className="text-[13px] text-amber-800">{gov.ship ? T("The goods go to another address: make the e-way bill on its own.", "माल किसी और पते पर जा रहा है: e-way bill अलग से बनाएँ।") : T("Fill in the transport, or the file is made without the e-way bill.", "Transport की जानकारी भरें, नहीं तो file बिना e-way bill के बनेगी।")}</p>}
          </section>}
          {!challan && !d.cancelled && <GstDirect bill={bill ?? ""} kind={kind} gov={gov} own={own} join={join} mine={d.mine} canCancel={!!d.canCancel} as={ws.as || ""} q={ws.q} hi={hi} onNumbers={() => void load()} />}
          {d.mine && <section className={card}>
            <button type="button" disabled={!!busy} onClick={() => void save("file")} className={mainBtn}>{busy === "file" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} {T("Save and download the file", "Save करें और file लें")}</button>
            <ol className="list-decimal space-y-1 pl-5 text-[13px]">
              <li>{T(`Sign in yourself on ${site}. The app never asks for that password.`, `${site} पर आप ख़ुद login करें। App उसका password कभी नहीं माँगता।`)}</li>
              <li>{kind === "ewb" ? T("Open e-Waybill → Generate Bulk, choose this file, and tap Upload & Generate.", "e-Waybill → Generate Bulk खोलें, यही file चुनें और Upload & Generate दबाएँ।") : T("Open its bulk upload and choose this file.", "उसका bulk upload खोलें और यही file चुनें।")}</li>
              <li>{T("The site shows a number. Write it below.", "Site एक नंबर दिखाएगी। उसे नीचे लिखें।")}</li>
            </ol>
          </section>}
        </>}
        <section className={card}>
          <h2 className="text-sm font-bold">{T("Number received", "जो नंबर मिला")}</h2>
          <div className="grid grid-cols-2 gap-2">
            {(kind === "ewb" || join) && <><Box num off={!d.mine} label={T("E-way bill number", "E-way bill नंबर")} max={12} value={gov.num.ewb} set={(ewb) => num({ ewb })} /><Box off={!d.mine} type="date" label={T("Valid till", "कब तक चलेगा")} value={gov.num.ewbTill} set={(ewbTill) => num({ ewbTill })} /></>}
            {kind === "irn" && <><Box wide off={!d.mine} label="IRN" max={64} value={gov.num.irn} set={(v) => num({ irn: v.toLowerCase().replace(/[^0-9a-f]/g, "") })} />
              <Box num off={!d.mine} label="Ack no." max={20} value={gov.num.ack} set={(ack) => num({ ack })} /><Box off={!d.mine} type="date" label={T("Ack date", "Ack की तारीख़")} value={gov.num.ackAt} set={(ackAt) => num({ ackAt })} />
              <label className={`${lab} col-span-2`}>{T("QR text (Signed QR code) from the site's file", "Site की file से QR का text (Signed QR code)")}<FieldTip lang={tl} en="An e-invoice has to carry its QR code. Paste the long text here and the bill prints the code." hi="E-invoice पर उसका QR code होना चाहिए। लंबा text यहाँ paste करें, बिल पर code छप जाएगा।" /><textarea disabled={!d.mine} rows={3} value={gov.num.qr} onChange={(e) => num({ qr: e.target.value.trim() })} className={`${inp} border-border font-mono text-[12px]`} /></label></>}
          </div>
          {d.mine && <button type="button" disabled={!!busy} onClick={() => void save("num")} className={mainBtn}>{busy === "num" && <LoaderCircle className="h-4 w-4 animate-spin" />}{T("Save the number", "नंबर save करें")}</button>}
        </section>
      </>}
      {note && <p role="status" className={`text-sm font-semibold ${note.ok ? "text-good" : "text-danger"}`}>{note.t}</p>}
    </div>
  );
}

export default function GovFilePage() { return <Suspense><GovFile /></Suspense>; }
