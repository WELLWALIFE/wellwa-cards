"use client";
// "All tools": everything the app does on one screen — how many tools there are, in seven groups, each with one line saying what
// it does for the business (lib/tool-catalog.ts; owner, 23 Dec 2026).
import { useMemo, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { useT } from "@/lib/poster-i18n";
import { TOOL_COUNT, TOOL_GROUPS, findTools } from "@/lib/tool-catalog";

export default function AllTools() {
  const { lang } = useT(); const hi = lang !== "en";
  const [q, setQ] = useState("");
  const groups = useMemo(() => findTools(q), [q]);
  const shown = groups.reduce((n, g) => n + g.tools.length, 0);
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
            {g.tools.map((x) => (
              <Link key={x.href} href={x.href} className="flex items-start gap-3 rounded-2xl border border-border bg-surface p-3 shadow-card transition active:scale-[.99]">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-xl" aria-hidden>{x.emoji}</span>
                <span className="min-w-0">
                  <span className="block text-sm font-bold leading-snug">{hi ? x.hi : x.en}</span>
                  <span className="mt-0.5 block text-[12px] leading-snug text-muted">{hi ? x.noteHi : x.noteEn}</span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
