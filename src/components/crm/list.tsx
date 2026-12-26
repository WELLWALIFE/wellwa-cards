"use client";
// Customers (docs/crm-pro.md 3.2): searched and paged on the server, filters as chips, list or pipeline view,
// Call / WhatsApp on every row, "Call these" to walk a filtered set.
import { useCallback, useEffect, useRef, useState } from "react";
import { Search, X, Plus, Phone, MessageCircle, Columns3, List, LoaderCircle, PhoneCall, SlidersHorizontal, CheckSquare, Square } from "lucide-react";
import { api } from "@/lib/poster-client";
import { Pipeline, AddLead } from "@/components/crm/crm";
import { useShell, waLink, inputCls, Chip, Avatar, StagePill, ago, isPast, isToday, CLOSED, type LeadPro, type CrmSegment, waClick, Stars, starsOf, shownTags, previewOf, TempPill, tempOf, TEMP_LOOK } from "@/components/crm/shared";
import { STAGE_LABEL, OUTCOME_LABEL, SOURCE_LABEL } from "@/components/crm/i18n";

type Q = { q: string; stage: string; kind: string; assigned: string; due: string; idle: number; sort: string; tag: string; stars: number };
const EMPTY: Q = { q: "", stage: "", kind: "", assigned: "", due: "", idle: 0, sort: "", tag: "", stars: 0 };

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
  const [adding, setAdding] = useState(false);
  const [filters, setFilters] = useState(false);
  const [sel, setSel] = useState<Set<string> | null>(null);   // null = not selecting
  const [err, setErr] = useState("");
  /** The same person saved twice (owner's live check, 26 Oct 2026: one number showed twice): a line on top to merge them. */
  const [dups, setDups] = useState(0);
  useEffect(() => { if (ctx.role === "agent") return; api<{ groups?: unknown[] }>(`/api/crm/duplicates${as ? `?as=${as}` : ""}`).then((r) => setDups(r.ok ? r.data.groups?.length ?? 0 : 0)).catch(() => undefined); }, [as, ctx.role, version]);
  const seq = useRef(0);
  const load = useCallback(async (p: number, append: boolean) => {
    const my = ++seq.current;
    const sp = new URLSearchParams({ page: String(p) });
    if (as) sp.set("as", as);
    for (const [k, v] of Object.entries(qy)) if (v) sp.set(k, String(v));
    const r = await api<{ leads: LeadPro[]; more: boolean; error?: string }>(`/api/crm/leads?${sp}`);
    if (my !== seq.current) return;
    if (!r.ok) { setErr(r.data.error || L.failed); setLeads((x) => x ?? []); return; }
    setErr(""); setMore(r.data.more); setPage(p); setLeads((x) => (append ? [...(x ?? []), ...r.data.leads] : r.data.leads));
  }, [qy, as, L.failed]);
  useEffect(() => { const t = setTimeout(() => load(0, false), qy.q ? 250 : 0); return () => clearTimeout(t); }, [load, qy.q, version]);
  const set = (p: Partial<Q>) => setQy((x) => ({ ...x, ...p }));
  const toggle = (k: keyof Q, v: string | number) => set({ [k]: qy[k] === v ? (typeof v === "number" ? 0 : "") : v } as Partial<Q>);
  const active = Object.entries(qy).filter(([k, v]) => k !== "q" && k !== "sort" && v).length;
  const sameQ = (g: CrmSegment) => (Object.keys(EMPTY) as (keyof Q)[]).every((k) => String(g.q[k] ?? (typeof EMPTY[k] === "number" ? 0 : "")) === String(qy[k]));
  const onSeg = segs.find(sameQ);
  async function saveSeg() {
    const name = (naming ?? "").trim().slice(0, 30); if (!name) return;
    const q: CrmSegment["q"] = {}; for (const [k, v] of Object.entries(qy)) if (v) q[k] = v;
    if (await putSegs([...segs.filter((g) => g.name !== name), { name, q }].slice(-12))) setNaming(null);
  }
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <label className="flex flex-1 items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-sm">
          <Search className="h-4 w-4 text-muted" /><input value={qy.q} onChange={(e) => set({ q: e.target.value })} placeholder={L.search} className="w-full bg-transparent outline-none placeholder:text-faint" />
          {qy.q && <button type="button" onClick={() => set({ q: "" })} aria-label="x"><X className="h-4 w-4 text-muted" /></button>}
        </label>
        <button type="button" onClick={() => setFilters((v) => !v)} className={`relative rounded-xl border p-2 ${filters || active ? "border-brand bg-brand-soft text-brand-ink" : "border-border bg-surface text-muted"}`} aria-label="filters"><SlidersHorizontal className="h-4 w-4" />{active > 0 && <span className="absolute -right-1 -top-1 grid h-4 w-4 place-items-center rounded-full bg-brand text-[9px] text-white">{active}</span>}</button>
        {ctx.role !== "agent" && <button type="button" onClick={() => setSel(sel ? null : new Set())} className={`rounded-xl border p-2 ${sel ? "border-brand bg-brand-soft text-brand-ink" : "border-border bg-surface text-muted"}`} aria-label="select">{sel ? <CheckSquare className="h-4 w-4" /> : <Square className="h-4 w-4" />}</button>}
        <button type="button" onClick={() => setView(view === "list" ? "pipeline" : "list")} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-border bg-surface text-muted" aria-label="view">{view === "list" ? <Columns3 className="h-4 w-4" /> : <List className="h-4 w-4" />}</button>
        {ctx.role !== "agent" && <button type="button" onClick={() => setAdding(true)} className="grid h-10 w-10 shrink-0 place-items-center grad-brand rounded-xl text-white" aria-label={L.addLead}><Plus className="h-4 w-4" /></button>}
      </div>
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none]">
        <Chip on={!qy.stage && !qy.kind && !qy.due && !qy.idle && !qy.assigned && !qy.tag && !qy.stars} onClick={() => setQy({ ...EMPTY, q: qy.q, sort: qy.sort })}>{L.all}</Chip>
        {segs.map((g) => <Chip key={g.name} on={onSeg?.name === g.name} onClick={() => setQy(onSeg?.name === g.name ? EMPTY : { ...EMPTY, ...g.q } as Q)}>📌 {g.name}</Chip>)}
        <Chip on={qy.due === "any"} onClick={() => toggle("due", "any")}>⏰ {L.filterDue}</Chip>
        <Chip on={qy.stars === 1} onClick={() => toggle("stars", 1)}>⭐ {L.hi ? "स्टार वाले" : "Starred"}</Chip>
        {(["hot", "warm", "cold"] as const).map((t) => <Chip key={t} on={qy.tag === `temp:${t}`} onClick={() => toggle("tag", `temp:${t}`)}>{TEMP_LOOK[t].icon} {L.hi ? TEMP_LOOK[t].hi : TEMP_LOOK[t].en}</Chip>)}
        <Chip on={qy.idle === 7} onClick={() => toggle("idle", 7)}>{L.filterIdle}</Chip>
        {(ctx.agents.length > 0 || as) && <Chip on={qy.assigned === "me"} onClick={() => toggle("assigned", "me")}>👤 {L.mine}</Chip>}
        {Object.keys(STAGE_LABEL).map((s) => <Chip key={s} on={qy.stage === s} onClick={() => toggle("stage", s)}>{STAGE_LABEL[s][L.lang]}</Chip>)}
        {/* Chats the AI found personal (family, friends): kept out of the list until opened here (owner, 23 Oct 2026). */}
        {/* People who ordered from the website's cart (the order route tags them "order"). */}
        <Chip on={qy.tag === "order"} onClick={() => toggle("tag", "order")}>🛒 {L.hi ? "Website के order" : "Website orders"}</Chip>
        <Chip on={qy.tag === "personal"} onClick={() => toggle("tag", "personal")}>🙂 {L.hi ? "Personal / Team" : "Personal / Team"}</Chip>
      </div>
      {canSaveSegs && (active > 0 || qy.q) && !onSeg && naming === null && segs.length < 12 && <button type="button" onClick={() => setNaming("")} className="text-xs font-semibold text-brand-ink">📌 {L.hi ? "यह filter नाम देकर save करें" : "Save this filter with a name"}</button>}
      {naming !== null && (
        <div className="flex items-center gap-2">
          <input autoFocus value={naming} onChange={(e) => setNaming(e.target.value.slice(0, 30))} onKeyDown={(e) => { if (e.key === "Enter") void saveSeg(); }} placeholder={L.hi ? "नाम, जैसे: Jaipur के hot lead" : "Name, e.g. Hot leads of Jaipur"} className={inputCls} />
          <button type="button" disabled={!naming.trim()} onClick={() => void saveSeg()} className="grad-brand shrink-0 rounded-xl px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{L.save}</button>
          <button type="button" onClick={() => setNaming(null)} className="grid h-10 w-10 shrink-0 place-items-center text-muted" aria-label={L.close}><X className="h-4 w-4" /></button>
        </div>
      )}
      {canSaveSegs && onSeg && <button type="button" onClick={() => void putSegs(segs.filter((g) => g.name !== onSeg.name)).then((okk) => { if (okk) setQy(EMPTY); })} className="text-xs text-muted underline">{L.hi ? `"${onSeg.name}" filter हटाएँ` : `Remove the "${onSeg.name}" filter`}</button>}
      {segErr && <p className="text-xs text-danger">{segErr}</p>}
      {filters && (
        <div className="space-y-2 rounded-xl border border-border bg-surface p-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-1.5"><span className="text-muted">{L.lifecycle}:</span>{(["lead", "customer", "lost"] as const).map((k) => <Chip key={k} on={qy.kind === k} onClick={() => toggle("kind", k)}>{k === "lead" ? L.lead : k === "customer" ? L.customer : L.lost}</Chip>)}</div>
          {ctx.role !== "agent" && ctx.agents.length > 0 && <div className="flex flex-wrap items-center gap-1.5"><span className="text-muted">{L.assigned}:</span><Chip on={qy.assigned === "none"} onClick={() => toggle("assigned", "none")}>{L.unassigned}</Chip>{ctx.agents.map((a) => <Chip key={a.id} on={qy.assigned === a.id} onClick={() => toggle("assigned", a.id)}>@{a.name}</Chip>)}</div>}
          <div className="flex flex-wrap items-center gap-1.5"><span className="text-muted">{L.sort}:</span>{([["", L.sortActivity], ["newest", L.sortNewest], ["followup", L.sortFollowup], ["value", L.sortValue], ["score", L.sortScore]] as const).map(([k, t]) => <Chip key={k} on={qy.sort === k} onClick={() => set({ sort: k })}>{t}</Chip>)}</div>
        </div>
      )}
      {dups > 0 && (
        <a href="/poster/crm?s=settings" className="flex items-center gap-2 rounded-xl border border-amber/40 bg-amber/10 px-3 py-2 text-xs font-semibold text-ink">
          <span>⚠️ {L.hi ? `${dups} ग्राहक दो बार save हैं` : `${dups} customers are saved twice`}</span>
          <span className="ml-auto text-brand-ink">{L.hi ? "जोड़ें →" : "Merge →"}</span>
        </a>
      )}
      {err && <p className="text-xs text-danger">{err}</p>}
      {leads === null ? <div className="grid place-items-center py-16"><LoaderCircle className="h-6 w-6 animate-spin text-muted" /></div>
        : leads.length === 0 ? <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted">{active || qy.q ? L.nothing : L.noLeads}</div>
        : view === "pipeline" ? <Pipeline leads={leads} onOpen={openCustomer} onMove={(id, to) => void moveStage(id, to)} />
        : (
          <>
            <div className="flex items-center justify-between text-xs text-muted"><span>{leads.length}{more ? "+" : ""}</span>{leads.some((l) => !CLOSED.includes(l.status)) && <button type="button" onClick={() => onCallThese(leads.filter((l) => !CLOSED.includes(l.status)))} className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 font-semibold text-brand-ink"><PhoneCall className="h-3 w-3" /> {L.callList}</button>}</div>
            <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
              {leads.map((l) => <Row key={l.id} l={l} selected={sel ? sel.has(l.id) : undefined} onToggle={() => setSel((x) => { const n = new Set(x ?? []); if (n.has(l.id)) n.delete(l.id); else n.add(l.id); return n; })} onOpen={() => openCustomer(l.id)} onCall={() => startCall(l)} />)}
            </ul>
            {more && <button type="button" onClick={() => load(page + 1, true)} className="w-full rounded-xl border border-border py-2 text-xs font-semibold text-muted">{L.loadMore}</button>}
          </>
        )}
      {adding && <AddLead ctx={ctx} onClose={() => setAdding(false)} onAdded={(l) => { setAdding(false); openCustomer(l.id); }} />}
      {sel && <BulkBar ids={[...sel]} all={() => setSel(new Set((leads ?? []).map((l) => l.id)))} clear={() => setSel(null)} onDone={() => { setSel(null); load(0, false); }} />}
    </div>
  );
}

