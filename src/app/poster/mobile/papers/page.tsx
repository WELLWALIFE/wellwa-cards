"use client";
// All papers of the business that are not a bill (lib/papers.ts): what can be made, the list of each kind, and many challans → one bill.
import { noLoad, noNet } from "@/lib/say";
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, LoaderCircle, Plus, Search } from "lucide-react";
import { shopLabel, useGeneral } from "@/components/mobile/general";
import { MsHelp } from "@/components/mobile/page-help";
import { useWorkspace } from "@/components/orders/orders-common";
import { inr } from "@/lib/jewellery";
import type { MsAccess } from "@/lib/mobile-types";
import { PAPERS, isPaperKind, paperDef, statusWord, type PaperKind, type PaperRow } from "@/lib/papers";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { ErrNote } from "@/components/poster/err-note";

type Ans = { papers?: PaperRow[]; kinds?: PaperKind[]; access?: MsAccess; error?: string };

function Papers() {
  const router = useRouter(), sp = useSearchParams();
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const g = useGeneral(), ws = useWorkspace();
  const asQ = ws.q ? `?${ws.q}` : "", amp = ws.q ? `?${ws.q}&` : "?";
  const first = sp.get("kind");
  const [kind, setKind] = useState<PaperKind | "">(isPaperKind(first) ? first : "");
  const [q, setQ] = useState("");
  const [d, setD] = useState<Ans | null>(null);
  const [err, setErr] = useState("");
  const [making, setMaking] = useState(sp.get("new") === "1");
  const [pick, setPick] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  const load = useCallback(async (k: string, text: string) => {
    try {
      const r = await api<Ans>(`/api/mobile/papers?kind=${k}${text.trim() ? `&q=${encodeURIComponent(text.trim())}` : ""}${ws.q ? `&${ws.q}` : ""}`, { fresh: true });
      if (!r.ok) { setErr(r.data?.error || noLoad()); return; }
      setErr(""); setD(r.data);
    } catch { setErr(noNet()); }
  }, [ws.q]);
  useEffect(() => { (async () => { if (navigator.onLine && !(await isLoggedIn())) router.replace(`/login?next=${encodeURIComponent(location.pathname)}`); })(); }, [router]);
  useEffect(() => { const t = setTimeout(() => void load(kind, q), q ? 350 : 0); return () => clearTimeout(t); }, [kind, q, load]);

  const kinds = d?.kinds ?? [], can = (r: string) => !!d?.access && (d.access.owner || d.access.rights.includes(r as never));
  const makes = PAPERS.filter((p) => can(p.right) || (p.key === "voucher" && can("stock") && can("cost")));
  const hrefOf = (k: PaperKind) => (k === "po" ? `/poster/mobile/purchase${amp}order=1` : k === "grn" ? `/poster/mobile/purchase${asQ}` : `/poster/mobile/papers/new${amp}kind=${k}`);
  const papers = d?.papers ?? [], picked = papers.filter((p) => pick.includes(p.id));
  const who = (p: PaperRow) => p.party_phone || p.party_name.trim().toLowerCase();
  const billable = (p: PaperRow) => p.kind === "challan" && p.status === "open" && (!picked.length || who(picked[0]) === who(p));

  async function bill() {
    setBusy(true); setNote("");
    try {
      const r = await api<{ bill?: { id: string }; error?: string }>("/api/mobile/papers", { method: "POST", json: { as: ws.as || undefined, action: "bill", ids: pick } });
      if (r.ok && r.data.bill) { router.push(`/poster/mobile/bill/${r.data.bill.id}${amp}new=1`); return; }
      setNote(r.data?.error || T("Could not make the bill.", "बिल नहीं बना।"));
    } catch { setNote(T("No internet.", "इंटरनेट नहीं है।")); }
    setBusy(false);
  }
  const tab = (k: PaperKind | "", label: string) => <button key={k || "all"} type="button" onClick={() => { setD((x) => (x ? { ...x, papers: undefined } : x)); setPick([]); setKind(k); }} className={`min-h-10 shrink-0 rounded-xl border px-3 text-sm font-semibold ${kind === k ? "border-brand bg-brand text-white" : "border-border bg-surface"}`}>{label}</button>;

  return (
    <div className="space-y-3">
      <Link href={`/poster/mobile${asQ}`} className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-muted"><ArrowLeft className="h-4 w-4" /> {shopLabel(g, hi)}</Link>
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-lg font-bold">{T("Challan, order and other papers", "चालान, order और बाक़ी काग़ज़")}</h1>
        <button type="button" onClick={() => setMaking(!making)} aria-expanded={making} className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-xl grad-brand px-3 text-sm font-semibold text-white"><Plus className="h-4 w-4" /> {T("New", "नया")}</button>
      </div>
      <MsHelp k="papers" />
      {(making || (d?.papers && !papers.length && !q.trim() && !kind)) && (
        <section className="grid gap-2 sm:grid-cols-2">
          {makes.map((p) => (
            <Link key={p.key} href={hrefOf(p.key)} className="flex items-start gap-2.5 rounded-2xl border border-border bg-surface p-3 hover:border-brand">
              <span className="text-xl leading-none" aria-hidden>{p.emoji}</span><span><span className="block text-sm font-bold">{T(p.en, p.hi)}</span><span className="block text-[12px] text-muted">{T(p.noteEn, p.noteHi)}</span></span>
            </Link>
          ))}
        </section>
      )}
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">{tab("", T("All", "सब"))}{PAPERS.filter((p) => kinds.includes(p.key)).map((p) => tab(p.key, T(p.en, p.hi).replace(/ \(.*\)$/, "")))}</div>
      <div className="relative"><Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted" /><input className="w-full rounded-xl border border-border bg-surface py-2.5 pl-9 pr-3 text-sm" value={q} onChange={(e) => setQ(e.target.value)} placeholder={T("Name, mobile or paper number", "नाम, मोबाइल या काग़ज़ का नंबर")} /></div>
      {kind === "challan" && papers.some((p) => p.status === "open") && can("bill") && <p className="text-[12px] text-muted">{T("Tick the challans of one customer to make one bill of them.", "एक ग्राहक के चालान चुनें, सबका एक बिल बन जाएगा।")}</p>}
      {pick.length > 0 && (
        <div className="sticky top-2 z-10 flex items-center justify-between gap-2 rounded-2xl border-2 border-brand/40 bg-surface p-3 shadow-card">
          <span className="text-sm font-semibold">{T(`${pick.length} challan(s)`, `${pick.length} चालान`)} · {inr(picked.reduce((a, p) => a + p.total_paise, 0))}</span>
          <button type="button" disabled={busy} onClick={() => void bill()} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl grad-brand px-4 text-sm font-bold text-white disabled:opacity-50">{busy && <LoaderCircle className="h-4 w-4 animate-spin" />}{T("Make one bill", "एक बिल बनाएँ")}</button>
        </div>
      )}
      {note && <p role="alert" className="text-sm font-semibold text-danger">{note}</p>}
      {err && <ErrNote err={err} tight />}
      {!err && !d?.papers && <div className="grid place-items-center py-16"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>}
      {!err && d?.papers && !papers.length && (kind || q.trim()) && <div className="rounded-2xl border border-dashed border-border p-5 text-center text-sm text-muted"><p>{q.trim() ? T("Nothing matches.", "कुछ नहीं मिला।") : T("None yet.", "अभी कोई नहीं।")}</p>{!q.trim() && kind && makes.some((m) => m.key === kind) && <Link href={hrefOf(kind)} className="mt-3 inline-flex min-h-10 items-center rounded-xl grad-brand px-4 text-sm font-semibold text-white">{T("Make the first one", "पहला बनाएँ")}</Link>}</div>}
      <div className="space-y-2">
        {papers.map((p) => { const st = statusWord(p, hi), def = paperDef(p.kind); return (
          <div key={p.id} className="flex items-center gap-2 rounded-2xl border border-border bg-surface px-3 py-2.5">
            {kind === "challan" && can("bill") && p.status === "open" && <input type="checkbox" aria-label={`${T("Pick", "चुनें")} ${p.code}`} className="h-5 w-5 shrink-0" checked={pick.includes(p.id)} disabled={!billable(p)} onChange={(e) => setPick(e.target.checked ? [...pick, p.id] : pick.filter((x) => x !== p.id))} />}
            <Link href={`/poster/mobile/papers/${p.id}${asQ}`} className="flex min-w-0 flex-1 items-center justify-between gap-2">
              <span className="min-w-0"><span className="block truncate text-sm font-semibold"><span aria-hidden>{def.emoji}</span> {p.party_name || p.party_phone || "—"} <span className="font-normal text-muted">· {p.code}</span></span>
                <span className="block truncate text-[12px] text-muted">{new Date(p.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })} · {def.money ? p.meta.about || T(def.en, def.hi) : p.lines.map((l) => `${l.name} ×${l.qty}`).join(", ")}</span></span>
              <span className="shrink-0 text-right">{p.total_paise > 0 && <span className="block text-sm font-bold tabular-nums">{inr(p.total_paise)}</span>}<span className={`text-[12px] font-semibold ${st.tone === "good" ? "text-good" : st.tone === "wait" ? "text-amber-700" : "text-muted"}`}>{st.t}</span></span>
            </Link>
          </div>); })}
      </div>
    </div>
  );
}

export default function PapersPage() {
  return <Suspense fallback={<div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>}><Papers /></Suspense>;
}
