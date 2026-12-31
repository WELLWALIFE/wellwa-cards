"use client";
// Karigars of the shop and their cloth account: pieces / metres given and taken back, and the jobs they hold now.
// With migration 0161 (and the "money" right): the usual wage for one piece, and the month's piece-rate wage of each karigar.
import { useCallback, useEffect, useState } from "react";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ChevronLeft, LoaderCircle, Pencil, Phone, Plus, Trash2 } from "lucide-react";
import { api, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { rupees, type Karigar } from "@/lib/jobs";
import type { WageRow } from "@/lib/jobs-more";
import { useWorkspace } from "@/components/orders/orders-common";

type Ledger = Record<string, { piecesOut: number; piecesIn: number; metersOut: number; metersIn: number; openJobs: number }>;

export default function KarigarsPage() {
  const router = useRouter();
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const ws = useWorkspace();
  const [ks, setKs] = useState<Karigar[] | null>(null);
  const [ledger, setLedger] = useState<Ledger>({});
  const [f, setF] = useState({ name: "", phone: "", skill: "", rate: "" });
  const [more, setMore] = useState(false);
  const [month, setMonth] = useState("");   // "" = this month (the server says which)
  const [srvMonth, setSrvMonth] = useState("");
  const [wages, setWages] = useState<WageRow[] | null>(null);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState("");

  const load = useCallback(async () => {
    if (!(await isLoggedIn())) { router.replace("/login?next=/poster/orders/karigars"); return; }
    const p = new URLSearchParams(ws.q); if (month) p.set("month", month);
    const qs = p.toString();
    const r = await api<{ karigars: Karigar[]; ledger: Ledger; more?: boolean; month?: string; wages?: WageRow[] | null; error?: string }>(`/api/jobs/karigars${qs ? `?${qs}` : ""}`, { fresh: true });
    if (!r.ok) { setErr(r.data?.error || T("Could not load.", "Load नहीं हुआ।")); setKs([]); return; }
    setKs(r.data.karigars); setLedger(r.data.ledger); setMore(r.data.more === true); setWages(r.data.wages ?? null);
    setSrvMonth(r.data.month ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ws.q, router, month]);
  useEffect(() => { void load(); }, [load]);

  async function add() {
    setErr(""); setBusy(true);
    const r = await api<{ error?: string }>("/api/jobs/karigars", { method: "POST", json: { as: ws.as || undefined, name: f.name, phone: f.phone, skill: f.skill, ...(more ? { rate: f.rate } : {}) } });
    setBusy(false);
    if (!r.ok) { setErr(r.data.error || T("Could not save.", "सेव नहीं हुआ।")); return; }
    setF({ name: "", phone: "", skill: "", rate: "" }); void load();
  }
  async function toggle(k: Karigar) {
    await api("/api/jobs/karigars", { method: "PATCH", json: { as: ws.as || undefined, id: k.id, active: !k.active } });
    void load();
  }
  // A wrong name or number is corrected here; a karigar added by mistake is removed (only while no job is with them).
  const [edit, setEdit] = useState<{ id: string; name: string; phone: string; skill: string; rate: string } | null>(null);
  async function saveEdit() {
    if (!edit) return;
    setErr(""); setBusy(true);
    const r = await api<{ error?: string }>("/api/jobs/karigars", { method: "PATCH", json: { as: ws.as || undefined, id: edit.id, name: edit.name, phone: edit.phone, skill: edit.skill, ...(more ? { rate: edit.rate } : {}) } });
    setBusy(false);
    if (!r.ok) { setErr(r.data.error || T("Could not save.", "सेव नहीं हुआ।")); return; }
    setEdit(null); void load();
  }
  async function remove(k: Karigar) {
    if (!(await confirmSheet({ title: T(`Remove ${k.name} from the list?`, `${k.name} को list से हटाएँ?`), body: T("Old entries keep the name.", "पुरानी entries में नाम रहेगा।"), ok: T("Remove", "हटाएँ"), danger: true, hi }))) return;
    setErr("");
    const p = new URLSearchParams(ws.q); p.set("id", k.id);
    const r = await api<{ error?: string }>(`/api/jobs/karigars?${p}`, { method: "DELETE" });
    if (!r.ok) { setErr(r.data.error || T("Could not remove.", "हटा नहीं पाए।")); return; }
    void load();
  }
  const field = "w-full rounded-xl border border-border bg-bg px-3 py-2.5 text-sm outline-none focus:border-brand";
  if (!ks) return <div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;
  return (
    <div className="space-y-4 pb-10">
      <div className="flex items-center gap-2"><Link href="/poster/orders" className="text-muted" aria-label={T("Back", "पीछे")}><ChevronLeft className="h-5 w-5" /></Link><h1 className="text-lg font-bold">{T("Karigars", "कारीगर")}</h1></div>
      <section className="space-y-2 rounded-2xl border border-border bg-surface p-4 shadow-card">
        <p className="text-sm font-bold">{T("Add a karigar", "कारीगर जोड़ें")}</p>
        <div className={`grid gap-2 ${more ? "sm:grid-cols-4" : "sm:grid-cols-3"}`}>
          <input className={field} placeholder={T("Name", "नाम")} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <input className={field} placeholder={T("Mobile", "मोबाइल")} inputMode="numeric" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
          <input className={field} placeholder={T("Work (fall-pico, blouse…)", "काम (fall-pico, blouse…)")} value={f.skill} onChange={(e) => setF({ ...f, skill: e.target.value })} />
          {more && <input className={field} inputMode="decimal" placeholder={T("Wage for one piece ₹", "एक piece की मज़दूरी ₹")} value={f.rate} onChange={(e) => setF({ ...f, rate: e.target.value })} />}
        </div>
        {err && <p className="text-xs font-semibold text-danger">{err}</p>}
        <button type="button" onClick={() => void add()} disabled={busy || !f.name.trim()} className="inline-flex items-center gap-1 rounded-xl grad-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"><Plus className="h-4 w-4" /> {T("Add", "जोड़ें")}</button>
        <p className="text-[11px] text-muted">{T("This list is only for cloth and piece wages. Tailors and masters who use the app themselves, and all other staff, are added on the ", "ये list सिर्फ़ कपड़े और piece की मज़दूरी के लिए है। जो tailor / master खुद app चलाएँगे, और बाक़ी सारा staff, यहाँ जोड़ें: ")}<Link href="/poster/staff" className="font-semibold text-brand-ink">{T("Staff page", "Staff page")}</Link>.</p>
      </section>
      {more && wages && (
        <section className="space-y-2 rounded-2xl border border-border bg-surface p-4 shadow-card">
          <div className="flex flex-wrap items-center gap-2">
            <p className="flex-1 text-sm font-bold">{T("Wages by the piece", "Piece के हिसाब से मज़दूरी")}</p>
            <input type="month" aria-label={T("Month", "महीना")} className="rounded-xl border border-border bg-bg px-3 py-2 text-sm" value={month || srvMonth} onChange={(e) => { if (e.target.value) setMonth(e.target.value); }} />
          </div>
          {wages.length === 0 ? <p className="text-xs text-muted">{T("No job of a karigar became ready in this month.", "इस महीने किसी कारीगर का कोई job तैयार नहीं हुआ।")}</p> : (
            <ul className="divide-y divide-border text-sm">
              {wages.map((w) => (
                <li key={w.id} className="flex items-center justify-between gap-2 py-2">
                  <span className="min-w-0"><b className="block truncate">{w.name}</b><span className="block text-[11px] text-muted">{w.jobs} {T("jobs", "job")} · {w.pieces} {T("pieces", "pieces")}{w.noRate > 0 ? ` · ${w.noRate} ${T("pieces have no rate (not in the total)", "pieces का rate नहीं लिखा (कुल में नहीं)")}` : ""}</span></span>
                  <b className="shrink-0 tabular-nums">{rupees(w.paise)}</b>
                </li>
              ))}
              <li className="flex items-center justify-between gap-2 py-2 font-bold"><span>{T("Total", "कुल")}</span><span className="tabular-nums">{rupees(wages.reduce((a, w) => a + w.paise, 0))}</span></li>
            </ul>
          )}
          <p className="text-[11px] text-muted">{T("Pieces × rate of every job that became ready in the month. The rate is the one written on the job card, else the karigar's usual rate. Only a total to pay by: paying it is not written here.", "महीने में तैयार हुए हर job के pieces × rate। Rate वही जो job card पर लिखा है, नहीं तो कारीगर का आम rate। यह सिर्फ़ देने का कुल है: भुगतान यहाँ नहीं लिखा जाता।")}</p>
        </section>
      )}
      <ul className="space-y-2">
        {ks.map((k) => {
          const l = ledger[k.id] ?? { piecesOut: 0, piecesIn: 0, metersOut: 0, metersIn: 0, openJobs: 0 };
          const pcs = l.piecesOut - l.piecesIn, mtr = Math.round((l.metersOut - l.metersIn) * 100) / 100;
          return (
            <li key={k.id} className={`rounded-2xl border border-border bg-surface p-4 shadow-card ${k.active ? "" : "opacity-60"}`}>
              {edit?.id === k.id ? (
                <div className={`grid gap-2 ${more ? "sm:grid-cols-[1fr_1fr_1fr_1fr_auto]" : "sm:grid-cols-[1fr_1fr_1fr_auto]"}`}>
                  <input className={field} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder={T("Name", "नाम")} />
                  <input className={field} value={edit.phone} inputMode="numeric" onChange={(e) => setEdit({ ...edit, phone: e.target.value })} placeholder={T("Mobile", "मोबाइल")} />
                  <input className={field} value={edit.skill} onChange={(e) => setEdit({ ...edit, skill: e.target.value })} placeholder={T("Work", "काम")} />
                  {more && <input className={field} inputMode="decimal" value={edit.rate} onChange={(e) => setEdit({ ...edit, rate: e.target.value })} placeholder={T("Wage for one piece ₹", "एक piece की मज़दूरी ₹")} />}
                  <span className="flex gap-1"><button type="button" disabled={busy || !edit.name.trim()} onClick={() => void saveEdit()} className="inline-flex items-center gap-1 rounded-xl bg-brand px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"><Check className="h-3.5 w-3.5" />{T("Save", "सेव")}</button><button type="button" onClick={() => setEdit(null)} className="rounded-xl border border-border px-3 py-2 text-xs">{T("Cancel", "रहने दें")}</button></span>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <b className="flex-1 text-sm">{k.name}{k.skill && <span className="font-normal text-muted"> · {k.skill}</span>}{more && (k.rate_paise ?? 0) > 0 && <span className="font-normal text-muted"> · {rupees(k.rate_paise ?? 0)} {T("a piece", "एक piece")}</span>}</b>
                  {k.phone && <a href={`tel:${k.phone}`} className="inline-flex items-center gap-1 text-xs text-brand-ink"><Phone className="h-3.5 w-3.5" /> {k.phone}</a>}
                  <button type="button" onClick={() => setEdit({ id: k.id, name: k.name, phone: k.phone.replace(/^\+91/, ""), skill: k.skill, rate: k.rate_paise ? String(k.rate_paise / 100) : "" })} aria-label={T("Edit", "बदलें")} className="inline-flex items-center gap-1 text-xs text-muted"><Pencil className="h-3.5 w-3.5" /></button>
                  <button type="button" onClick={() => void toggle(k)} className="text-xs text-muted underline">{k.active ? T("Stop", "बंद करें") : T("Start again", "फिर चालू")}</button>
                  {l.openJobs === 0 && <button type="button" onClick={() => void remove(k)} aria-label={T("Remove", "हटाएँ")} className="inline-flex items-center gap-1 text-xs text-danger"><Trash2 className="h-3.5 w-3.5" /></button>}
                </div>
              )}
              <div className="mt-2 grid grid-cols-3 gap-2 text-center text-xs">
                <p className="rounded-xl bg-bg p-2"><b className="block text-base">{l.openJobs}</b>{T("jobs with them", "job उनके पास")}</p>
                <p className="rounded-xl bg-bg p-2"><b className={`block text-base ${pcs > 0 ? "text-amber-700" : ""}`}>{pcs}</b>{T("pieces still out", "pieces अभी बाहर")}</p>
                <p className="rounded-xl bg-bg p-2"><b className={`block text-base ${mtr > 0 ? "text-amber-700" : ""}`}>{mtr}</b>{T("metres still out", "मीटर अभी बाहर")}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