function Row({ l, onOpen, onCall, selected, onToggle }: { l: LeadPro; onOpen: () => void; onCall: () => void; selected?: boolean; onToggle: () => void }) {
  const { L } = useShell();
  const open = !CLOSED.includes(l.status);
  const due = open && l.next_follow_up ? (isPast(l.next_follow_up) ? "overdue" : isToday(l.next_follow_up) ? "today" : "later") : null;
  return (
    <li className={`flex items-center gap-2 px-2.5 py-2.5 ${selected ? "bg-brand-soft/40" : ""}`}>
      {selected !== undefined && <button type="button" onClick={onToggle} className="shrink-0 text-brand-ink" aria-label="select">{selected ? <CheckSquare className="h-5 w-5" /> : <Square className="h-5 w-5 text-faint" />}</button>}
      <button type="button" onClick={selected !== undefined ? onToggle : onOpen} className="flex min-w-0 flex-1 items-start gap-3 text-left">
        <Avatar name={l.name} phone={l.phone} size={11} />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2"><span className={`truncate text-sm ${l.unread ? "font-bold" : "font-semibold"} text-ink`}>{l.name || l.phone || "—"}</span><span className="ml-auto shrink-0 text-xs text-faint">{ago(l.last_activity_at || l.created_at, L.hi)}</span></div>
          <p className={`truncate text-xs ${l.unread ? "text-ink" : "text-muted"}`}>{previewOf(l, L.hi, (o) => OUTCOME_LABEL[o]?.[L.lang] ?? o)}</p>
          <div className="mt-1 flex flex-wrap items-center gap-1">
            <StagePill status={l.status} hi={L.hi} />
            {l.kind === "customer" && <span className="rounded-full bg-good/15 px-1.5 py-0.5 text-xs font-semibold text-good">✓ {L.hi ? "ग्राहक" : "Customer"}</span>}
            {open && <TempPill temp={tempOf(l)} hi={L.hi} />}
            {starsOf(l.tags) > 0 && <Stars value={starsOf(l.tags)} size={11} />}
            <span className="text-xs text-faint">📞 {l.last_call_at ? ago(l.last_call_at, L.hi) : (L.hi ? "call नहीं की" : "not called")}</span>
            {(l.tags ?? []).includes("facebook-ad") && <span className="rounded-full bg-[#1877F2]/10 px-1.5 py-0.5 text-xs font-semibold text-[#1877F2]">📣 {L.hi ? "Facebook ad से" : "From Facebook ad"}</span>}
            {(l.tags ?? []).includes("facebook-lead") && <span className="rounded-full bg-[#1877F2]/10 px-1.5 py-0.5 text-xs font-semibold text-[#1877F2]">📝 {L.hi ? SOURCE_LABEL["facebook lead form"].hi : SOURCE_LABEL["facebook lead form"].en}</span>}
            {shownTags(l.tags).filter((t) => t !== "facebook-ad" && t !== "facebook-lead").slice(0, 2).map((t) => <span key={t} className="rounded-full bg-surface2 px-1.5 py-0.5 text-xs text-muted">#{t}</span>)}
            {due && <span className={`ml-auto text-xs font-medium ${due === "overdue" ? "text-danger" : due === "today" ? "text-lead" : "text-muted"}`}>⏰ {due === "overdue" ? L.overdueTag : due === "today" ? L.todayTag : ago(l.next_follow_up, L.hi)}</span>}
            {l.unread > 0 && <span className="grid h-4 min-w-4 place-items-center rounded-full bg-brand px-1 text-[10px] font-bold text-white">{l.unread}</span>}
          </div>
        </div>
      </button>
      <div className="flex shrink-0 flex-col gap-1">
        <button type="button" onClick={onCall} className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand-ink" aria-label={L.call}><Phone className="h-4 w-4" /></button>
        <a href={waLink(l.phone)} onClick={waClick(l.phone)} target="_blank" rel="noreferrer" className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-good/10 text-good" aria-label={L.whatsapp}><MessageCircle className="h-4 w-4" /></a>
      </div>
    </li>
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
    if (!ids.length || busy) return; setBusy(true); setRes("");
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
