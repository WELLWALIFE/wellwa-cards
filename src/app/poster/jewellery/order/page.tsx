"use client";
// New order (?kind=repair for a repair). Built for the counter: the customer, what is to be made (type, purity, approx. weight, size,
// design) or what came in for repair (its weight now — proof for both sides — and the work), the date, the estimate / charge, the
// advance, and — for an order — "lock today's rate" and the customer's own gold given for it (written on the receipt; the
// delivery bill offers it as old gold). Saves, and can send the receipt on WhatsApp.
import { noLoad } from "@/lib/say";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, LoaderCircle, Plus, Send, Trash2 } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { ErrNote } from "@/components/poster/err-note";
import { useWorkspace } from "@/components/orders/orders-common";
import { grams, inr, mgOf, paiseOf, sellRate, type JwSetup, type Metal, type Payment, type RateBook } from "@/lib/jewellery";
import { OWN_GOLD_MAX, cleanOwnGold, noteWithOwnGold, ownFineMg, type OwnGold } from "@/lib/jewellery-own-gold";
import type { Karigar, OrderRow } from "@/lib/jewellery-orders";
import { JwTip } from "@/components/jewellery/jw-tip";
import { CustomerLookup } from "@/components/jewellery/customer-lookup";
import { lookupPhone } from "@/lib/jewellery-customer";
import { PageHelp } from "@/components/jewellery/page-help";

type Home = { setup: JwSetup; rate: RateBook | null; today: string; error?: string };
type ItemDraft = { itemType: string; desc: string; purity: string; weight: string; size: string; work: string; pieces: string };
type OwnDraft = { metal: Metal; gross: string; less: string; touch: string };
const ownOf = (o: OwnDraft): OwnGold | null => cleanOwnGold({ metal: o.metal, grossMg: mgOf(o.gross), lessMg: mgOf(o.less), touchBp: Math.round((Number(o.touch) || 0) * 100) });

