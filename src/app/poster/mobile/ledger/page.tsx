"use client";
// The one Udhaar page (owner, 31 Dec 2026: "who owes" stood in five places; lib/udhaar-page.ts). On top: "Ask today" (what the page
// Collect today was: components/mobile/udhaar-collect.tsx), "Everyone who owes" and the door to the bills one by one. Under "Everyone":
// who owes by name, udhaar written with only a name, and a customer's account ("khaata"): every bill and payment with the running
// balance; take a payment, send it on WhatsApp, print it, or download it for Excel.
import { noLoad } from "@/lib/say";
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Download, FileText, LoaderCircle, MessageCircle, Printer, Search } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { ErrNote } from "@/components/poster/err-note";
import { errWords } from "@/lib/err-words";
import { useWorkspace } from "@/components/orders/orders-common";
import { inr, paiseOf } from "@/lib/jewellery";
import { newClientId } from "@/lib/mobile-offline";
import { ledgerCsv, ledgerText, type Ledger } from "@/lib/ledger";
import { UDHAAR_TABS, oweFind, oweLists, udhaarTab, type DueBill, type NoPhone, type Owes, type UdhaarTab } from "@/lib/udhaar-page";
import { UdhaarCollect } from "@/components/mobile/udhaar-collect";

type Ans = { phone: string; name: string; shop: string; ledger: Ledger; error?: string };
const nice = (d: string) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "2-digit" }) : "");

