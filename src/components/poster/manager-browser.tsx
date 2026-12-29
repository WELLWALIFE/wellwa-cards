"use client";
// The AI Manager's live-window browser on the screen (src/lib/live-browser.ts, /api/manager/browser):
//   · BrowserLive: the live view of a job in a frame inside the popup, the red Stop, and the line that passwords, OTPs and payments are
//     the owner's to type there; it looks at the job every few seconds while it runs;
//   · ManagerBrowserSwitch: the shop's switch on the set-up page. No key on the server = no button: "switched on after the owner's
//     browser account" with the price line;
//   · ManagerBrowserHistory: "what the browser did", under the work page.
import { useCallback, useEffect, useRef, useState } from "react";
import { ExternalLink, LoaderCircle, Lock, Square } from "lucide-react";
import { api } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { Toggle } from "@/components/poster/automations";
import type { BrowserView } from "@/lib/gm-tell-calc";

type State = { key: boolean; shop: boolean; ready: boolean; max: number; used: number; tasks: BrowserView[] };
const PRICE = { en: "about ₹500 a month", hi: "क़रीब ₹500 महीना" };
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const STATUS: Record<BrowserView["status"], [string, string]> = { running: ["Running", "चल रहा है"], done: ["Done", "पूरा"], stopped: ["Stopped", "रोका"], failed: ["Not finished", "पूरा नहीं हुआ"] };
const statusCls: Record<BrowserView["status"], string> = { running: "text-brand-ink", done: "text-good", stopped: "text-muted", failed: "text-danger" };

/** The safety line, said wherever the window is. */
export const SAFETY_LINE = { en: "Password, OTP and payment: you type them yourself in this window; the AI never sees them.", hi: "Password, OTP और payment: इस window में आप ख़ुद लिखेंगे; AI को ये कभी नहीं मिलते।" };

/** One job's live window in the popup. Looks again every 5 seconds while it runs. */
export function BrowserLive({ view, hi }: { view: BrowserView; hi: boolean }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const [t, setT] = useState(view);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [big, setBig] = useState(false);
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  const look = useCallback(async () => {
    const r = await api<{ task?: BrowserView }>(`/api/manager/browser?id=${encodeURIComponent(view.id)}`, { fresh: true }).catch(() => null);
    if (live.current && r?.ok && r.data.task) setT(r.data.task);
  }, [view.id]);
  useEffect(() => {
    if (t.status !== "running") return;
    const h = setInterval(() => void look(), 5_000);
    return () => clearInterval(h);
  }, [t.status, look]);
  async function stop() {
    if (busy) return;
    setBusy(true); setErr("");
    const r = await api<{ task?: BrowserView; error?: string }>("/api/manager/browser", { method: "POST", json: { action: "stop", id: view.id } }).catch(() => null);
    setBusy(false);
    if (r?.ok && r.data.task) setT(r.data.task); else setErr(r?.data?.error || T("Could not stop it. Try again.", "रोक नहीं पाया। फिर से दबाएँ।"));
  }
  const running = t.status === "running";
  return (
    <div className="space-y-2 rounded-2xl border border-border bg-surface p-3">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold">🌐 {t.site || T("Live browser", "Live browser")}</p>
          <p className="truncate text-xs text-muted">{t.job}</p>
        </div>
        {running
          ? <button type="button" onClick={() => void stop()} disabled={busy} className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl bg-red-600 px-3 text-sm font-semibold text-white disabled:opacity-60">{busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Square className="h-4 w-4 fill-current" />} Stop</button>
          : <span className={`shrink-0 text-xs font-semibold ${statusCls[t.status]}`}>{T(...STATUS[t.status])}</span>}
      </div>
      <p className="flex items-start gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2 text-xs"><Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" /><span>{T(SAFETY_LINE.en, SAFETY_LINE.hi)}</span></p>
      {running && t.live_url && (
        <iframe src={t.live_url} title={T("The browser, live", "Browser, live")} allow="clipboard-read; clipboard-write" className={`w-full rounded-xl border border-border bg-black ${big ? "h-[70vh]" : "h-72 sm:h-96"}`} />
      )}
      {running && !t.live_url && <p className="flex items-center gap-2 text-sm text-muted"><LoaderCircle className="h-4 w-4 animate-spin" /> {T("Opening the window…", "Window खुल रही है…")}</p>}
      {running && t.live_url && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button type="button" onClick={() => setBig((v) => !v)} className="min-h-9 rounded-lg border border-border px-2.5 font-semibold">{big ? T("Smaller", "छोटा करें") : T("Bigger", "बड़ा करें")}</button>
          <a href={t.live_url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-border px-2.5 font-semibold text-brand-ink"><ExternalLink className="h-3.5 w-3.5" /> {T("Open in a new tab", "नई tab में खोलें")}</a>
          <span className="text-muted">{T(`${t.steps} steps · stops by itself after 20 minutes`, `${t.steps} कदम · 20 मिनट बाद अपने आप रुकेगा`)}</span>
        </div>
      )}
      {!running && (t.result || t.status !== "done") && <p className="whitespace-pre-wrap text-sm">{t.result || T("Nothing came back from the browser.", "Browser से कुछ वापस नहीं आया।")}</p>}
      {!running && <p className="text-[11px] text-muted">{T(`${t.steps} steps · about ₹${t.cost_estimate} (a guess, not the bill)`, `${t.steps} कदम · क़रीब ₹${t.cost_estimate} (अंदाज़ा, bill नहीं)`)}</p>}
      {err && <p className="text-sm text-danger">{err}</p>}
    </div>
  );
}

