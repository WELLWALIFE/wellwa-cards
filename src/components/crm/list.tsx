"use client";
// Customers (docs/crm-pro.md 3.2): searched and paged on the server, filters as chips, list or pipeline view,
// Call / WhatsApp on every row, "Call these" to walk a filtered set.
// Redesigned 27 Dec 2026: the chips in sight are the few used daily; the other twenty stand in groups under Filter, and one that is
// switched on there shows as a chip too. "Add" is beside the page's title.
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Search, X, Columns3, List, LoaderCircle, PhoneCall, SlidersHorizontal, CheckSquare, Square, Pin } from "lucide-react";
import { api } from "@/lib/poster-client";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { Pipeline } from "@/components/crm/crm";
import { useShell, inputCls, Chip, ago, CLOSED, type LeadPro, type CrmSegment, shownTags, previewOf, TEMP_LOOK } from "@/components/crm/shared";
import { LeadLine, dueOf } from "@/components/crm/lead-line";
import { STAGE_LABEL, OUTCOME_LABEL, SOURCE_LABEL } from "@/components/crm/i18n";

type Q = { q: string; stage: string; kind: string; assigned: string; due: string; idle: number; sort: string; tag: string; stars: number };
const EMPTY: Q = { q: "", stage: "", kind: "", assigned: "", due: "", idle: 0, sort: "", tag: "", stars: 0 };
type Opt = { id: string; group: "look" | "work" | "stage" | "kind" | "who"; label: string; k: keyof Q; v: string | number; /** always in sight */ main?: boolean };