function LedgerScreen() {
  const router = useRouter();
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const ws = useWorkspace();
  const q = ws.q ? `?${ws.q}` : "";
  const sp = useSearchParams();
  const first = (sp.get("phone") ?? "").replace(/\D/g, "").slice(-10);
  const [phone, setPhone] = useState(first);
  const [tab, setTab] = useState<UdhaarTab>(() => udhaarTab(sp.get("tab"), first));
  const [d, setD] = useState<Ans | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [pdf, setPdf] = useState<{ busy: boolean; text: string; link?: string } | null>(null);
  // Money taken on the account itself: it goes on this customer's open bills, the oldest first, as a payment on each.
  const [tp, setTp] = useState({ open: false, amount: "", mode: "cash", busy: false, note: "", ok: false });
  async function take() {
    if (!d || tp.busy) return;
    const want = paiseOf(tp.amount); if (!want) return;
    const say = (note: string, ok = false) => setTp((x) => ({ ...x, busy: false, note, ok, ...(ok ? { amount: "", open: false } : {}) }));
    setTp((x) => ({ ...x, busy: true, note: "" }));
    const ten = d.phone.replace(/\D/g, "").slice(-10), base = newClientId().replace(/-/g, "").slice(0, 14);
    try {
      const r = await api<{ bills?: { id: string; customer_phone: string; balance_paise: number; created_at: string }[] }>(`/api/mobile/bills?view=due&limit=200&q=${ten}${ws.q ? `&${ws.q}` : ""}`, { fresh: true });
      if (!r.ok) { say(noLoad()); return; }
      const mine = (r.data.bills ?? []).filter((b) => (b.customer_phone ?? "").replace(/\D/g, "").slice(-10) === ten && b.balance_paise > 0).sort((a, b) => a.created_at.localeCompare(b.created_at));
      const due = mine.reduce((a, b) => a + b.balance_paise, 0);
      if (want > due) { say(T(`Only ${inr(due)} is due.`, `सिर्फ़ ${inr(due)} बाक़ी है।`)); return; }
      let left = want;
      for (const b of mine) {
        if (left <= 0) break;
        const part = Math.min(left, b.balance_paise);
        const p = await api<{ error?: string; hi?: string }>(`/api/mobile/bills/${b.id}`, { method: "PATCH", json: { as: ws.as || undefined, action: "pay", payment: { mode: tp.mode, paise: part, ref: "", key: `${base}-${b.id.slice(0, 8)}` } } });
        if (!p.ok) { const got = want - left; void find(ten); say((got > 0 ? T(`${inr(got)} was written. `, `${inr(got)} लिख दिए। `) : "") + ((hi && p.data?.hi) || p.data?.error || T("The rest could not be saved.", "बाक़ी save नहीं हुआ।"))); return; }
        left -= part;
      }
      setOwe((xs) => xs && xs.map((x) => (x.phone === ten ? { ...x, paise: x.paise - want } : x)).filter((x) => x.paise > 0));
      void find(ten); say(T(`✅ ${inr(want)} taken.`, `✅ ${inr(want)} ले लिए।`), true);
    } catch { void find(ten); say(T("No internet. Look at the account before trying again.", "इंटरनेट नहीं है। दोबारा करने से पहले खाता देख लें।")); }
  }
  // Everyone who owes, by name: so a khaata opens without knowing the number by heart.
  const [owe, setOwe] = useState<Owes[] | null>(null);
  // Udhaar written with a name and no mobile: no khaata to open, so each bill is listed and opens by itself.
  const [noPhone, setNoPhone] = useState<NoPhone[]>([]);
  const [who, setWho] = useState("");
  useEffect(() => { let on = true; api<{ bills?: DueBill[] }>(`/api/mobile/bills?view=due&limit=200${ws.q ? `&${ws.q}` : ""}`, { fresh: true }).then((r) => {
    if (!on || !r.ok) return; const l = oweLists(r.data.bills ?? []); setOwe(l.owe); setNoPhone(l.noPhone);
  }).catch(() => null); return () => { on = false; }; }, [ws.q]);
  // One tap: the statement as a PDF file on the customer's WhatsApp (lib/ledger-server.ts); a wa.me link when the shop's WhatsApp cannot send.
  async function sendPdf() {
    if (!d) return;
    setPdf({ busy: true, text: "" });
    try {
      const r = await api<{ sent?: boolean; url?: string; link?: string; error?: string }>("/api/mobile/ledger", { method: "POST", json: { as: ws.as || undefined, phone: d.phone, action: "send", hi } });
      if (r.ok && r.data.sent) setPdf({ busy: false, text: T("✅ PDF sent on WhatsApp.", "✅ PDF WhatsApp पर भेज दिया।") });
      else if (r.ok && r.data.link) setPdf({ busy: false, text: T("Your WhatsApp is not linked — the PDF is ready; send it with this button:", "आपका WhatsApp जुड़ा नहीं — PDF तैयार है; इस बटन से भेजें:"), link: r.data.link });
      else setPdf({ busy: false, text: r.data?.error || T("Could not send.", "भेज नहीं पाए।") });
    } catch { setPdf({ busy: false, text: T("No internet.", "इंटरनेट नहीं है।") }); }
  }

  const find = useCallback(async (p: string) => {
    if (p.replace(/\D/g, "").length < 10) { setErr(hi ? "10 अंकों का मोबाइल नंबर लिखें।" : "Type the 10-digit mobile number."); return; }
    setBusy(true); setErr("");
    try {
      const r = await api<Ans>(`/api/mobile/ledger?phone=${encodeURIComponent(p)}${ws.q ? `&${ws.q}` : ""}`, { fresh: true });
      if (r.ok) setD(r.data); else { setD(null); setErr(r.data?.error || noLoad()); }
    } catch { setErr(hi ? "इंटरनेट नहीं है।" : "No internet."); }
    setBusy(false);
  }, [ws.q, hi]);
  useEffect(() => { (async () => { if (navigator.onLine && !(await isLoggedIn())) { router.replace(`/login?next=${encodeURIComponent(location.pathname)}`); return; } if (first.length === 10) void find(first); })(); }, [router, first, find]);

  const save = (name: string, text: string) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\ufeff" + text], { type: "text/csv" })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
  const l = d?.ledger;
  return (
    <div className="space-y-3">
      <Link href={`/poster/mobile${q}`} className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-muted print:hidden"><ArrowLeft className="h-4 w-4" /> {T("Bills & accounts", "बिल और हिसाब")}</Link>
      <h1 className="text-lg font-bold print:hidden">{T("Udhaar", "उधार")}</h1>
      <div role="tablist" className="flex flex-wrap gap-2 print:hidden">
        {UDHAAR_TABS.map((t) => <button key={t.key} role="tab" type="button" aria-selected={tab === t.key} onClick={() => { setTab(t.key); setD(null); setErr(""); }} className={`min-h-10 rounded-xl border px-3 text-sm font-semibold ${tab === t.key ? "border-brand bg-brand text-white" : "border-border bg-surface"}`}>{T(t.en, t.hi)}</button>)}
        <Link href={`/poster/mobile/bills?view=due${ws.q ? `&${ws.q}` : ""}`} className="inline-flex min-h-10 items-center rounded-xl border border-border bg-surface px-3 text-sm font-semibold">{T("Bill by bill →", "बिल-दर-बिल →")}</Link>
      </div>
      {tab === "today" && <UdhaarCollect ws={ws} onOpen={(p) => { setTab("all"); setPhone(p); void find(p); }} />}
      {tab === "all" && <>
      <p className="text-[13px] text-muted print:hidden">{T("Who owes you how much. Tap a name for every bill and payment of that customer, and take the money there.", "किस पर कितना बाक़ी है। नाम दबाएँ तो उस ग्राहक का हर बिल और हर जमा दिखेगा, पैसे वहीं लें।")}</p>
      <form onSubmit={(e) => { e.preventDefault(); void find(phone); }} className="flex gap-2 print:hidden">
        <input className="min-w-0 flex-1 rounded-xl border border-border bg-surface px-3 py-2.5 text-sm" inputMode="numeric" placeholder={T("Customer's mobile number", "ग्राहक का मोबाइल नंबर")} value={phone} onChange={(e) => setPhone(e.target.value)} />
        <button type="submit" disabled={busy} className="inline-flex items-center gap-1.5 rounded-xl grad-brand px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />} {T("See", "देखें")}</button>
      </form>
      {err && (errWords(err, hi).to ? <div className="print:hidden"><ErrNote err={err} tight /></div> : <p className="text-sm font-semibold text-danger print:hidden">{errWords(err, hi).text}</p>)}
      {!d && owe && owe.length === 0 && noPhone.length === 0 && <p className="rounded-2xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted print:hidden">{T("No udhaar is pending. A bill that is not fully paid shows here by itself.", "कोई उधार बाक़ी नहीं है। जिस बिल का पूरा पैसा नहीं आया वह यहाँ अपने-आप दिखेगा।")}</p>}
      {!d && noPhone.length > 0 && (
        <section className="space-y-1 rounded-2xl border border-border bg-surface p-3 print:hidden">
          <p className="text-sm font-bold">{T("Udhaar without a mobile number", "बिना मोबाइल नंबर का उधार")} <span className="font-normal text-muted">· {noPhone.length} · {inr(noPhone.reduce((a, x) => a + x.paise, 0))}</span></p>
          <p className="text-[12px] text-muted">{T("Open the bill to take the money.", "पैसे लेने के लिए बिल खोलें।")}</p>
          <div className="divide-y divide-border">{noPhone.slice(0, 60).map((x) => (
            <Link key={x.id} href={`/poster/mobile/bill/${x.id}${ws.q ? `?${ws.q}` : ""}`} className="flex min-h-11 items-center justify-between gap-2 py-2 text-sm"><span className="min-w-0 truncate"><b>{x.name || T("Customer", "ग्राहक")}</b> <span className="text-muted">· {x.code}</span></span><b className="shrink-0 tabular-nums text-danger">{inr(x.paise)}</b></Link>))}</div>
        </section>
      )}
      {!d && owe && owe.length > 0 && (
        <section className="space-y-2 rounded-2xl border border-border bg-surface p-3 print:hidden">
          <p className="text-sm font-bold">{T("Customers who owe you", "जिनका उधार बाक़ी है")} <span className="font-normal text-muted">· {owe.length} · {inr(owe.reduce((a, x) => a + x.paise, 0))}</span></p>
          {owe.length > 6 && <input className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm" placeholder={T("Find by name or number", "नाम या नंबर से ढूँढें")} value={who} onChange={(e) => setWho(e.target.value)} />}
          <div className="divide-y divide-border">
            {oweFind(owe, who).slice(0, 60).map((x) => (
              <button key={x.phone} type="button" onClick={() => { setPhone(x.phone); void find(x.phone); }} className="flex min-h-11 w-full items-center justify-between gap-2 py-2 text-left text-sm">
                <span className="min-w-0 truncate"><b>{x.name || T("Customer", "ग्राहक")}</b> <span className="text-muted">· {x.phone} · {x.bills} {T(x.bills === 1 ? "bill" : "bills", "बिल")}</span></span>
                <b className="shrink-0 tabular-nums text-danger">{inr(x.paise)}</b>
              </button>
            ))}
          </div>
          <p className="text-[11px] text-muted">{T("Tap a name to open the account and take the payment there.", "नाम दबाकर खाता खोलें और वहीं पेमेंट लें।")}</p>
        </section>
      )}
      {d && l && l.balance > 0 && (
        <section className="space-y-2 rounded-2xl border border-border bg-surface p-3 print:hidden">
          {!tp.open ? <button type="button" onClick={() => setTp({ ...tp, open: true, note: "", amount: String(l.balance / 100) })} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl grad-brand px-4 py-2 text-sm font-semibold text-white">{T("Take payment", "पेमेंट लें")} · {T("due", "बाक़ी")} {inr(l.balance)}</button> : (
            <>
              <p className="text-sm font-bold">{T("Take payment", "पेमेंट लें")} <span className="font-normal text-muted">· {T("it goes on the oldest bills first", "पहले सबसे पुराने बिल पर लगेगा")}</span></p>
              <div className="flex flex-wrap gap-2">
                <input className="w-32 rounded-xl border border-border bg-surface px-3 py-2.5 text-sm" inputMode="decimal" placeholder="₹" value={tp.amount} onChange={(e) => setTp({ ...tp, amount: e.target.value })} />
                <select className="rounded-xl border border-border bg-surface px-3 py-2.5 text-sm" value={tp.mode} onChange={(e) => setTp({ ...tp, mode: e.target.value })}><option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option><option value="bank">Bank</option><option value="cheque">Cheque</option></select>
                <button type="button" disabled={tp.busy || !paiseOf(tp.amount)} onClick={() => void take()} className="inline-flex items-center gap-1.5 rounded-xl grad-brand px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{tp.busy && <LoaderCircle className="h-4 w-4 animate-spin" />} {T("Save", "Save करें")}</button>
                <button type="button" disabled={tp.busy} onClick={() => setTp({ ...tp, open: false })} className="rounded-xl border border-border px-3 py-2.5 text-sm font-semibold">{T("Close", "बंद करें")}</button>
              </div>
            </>
          )}
          {tp.note && <p className={`text-sm font-semibold ${tp.ok ? "text-good" : "text-danger"}`}>{tp.note}</p>}
        </section>
      )}
      {d && !(l && l.balance > 0) && tp.note && tp.ok && <p className="text-sm font-semibold text-good print:hidden">{tp.note}</p>}
      {d && l && (!l.rows.length ? <p className="rounded-2xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted">{T("No bill for this number yet.", "इस नंबर का अभी कोई बिल नहीं।")}</p> : (
        <>
          {/* On paper the statement is black on white whatever the app's theme (a dark theme printed pale words on white paper). */}
          <style>{"@media print { .ud-doc, .ud-doc * { color: #000 !important; background: #fff !important; border-color: #888 !important; box-shadow: none !important; } .ud-doc { overflow: visible !important; } .ud-doc tr { break-inside: avoid; } @page { margin: 10mm; } }"}</style>
          <section className="ud-doc rounded-2xl border border-border bg-surface p-3">
            <p className="text-sm font-bold">{d.name || T("Customer", "ग्राहक")} <span className="font-normal text-muted">· {d.phone.replace(/^\+91/, "")}</span></p>
            <p className="hidden text-[12px] print:block">{d.shop}</p>
            <div className="mt-2 grid grid-cols-3 gap-2 text-center">
              <div><p className="text-[12px] text-muted">{T("Billed", "कुल बिल")}</p><p className="text-sm font-bold">{inr(l.billed)}</p></div>
              <div><p className="text-[12px] text-muted">{T("Received", "जमा")}</p><p className="text-sm font-bold text-good">{inr(l.paid)}</p></div>
              <div><p className="text-[12px] text-muted">{T("Balance", "बाक़ी")}</p><p className={`text-sm font-bold ${l.balance > 0 ? "text-danger" : ""}`}>{inr(l.balance)}</p></div>
            </div>
          </section>
          <div className="flex flex-wrap gap-2 print:hidden">
            <a href={`https://wa.me/${d.phone.replace(/\D/g, "")}?text=${encodeURIComponent(ledgerText(l, d.name, d.shop, hi))}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-xl border border-[#25D366] px-3 py-2 text-sm font-semibold text-[#128C7E]"><MessageCircle className="h-4 w-4" /> {T("Send on WhatsApp", "WhatsApp पर भेजें")}</a>
            <button type="button" disabled={pdf?.busy} onClick={() => void sendPdf()} className="inline-flex items-center gap-1.5 rounded-xl bg-[#25D366] px-3 py-2 text-sm font-bold text-white disabled:opacity-60">{pdf?.busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />} {T("Send PDF statement", "PDF statement भेजें")}</button>
            <a href={`/api/mobile/ledger?phone=${encodeURIComponent(d.phone)}&f=pdf${hi ? "&hi=1" : ""}${ws.q ? `&${ws.q}` : ""}`} className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-sm font-semibold"><Download className="h-4 w-4" /> PDF</a>
            <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-sm font-semibold"><Printer className="h-4 w-4" /> {T("Print", "छापें")}</button>
            <button type="button" onClick={() => save(`account_${d.phone.slice(-10)}.csv`, ledgerCsv(l, d.name, d.phone))} className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-sm font-semibold"><Download className="h-4 w-4" /> Excel</button>
          </div>
          {pdf && !pdf.busy && <p className="text-[13px] font-semibold print:hidden">{pdf.text} {pdf.link && <a href={pdf.link} target="_blank" rel="noreferrer" className="text-[#128C7E] underline">WhatsApp</a>}</p>}
          <section className="ud-doc overflow-x-auto rounded-2xl border border-border bg-surface">
            <table className="w-full text-left text-[13px]">
              <thead><tr className="border-b border-border text-[11px] text-muted"><th className="px-3 py-2 font-semibold">{T("Date", "तारीख़")}</th><th className="px-2 py-2 font-semibold">{T("Bill", "बिल")}</th><th className="px-2 py-2 text-right font-semibold">{T("Bill ₹", "बिल ₹")}</th><th className="px-2 py-2 text-right font-semibold">{T("Received ₹", "जमा ₹")}</th><th className="px-3 py-2 text-right font-semibold">{T("Balance", "बाक़ी")}</th></tr></thead>
              <tbody>{l.rows.map((r, i) => (
                <tr key={i} className="border-b border-border/60 last:border-0">
                  <td className="whitespace-nowrap px-3 py-2">{nice(r.day)}</td>
                  <td className="px-2 py-2">{r.code}{r.note && <span className="block text-[12px] text-muted">{r.note}</span>}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{r.debit ? inr(r.debit) : ""}</td>
                  <td className="px-2 py-2 text-right tabular-nums text-good">{r.credit ? inr(r.credit) : ""}</td>
                  <td className="px-3 py-2 text-right font-semibold tabular-nums">{inr(r.balance)}</td>
                </tr>))}</tbody>
            </table>
          </section>
        </>
      ))}
      </>}
    </div>
  );
}
export default function LedgerPage() { return <Suspense fallback={null}><LedgerScreen /></Suspense>; }
