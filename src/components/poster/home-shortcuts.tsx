"use client";
// Home's shortcuts (owner, 26 Dec 2026: thirteen tiles were too many): the main five, and "+ Add shortcut" to choose any tool of the app.
// The rule and the limit: lib/home-tools.ts. Kept on the account. Everything else stays under All tools.
import { useEffect, useState } from "react";
import Link from "next/link";
import { BrainCircuit, Check, CreditCard, ImagePlus, Plus, ReceiptText, Scissors, Search, Users, X } from "lucide-react";
import { ALL_TOOLS, TOOL_COUNT } from "@/lib/tool-catalog";
import { MAX_SHORTCUTS, shortcutsOf, toggleShortcut } from "@/lib/home-tools";
import { useOrdersOn } from "@/components/poster/advanced-features";
import { FindButton } from "@/components/poster/find-anything";
import { getBrowserSupabase } from "@/lib/supabase/browser";

type Item = { href: string; en: string; hi: string; emoji?: string; I?: typeof Users; cls?: string };
const MAIN: Item[] = [
  { href: "/poster/crm", en: "Customers", hi: "ग्राहक", I: Users, cls: "from-[#16a34a] to-[#22c55e]" },
  { href: "/poster/mobile", en: "Bills & accounts", hi: "बिल और हिसाब", I: ReceiptText, cls: "from-[#b45309] to-[#f59e0b]" },
  { href: "/poster/site", en: "Card & Website", hi: "Card & Website", I: CreditCard, cls: "from-[#2f5bf5] to-[#5b7cff]" },
  { href: "/poster/create", en: "Create post", hi: "Post बनाएँ", I: ImagePlus, cls: "from-[#ec4899] to-[#f472b6]" },
  { href: "/poster/manager", en: "AI Manager", hi: "AI Manager", I: BrainCircuit, cls: "from-[#7c3aed] to-[#a78bfa]" },
  { href: "/poster/orders", en: "Orders · Silai", hi: "Orders · सिलाई", I: Scissors, cls: "from-[#be185d] to-[#f43f5e]" },
];
// "/poster" is this very screen.
const ITEMS: Item[] = [...MAIN, ...ALL_TOOLS.filter((x) => x.href !== "/poster" && !MAIN.some((m) => m.href === x.href)), { href: "/poster/plan", en: "My plan", hi: "मेरा plan", emoji: "💎" }, { href: "/poster/plan?go=credits", en: "Add credits", hi: "Credits जोड़ें", emoji: "💳" }];
const BY = new Map(ITEMS.map((x) => [x.href, x]));