export function CustomersList({ onCallThese }: { onCallThese: (leads: LeadPro[]) => void }) {
  const { L, ctx, ws, as, openCustomer, startCall, version } = useShell();
  // Saved filters (owner, 18 Nov 2026): the filter of the moment kept under a name; the owner saves, the team uses them.
  const [segs, setSegs] = useState<CrmSegment[]>(ws.prefs.segments ?? []);
  const [naming, setNaming] = useState<string | null>(null);   // null = not naming
  const [segErr, setSegErr] = useState("");
  const canSaveSegs = ctx.role === "owner" && !as;
  async function putSegs(next: CrmSegment[]) {
    setSegErr("");
    const r = await api<{ prefs?: { segments?: CrmSegment[] }; error?: string }>("/api/crm/automations", { method: "PUT", json: { segments: next } });
    if (!r.ok) { setSegErr(r.data.error || L.failed); return false; }
    setSegs(r.data.prefs?.segments ?? next); return true;
  }
  // The pipeline: a customer moved to another stage. "Converted" sends the thank-you with the review link (as it does from
  // the customer's own screen), so that one asks first.
  async function moveStage(id: string, to: string) {
    if (to === "converted" && !window.confirm(L.hi ? "ग्राहक को धन्यवाद और review का लिंक WhatsApp पर जाएगा। आगे बढ़ें?" : "The customer will get a thank-you with your review link on WhatsApp. Go on?")) return;
    const r = await api<{ lead?: LeadPro; error?: string }>("/api/crm/lead", { method: "PATCH", json: { id, status: to, ...(as ? { as } : {}) } }).catch(() => null);
    if (r?.ok && r.data.lead) { const fresh = r.data.lead; setLeads((xs) => (xs ?? []).map((x) => (x.id === id ? { ...x, ...fresh } : x))); setErr(""); }
    else setErr(r?.data?.error || L.failed);
  }
  const [qy, setQy] = useState<Q>(EMPTY);
  // A tag in the address (/poster/crm?tag=order — "Website orders" in All tools) opens the list already filtered.
  useEffect(() => { const t = new URLSearchParams(window.location.search).get("tag") ?? ""; if (/^[a-z0-9:_-]{1,30}$/i.test(t)) setQy((q) => ({ ...q, tag: t })); }, []);
  const [leads, setLeads] = useState<LeadPro[] | null>(null);
  const [more, setMore] = useState(false);
  const [page, setPage] = useState(0);
  const [view, setView] = useState<"list" | "pipeline">("list");
  const [filters, setFilters] = useState(false);
  const [sel, setSel] = useState<Set<string> | null>(null);   // null = not selecting
  const [err, setErr] = useState("");
  /** The moment of the last load: how late a follow-up is. */
  const [nowMs, setNowMs] = useState(0);
  /** The same person saved twice (owner's live check, 26 Oct 2026: one number showed twice): a line on top to merge them. */
  const [dups, setDups] = useState(0);
  useEffect(() => { if (ctx.role === "agent") return; api<{ groups?: unknown[] }>(`/api/crm/duplicates${as ? `?as=${as}` : ""}`).then((r) => setDups(r.ok ? r.data.groups?.length ?? 0 : 0)).catch(() => undefined); }, [as, ctx.role, version]);
  const seq = useRef(0), open = useRef(0);
  const read = useCallback((p: number) => {
    const sp = new URLSearchParams({ page: String(p) });
    if (as) sp.set("as", as);
    for (const [k, v] of Object.entries(qy)) if (v) sp.set(k, String(v));
    return api<{ leads: LeadPro[]; more: boolean; error?: string }>(`/api/crm/leads?${sp}`);
  }, [qy, as]);
  const load = useCallback(async (p: number, append: boolean) => {
    const my = ++seq.current;
    const r = await read(p);
    if (my !== seq.current) return;
    setNowMs(Date.now());
    if (!r.ok) { setErr(r.data.error || L.failed); setLeads((x) => x ?? []); return; }
    setErr(""); setMore(r.data.more); setPage(p); open.current = p; setLeads((x) => (append ? [...(x ?? []), ...r.data.leads] : r.data.leads));
  }, [read, L.failed]);
  /** Read again every page that is open (a customer was changed or closed), so the place in the list is kept. */
  const again = useCallback(async () => {
    const my = ++seq.current, last = Math.min(open.current, 5);
    const rs = await Promise.all(Array.from({ length: last + 1 }, (_, p) => read(p)));
    if (my !== seq.current) return;
    setNowMs(Date.now());
    const bad = rs.find((r) => !r.ok);
    if (bad) { setErr(bad.data.error || L.failed); return; }
    setErr(""); setMore(rs[last].data.more); setPage(last); open.current = last; setLeads(rs.flatMap((r) => r.data.leads));
  }, [read, L.failed]);
  useEffect(() => { const t = setTimeout(() => load(0, false), qy.q ? 250 : 0); return () => clearTimeout(t); }, [load, qy.q]);
  const seen = useRef(version);
  useEffect(() => { if (seen.current === version) return; seen.current = version; void again(); }, [version, again]);
  const set = (p: Partial<Q>) => setQy((x) => ({ ...x, ...p }));
  const on = (o: Opt) => qy[o.k] === o.v;
  const toggle = (o: Opt) => set({ [o.k]: on(o) ? (typeof o.v === "number" ? 0 : "") : o.v } as Partial<Q>);
  const active = Object.entries(qy).filter(([k, v]) => k !== "q" && k !== "sort" && v).length;
  const sameQ = (g: CrmSegment) => (Object.keys(EMPTY) as (keyof Q)[]).every((k) => String(g.q[k] ?? (typeof EMPTY[k] === "number" ? 0 : "")) === String(qy[k]));
  const onSeg = segs.find(sameQ);
  async function saveSeg() {
    const name = (naming ?? "").trim().slice(0, 30); if (!name) return;
    const q: CrmSegment["q"] = {}; for (const [k, v] of Object.entries(qy)) if (v) q[k] = v;
    if (await putSegs([...segs.filter((g) => g.name !== name), { name, q }].slice(-12))) setNaming(null);
  }
  const T = (en: string, hi: string) => (L.hi ? hi : en);
  const temp = (t: "hot" | "warm" | "cold", main?: boolean): Opt => ({ id: t, group: "look", label: `${TEMP_LOOK[t].icon} ${L.hi ? TEMP_LOOK[t].hi : TEMP_LOOK[t].en}`, k: "tag", v: `temp:${t}`, main });
  const opts: Opt[] = [
    { id: "due", group: "work", label: `⏰ ${L.filterDue}`, k: "due", v: "any", main: true },
    temp("hot", true),
    { id: "stars", group: "look", label: `⭐ ${T("Starred", "स्टार वाले")}`, k: "stars", v: 1, main: true },
    // People who ordered from the website's cart (the order route tags them "order").
    { id: "order", group: "work", label: `🛒 ${T("Website orders", "Website के order")}`, k: "tag", v: "order", main: true },
    temp("warm"), temp("cold"),
    { id: "idle", group: "work", label: L.filterIdle, k: "idle", v: 7 },
    // Chats the AI found personal (family, friends): kept out of the list until opened here (owner, 23 Oct 2026).
    { id: "personal", group: "work", label: "🙂 Personal / Team", k: "tag", v: "personal" },
    ...Object.keys(STAGE_LABEL).map((s): Opt => ({ id: `s-${s}`, group: "stage", label: STAGE_LABEL[s][L.lang], k: "stage", v: s })),
    ...(["lead", "customer", "lost"] as const).map((k): Opt => ({ id: `k-${k}`, group: "kind", label: k === "lead" ? L.lead : k === "customer" ? L.customer : L.lost, k: "kind", v: k })),
    ...(ctx.agents.length > 0 || as ? [{ id: "mine", group: "who", label: `👤 ${L.mine}`, k: "assigned", v: "me" } as Opt] : []),
    ...(ctx.role !== "agent" && ctx.agents.length > 0 ? [{ id: "none", group: "who", label: L.unassigned, k: "assigned", v: "none" } as Opt, ...ctx.agents.map((a): Opt => ({ id: `a-${a.id}`, group: "who", label: `@${a.name}`, k: "assigned", v: a.id }))] : []),
  ];
  const groups: [Opt["group"], string][] = [["stage", L.stage], ["look", T("How keen", "कितनी रुचि")], ["work", T("Work", "काम")], ["kind", L.lifecycle], ["who", L.assigned]];
  const chip = (o: Opt) => <Chip key={o.id} on={on(o)} onClick={() => toggle(o)}>{o.label}</Chip>;
  const tool = (lit: boolean) => `relative inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-xl border px-2.5 text-sm font-semibold ${lit ? "border-brand bg-brand-soft text-brand-ink" : "border-border bg-surface text-muted hover:text-ink"}`;
  const openLeads = (leads ?? []).filter((l) => !CLOSED.includes(l.status));
  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-2">
        <label className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-xl border border-border bg-surface px-3 text-sm focus-within:border-brand">
          <Search className="h-4 w-4 shrink-0 text-muted" /><input value={qy.q} onChange={(e) => set({ q: e.target.value })} placeholder={L.search} className="w-full min-w-0 bg-transparent outline-none placeholder:text-faint" />
          {qy.q && <button type="button" onClick={() => set({ q: "" })} aria-label={T("Clear", "मिटाएँ")}><X className="h-4 w-4 text-muted" /></button>}
        </label>
        <button type="button" onClick={() => setFilters((v) => !v)} aria-expanded={filters} aria-label="Filter" className={tool(filters || active > 0)}><SlidersHorizontal className="h-4 w-4" /><span className="hidden @2xl:inline">Filter</span>{active > 0 && <span className="absolute -right-1 -top-1 grid h-4 w-4 place-items-center rounded-full bg-brand text-[9px] text-white">{active}</span>}</button>
        <button type="button" onClick={() => setView(view === "list" ? "pipeline" : "list")} aria-label={view === "list" ? L.pipeline : L.list} title={view === "list" ? L.pipeline : L.list} className={tool(view === "pipeline")}>{view === "list" ? <Columns3 className="h-4 w-4" /> : <List className="h-4 w-4" />}<span className="hidden @2xl:inline">{view === "list" ? L.pipeline : L.list}</span></button>
        {ctx.role !== "agent" && <button type="button" onClick={() => setSel(sel ? null : new Set())} aria-label={T("Select many", "कई चुनें")} title={T("Select many", "कई चुनें")} className={tool(!!sel)}>{sel ? <CheckSquare className="h-4 w-4" /> : <Square className="h-4 w-4" />}</button>}
      </div>
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none] [&>button]:min-h-8">
        <Chip on={active === 0} onClick={() => setQy({ ...EMPTY, q: qy.q, sort: qy.sort })}>{L.all}</Chip>
        {segs.map((g) => <Chip key={g.name} on={onSeg?.name === g.name} onClick={() => setQy(onSeg?.name === g.name ? EMPTY : { ...EMPTY, ...g.q } as Q)}><Pin className="mr-1 inline h-3 w-3" />{g.name}</Chip>)}
        {opts.filter((o) => o.main || on(o)).map(chip)}
      </div>
      {filters && (
        <div className="space-y-2.5 rounded-2xl border border-border bg-surface p-3 text-xs shadow-card">
          {groups.map(([g, title]) => { const xs = opts.filter((o) => o.group === g && !o.main); return xs.length === 0 ? null : (
            <div key={g}><p className="mb-1.5 font-semibold text-muted">{title}</p><div className="flex flex-wrap gap-1.5 [&>button]:min-h-8">{xs.map(chip)}</div></div>
          ); })}
          <div><p className="mb-1.5 font-semibold text-muted">{L.sort}</p><div className="flex flex-wrap gap-1.5 [&>button]:min-h-8">{([["", L.sortActivity], ["newest", L.sortNewest], ["followup", L.sortFollowup], ["value", L.sortValue], ["score", L.sortScore]] as const).map(([k, t]) => <Chip key={k} on={qy.sort === k} onClick={() => set({ sort: k })}>{t}</Chip>)}</div></div>
        </div>
      )}
      {canSaveSegs && (active > 0 || qy.q) && !onSeg && naming === null && segs.length < 12 && <button type="button" onClick={() => setNaming("")} className="text-xs font-semibold text-brand-ink">📌 {T("Save this filter with a name", "यह filter नाम देकर save करें")}</button>}
      {naming !== null && (
        <div className="flex items-center gap-2">
          <input autoFocus value={naming} onChange={(e) => setNaming(e.target.value.slice(0, 30))} onKeyDown={(e) => { if (e.key === "Enter") void saveSeg(); }} placeholder={T("Name, e.g. Hot leads of Jaipur", "नाम, जैसे: Jaipur के hot lead")} className={inputCls} />
          <button type="button" disabled={!naming.trim()} onClick={() => void saveSeg()} className="grad-brand shrink-0 rounded-xl px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{L.save}</button>
          <button type="button" onClick={() => setNaming(null)} className="grid h-10 w-10 shrink-0 place-items-center text-muted" aria-label={L.close}><X className="h-4 w-4" /></button>
        </div>
      )}
      {canSaveSegs && onSeg && <button type="button" onClick={() => void putSegs(segs.filter((g) => g.name !== onSeg.name)).then((okk) => { if (okk) setQy(EMPTY); })} className="text-xs text-muted underline">{T(`Remove the "${onSeg.name}" filter`, `"${onSeg.name}" filter हटाएँ`)}</button>}
      {segErr && <p className="text-xs text-danger">{segErr}</p>}
      {dups > 0 && (
        <a href="/poster/crm?s=settings" className="flex items-center gap-2 rounded-xl border border-amber/40 bg-amber/10 px-3 py-2 text-xs font-semibold text-ink">
          <span>⚠️ {T(`${dups} customers are saved twice`, `${dups} ग्राहक दो बार save हैं`)}</span>
          <span className="ml-auto text-brand-ink">{T("Merge →", "जोड़ें →")}</span>
        </a>
      )}
      {err && <p className="text-xs text-danger">{err}</p>}
      {leads === null ? <div className="grid place-items-center py-16"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>
        : leads.length === 0 ? <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted">{active || qy.q ? L.nothing : L.noLeads}</div>
        : view === "pipeline" ? <Pipeline leads={leads} onOpen={openCustomer} onMove={(id, to) => void moveStage(id, to)} />
        : (
          <section className="overflow-hidden rounded-2xl border border-border bg-surface shadow-card">
            <div className="flex min-h-11 items-center justify-between gap-2 border-b border-border px-3 text-xs text-muted">
              <span><b className="text-ink">{leads.length}{more ? "+" : ""}</b> {leads.length === 1 ? T("customer", "ग्राहक") : T("customers", "ग्राहक")}</span>
              {openLeads.length > 0 && <button type="button" onClick={() => onCallThese(openLeads)} className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border px-3 font-semibold text-brand-ink"><PhoneCall className="h-3.5 w-3.5" /> {T(`Call these ${openLeads.length}`, `इन ${openLeads.length} को call करें`)}</button>}
            </div>
            <ul className="divide-y divide-border">
              {leads.map((l) => <LeadLine key={l.id} l={l} sub={previewOf(l, L.hi, (o) => OUTCOME_LABEL[o]?.[L.lang] ?? o)} due={dueOf(l, L.hi, nowMs)} time={ago(l.last_activity_at || l.created_at, L.hi)} tags={<LineTags l={l} hi={L.hi} />}
                pick={sel ? { on: sel.has(l.id), toggle: () => setSel((x) => { const n = new Set(x ?? []); if (n.has(l.id)) n.delete(l.id); else n.add(l.id); return n; }) } : undefined}
                onOpen={() => openCustomer(l.id)} onCall={() => startCall(l)} />)}
            </ul>
            {more && <button type="button" onClick={() => load(page + 1, true)} className="min-h-11 w-full border-t border-border text-xs font-semibold text-brand-ink">{L.loadMore}</button>}
          </section>
        )}
      {sel && createPortal(<BulkBar ids={[...sel]} all={() => setSel(new Set((leads ?? []).map((l) => l.id)))} clear={() => setSel(null)} onDone={() => { setSel(null); void again(); }} />, document.body)}
    </div>
  );
}

