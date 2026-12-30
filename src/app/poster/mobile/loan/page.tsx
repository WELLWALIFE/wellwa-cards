"use client";
// Loan readiness (lib/loan-ready.ts): the one page a bank asks for, from the shop's own books — twelve months of sales, GST filed or not,
// bank credits, udhaar share, how old the business is, the typical band (indicative, NOT an offer), the papers to carry, the government
// schemes with their official addresses, the file for the bank, and a WhatsApp the owner sends to their CA or bank themselves.
// THE LAW: only a bank or an RBI-licensed NBFC lends. Shubhora lends nothing, promises nothing, takes no fee, has no partner links.
import { noLoad } from "@/lib/say";
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Download, ExternalLink, LoaderCircle, MessageCircle } from "lucide-react";
import { shopLabel, useGeneral } from "@/components/mobile/general";
import { MsHelp } from "@/components/mobile/page-help";
import { useWorkspace } from "@/components/orders/orders-common";
import { ErrNote } from "@/components/poster/err-note";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { inrIndian } from "@/lib/payment-sound";
import { monthWord, type Readiness } from "@/lib/loan-ready";

type Answer = { shop: string; today: string; r: Readiness; ask: { hi: string; en: string }; owner: boolean };
type Tab = "report" | "months" | "papers" | "schemes";
const TABS: { key: Tab; en: string; hi: string }[] = [{ key: "report", en: "Report", hi: "Report" }, { key: "months", en: "12 months", hi: "12 महीने" }, { key: "papers", en: "Papers", hi: "काग़ज़" }, { key: "schemes", en: "Govt schemes", hi: "सरकारी schemes" }];
const pc = (bp: number | null) => (bp === null ? "—" : `${Math.round(bp / 100)} %`);
const Row = ({ k, v, b }: { k: string; v: string; b?: boolean }) => <div className="flex items-start justify-between gap-3 py-1.5 text-sm"><span className="text-muted">{k}</span><span className={`text-right ${b ? "font-bold" : "font-semibold"}`}>{v}</span></div>;

