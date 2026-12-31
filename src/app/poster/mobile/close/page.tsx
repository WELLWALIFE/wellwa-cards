"use client";
// Day close: the cash drawer of a day. Morning cash + cash in - cash expenses - cash to suppliers - cash put in the bank = what
// should be in the drawer; the owner types what was counted and sees at once what is short or over. (lib/day-close.ts)
import { noLoad, noNet } from "@/lib/say";
import { shopLabel, useGeneral } from "@/components/mobile/general";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, LoaderCircle } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { ErrNote } from "@/components/poster/err-note";
import { useWorkspace } from "@/components/orders/orders-common";
import { FieldTip } from "@/components/field-tip";
import { inr, paiseOf } from "@/lib/jewellery";
import { dayCash, type CloseRow, type DayCash } from "@/lib/day-close";

type Facts = { money: Record<string, number>; cashIn: number; expenses: number; suppliers: number };
type Ans = { ready: boolean; today: string; day: string; row?: CloseRow | null; facts?: Facts; cash?: DayCash; past?: CloseRow[]; error?: string };
const rs = (p: number) => (p ? String(p / 100) : "");
const dayWord = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

export default function DayClosePage() {
  const router = useRouter();
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const g = useGeneral();
  const ws = useWorkspace();
  const asQ = ws.q ? `?${ws.q}` : "";
  const amp = ws.q ? `?${ws.q}&` : "?";
  const [d, setD] = useState<Ans | null>(null);
  const [err, setErr] = useState("");
  const [f, setF] = useState({ opening: "", bank: "", counted: "", note: "" });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; t: string } | null>(null);

  const load = useCallback(async (day: string) => {
    try {
      const r = await api<Ans>(`/api/mobile/close${amp}day=${day}`, { fresh: true });
      if (!r.ok) { setErr(r.data?.error || noLoad()); return; }
      setErr(""); setD(r.data);
      if (r.data.cash) setF({ opening: rs(r.data.cash.opening), bank: rs(r.data.row?.bank_paise ?? 0), counted: r.data.row?.counted_paise != null ? String(r.data.row.counted_paise / 100) : "", note: r.data.row?.note ?? "" });
    } catch { setErr(noNet()); }
  }, [amp]);
  useEffect(() => { (async () => { if (navigator.onLine && !(await isLoggedIn())) { router.replace(`/login?next=${encodeURIComponent(location.pathname)}`); return; } void load(""); })(); }, [router, load]);

  async function save() {
    if (!d) return;
    setNote(null);
    if (f.counted.trim() === "") { setNote({ ok: false, t: T("Type the cash you counted.", "गिना हुआ cash लिखें।") }); return; }
    setBusy(true);
    try {
      const r = await api<{ ok?: boolean; error?: string; hi?: string }>("/api/mobile/close", { method: "POST", json: { as: ws.as || undefined, day: d.day, opening_paise: paiseOf(f.opening), bank_paise: paiseOf(f.bank), counted_paise: paiseOf(f.counted), note: f.note } });
      setBusy(false);
      if (!r.ok) { setNote({ ok: false, t: (hi && r.data?.hi) || r.data?.error || T("Could not save.", "Save नहीं हुआ।") }); return; }
      setNote({ ok: true, t: T("✅ The day is closed. Tomorrow starts with this cash.", "✅ दिन बंद हो गया। कल इसी cash से शुरू होगा।") }); void load(d.day);
    } catch { setBusy(false); setNote({ ok: false, t: T("No internet.", "इंटरनेट नहीं है।") }); }
  }

  if (err && !d) return <div className="mx-auto max-w-2xl p-4"><ErrNote err={err} /></div>;
  if (!d) return <div className="grid min-h-[40vh] place-items-center"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
  const inp = "mt-1 w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm";
  const lab = "block text-[12px] font-semibold text-muted";
  const back = <Link href={`/poster/mobile${asQ}`} className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-muted"><ArrowLeft className="h-4 w-4" /> {shopLabel(g, hi)}</Link>;
  if (!d.ready || !d.facts) return <div className="mx-auto max-w-2xl space-y-3 p-4">{back}<h1 className="text-lg font-bold">{T("Day close", "दिन का हिसाब")}</h1><p className="text-sm text-muted">{T("This page is being switched on. Please look again in a little while.", "यह पन्ना चालू किया जा रहा है। थोड़ी देर में दोबारा देखें।")}</p></div>;

  const x = d.facts;
  // The figures move as the owner types, before anything is saved.
  const now = dayCash({ opening: paiseOf(f.opening), cashIn: x.cashIn, expenses: x.expenses, suppliers: x.suppliers, bank: paiseOf(f.bank), counted: f.counted.trim() === "" ? null : paiseOf(f.counted) });
  const row = (sign: string, en: string, h: string, paise: number, cls = "") => <p className="flex items-baseline justify-between gap-3 py-1 text-sm"><span className="text-muted">{sign} {T(en, h)}</span><span className={`font-semibold tabular-nums ${cls}`}>{inr(paise)}</span></p>;
  const other = (["upi", "card", "bank"] as const).filter((m) => x.money[m]);
  return (
    <div className="mx-auto max-w-2xl space-y-4 p-4">
      {back}
      <h1 className="text-lg font-bold">{T("Day close", "दिन का हिसाब")}</h1>
      <p className="text-[13px] text-muted">{T("Count the cash once at night. You see at once if anything is short.", "रात को एक बार cash गिनें। कुछ कम हो तो तुरंत दिख जाता है।")}</p>
      <label className={lab}>{T("Day", "दिन")}<input type="date" className={inp} value={d.day} onChange={(e) => { if (e.target.value) { setNote(null); void load(e.target.value); } }} /></label>
      {err && <ErrNote err={err} />}

      <section className="rounded-2xl border border-border bg-surface p-3">
        <label className={lab}>{T("Cash in the morning ₹", "सुबह का cash ₹")}<FieldTip lang={lang} en="The cash the drawer had when the day began. It is filled from the last day you closed; change it if it was different." hi="दिन शुरू होते समय दराज़ में जितना cash था। पिछले बंद किए दिन से अपने आप भरता है; अलग था तो बदल दें।" /><input className={inp} inputMode="decimal" value={f.opening} onChange={(e) => setF({ ...f, opening: e.target.value })} /></label>
        <div className="mt-2 divide-y divide-border">
          {row("+", "Cash that came in", "आया हुआ cash", x.cashIn, "text-good")}
          {row("−", "Cash expenses", "cash ख़र्चे", x.expenses)}
          {row("−", "Cash paid to suppliers", "सप्लायर को दिया cash", x.suppliers)}
        </div>
        <label className={`${lab} mt-2`}>{T("Cash put in the bank ₹", "बैंक में जमा किया cash ₹")}<FieldTip lang={lang} en="Cash you took out of the drawer today and put in the bank. Leave empty if none." hi="आज दराज़ से निकालकर बैंक में जमा किया cash। नहीं किया तो खाली छोड़ें।" /><input className={inp} inputMode="decimal" value={f.bank} onChange={(e) => setF({ ...f, bank: e.target.value })} /></label>
        <p className="mt-3 flex items-baseline justify-between gap-3 border-t-2 border-brand/40 pt-2"><span className="text-sm font-bold">{T("Should be in the drawer", "दराज़ में होना चाहिए")}</span><span className="text-xl font-bold tabular-nums">{inr(now.expected)}</span></p>
        {other.length > 0 && <p className="mt-1 text-[12px] text-muted">{T("Not in the drawer", "दराज़ में नहीं")}: {other.map((m) => `${m === "upi" ? "UPI" : m === "card" ? T("Card", "कार्ड") : T("Bank", "बैंक")} ${inr(x.money[m])}`).join(" · ")}</p>}
      </section>

      <section className="space-y-2 rounded-2xl border-2 border-brand/40 bg-surface p-3">
        <label className={lab}>{T("Cash you counted ₹", "गिना हुआ cash ₹")}<input className={inp} inputMode="decimal" value={f.counted} onChange={(e) => setF({ ...f, counted: e.target.value })} /></label>
        {now.diff !== null && <p className={`text-sm font-bold ${now.diff === 0 ? "text-good" : now.diff < 0 ? "text-danger" : "text-amber-700"}`}>{now.diff === 0 ? T("✅ The cash matches.", "✅ cash पूरा मिल गया।") : now.diff < 0 ? T(`${inr(-now.diff)} is short.`, `${inr(-now.diff)} कम है।`) : T(`${inr(now.diff)} is over.`, `${inr(now.diff)} ज़्यादा है।`)}</p>}
        <label className={lab}>{T("Note (optional)", "नोट (ज़रूरी नहीं)")}<input className={inp} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></label>
        {note && <p className={`text-sm font-semibold ${note.ok ? "text-good" : "text-danger"}`}>{note.t}</p>}
        <button type="button" disabled={busy} onClick={() => void save()} className="w-full rounded-xl grad-brand px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">{d.row?.counted_paise != null ? T("Save the correction", "सुधार save करें") : T("Close the day", "दिन बंद करें")}</button>
        {d.row?.closed_at && <p className="text-[12px] text-muted">{T("Closed by", "बंद किया")}: {d.row.closed_by_name || "—"}</p>}
      </section>

      {(d.past ?? []).length > 0 && (
        <section className="rounded-2xl border border-border bg-surface p-3">
          <p className="text-sm font-bold">{T("Days closed", "बंद किए दिन")}</p>
          <ul className="mt-1 divide-y divide-border text-[13px]">{(d.past ?? []).map((p) => { const df = (p.counted_paise ?? 0) - p.expected_paise; return (
            <li key={p.day} className="flex items-baseline justify-between gap-2 py-1.5"><span>{dayWord(p.day)} <span className="text-muted">· {T("counted", "गिना")} {inr(p.counted_paise ?? 0)}{p.bank_paise ? ` · ${T("bank", "बैंक")} ${inr(p.bank_paise)}` : ""}</span></span>
              <span className={`shrink-0 font-semibold ${df === 0 ? "text-good" : df < 0 ? "text-danger" : "text-amber-700"}`}>{df === 0 ? T("matched", "पूरा") : df < 0 ? T(`${inr(-df)} short`, `${inr(-df)} कम`) : T(`${inr(df)} over`, `${inr(df)} ज़्यादा`)}</span></li>); })}</ul>
        </section>
      )}
    </div>
  );
}
