"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, ChevronLeft, Share2, BarChart3 } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { goBack } from "@/lib/nav-back";
import { Guide } from "@/components/poster/guide";
import Link from "next/link";
import { didLines, notInUse, type Did } from "@/lib/report-did";
import { ReportsDoor } from "@/components/mobile/reports-door";

type R = { leadsWon?: number; staff?: { name: string; leads: number; bills: number }[]; sale?: number; received?: number; days: number; posters: number; posts: { facebook: number; instagram: number; whatsapp: number; google?: number }; reach: number | null; leads: number; leadsHot: number; videos: number; learned: number; calendarPlanned: number; aiReplies?: number; aiRepliesMore?: boolean; bills?: number; fbOn?: boolean; googleOn?: boolean };
const didOf = (r: R): Did => ({ aiReplies: r.aiReplies ?? 0, aiRepliesMore: r.aiRepliesMore, bills: r.bills ?? 0, fbOn: r.fbOn ?? true, googleOn: r.googleOn ?? true, posts: r.posts.facebook + r.posts.instagram + r.posts.whatsapp + (r.posts.google ?? 0), posters: r.posters, calendarPlanned: r.calendarPlanned });
export default function ReportPage() {
  const router = useRouter(); const { lang } = useT(); const hi = lang !== "en";
  const [days, setDays] = useState(30);
  const [d, setD] = useState<{ report: R; text: string } | null>(null);
  // A report that fails to load says so (with a retry) where the numbers would be — never an endless spinner; a blocked Share says so under the Share button.
  const [err, setErr] = useState("");
  const [shareErr, setShareErr] = useState("");
  const [tick, setTick] = useState(0);
  useEffect(() => { (async () => {
    if (!(await isLoggedIn())) { router.replace("/login?next=/poster/report"); return; }
    setD(null); setErr(""); setShareErr("");
    try {
      const r = await api<{ report: R; text: string }>(`/api/poster/report?days=${days}`);
      if (r.ok) setD(r.data); else setErr(hi ? "Report नहीं खुली। फिर से कोशिश करें।" : "Could not open the report. Please try again.");
    } catch { setErr(hi ? "अभी internet नहीं है। Connection देखकर फिर कोशिश करें।" : "No internet right now. Check your connection and try again."); }
  })(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router, days, tick]);
  const tile = (l: string, v: string | number, sub?: string) => <div className="rounded-xl border border-border p-3"><p className="text-2xl font-bold">{v}</p><p className="text-xs text-muted">{l}{sub ? ` · ${sub}` : ""}</p></div>;
  return (
    <div className="space-y-4">
      {/* One way in (the Report button on Social): Back = the screen the owner was just on; opened fresh by address, Social. */}
      <div className="flex items-center gap-2"><button type="button" onClick={() => goBack(router, "/poster/social")} className="text-muted" aria-label={hi ? "पीछे" : "Back"}><ChevronLeft className="h-5 w-5" /></button><h1 className="text-lg font-bold flex-1 flex items-center gap-1.5"><BarChart3 className="h-5 w-5 text-brand" /> {hi ? "Marketing report" : "Marketing report"}</h1></div>
      <ReportsDoor at="marketing" hi={hi} />
      <Guide hi="आपकी marketing का हिसाब — कितने poster, post, reach, leads। हर महीने की 1 तारीख को WhatsApp पर भी आता है।" en="Your marketing scorecard — posters, posts, reach, leads. Also sent to WhatsApp on the 1st of every month." />
      <div className="flex gap-2">{[7, 30, 90].map((n) => <button key={n} type="button" onClick={() => setDays(n)} className={`rounded-full border px-3 py-1.5 text-sm ${days === n ? "border-brand bg-brand-soft text-brand-ink font-semibold" : "border-border"}`}>{n} {hi ? "दिन" : "days"}</button>)}</div>
      {!d ? (err
        ? <div className="py-12 text-center space-y-3"><p className="text-sm text-danger">{err}</p><button type="button" onClick={() => setTick((n) => n + 1)} className="rounded-xl grad-brand px-5 py-2.5 text-sm font-semibold text-white">{hi ? "फिर से कोशिश करें" : "Try again"}</button></div>
        : <div className="py-16 grid place-items-center"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>) : (
        <>
          {didLines(didOf(d.report), hi).length > 0 && (
            <div className="rounded-xl border border-border bg-brand-soft/40 p-3">
              <p className="text-sm font-bold">{hi ? `पिछले ${d.report.days} दिन में app ने आपके लिए यह किया` : `What the app did for you in the last ${d.report.days} days`}</p>
              <ul className="mt-1.5 space-y-1 text-sm">{didLines(didOf(d.report), hi).map((l) => <li key={l} className="flex gap-2"><span aria-hidden>✅</span><span>{l}</span></li>)}</ul>
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            {tile(hi ? "Posters बने" : "Posters made", d.report.posters)}
            {tile(hi ? "Posts हुईं" : "Posts published", d.report.posts.facebook + d.report.posts.instagram + d.report.posts.whatsapp + (d.report.posts.google ?? 0), `FB ${d.report.posts.facebook} · IG ${d.report.posts.instagram} · Status ${d.report.posts.whatsapp} · Google ${d.report.posts.google ?? 0}`)}
            {tile(hi ? "Facebook reach" : "Facebook reach", d.report.reach === null ? "—" : d.report.reach.toLocaleString("en-IN"))}
            {tile(hi ? "नई leads" : "New leads", d.report.leads, `hot ${d.report.leadsHot}${d.report.leadsWon ? (hi ? ` · ग्राहक बने ${d.report.leadsWon}` : ` · won ${d.report.leadsWon}`) : ""}`)}
            {tile(hi ? "Product videos" : "Product videos", d.report.videos)}
            {tile(hi ? "Bot ने सीखा" : "Bot learned", d.report.learned)}
            {d.report.aiReplies !== undefined && tile(hi ? "AI के जवाब" : "AI replies", `${d.report.aiReplies.toLocaleString("en-IN")}${d.report.aiRepliesMore ? "+" : ""}`)}
            {d.report.bills !== undefined && tile(hi ? "बिल बने" : "Bills made", d.report.bills)}
            {!!d.report.sale && tile(hi ? "बिक्री" : "Sale", `₹${Math.round(d.report.sale / 100).toLocaleString("en-IN")}`, hi ? "इन दिनों के बिल" : "bills of these days")}
            {!!d.report.sale && tile(hi ? "पैसा मिला" : "Money received", `₹${Math.round((d.report.received ?? 0) / 100).toLocaleString("en-IN")}`, hi ? `बाक़ी ₹${Math.round((d.report.sale - (d.report.received ?? 0)) / 100).toLocaleString("en-IN")}` : `still to come ₹${Math.round((d.report.sale - (d.report.received ?? 0)) / 100).toLocaleString("en-IN")}`)}
          </div>
          {!!d.report.staff?.length && (
            <div className="rounded-xl border border-border p-3">
              <p className="text-sm font-bold">{hi ? `टीम: पिछले ${d.report.days} दिन` : `Team: the last ${d.report.days} days`}</p>
              <ul className="mt-1.5 divide-y divide-border text-sm">{d.report.staff.map((s, i) => <li key={i} className="flex items-center justify-between gap-2 py-1.5"><span className="min-w-0 truncate font-semibold">{s.name}</span><span className="shrink-0 text-xs text-muted">{hi ? `नई leads मिलीं ${s.leads} · बिल बनाए ${s.bills}` : `new leads given ${s.leads} · bills made ${s.bills}`}</span></li>)}</ul>
            </div>
          )}
          {d.report.aiReplies !== undefined && notInUse(didOf(d.report), hi).length > 0 && (
            <div className="rounded-xl border border-border p-3">
              <p className="text-sm font-bold">{hi ? "यह आपके पास है, पर इन दिनों काम में नहीं आया" : "You have these, but they stood idle in these days"}</p>
              <ul className="mt-1.5 space-y-2 text-sm">{notInUse(didOf(d.report), hi).map((l) => <li key={l.href}><Link href={l.href} className="flex min-h-[44px] items-center gap-2 text-left"><span aria-hidden>👉</span><span className="flex-1">{l.text}</span><span className="shrink-0 font-semibold text-brand">{hi ? "खोलें" : "Open"}</span></Link></li>)}</ul>
            </div>
          )}
          <p className="text-xs text-muted">{hi ? `आगे ${d.report.calendarPlanned} दिन planned हैं। हर महीने की 1 तारीख को ये report आपके WhatsApp पर भी आएगी।` : `${d.report.calendarPlanned} days planned ahead. This report is also sent to your WhatsApp on the 1st of every month.`}</p>
          <button type="button" onClick={() => { setShareErr(""); const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> }; if (nav.share) nav.share({ text: d.text }).catch(() => {}); else if (!window.open(`https://wa.me/?text=${encodeURIComponent(d.text)}`, "_blank")) setShareErr(hi ? "WhatsApp नहीं खुला — browser ने window रोकी है। Pop-up की अनुमति देकर फिर दबाएँ।" : "WhatsApp did not open — the browser blocked the window. Allow pop-ups and tap again."); }} className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 py-3 text-sm font-semibold text-white"><Share2 className="h-4 w-4" /> {hi ? "Report share करें" : "Share report"}</button>
          {shareErr && <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">{shareErr}</p>}
        </>
      )}
    </div>
  );
}
