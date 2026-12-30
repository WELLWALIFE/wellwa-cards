"use client";
// "आज किससे लेना है" — the day's udhaar collection list (lib/udhaar.ts): who to ask today and why, one tap to remind on WhatsApp in that
// customer's tone (the message carries every bill's link: UPI QR and "Pay online"), and per customer: collection day, tone, promise date,
// automatic reminders (off until switched on here).
import { noLoad, noNet } from "@/lib/say";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ChevronDown, ChevronUp, LoaderCircle, MessageCircle, Settings2 } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { ErrNote } from "@/components/poster/err-note";
import { useWorkspace } from "@/components/orders/orders-common";
import { inr } from "@/lib/jewellery";
import { UDHAAR_TONES, type DueCustomer, type UdhaarPref, type Why } from "@/lib/udhaar";

type Ans = { today: DueCustomer[]; later: DueCustomer[]; prefs: UdhaarPref[]; ready: boolean; today_day: string; hour: number; error?: string };
const nice = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

export default function CollectPage() {
  const router = useRouter();
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const ws = useWorkspace();
  const q = ws.q ? `?${ws.q}` : "";
  const [d, setD] = useState<Ans | null>(null);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState<{ phone: string; text: string; link?: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await api<Ans>(`/api/mobile/collect${q}`, { fresh: true });
      if (!r.ok) { setErr(r.data?.error || noLoad()); return; }
      setD(r.data);
    } catch { setErr(noNet()); }
  }, [q]);
  useEffect(() => { (async () => { if (!(await isLoggedIn())) { router.replace(`/login?next=${encodeURIComponent(location.pathname)}`); return; } void load(); })(); }, [router, load]);

  async function remind(c: DueCustomer) {
    setBusy(c.phone); setNote(null);
    try {
      const r = await api<{ sent?: boolean; link?: string; error?: string }>("/api/mobile/collect", { method: "POST", json: { as: ws.as || undefined, action: "remind", phone: c.phone, hi } });
      if (r.ok && r.data.sent) { setNote({ phone: c.phone, text: T("✅ Sent on WhatsApp.", "✅ WhatsApp पर भेज दिया।") }); void load(); }
      else if (r.ok && r.data.link) { setNote({ phone: c.phone, text: T("Your WhatsApp is not linked — send it with the button:", "आपका WhatsApp जुड़ा नहीं — इस बटन से भेजें:"), link: r.data.link }); }
      else setNote({ phone: c.phone, text: r.data?.error || T("Could not send.", "भेज नहीं पाए।") });
    } catch { setNote({ phone: c.phone, text: T("No internet.", "इंटरनेट नहीं है।") }); }
    setBusy("");
  }
  async function save(c: DueCustomer, patch: Partial<UdhaarPref>) {
    setBusy(c.phone);
    try {
      const r = await api<{ pref?: UdhaarPref; error?: string }>("/api/mobile/collect", { method: "POST", json: { as: ws.as || undefined, action: "pref", pref: { phone: c.phone, name: c.name, ...patch } } });
      if (r.ok && r.data.pref) setD((x) => x && { ...x, today: x.today.map((y) => (y.phone === c.phone ? { ...y, pref: r.data.pref! } : y)), later: x.later.map((y) => (y.phone === c.phone ? { ...y, pref: r.data.pref! } : y)) });
      else setNote({ phone: c.phone, text: r.data?.error || T("Could not save.", "Save नहीं हुआ।") });
    } catch { setNote({ phone: c.phone, text: T("No internet.", "इंटरनेट नहीं है।") }); }
    setBusy("");
  }

  if (err) return <ErrNote err={err} />;
  if (!d) return <div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
  const why = (w: Why) => ({ promise: T("promised today", "आज का वादा"), day: T("collection day", "तय दिन"), due: T("due date passed", "due date निकली"), old: T(`${"30"}+ days old`, "30+ दिन पुराना") })[w];
  const inp = "rounded-lg border border-border bg-surface px-2 py-1.5 text-sm";
  const row = (c: DueCustomer) => {
    const p = c.pref ?? { phone: c.phone, name: c.name, day: 0, tone: "soft" as const, auto: false, every_days: 7, max_n: 3, sent_n: 0, last_at: null, promise: null, note: "" };
    const isOpen = open === c.phone;
    return (
      <div key={c.phone} className="rounded-2xl border border-border bg-surface p-3 text-sm">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate font-bold">{c.name || T("Customer", "ग्राहक")} <span className="font-normal text-muted">· {c.phone.replace(/^\+91/, "")}</span></p>
            <p className="text-[12px] text-muted">{c.bills.length} {T("bill(s)", "बिल")} · {T("oldest", "सबसे पुराना")} {nice(c.oldest)} ({c.days} {T("days", "दिन")}){c.remindedAt ? ` · ${T("reminded", "याद दिलाया")} ${nice(c.remindedAt)}` : ""}</p>
            {c.why.length > 0 && <p className="mt-1 flex flex-wrap gap-1">{c.why.map((w) => <span key={w} className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">{why(w)}</span>)}</p>}
          </div>
          <p className="shrink-0 text-base font-bold text-danger">{inr(c.paise)}</p>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button type="button" disabled={busy === c.phone} onClick={() => void remind(c)} className="inline-flex items-center gap-1.5 rounded-xl bg-[#25D366] px-3 py-2 text-sm font-bold text-white disabled:opacity-60"><MessageCircle className="h-4 w-4" /> {T("Remind on WhatsApp", "WhatsApp पर याद दिलाएँ")}</button>
          <Link href={`/poster/mobile/ledger?phone=${c.phone.slice(-10)}${ws.q ? `&${ws.q}` : ""}`} className="rounded-xl border border-border px-3 py-2 text-sm font-semibold">{T("Khaata", "खाता")}</Link>
          <button type="button" onClick={() => setOpen(isOpen ? null : c.phone)} className="ml-auto inline-flex items-center gap-1 text-[12px] font-semibold text-muted"><Settings2 className="h-3.5 w-3.5" /> {T("Day, tone, auto", "दिन, लहजा, auto")} {isOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}</button>
        </div>
        {note?.phone === c.phone && <p className="mt-1 text-[13px] font-semibold">{note.text} {note.link && <a href={note.link} target="_blank" rel="noreferrer" className="text-[#128C7E] underline">WhatsApp</a>}</p>}
        {isOpen && (
          <div className="mt-2 grid gap-2 border-t border-border pt-2 sm:grid-cols-2">
            {!d.ready && <p className="text-[12px] text-amber-800 sm:col-span-2">{T("Per-customer settings open after the next update.", "हर ग्राहक की settings अगले update के बाद खुलेंगी।")}</p>}
            <label className="text-[12px] text-muted">{T("Collection day of the month", "महीने का वसूली दिन")}<select className={`${inp} mt-0.5 w-full`} disabled={!d.ready} value={p.day} onChange={(e) => void save(c, { day: Number(e.target.value) })}><option value={0}>{T("None", "कोई नहीं")}</option>{Array.from({ length: 28 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
            <label className="text-[12px] text-muted">{T("Tone of the reminder", "याद दिलाने का लहजा")}<select className={`${inp} mt-0.5 w-full`} disabled={!d.ready} value={p.tone} onChange={(e) => void save(c, { tone: e.target.value as UdhaarPref["tone"] })}>{UDHAAR_TONES.map((t) => <option key={t.key} value={t.key}>{hi ? t.hi : t.en}</option>)}</select></label>
            <label className="text-[12px] text-muted">{T("Promised to pay on", "देने का वादा (तारीख़)")}<input type="date" className={`${inp} mt-0.5 w-full`} disabled={!d.ready} value={p.promise ?? ""} onChange={(e) => void save(c, { promise: e.target.value || null })} /></label>
            <label className="flex items-start gap-2 pt-4 text-[13px]"><input type="checkbox" className="mt-0.5" disabled={!d.ready} checked={p.auto} onChange={(e) => void save(c, { auto: e.target.checked })} /><span>{T("Remind by itself", "अपने-आप याद दिलाएँ")} <span className="text-muted">{T(`every ${p.every_days} days, at most ${p.max_n} times, stops when paid (11 am, from your WhatsApp)`, `हर ${p.every_days} दिन, ज़्यादा-से-ज़्यादा ${p.max_n} बार, चुकते ही बंद (11 बजे, आपके WhatsApp से)`)}</span></span></label>
            {p.auto && <div className="flex flex-wrap gap-2 sm:col-span-2">
              <label className="text-[12px] text-muted">{T("Every (days)", "हर (दिन)")}<select className={`${inp} mt-0.5 block`} value={p.every_days} onChange={(e) => void save(c, { every_days: Number(e.target.value) })}>{[2, 3, 5, 7, 10, 15, 30].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
              <label className="text-[12px] text-muted">{T("At most (times)", "ज़्यादा-से-ज़्यादा (बार)")}<select className={`${inp} mt-0.5 block`} value={p.max_n} onChange={(e) => void save(c, { max_n: Number(e.target.value) })}>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
              <p className="self-end text-[12px] text-muted">{p.sent_n ? T(`${p.sent_n} sent for these dues`, `इस बाक़ी के लिए ${p.sent_n} गए`) : T("none sent yet", "अभी कोई नहीं गया")}</p>
            </div>}
          </div>
        )}
      </div>
    );
  };
  const total = d.today.reduce((a, c) => a + c.paise, 0);
  return (
    <div className="space-y-3">
      <Link href={`/poster/mobile${q}`} className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-muted"><ArrowLeft className="h-4 w-4" /> {T("Bills & accounts", "बिल और हिसाब")}</Link>
      <h1 className="text-lg font-bold">{T("Collect today", "आज किससे लेना है")}</h1>
      <p className="text-[13px] text-muted">{T("Whose collection day, promise or due date is today, or whose udhaar is 30 days old. One tap reminds them on WhatsApp with a link to pay.", "जिनका तय दिन, वादा या due date आज है, या जिनका उधार 30 दिन पुराना है। एक tap में WhatsApp पर याद और भुगतान का लिंक।")} {d.hour ? T(`You get this list as a push daily at ${d.hour}:00.`, `ये लिस्ट रोज़ ${d.hour}:00 बजे push में आती है।`) : <Link href={`/poster/mobile/settings${q}`} className="font-semibold text-brand-ink">{T("Get it as a daily push →", "रोज़ push में पाएँ →")}</Link>}</p>
      {d.today.length ? <p className="rounded-2xl bg-amber-50 px-4 py-3 text-sm font-bold text-amber-900">{T(`${d.today.length} customer(s) · ${inr(total)} to collect today`, `${d.today.length} ग्राहक · आज ${inr(total)} लेना है`)}</p>
        : <p className="rounded-2xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted">{T("Nobody to ask today.", "आज किसी से नहीं लेना।")}</p>}
      {d.today.map(row)}
      {d.later.length > 0 && <button type="button" onClick={() => setMore((v) => !v)} className="inline-flex items-center gap-1 text-sm font-semibold text-muted">{more ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />} {T(`${d.later.length} more ${d.later.length === 1 ? "customer owes" : "customers owe"} you, not due today. Tap to see.`, `${d.later.length} और ग्राहकों का उधार बाक़ी है, आज की तारीख़ नहीं। देखने के लिए दबाएँ।`)}</button>}
      {more && d.later.map(row)}
    </div>
  );
}
