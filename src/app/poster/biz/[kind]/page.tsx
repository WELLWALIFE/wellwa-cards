"use client";
// One tool of "More tools" (lib/biz.ts): its list, a form made from the tool's fields, a status on every record, and — for tools
// customers answer (events, forms, courses, jobs, complaints) — the link to share and the answers that came in.
import { noLoad, noNet } from "@/lib/say";
import { useCallback, useEffect, useMemo, useState } from "react";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Camera, ChevronDown, FileText, Link2, LoaderCircle, MessageCircle, Pencil, Plus, Printer, ReceiptText, Search, Trash2 } from "lucide-react";
import { api, authHeaders, isLoggedIn } from "@/lib/poster-client";
import { useT } from "@/lib/poster-i18n";
import { ErrNote } from "@/components/poster/err-note";
import { slaCounts, slaOf } from "@/lib/biz-sla";
import { onePlaceNote } from "@/lib/people-parts";
import { BIZ, asks, copyWeek, formOf, leaveSummary, opens, questionsOf, surveySummary, listCsv, listTotals, salaryNet, slipsToMake, timesheetWorth, waWords, type BizApp, type BizField, type BizRecord } from "@/lib/biz";

type Ans = { records: BizRecord[]; counts: Record<string, number>; username: string; /** the employer's name, for the salary slip */ business?: string; ready?: boolean; error?: string; code?: string };
const inr = (p: number) => `₹${Math.round(p / 100).toLocaleString("en-IN")}`;
const nice = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

function Form({ app, start, hi, busy, onSave, onCancel }: { app: BizApp; start: Record<string, string>; hi: boolean; busy: boolean; onSave: (v: Record<string, string>) => void; onCancel: () => void }) {
  const [v, setV] = useState(start);
  // The name box suggests people who are already in the app (owner, 23 Dec 2026: "jo data jahan required hai wahan auto fill ho"):
  // a team tool suggests the Staff records, every other tool suggests Customers. A tap fills the name and the mobile.
  const hasPerson = app.fields.some((f) => f.key === "person");
  const fromStaff = app.group === "team" && app.kind !== "staff" && app.kind !== "job";
  const [staff, setStaff] = useState<{ name: string; phone: string }[]>([]);
  const [found, setFound] = useState<{ name: string; phone: string }[]>([]);
  useEffect(() => {
    if (!hasPerson || !fromStaff) return;
    void api<{ records?: BizRecord[]; people?: { name: string; phone: string }[] }>("/api/biz?kind=staff").then((r) => { if (r.ok) setStaff(r.data.people ?? (r.data.records ?? []).map((x) => ({ name: (x.person || x.title || "").trim(), phone: x.phone || "" })).filter((x) => x.name)); }).catch(() => {});
  }, [hasPerson, fromStaff]);
  const typed = (v.person ?? "").trim();
  useEffect(() => {
    if (!hasPerson || fromStaff || app.kind === "staff" || typed.length < 2) { setFound([]); return; }
    let on = true;
    const t = setTimeout(() => { void api<{ leads?: { name: string | null; phone: string | null }[] }>(`/api/crm/leads?q=${encodeURIComponent(typed)}`).then((r) => { if (on && r.ok) setFound((r.data.leads ?? []).map((x) => ({ name: (x.name || "").trim(), phone: String(x.phone ?? "").replace(/\D/g, "").slice(-10) })).filter((x) => x.name).slice(0, 5)); }).catch(() => {}); }, 300);
    return () => { on = false; clearTimeout(t); };
  }, [typed, hasPerson, fromStaff, app.kind]);
  const picks = (fromStaff ? staff.filter((x) => !typed || x.name.toLowerCase().includes(typed.toLowerCase())).slice(0, 6) : found).filter((x) => x.name !== typed);
  const pick = (x: { name: string; phone: string }) => { setV({ ...v, person: x.name, ...(app.fields.some((f) => f.key === "phone") && x.phone ? { phone: x.phone } : {}) }); setFound([]); };
  const inp = "mt-1 w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm";
  const box = (f: BizField) => {
    const set = (x: string) => setV({ ...v, [f.key]: x });
    if (f.type === "long") return <textarea rows={3} className={inp} value={v[f.key] ?? ""} onChange={(e) => set(e.target.value)} />;
    if (f.type === "select") return <select className={inp} value={v[f.key] ?? ""} onChange={(e) => set(e.target.value)}><option value="">—</option>{f.opts!.map((o) => <option key={o[0]} value={o[0]}>{hi ? o[2] : o[1]}</option>)}</select>;
    return <input className={inp} type={f.type === "date" ? "date" : "text"} inputMode={f.type === "money" ? "decimal" : f.type === "phone" || f.type === "number" ? "numeric" : undefined} placeholder={f.ph} value={v[f.key] ?? ""} onChange={(e) => set(e.target.value)} />;
  };
  return (
    <section className="space-y-3 rounded-2xl border border-border bg-surface p-3">
      <div className="grid gap-3 sm:grid-cols-2">
        {app.fields.map((f) => <label key={f.key} className={`block text-[12px] font-semibold text-muted ${f.type === "long" ? "sm:col-span-2" : ""}`}>{hi ? f.hi : f.en}{f.req && <span className="text-danger"> *</span>}{box(f)}
          {f.key === "person" && picks.length > 0 && <span className="mt-1.5 flex flex-wrap gap-1.5">{picks.map((x) => <button key={`${x.name}${x.phone}`} type="button" onClick={() => pick(x)} className="rounded-full border border-brand/40 bg-brand-soft px-2.5 py-1 text-[12px] font-semibold text-brand-ink">{x.name}{x.phone ? ` · ${x.phone.slice(-4)}` : ""}</button>)}</span>}
        </label>)}
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => onSave(v)} className="inline-flex items-center gap-2 rounded-xl grad-brand px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy && <LoaderCircle className="h-4 w-4 animate-spin" />}{hi ? "Save करें" : "Save"}</button>
        <button type="button" onClick={onCancel} className="rounded-xl border border-border px-4 py-2.5 text-sm font-semibold">{hi ? "रहने दें" : "Cancel"}</button>
      </div>
    </section>
  );
}

