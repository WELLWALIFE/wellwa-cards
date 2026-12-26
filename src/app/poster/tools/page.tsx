"use client";
// "All tools": everything the app does on one screen — how many tools there are, in seven groups, each with one line saying what
// it does for the business (lib/tool-catalog.ts; owner, 23 Dec 2026). A tool the account's plan does not open is still shown, with
// a lock: a tap says what it does and where to turn it on — seeing it is what makes a person want it.
import { useMemo, useState } from "react";
import Link from "next/link";
import { Lock, Search, X } from "lucide-react";
import { useT } from "@/lib/poster-i18n";
import { usePlan } from "@/lib/plan";
import { useShopModules } from "@/components/poster/advanced-features";
import { ALL_TOOLS, TOOL_COUNT, TOOL_GROUPS, findTools, needsPlan, type Tool } from "@/lib/tool-catalog";
import { findAnything } from "@/lib/find-anything";
import { useAccountKind, showsPartnerUi } from "@/lib/use-account-kind";

export default function AllTools() {
  const { lang } = useT(); const hi = lang !== "en";
  const { plan, loading } = usePlan();
  const shop = useShopModules();
  // No running plan and no shop add-on: the tools that need one are shown locked (never while the plan is still being read).
  const noPlan = !loading && shop.loaded && plan === "free" && !shop.mobile;
  const [q, setQ] = useState("");
  const [ask, setAsk] = useState<Tool | null>(null);
  const partner = showsPartnerUi(useAccountKind());
  // Typing also finds the settings and pages that are not tools (password, plan, wallet), and the words people use for a tool.
  const groups = useMemo(() => {
    const found = findTools(q);
    if (!q.trim()) return found;
    const seen = new Set(found.flatMap((g) => g.tools.map((x) => x.href))), more = findAnything(q, { partner }).filter((x) => !seen.has(x.href));
    const tools = more.filter((x) => ALL_TOOLS.some((t) => t.href === x.href)), pages = more.filter((x) => !tools.includes(x));
    return [...(tools.length ? [{ key: "also", emoji: "🔍", en: "Also", hi: "ये भी", tools }] : []), ...found, ...(pages.length ? [{ key: "pages", emoji: "⚙️", en: "Settings and pages", hi: "Settings और pages", tools: pages }] : [])];
  }, [q, partner]);
  const shown = groups.reduce((n, g) => n + g.tools.length, 0);
  const lockedCount = noPlan ? TOOL_GROUPS.reduce((n, g) => n + g.tools.filter((x) => needsPlan(x.href)).length, 0) : 0;
  const card = "flex w-full items-start gap-3 rounded-2xl border border-border bg-surface p-3 text-left shadow-card transition active:scale-[.99]";
  return (
    <div className="space-y-4">
      <section className="rounded-3xl grad-brand p-4 text-white shadow-card">
        <p className="text-4xl font-extrabold leading-none">{TOOL_COUNT}</p>
        <h1 className="mt-1 text-lg font-bold">{hi ? "tools, एक ही app में" : "tools in one app"}</h1>
        <p className="mt-1 text-[13px] opacity-90">{hi ? "Website से बिल तक, poster से staff तक — आपके कारोबार का हर काम यहीं। जो चाहिए उसे दबाकर खोलें।" : "From website to bills, posters to staff — every job of your business is here. Tap any one to open it."}</p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {TOOL_GROUPS.map((g) => <a key={g.key} href={`#g-${g.key}`} className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold">{g.emoji} {hi ? g.hi : g.en} · {g.tools.length}</a>)}
        </div>
      </section>
      {lockedCount > 0 && (
        <Link href="/poster/plan" className="flex items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-amber-900">
          <span className="text-[13px] font-semibold"><Lock className="mr-1 inline h-3.5 w-3.5" />{hi ? `${lockedCount} tools अभी बंद हैं — plan लेते ही सब खुल जाते हैं।` : `${lockedCount} tools are locked — a plan opens all of them.`}</span>
          <span className="shrink-0 rounded-full bg-amber-900 px-3 py-1 text-[11px] font-bold text-white">{hi ? "Plan देखें" : "See plans"}</span>
        </Link>
      )}
      <label className="flex items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2.5">
        <Search className="h-4 w-4 shrink-0 text-muted" />
        <input className="min-w-0 flex-1 bg-transparent text-sm outline-none" placeholder={hi ? "Tool खोजें: बिल, video, staff…" : "Find a tool: bill, video, staff…"} value={q} onChange={(e) => setQ(e.target.value)} />
        {q && <span className="shrink-0 text-[11px] text-muted">{shown}</span>}
      </label>
      {!groups.length && <p className="rounded-2xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted">{hi ? "इस नाम का कोई tool नहीं मिला।" : "No tool with that name."}</p>}
      {groups.map((g) => (
        <section key={g.key} id={`g-${g.key}`} className="scroll-mt-4 space-y-2">
          <h2 className="flex items-baseline justify-between text-sm font-bold"><span>{g.emoji} {hi ? g.hi : g.en}</span><span className="text-[11px] font-semibold text-muted">{g.tools.length} {g.tools.length === 1 ? "tool" : "tools"}</span></h2>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {g.tools.map((x) => {
              const locked = noPlan && needsPlan(x.href);
              const inner = (
                <>
                  <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-xl ${locked ? "grayscale" : ""}`} aria-hidden>{x.emoji}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold leading-snug">{hi ? x.hi : x.en}</span>
                    <span className="mt-0.5 block text-[12px] leading-snug text-muted">{hi ? x.noteHi : x.noteEn}</span>
                  </span>
                  {locked && <span className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900"><Lock className="h-3 w-3" /> {hi ? "Plan में" : "In a plan"}</span>}
                </>
              );
              return locked
                ? <button key={x.href} type="button" onClick={() => setAsk(x)} className={`${card} opacity-80`}>{inner}</button>
                : <Link key={x.href} href={x.href} className={card}>{inner}</Link>;
            })}
          </div>
        </section>
      ))}
      {/* The first dashboard, made for a wide screen. */}
      <p className="hidden text-center text-xs text-muted lg:block"><Link href="/dashboard" className="inline-block px-2 py-2 underline">{hi ? "पुराना dashboard" : "Old dashboard"}</Link></p>
      {ask && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-3 sm:items-center" role="dialog" aria-modal="true" onClick={() => setAsk(null)}>
          <div className="w-full max-w-sm space-y-3 rounded-3xl bg-surface p-4 shadow-card" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-2">
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-soft text-2xl" aria-hidden>{ask.emoji}</span>
              <button type="button" onClick={() => setAsk(null)} aria-label="Close" className="rounded-full p-1 text-muted"><X className="h-5 w-5" /></button>
            </div>
            <h2 className="text-base font-bold">{hi ? ask.hi : ask.en}</h2>
            <p className="text-sm text-muted">{hi ? ask.noteHi : ask.noteEn}</p>
            <p className="rounded-xl bg-amber-50 px-3 py-2 text-[13px] font-semibold text-amber-900">{hi ? "ये tool किसी भी चालू plan के साथ खुलता है।" : "This tool opens with any running plan."}</p>
            <Link href="/poster/plan" className="block rounded-xl grad-brand px-4 py-2.5 text-center text-sm font-bold text-white">{hi ? "इसे चालू करें — plan देखें" : "Turn it on — see the plans"}</Link>
          </div>
        </div>
      )}
    </div>
  );
}