function Pic({ x }: { x: Item }) {
  return x.I
    ? <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white ${x.cls}`}><x.I className="h-5 w-5" /></span>
    : <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-xl">{x.emoji}</span>;
}

export function HomeShortcuts({ hi }: { hi: boolean }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const orders = useOrdersOn();
  const [kept, setKept] = useState<unknown>(undefined);
  const [ready, setReady] = useState(false);
  const [edit, setEdit] = useState(false);
  useEffect(() => {
    let live = true;
    Promise.resolve(getBrowserSupabase()?.auth.getUser()).then((r) => { if (live) setKept((r?.data.user?.user_metadata as { home_tools?: unknown } | undefined)?.home_tools); })
      .catch(() => undefined).finally(() => { if (live) setReady(true); });
    return () => { live = false; };
  }, []);
  const list = shortcutsOf(kept, (h) => BY.has(h), !!orders);
  return (
    <section aria-label={T("Shortcuts", "Shortcuts")} className="rounded-3xl border border-border bg-surface p-3 shadow-card">
      <div className="flex items-center justify-between gap-2 px-1 pb-2">
        <h2 className="text-sm font-bold">Shortcuts</h2>
        <Link href="/poster/tools" className="inline-flex min-h-9 items-center text-xs font-bold text-brand-ink">{T(`All ${TOOL_COUNT} tools →`, `सारे ${TOOL_COUNT} tools →`)}</Link>
      </div>
      {/* On a computer the same field stands over the sidebar's list. */}
      <div className="pb-2 lg:hidden"><FindButton look="line" /></div>
      <div className={`grid grid-cols-2 gap-2 xl:grid-cols-3 ${ready ? "" : "opacity-0"}`}>
        {list.map((h) => { const x = BY.get(h)!; return (
          <Link key={h} href={h} className="flex min-h-[56px] items-center gap-2.5 rounded-2xl border border-border bg-bg p-2 transition active:scale-[.98]">
            <Pic x={x} /><span className="min-w-0 text-[13px] font-bold leading-tight">{hi ? x.hi : x.en}</span>
          </Link>
        ); })}
        <button type="button" onClick={() => setEdit(true)} className="flex min-h-[56px] items-center gap-2.5 rounded-2xl border border-dashed border-brand/50 p-2 text-left text-brand-ink transition active:scale-[.98]">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft"><Plus className="h-5 w-5" /></span>
          <span className="text-[13px] font-bold leading-tight">{T("Add shortcut", "Shortcut जोड़ें")}</span>
        </button>
      </div>
      {edit && <Chooser hi={hi} start={list} onClose={() => setEdit(false)} onSaved={(l) => { setKept(l); setEdit(false); }} />}
    </section>
  );
}

function Chooser({ hi, start, onClose, onSaved }: { hi: boolean; start: string[]; onClose: () => void; onSaved: (l: string[]) => void }) {
  const T = (en: string, h: string) => (hi ? h : en);
  const [list, setList] = useState(start);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  const w = q.trim().toLowerCase();
  // The ones already on Home stay on top, so taking one off is easy to find.
  const rows = [...ITEMS.filter((x) => start.includes(x.href)), ...ITEMS.filter((x) => !start.includes(x.href))].filter((x) => !w || `${x.en} ${x.hi}`.toLowerCase().includes(w));
  const full = list.length >= MAX_SHORTCUTS;
  async function save() {
    setBusy(true); setErr("");
    const r = await getBrowserSupabase()?.auth.updateUser({ data: { home_tools: list } }).catch(() => null);
    setBusy(false);
    if (!r || r.error) { setErr(T("Not saved. Check the internet and try again.", "Save नहीं हुआ। Internet देखकर फिर कोशिश करें।")); return; }
    onSaved(list);
  }
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 sm:items-center sm:p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={T("Choose shortcuts", "Shortcuts चुनें")} onClick={(e) => e.stopPropagation()} className="flex max-h-[88vh] w-full max-w-md flex-col rounded-t-3xl bg-surface p-4 sm:rounded-3xl" style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}>
        <div className="flex items-center justify-between gap-2">
          <p className="text-base font-bold">{T("Choose shortcuts", "Shortcuts चुनें")} <span className="text-sm font-semibold text-muted">{list.length}/{MAX_SHORTCUTS}</span></p>
          <button type="button" onClick={onClose} aria-label={T("Close", "बंद करें")} className="grid h-11 w-11 place-items-center text-muted"><X className="h-5 w-5" /></button>
        </div>
        <label className="flex items-center gap-2 rounded-xl border border-border px-3 py-2.5">
          <Search className="h-4 w-4 shrink-0 text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={T("Find: bill, video, staff…", "खोजें: बिल, video, staff…")} className="min-w-0 flex-1 bg-transparent text-base outline-none" />
        </label>
        <div className="mt-2 min-h-0 flex-1 overflow-y-auto">
          {rows.map((x) => { const on = list.includes(x.href); return (
            <button key={x.href} type="button" aria-pressed={on} disabled={!on && full} onClick={() => setList((l) => toggleShortcut(l, x.href))} className="flex min-h-[52px] w-full items-center gap-3 rounded-xl px-1 py-1.5 text-left active:bg-surface2 disabled:opacity-40">
              <Pic x={x} /><span className="min-w-0 flex-1 text-sm font-semibold">{hi ? x.hi : x.en}</span>
              <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border ${on ? "border-good bg-good text-white" : "border-border text-muted"}`}>{on ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}</span>
            </button>
          ); })}
          {!rows.length && <p className="py-6 text-center text-sm text-muted">{T("No tool with that name.", "इस नाम का कोई tool नहीं मिला।")}</p>}
        </div>
        {full && <p className="pt-2 text-xs text-muted">{T(`${MAX_SHORTCUTS} is the most. Take one off to add another.`, `ज़्यादा से ज़्यादा ${MAX_SHORTCUTS}। नया जोड़ने के लिए एक हटाएँ।`)}</p>}
        {err && <p role="alert" className="pt-2 text-sm text-danger">{err}</p>}
        <button type="button" onClick={() => void save()} disabled={busy} className="mt-3 min-h-[48px] w-full rounded-xl grad-brand text-base font-bold text-white disabled:opacity-60">{busy ? "…" : T("Save", "Save करें")}</button>
      </div>
    </div>
  );
}