/** The state of the feature for this shop, read once; `reload` reads it again. */
function useBrowserState() {
  const [s, setS] = useState<State | null>(null);
  const [gone, setGone] = useState(false);
  const load = useCallback(async () => {
    const r = await api<State>("/api/manager/browser", { fresh: true }).catch(() => null);
    if (r?.ok) setS(r.data); else setGone(true);
  }, []);
  useEffect(() => { void load(); }, [load]);
  return { s, gone, load };
}

/** The set-up page's line: "Live browser: let the AI work on other websites while I watch". */
export function ManagerBrowserSwitch() {
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const { s, gone, load } = useBrowserState();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function flip() {
    if (!s || busy) return;
    setBusy(true); setErr("");
    const r = await api<{ ok?: boolean; error?: string }>("/api/manager/browser", { method: "POST", json: { action: "switch", on: !s.shop } }).catch(() => null);
    setBusy(false);
    if (!r?.ok) setErr(r?.data?.error || T("Could not save. Try again.", "Save नहीं हुआ, फिर से करें।"));
    await load();
  }
  if (gone) return null;
  return (
    <section id="browser" className="rounded-2xl border border-border bg-surface p-4">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-bold">🌐 {T("Live browser: let the AI work on other websites while I watch", "Live browser: AI दूसरी websites पर काम करे, मैं देखता रहूँ")}</h2>
          <p className="mt-0.5 text-xs text-muted">{T("IndiaMART, JustDial, Amazon Seller, a supplier's site, a government portal: tell the AI Manager the job, it opens a browser and you watch it live in the popup. Password, OTP and payment you type yourself; the AI never sees them. 20 minutes a job, 10 jobs a day.", "IndiaMART, JustDial, Amazon Seller, supplier की site, सरकारी portal: AI Manager को काम बताएँ, वो browser खोलकर करेगा और आप popup में live देखेंगे। Password, OTP और payment आप ख़ुद लिखेंगे; AI को कभी नहीं मिलते। एक काम 20 मिनट, दिन में 10 काम।")}</p>
        </div>
        {!s ? <LoaderCircle className="h-4 w-4 animate-spin text-muted" /> : s.key && s.ready ? <Toggle on={s.shop} busy={busy} label={T("Live browser", "Live browser")} onClick={() => void flip()} /> : null}
      </div>
      {s && !s.key && <p className="mt-2 rounded-xl bg-surface2 p-2.5 text-xs"><Lock className="mr-1 inline h-3.5 w-3.5 text-muted" />{T(`Switched on after the owner's browser account (${PRICE.en}).`, `Shubhora के browser account के बाद चालू होगा (${PRICE.hi})।`)}</p>}
      {s && s.key && !s.ready && <p className="mt-2 rounded-xl bg-surface2 p-2.5 text-xs">{T("Being switched on (one database step is pending).", "चालू किया जा रहा है (database का एक step बाकी है)।")}</p>}
      {s && s.key && s.ready && s.shop && <p className="mt-2 text-xs text-muted">{T(`Say it to the AI Manager: “list my shop on JustDial”, “download the GST return from the portal”. Today: ${s.used} of ${s.max} jobs.`, `AI Manager से कहें: “JustDial पर मेरी दुकान डालो”, “portal से GST return download करो”। आज: ${s.max} में से ${s.used} काम।`)}</p>}
      {err && <p className="mt-2 text-sm text-danger">{err}</p>}
    </section>
  );
}

/** "What the browser did", under the work page. Nothing is drawn while the feature is off and nothing was ever done. */
export function ManagerBrowserHistory() {
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const { s } = useBrowserState();
  if (!s || (!s.tasks.length && !(s.key && s.shop))) return null;
  return (
    <section className="rounded-2xl border border-border bg-surface p-4">
      <h2 className="text-sm font-bold">🌐 {T("What the browser did", "Browser ने क्या किया")}</h2>
      <p className="mt-0.5 text-xs text-muted">{T(`Jobs on other websites, done by the AI Manager while you watched. Today: ${s.used} of ${s.max}.`, `दूसरी websites पर AI Manager के किए काम, जो आपने देखते हुए करवाए। आज: ${s.max} में से ${s.used}।`)}</p>
      {s.tasks.length === 0 ? <p className="mt-3 text-sm text-muted">{T("Nothing yet. Tell the AI Manager a job on another website.", "अभी कुछ नहीं। AI Manager को किसी दूसरी website का काम बताएँ।")}</p> : (
        <ul className="mt-3 divide-y divide-border">
          {s.tasks.map((t) => (
            <li key={t.id} className="py-2.5">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{t.site || T("A website", "एक website")} <span className="font-normal text-muted">· {when(t.started_at)}</span></p>
                  <p className="text-xs text-ink">{t.job}</p>
                  {t.result && t.status !== "running" && <p className="mt-0.5 text-xs text-muted">“{t.result.slice(0, 300)}”</p>}
                </div>
                <span className={`shrink-0 text-xs font-semibold ${statusCls[t.status]}`}>{T(...STATUS[t.status])}</span>
              </div>
              <p className="text-[11px] text-muted">{T(`${t.steps} steps · about ₹${t.cost_estimate}`, `${t.steps} कदम · क़रीब ₹${t.cost_estimate}`)}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