export default function BizKind() {
  const router = useRouter();
  const { kind } = useParams<{ kind: string }>();
  const app = BIZ[kind];
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const [d, setD] = useState<Ans | null>(null);
  const [err, setErr] = useState("");
  const [edit, setEdit] = useState<{ id: string; start: Record<string, string>; /** an answer (an applicant, a name for the event) of this record */ under?: string } | null>(null);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState<{ ok: boolean; t: string } | null>(null);
  const [q, setQ] = useState("");
  const [only, setOnly] = useState("");
  const [mon, setMon] = useState("");
  const [qr, setQr] = useState("");
  // Leave: the staff list, for each person's paid leave a year.
  const [team, setTeam] = useState<BizRecord[]>([]);
  useEffect(() => { if (kind !== "leave") return; void api<{ records?: BizRecord[] }>("/api/biz?kind=staff").then((r) => { if (r.ok) setTeam(r.data.records ?? []); }).catch(() => {}); }, [kind]);
  const [today] = useState(() => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10));
  const [open, setOpen] = useState<string | null>(null);
  const [kids, setKids] = useState<Record<string, BizRecord[]>>({});
  const [slip, setSlip] = useState<BizRecord | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await api<Ans>(`/api/biz?kind=${kind}`, { fresh: true });
      if (!r.ok) { setErr(r.data?.error || noLoad()); return; }
      setD(r.data);
    } catch { setErr(noNet()); }
  }, [kind]);
  useEffect(() => { if (!app || app.hidden) return; (async () => { if (navigator.onLine && !(await isLoggedIn())) { router.replace(`/login?next=${encodeURIComponent(location.pathname)}`); return; } void load(); })(); }, [app, router, load]);

  const child = app?.child ? BIZ[app.child] : undefined;
  const list = useMemo(() => (d?.records ?? []).filter((r) => (!only || r.status === only) && (!q.trim() || `${r.title} ${r.person} ${r.phone} ${Object.values(r.data ?? {}).join(" ")}`.toLowerCase().includes(q.trim().toLowerCase()))), [d, q, only]);
  if (!app || app.hidden) return <p className="py-16 text-center font-semibold">Not found.</p>;

  async function save(v: Record<string, string>) {
    setBusy("form"); setNote(null);
    const under = edit?.under, put = (l: BizRecord[], rec: BizRecord) => (edit?.id ? l.map((o) => (o.id === rec.id ? rec : o)) : [rec, ...l]);
    try {
      type Saved = { record?: BizRecord; error?: string; hi?: string };
      const r = edit?.id ? await api<Saved>("/api/biz", { method: "PATCH", json: { id: edit.id, record: v } })
        : await api<Saved>("/api/biz", { method: "POST", json: under && child ? { kind: child.kind, parent: under, record: v } : { kind, record: v } });
      if (r.ok && r.data.record) {
        const rec = r.data.record;
        if (under) setKids((k) => ({ ...k, [under]: put(k[under] ?? [], rec) })); else setD((x) => (x ? { ...x, records: put(x.records, rec) } : x));
        setEdit(null); setNote({ ok: true, t: T("✅ Saved.", "✅ Save हो गया।") });
      } else setNote({ ok: false, t: (hi && r.data?.hi) || r.data?.error || T("Could not save.", "Save नहीं हुआ।") });
    } catch { setNote({ ok: false, t: T("No internet.", "इंटरनेट नहीं है।") }); }
    setBusy("");
  }
  // Documents: the paper itself as a photo or PDF, kept privately (api/biz/paper). Without an id the paper is read and a document is
  // written from it, and the form opens on it so the owner checks what was read.
  async function addPaper(file: File | undefined, id = "") {
    if (!file) return;
    setBusy(id || "paper"); setNote(null);
    try {
      const headers = await authHeaders(); delete headers["content-type"];
      const fd = new FormData(); fd.append("file", file); if (id) fd.append("id", id);
      const res = await fetch("/api/biz/paper", { method: "POST", headers, body: fd });
      const j = (await res.json().catch(() => ({}))) as { record?: BizRecord; read?: boolean; error?: string };
      if (res.ok && j.record) {
        const rec = j.record;
        setD((x) => (x ? { ...x, records: id ? x.records.map((o) => (o.id === rec.id ? rec : o)) : [rec, ...x.records] } : x));
        if (id) setNote({ ok: true, t: T("✅ The paper is kept with this document, privately.", "✅ काग़ज़ इस record के साथ private रख दिया।") });
        else { setEdit({ id: rec.id, start: formOf(app, rec) }); window.scrollTo({ top: 0, behavior: "smooth" });
          setNote({ ok: true, t: j.read ? T("✅ Kept privately. This is what I read from the paper: check it, correct anything wrong, and save.", "✅ Private रख दिया। काग़ज़ से मैंने यह पढ़ा है: देख लें, जो ग़लत हो ठीक करें, और save करें।") : T("✅ Kept privately. I could not read the paper, so fill in the details yourself.", "✅ Private रख दिया। काग़ज़ मैं पढ़ नहीं पाया, इसलिए जानकारी ख़ुद भर दें।") }); }
      } else setNote({ ok: false, t: j.error || T("The paper could not be kept.", "काग़ज़ रखा नहीं जा सका।") });
    } catch { setNote({ ok: false, t: T("No internet.", "इंटरनेट नहीं है।") }); }
    setBusy("");
  }
  async function openPaper(r: BizRecord) {
    // The window is opened at once (a pop-up opened after waiting is blocked on phones), then sent to the five-minute link.
    const w = window.open("", "_blank");
    const x = await api<{ url?: string; error?: string }>(`/api/biz/paper?id=${r.id}`, { fresh: true }).catch(() => null);
    if (x?.ok && x.data.url) { if (w) w.location.href = x.data.url; else location.href = x.data.url; }
    else { w?.close(); setNote({ ok: false, t: x?.data?.error || T("Could not open the file.", "File खुल नहीं पाई।") }); }
  }
  async function mark(r: BizRecord, status: string, parent?: string) {
    setBusy(r.id);
    try {
      const x = await api<{ record?: BizRecord; error?: string; hi?: string }>("/api/biz", { method: "PATCH", json: { id: r.id, status } });
      if (!x.ok) setNote({ ok: false, t: (hi && x.data?.hi) || x.data?.error || T("Could not save.", "Save नहीं हुआ।") });
      if (x.ok && x.data.record) { const rec = x.data.record; if (parent) setKids((k) => ({ ...k, [parent]: (k[parent] ?? []).map((o) => (o.id === rec.id ? rec : o)) })); else setD((y) => (y ? { ...y, records: y.records.map((o) => (o.id === rec.id ? rec : o)) } : y)); }
    } catch { setNote({ ok: false, t: T("No internet.", "इंटरनेट नहीं है।") }); }
    setBusy("");
  }
  async function remove(r: BizRecord, parent?: string) {
    if (!(await confirmSheet({ title: T("Remove this for good?", "इसे हमेशा के लिए हटाएँ?"), body: T("It cannot be brought back.", "यह वापस नहीं आएगा।"), ok: T("Remove", "हटाएँ"), danger: true, hi }))) return;
    setBusy(r.id);
    try {
      const x = await api<{ ok?: boolean; error?: string; hi?: string }>(`/api/biz?id=${r.id}`, { method: "DELETE" });
      if (!x.ok) setNote({ ok: false, t: (hi && x.data?.hi) || x.data?.error || T("Could not remove.", "हटा नहीं पाए।") });
      if (x.ok) { if (parent) setKids((k) => ({ ...k, [parent]: (k[parent] ?? []).filter((o) => o.id !== r.id) })); else setD((y) => (y ? { ...y, records: y.records.filter((o) => o.id !== r.id) } : y)); }
    } catch { setNote({ ok: false, t: T("No internet.", "इंटरनेट नहीं है।") }); }
    setBusy("");
  }
  async function showKids(id: string) {
    if (open === id) { setOpen(null); return; }
    setOpen(id);
    if (!kids[id] && child) { const r = await api<Ans>(`/api/biz?kind=${child.kind}&parent=${id}`, { fresh: true }).catch(() => null); if (r?.ok) setKids((k) => ({ ...k, [id]: r.data.records })); }
  }
  const linkOf = (r?: BizRecord) => (d?.username ? `${location.origin}/f/${d.username}/${kind}${r ? `/${r.id}` : ""}` : "");
  const copy = (url: string) => { void navigator.clipboard?.writeText(url).catch(() => {}); setNote({ ok: true, t: app.group === "team" ? T("✅ Link copied. Now send it.", "✅ लिंक कॉपी हो गया। अब भेजें।") : T("✅ Link copied. Send it to your customers.", "✅ लिंक कॉपी हो गया। ग्राहकों को भेजें।") }); };
  /** The link straight into WhatsApp, with what it is about above it. */
  const send = (about: string, url: string) => <a href={`https://wa.me/?text=${encodeURIComponent([about, url].filter(Boolean).join("\n"))}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-full border border-[#25D366] px-3 py-1.5 text-[#128C7E]"><MessageCircle className="h-3.5 w-3.5" /> {T("Send on WhatsApp", "WhatsApp पर भेजें")}</a>;
  const wa = (phone: string, words = "") => `https://wa.me/${phone.replace(/\D/g, "").replace(/^(\d{10})$/, "91$1")}${words ? `?text=${encodeURIComponent(words)}` : ""}`;
  // The list of the picked month (a record's own date, else the day it was added), its totals, and a file of it.
  const shown = mon ? list.filter((r) => (r.day || r.created_at).startsWith(mon)) : list;
  const tot = listTotals(app, shown, today);
  const saveFile = (name: string, text: string) => { const u = URL.createObjectURL(new Blob(["\ufeff", text], { type: "text/csv;charset=utf-8" })); const a = document.createElement("a"); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 2000); };
  // Many records in one tap (a month's salary slips, last week's duties, an applicant who joined): saved one after another.
  async function addMany(k: string, recs: Record<string, string>[], done: (n: number) => string) {
    if (!recs.length) { setNote({ ok: true, t: T("Nothing to add — it is all there already.", "जोड़ने को कुछ नहीं — सब पहले से है।") }); return; }
    setBusy("many"); const made: BizRecord[] = [];
    for (const record of recs.slice(0, 60)) { const x = await api<{ record?: BizRecord }>("/api/biz", { method: "POST", json: { kind: k, record } }).catch(() => null); if (x?.ok && x.data.record) made.push(x.data.record); }
    if (k === kind) setD((y) => (y ? { ...y, records: [...made, ...y.records] } : y));
    setBusy(""); setNote({ ok: made.length > 0, t: made.length ? done(made.length) : T("Could not save. Please try again.", "Save नहीं हुआ। दोबारा कोशिश करें।") });
  }
  async function monthSlips() {
    const month = new Date(Date.now() + 5.5 * 3600_000).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
    const st = await api<Ans>("/api/biz?kind=staff", { fresh: true }).catch(() => null);
    if (!st?.ok || !st.data.records.length) { setNote({ ok: false, t: T("Add your people in Staff records first.", "पहले Staff का record में अपने लोग जोड़ें।") }); return; }
    await addMany("salary", slipsToMake(st.data.records, d?.records ?? [], month), (n) => T(`✅ ${n} slips made for ${month}. Open each to add overtime or cuts.`, `✅ ${month} की ${n} slip बन गईं। Overtime या कटौती के लिए हर एक खोलें।`));
  }
  const stat = (a: BizApp, r: BizRecord, parent?: string) => (
    <select aria-label="Status" disabled={busy === r.id} value={r.status} onChange={(e) => void mark(r, e.target.value, parent)} className="rounded-full border border-border bg-bg px-2 py-1 text-[11px] font-semibold">
      {a.statuses.map((s) => <option key={s[0]} value={s[0]}>{hi ? s[2] : s[1]}</option>)}
    </select>
  );
  const extra = (a: BizApp, r: BizRecord) => a.fields.filter((f) => !f.col && r.data?.[f.key] !== undefined && r.data[f.key] !== "").map((f) => {
    const v = r.data[f.key];
    const text = f.type === "money" ? inr(Number(v)) : f.type === "date" ? nice(String(v)) : f.type === "select" ? (f.opts?.find((o) => o[0] === v)?.[hi ? 2 : 1] ?? String(v)) : String(v);
    return { f, text };
  });

  const said = note && <p className={`text-sm font-semibold print:hidden ${note.ok ? "text-good" : "text-danger"}`}>{note.t}</p>;
  /** A value on the screen: a real web link opens, everything else is words (an applicant may write anything into a link box). */
  const seen = (f: BizField, text: string) => (f.type === "link" && opens(text) ? <a href={text} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-ink underline">{T("Open", "खोलें")}</a> : text);

  if (err) return <ErrNote err={err} />;
  if (!d) return <div className="grid place-items-center py-24"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>;

  return (
    <div className="space-y-3">
      <style>{`@media print { body * { visibility: hidden !important; } .biz-slip, .biz-slip * { visibility: visible !important; } .biz-slip { position: absolute; left: 0; top: 0; width: 100%; } }`}</style>
      <Link href="/poster/tools" className="inline-flex items-center gap-1 text-sm font-semibold text-muted print:hidden"><ArrowLeft className="h-4 w-4" /> {T("More tools", "और tools")}</Link>
      <h1 className="text-lg font-bold print:hidden">{app.emoji} {hi ? app.hi : app.en}</h1>
      <p className="text-[13px] text-muted print:hidden">{hi ? app.noteHi : app.noteEn}</p>
      {/* One place for people, attendance, leave and salary (final review C2 and C3, lib/people-parts.ts): this list's own records stay. */}
      {(() => { const one = onePlaceNote(kind); return one && <p className="rounded-xl border border-brand/30 bg-brand-soft/60 px-3 py-2 text-[13px] print:hidden">{hi ? one.hi : one.en} <Link href={one.href} className="font-semibold text-brand-ink">{hi ? one.linkHi : one.linkEn} →</Link></p>; })()}
      {d.ready === false && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900">{T("This tool is being set up. Please open it again in a little while.", "ये tool तैयार हो रहा है। थोड़ी देर में दोबारा खोलें।")}</p>}

      {kind === "blog" && d.username && <a href={`/blog/${d.username}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-xl border border-brand/40 bg-brand-soft px-3 py-2 text-sm font-semibold text-brand-ink print:hidden"><Link2 className="h-4 w-4" /> {T("See my blog", "मेरा blog देखें")}</a>}
      {kind === "table" && d.username && (qr
        ? <div className="rounded-xl border border-border bg-white p-3 text-center print:hidden"><img src={qr} alt="QR" className="mx-auto h-48 w-48" /><p className="mt-1 text-[12px] font-semibold text-neutral-700">{T("Print this and keep it on each table. The guest scans it, writes the table number and the order, and it comes here.", "इसे छापकर हर table पर रखें। मेहमान scan करके table नंबर और order लिखता है, और वो यहाँ आ जाता है।")}</p><a href={qr} download="table-order-qr.png" className="mt-1 inline-block text-[12px] font-bold text-brand-ink">{T("Download the QR", "QR download करें")}</a></div>
        : <button type="button" onClick={() => void import("qrcode").then((m) => m.default.toDataURL(linkOf(), { width: 560, margin: 1 })).then(setQr).catch(() => {})} className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2 text-sm font-semibold print:hidden">▦ {T("Show the QR for tables", "Table के लिए QR दिखाएँ")}</button>)}
      {app.ownPublic && (d.username
        ? <><button type="button" onClick={() => copy(linkOf())} className="inline-flex items-center gap-1.5 rounded-xl border border-brand/40 bg-brand-soft px-3 py-2 text-sm font-semibold text-brand-ink print:hidden"><Link2 className="h-4 w-4" /> {app.group === "team" ? T("Copy the link for your staff", "Staff के लिए लिंक कॉपी करें") : T("Copy the link for customers", "ग्राहकों के लिए लिंक कॉपी करें")}</button> <span className="align-middle text-xs font-semibold print:hidden">{send(asks(app, hi), linkOf())}</span></>
        : <p className="text-[12px] text-muted">{T("Make your digital card first; then customers get a link to write to you.", "पहले अपना digital card बनाएँ; तब ग्राहकों को लिखने का लिंक मिलेगा।")}</p>)}

      {(!edit || edit.under) && <button type="button" onClick={() => { setEdit({ id: "", start: formOf(app, null) }); setNote(null); }} className="inline-flex items-center gap-1.5 rounded-xl grad-brand px-4 py-2.5 text-sm font-semibold text-white print:hidden"><Plus className="h-4 w-4" /> {T(`Add ${app.oneEn}`, `${app.oneHi} जोड़ें`)}</button>}
      {!edit && kind === "doc" && <label className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-brand/40 bg-brand-soft px-3 py-2 text-sm font-semibold text-brand-ink print:hidden ${busy === "paper" ? "pointer-events-none opacity-60" : ""}`}>
        {busy === "paper" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />} {busy === "paper" ? T("Reading the paper…", "काग़ज़ पढ़ रहा हूँ…") : T("Add from a photo or PDF", "फ़ोटो या PDF से जोड़ें")}
        <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" disabled={busy === "paper"} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void addPaper(f); }} />
      </label>}
      {edit && !edit.under && <Form key={edit.id || "new"} app={app} start={edit.start} hi={hi} busy={busy === "form"} onSave={(v) => void save(v)} onCancel={() => setEdit(null)} />}
      {kind === "leave" && d.records.length > 0 && (() => { const L = leaveSummary(d.records, team, today); return (L.off.length > 0 || L.rows.length > 0) && (
        <div className="space-y-1.5 rounded-xl border border-border bg-surface px-3 py-2 text-[13px] print:hidden">
          <p><b>{T("Off today", "आज छुट्टी पर")}:</b> {L.off.length ? L.off.join(", ") : T("nobody", "कोई नहीं")}</p>
          {L.rows.length > 0 && <p className="text-muted">{T("Paid leave left this year", "इस साल बची तनख़्वाह वाली छुट्टी")}: {L.rows.map((x) => <span key={x.name} className={`mr-2 inline-block font-semibold ${x.left < 0 ? "text-red-700" : "text-ink"}`}>{x.name} {x.left}/{x.allowed}</span>)}</p>}
        </div>
      ); })()}
      {!edit && kind === "salary" && <button type="button" disabled={busy === "many"} onClick={() => void monthSlips()} className="inline-flex items-center gap-1.5 rounded-xl border border-brand/40 bg-brand-soft px-3 py-2 text-sm font-semibold text-brand-ink disabled:opacity-50 print:hidden">💵 {T("Make this month's slips for all staff", "इस महीने की slip सारे staff के लिए बनाएँ")}</button>}
      {!edit && kind === "shift" && d.records.length > 0 && <button type="button" disabled={busy === "many"} onClick={() => void addMany("shift", copyWeek(d.records, today), (n) => T(`✅ ${n} duties copied from last week.`, `✅ पिछले हफ़्ते की ${n} duty copy हो गईं।`))} className="inline-flex items-center gap-1.5 rounded-xl border border-brand/40 bg-brand-soft px-3 py-2 text-sm font-semibold text-brand-ink disabled:opacity-50 print:hidden">🗓️ {T("Copy last week's duties to this week", "पिछले हफ़्ते की duty इस हफ़्ते में copy करें")}</button>}
      {note && !edit?.under && said}

      {d.records.length > 4 && (
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2"><Search className="h-4 w-4 shrink-0 text-muted" /><input className="min-w-0 flex-1 bg-transparent text-sm outline-none" placeholder={T("Search", "खोजें")} value={q} onChange={(e) => setQ(e.target.value)} /></label>
          {app.statuses.length > 1 && <select className="rounded-xl border border-border bg-surface px-3 py-2 text-sm font-semibold" value={only} onChange={(e) => setOnly(e.target.value)}><option value="">{T("All", "सब")}</option>{app.statuses.map((s) => <option key={s[0]} value={s[0]}>{hi ? s[2] : s[1]}</option>)}</select>}
        </div>
      )}
      {!d.records.length && !edit && <p className="rounded-2xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted print:hidden">{T(`Nothing here yet. Tap "Add ${app.oneEn}" above to write the first one.`, `अभी यहाँ कुछ नहीं। पहला लिखने के लिए ऊपर "${app.oneHi} जोड़ें" दबाएँ।`)}</p>}

      {d.records.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-[13px] print:hidden">
          <input type="month" aria-label={T("Month", "महीना")} value={mon} onChange={(e) => setMon(e.target.value)} className="rounded-lg border border-border bg-bg px-2 py-1 text-[13px]" />
          {mon && <button type="button" onClick={() => setMon("")} className="text-[12px] font-semibold text-brand-ink">{T("All months", "सारे महीने")}</button>}
          <span className="font-semibold">{tot.count} {hi ? app.oneHi : app.oneEn}</span>
          {tot.paise > 0 && <span className="font-bold text-ink">{inr(tot.paise)}</span>}
          {kind === "ticket" && (() => { const c = slaCounts(shown); return <>{c.late > 0 && <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-700">{c.late} {T("past the promise", "वादे से देर")}</span>}{c.today > 0 && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">{c.today} {T("due today", "आज तक")}</span>}</>; })()}
          {tot.late > 0 && <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-700">{tot.late} {T("late", "देर से")}</span>}
          <button type="button" onClick={() => saveFile(`${kind}${mon ? `-${mon}` : ""}.csv`, listCsv(app, shown))} className="ml-auto rounded-full border border-border px-3 py-1 text-[12px] font-semibold">{T("Download list (CSV)", "List download (CSV)")}</button>
        </div>
      )}
      {shown.map((r) => (
        <div key={r.id} className="rounded-2xl border border-border bg-surface p-3 print:hidden">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-bold leading-snug">{r.title || r.person}</p>
              <p className="text-[12px] text-muted">{[r.title ? r.person : "", r.phone.replace(/^\+91/, ""), r.day ? nice(r.day) : "", kind === "salary" ? `${T("To pay", "देना है")}: ${inr(salaryNet(r.data))}` : kind === "timesheet" && timesheetWorth(r.data) > 0 ? inr(timesheetWorth(r.data)) : r.amount_paise > 0 ? inr(r.amount_paise) : ""].filter(Boolean).join(" · ")}</p>
            </div>
            {app.statuses.length > 1 && stat(app, r)}
          </div>
          {kind === "ticket" && (() => { const s = slaOf(r); return s.state === "done" ? null : <p className={`mt-1 text-[12px] font-semibold ${s.state === "late" ? "text-red-700" : s.escalate ? "text-amber-800" : s.state === "today" ? "text-amber-800" : "text-muted"}`}>⏱ {hi ? s.hi : s.en}</p>; })()}
          {extra(app, r).map(({ f, text }) => <p key={f.key} className={`mt-1 text-[13px] ${f.type === "long" ? "whitespace-pre-line" : ""}`}><span className="text-muted">{hi ? f.hi : f.en}: </span>{seen(f, text)}</p>)}
          <div className="mt-2 flex flex-wrap gap-2 text-xs font-semibold">
            <button type="button" onClick={() => { setEdit({ id: r.id, start: formOf(app, r) }); setNote(null); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5"><Pencil className="h-3.5 w-3.5" /> {T("Change", "बदलें")}</button>
            {kind === "doc" && (r.data?.file
              ? <button type="button" onClick={() => void openPaper(r)} className="inline-flex items-center gap-1 rounded-full border border-brand/40 bg-brand-soft px-3 py-1.5 text-brand-ink"><FileText className="h-3.5 w-3.5" /> {T("Open the paper", "काग़ज़ खोलें")}</button>
              : <label className={`inline-flex cursor-pointer items-center gap-1 rounded-full border border-border px-3 py-1.5 ${busy === r.id ? "pointer-events-none opacity-60" : ""}`}><Camera className="h-3.5 w-3.5" /> {busy === r.id ? T("Keeping…", "रख रहा हूँ…") : T("Attach the paper", "काग़ज़ जोड़ें")}<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void addPaper(f, r.id); }} /></label>)}
            {r.phone && <a href={wa(r.phone, waWords(app, r, hi))} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-full border border-[#25D366] px-3 py-1.5 text-[#128C7E]"><MessageCircle className="h-3.5 w-3.5" /> WhatsApp</a>}
            {kind === "blog" && d.username && r.status === "live" && <button type="button" onClick={() => copy(`${location.origin}/blog/${d.username}/${r.id}`)} className="inline-flex items-center gap-1 rounded-full border border-brand/40 bg-brand-soft px-3 py-1.5 text-brand-ink"><Link2 className="h-3.5 w-3.5" /> {T("Copy link", "लिंक कॉपी")}</button>}
            {child && d.username && <button type="button" onClick={() => copy(linkOf(r))} className="inline-flex items-center gap-1 rounded-full border border-brand/40 bg-brand-soft px-3 py-1.5 text-brand-ink"><Link2 className="h-3.5 w-3.5" /> {T("Copy link", "लिंक कॉपी")}</button>}
            {child && d.username && r.status === app.statuses[0][0] && send(`${r.title} — ${asks(app, hi)}`, linkOf(r))}
            {child && <button type="button" onClick={() => void showKids(r.id)} className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5">{hi ? child.hi : child.en} ({kids[r.id]?.length ?? d.counts[r.id] ?? 0}) <ChevronDown className={`h-3.5 w-3.5 ${open === r.id ? "rotate-180" : ""}`} /></button>}
            {child && open === r.id && (kids[r.id]?.length ?? 0) > 0 && <button type="button" onClick={() => saveFile(`${child.kind}-${r.title.replace(/[^A-Za-z0-9]+/g, "-").slice(0, 30)}.csv`, listCsv(child, kids[r.id]))} className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5">{T("Download names (CSV)", "नाम download (CSV)")}</button>}
            {child && open === r.id && (kids[r.id]?.length ?? 0) > 0 && <button type="button" onClick={() => { void navigator.clipboard?.writeText(kids[r.id].map((k) => k.phone.replace(/^\+91/, "")).filter(Boolean).join(", ")).catch(() => {}); setNote({ ok: true, t: T("✅ Mobile numbers copied.", "✅ मोबाइल नंबर कॉपी हो गए।") }); }} className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5">{T("Copy numbers", "नंबर कॉपी")}</button>}
            {app.group === "customers" && (kind === "table" || r.amount_paise > 0) && <Link href={`/poster/mobile/bill?name=${encodeURIComponent(r.person || "")}&phone=${(r.phone || "").replace(/\D/g, "").slice(-10)}`} className="inline-flex items-center gap-1 rounded-full border border-brand/40 bg-brand-soft px-3 py-1.5 text-brand-ink"><ReceiptText className="h-3.5 w-3.5" /> {T("Make bill", "बिल बनाएँ")}</Link>}
            {app.print && <button type="button" onClick={() => { setSlip(r); setTimeout(() => window.print(), 150); }} className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5"><Printer className="h-3.5 w-3.5" /> {T("Print kitchen slip", "Kitchen slip छापें")}</button>}
            {kind === "salary" && r.status === "paid" && !!r.data?.expenseId && <Link href="/poster/mobile/expenses" className="inline-flex items-center gap-1 rounded-full border border-good/40 px-3 py-1.5 text-good">✓ {T("In Expenses", "ख़र्चों में दर्ज")}</Link>}
            {kind === "salary" && <button type="button" onClick={() => { setSlip(r); setTimeout(() => window.print(), 150); }} className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5"><Printer className="h-3.5 w-3.5" /> {T("Print slip", "Slip छापें")}</button>}
            <button type="button" disabled={busy === r.id} onClick={() => void remove(r)} className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-danger"><Trash2 className="h-3.5 w-3.5" /> {T("Remove", "हटाएँ")}</button>
          </div>
          {kind === "survey" && open === r.id && (kids[r.id]?.length ?? 0) > 0 && surveySummary(questionsOf(r), kids[r.id].map((k) => String(k.data?.answers ?? ""))).map((x) => (
            <p key={x.text} className="rounded-lg bg-bg px-3 py-1.5 text-[13px]"><b>{x.text}</b> — {x.kind === "stars" ? <span className="font-bold text-amber-600">★ {x.avg} <span className="font-normal text-muted">({x.n})</span></span> : x.counts.map((c) => <span key={c[0]} className="mr-2">{c[0]}: <b>{c[1]}</b></span>)}</p>
          ))}
          {child && open === r.id && (
            <div className="mt-2 space-y-1.5 border-t border-border pt-2">
              {edit?.under === r.id ? <>{said}<Form key={edit.id || "new"} app={child} start={edit.start} hi={hi} busy={busy === "form"} onSave={(v) => void save(v)} onCancel={() => { setEdit(null); setNote(null); }} /></>
                : child.kind !== "survey_ans" && kids[r.id] && <button type="button" onClick={() => { setEdit({ id: "", under: r.id, start: formOf(child, null) }); setNote(null); }} className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-xs font-semibold"><Plus className="h-3.5 w-3.5" /> {T("Add by hand", "खुद जोड़ें")}</button>}
              {!kids[r.id] ? <LoaderCircle className="h-4 w-4 animate-spin text-muted" /> : !kids[r.id].length ? <p className="text-[12px] text-muted">{T("Nobody yet. Share the link.", "अभी कोई नहीं। लिंक भेजें।")}</p> : kids[r.id].map((k) => (
                <div key={k.id} className="rounded-xl bg-bg p-2">
                  <div className="flex items-start justify-between gap-2">
                    <p className="min-w-0 text-[13px] font-semibold">{k.person || T("No name", "नाम नहीं")} {k.phone && <a href={wa(k.phone, waWords(child, k, hi, r.title))} target="_blank" rel="noreferrer" className="font-normal text-[#128C7E] underline">{k.phone.replace(/^\+91/, "")}</a>}</p>
                    {child.kind === "refer_join" && kids[r.id].filter((o) => o.data?.by === k.id).length > 0 && <span className="shrink-0 rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-bold text-green-800">{T("brought", "लाए")} {kids[r.id].filter((o) => o.data?.by === k.id).length}</span>}
                    {child.kind === "candidate" && k.status === "joined" && <button type="button" disabled={busy === "many"} onClick={() => void addMany("staff", [{ person: k.person, phone: k.phone.replace(/^\+91/, ""), title: r.title }], () => T(`✅ ${k.person} is in Staff records now.`, `✅ ${k.person} अब Staff का record में हैं।`))} className="shrink-0 rounded-full border border-brand/40 bg-brand-soft px-2 py-0.5 text-[11px] font-bold text-brand-ink">{T("Add to staff", "Staff में जोड़ें")}</button>}
                    {stat(child, k, r.id)}
                  </div>
                  {k.day && child.fields.filter((f) => f.col === "day").map((f) => <p key={f.key} className="text-[12px]"><span className="text-muted">{hi ? f.hi : f.en}: </span>{nice(k.day!)}</p>)}
                  {extra(child, k).map(({ f, text }) => <p key={f.key} className={`text-[12px] ${f.type === "long" ? "whitespace-pre-line" : ""}`}><span className="text-muted">{hi ? f.hi : f.en}: </span>{seen(f, text)}</p>)}
                  <p className="mt-1 flex gap-4 text-[11px] font-semibold">
                    {child.kind !== "survey_ans" && <button type="button" onClick={() => { setEdit({ id: k.id, under: r.id, start: formOf(child, k) }); setNote(null); }} className="text-brand-ink">{T("Change", "बदलें")}</button>}
                    <button type="button" onClick={() => void remove(k, r.id)} className="text-danger">{T("Remove", "हटाएँ")}</button>
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      ))}

      {slip && app.print && (
        <article className="biz-slip hidden bg-white p-4 text-black print:block" style={{ fontFamily: "Arial, sans-serif", fontSize: 15, maxWidth: 320 }}>
          <h1 className="border-b-2 border-dashed border-black pb-1 text-center text-base font-bold uppercase">Kitchen order</h1>
          <p className="mt-2 text-lg font-bold">{slip.title}</p>
          <p className="text-[12px]">{new Date(slip.created_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}{slip.data?.waiter ? ` · ${slip.data.waiter}` : ""}{slip.data?.people ? ` · ${slip.data.people} people` : ""}</p>
          <p className="mt-2 whitespace-pre-line border-y border-dashed border-black py-2 text-base font-semibold leading-relaxed">{String(slip.data?.items ?? "")}</p>
          {slip.data?.note && <p className="mt-1 font-bold">Note: {String(slip.data.note)}</p>}
        </article>
      )}
      {slip && !app.print && (
        <article className="biz-slip hidden bg-white p-8 text-black print:block" style={{ fontFamily: "Arial, sans-serif", fontSize: 13 }}>
          {d?.business && <p className="text-center text-xl font-bold">{d.business}</p>}
          <h1 className="border-b-2 border-black pb-1 text-center text-lg font-bold uppercase tracking-wide">Salary slip</h1>
          <p className="mt-3"><b>{slip.person}</b>{slip.phone ? ` · ${slip.phone.replace(/^\+91/, "")}` : ""}</p>
          <p>Month: <b>{slip.title}</b></p>
          <table className="mt-3 w-full border-collapse"><tbody>
            {([["Salary", "basic", 1], ["Allowance / bonus", "allow", 1], ["Overtime", "overtime", 1], ["Cut (leave, fine)", "cut", -1], ["Advance taken", "advance", -1], ["PF / ESI", "pf", -1], ["TDS (income tax)", "tds", -1]] as [string, string, number][]).filter(([, k]) => Number(slip.data?.[k]) > 0).map(([l, k, s]) => (
              <tr key={k} className="border-b border-neutral-300"><td className="py-1.5">{l}</td><td className="py-1.5 text-right">{s < 0 ? "− " : ""}{inr(Number(slip.data[k]))}</td></tr>))}
            <tr className="border-y-2 border-black font-bold"><td className="py-2">Amount to pay</td><td className="py-2 text-right">{inr(salaryNet(slip.data))}</td></tr>
          </tbody></table>
          {slip.day && <p className="mt-2">Paid on {nice(slip.day)}{slip.data?.mode ? ` by ${String(slip.data.mode).toUpperCase()}` : ""}</p>}
          <div className="mt-14 flex justify-between"><p className="border-t border-black pt-1">Employer</p><p className="border-t border-black pt-1">Received by</p></div>
        </article>
      )}
    </div>
  );
}