/** Where they came from and the owner's own tags, beside the stage. */
function LineTags({ l, hi }: { l: LeadPro; hi: boolean }) {
  const tags = l.tags ?? [], fb = "rounded-full bg-[#1877F2]/10 px-1.5 py-0.5 text-xs font-semibold text-[#1877F2]";
  return (
    <>
      {l.kind === "customer" && !["converted", "won"].includes(l.status) && <span className="rounded-full bg-good/15 px-1.5 py-0.5 text-xs font-semibold text-good">✓ {hi ? "ग्राहक" : "Customer"}</span>}
      {tags.includes("facebook-ad") && <span className={fb}>📣 {hi ? "Facebook ad से" : "From Facebook ad"}</span>}
      {tags.includes("facebook-lead") && <span className={fb}>📝 {hi ? SOURCE_LABEL["facebook lead form"].hi : SOURCE_LABEL["facebook lead form"].en}</span>}
      {shownTags(tags).filter((t) => t !== "facebook-ad" && t !== "facebook-lead").slice(0, 2).map((t) => <span key={t} className="max-w-[6rem] truncate rounded-full bg-surface2 px-1.5 py-0.5 text-xs text-muted">#{t}</span>)}
    </>
  );
}

/* ---------------- bulk actions (docs/crm-pro.md 3.2) ---------------- */
function BulkBar({ ids, all, clear, onDone }: { ids: string[]; all: () => void; clear: () => void; onDone: () => void }) {
  const { L, ctx, as, ws } = useShell();
  const [mode, setMode] = useState<"" | "assign" | "stage" | "tag" | "send">("");
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState("");
  async function run(action: string, v: string | null) {
    if (!ids.length || busy) return;
    const n = ids.length;
    if (action === "send" && !(await confirmSheet({ title: L.hi ? `${n} ग्राहकों को WhatsApp भेजें?` : `Send WhatsApp to ${n} ${n === 1 ? "customer" : "customers"}?`, body: L.hi ? "यह message आपके नंबर से जाएगा। जिन्होंने मना किया है वे छोड़ दिए जाएँगे। भेजा हुआ वापस नहीं आता।" : "This message goes from your number. Customers who opted out are skipped. It cannot be taken back.", ok: L.hi ? "हाँ, भेजें" : "Yes, send" }))) return;
    if (action === "stage" && (v === "lost" || v === "converted") && n > 1 && !(await confirmSheet({ title: L.hi ? `${n} ग्राहकों को "${STAGE_LABEL[v].hi}" में डालें?` : `Move ${n} customers to "${STAGE_LABEL[v].en}"?`, body: L.hi ? "सबका stage एक साथ बदलेगा।" : "The stage of all of them changes together.", ok: L.hi ? "हाँ, बदलें" : "Yes, move", danger: v === "lost" }))) return;
    setBusy(true); setRes("");
    const r = await api<{ done: number; failed: number; skipped: number; error?: string }>("/api/crm/bulk", { method: "POST", json: { ids, action, value: v, as: as ?? undefined } });
    setBusy(false);
    if (!r.ok) { setRes(r.data.error || L.failed); return; }
    setRes(`✓ ${r.data.done}${r.data.failed ? ` · ✗ ${r.data.failed}` : ""}${r.data.skipped ? ` · – ${r.data.skipped}` : ""}`);
    setTimeout(onDone, 900);
  }
  const hi = L.hi;
  return (
    <div className="fixed inset-x-0 bottom-16 z-40 mx-auto max-w-lg px-3 md:bottom-4">
      <div className="rounded-2xl border border-border bg-surface p-2.5 shadow-xl">
        <div className="flex items-center gap-2 text-xs">
          <b className="text-ink">{ids.length}</b><button type="button" onClick={all} className="text-brand-ink">{L.all}</button>
          <div className="ml-auto flex flex-wrap gap-1.5">
            {ctx.agents.length > 0 && <Chip on={mode === "assign"} onClick={() => setMode(mode === "assign" ? "" : "assign")}>{L.assigned}</Chip>}
            <Chip on={mode === "stage"} onClick={() => setMode(mode === "stage" ? "" : "stage")}>{L.stage}</Chip>
            <Chip on={mode === "tag"} onClick={() => setMode(mode === "tag" ? "" : "tag")}>#tag</Chip>
            <Chip on={mode === "send"} onClick={() => setMode(mode === "send" ? "" : "send")} tone="good">{L.whatsapp}</Chip>
            <button type="button" onClick={clear} className="grid h-10 w-10 shrink-0 place-items-center text-muted" aria-label={L.close}><X className="h-4 w-4" /></button>
          </div>
        </div>
        {mode === "assign" && <div className="mt-2 flex flex-wrap gap-1.5"><Chip onClick={() => run("assign", null)}>{L.nobody}</Chip>{ctx.agents.map((a) => <Chip key={a.id} onClick={() => run("assign", a.id)}>@{a.name}</Chip>)}</div>}
        {mode === "stage" && <div className="mt-2 flex flex-wrap gap-1.5">{Object.keys(STAGE_LABEL).map((s) => <Chip key={s} onClick={() => run("stage", s)} tone={s === "converted" ? "good" : s === "lost" ? "danger" : "brand"}>{STAGE_LABEL[s][L.lang]}</Chip>)}</div>}
        {mode === "tag" && <div className="mt-2 flex gap-2"><input value={value} onChange={(e) => setValue(e.target.value)} placeholder="#tag" className={inputCls} /><button type="button" disabled={!value.trim() || busy} onClick={() => run("tag", value)} className="grad-brand rounded-xl px-3 text-xs font-semibold text-white disabled:opacity-50">{L.add}</button><button type="button" disabled={!value.trim() || busy} onClick={() => run("untag", value)} className="rounded-xl border border-border px-3 text-xs">−</button></div>}
        {mode === "send" && (
          <div className="mt-2 space-y-1.5">
            <textarea value={value} onChange={(e) => setValue(e.target.value.slice(0, 900))} rows={3} placeholder={hi ? "नमस्ते {name} जी 🙏 …" : "Hi {name} 🙏 …"} className={inputCls} />
            <div className="flex items-center justify-between gap-2 text-xs text-muted"><span>{ws.wa !== "connected" ? L.waNotLinked : hi ? "{name} की जगह ग्राहक का नाम · opt-out छोड़ दिए जाते हैं" : "{name} = first name · opted-out customers are skipped"}</span><button type="button" disabled={ws.wa !== "connected" || value.trim().length < 10 || busy} onClick={() => run("send", value)} className="grad-brand rounded-xl px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">{busy ? "…" : `${L.whatsapp} → ${ids.length}`}</button></div>
          </div>
        )}
        {res && <p className="mt-1.5 text-xs font-semibold text-brand-ink">{res}</p>}
      </div>
    </div>
  );
}
