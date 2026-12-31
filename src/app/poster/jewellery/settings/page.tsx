"use client";
// Jewellery settings: the shop on the bill (name, address, GSTIN, BIS, bank, terms), GST and numbering, the purities it sells, the
// item types with their making and wastage, the counter's discount limit and PAN limit, and each staff login's rights.
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { noLoad } from "@/lib/say";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, LoaderCircle, Plus, Trash2 } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { useWorkspace } from "@/components/orders/orders-common";
import { fillJwSetup, JW_RIGHTS, METALS, paiseOf, type JwRight, type JwSetup, type MakingKind, type Metal } from "@/lib/jewellery";
import type { JwAccess } from "@/lib/jewellery-types";
import { JwTip } from "@/components/jewellery/jw-tip";
import { PageHelp } from "@/components/jewellery/page-help";

type Ans = { setup: JwSetup; access: JwAccess; staff: { id: string; name: string; phone: string; role: string }[]; account?: { phone: string; address: string; gstin: string; upi: string } | null; error?: string };

export default function JewellerySettings() {
  const router = useRouter();
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const ws = useWorkspace();
  const [d, setD] = useState<Ans | null>(null);
  const [s, setS] = useState<JwSetup | null>(null);
  const [busy, setBusy] = useState(false);
  const [filled, setFilled] = useState<string[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const load = useCallback(async () => {
    const r = await api<Ans>(`/api/jewellery/setup${ws.q ? `?${ws.q}` : ""}`, { fresh: true });
    if (!r.ok) { setMsg({ ok: false, t: r.data?.error || noLoad() }); return; }
    const f = fillJwSetup(r.data.setup, r.data.account);
    setD(r.data); setS(f.setup); setFilled(f.filled);
  }, [ws.q]);
  useEffect(() => { (async () => { if (!(await isLoggedIn())) { router.replace(`/login?next=${encodeURIComponent(location.pathname)}`); return; } void load(); })(); }, [router, load]);

  async function save() {
    if (!s) return;
    setBusy(true); setMsg(null);
    const r = await api<{ ok?: boolean; error?: string; setup?: JwSetup }>("/api/jewellery/setup", { method: "PUT", json: { as: ws.as || undefined, setup: s } });
    setBusy(false);
    if (!r.ok) { setMsg({ ok: false, t: r.data.error || T("Could not save.", "Save नहीं हुआ।") }); return; }
    if (r.data.setup) setS(r.data.setup);
    setFilled([]);
    setMsg({ ok: true, t: T("✅ Saved.", "✅ Save हो गया।") });
  }

  if (!d || !s) return <div className="grid place-items-center py-24">{msg ? <p className="text-danger">{msg.t}</p> : <LoaderCircle className="h-6 w-6 animate-spin text-muted" />}</div>;
  const q = ws.q ? `?${ws.q}` : "";
  const inp = "w-full rounded-lg border border-border bg-surface px-2 py-2 text-sm";
  const lab = "mb-0.5 block text-[11px] font-semibold text-muted";
  const box = "space-y-2 rounded-2xl border border-border bg-surface p-3 shadow-card";
  const set = (p: Partial<JwSetup>) => setS({ ...s, ...p });

  return (
    <div className="space-y-4">
      <Link href={`/poster/jewellery${q}`} className="inline-flex items-center gap-1 text-sm font-semibold text-muted"><ArrowLeft className="h-4 w-4" /> {T("Jewellery", "ज्वेलरी")}</Link>
      <h1 className="text-lg font-bold">{T("Jewellery settings", "ज्वेलरी settings")}</h1>
      <PageHelp k="settings" />

      <section className={box}>
        <h2 className="text-sm font-bold">{T("Your shop on the bill", "बिल पर आपकी दुकान")}</h2>
        {filled.length > 0 && <p className="rounded-xl border border-brand/30 bg-brand-soft px-3 py-2 text-[13px] text-brand-ink">{T(`Filled from your account: ${filled.map((k) => ({ phone: "phone", address: "address", gstin: "GSTIN", bank: "UPI" })[k]).join(", ")}. Check it and press Save.`, `आपके account से भरा: ${filled.map((k) => ({ phone: "फ़ोन", address: "पता", gstin: "GSTIN", bank: "UPI" })[k]).join(", ")}। देखकर Save दबाएँ।`)}</p>}
        <div className="grid grid-cols-2 gap-2">
          <label className="col-span-2"><span className={lab}>{T("Shop name (empty = your business name)", "दुकान का नाम (खाली = आपका business नाम)")}<JwTip k="Shop name (empty = your business name)" /></span><input className={inp} value={s.shopName} onChange={(e) => set({ shopName: e.target.value })} /></label>
          <label className="col-span-2"><span className={lab}>{T("Address", "पता")}<JwTip k="Address" /></span><textarea className={inp} rows={2} value={s.address} onChange={(e) => set({ address: e.target.value })} /></label>
          <label><span className={lab}>{T("Phone", "फ़ोन")}<JwTip k="Phone" /></span><input className={inp} value={s.phone} onChange={(e) => set({ phone: e.target.value })} /></label>
          <label><span className={lab}>GSTIN<JwTip k="GSTIN" /></span><input className={inp} maxLength={15} value={s.gstin} onChange={(e) => set({ gstin: e.target.value.toUpperCase(), stateCode: /^\d{2}/.test(e.target.value) ? e.target.value.slice(0, 2) : s.stateCode })} /></label>
          <label><span className={lab}>{T("GST state code", "GST state code")}<JwTip k="GST state code" /></span><input className={inp} maxLength={2} inputMode="numeric" value={s.stateCode} onChange={(e) => set({ stateCode: e.target.value.replace(/\D/g, "") })} placeholder="06" /></label>
          <label><span className={lab}>{T("BIS / hallmark licence", "BIS / hallmark licence")}<JwTip k="BIS / hallmark licence" /></span><input className={inp} value={s.bis} onChange={(e) => set({ bis: e.target.value })} /></label>
          <label className="col-span-2"><span className={lab}>{T("Bank / UPI (printed on the bill)", "Bank / UPI (बिल पर छपेगा)")}<JwTip k="Bank / UPI (printed on the bill)" /></span><textarea className={inp} rows={2} value={s.bank} onChange={(e) => set({ bank: e.target.value })} /></label>
          <label className="col-span-2"><span className={lab}>{T("Terms (printed on the bill)", "शर्तें (बिल पर छपेंगी)")}<JwTip k="Terms (printed on the bill)" /></span><textarea className={inp} rows={2} value={s.terms} onChange={(e) => set({ terms: e.target.value })} /></label>
        </div>
      </section>

      <section className={box}>
        <h2 className="text-sm font-bold">{T("GST, numbers and limits", "GST, नंबर और limit")}</h2>
        <div className="grid grid-cols-2 gap-2">
          <label><span className={lab}>{T("GST on metal and stones %", "धातु और नग पर GST %")}<JwTip k="GST on metal and stones %" /></span><input className={inp} inputMode="decimal" value={s.gstBp / 100} onChange={(e) => set({ gstBp: Math.round(Number(e.target.value) * 100) || 0 })} /></label>
          <label><span className={lab}>{T("GST on making %", "मेकिंग पर GST %")}<JwTip k="GST on making %" /></span><input className={inp} inputMode="decimal" value={s.gstMakingBp / 100} onChange={(e) => set({ gstMakingBp: Math.round(Number(e.target.value) * 100) || 0 })} /></label>
          <label><span className={lab}>{T("Bill number prefix", "बिल नंबर prefix")}<JwTip k="Bill number prefix" /></span><input className={inp} value={s.billPrefix} onChange={(e) => set({ billPrefix: e.target.value })} /></label>
          <label><span className={lab}>{T("Estimate prefix", "Estimate prefix")}<JwTip k="Estimate prefix" /></span><input className={inp} value={s.estimatePrefix} onChange={(e) => set({ estimatePrefix: e.target.value })} /></label>
          <label><span className={lab}>{T("Round the bill to", "बिल round करें")}<JwTip k="Round the bill to" /></span><select className={inp} value={s.roundTo} onChange={(e) => set({ roundTo: e.target.value === "10" ? 10 : 1 })}><option value={1}>₹1</option><option value={10}>₹10</option></select></label>
          <label><span className={lab}>{T("Old gold: % below 24K rate", "पुराना सोना: 24K रेट से % कम")}<JwTip k="Old gold: % below 24K rate" /></span><input className={inp} inputMode="decimal" value={s.oldGoldDeductBp / 100} onChange={(e) => set({ oldGoldDeductBp: Math.round(Number(e.target.value) * 100) || 0 })} /></label>
          <label><span className={lab}>{T("Counter may give discount up to % of making", "Counter मेकिंग का कितना % छूट दे सकता")}<JwTip k="Counter may give discount up to % of making" /></span><input className={inp} inputMode="decimal" value={s.counterDiscountBp / 100} onChange={(e) => set({ counterDiscountBp: Math.round(Number(e.target.value) * 100) || 0 })} /></label>
          <label><span className={lab}>{T("Ask PAN on bills from ₹", "इतने ₹ से ऊपर PAN माँगें")}<JwTip k="Ask PAN on bills from ₹" /></span><input className={inp} inputMode="decimal" value={s.panAbovePaise / 100} onChange={(e) => set({ panAbovePaise: paiseOf(e.target.value) })} /></label>
        </div>
        <p className="text-[11px] text-muted">{T("Confirm the GST on making with your CA. A finished-jewellery sale is usually one supply at 3%.", "मेकिंग पर GST अपने CA से confirm करें। तैयार ज्वेलरी की बिक्री आमतौर पर पूरी 3% पर होती है।")}</p>
      </section>

      <label className={`${box} flex cursor-pointer items-start gap-3`}>
        <input type="checkbox" checked={s.showCatalogue} onChange={(e) => set({ showCatalogue: e.target.checked })} className="mt-0.5 h-4 w-4" />
        <span><span className="block text-sm font-bold">{T("Show my stock on my website", "मेरा स्टॉक मेरी वेबसाइट पर दिखाएँ")}</span>
          <span className="block text-xs text-muted">{T("Every piece in stock, with its photo, weight, purity, HUID and a “from ₹” price (the metal at today's rate; making, stones and GST extra). Sold pieces go off by themselves.", "स्टॉक का हर पीस — फ़ोटो, वज़न, purity, HUID और “₹… से शुरू” दाम (आज के रेट से धातु; मेकिंग, नग और GST अलग)। बिकते ही अपने-आप हट जाता है।")}</span></span>
      </label>

      <label className={`${box} flex cursor-pointer items-start gap-3`}>
        <input type="checkbox" checked={s.showRate} onChange={(e) => set({ showRate: e.target.checked })} className="mt-0.5 h-4 w-4" />
        <span><span className="block text-sm font-bold">{T("Show today's rate on my website and V-Card", "आज का रेट मेरी वेबसाइट और V-Card पर दिखाएँ")}</span>
          <span className="block text-xs text-muted">{T("The purities switched on below, gold per 10 g and silver per 1 kg. A rate older than 3 days is not shown.", "नीचे चालू purity — सोना 10 g, चाँदी 1 kg के हिसाब से। 3 दिन से पुराना रेट नहीं दिखता।")}</span></span>
      </label>

      <section className={box}>
        <div className="flex items-center justify-between"><h2 className="text-sm font-bold">{T("Purities you sell", "आप कौन-सी purity बेचते हैं")}</h2>
          <button type="button" onClick={() => set({ purities: [...s.purities, { key: `c${Date.now().toString(36)}`, metal: "gold", label: "22K KDM", fine: 916, on: true }] })} className="inline-flex items-center gap-1 text-xs font-semibold text-brand-ink"><Plus className="h-3.5 w-3.5" /> {T("Add", "जोड़ें")}</button></div>
        {s.purities.map((p, i) => (
          <div key={p.key} className="grid grid-cols-[auto_1fr_5rem_4rem_auto] items-center gap-1.5 sm:grid-cols-[auto_1fr_6rem_5rem_auto]">
            <input type="checkbox" checked={p.on} onChange={(e) => set({ purities: s.purities.map((x, k) => (k === i ? { ...x, on: e.target.checked } : x)) })} className="h-4 w-4" aria-label="On" />
            <input className={inp} value={p.label} onChange={(e) => set({ purities: s.purities.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)) })} />
            <select className={inp} value={p.metal} onChange={(e) => set({ purities: s.purities.map((x, k) => (k === i ? { ...x, metal: e.target.value as Metal } : x)) })}>{METALS.map((m) => <option key={m.key} value={m.key}>{hi ? m.hi : m.en}</option>)}</select>
            <input className={inp} inputMode="numeric" title={T("Fineness per 1000", "1000 में शुद्धता")} value={p.fine} onChange={(e) => set({ purities: s.purities.map((x, k) => (k === i ? { ...x, fine: Number(e.target.value) || 0 } : x)) })} />
            <button type="button" aria-label="Remove" onClick={async () => { if (await confirmSheet({ title: T("Remove this line?", "यह line हटाएँ?"), body: T("Stock and old bills that use it will show its code instead of its name.", "जो stock और पुराने बिल इसे इस्तेमाल करते हैं, उनमें नाम की जगह इसका code दिखेगा।"), ok: T("Remove", "हटाएँ"), danger: true })) set({ purities: s.purities.filter((_, k) => k !== i) }); }} className="-mx-2.5 grid h-9 w-9 place-items-center text-danger"><Trash2 className="h-4 w-4" /></button>
          </div>
        ))}
      </section>

      <section className={box}>
        <div className="flex items-center justify-between"><h2 className="text-sm font-bold">{T("Item types, making and wastage", "Item, मेकिंग और वेस्टेज")}</h2>
          <button type="button" onClick={() => set({ items: [...s.items, { key: `i${Date.now().toString(36)}`, en: "New item", hi: "नया item", making: "per_g", makingValue: 40000, wastageBp: 0, hsn: "7113" }] })} className="inline-flex items-center gap-1 text-xs font-semibold text-brand-ink"><Plus className="h-3.5 w-3.5" /> {T("Add", "जोड़ें")}</button></div>
        <p className="text-[11px] text-muted">{T("Filled in on each bill when the item is picked; the counter can still change it.", "बिल में item चुनते ही भर जाता है; counter बदल सकता है।")}</p>
        {s.items.map((it, i) => (
          <div key={it.key} className="grid grid-cols-2 gap-1.5 rounded-xl bg-surface2/50 p-2 sm:grid-cols-[1fr_1fr_5rem_6rem_5rem_4.5rem_auto]">
            <input className={inp} value={it.en} onChange={(e) => set({ items: s.items.map((x, k) => (k === i ? { ...x, en: e.target.value } : x)) })} />
            <input className={inp} value={it.hi} onChange={(e) => set({ items: s.items.map((x, k) => (k === i ? { ...x, hi: e.target.value } : x)) })} />
            <select className={inp} value={it.making} onChange={(e) => set({ items: s.items.map((x, k) => (k === i ? { ...x, making: e.target.value as MakingKind } : x)) })}><option value="per_g">₹/g</option><option value="pct">%</option><option value="piece">₹/pc</option></select>
            <input className={inp} inputMode="decimal" title={T("Making", "मेकिंग")} value={it.makingValue / 100} onChange={(e) => set({ items: s.items.map((x, k) => (k === i ? { ...x, makingValue: Math.round(Number(e.target.value) * 100) || 0 } : x)) })} />
            <input className={inp} inputMode="decimal" title="VA %" placeholder="VA %" value={it.wastageBp / 100} onChange={(e) => set({ items: s.items.map((x, k) => (k === i ? { ...x, wastageBp: Math.round(Number(e.target.value) * 100) || 0 } : x)) })} />
            <input className={inp} title="HSN" value={it.hsn} onChange={(e) => set({ items: s.items.map((x, k) => (k === i ? { ...x, hsn: e.target.value } : x)) })} />
            <button type="button" aria-label="Remove" onClick={async () => { if (await confirmSheet({ title: T("Remove this line?", "यह line हटाएँ?"), body: T("Stock and old bills that use it will show its code instead of its name.", "जो stock और पुराने बिल इसे इस्तेमाल करते हैं, उनमें नाम की जगह इसका code दिखेगा।"), ok: T("Remove", "हटाएँ"), danger: true })) set({ items: s.items.filter((_, k) => k !== i) }); }} className="grid h-10 min-w-10 place-items-center text-danger sm:-mx-3 sm:h-9 sm:self-center"><Trash2 className="h-4 w-4" /></button>
          </div>
        ))}
      </section>

      {d.access.owner && (
        <section className={`${box} border-amber-300`}>
          <h2 className="text-sm font-bold">{T("Gold saving scheme", "गोल्ड सेविंग स्कीम")}</h2>
          <p className="rounded-lg bg-amber-50 px-2 py-1.5 text-[11px] text-amber-900">{T("Legal note: money taken every month for jewellery later can count as a deposit. A company must follow the Companies (Acceptance of Deposits) Rules; any shop must not promise interest or returns. Ask your CA before you switch it on. The bonus here is the shop's discount on the final bill.", "कानूनी नोट: हर महीने बाद में गहने के लिए लिया पैसा ‘डिपॉज़िट’ माना जा सकता है। कंपनी को Companies (Acceptance of Deposits) Rules मानने होते हैं; कोई भी दुकान ब्याज या रिटर्न का वादा न करे। चालू करने से पहले CA से पूछें। यहाँ का बोनस आख़िरी बिल पर दुकान की छूट है।")}</p>
          <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={s.schemeOn} onChange={(e) => set({ schemeOn: e.target.checked })} className="h-4 w-4" /> {T("I have checked the rules — switch the gold scheme on", "मैंने नियम देख लिए — गोल्ड स्कीम चालू करें")}</label>
          {s.schemeOn && (
            <div className="space-y-2">
              {s.plans.map((pl, i) => (
                <div key={pl.key} className="grid grid-cols-2 items-end gap-2 rounded-xl border border-border p-2 sm:grid-cols-5">
                  <label><span className={lab}>{T("Plan name", "प्लान का नाम")}<JwTip k="Plan name" /></span><input className={inp} value={pl.name} onChange={(e) => set({ plans: s.plans.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)) })} /></label>
                  <label><span className={lab}>{T("Months", "महीने")}<JwTip k="Months" /></span><input className={inp} inputMode="numeric" value={pl.months} onChange={(e) => set({ plans: s.plans.map((x, k) => (k === i ? { ...x, months: Number(e.target.value.replace(/\D/g, "")) || 1 } : x)) })} /></label>
                  <label><span className={lab}>{T("Every month ₹", "हर महीने ₹")}<JwTip k="Every month ₹" /></span><input className={inp} inputMode="decimal" value={pl.monthlyPaise / 100} onChange={(e) => set({ plans: s.plans.map((x, k) => (k === i ? { ...x, monthlyPaise: paiseOf(e.target.value) } : x)) })} /></label>
                  <label><span className={lab}>{T("Shop bonus ₹ (discount)", "दुकान बोनस ₹ (छूट)")}<JwTip k="Shop bonus ₹ (discount)" /></span><input className={inp} inputMode="decimal" value={pl.bonusPaise / 100} onChange={(e) => set({ plans: s.plans.map((x, k) => (k === i ? { ...x, bonusPaise: paiseOf(e.target.value) } : x)) })} /></label>
                  <div className="flex items-center gap-2 pb-2">
                    <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={pl.on} onChange={(e) => set({ plans: s.plans.map((x, k) => (k === i ? { ...x, on: e.target.checked } : x)) })} /> {T("On", "चालू")}</label>
                    {s.plans.length > 1 && <button type="button" onClick={() => set({ plans: s.plans.filter((_, k) => k !== i) })} className="text-danger" aria-label="Remove"><Trash2 className="h-4 w-4" /></button>}
                  </div>
                </div>
              ))}
              {s.plans.length < 10 && <button type="button" onClick={() => set({ plans: [...s.plans, { key: `p${Date.now().toString(36)}`, name: "", months: 11, monthlyPaise: 100000, bonusPaise: 0, on: true }] })} className="inline-flex items-center gap-1 text-xs font-semibold text-brand-ink"><Plus className="h-3.5 w-3.5" /> {T("Add a plan", "प्लान जोड़ें")}</button>}
              <p className="text-[11px] text-muted">{T("Members already enrolled keep the plan they joined on.", "जो मेंबर पहले से जुड़े हैं, उनका प्लान वही रहता है।")}</p>
            </div>
          )}
        </section>
      )}

      {d.access.owner && (
        <section className={`${box} border-amber-300`}>
          <h2 className="text-sm font-bold">{T("Girvi (gold loan)", "गिरवी (गोल्ड लोन)")}</h2>
          <p className="rounded-lg bg-amber-50 px-2 py-1.5 text-[11px] text-amber-900">{T("Legal note: lending money against gold needs a money-lender licence in most states, and the state sets the highest interest and the steps before an auction (notice, waiting time). Type your licence number to switch girvi on, and keep the rate within your state's limit.", "कानूनी नोट: सोने पर पैसा उधार देने के लिए ज़्यादातर राज्यों में साहूकारी (money-lender) लाइसेंस चाहिए, और राज्य ही अधिकतम ब्याज और नीलामी से पहले के क़दम (नोटिस, इंतज़ार) तय करता है। गिरवी चालू करने के लिए लाइसेंस नंबर डालें, और ब्याज राज्य की सीमा में रखें।")}</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <label className="col-span-2 sm:col-span-1"><span className={lab}>{T("Money-lender licence no.", "साहूकारी लाइसेंस नंबर")}<JwTip k="Money-lender licence no." /></span><input className={inp} value={s.girviLicence} onChange={(e) => set({ girviLicence: e.target.value })} /></label>
            <label><span className={lab}>{T("Interest % a month", "ब्याज % महीना")}<JwTip k="Interest % a month" /></span><input className={inp} inputMode="decimal" value={s.girviRateBp / 100} onChange={(e) => set({ girviRateBp: Math.round((Number(e.target.value) || 0) * 100) })} /></label>
            <label><span className={lab}>{T("Minimum days charged", "कम से कम दिन का ब्याज")}<JwTip k="Minimum days charged" /></span><input className={inp} inputMode="numeric" value={s.girviMinDays} onChange={(e) => set({ girviMinDays: Number(e.target.value.replace(/\D/g, "")) || 0 })} /></label>
            <label><span className={lab}>{T("Loan up to % of value", "क़ीमत का अधिकतम % लोन")}<JwTip k="Loan up to % of value" /></span><input className={inp} inputMode="decimal" value={s.girviLtvBp / 100} onChange={(e) => set({ girviLtvBp: Math.round((Number(e.target.value) || 0) * 100) })} /></label>
            <label><span className={lab}>{T("Usual term (months)", "आम अवधि (महीने)")}<JwTip k="Usual term (months)" /></span><input className={inp} inputMode="numeric" value={s.girviMonths} onChange={(e) => set({ girviMonths: Number(e.target.value.replace(/\D/g, "")) || 1 })} /></label>
          </div>
          <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={s.girviOn} disabled={s.girviLicence.trim().length < 3} onChange={(e) => set({ girviOn: e.target.checked })} className="h-4 w-4" /> {T("I hold the licence and follow my state's rules — switch girvi on", "मेरे पास लाइसेंस है और मैं राज्य के नियम मानता हूँ — गिरवी चालू करें")}</label>
          <p className="text-[11px] text-muted">{T(`${(s.girviRateBp / 100).toFixed(2)}% a month = ${((s.girviRateBp * 12) / 100).toFixed(1)}% a year, simple interest by the day.`, `${(s.girviRateBp / 100).toFixed(2)}% महीना = ${((s.girviRateBp * 12) / 100).toFixed(1)}% साल, रोज़ के हिसाब से साधारण ब्याज।`)}</p>
        </section>
      )}

      {d.access.owner && (
        <section className={box}>
          <h2 className="text-sm font-bold">{T("Staff rights", "Staff के अधिकार")}</h2>
          {d.staff.length === 0 && <p className="text-xs text-muted">{T("No staff logins yet — add them in CRM → Settings → Team (the same team as Orders).", "अभी कोई staff login नहीं — CRM → Settings → Team में जोड़ें।")}</p>}
          {d.staff.map((m) => {
            const st = s.staff[m.id] ?? { title: m.role === "manager" ? "Manager" : "Counter", rights: (m.role === "manager" ? JW_RIGHTS.map((r) => r.key) : ["bill"]) as JwRight[] };
            const toggle = (r: JwRight) => set({ staff: { ...s.staff, [m.id]: { ...st, rights: st.rights.includes(r) ? st.rights.filter((x) => x !== r) : [...st.rights, r] } } });
            return (
              <div key={m.id} className="rounded-xl bg-surface2/50 p-2">
                <p className="text-sm font-semibold">{m.name || m.phone} <span className="font-normal text-muted">· {st.title}</span></p>
                <div className="mt-1 flex flex-wrap gap-1.5">{JW_RIGHTS.map((r) => <button key={r.key} type="button" onClick={() => toggle(r.key)} className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${st.rights.includes(r.key) ? "border-brand bg-brand-soft text-brand-ink" : "border-border text-muted"}`}>{hi ? r.hi : r.en}</button>)}</div>
              </div>
            );
          })}
        </section>
      )}

      <div className="app-bar-lift sticky bottom-20 z-[31] -mx-4 border-t border-border bg-surface/95 px-4 py-3 backdrop-blur pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:bottom-0">
        <div className="mx-auto flex max-w-3xl items-center gap-3">
          {msg && <p className={`flex-1 text-sm font-semibold ${msg.ok ? "text-good" : "text-danger"}`}>{msg.t}</p>}
          <button type="button" disabled={busy} onClick={() => void save()} className="ml-auto inline-flex items-center gap-1.5 rounded-xl grad-brand px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} {T("Save settings", "Settings save करें")}</button>
        </div>
      </div>
    </div>
  );
}