function Loan() {
  const router = useRouter();
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const g = useGeneral(), ws = useWorkspace(), asQ = ws.q ? `?${ws.q}` : "";
  const [tab, setTab] = useState<Tab>("report");
  const [d, setD] = useState<Answer | null>(null), [err, setErr] = useState(""), [busy, setBusy] = useState("");
  const load = useCallback(async () => {
    try { const r = await api<Answer & { error?: string; hi?: string }>(`/api/mobile/loan${ws.q ? `?${ws.q}` : ""}`, { fresh: true }); if (!r.ok) { setErr((hi && r.data?.hi) || r.data?.error || noLoad()); return; } setErr(""); setD(r.data); }
    catch { setErr(hi ? "इंटरनेट नहीं है।" : "No internet."); }
  }, [ws.q, hi]);
  useEffect(() => { (async () => { if (navigator.onLine && !(await isLoggedIn())) router.replace(`/login?next=${encodeURIComponent(location.pathname)}`); })(); }, [router]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);

  async function file(f: "xlsx" | "pdf") {
    setBusy(f);
    try {
      const { getBrowserSupabase } = await import("@/lib/supabase/browser");
      const token = (await getBrowserSupabase()?.auth.getSession())?.data.session?.access_token ?? "";
      const r = await fetch(`/api/mobile/loan?f=${f}&lang=${hi ? "hi" : "en"}${ws.q ? `&${ws.q}` : ""}`, { headers: { authorization: `Bearer ${token}` } });
      if (!r.ok) { const j = await r.json().catch(() => ({})); setErr((hi && j.hi) || j.error || T("Could not make the file.", "File नहीं बनी।")); setBusy(""); return; }
      const u = URL.createObjectURL(await r.blob()), a = document.createElement("a"); a.href = u; a.download = /filename="([^"]+)"/.exec(r.headers.get("content-disposition") ?? "")?.[1] ?? `loan-readiness.${f}`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 2000);
    } catch { setErr(T("No internet.", "इंटरनेट नहीं है।")); }
    setBusy("");
  }
  const r = d?.r;
  const chip = (on: boolean) => `min-h-10 rounded-xl border px-3 text-sm font-semibold ${on ? "border-brand bg-brand text-white" : "border-border bg-surface"}`;
  return (
    <div className="space-y-3">
      <Link href={`/poster/mobile${asQ}`} className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-muted"><ArrowLeft className="h-4 w-4" /> {shopLabel(g, hi)}</Link>
      <h1 className="text-lg font-bold">{T("Loan readiness", "Loan की तैयारी")}</h1>
      <MsHelp k="loan" />
      <p className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[12px] text-amber-900">{T("Shubhora gives no loan and promises none: only a bank or an RBI-licensed NBFC can. This page only puts your own figures in the shape a bank reads. Figures marked indicative are not an offer.", "Shubhora कोई loan नहीं देता, न वादा करता है: सिर्फ़ bank या RBI-licensed NBFC दे सकता है। यह page बस आपके अपने आँकड़े उस रूप में रखता है जो bank पढ़ता है। 'अंदाज़ा' लिखे आँकड़े offer नहीं हैं।")}</p>
      <div className="flex flex-wrap gap-2">{TABS.map((t) => <button key={t.key} type="button" aria-pressed={tab === t.key} onClick={() => setTab(t.key)} className={chip(tab === t.key)}>{hi ? t.hi : t.en}</button>)}</div>
      {err && <ErrNote err={err} again={() => void load()} tight />}
      {!err && !d && <div className="grid place-items-center py-16"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>}
      {r && d && tab === "report" && (
        <>
          <section className="rounded-2xl border border-border bg-surface p-4">
            <div className="flex items-end justify-between gap-3"><div><p className="text-[12px] font-semibold text-muted">{T("Readiness", "तैयारी")}</p><p className="text-3xl font-bold">{r.score.points}<span className="text-base text-muted"> / 100</span></p></div><p className="text-right text-[11px] text-muted">{d.shop}<br />{d.today}</p></div>
            <ul className="mt-2 space-y-1 text-[13px]">{r.score.lines.map((l) => <li key={l.key} className="flex gap-2"><span className={l.ok === null ? "text-muted" : l.ok ? "text-good" : "text-danger"}>{l.ok === null ? "·" : l.ok ? "✓" : "✗"}</span><span>{hi ? l.hi : l.en}</span></li>)}</ul>
          </section>
          <section className="rounded-2xl border border-border bg-surface px-4 py-2 divide-y divide-border">
            <Row k={T("Sales, last 12 months", "बिक्री, पिछले 12 महीने")} v={inrIndian(r.turnover12)} b />
            <Row k={T("Average a month", "महीने का औसत")} v={`${inrIndian(r.avgMonth)} · ${r.activeMonths} ${T("months", "महीने")}`} />
            <Row k={T("Came through the bank", "Bank से आया")} v={r.bankBp === null ? T("statement not read in", "statement नहीं पढ़ी") : `${inrIndian(r.bankIn12)} (${pc(r.bankBp)})`} />
            <Row k={T("Sold on udhaar", "उधार पर बिका")} v={pc(r.creditBp)} />
            <Row k={T("Udhaar outstanding", "उधार बाक़ी")} v={inrIndian(r.udhaarOpen)} />
            <Row k="GST" v={!r.gst.on ? T("not registered", "registered नहीं") : `${r.gst.filed.length}/${r.gst.due.length} ${T("months filed", "महीने भरे")}${r.gst.missing.length ? ` · ${T("missing", "बाक़ी")}: ${r.gst.missing.map((m) => monthWord(m, hi)).join(", ")}` : ""}`} />
            <Row k={T("Business running", "कारोबार चल रहा")} v={r.ageMonths === null ? "—" : `${r.ageMonths} ${T("months", "महीने")}`} />
          </section>
          <section className="rounded-2xl border border-brand/40 bg-brand-soft/40 p-4">
            <p className="text-[12px] font-semibold text-muted">{T("Typical working-capital band at this turnover", "ऐसी turnover पर working capital का आम दायरा")}</p>
            <p className="text-xl font-bold">{r.range ? `${inrIndian(r.range.low)} – ${inrIndian(r.range.high)}` : T("Too little data yet (bills in at least 3 months)", "अभी आँकड़े कम हैं (कम से कम 3 महीनों में बिल)")}</p>
            <p className="mt-1 text-[11px] text-muted">{T("INDICATIVE, NOT AN OFFER. Banks commonly size working capital near 20 % of yearly turnover; the bank decides on its own rules, your credit history and papers. Term loans (a machine, a vehicle) are sized on the quotation instead.", "सिर्फ़ अंदाज़ा, OFFER नहीं। बैंक अक्सर working capital साल की turnover के क़रीब 20 % रखते हैं; फ़ैसला bank अपने नियमों, आपके credit history और काग़ज़ों से करता है। Term loan (मशीन, गाड़ी) quotation पर तय होता है।")}</p>
          </section>
          {r.bankBp === null && <p className="text-[12px] text-muted">{T("Read your bank statement into Books → Bank: a bank wants to see the money reach the account.", "अपनी bank statement बही-खाता → Bank में पढ़वाएँ: bank देखना चाहता है कि पैसा खाते में पहुँचा।")} <Link href={`/poster/mobile/books${asQ}`} className="font-semibold text-brand-ink">{T("Open", "खोलें")} →</Link></p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!!busy} onClick={() => void file("pdf")} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl grad-brand px-4 text-sm font-bold text-white disabled:opacity-60">{busy === "pdf" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} PDF</button>
            <button type="button" disabled={!!busy} onClick={() => void file("xlsx")} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-border bg-surface px-4 text-sm font-bold disabled:opacity-60">{busy === "xlsx" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Excel</button>
            <a href={`https://wa.me/?text=${encodeURIComponent(hi ? d.ask.hi : d.ask.en)}`} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#25D366] bg-surface px-4 text-sm font-bold text-[#128C7E]"><MessageCircle className="h-4 w-4" /> {T("Ask my CA / bank", "अपने CA / bank से पूछें")}</a>
          </div>
          <p className="text-[11px] text-muted">{T("The WhatsApp opens on your phone with the summary written; you choose whom to send it to. Nothing is sent by Shubhora.", "WhatsApp आपके फ़ोन पर सार लिखा हुआ खुलेगा; किसे भेजना है आप चुनें। Shubhora कुछ नहीं भेजता।")}</p>
        </>
      )}
      {r && tab === "months" && (
        <section className="overflow-x-auto rounded-2xl border border-border bg-surface">
          <table className="w-full text-[12px]"><thead><tr className="bg-brand-soft/40 text-left text-muted"><th className="px-2 py-1.5">{T("Month", "महीना")}</th><th className="px-2 py-1.5 text-right">{T("Net sales", "शुद्ध बिक्री")}</th><th className="px-2 py-1.5 text-right">{T("Bills", "बिल")}</th><th className="px-2 py-1.5 text-right">{T("Udhaar", "उधार")}</th><th className="px-2 py-1.5 text-right">{T("Bank in", "Bank में")}</th><th className="px-2 py-1.5">GST</th></tr></thead>
            <tbody>{r.months.map((m) => <tr key={m.month} className="border-t border-border"><td className="px-2 py-1.5 font-semibold">{monthWord(m.month, hi)}</td><td className="px-2 py-1.5 text-right">{inrIndian(m.net)}</td><td className="px-2 py-1.5 text-right">{m.bills}</td><td className="px-2 py-1.5 text-right">{inrIndian(m.credit)}</td><td className="px-2 py-1.5 text-right">{m.bankIn ? inrIndian(m.bankIn) : "—"}</td><td className="px-2 py-1.5">{m.gstFiled === null ? "—" : m.gstFiled ? <span className="text-good">✓</span> : <span className="text-danger">✗</span>}</td></tr>)}
              <tr className="border-t-2 border-border font-bold"><td className="px-2 py-1.5">{T("Total", "कुल")}</td><td className="px-2 py-1.5 text-right">{inrIndian(r.turnover12)}</td><td className="px-2 py-1.5 text-right">{r.months.reduce((a, m) => a + m.bills, 0)}</td><td className="px-2 py-1.5 text-right">{inrIndian(r.months.reduce((a, m) => a + m.credit, 0))}</td><td className="px-2 py-1.5 text-right">{inrIndian(r.bankIn12)}</td><td /></tr></tbody></table>
        </section>
      )}
      {r && tab === "papers" && (
        <section className="rounded-2xl border border-border bg-surface p-4">
          <p className="mb-2 text-sm font-bold">{T("Papers a bank or NBFC asks for", "Bank या NBFC जो काग़ज़ माँगता है")}</p>
          <ul className="space-y-2 text-[13px]">{r.checklist.map((c, i) => <li key={i} className="flex gap-2"><span className="text-muted">☐</span><span>{hi ? c.hi : c.en}</span></li>)}</ul>
        </section>
      )}
      {r && tab === "schemes" && (
        <div className="space-y-2">
          <p className="text-[12px] text-muted">{T("Official government addresses only. The ones in bold fit what your figures show. Limits change: check the portal.", "सिर्फ़ सरकारी पते। मोटे अक्षरों वाली आपके आँकड़ों पर बैठती हैं। Limit बदलती हैं: portal पर जाँचें।")}</p>
          {r.schemes.map((s) => (
            <section key={s.key} className={`rounded-2xl border p-3 ${s.fit ? "border-brand/40 bg-brand-soft/30" : "border-border bg-surface"}`}>
              <p className={`text-sm ${s.fit ? "font-bold" : "font-semibold"}`}>{s.name}</p>
              <p className="text-[13px]">{hi ? s.hi : s.en}</p>
              <p className="mt-1 text-[11px] text-muted">{T("For whom", "किसके लिए")}: {hi ? s.whoHi : s.whoEn}</p>
              <a href={s.url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-[12px] font-semibold text-brand-ink">{s.url.replace(/^https?:\/\/(www\.)?/, "")} <ExternalLink className="h-3 w-3" /></a>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

export default function LoanPage() {
  return <Suspense fallback={<div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>}><Loan /></Suspense>;
}
