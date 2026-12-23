"use client";
// "More tools": the small business tools beyond bills and customers (lib/biz.ts) — one tile each, in three groups.
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useT } from "@/lib/poster-i18n";
import { BIZ_APPS, BIZ_GROUPS } from "@/lib/biz";

export default function BizHome() {
  const { lang } = useT(); const hi = lang !== "en";
  return (
    <div className="space-y-4">
      <Link href="/poster" className="inline-flex items-center gap-1 text-sm font-semibold text-muted"><ArrowLeft className="h-4 w-4" /> Home</Link>
      <div>
        <h1 className="text-lg font-bold">{hi ? "और tools" : "More tools"}</h1>
        <p className="text-[13px] text-muted">{hi ? "हर tool एक सीधी list है: जोड़ें, देखें, निशान लगाएँ। जो काम का हो वही खोलें।" : "Every tool is a simple list: add, see, mark. Open only the ones you need."}</p>
      </div>
      {BIZ_GROUPS.map((g) => (
        <section key={g.key} className="space-y-2">
          <h2 className="text-[12px] font-bold uppercase tracking-wide text-muted">{hi ? g.hi : g.en}</h2>
          <div className="grid grid-cols-2 gap-2">
            {BIZ_APPS.filter((a) => a.group === g.key && !a.hidden).map((a) => (
              <Link key={a.kind} href={`/poster/biz/${a.kind}`} className="rounded-2xl border border-border bg-surface p-3 shadow-card">
                <span className="text-2xl" aria-hidden>{a.emoji}</span>
                <span className="mt-1 block text-sm font-bold">{hi ? a.hi : a.en}</span>
                <span className="mt-0.5 line-clamp-2 block text-[11px] text-muted">{(hi ? a.noteHi : a.noteEn).split(/[:.।]/)[0]}</span>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