function OrderForm() {
  const router = useRouter();
  const sp = useSearchParams();
  const kind = sp.get("kind") === "repair" ? "repair" : "order";
  const repair = kind === "repair";
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const ws = useWorkspace();
  const [h, setH] = useState<Home | null>(null);
  const [karigars, setKarigars] = useState<Karigar[]>([]);
  const [err, setErr] = useState("");
  const [cust, setCust] = useState({ name: "", phone: "" });
  const [items, setItems] = useState<ItemDraft[]>([]);
  const [est, setEst] = useState("");
  const [due, setDue] = useState("");
  const [karigar, setKarigar] = useState("");
  const [pay, setPay] = useState({ mode: "cash" as Payment["mode"], amount: "", ref: "" });
  const [lock, setLock] = useState(false);
  const [notes, setNotes] = useState("");
  const [own, setOwn] = useState<OwnDraft[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const q = ws.q ? `?${ws.q}` : "";
    const [r, o] = await Promise.all([api<Home>(`/api/jewellery${q}`), api<{ karigars: Karigar[] }>(`/api/jewellery/orders${q ? `${q}&` : "?"}view=none&limit=1`)]);
    if (!r.ok) { setErr(r.data?.error || noLoad()); return; }
    setH(r.data);
    if (o.ok) setKarigars((o.data.karigars ?? []).filter((k) => k.active));
  }, [ws.q]);
  useEffect(() => { (async () => { if (!(await isLoggedIn())) { router.replace(`/login?next=${encodeURIComponent(location.pathname + location.search)}`); return; } void load(); })(); }, [router, load]);

  const setup = h?.setup;
  const purities = useMemo(() => (setup?.purities ?? []).filter((p) => p.on), [setup]);
  const blank = useCallback((): ItemDraft => ({ itemType: setup?.items[0]?.key ?? "", desc: "", purity: (purities.find((p) => p.key === "g22") ?? purities[0])?.key ?? "", weight: "", size: "", work: "", pieces: "1" }), [setup, purities]);
  useEffect(() => { if (setup && !items.length) setItems([blank()]); }, [setup, items.length, blank]);

  if (err && !h) return <ErrNote err={err} />;
  if (!h || !setup) return <div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
  const q = ws.q ? `?${ws.q}` : "";
  const inp = "w-full rounded-lg border border-border bg-surface px-2 py-2 text-sm outline-none focus:border-brand";
  const lab = "mb-0.5 block text-[11px] font-semibold text-muted";
  const setI = (i: number, p: Partial<ItemDraft>) => setItems((ls) => ls.map((l, k) => (k === i ? { ...l, ...p } : l)));
  const todayRate = h.rate && h.rate.day === h.today ? h.rate : null;
  const lockPurity = items.find((i) => i.purity)?.purity ?? "";
  const lockRate = todayRate && lockPurity ? sellRate(todayRate, setup, lockPurity) : 0;
  const typeName = (k: string) => { const it = setup.items.find((x) => x.key === k); return it ? (hi ? it.hi : it.en) : ""; };

  async function save(send: boolean) {
    setBusy(true); setErr("");
    const r = await api<{ order?: OrderRow; error?: string; sent?: { sent: boolean } | null }>("/api/jewellery/orders", {
      method: "POST",
      json: {
        as: ws.as || undefined, kind, send, customer_name: cust.name, customer_phone: cust.phone,
        items: items.map((i) => ({ itemType: i.itemType, desc: i.desc || typeName(i.itemType), purity: i.purity, weightMg: mgOf(i.weight), size: i.size, work: i.work, pieces: Number(i.pieces) || 1 })),
        est_paise: paiseOf(est), due_date: due || undefined, karigar_id: karigar || undefined,
        // The customer's own gold is written at the start of the note: it prints on the receipt.
        notes: repair ? notes : noteWithOwnGold(own.map(ownOf).filter((x): x is OwnGold => !!x), notes),
        payments: paiseOf(pay.amount) > 0 ? [{ mode: pay.mode, paise: paiseOf(pay.amount), ref: pay.ref, at: new Date().toISOString() }] : [],
        lock_rate: !repair && lock,
      },
    });
    setBusy(false);
    if (!r.ok || !r.data.order) { setErr(r.data.error || T("Could not save.", "Save नहीं हुआ।")); return; }
    router.replace(`/poster/jewellery/order/${r.data.order.id}${q ? `${q}&` : "?"}new=1`);
  }

  return (
    <div className="space-y-4 pb-4">
      <Link href={`/poster/jewellery/orders${q}`} className="inline-flex items-center gap-1 text-sm font-semibold text-muted"><ArrowLeft className="h-4 w-4" /> {T("Orders & repairs", "ऑर्डर और रिपेयर")}</Link>
      <h1 className="text-lg font-bold">{repair ? T("New repair", "नया रिपेयर") : T("New order", "नया ऑर्डर")}</h1>
      <PageHelp k="orderNew" />

      <section className="grid grid-cols-2 gap-2 rounded-2xl border border-border bg-surface p-3 shadow-card">
        <label><span className={lab}>{T("Customer name", "ग्राहक का नाम")}<JwTip k="Customer name" /></span><input className={inp} value={cust.name} onChange={(e) => setCust({ ...cust, name: e.target.value })} /></label>
        <label><span className={lab}>{T("Mobile (WhatsApp)", "मोबाइल (WhatsApp)")}<JwTip k="Mobile (WhatsApp)" /></span><input className={inp} inputMode="tel" value={cust.phone} onChange={(e) => setCust({ ...cust, phone: e.target.value })} placeholder="98765 43210" /></label>
        {/* A mobile the shop knows: the name fills when the box is empty; old udhaar and open orders show. */}
        <div className="col-span-2 empty:hidden"><CustomerLookup phone={cust.phone} q={ws.q} hi={hi} onFound={(c) => setCust((x) => (lookupPhone(x.phone) !== c.phone ? x : { ...x, name: x.name || c.name }))} /></div>
      </section>

      {items.map((it, i) => (
        <section key={i} className="space-y-2 rounded-2xl border border-border bg-surface p-3 shadow-card">
          <div className="flex items-center justify-between"><h2 className="text-sm font-bold">{repair ? T("Piece", "आइटम") : T("Item", "आइटम")} {i + 1}</h2>{items.length > 1 && <button type="button" onClick={() => setItems(items.filter((_, k) => k !== i))} className="text-danger" aria-label="Remove"><Trash2 className="h-4 w-4" /></button>}</div>
          <div className="flex flex-wrap gap-1.5">
            {setup.items.map((x) => <button key={x.key} type="button" onClick={() => setI(i, { itemType: x.key })} className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${it.itemType === x.key ? "border-brand bg-brand/10 text-brand-ink" : "border-border"}`}>{hi ? x.hi : x.en}</button>)}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <label><span className={lab}>{T("Purity", "Purity")}<JwTip k="Purity" /></span><select className={inp} value={it.purity} onChange={(e) => setI(i, { purity: e.target.value })}><option value="">—</option>{purities.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}</select></label>
            <label><span className={lab}>{repair ? T("Weight now (g)", "अभी का वज़न (g)") : T("Approx. weight (g)", "लगभग वज़न (g)")}</span><input className={inp} inputMode="decimal" value={it.weight} onChange={(e) => setI(i, { weight: e.target.value })} placeholder="0.000" /></label>
            <label><span className={lab}>{T("Size", "साइज़")}<JwTip k="Size" /></span><input className={inp} value={it.size} onChange={(e) => setI(i, { size: e.target.value })} placeholder={T("e.g. 14, 2.6", "जैसे 14, 2.6")} /></label>
            <label><span className={lab}>{T("Pieces", "नग")}<JwTip k="Pieces" /></span><input className={inp} inputMode="numeric" value={it.pieces} onChange={(e) => setI(i, { pieces: e.target.value.replace(/\D/g, "") })} /></label>
          </div>
          <label className="block"><span className={lab}>{T("Name on the receipt", "रसीद पर नाम")}<JwTip k="Name on the receipt" /></span><input className={inp} value={it.desc} onChange={(e) => setI(i, { desc: e.target.value })} placeholder={typeName(it.itemType) || T("e.g. Ladies ring", "जैसे लेडीज़ अंगूठी")} /></label>
          <label className="block"><span className={lab}>{repair ? T("Work to be done", "क्या काम करना है") : T("Design / details", "डिज़ाइन / जानकारी")}</span><input className={inp} value={it.work} onChange={(e) => setI(i, { work: e.target.value })} placeholder={repair ? T("e.g. solder the broken link, polish", "जैसे टूटी कड़ी जोड़ना, पॉलिश") : T("e.g. same as photo, ruby stone", "जैसे फ़ोटो जैसा, रूबी स्टोन")} /></label>
        </section>
      ))}
      <button type="button" onClick={() => setItems([...items, blank()])} className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-border py-3 text-sm font-semibold"><Plus className="h-4 w-4" /> {T("Add item", "आइटम जोड़ें")}</button>

      <section className="space-y-2 rounded-2xl border border-border bg-surface p-3 shadow-card">
        <div className="grid grid-cols-2 gap-2">
          <label><span className={lab}>{repair ? T("Repair charge ₹", "रिपेयर चार्ज ₹") : T("Estimate ₹ (optional)", "अनुमान ₹ (ज़रूरी नहीं)")}</span><input className={inp} inputMode="decimal" value={est} onChange={(e) => setEst(e.target.value)} /></label>
          <label><span className={lab}>{repair ? T("Ready by", "कब तक तैयार") : T("Delivery by", "डिलीवरी की तारीख़")}</span><input type="date" className={inp} value={due} onChange={(e) => setDue(e.target.value)} /></label>
        </div>
        {karigars.length > 0 && (
          <label className="block"><span className={lab}>{T("Give to karigar (optional)", "कारीगर को दें (ज़रूरी नहीं)")}<JwTip k="Give to karigar (optional)" /></span><select className={inp} value={karigar} onChange={(e) => setKarigar(e.target.value)}><option value="">{T("Not yet", "अभी नहीं")}</option>{karigars.map((k) => <option key={k.id} value={k.id}>{k.name}{k.skill ? ` · ${k.skill}` : ""}</option>)}</select></label>
        )}
        <p className="pt-1 text-[11px] font-semibold text-muted">{T("Advance received", "एडवांस मिला")}</p>
        <div className="grid grid-cols-[auto_1fr_1fr] gap-2">
          <select className={inp} value={pay.mode} onChange={(e) => setPay({ ...pay, mode: e.target.value as Payment["mode"] })}>{(["cash", "upi", "card", "bank", "cheque"] as const).map((m) => <option key={m} value={m}>{m.toUpperCase()}</option>)}</select>
          <input className={inp} inputMode="decimal" placeholder="₹" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} />
          <input className={inp} placeholder="Ref / UTR" value={pay.ref} onChange={(e) => setPay({ ...pay, ref: e.target.value })} />
        </div>
        {!repair && (
          <label className="flex items-start gap-2 rounded-xl bg-amber-50 p-2 text-xs text-amber-900">
            <input type="checkbox" checked={lock} disabled={!lockRate} onChange={(e) => setLock(e.target.checked)} className="mt-0.5 h-4 w-4" />
            <span>{lockRate ? T(`Lock today's rate for this order: ${setup.purities.find((p) => p.key === lockPurity)?.label} @ ${inr(lockRate * 10)} / 10 g. The bill at delivery uses this rate.`, `इस ऑर्डर के लिए आज का रेट lock करें: ${setup.purities.find((p) => p.key === lockPurity)?.label} @ ${inr(lockRate * 10)} / 10 g। डिलीवरी के बिल में यही रेट लगेगा।`) : T("Set today's rate to lock it for this order.", "रेट lock करने के लिए पहले आज का रेट डालें।")}</span>
          </label>
        )}
        <label className="block"><span className={lab}>{T("Note", "नोट")}<JwTip k="Note" /></span><input className={inp} value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
      </section>

      {!repair && (
        <section className="space-y-2 rounded-2xl border border-border bg-surface p-3 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-bold">{T("Customer's own gold given for this order", "इस ऑर्डर के लिए ग्राहक का अपना सोना")}</p>
            {own.length < OWN_GOLD_MAX && <button type="button" onClick={() => setOwn([...own, { metal: "gold", gross: "", less: "", touch: "91.6" }])} className="inline-flex items-center gap-1 text-xs font-semibold text-brand-ink"><Plus className="h-3.5 w-3.5" /> {T("Add", "जोड़ें")}</button>}
          </div>
          {own.length === 0 && <p className="text-[11px] text-muted">{T("Did the customer give old gold to make this piece? Add its weight and touch: it is written on the receipt, and the delivery bill offers it as old gold.", "क्या ग्राहक ने यह पीस बनवाने के लिए पुराना सोना दिया? उसका वज़न और टच लिखें: यह रसीद पर लिखा जाएगा, और डिलीवरी के बिल में पुराने सोने की तरह जोड़ा जा सकेगा।")}</p>}
          {own.map((x, i) => {
            const piece = ownOf(x);
            const setX = (p: Partial<OwnDraft>) => setOwn(own.map((y, k) => (k === i ? { ...y, ...p } : y)));
            return (
              <div key={i} className="space-y-1.5 rounded-xl bg-surface2/50 p-2">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <label><span className={lab}>{T("Metal", "धातु")}</span><select className={inp} value={x.metal} onChange={(e) => { const m = e.target.value as Metal; setX({ metal: m, touch: m === "silver" ? "80" : "91.6" }); }}><option value="gold">{T("Gold", "सोना")}</option><option value="silver">{T("Silver", "चाँदी")}</option><option value="platinum">{T("Platinum", "प्लैटिनम")}</option></select></label>
                  <label><span className={lab}>{T("Gross (g)", "कुल (g)")}</span><input className={inp} inputMode="decimal" value={x.gross} onChange={(e) => setX({ gross: e.target.value })} placeholder="0.000" /></label>
                  <label><span className={lab}>{T("Less: stones, dirt (g)", "कम: नग, मैल (g)")}</span><input className={inp} inputMode="decimal" value={x.less} onChange={(e) => setX({ less: e.target.value })} placeholder="0.000" /></label>
                  <label><span className={lab}>{T("Touch %", "टच %")}</span><input className={inp} inputMode="decimal" value={x.touch} onChange={(e) => setX({ touch: e.target.value })} /></label>
                </div>
                <div className="flex items-center justify-between text-xs tabular-nums"><span>{piece ? <>{grams(ownFineMg(piece))} {T("fine", "शुद्ध")}</> : T("Type the weight.", "वज़न लिखें।")}</span><button type="button" onClick={() => setOwn(own.filter((_, k) => k !== i))} className="text-danger" aria-label="Remove"><Trash2 className="h-4 w-4" /></button></div>
              </div>
            );
          })}
        </section>
      )}

      {err && <p className="text-sm font-semibold text-danger">{err}</p>}
      <div className="app-bar-lift sticky bottom-20 z-[31] -mx-4 flex gap-2 border-t border-border bg-surface/95 px-4 py-3 backdrop-blur lg:bottom-0">
        <button type="button" disabled={busy} onClick={() => void save(false)} className="flex-1 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold disabled:opacity-50">{busy ? <LoaderCircle className="mx-auto h-4 w-4 animate-spin" /> : T("Save", "Save")}</button>
        <button type="button" disabled={busy || !cust.phone.trim()} onClick={() => void save(true)} className="flex flex-1 items-center justify-center gap-1.5 rounded-xl grad-brand px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"><Send className="h-4 w-4" /> {T("Save & WhatsApp", "Save और WhatsApp")}</button>
      </div>
    </div>
  );
}

export default function NewOrderPage() {
  return <Suspense fallback={<div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>}><OrderForm /></Suspense>;
}
